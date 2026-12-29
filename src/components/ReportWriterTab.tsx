"use client";

import { exportDocumentToPdf } from "@/lib/pdf-export";
import {
  ALL_SECTORS,
  REPORT_TEMPLATES,
  SOURCE_CHANNEL_META,
  type CitationRef,
  type ReportSection,
  type ReportTemplateType,
  type ResearchCard,
  type ResearchDocument,
  type ResearchReport,
  type Sector,
} from "@/lib/types";
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface ReportWriterTabProps {
  reports: ResearchReport[];
  cards: ResearchCard[];
  documents: ResearchDocument[];
  pendingInsert?: {
    title: string;
    content: string;
    citations: CitationRef[];
    nonce: number;
  } | null;
  onPendingInsertConsumed: () => void;
  onReportSaved: (report: ResearchReport) => void;
  onReportCreated: (report: ResearchReport) => void;
  onReportDeleted: (id: string) => void;
  onCardDeleted: (id: string) => void;
  onDocumentAdded: (doc: ResearchDocument) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export function ReportWriterTab({
  reports,
  cards,
  pendingInsert,
  onPendingInsertConsumed,
  onReportSaved,
  onReportCreated,
  onReportDeleted,
  onCardDeleted,
  onDocumentAdded,
  notify,
}: ReportWriterTabProps) {
  const [activeReportId, setActiveReportId] = useState<string>(
    reports[0]?.id || ""
  );
  const [draft, setDraft] = useState<ResearchReport | null>(reports[0] || null);
  const [activeSectionId, setActiveSectionId] = useState<string>(
    reports[0]?.sections[0]?.id || ""
  );
  const [leftTab, setLeftTab] = useState<"outline" | "cards">("outline");
  const [previewMode, setPreviewMode] = useState(false);
  const [showCitationsDrawer, setShowCitationsDrawer] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // New report modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSector, setNewSector] = useState<Sector>("AI");
  const [newTemplate, setNewTemplate] =
    useState<ReportTemplateType>("industry_deep");
  const [newTickers, setNewTickers] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const found = reports.find((r) => r.id === activeReportId) || reports[0] || null;
    setDraft(found ? structuredClone(found) : null);
    if (found && !found.sections.some((s) => s.id === activeSectionId)) {
      setActiveSectionId(found.sections[0]?.id || "");
    }
  }, [activeReportId, reports]);

  useEffect(() => {
    if (!pendingInsert || !draft) return;
    const targetSecId = activeSectionId || draft.sections[0]?.id;
    if (!targetSecId) return;

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((sec) => {
          if (sec.id !== targetSecId) return sec;
          const appended = sec.content.trim()
            ? `${sec.content.trim()}\n\n### ${pendingInsert.title}\n${pendingInsert.content}`
            : pendingInsert.content;
          return {
            ...sec,
            content: appended,
            citations: mergeCitations(sec.citations, pendingInsert.citations),
          };
        }),
      };
    });
    notify("已插入当前章节并关联原文出处", "success");
    onPendingInsertConsumed();
  }, [pendingInsert]);

  function mergeCitations(a: CitationRef[], b: CitationRef[]): CitationRef[] {
    const map = new Map<string, CitationRef>();
    for (const c of [...a, ...b]) {
      map.set(`${c.docId}::${c.pageNumber}`, c);
    }
    return Array.from(map.values()).map((c, idx) => ({ ...c, index: idx + 1 }));
  }

  const activeSection =
    draft?.sections.find((s) => s.id === activeSectionId) ||
    draft?.sections[0] ||
    null;

  function updateSection(secId: string, patch: Partial<ReportSection>) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === secId ? { ...s, ...patch } : s
        ),
      };
    });
  }

  function addSection() {
    if (!draft) return;
    const id = `sec-${Date.now()}`;
    setDraft({
      ...draft,
      sections: [
        ...draft.sections,
        { id, title: `新增章节 ${draft.sections.length + 1}`, content: "", citations: [] },
      ],
    });
    setActiveSectionId(id);
  }

  function removeSection(secId: string) {
    if (!draft || draft.sections.length <= 1) return;
    const remaining = draft.sections.filter((s) => s.id !== secId);
    setDraft({ ...draft, sections: remaining });
    if (activeSectionId === secId) setActiveSectionId(remaining[0].id);
  }

  function insertCardIntoActiveSection(card: ResearchCard) {
    if (!activeSection) return;
    updateSection(activeSection.id, {
      content: `${activeSection.content}\n\n### ${card.title}\n${card.content}`.trim(),
      citations: mergeCitations(activeSection.citations, card.citations),
    });
    notify(`已插入卡片「${card.title}」`, "success");
  }

  async function handleSaveReport(silent = false): Promise<ResearchReport | null> {
    if (!draft) return null;
    setSaving(true);
    try {
      const res = await fetch("/api/reports", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: draft }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: ResearchReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        notify(data.error || "保存失败", "error");
        return null;
      }
      onReportSaved(data.report);
      if (!silent) notify("已保存至云端私有空间", "success");
      return data.report;
    } catch {
      notify("保存请求失败", "error");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleExportDocx() {
    if (!draft) return;
    setExporting(true);
    try {
      await handleSaveReport(true);
      const res = await fetch("/api/reports/export-docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: draft }),
      });
      if (!res.ok) {
        notify("导出 Word 失败", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${draft.title}_${new Date().toISOString().slice(0, 10)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("标准排版 Word (.docx) 已导出下载", "success");
    } catch {
      notify("Word 导出异常", "error");
    } finally {
      setExporting(false);
    }
  }

  async function handleExportPdf() {
    if (!draft) return;
    setExporting(true);
    try {
      await handleSaveReport(true);
      const mergedMarkdown = draft.sections
        .map((s) => `## ${s.title}\n\n${s.content}`)
        .join("\n\n");
      const fileName = await exportDocumentToPdf({
        title: draft.title,
        subtitle: draft.subtitle,
        sector: draft.sector,
        author: draft.author || "白同学",
        markdown: mergedMarkdown,
        citations: allReportCitations,
      });
      notify(`正式排版 PDF 已导出：${fileName}`, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "PDF 导出异常", "error");
    } finally {
      setExporting(false);
    }
  }

  async function handleArchiveToKb() {
    if (!draft) return;
    setArchiving(true);
    try {
      const saved = await handleSaveReport(true);
      if (!saved) return;
      const res = await fetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: saved.id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        document?: ResearchDocument;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.document) {
        notify(data.error || "沉淀失败", "error");
        return;
      }
      onDocumentAdded(data.document);
      setDraft((prev) =>
        prev ? { ...prev, savedBackToKbDocId: data.document!.id } : prev
      );
      notify("本篇定稿已沉淀回云端知识库，后续可随时溯源复用", "success");
    } catch {
      notify("沉淀失败", "error");
    } finally {
      setArchiving(false);
    }
  }

  async function handleAiAssist(action: "draft_section" | "polish_section") {
    if (!draft || !activeSection) return;
    setAiLoading(true);
    try {
      const sectorCards = cards
        .filter((c) => c.sector === draft.sector)
        .slice(0, 4)
        .map((c) => `【${c.title}】\n${c.content}`);

      const res = await fetch("/api/reports/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reportTitle: draft.title,
          sector: draft.sector,
          sectionTitle: activeSection.title,
          existingContent: activeSection.content,
          instruction: aiInstruction,
          cardContents: sectorCards,
        }),
      });
      const data = (await res.json()) as {
        content?: string;
        citations?: CitationRef[];
        notice?: string;
        error?: string;
      };
      if (!res.ok || !data.content) {
        notify(data.error || "AI 撰写失败", "error");
        return;
      }

      updateSection(activeSection.id, {
        content: data.content,
        citations:
          action === "draft_section" && data.citations?.length
            ? mergeCitations(activeSection.citations, data.citations)
            : activeSection.citations,
      });
      setAiInstruction("");
      notify(
        data.notice ||
          (action === "polish_section"
            ? "已完成私募投研文风润色"
            : "已结合知识库生成带页码溯源的章节内容"),
        data.notice ? "info" : "success"
      );
    } catch {
      notify("AI 撰写请求异常", "error");
    } finally {
      setAiLoading(false);
    }
  }

  async function handleCreateReport(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const tickers = newTickers
        .split(/[,，、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim() || `${newSector}行业深度研究报告`,
          sector: newSector,
          templateType: newTemplate,
          tickers,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: ResearchReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        notify(data.error || "创建失败", "error");
        return;
      }
      onReportCreated(data.report);
      setActiveReportId(data.report.id);
      setDraft(structuredClone(data.report));
      setActiveSectionId(data.report.sections[0]?.id || "");
      setShowNewModal(false);
      setNewTitle("");
      setNewTickers("");
      notify(`已新建《${data.report.title}》`, "success");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteCurrentReport() {
    if (!draft || !confirm(`确定删除《${draft.title}》吗？`)) return;
    await fetch(`/api/reports?id=${encodeURIComponent(draft.id)}`, {
      method: "DELETE",
    });
    onReportDeleted(draft.id);
    notify("已删除该报告", "info");
  }

  const allReportCitations: CitationRef[] = [];
  if (draft) {
    const seen = new Set<string>();
    for (const sec of draft.sections) {
      for (const c of sec.citations) {
        const key = `${c.docId}::${c.pageNumber}`;
        if (!seen.has(key)) {
          seen.add(key);
          allReportCitations.push(c);
        }
      }
    }
  }

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Minimal Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/[0.06]">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={draft?.id || ""}
            onChange={(e) => setActiveReportId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white border border-black/[0.09] text-[13px] font-semibold text-[#111827] max-w-md focus:outline-none focus:border-blue-500"
          >
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                [{r.sector}] {r.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.08] text-[12.5px] font-medium text-[#374151] transition cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            新建
          </button>

          {draft && reports.length > 1 && (
            <button
              type="button"
              onClick={handleDeleteCurrentReport}
              className="p-2 rounded-xl text-[#9CA3AF] hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              title="删除当前报告"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCitationsDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] font-medium border transition cursor-pointer ${
                showCitationsDrawer
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-white text-[#4B5563] border-black/[0.08] hover:border-black/20"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              引用出处 ({allReportCitations.length})
            </button>

            <button
              type="button"
              onClick={() => handleSaveReport(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.08] text-[12.5px] font-medium text-[#374151] transition cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "保存中..." : "保存"}
            </button>

            <button
              type="button"
              onClick={handleArchiveToKb}
              disabled={archiving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-teal-50 border border-black/[0.08] text-[12.5px] font-medium text-teal-700 transition cursor-pointer"
              title="定稿回流资产库，形成复利闭环"
            >
              {draft.savedBackToKbDocId ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              沉淀入库
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-rose-600 disabled:bg-black/30 text-white text-[13px] font-medium shadow-xs transition cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              导出 PDF
            </button>

            <button
              type="button"
              onClick={handleExportDocx}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] disabled:bg-black/30 text-white text-[13px] font-medium shadow-xs transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {exporting ? "生成中..." : "导出 Word (.docx)"}
            </button>
          </div>
        )}
      </div>

      {draft && activeSection ? (
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* Calm Left Outline / Cards Rail */}
          <aside className="w-full lg:w-[250px] shrink-0 surface-card rounded-2xl p-3 flex flex-col lg:max-h-[76vh]">
            <div className="grid grid-cols-2 gap-1 bg-[#F3F4F6] p-1 rounded-xl mb-3">
              <button
                type="button"
                onClick={() => setLeftTab("outline")}
                className={`py-1.5 rounded-[9px] text-[12px] font-medium transition cursor-pointer ${
                  leftTab === "outline"
                    ? "bg-white text-[#111827] font-semibold shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                目录 ({draft.sections.length})
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("cards")}
                className={`py-1.5 rounded-[9px] text-[12px] font-medium transition cursor-pointer ${
                  leftTab === "cards"
                    ? "bg-white text-[#111827] font-semibold shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                卡片 ({cards.length})
              </button>
            </div>

            {leftTab === "outline" ? (
              <div className="space-y-1 overflow-y-auto flex-1">
                {draft.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`group rounded-xl px-2.5 py-2 text-[12.5px] transition cursor-pointer flex items-center justify-between gap-2 ${
                      sec.id === activeSection.id
                        ? "bg-[#F4F7FF] text-blue-900 font-semibold"
                        : "text-[#4B5563] hover:bg-black/[0.035]"
                    }`}
                  >
                    <span className="truncate">
                      <span className="text-[11px] text-[#9CA3AF] mr-1.5 tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      {sec.title}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSection(sec.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-[#9CA3AF] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addSection}
                  className="w-full mt-2 py-2 rounded-xl border border-dashed border-black/15 hover:border-blue-400 text-[12px] font-medium text-[#6B7280] hover:text-blue-600 flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加章节
                </button>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto flex-1">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl border border-black/[0.07] bg-[#FAFBFD] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#6B7280]">
                        {card.sector} · {card.category}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/cards?id=${encodeURIComponent(card.id)}`, {
                            method: "DELETE",
                          });
                          onCardDeleted(card.id);
                        }}
                        className="text-[#9CA3AF] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[12.5px] font-semibold text-[#111827] leading-snug">
                      {card.title}
                    </div>
                    <p className="text-[11.5px] text-[#6B7280] line-clamp-2 leading-relaxed">
                      {card.content}
                    </p>
                    <button
                      type="button"
                      onClick={() => insertCardIntoActiveSection(card)}
                      className="w-full py-1.5 rounded-lg bg-[#111827] hover:bg-blue-600 text-white text-[11.5px] font-medium transition cursor-pointer"
                    >
                      + 插入本章
                    </button>
                  </div>
                ))}
                {cards.length === 0 && (
                  <div className="text-center text-[12px] text-[#9CA3AF] py-8">
                    暂无卡片，可在「溯源问答」一键沉淀素材。
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Serene Paper Writing Sheet */}
          <section className="flex-1 min-w-0 surface-card rounded-2xl px-6 sm:px-9 py-7 space-y-5">
            {/* Inline Document Title & Subtitle */}
            <div className="space-y-2 pb-4 border-b border-black/[0.06]">
              <div className="flex items-center gap-2 text-[12px] text-[#6B7280]">
                <select
                  value={draft.sector}
                  onChange={(e) =>
                    setDraft({ ...draft, sector: e.target.value as Sector })
                  }
                  className="bg-[#F3F4F6] text-[#111827] font-semibold px-2 py-0.5 rounded-md text-[12px] focus:outline-none"
                >
                  {ALL_SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}赛道
                    </option>
                  ))}
                </select>
                <span>·</span>
                <span>研究员：{draft.author || "白同学"}</span>
                <span>·</span>
                <span className="tabular-nums">{draft.updatedAt.slice(0, 10)}</span>
              </div>

              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full text-[22px] font-bold tracking-[-0.025em] text-[#111827] bg-transparent focus:outline-none"
                placeholder="输入行业研究报告标题..."
              />

              <input
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                className="w-full text-[13.5px] text-[#6B7280] bg-transparent focus:outline-none"
                placeholder="副标题或核心摘要..."
              />
            </div>

            {/* Active Section Header + Mode Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={activeSection.title}
                onChange={(e) =>
                  updateSection(activeSection.id, { title: e.target.value })
                }
                className="flex-1 text-[17px] font-bold text-[#111827] bg-transparent focus:outline-none"
              />
              <div className="inline-flex rounded-xl bg-[#F3F4F6] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[12px] font-medium cursor-pointer ${
                    !previewMode
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#6B7280]"
                  }`}
                >
                  <PenLine className="w-3 h-3" /> 撰写
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[9px] text-[12px] font-medium cursor-pointer ${
                    previewMode
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#6B7280]"
                  }`}
                >
                  <Eye className="w-3 h-3" /> 预览
                </button>
              </div>
            </div>

            {/* Quiet AI Assist Strip */}
            <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.07] p-2.5 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                placeholder="可选：告诉 AI 本章侧重点（如：补充 2026-2027 盈利对比表与预期差）..."
                className="flex-1 px-2.5 py-1.5 bg-transparent text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleAiAssist("draft_section")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-blue-600 disabled:bg-black/30 text-white text-[12px] font-medium transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiLoading ? "生成中..." : "AI 查库写本章"}
                </button>
                <button
                  type="button"
                  disabled={aiLoading || !activeSection.content.trim()}
                  onClick={() => handleAiAssist("polish_section")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F3F4F6] disabled:opacity-40 border border-black/[0.08] text-[#374151] text-[12px] font-medium transition cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  润色
                </button>
              </div>
            </div>

            {/* Paper Body */}
            {previewMode ? (
              <div className="min-h-[420px] py-2">
                {activeSection.content.trim() ? (
                  <MarkdownRenderer content={activeSection.content} />
                ) : (
                  <div className="text-[13px] text-[#9CA3AF] text-center py-20">
                    本章暂无正文，点击上方「AI 查库写本章」或切回撰写模式开始记录。
                  </div>
                )}
              </div>
            ) : (
              <textarea
                rows={17}
                value={activeSection.content}
                onChange={(e) =>
                  updateSection(activeSection.id, { content: e.target.value })
                }
                placeholder="开始撰写行研正文，支持 Markdown 财务表格与 [1][2] 溯源角标，导出 Word 时自动排版为标准机构样式..."
                className="w-full bg-transparent text-[14.5px] text-[#1F2937] leading-[1.85] placeholder:text-[#9CA3AF] focus:outline-none resize-y min-h-[400px]"
              />
            )}
          </section>

          {/* Optional Collapsible Citations Drawer */}
          {showCitationsDrawer && (
            <aside className="w-full lg:w-[290px] shrink-0 surface-card rounded-2xl p-4 space-y-3 lg:max-h-[76vh] overflow-y-auto animate-fade-up">
              <div className="flex items-center justify-between pb-2 border-b border-black/[0.06]">
                <span className="text-[13px] font-semibold text-[#111827]">
                  本文数据来源 ({allReportCitations.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowCitationsDrawer(false)}
                  className="text-[#9CA3AF] hover:text-[#111827] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11.5px] text-[#6B7280] leading-relaxed">
                导出 Word 时将自动附在报告末尾作为规范尾注清单。
              </p>
              <div className="space-y-2">
                {allReportCitations.map((c, idx) => (
                  <div
                    key={`${c.docId}-${c.pageNumber}`}
                    className="rounded-xl bg-[#F8F9FB] border border-black/[0.06] p-3 text-[12px]"
                  >
                    <div className="font-semibold text-[#111827] leading-snug mb-1">
                      <span className="text-blue-600 mr-1">[{idx + 1}]</span>
                      {c.docTitle}
                    </div>
                    <div className="text-[11px] text-[#6B7280] mb-1">
                      {c.anchorLabel} · {SOURCE_CHANNEL_META[c.sourceChannel]?.shortLabel}
                    </div>
                    <p className="text-[11.5px] text-[#6B7280] line-clamp-2">
                      {c.excerpt}
                    </p>
                  </div>
                ))}
                {allReportCitations.length === 0 && (
                  <div className="text-center text-[12px] text-[#9CA3AF] py-8">
                    使用 AI 查库撰写或插入卡片后，来源会自动汇聚在此。
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      ) : (
        <div className="surface-card rounded-2xl p-12 text-center">
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="px-5 py-2.5 rounded-xl bg-[#111827] text-white text-[13.5px] font-medium cursor-pointer"
          >
            + 新建行业研究报告
          </button>
        </div>
      )}

      {/* New Report Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="surface-card rounded-[22px] w-full max-w-lg p-6 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[16px] font-bold text-[#111827]">
                新建私募证券行研报告
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReport} className="space-y-4">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="输入报告标题（如：2027年人形机器人灵巧手产业链深度研究）"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13.5px] focus:bg-white focus:outline-none focus:border-blue-500"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newSector}
                  onChange={(e) => setNewSector(e.target.value as Sector)}
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[13px]"
                >
                  {ALL_SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}赛道
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newTickers}
                  onChange={(e) => setNewTickers(e.target.value)}
                  placeholder="重点标的（逗号分隔）"
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[13px]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[#6B7280]">
                  选择二级投研模板骨架
                </div>
                {(
                  Object.entries(REPORT_TEMPLATES) as [
                    ReportTemplateType,
                    (typeof REPORT_TEMPLATES)[ReportTemplateType],
                  ][]
                ).map(([key, tpl]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setNewTemplate(key)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      newTemplate === key
                        ? "bg-blue-50/70 border-blue-400"
                        : "bg-[#FAFBFD] border-black/[0.07] hover:border-black/20"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-[#111827]">
                      {tpl.name}
                    </div>
                    <div className="text-[11.5px] text-[#6B7280] mt-0.5">
                      {tpl.desc}
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl text-[13px] font-medium text-[#4B5563] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[13px] font-medium cursor-pointer"
                >
                  {creating ? "创建中..." : "创建报告"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
