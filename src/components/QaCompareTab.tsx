"use client";

import {
  ALL_SECTORS,
  SOURCE_CHANNEL_META,
  type CitationRef,
  type ResearchCard,
  type ResearchDocument,
  type Sector,
  type SourceChannel,
} from "@/lib/types";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronDown,
  Download,
  FilePenLine,
  FileText,
  Filter,
  Newspaper,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface QaTurn {
  id: string;
  mode: "qa" | "compare";
  question: string;
  answer: string;
  citations: CitationRef[];
  modelUsed: string;
  engine: string;
  notice?: string;
}

interface QaCompareTabProps {
  documents: ResearchDocument[];
  briefCount: number;
  hasCustomApiKey: boolean;
  initialSelectedDocIds?: string[];
  initialMode?: "qa" | "compare";
  initialPrompt?: string;
  onCardCreated: (card: ResearchCard) => void;
  onSendAnswerToReport: (
    title: string,
    content: string,
    citations: CitationRef[]
  ) => void;
  onOpenFrontier: () => void;
  onOpenSettings: () => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const QUICK_STARTERS = [
  {
    tag: "AI 算力",
    dot: "bg-blue-500",
    mode: "qa" as const,
    title: "中际旭创与新易盛 2026-2027 盈利预测与铜互联分歧",
    q: "汇总知识库中中际旭创、新易盛、天孚通信 2026-2027 年盈利预测和毛利率，并说明铜互联替代的核心卖方分歧点。",
  },
  {
    tag: "硬科技",
    dot: "bg-indigo-500",
    mode: "qa" as const,
    title: "人形机器人灵巧手降本瓶颈与零部件预期差",
    q: "人形机器人灵巧手升级到 22 自由度后，核心零部件（丝杠、空心杯电机、六维力传感器）的降本瓶颈和预期差是什么？",
  },
  {
    tag: "多研报对比",
    dot: "bg-emerald-500",
    mode: "compare" as const,
    title: "横向对比五大赛道当前景气度、数据与核心风险",
    q: "请横向对比知识库中 AI光模块、人形机器人、创新药出海、固态电池和高端白酒五个赛道的景气度、关键财务/空间数据与核心分歧风险。",
  },
  {
    tag: "消费追踪",
    dot: "bg-amber-500",
    mode: "qa" as const,
    title: "春节前高端白酒批价、渠道库存与高股息逻辑",
    q: "梳理春节前飞天茅台、普五、青花20、国窖1573的批价、渠道库存及高股息配置逻辑。",
  },
];

export function QaCompareTab({
  documents,
  briefCount,
  hasCustomApiKey,
  initialSelectedDocIds,
  initialMode,
  initialPrompt,
  onCardCreated,
  onSendAnswerToReport,
  onOpenFrontier,
  onOpenSettings,
  notify,
}: QaCompareTabProps) {
  const [mode, setMode] = useState<"qa" | "compare">(initialMode || "qa");
  const [selectedSectors, setSelectedSectors] = useState<Sector[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<SourceChannel[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(
    initialSelectedDocIds || []
  );
  const [scopeOpen, setScopeOpen] = useState(false);

  const [input, setInput] = useState(initialPrompt || "");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(null);

  useEffect(() => {
    if (initialSelectedDocIds && initialSelectedDocIds.length > 0) {
      setSelectedDocIds(initialSelectedDocIds);
    }
  }, [initialSelectedDocIds]);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialPrompt) setInput(initialPrompt);
  }, [initialPrompt]);

  function toggleSector(sec: Sector) {
    setSelectedSectors((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  }

  function toggleChannel(ch: SourceChannel) {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  }

  function toggleDoc(id: string) {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]
    );
  }

  const scopeLabel =
    selectedDocIds.length > 0
      ? `指定 ${selectedDocIds.length} 篇底稿`
      : selectedSectors.length > 0 || selectedChannels.length > 0
        ? `已筛选 (${selectedSectors.length + selectedChannels.length} 项)`
        : `全库 ${documents.length} 篇资料`;

  async function runQuery(customPrompt?: string, customMode?: "qa" | "compare") {
    const q = (customPrompt ?? input).trim();
    const m = customMode ?? mode;
    if (!q) return;

    setScopeOpen(false);
    setLoading(true);
    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          mode: m,
          sectors: selectedDocIds.length > 0 ? undefined : selectedSectors,
          sourceChannels:
            selectedDocIds.length > 0 ? undefined : selectedChannels,
          docIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        citations?: CitationRef[];
        modelUsed?: string;
        engine?: string;
        notice?: string;
        error?: string;
      };

      if (!res.ok || !data.answer) {
        notify(data.error || "检索失败，请重试", "error");
        return;
      }

