"use client";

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
  FilePenLine,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Newspaper,
  PanelRightOpen,
  Paperclip,
  Plus,
  Presentation,
  Scale,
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
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
  hint: string;
}> = [
  {
    id: "chat",
    label: "全能对话",
    shortLabel: "对话",
    icon: Sparkles,
    placeholder:
      "问任何事 — 写邮件、整理会议纪要、写 Excel/Python 公式，或开启 @知识库 做深度溯源问答...",
    hint: "像 ChatGPT / WorkBuddy 一样处理任何投研与日常办公任务",
  },
  {
    id: "ppt",
    label: "做 PPT",
    shortLabel: "PPT",
    icon: Presentation,
    placeholder:
      "描述你想做的演示文稿，例如：做一份 7 页《1.6T 光模块投委会路演 PPT》，包含盈利预测表与核心风险...",
    hint: "自动排版 16:9 幻灯片，右侧实时翻页预览并一键导出 .pptx",
  },
  {
    id: "report",
    label: "写报告/文档",
    shortLabel: "文档",
    icon: FileText,
    placeholder:
      "描述要撰写的文档或报告，例如：起草《人形机器人灵巧手与丝杠产业链深度研究报告》或会议纪要...",
    hint: "结构化 Markdown 排版，右侧一键导出标准 Word (.docx)",
  },
  {
    id: "webpage",
    label: "做网页",
    shortLabel: "网页",
    icon: Globe,
    placeholder:
      "描述想构建的交互网页或工具，例如：做一个《光模块龙头盈利与 PE 估值弹性敏感性测算网页》...",
    hint: "实时在右侧沙箱运行交互网页，支持全屏预览与下载 .html",
  },
  {
    id: "image",
    label: "画图/配图",
    shortLabel: "画图",
    icon: ImageIcon,
    placeholder:
      "描述想生成的架构图、产业链图或信息图，例如：画一张《AI 算力光模块产业链上下游与毛利分布全景图》...",
    hint: "生成高清晰度矢量图/配图，一键导出 2x 高清 PNG 插入报告",
  },
  {
    id: "compare",
    label: "研报对比",
    shortLabel: "对比",
    icon: Scale,
    placeholder:
      "输入需要横向交叉验证的问题，例如：对比不同卖方对 1.6T 放量节奏与铜互联替代效应的分歧...",
    hint: "强制跨文档提取分歧矩阵与原文页码 [1][2] 核验",
  },
];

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
    skill: "ppt",
    badge: "做 PPT · 导出 .pptx",
    dot: "bg-indigo-500",
    title: "1.6T 光模块投委会路演 PPT",
    subtitle: "自动排版 6 页 16:9 幻灯片与盈利对比表",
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
      "做一个极简高颜值的交互网页：《AI 算力光模块龙头盈利弹性与 PE 估值敏感性测算器》，支持滑块实时调节 1.6T 出货量、毛利率与估值倍数并动态展示测算卡片和柱状对比图。",
    useKB: true,
  },
  {
    skill: "image",
    badge: "画图/配图 · 2x PNG",
    dot: "bg-teal-500",
    title: "AI 算力产业链毛利全景图",
    subtitle: "可直接粘贴进 Word / PPT 的高清信息图",
    prompt:
      "画一张清晰专业的《AI 算力与 1.6T 光模块产业链上下游分工及毛利率分布全景图》，用于插入行业深度报告。",
    useKB: true,
  },
  {
    skill: "report",
    badge: "写报告 · 导出 Word",
    dot: "bg-emerald-500",
    title: "人形机器人灵巧手深度报告",
    subtitle: "按私募行研标准成稿，附带原文页码角标",
    prompt:
      "基于知识库里的专家调研纪要，撰写一份《人形机器人灵巧手升级与行星滚柱丝杠国产替代深度跟踪报告》，包含核心零部件单价降本表与预期差分析。",
    useKB: true,
  },
  {
    skill: "compare",
    badge: "研报对比 · 寻分歧",
    dot: "bg-amber-500",
    title: "五大赛道景气与风险横评",
    subtitle: "跨本地/飞书/企微/券商底稿交叉对比",
    prompt:
      "横向对比知识库中 AI、硬科技、医药、新能源、消费五大赛道当前景气度、核心财务/产业数据与主要投资风险。",
    useKB: true,
  },
  {
    skill: "chat",
    badge: "全能办公 · 通用提效",
    dot: "bg-slate-600",
    title: "给机构 LP 的季度投研汇报邮件",
    subtitle: "专业克制的私募沟通措辞，即改即发",
    prompt:
      "帮我起草一封给私募机构 LP 的季度投研策略沟通邮件：语气专业克制、重点清晰，总结当前在 AI 算力、创新药出海与高股息消费的哑铃型配置逻辑，并提示下季度重点跟踪节点。",
    useKB: true,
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
      label: `${count} 页 16:9 演示文稿 · 支持导出 .pptx`,
      tag: "PPT",
    };
  }
  if (artifact.type === "webpage") {
    return {
      icon: Globe,
      label: "可交互单文件 HTML 应用 · 右侧实时运行",
      tag: "网页",
    };
  }
  if (artifact.type === "image") {
    return {
      icon: ImageIcon,
      label: "高清视觉信息图 · 支持一键导出 2x PNG",
      tag: "配图",
    };
  }
  return {
    icon: FileText,
    label: "结构化投研文档 · 支持一键导出 Word (.docx)",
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
  const [useKB, setUseKB] = useState(true);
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Sync canvas and skill when user selects a different historical task from the left sidebar
  useEffect(() => {
    setActiveCitation(null);
    if (activeTask) {
      setSkill(activeTask.skill || "chat");
      setUseKB(activeTask.useKnowledgeBase ?? true);
      setActiveArtifact(findLatestArtifact(activeTask));
    } else {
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

  const kbScopeLabel = useMemo(() => {
    if (!useKB && skill !== "compare") return "通用模式";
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
  }, [useKB, skill, selectedDocIds, selectedChannels, selectedSectors, documents.length]);

  const activeCanvasCitations = useMemo(
    () => findCitationsForArtifact(activeTask, activeArtifact?.id),
    [activeTask, activeArtifact?.id]
  );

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
  }) {
    const finalPrompt = (override?.prompt ?? prompt).trim();
    const finalSkill = override?.skill ?? skill;
    const finalUseKB = override?.useKB ?? (finalSkill === "compare" ? true : useKB);

    if (!finalPrompt || running) return;

    if (override) {
      setSkill(finalSkill);
      if (override.useKB !== undefined) setUseKB(override.useKB);
    }

    setPrompt("");
    setScopeOpen(false);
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
          previousArtifact: activeArtifact || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "任务执行失败", "error");
        setPrompt(finalPrompt);
        return;
      }

      const updatedTask = data.task as AgentTask;
      const newMsg = data.message as AgentMessage;
      onTaskUpdated(updatedTask);
      setAttachments([]);

      if (newMsg.artifact) {
        setActiveArtifact(newMsg.artifact);
        setActiveCitation(null);
      }
    } catch {
      notify("网络异常，请稍后重试", "error");
      setPrompt(finalPrompt);
    } finally {
      setRunning(false);
      setOptimisticUserText(null);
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
  const renderComposer = (compact: boolean) => (
    <div
      className={`surface-card bg-white transition-all focus-within:border-[#111827]/25 focus-within:shadow-[0_12px_36px_-14px_rgba(15,23,42,0.12)] ${
        compact ? "rounded-2xl p-3" : "rounded-[24px] p-4 sm:p-5"
      }`}
    >
      {/* Skill Selector Pills */}
      <div
        className={`flex items-center gap-1 overflow-x-auto pb-2.5 mb-2 border-b border-black/[0.05] ${
          compact ? "pb-2 mb-1.5" : ""
        }`}
      >
        {SKILLS.map((item) => {
          const Icon = item.icon;
          const active = skill === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSkill(item.id);
                if (item.id === "compare") setUseKB(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full whitespace-nowrap transition cursor-pointer shrink-0 ${
                compact ? "px-2.5 py-1 text-[11.5px]" : "px-3 py-1.5 text-[12.5px]"
              } ${
                active
                  ? "bg-[#111827] text-white font-semibold shadow-xs"
                  : "text-[#4B5563] font-medium hover:bg-[#F3F4F6] hover:text-[#111827]"
              }`}
            >
              <Icon className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
              {compact ? item.shortLabel : item.label}
            </button>
          );
        })}
      </div>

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
                useKB || skill === "compare"
                  ? "bg-blue-50/70 border-blue-200/80 text-blue-900 hover:bg-blue-50"
                  : "bg-[#F8F9FB] border-black/[0.07] text-[#6B7280] hover:bg-[#EEF0F4]"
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
                      开启后强制检索底稿并标注 [1] 原文页码
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={skill === "compare"}
                    onClick={() => setUseKB((v) => !v)}
                    className={`w-10 h-5.5 rounded-full transition relative cursor-pointer ${
                      useKB || skill === "compare"
                        ? "bg-[#111827]"
                        : "bg-[#D1D5DB]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-all ${
                        useKB || skill === "compare" ? "left-5" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                {(useKB || skill === "compare") && (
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
                        {(Object.keys(SOURCE_CHANNEL_META) as SourceChannel[]).map(
                          (ch) => {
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
                          }
                        )}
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
        </div>

        {/* Send Button */}
        <button
          type="button"
          disabled={running || !prompt.trim()}
          onClick={() => handleRun()}
          className="w-9 h-9 rounded-full bg-[#111827] hover:bg-blue-600 disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-white flex items-center justify-center transition shadow-xs cursor-pointer shrink-0"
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
            白同学，今天一起做什么？
          </h1>
          <p className="text-[14px] text-[#6B7280] mt-2.5 max-w-[560px] mx-auto leading-relaxed">
            像通用 AI 工作搭子一样做 PPT、写报告、做交互网页、画信息图；随时开启{" "}
            <span className="font-medium text-[#374151]">@知识库</span>{" "}
            联动全渠道底稿逐页溯源
          </p>
        </div>

        {/* Elevated Multi-Skill Composer */}
        {renderComposer(false)}

        {/* 6 Multi-Capability Starter Cards */}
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
              return (
                <div key={msg.id} className="flex justify-end animate-fade-up">
                  <div className="max-w-[90%] rounded-2xl rounded-tr-sm bg-[#EEF1F6] text-[#111827] px-4 py-3 space-y-2">
                    <div className="flex items-center gap-2 text-[11px] text-[#6B7280]">
                      <span className="font-semibold text-[#374151]">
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
            const artMeta = msg.artifact
              ? getArtifactBadgeMeta(msg.artifact)
              : null;
            const ArtIcon = artMeta?.icon || FileText;
            const isThisArtifactActive =
              Boolean(msg.artifact) && activeArtifact?.id === msg.artifact?.id && !activeCitation;

            return (
              <div key={msg.id} className="space-y-3 animate-fade-up">
                {/* Assistant Identity Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-[#111827] text-white flex items-center justify-center text-[11px] font-bold">
                      白
                    </div>
                    <span className="text-[12.5px] font-semibold text-[#111827]">
                      AI 全能搭子
                    </span>
                    {msg.modelUsed && (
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

                  {/* Subtle Actions Row */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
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
                          msg.artifact?.title || activeTask?.title || "AI 投研摘录",
                          msg.artifact?.document?.markdown || msg.content,
                          msg.citations || []
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] text-[#6B7280] hover:text-[#111827] hover:bg-black/[0.04] transition cursor-pointer"
                    >
                      <FilePenLine className="w-3.5 h-3.5" />
                      送入 Word 精修台
                    </button>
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
                <Loader2 className="w-4 h-4 animate-spin text-[#111827]" />
                <span>
                  {optimisticSkill === "ppt"
                    ? "正在编排 16:9 演示文稿结构与数据图表..."
                    : optimisticSkill === "webpage"
                      ? "正在编写并实时构建交互网页..."
                      : optimisticSkill === "image"
                        ? "正在绘制矢量高清信息图..."
                        : optimisticSkill === "report"
                          ? "正在撰写结构化文档并校对页码溯源..."
                          : "正在思考并检索相关投研底稿..."}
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
          citations={activeCanvasCitations}
          activeCitation={activeCitation}
          documents={documents}
          onClose={() => {
            setActiveArtifact(null);
            setActiveCitation(null);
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
  if (skill === "compare") return Scale;
  return MessageSquare;
}
