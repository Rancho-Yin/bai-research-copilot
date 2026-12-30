"use client";

import { exportDocumentToPdf } from "@/lib/pdf-export";
import {
  ALL_SECTORS,
  SOURCE_CHANNEL_META,
  type AgentArtifact,
  type AgentMessage,
  type AgentSkill,
  type AgentTask,
  type CitationRef,
  type ResearchCard,
  type ResearchDocument,
  type Sector,
  type SourceChannel,
} from "@/lib/types";
import {
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  FileDown,
  FilePenLine,
  FileText,
  Globe,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Newspaper,
  PanelRightOpen,
  Paperclip,
  Plus,
  Presentation,
  Scale,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArtifactCanvas } from "./ArtifactCanvas";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface AgentWorkbenchTabProps {
  documents: ResearchDocument[];
  activeTask: AgentTask | null;
  briefCount: number;
  hasCustomApiKey: boolean;
  launchConfig: {
    prompt?: string;
    skill?: AgentSkill;
    docIds?: string[];
    useKnowledgeBase?: boolean;
    nonce: number;
  } | null;
  onLaunchConsumed: () => void;
  onTaskUpdated: (task: AgentTask) => void;
  onNewTask: () => void;
  onCardCreated: (card: ResearchCard) => void;
  onSendToReportWriter: (
    title: string,
    content: string,
    citations: CitationRef[]
  ) => void;
  onOpenFrontier: () => void;
  onOpenSettings: () => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

interface AttachedFileItem {
  id: string;
  fileName: string;
  text: string;
  charCount: number;
}

const SKILLS: Array<{
  id: AgentSkill;
  label: string;
  shortLabel: string;
  group: "general" | "kb";
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
  hint: string;
}> = [
  {
    id: "chat",
    label: "通用模式",
    shortLabel: "通用",
    group: "general",
    icon: Sparkles,
    placeholder:
      "什么都能聊、什么都能干 — 自由提问、写邮件、改文案、写代码/Excel 公式、头脑风暴、梳理思路...",
    hint: "默认通用 AI 搭子，不受知识库限制，自由处理任何事",
  },
  {
    id: "ppt",
    label: "做 PPT",
    shortLabel: "PPT",
    group: "general",
    icon: Presentation,
    placeholder:
      "描述你想做的任何 PPT 主题与受众，例如：做一份 7 页《1.6T 光模块路演 PPT》或项目汇报方案...",
    hint: "自动排版 16:9 幻灯片，右侧实时翻页预览并一键导出 .pptx",
  },
  {
    id: "report",
    label: "写文档",
    shortLabel: "文档",
    group: "general",
    icon: FileText,
    placeholder:
      "描述要撰写的报告、纪要或方案文档，例如：起草《人形机器人深度跟踪报告》或项目复盘文档...",
    hint: "结构化排版草稿，右侧一键导出标准 Word (.docx)",
  },
  {
    id: "webpage",
    label: "做网页",
    shortLabel: "网页",
    group: "general",
    icon: Globe,
    placeholder:
      "描述想生成的交互网页或小工具，例如：做一个《估值敏感性测算器》、个人主页或数据看板...",
    hint: "右侧沙箱实时运行交互网页，支持全屏预览与下载 .html",
  },
  {
    id: "image",
    label: "画图",
    shortLabel: "画图",
    group: "general",
    icon: ImageIcon,
    placeholder:
      "描述想生成的架构图、产业链图、信息图或配图，例如：画一张《AI 算力产业链毛利分布全景图》...",
    hint: "生成高清晰度信息图/配图，一键导出 2x 高清 PNG",
  },
  {
    id: "mood",
    label: "情绪搭子",
    shortLabel: "情绪",
    group: "general",
    icon: Heart,
    placeholder:
      "今天发生什么啦？开心的事想分享、累了想吐槽、盘面烦心、或者纯粹想找个人聊聊天，我都在听...",
    hint: "不评判、不说教，只懂白同学的专属树洞与快乐制造机",
  },
  {
    id: "kb_search",
    label: "文档检索",
    shortLabel: "检索",
    group: "kb",
    icon: Search,
    placeholder:
      "在知识库中精准查数与溯源提问，例如：查中际旭创与新易盛 2026-2027 盈利预测与原文页码...",
    hint: "专项检索本地/飞书/Notion/企微/券商底稿，强制标注 [1] 页码",
  },
  {
    id: "compare",
    label: "研报对比",
    shortLabel: "对比",
    group: "kb",
    icon: Scale,
    placeholder:
      "横向对比多篇底稿的核心数据与分歧，例如：对比不同卖方对 1.6T 与铜互联替代的分歧...",
    hint: "跨文档提取对比矩阵与核心预期差，点击角标核验原文",
  },
];

const GENERAL_SKILLS = SKILLS.filter((s) => s.group === "general");
const KB_SKILLS = SKILLS.filter((s) => s.group === "kb");

const STARTER_CARDS: Array<{
  skill: AgentSkill;
  badge: string;
  dot: string;
  title: string;
  subtitle: string;
  prompt: string;
  useKB: boolean;
}> = [
  {
    skill: "chat",
    badge: "通用模式 · 什么都能干",
    dot: "bg-slate-800",
    title: "起草给机构 LP 的季度沟通邮件",
    subtitle: "像 ChatGPT 一样自由沟通、写文案、写代码与脑暴",
    prompt:
      "帮我起草一封给私募机构 LP 的季度投研策略沟通邮件：语气专业克制、重点清晰，总结当前在 AI 算力、创新药出海与高股息消费的配置思路，并附下季度重点跟踪事项。",
    useKB: false,
  },
  {
    skill: "ppt",
    badge: "做 PPT · 导出 .pptx",
    dot: "bg-indigo-500",
    title: "1.6T 光模块投委会路演 PPT",
    subtitle: "自动排版 16:9 幻灯片与盈利对比表",
    prompt:
      "结合知识库底稿，做一份 6 页《2026-2027 全球 AI 算力与 1.6T 光模块投委会路演 PPT》，包含核心指标、龙头盈利预测表、铜互联分歧与投资建议。",
    useKB: true,
  },
  {
    skill: "webpage",
    badge: "做网页 · 实时交互",
    dot: "bg-blue-500",
    title: "盈利弹性与估值敏感性测算器",
    subtitle: "可拖动滑块的交互式单文件网页小工具",
    prompt:
      "做一个极简高颜值的交互网页：《AI 算力光模块龙头盈利弹性与 PE 估值敏感性测算器》，支持滑块实时调节净利润增速、目标 PE 与市值并动态展示敏感性矩阵。",
    useKB: false,
  },
  {
    skill: "image",
    badge: "画图 · 2x 高清 PNG",
    dot: "bg-teal-500",
    title: "AI 算力产业链毛利全景图",
    subtitle: "可直接粘贴进 Word / PPT 的高清信息图",
    prompt:
      "画一张清晰专业的《AI 算力与 1.6T 光模块产业链上下游分工及毛利率分布全景图》，用于插入行业深度报告。",
    useKB: false,
  },
  {
    skill: "report",
    badge: "写文档 · 导出 Word",
    dot: "bg-emerald-500",
    title: "人形机器人灵巧手深度报告",
    subtitle: "按专业行研结构成稿，一键导出 .docx",
    prompt:
      "基于知识库里的专家调研纪要，撰写一份《人形机器人灵巧手升级与行星滚柱丝杠国产替代深度跟踪报告》，包含核心零部件单价降本表与预期差分析。",
    useKB: true,
  },
  {
    skill: "kb_search",
    badge: "文档检索 · 页码溯源",
    dot: "bg-blue-600",
    title: "查光模块盈利预测与铜互联分歧",
    subtitle: "检索本地/飞书/券商底稿，每条数据带 [1] 页码",
    prompt:
      "检索知识库底稿，整理中际旭创、新易盛、天孚通信 2026-2027 归母净利润与毛利率预测，并总结铜互联 vs 光模块的核心卖方分歧。",
    useKB: true,
  },
];

const MOOD_STARTER_CARDS: Array<{
  badge: string;
  dot: string;
  title: string;
  subtitle: string;
  prompt: string;
}> = [
  {
    badge: "放大开心 · 专属夸夸团",
    dot: "bg-amber-500",
    title: "今天有件开心的事想跟你分享",
    subtitle: "小确幸、好消息、成就感，来这儿加倍庆祝一下",
    prompt: "今天遇到一件让我挺开心、很有成就感的事，想第一个跟你分享，快来接住我的好心情！",
  },
  {
    badge: "温柔树洞 · 放心吐槽",
    dot: "bg-rose-500",
    title: "今天有点累，只想找人吐吐槽",
    subtitle: "不讲大道理，不评判，稳稳接住你的委屈与疲惫",
    prompt: "今天真的有点累也有点烦，不想听大道理，只想找你吐槽一下、被好好懂一下。",
  },
  {
    badge: "情绪松绑 · 卸载压力",
    dot: "bg-orange-400",
    title: "节奏太紧压力大，帮我松松绑",
    subtitle: "暂时关掉盘面和报告，深呼吸把紧绷感卸下来",
    prompt: "最近节奏太紧、脑子一直高速运转停不下来，陪我聊点轻松的，帮我把压力松一松吧。",
  },
  {
    badge: "快乐充电 · 随便聊聊",
    dot: "bg-pink-500",
    title: "没啥大事，陪我聊点好玩的逗我笑",
    subtitle: "讲点有趣的、天马行空侃会儿天，顺便充充电",
    prompt: "现在没啥正事，就是有点无聊想放松一下，跟我聊点好玩的或者讲点能让人嘴角上扬的吧！",
  },
];

function findLatestArtifact(task: AgentTask | null): AgentArtifact | null {
  if (!task) return null;
  for (let i = task.messages.length - 1; i >= 0; i--) {
    if (task.messages[i].artifact) {
      return task.messages[i].artifact!;
    }
  }
  return null;
}

function findCitationsForArtifact(
  task: AgentTask | null,
  artifactId?: string
): CitationRef[] {
  if (!task) return [];
  if (artifactId) {
    const match = task.messages.find((m) => m.artifact?.id === artifactId);
    if (match?.citations) return match.citations;
  }
  for (let i = task.messages.length - 1; i >= 0; i--) {
    if (task.messages[i].citations?.length) return task.messages[i].citations!;
  }
  return [];
}

function getArtifactBadgeMeta(artifact: AgentArtifact) {
  if (artifact.type === "ppt") {
    const count = artifact.ppt?.slides.length || 0;
    return {
      icon: Presentation,
      label: `${count} 页 16:9 演示文稿 · 支持导出 .pptx / .pdf`,
      tag: "PPT",
    };
  }
  if (artifact.type === "webpage") {
    return {
      icon: Globe,
      label: "可交互单文件 HTML 应用 · 右侧实时运行 · 下载 .html",
      tag: "网页",
    };
  }
  if (artifact.type === "image") {
    return {
      icon: ImageIcon,
      label: "高清视觉信息图 · 支持一键导出 2x PNG / SVG",
      tag: "配图",
    };
  }
  return {
    icon: FileText,
    label: "正式排版方案文档 · 支持导出 PDF (.pdf) / Word (.docx)",
    tag: "文档",
  };
}

export function AgentWorkbenchTab({
  documents,
  activeTask,
  briefCount,
  hasCustomApiKey,
  launchConfig,
  onLaunchConsumed,
  onTaskUpdated,
  onNewTask,
  onCardCreated,
  onSendToReportWriter,
  onOpenFrontier,
  onOpenSettings,
  notify,
}: AgentWorkbenchTabProps) {
  const [skill, setSkill] = useState<AgentSkill>("chat");
  const [prompt, setPrompt] = useState("");
  const [useKB, setUseKB] = useState(false);
  const [selectedChannels, setSelectedChannels] = useState<SourceChannel[]>([]);
  const [selectedSectors, setSelectedSectors] = useState<Sector[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [scopeOpen, setScopeOpen] = useState(false);

  const [attachments, setAttachments] = useState<AttachedFileItem[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [running, setRunning] = useState(false);
  const [optimisticUserText, setOptimisticUserText] = useState<string | null>(
    null
  );
  const [optimisticSkill, setOptimisticSkill] = useState<AgentSkill>("chat");

  const [activeArtifact, setActiveArtifact] = useState<AgentArtifact | null>(
    null
  );
  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingCardId, setSavingCardId] = useState<string | null>(null);
  const [quickExportKey, setQuickExportKey] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Sync canvas and skill when user selects a different historical task from the left sidebar
  useEffect(() => {
    setActiveCitation(null);
    if (activeTask) {
      const nextSkill = activeTask.skill || "chat";
      setSkill(nextSkill);
      setUseKB(
        nextSkill === "kb_search" || nextSkill === "compare"
          ? true
          : (activeTask.useKnowledgeBase ?? false)
      );
      setActiveArtifact(findLatestArtifact(activeTask));
    } else {
      setSkill("chat");
      setUseKB(false);
      setActiveArtifact(null);
    }
  }, [activeTask?.id]);

  // Handle cross-tab handoffs (from Frontier Briefs or Library selection)
  useEffect(() => {
    if (!launchConfig) return;
    if (launchConfig.skill) setSkill(launchConfig.skill);
    if (launchConfig.prompt !== undefined) setPrompt(launchConfig.prompt);
    if (launchConfig.docIds) setSelectedDocIds(launchConfig.docIds);
    if (launchConfig.useKnowledgeBase !== undefined) {
      setUseKB(launchConfig.useKnowledgeBase);
    }
    onLaunchConsumed();
  }, [launchConfig, onLaunchConsumed]);

  // Close scope popover on outside click
  useEffect(() => {
    if (!scopeOpen) return;
    function onDocClick(e: MouseEvent) {
      if (scopeRef.current && !scopeRef.current.contains(e.target as Node)) {
        setScopeOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [scopeOpen]);

  // Smooth scroll chat to bottom when messages update
  useEffect(() => {
    if (activeTask?.messages.length || optimisticUserText) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeTask?.messages.length, optimisticUserText]);

  const currentSkillMeta = useMemo(
    () => SKILLS.find((s) => s.id === skill) || SKILLS[0],
    [skill]
  );

  const isKbSkillActive = skill === "kb_search" || skill === "compare";

  const kbScopeLabel = useMemo(() => {
    if (!useKB && !isKbSkillActive) return "挂载知识库";
    if (selectedDocIds.length > 0) return `@知识库 · ${selectedDocIds.length} 篇定向`;
    const parts: string[] = [];
    if (selectedChannels.length > 0) {
      parts.push(
        selectedChannels.map((c) => SOURCE_CHANNEL_META[c].shortLabel).join("/")
      );
    }
    if (selectedSectors.length > 0) {
      parts.push(selectedSectors.join("/"));
    }
    if (parts.length > 0) return `@知识库 · ${parts.join(" · ")}`;
    return `@知识库 · 全库 ${documents.length} 篇`;
  }, [
    useKB,
    isKbSkillActive,
    selectedDocIds,
    selectedChannels,
    selectedSectors,
    documents.length,
  ]);

  const activeCanvasCitations = useMemo(
    () => findCitationsForArtifact(activeTask, activeArtifact?.id),
    [activeTask, activeArtifact?.id]
  );

  const taskArtifacts = useMemo(() => {
    if (!activeTask) return [];
    const list: AgentArtifact[] = [];
    for (const m of activeTask.messages) {
      if (m.artifact) list.push(m.artifact);
    }
    return list;
  }, [activeTask]);

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploadingFile(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/artifacts/parse-attachment", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "附件解析失败", "error");
        return;
      }
      setAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: data.fileName,
          text: data.text,
          charCount: data.charCount,
        },
      ]);
      notify(`已解析临时附件《${data.fileName}》，本轮对话可直接引用`, "success");
    } catch {
      notify("附件上传失败，请重试", "error");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleRun(override?: {
    prompt: string;
    skill: AgentSkill;
    useKB?: boolean;
    sourceContent?: string;
  }) {
    const finalPrompt = (override?.prompt ?? prompt).trim();
    const finalSkill = override?.skill ?? skill;
    const isFinalKbSkill =
      finalSkill === "kb_search" || finalSkill === "compare";
    const finalUseKB = override?.useKB ?? (isFinalKbSkill ? true : useKB);

    if (!finalPrompt || running) return;

    if (override) {
      setSkill(finalSkill);
      if (override.useKB !== undefined) setUseKB(override.useKB);
    }

    setPrompt("");
    setScopeOpen(false);
    setRunError(null);
    setRunning(true);
    setOptimisticUserText(finalPrompt);
    setOptimisticSkill(finalSkill);

    const attachedText = attachments
      .map((a) => `【附件：${a.fileName}】\n${a.text}`)
      .join("\n\n");
    const attachedNames = attachments.map((a) => a.fileName);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: activeTask?.id,
          prompt: finalPrompt,
          skill: finalSkill,
          useKnowledgeBase: finalUseKB,
          sectors: selectedSectors,
          sourceChannels: selectedChannels,
          docIds: selectedDocIds,
          attachmentText: attachedText || undefined,
          attachmentNames: attachedNames.length ? attachedNames : undefined,
          sourceContent: override?.sourceContent || undefined,
          previousArtifact: activeArtifact || undefined,
        }),
      });

      if (res.status === 401) {
        notify("登录会话已过期，请重新登录", "error");
        window.location.href = "/login";
        return;
      }

      const rawText = await res.text();
      let data: {
        error?: string;
        task?: AgentTask;
        message?: AgentMessage;
        autoRouted?: boolean;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        // Non-JSON server error response
      }

      if (!res.ok || !data.task || !data.message) {
        const msg =
          data.error || `服务响应异常 (HTTP ${res.status})，请稍后重试`;
        setRunError(msg);
        notify(msg, "error");
        setPrompt(finalPrompt);
        return;
      }

      const updatedTask = data.task;
      const newMsg = data.message;
      onTaskUpdated(updatedTask);
      setAttachments([]);

      if (newMsg.artifact) {
        setActiveArtifact(newMsg.artifact);
        setActiveCitation(null);
        if (data.autoRouted) {
          notify("已自动识别交付需求，右侧画布已生成可下载成品", "success");
        }
      }
    } catch {
      const msg = "网络连接或服务调用失败，请检查网络后重试";
      setRunError(msg);
      notify(msg, "error");
      setPrompt(finalPrompt);
    } finally {
      setRunning(false);
      setOptimisticUserText(null);
    }
  }

  async function handleQuickExportMessagePdf(msg: AgentMessage) {
    const key = `pdf-${msg.id}`;
    setQuickExportKey(key);
    try {
      const title =
        msg.artifact?.title ||
        activeTask?.title ||
        msg.content.split("\n")[0].replace(/[#*\s]+/g, "").slice(0, 28) ||
        "AI 沟通方案";
      const fileName = await exportDocumentToPdf({
        title,
        subtitle: "由白同学 AI 全能工作台沟通方案直接导出",
        sector: msg.citations?.[0]?.sector || "AI",
        markdown: msg.artifact?.document?.markdown || msg.content,
        citations: msg.citations || [],
      });
      notify(`已直接导出 PDF 文件 ${fileName}`, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "导出 PDF 失败", "error");
    } finally {
      setQuickExportKey(null);
    }
  }

  async function handleQuickExportMessageDocx(msg: AgentMessage) {
    const key = `docx-${msg.id}`;
    setQuickExportKey(key);
    try {
      const title =
        msg.artifact?.title ||
        activeTask?.title ||
        msg.content.split("\n")[0].replace(/[#*\s]+/g, "").slice(0, 28) ||
        "AI 沟通方案";
      const res = await fetch("/api/artifacts/export-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document: {
            title,
            subtitle: "由白同学 AI 全能工作台沟通方案直接导出",
            sector: msg.citations?.[0]?.sector || "AI",
            markdown: msg.artifact?.document?.markdown || msg.content,
          },
          citations: msg.citations || [],
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify(err.error || "导出 Word 失败", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/[\\/:*?"<>|]/g, "_")}_${new Date()
        .toISOString()
        .slice(0, 10)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify("已直接导出标准 Word (.docx) 文件", "success");
    } catch {
      notify("导出 Word 失败，请重试", "error");
    } finally {
      setQuickExportKey(null);
    }
  }

  async function handleSaveMessageAsCard(msg: AgentMessage) {
    setSavingCardId(msg.id);
    try {
      const title =
        msg.artifact?.title ||
        activeTask?.title ||
        msg.content.slice(0, 28).replace(/[#*\n]/g, "");
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sector: msg.citations?.[0]?.sector || "AI",
          category: msg.skill === "compare" ? "卖方分歧" : "核心论点",
          content: msg.artifact?.document?.markdown || msg.content,
          citations: msg.citations || [],
        }),
      });
      const data = await res.json();
      if (res.ok && data.card) {
        onCardCreated(data.card);
        notify("已存入投研论点卡片库", "success");
      }
    } finally {
      setSavingCardId(null);
    }
  }

  function handleCopyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    notify("内容已复制到剪贴板", "success");
    setTimeout(() => setCopiedId(null), 1800);
  }

  function toggleChannel(c: SourceChannel) {
    setSelectedDocIds([]);
    setUseKB(true);
    setSelectedChannels((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
    );
  }

  function toggleSector(s: Sector) {
    setSelectedDocIds([]);
    setUseKB(true);
    setSelectedSectors((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  }

  const isConversationActive = Boolean(
    (activeTask && activeTask.messages.length > 0) || optimisticUserText
  );
  const isCanvasOpen = Boolean(activeArtifact || activeCitation);
  const latestTaskArtifact = findLatestArtifact(activeTask);

  // Reusable Elevated Composer Component (used in both Home & Sticky Split Footer)
  const isMoodMode = skill === "mood";

  const renderComposer = (compact: boolean) => (
    <div
      className={`surface-card transition-all ${
        isMoodMode
          ? "bg-gradient-to-b from-white to-[#FFFBF9] border-rose-200/80 focus-within:border-rose-300 focus-within:shadow-[0_12px_36px_-14px_rgba(244,63,94,0.16)]"
          : "bg-white focus-within:border-[#111827]/25 focus-within:shadow-[0_12px_36px_-14px_rgba(15,23,42,0.12)]"
      } ${compact ? "rounded-2xl p-3" : "rounded-[24px] p-4 sm:p-5"}`}
    >
      {/* Skill Selector Strip: Left General Creation + Mood Buddy | Right Knowledge Base Retrieval */}
      <div
        className={`flex items-center gap-1 overflow-x-auto pb-2.5 mb-2 border-b border-black/[0.05] ${
          compact ? "pb-2 mb-1.5" : ""
        }`}
      >
        <div className="flex items-center gap-1 shrink-0">
          {GENERAL_SKILLS.map((item) => {
            const Icon = item.icon;
            const active = skill === item.id;
            const isMoodPill = item.id === "mood";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSkill(item.id);
                  if (
                    item.id === "chat" ||
                    item.id === "mood" ||
                    skill === "kb_search" ||
                    skill === "compare"
                  ) {
                    setUseKB(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full whitespace-nowrap transition cursor-pointer shrink-0 ${
                  compact
                    ? "px-2.5 py-1 text-[11.5px]"
                    : "px-3 py-1.5 text-[12.5px]"
                } ${
                  active
                    ? isMoodPill
                      ? "bg-gradient-to-r from-rose-500 to-amber-500 text-white font-semibold shadow-xs"
                      : "bg-[#111827] text-white font-semibold shadow-xs"
                    : isMoodPill
                      ? "text-rose-600/90 bg-rose-50/60 hover:bg-rose-50 font-medium"
                      : "text-[#4B5563] font-medium hover:bg-[#F3F4F6] hover:text-[#111827]"
                }`}
              >
                <Icon
                  className={`${compact ? "w-3 h-3" : "w-3.5 h-3.5"} ${
                    isMoodPill && active ? "fill-white" : ""
                  }`}
                />
                {compact ? item.shortLabel : item.label}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-1 pl-2 border-l border-black/[0.08] shrink-0">
          {KB_SKILLS.map((item) => {
            const Icon = item.icon;
            const active = skill === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSkill(item.id);
                  setUseKB(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full whitespace-nowrap transition cursor-pointer shrink-0 ${
                  compact
                    ? "px-2.5 py-1 text-[11.5px]"
                    : "px-3 py-1.5 text-[12.5px]"
                } ${
                  active
                    ? "bg-blue-600 text-white font-semibold shadow-xs"
                    : "text-blue-700/85 bg-blue-50/55 hover:bg-blue-50 font-medium"
                }`}
              >
                <Icon className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
                {compact ? item.shortLabel : item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Error Banner (never fails silently) */}
      {runError && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[12px] text-rose-800 flex items-center justify-between gap-2">
          <span>{runError}</span>
          <button
            type="button"
            onClick={() => setRunError(null)}
            className="text-rose-500 hover:text-rose-800 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Uploaded Temporary File Chips */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {attachments.map((att) => (
            <span
              key={att.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200/80 text-[11.5px] text-blue-900 font-medium"
            >
              <FileText className="w-3 h-3 text-blue-600" />
              <span className="truncate max-w-[180px]">{att.fileName}</span>
              <span className="text-[10.5px] text-blue-600/80 tabular-nums">
                {(att.charCount / 1000).toFixed(1)}k字
              </span>
              <button
                type="button"
                onClick={() =>
                  setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                }
                className="p-0.5 hover:bg-blue-100 rounded cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Main Prompt Input */}
      <textarea
        rows={compact ? 2 : 3}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            handleRun();
          }
        }}
        placeholder={
          compact && activeArtifact
            ? `继续对话，或直接指挥修改右侧《${activeArtifact.title}》（如“把第 3 页改成表格”或“再增加一个滑块”）...`
            : currentSkillMeta.placeholder
        }
        className={`w-full resize-none bg-transparent text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none leading-relaxed ${
          compact ? "text-[13.5px] min-h-[44px]" : "text-[15px] min-h-[76px]"
        }`}
      />

      {/* Bottom Controls */}
      <div className="flex items-center justify-between gap-2 pt-2.5 mt-1 border-t border-black/[0.05]">
        <div className="flex flex-wrap items-center gap-1.5">
          {isMoodMode ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50/80 border border-rose-200/70 text-[11.5px] font-medium text-rose-700">
              <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
              专属情绪树洞 · 不说教、只懂你、陪你把开心放大
            </span>
          ) : (
            <>
              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls,.csv,.md,.txt"
                onChange={handleAttachFile}
                className="hidden"
              />

              {/* Temporary File Attachment Button */}
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => fileInputRef.current?.click()}
                title="随手上传 Word / PDF / Excel / TXT 临时文件参与本轮任务"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F8F9FB] hover:bg-[#EEF0F4] border border-black/[0.07] text-[12px] font-medium text-[#374151] transition cursor-pointer"
              >
                {uploadingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                ) : (
                  <Paperclip className="w-3.5 h-3.5 text-[#6B7280]" />
                )}
                <span>{uploadingFile ? "解析中..." : "传文件"}</span>
              </button>

              {/* Knowledge Base Grounding Toggle + Scope Popover */}
              <div className="relative" ref={scopeRef}>
                <button
                  type="button"
                  onClick={() => setScopeOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[12px] font-medium transition cursor-pointer ${
                    useKB || isKbSkillActive
                      ? "bg-blue-50/75 border-blue-200/90 text-blue-900 hover:bg-blue-50"
                      : "bg-[#F8F9FB] border-black/[0.07] text-[#6B7280] hover:bg-[#EEF0F4] hover:text-[#111827]"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[170px]">{kbScopeLabel}</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>

                {scopeOpen && (
                  <div
                    className={`absolute left-0 ${
                      compact ? "bottom-11" : "top-11"
                    } z-30 w-[330px] sm:w-[370px] bg-white rounded-2xl border border-black/[0.1] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.18)] p-4 space-y-3.5 animate-fade-up`}
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-black/[0.06]">
                      <div>
                        <div className="text-[12.5px] font-semibold text-[#111827]">
                          联动投研知识库 (@知识库)
                        </div>
                        <div className="text-[11px] text-[#6B7280]">
                          {isKbSkillActive
                            ? "当前处于知识库专项模式，已自动开启原文溯源"
                            : "关闭为纯通用模式；开启后强制检索底稿并标页码"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isKbSkillActive}
                        onClick={() => setUseKB((v) => !v)}
                        className={`w-10 h-5.5 rounded-full transition relative cursor-pointer ${
                          useKB || isKbSkillActive ? "bg-blue-600" : "bg-[#D1D5DB]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-all ${
                            useKB || isKbSkillActive ? "left-5" : "left-0.5"
                          }`}
                        />
                      </button>
                    </div>

                    {(useKB || isKbSkillActive) && (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-[#6B7280]">
                              资料来源渠道
                            </span>
                            {(selectedChannels.length > 0 ||
                              selectedSectors.length > 0 ||
                              selectedDocIds.length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChannels([]);
                                  setSelectedSectors([]);
                                  setSelectedDocIds([]);
                                }}
                                className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                              >
                                重置全库
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(
                              Object.keys(SOURCE_CHANNEL_META) as SourceChannel[]
                            ).map((ch) => {
                              const active = selectedChannels.includes(ch);
                              return (
                                <button
                                  key={ch}
                                  type="button"
                                  onClick={() => toggleChannel(ch)}
                                  className={`px-2.5 py-1 rounded-lg text-[11.5px] border transition cursor-pointer ${
                                    active
                                      ? "bg-[#111827] text-white border-[#111827]"
                                      : "bg-[#F8F9FB] text-[#4B5563] border-black/[0.06] hover:bg-[#EEF0F4]"
                                  }`}
                                >
                                  {SOURCE_CHANNEL_META[ch].shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-[#6B7280]">
                            限定赛道
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ALL_SECTORS.map((sec) => {
                              const active = selectedSectors.includes(sec);
                              return (
                                <button
                                  key={sec}
                                  type="button"
                                  onClick={() => toggleSector(sec)}
                                  className={`px-2.5 py-1 rounded-lg text-[11.5px] border transition cursor-pointer ${
                                    active
                                      ? "bg-blue-600 text-white border-blue-600"
                                      : "bg-[#F8F9FB] text-[#4B5563] border-black/[0.06] hover:bg-[#EEF0F4]"
                                  }`}
                                >
                                  {sec}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {!compact && (
                <span className="hidden sm:inline text-[11.5px] text-[#9CA3AF] ml-1">
                  {currentSkillMeta.hint}
                </span>
              )}
            </>
          )}
        </div>

        {/* Send Button */}
        <button
          type="button"
          disabled={running || !prompt.trim()}
          onClick={() => handleRun()}
          className={`w-9 h-9 rounded-full disabled:bg-none disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-white flex items-center justify-center transition shadow-xs cursor-pointer shrink-0 ${
            isMoodMode
              ? "bg-gradient-to-r from-rose-500 to-amber-500 hover:opacity-90"
              : "bg-[#111827] hover:bg-blue-600"
          }`}
          title="发送指令 (Enter)"
        >
          {running ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowUp className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );

  // ==================== VIEW 1: WORKBUDDY MULTI-SKILL HOME ====================
  if (!isConversationActive) {
    return (
      <div className="min-h-[calc(100vh-110px)] flex flex-col justify-center max-w-[840px] mx-auto py-4 sm:py-6 animate-fade-up">
        {/* Live Frontier Pill */}
        <div className="flex justify-center mb-5">
          <button
            type="button"
            onClick={onOpenFrontier}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-black/[0.07] shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:border-black/[0.15] text-[12.5px] text-[#4B5563] hover:text-[#111827] transition cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <Newspaper className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>今日五大赛道早报已聚合 {briefCount} 条前沿动态</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
          </button>
        </div>

        {/* Calm Hero Title */}
        <div className="text-center mb-7">
          <h1 className="text-[30px] sm:text-[38px] font-semibold text-[#111827] tracking-[-0.03em] leading-tight">
            {isMoodMode ? "白同学，今天心情怎么样？" : "白同学，今天一起做什么？"}
          </h1>
          <p className="text-[14px] text-[#6B7280] mt-2.5 max-w-[640px] mx-auto leading-relaxed">
            {isMoodMode ? (
              <>
                开心的事来这儿加倍庆祝，不开心的事来这儿放心吐槽 —{" "}
                <span className="font-medium text-rose-600">
                  不说教、不评判，只懂你、只陪你开心
                </span>
              </>
            ) : (
              <>
                默认<span className="font-medium text-[#374151]">通用模式</span>
                ，什么都能聊、什么都能干 — 写方案、做 PPT、做网页、画图、聊心情；切到右侧{" "}
                <span className="font-medium text-blue-700 whitespace-nowrap">
                  文档检索
                </span>{" "}
                随时联动知识库逐页溯源
              </>
            )}
          </p>
        </div>

        {/* Elevated Multi-Skill Composer */}
        {renderComposer(false)}

        {/* Starter Cards (Mood Cozy Cards when in 情绪搭子, else 6 All-Purpose Cards) */}
        {isMoodMode ? (
          <div className="mt-6">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <span className="text-[12px] font-medium text-rose-500/80">
                想聊点什么？随时开场
              </span>
              <span className="text-[11.5px] text-[#9CA3AF]">
                私密云端加密，只属于白同学的树洞
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MOOD_STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() =>
                    handleRun({
                      prompt: card.prompt,
                      skill: "mood",
                      useKB: false,
                    })
                  }
                  className="group text-left bg-white/95 hover:bg-[#FFFBF9] rounded-2xl border border-rose-200/60 hover:border-rose-300 px-4 py-3.5 transition-all hover:shadow-[0_10px_28px_-12px_rgba(244,63,94,0.14)] cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-600/90">
                      <span className={`w-1.5 h-1.5 rounded-full ${card.dot}`} />
                      {card.badge}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-200 group-hover:text-rose-500 group-hover:translate-x-0.5 transition" />
                  </div>
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#111827] leading-snug">
                      {card.title}
                    </div>
                    <div className="text-[12px] text-[#6B7280] mt-1 leading-snug">
                      {card.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <span className="text-[12px] font-medium text-[#9CA3AF]">
                一键体验全能场景
              </span>
              <span className="text-[11.5px] text-[#9CA3AF]">
                支持上传临时 Word / PDF / Excel 附件
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() =>
                    handleRun({
                      prompt: card.prompt,
                      skill: card.skill,
                      useKB: card.useKB,
                    })
                  }
                  className="group text-left bg-white/90 hover:bg-white rounded-2xl border border-black/[0.065] hover:border-black/[0.14] px-4 py-3.5 transition-all hover:shadow-[0_10px_28px_-12px_rgba(15,23,42,0.1)] cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                      <span className={`w-1.5 h-1.5 rounded-full ${card.dot}`} />
                      {card.badge}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D1D5DB] group-hover:text-[#111827] group-hover:translate-x-0.5 transition" />
                  </div>
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#111827] leading-snug">
                      {card.title}
                    </div>
                    <div className="text-[12px] text-[#6B7280] mt-1 leading-snug line-clamp-2">
                      {card.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Subtle BYOK Hint */}
        {!hasCustomApiKey && (
          <div className="mt-7 text-center">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 text-[12px] text-[#6B7280] hover:text-[#111827] transition cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              当前已内置全功能离线模板演示 · 点此配置 DeepSeek / 通义千问 API Key 解锁实时 AI 创作 →
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 2: ACTIVE SPLIT STUDIO (CHAT + CANVAS) ====================
  return (
    <div
      className={`flex flex-col lg:flex-row gap-5 items-start ${
        isCanvasOpen ? "w-full" : "max-w-[840px] mx-auto w-full"
      }`}
    >
      {/* Left Column: Conversation Thread + Sticky Composer */}
      <div
        className={`w-full flex flex-col min-w-0 ${
          isCanvasOpen ? "lg:w-[46%]" : "w-full"
        }`}
      >
        {/* Thread Top Bar */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-black/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-[#EEF0F4] text-[11px] font-semibold text-[#374151] shrink-0">
              {currentSkillMeta.label}
            </span>
            <h2 className="text-[14.5px] font-semibold text-[#111827] truncate">
              {activeTask?.title || optimisticUserText?.slice(0, 26) || "新任务"}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isCanvasOpen && latestTaskArtifact && (
              <button
                type="button"
                onClick={() => setActiveArtifact(latestTaskArtifact)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.08] text-[12px] font-medium text-[#111827] cursor-pointer"
              >
                <PanelRightOpen className="w-3.5 h-3.5" /> 打开画布
              </button>
            )}
            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.08] text-[12px] font-medium text-[#4B5563] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 新任务
            </button>
          </div>
        </div>

        {/* Message List */}
        <div className="space-y-6 pb-10">
          {(activeTask?.messages || []).map((msg) => {
            if (msg.role === "user") {
              const skillObj = SKILLS.find((s) => s.id === msg.skill);
              const isMoodMsg = msg.skill === "mood";
              return (
                <div key={msg.id} className="flex justify-end animate-fade-up">
                  <div
                    className={`max-w-[90%] rounded-2xl rounded-tr-sm px-4 py-3 space-y-2 ${
                      isMoodMsg
                        ? "bg-[#FFF3F0] text-[#111827] border border-rose-200/70"
                        : "bg-[#EEF1F6] text-[#111827]"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-[#6B7280]">
                      <span
                        className={`font-semibold ${
                          isMoodMsg ? "text-rose-600" : "text-[#374151]"
                        }`}
                      >
                        {skillObj?.label || "指令"}
                      </span>
                      {msg.attachmentNames?.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white text-[10.5px] text-blue-700 border border-blue-200/70"
                        >
                          <Paperclip className="w-2.5 h-2.5" />
                          {name}
                        </span>
                      ))}
                    </div>
                    <div className="text-[14px] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                </div>
              );
            }

            // Assistant Message
            const isMoodMsg = msg.skill === "mood";
            const artMeta = msg.artifact
              ? getArtifactBadgeMeta(msg.artifact)
              : null;
            const ArtIcon = artMeta?.icon || FileText;
            const isThisArtifactActive =
              Boolean(msg.artifact) &&
              activeArtifact?.id === msg.artifact?.id &&
              !activeCitation;

            return (
              <div key={msg.id} className="space-y-3 animate-fade-up">
                {/* Assistant Identity Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isMoodMsg ? (
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-xs">
                        <Heart className="w-3.5 h-3.5 fill-white" />
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-lg bg-[#111827] text-white flex items-center justify-center text-[11px] font-bold">
                        白
                      </div>
                    )}
                    <span className="text-[12.5px] font-semibold text-[#111827]">
                      {isMoodMsg ? "白同学的情绪搭子" : "AI 全能搭子"}
                    </span>
                    {msg.modelUsed && !isMoodMsg && (
                      <span className="text-[11px] text-[#9CA3AF]">
                        · {msg.modelUsed}
                      </span>
                    )}
                  </div>
                  {msg.notice && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full hover:bg-amber-100 cursor-pointer"
                    >
                      离线模板模式 · 去配 Key →
                    </button>
                  )}
                </div>

                {/* Assistant Prose */}
                <div className="pl-8 space-y-3">
                  <MarkdownRenderer
                    content={msg.content}
                    onCitationClick={(idx) => {
                      const found = msg.citations?.find((c) => c.index === idx);
                      if (found) setActiveCitation(found);
                    }}
                  />

                  {/* Clickable Artifact Card */}
                  {msg.artifact && artMeta && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCitation(null);
                        setActiveArtifact(msg.artifact!);
                      }}
                      className={`w-full text-left rounded-2xl p-3.5 transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        isThisArtifactActive
                          ? "bg-white border-2 border-[#111827] shadow-sm"
                          : "surface-card surface-card-hover"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#111827] text-white flex items-center justify-center shrink-0">
                          <ArtIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-[#EEF0F4] text-[10px] font-bold text-[#374151] whitespace-nowrap shrink-0">
                              {artMeta.tag}
                            </span>
                            <span className="text-[13.5px] font-semibold text-[#111827] truncate">
                              {msg.artifact.title}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#6B7280] mt-0.5 truncate">
                            {artMeta.label}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[11.5px] font-medium ${
                          isThisArtifactActive
                            ? "bg-[#111827] text-white"
                            : "bg-[#F3F4F6] text-[#374151]"
                        }`}
                      >
                        {isThisArtifactActive ? "右侧预览中" : "打开画布"}
                      </span>
                    </button>
                  )}

                  {/* Clickable Citation Pills */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.citations.slice(0, 4).map((c) => {
                        const selected =
                          activeCitation?.docId === c.docId &&
                          activeCitation?.pageNumber === c.pageNumber;
                        return (
                          <button
                            key={`${c.docId}-${c.pageNumber}-${c.index}`}
                            type="button"
                            onClick={() => setActiveCitation(c)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border transition cursor-pointer ${
                              selected
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-[#4B5563] border-black/[0.08] hover:border-blue-400 hover:text-blue-700"
                            }`}
                          >
                            <span className="font-bold">[{c.index}]</span>
                            <span className="truncate max-w-[120px]">
                              {c.docTitle}
                            </span>
                            <span className="opacity-70">{c.anchorLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* One-Click Message-to-File Delivery & Utility Row */}
                  <div className="space-y-2 pt-1">
                    {!msg.artifact && !isMoodMsg && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[#9CA3AF] mr-0.5">
                          一键生成文件：
                        </span>
                        <button
                          type="button"
                          disabled={running}
                          onClick={() =>
                            handleRun({
                              prompt: `请将刚才这份内容整理生成一份专业的 16:9 演示文稿 PPT`,
                              skill: "ppt",
                              useKB: false,
                              sourceContent: msg.content,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-[#111827] hover:text-white border border-black/[0.08] text-[11.5px] font-medium text-[#374151] transition cursor-pointer disabled:opacity-40"
                        >
                          <Presentation className="w-3 h-3" /> 转成 PPT
                        </button>
                        <button
                          type="button"
                          disabled={quickExportKey !== null}
                          onClick={() => handleQuickExportMessagePdf(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-600 hover:text-white border border-black/[0.08] text-[11.5px] font-medium text-[#374151] transition cursor-pointer disabled:opacity-40"
                        >
                          {quickExportKey === `pdf-${msg.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileDown className="w-3 h-3 text-rose-600 group-hover:text-white" />
                          )}
                          导出 PDF
                        </button>
                        <button
                          type="button"
                          disabled={quickExportKey !== null}
                          onClick={() => handleQuickExportMessageDocx(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-[#0F766E] hover:text-white border border-black/[0.08] text-[11.5px] font-medium text-[#374151] transition cursor-pointer disabled:opacity-40"
                        >
                          {quickExportKey === `docx-${msg.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileText className="w-3 h-3 text-teal-700" />
                          )}
                          导出 Word
                        </button>
                        <button
                          type="button"
                          disabled={running}
                          onClick={() =>
                            handleRun({
                              prompt: `请将刚才这份内容制作成一个可交互展示的精美单文件网页`,
                              skill: "webpage",
                              useKB: false,
                              sourceContent: msg.content,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-600 hover:text-white border border-black/[0.08] text-[11.5px] font-medium text-[#374151] transition cursor-pointer disabled:opacity-40"
                        >
                          <Globe className="w-3 h-3 text-blue-600" /> 做成网页
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            msg.id,
                            msg.artifact?.document?.markdown || msg.content
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#6B7280] hover:text-[#111827] hover:bg-black/[0.04] transition cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        复制
                      </button>
                      {!isMoodMsg && (
                        <>
                          <button
                            type="button"
                            disabled={savingCardId === msg.id}
                            onClick={() => handleSaveMessageAsCard(msg)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#6B7280] hover:text-[#111827] hover:bg-black/[0.04] transition cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            {savingCardId === msg.id ? "保存中..." : "存为论点卡"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSendToReportWriter(
                                msg.artifact?.title ||
                                  activeTask?.title ||
                                  "AI 投研摘录",
                                msg.artifact?.document?.markdown || msg.content,
                                msg.citations || []
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#6B7280] hover:text-[#111827] hover:bg-black/[0.04] transition cursor-pointer"
                          >
                            <FilePenLine className="w-3.5 h-3.5" />
                            送入 Word 精修台
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Optimistic Running Turn */}
          {optimisticUserText && (
            <div className="space-y-4 animate-fade-up">
              <div className="flex justify-end">
                <div className="max-w-[90%] rounded-2xl rounded-tr-sm bg-[#EEF1F6] text-[#111827] px-4 py-3 text-[14px] leading-relaxed">
                  {optimisticUserText}
                </div>
              </div>
              <div className="flex items-center gap-2.5 pl-1 text-[13px] text-[#6B7280]">
                <Loader2
                  className={`w-4 h-4 animate-spin ${
                    optimisticSkill === "mood" ? "text-rose-500" : "text-[#111827]"
                  }`}
                />
                <span>
                  {optimisticSkill === "mood"
                    ? "正在认真倾听你的心情..."
                    : optimisticSkill === "ppt"
                      ? "正在编排 16:9 演示文稿结构与数据图表..."
                      : optimisticSkill === "webpage"
                        ? "正在编写并实时构建交互网页..."
                        : optimisticSkill === "image"
                          ? "正在绘制矢量高清信息图..."
                          : optimisticSkill === "report"
                            ? "正在撰写结构化文档草稿..."
                            : optimisticSkill === "kb_search"
                              ? "正在检索知识库并精准定位原文页码..."
                              : optimisticSkill === "compare"
                                ? "正在跨文档提取多研报核心分歧..."
                                : "正在思考并组织回答..."}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Sticky Follow-up Composer */}
        <div className="sticky bottom-3 pt-2 bg-gradient-to-t from-[#F8F9FB] via-[#F8F9FB]/95 to-transparent">
          {renderComposer(true)}
        </div>
      </div>

      {/* Right Column: Live Artifact Studio Canvas / Citation Inspector */}
      {isCanvasOpen && (
        <ArtifactCanvas
          artifact={activeArtifact}
          taskArtifacts={taskArtifacts}
          citations={activeCanvasCitations}
          activeCitation={activeCitation}
          documents={documents}
          onClose={() => {
            setActiveArtifact(null);
            setActiveCitation(null);
          }}
          onSelectArtifact={(a) => {
            setActiveCitation(null);
            setActiveArtifact(a);
          }}
          onSelectCitation={(c) => setActiveCitation(c)}
          onOpenInReportWriter={(title, md, cits) =>
            onSendToReportWriter(title, md, cits)
          }
          notify={notify}
        />
      )}
    </div>
  );
}

export function getSkillIconComponent(skill: AgentSkill) {
  if (skill === "ppt") return Presentation;
  if (skill === "webpage") return Globe;
  if (skill === "image") return ImageIcon;
  if (skill === "report") return FileText;
  if (skill === "mood") return Heart;
  if (skill === "kb_search") return Search;
  if (skill === "compare") return Scale;
  return MessageSquare;
}