      const newTurn: QaTurn = {
        id: `turn-${Date.now()}`,
        mode: m,
        question: q,
        answer: data.answer,
        citations: data.citations || [],
        modelUsed: data.modelUsed || "AI",
        engine: data.engine || "gateway",
        notice: data.notice,
      };
      setTurns((prev) => [...prev, newTurn]);
      if (newTurn.citations.length > 0) {
        setActiveCitation(newTurn.citations[0]);
      }
      if (!customPrompt) setInput("");
    } catch {
      notify("网络请求异常，请稍后重试", "error");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runQuery();
  }

  async function saveTurnAsCard(turn: QaTurn) {
    try {
      const sector = turn.citations[0]?.sector || "AI";
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: turn.question.slice(0, 42),
          sector,
          category: turn.mode === "compare" ? "卖方分歧" : "核心论点",
          content: turn.answer,
          citations: turn.citations,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        card?: ResearchCard;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.card) {
        notify(data.error || "保存卡片失败", "error");
        return;
      }
      onCardCreated(data.card);
      notify("已存入投研卡片池，撰写 Word 报告时可直接插入", "success");
    } catch {
      notify("保存卡片失败", "error");
    }
  }

  const inspectedDoc = activeCitation
    ? documents.find((d) => d.id === activeCitation.docId) || null
    : null;
  const inspectedPage =
    inspectedDoc && activeCitation
      ? inspectedDoc.pages.find(
          (p) => p.pageNumber === activeCitation.pageNumber
        ) || inspectedDoc.pages[0]
      : null;

  // Scope Popover Panel (reused in Hero and Thread)
  const scopePopover = scopeOpen && (
    <div className="absolute left-0 bottom-full mb-2 w-[340px] sm:w-[420px] z-40 surface-card rounded-2xl p-4 shadow-2xl border border-black/[0.1] animate-fade-up">
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-black/[0.06]">
        <span className="text-[12.5px] font-semibold text-[#111827]">
          自定义知识库检索范围
        </span>
        <div className="flex items-center gap-2">
          {(selectedDocIds.length > 0 ||
            selectedSectors.length > 0 ||
            selectedChannels.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setSelectedDocIds([]);
                setSelectedSectors([]);
                setSelectedChannels([]);
              }}
              className="text-[11.5px] text-blue-600 hover:underline cursor-pointer"
            >
              恢复全库
            </button>
          )}
          <button
            type="button"
            onClick={() => setScopeOpen(false)}
            className="p-0.5 text-[#9CA3AF] hover:text-[#111827] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
        <div>
          <div className="text-[11px] font-medium text-[#6B7280] mb-1.5">
            按来源筛选
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(SOURCE_CHANNEL_META) as SourceChannel[]).map((ch) => {
              const active = selectedChannels.includes(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => toggleChannel(ch)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition cursor-pointer ${
                    active
                      ? "bg-[#111827] text-white border-[#111827]"
                      : "bg-[#F8F9FB] text-[#4B5563] border-black/[0.07] hover:border-black/20"
                  }`}
                >
                  {SOURCE_CHANNEL_META[ch].shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#6B7280] mb-1.5">
            按赛道筛选
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_SECTORS.map((sec) => {
              const active = selectedSectors.includes(sec);
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => toggleSector(sec)}
                  className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-[#F8F9FB] text-[#4B5563] border-black/[0.07] hover:border-black/20"
                  }`}
                >
                  {sec}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-black/[0.06]">
          <div className="text-[11px] font-medium text-[#6B7280] mb-1.5">
            或直接勾选指定研报 / 纪要（{selectedDocIds.length || "全部"}）
          </div>
          <div className="space-y-1">
            {documents.map((doc) => {
              const checked = selectedDocIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl text-[12px] flex items-center gap-2 transition cursor-pointer ${
                    checked
                      ? "bg-blue-50 text-blue-950 font-medium"
                      : "hover:bg-[#F8F9FB] text-[#374151]"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "border-black/20 bg-white"
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate flex-1">{doc.title}</span>
                  <span className="text-[10.5px] text-[#9CA3AF] shrink-0">
                    {doc.sector}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  // ==================== EMPTY HERO STATE (Perplexity / Claude elegance) ====================
  if (turns.length === 0) {
    return (
      <div className="min-h-[82vh] flex flex-col items-center justify-center max-w-[760px] mx-auto py-8 animate-fade-up">
        {/* Subtle Morning Brief Pill */}
        <button
          type="button"
          onClick={onOpenFrontier}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-black/[0.08] hover:border-black/[0.16] shadow-xs text-[12.5px] text-[#4B5563] hover:text-[#111827] mb-7 transition cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <Newspaper className="w-3.5 h-3.5 text-[#6B7280]" />
          <span>今日五大赛道早报已聚合 {briefCount} 条前沿动态</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
        </button>

        {/* Clean Serene Hero Heading */}
        <h1 className="text-[30px] sm:text-[36px] font-bold tracking-[-0.035em] text-[#111827] text-center leading-tight mb-3">
          白同学，今天研究哪个赛道？
        </h1>
        <p className="text-[14.5px] text-[#6B7280] text-center mb-8 max-w-lg">
          跨本地底稿、飞书 / Notion / 企微与券商研报联合检索，每条财务数据强制标注原文页码
        </p>

        {/* Signature Floating Composer */}
        <form
          onSubmit={handleSubmit}
          className="w-full surface-card rounded-[22px] p-3.5 sm:p-4 focus-within:border-blue-500/40 focus-within:ring-4 focus-within:ring-blue-500/[0.07] transition relative"
        >
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                runQuery();
              }
            }}
            placeholder={
              mode === "compare"
                ? "输入需要横向对比的标的、指标或卖方观点分歧..."
                : "直接提问查数据、查口径或拆解研报（Enter 发送，Shift+Enter 换行）..."
            }
            className="w-full resize-none bg-transparent px-2 pt-1 pb-2 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] leading-relaxed focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.05]">
            <div className="flex flex-wrap items-center gap-1.5 relative">
              {/* Mode Segmented Pill */}
              <div className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("qa")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[12px] font-medium transition cursor-pointer ${
                    mode === "qa"
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  深度问答
                </button>
                <button
                  type="button"
                  onClick={() => setMode("compare")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[12px] font-medium transition cursor-pointer ${
                    mode === "compare"
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  多研报对比
                </button>
              </div>

              {/* Scope Picker Popover Trigger */}
              <button
                type="button"
                onClick={() => setScopeOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F8F9FB] hover:bg-[#F3F4F6] border border-black/[0.07] text-[12px] font-medium text-[#374151] transition cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-[#6B7280]" />
                {scopeLabel}
                <ChevronDown className="w-3.5 h-3.5 text-[#9CA3AF]" />
              </button>

              {scopePopover}
            </div>

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="发送提问"
              className="w-9 h-9 rounded-full bg-[#111827] hover:bg-blue-600 disabled:bg-black/15 text-white flex items-center justify-center transition shadow-xs cursor-pointer shrink-0"
            >
              {loading ? (
                <Sparkles className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </form>

        {/* Clean 2x2 Suggestion Grid */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-5">
          {QUICK_STARTERS.map((s) => (
            <button
              key={s.title}
              type="button"
              disabled={loading}
              onClick={() => {
                setMode(s.mode);
                runQuery(s.q, s.mode);
              }}
              className="text-left p-3.5 rounded-2xl bg-white/80 hover:bg-white border border-black/[0.06] hover:border-black/[0.14] hover:shadow-sm transition group cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#6B7280]">
                  <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                  {s.tag}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#D1D5DB] group-hover:text-[#111827] group-hover:translate-x-0.5 transition" />
              </div>
              <div className="text-[13px] font-medium text-[#1F2937] leading-snug">
                {s.title}
              </div>
            </button>
          ))}
        </div>

        {/* Gentle BYOK Notice */}
        {!hasCustomApiKey && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-8 inline-flex items-center gap-1.5 text-[12px] text-[#6B7280] hover:text-blue-600 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            当前为本地检索溯源模式 · 点击填入你的 DeepSeek / 通义千问 API Key 解锁深度 AI 分析 →
          </button>
        )}
      </div>
    );
  }

  // ==================== ACTIVE THREAD STATE (Spacious 2-Column Perplexity Reader) ====================
  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start animate-fade-up">
      {/* Main Answer Thread */}
      <div
        className={`flex-1 min-w-0 flex flex-col gap-5 ${
          activeCitation ? "w-full lg:w-[62%]" : "max-w-[820px] mx-auto w-full"
        }`}
      >
        {/* Top Clean Thread Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-black/[0.06]">
          <div className="flex items-center gap-2 text-[12.5px] text-[#6B7280]">
            <span className="font-semibold text-[#111827]">投研问答记录</span>
            <span>·</span>
            <span>{scopeLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTurns([]);
              setActiveCitation(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium text-[#4B5563] hover:text-[#111827] hover:bg-black/[0.04] transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> 新对话
          </button>
        </div>

        {/* Turns List */}
        <div className="space-y-8 pb-10">
          {turns.map((turn) => (
            <div key={turn.id} className="space-y-4">
              {/* Question Heading (Perplexity style) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[11.5px] text-[#6B7280]">
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.05] text-[#374151] font-medium">
                    {turn.mode === "compare" ? "多研报对比" : "溯源问答"}
                  </span>
                  <span>{turn.modelUsed}</span>
                </div>
                <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#111827] leading-snug">
                  {turn.question}
                </h2>
              </div>

              {/* Perplexity-style Horizontal Source Pills */}
              {turn.citations.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {turn.citations.slice(0, 6).map((c) => {
                    const isActive =
                      activeCitation?.docId === c.docId &&
                      activeCitation?.pageNumber === c.pageNumber;
                    return (
                      <button
                        key={c.index}
                        type="button"
                        onClick={() => setActiveCitation(c)}
                        className={`shrink-0 max-w-[220px] text-left px-3 py-2 rounded-xl border transition cursor-pointer ${
                          isActive
                            ? "bg-blue-50 border-blue-400 shadow-xs"
                            : "bg-white border-black/[0.07] hover:border-black/[0.16]"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 mb-0.5">
                          <span>[{c.index}]</span>
                          <span className="text-[#6B7280] font-normal">
                            {c.anchorLabel}
                          </span>
                        </div>
                        <div className="text-[12px] font-medium text-[#111827] truncate">
                          {c.docTitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Answer Card */}
              <div className="surface-card rounded-2xl p-6">
                {turn.notice && (
                  <div className="mb-4 rounded-xl bg-amber-50/80 border border-amber-200/80 px-3.5 py-2.5 text-[12px] text-amber-900 flex items-center justify-between gap-3">
                    <span>{turn.notice}</span>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="shrink-0 font-semibold text-amber-800 underline cursor-pointer"
                    >
                      去配置 Key
                    </button>
                  </div>
                )}

                <MarkdownRenderer
                  content={turn.answer}
                  onCitationClick={(idx) => {
                    const found = turn.citations.find((c) => c.index === idx);
                    if (found) setActiveCitation(found);
                  }}
                />

                {/* Quiet Footer Actions */}
                <div className="mt-5 pt-3.5 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#9CA3AF]">
                    点击任意数字角标可核验原文页码
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => saveTurnAsCard(turn)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] text-[12px] font-medium transition cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      存为投研卡片
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendAnswerToReport(
                          turn.question.slice(0, 28),
                          turn.answer,
                          turn.citations
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-emerald-700 text-white text-[12px] font-medium transition cursor-pointer"
                    >
                      <FilePenLine className="w-3.5 h-3.5" />
                      送入 Word 报告
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Sticky Follow-up Composer */}
        <form
          onSubmit={handleSubmit}
          className="sticky bottom-4 surface-card rounded-2xl p-2.5 shadow-xl border border-black/[0.1] relative"
        >
          <div className="flex items-end gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setScopeOpen((v) => !v)}
                className="h-9 px-2.5 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[12px] font-medium text-[#374151] flex items-center gap-1 cursor-pointer"
                title="调整检索范围"
              >
                <Filter className="w-3.5 h-3.5" />
              </button>
              {scopePopover}
            </div>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="继续追问数据细节、毛利率假设或发起多文档对比..."
              className="flex-1 h-9 px-2 bg-transparent text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-9 px-4 rounded-xl bg-[#111827] hover:bg-blue-600 disabled:bg-black/20 text-white text-[12.5px] font-medium flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              {loading ? "检索中..." : "追问"}
              {!loading && <ArrowUp className="w-3.5 h-3.5" />}
            </button>
          </div>
        </form>
      </div>

      {/* Sliding Right Source Citation Inspector */}
      {activeCitation && inspectedDoc && inspectedPage && (
        <aside className="w-full lg:w-[38%] lg:sticky lg:top-6 surface-card rounded-2xl flex flex-col max-h-[84vh] animate-fade-up">
          <div className="px-5 py-4 border-b border-black/[0.06] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-[13px] font-semibold text-[#111827] truncate">
                原文溯源 · 引用 [{activeCitation.index}]
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {inspectedDoc.rawBlobPath && (
                <a
                  href={`/api/documents/${inspectedDoc.id}?raw=1`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[11.5px] font-medium text-[#374151]"
                >
                  <Download className="w-3 h-3" /> 原文件
                </a>
              )}
              <button
                type="button"
                onClick={() => setActiveCitation(null)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#111827] hover:bg-black/[0.05] cursor-pointer"
                title="收起溯源面板"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5 overflow-y-auto space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11.5px] text-[#6B7280]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                  <FileText className="w-3 h-3" />
                  {inspectedPage.anchorLabel}
                </span>
                <span>{SOURCE_CHANNEL_META[inspectedDoc.sourceChannel].label}</span>
                <span>·</span>
                <span className="tabular-nums">{inspectedDoc.publishDate}</span>
              </div>
              <h3 className="text-[14.5px] font-semibold text-[#111827] leading-snug">
                {inspectedDoc.title}
              </h3>
              <div className="text-[12px] text-[#6B7280]">
                {inspectedDoc.brokerOrAuthor}
              </div>
            </div>

            <div className="rounded-xl bg-[#FAFBFD] border border-blue-200/80 p-4">
              <MarkdownRenderer content={inspectedPage.content} compact />
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
