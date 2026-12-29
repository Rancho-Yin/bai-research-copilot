"use client";

import {
  SOURCE_CHANNEL_META,
  type AgentArtifact,
  type CitationRef,
  type PptSlideSpec,
  type ResearchDocument,
} from "@/lib/types";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePenLine,
  FileText,
  Globe,
  Image as ImageIcon,
  Presentation,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface ArtifactCanvasProps {
  artifact: AgentArtifact | null;
  citations?: CitationRef[];
  activeCitation: CitationRef | null;
  documents: ResearchDocument[];
  onClose: () => void;
  onSelectCitation: (c: CitationRef | null) => void;
  onOpenInReportWriter?: (
    title: string,
    markdown: string,
    citations: CitationRef[]
  ) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

function SlidePreviewStage({
  slide,
  index,
  total,
  deckTitle,
  author,
  date,
}: {
  slide: PptSlideSpec;
  index: number;
  total: number;
  deckTitle: string;
  author: string;
  date: string;
}) {
  if (slide.layout === "cover" || index === 0) {
    return (
      <div className="aspect-[16/9] w-full rounded-xl bg-gradient-to-br from-[#0B1222] via-[#132040] to-[#1E293B] text-white p-7 sm:p-9 flex flex-col justify-between shadow-lg border border-black/15 overflow-hidden relative">
        <div
          className="pointer-events-none absolute -right-20 -top-20 w-72 h-72 rounded-full opacity-25"
          style={{
            background:
              "radial-gradient(circle, rgba(96,165,250,0.6) 0%, transparent 70%)",
          }}
        />
        <div className="relative z-10 mt-3">
          <div className="w-10 h-1 rounded-full bg-blue-400 mb-4" />
          <div className="text-[11px] font-bold tracking-widest text-blue-300 uppercase mb-2.5">
            {slide.eyebrow || "PRIVATE SECURITIES ROADSHOW"}
          </div>
          <h2 className="text-[22px] sm:text-[26px] font-bold leading-snug tracking-[-0.02em] text-white max-w-[92%]">
            {slide.title}
          </h2>
          {slide.subtitle && (
            <p className="text-[13px] text-slate-300 mt-3 leading-relaxed max-w-[85%]">
              {slide.subtitle}
            </p>
          )}
        </div>
        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 pt-3 border-t border-white/10">
          <span>
            研究员：{author || "白同学"} · {date}
          </span>
          <span className="tabular-nums">
            {index + 1} / {total}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[360px] aspect-[16/9] w-full rounded-xl bg-white text-[#111827] p-5 sm:p-6 flex flex-col justify-between shadow-md border border-black/[0.08] overflow-hidden relative">
      <div className="absolute top-0 left-0 right-0 h-1 bg-blue-600" />
      <div className="min-h-0 flex-1 flex flex-col">
        {slide.eyebrow && (
          <div className="text-[10.5px] font-bold text-blue-600 tracking-wide mb-0.5">
            {slide.eyebrow}
          </div>
        )}
        <h3 className="text-[16.5px] sm:text-[18px] font-bold text-[#111827] pb-2 border-b border-black/[0.07] leading-snug">
          {slide.title}
        </h3>

        <div className="mt-3 flex-1 overflow-y-auto pr-1 space-y-2.5">
          {slide.layout === "metrics" && slide.metrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {slide.metrics.slice(0, 4).map((m, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-[#F8F9FB] border border-black/[0.07] p-2.5"
                >
                  <div className="text-[10px] text-[#6B7280] truncate">{m.label}</div>
                  <div className="text-[14.5px] font-extrabold text-[#111827] mt-1 tabular-nums whitespace-nowrap">
                    {m.value}
                  </div>
                  {m.delta && (
                    <div className="text-[9.5px] font-semibold text-teal-700 mt-0.5 truncate">
                      {m.delta}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {slide.layout === "table" &&
            slide.tableHeaders &&
            slide.tableRows && (
              <div className="overflow-x-auto rounded-lg border border-black/[0.08]">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#0F172A] text-white">
                      {slide.tableHeaders.map((h, hi) => (
                        <th key={hi} className="px-2.5 py-1.5 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {slide.tableRows.slice(0, 6).map((row, ri) => (
                      <tr
                        key={ri}
                        className={ri % 2 === 0 ? "bg-white" : "bg-[#F8F9FB]"}
                      >
                        {slide.tableHeaders!.map((_, ci) => (
                          <td
                            key={ci}
                            className={`px-2.5 py-1.5 ${
                              ci === 0
                                ? "font-semibold text-[#111827]"
                                : "text-[#374151]"
                            }`}
                          >
                            {row[ci] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

          {slide.layout === "two_col" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#F8F9FB] border border-black/[0.07] p-3.5">
                <div className="text-[12.5px] font-bold text-blue-700 mb-2">
                  {slide.leftTitle || "核心驱动与优势"}
                </div>
                <ul className="space-y-1.5 text-[11.5px] text-[#374151] list-disc pl-4 leading-relaxed">
                  {(slide.leftBullets || []).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-[#F8F9FB] border border-black/[0.07] p-3.5">
                <div className="text-[12.5px] font-bold text-teal-700 mb-2">
                  {slide.rightTitle || "分歧与风险边界"}
                </div>
                <ul className="space-y-1.5 text-[11.5px] text-[#374151] list-disc pl-4 leading-relaxed">
                  {(slide.rightBullets || []).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {slide.bullets &&
            slide.bullets.length > 0 &&
            slide.layout !== "two_col" && (
              <ul className="space-y-1.5 text-[11.5px] text-[#374151] list-disc pl-4 leading-snug">
                {slide.bullets.slice(0, slide.layout === "metrics" ? 2 : 5).map((b, i) => (
                  <li key={i} className="line-clamp-2">{b}</li>
                ))}
              </ul>
            )}
        </div>

        {slide.takeaway && (
          <div className="mt-3 rounded-lg bg-blue-50/80 border border-blue-200/80 px-3 py-1.5 text-[11px] font-medium text-blue-950">
            <span className="font-bold mr-1">核心结论：</span>
            {slide.takeaway}
          </div>
        )}
      </div>

      <div className="pt-2 mt-2 border-t border-black/[0.05] flex items-center justify-between text-[10px] text-[#9CA3AF]">
        <span className="truncate max-w-[75%]">{deckTitle} · 白同学投研工作台</span>
        <span className="tabular-nums">
          {index + 1} / {total}
        </span>
      </div>
    </div>
  );
}

export function ArtifactCanvas({
  artifact,
  citations = [],
  activeCitation,
  documents,
  onClose,
  onSelectCitation,
  onOpenInReportWriter,
  notify,
}: ArtifactCanvasProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [viewMode, setViewMode] = useState<"preview" | "source">("preview");
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSlideIdx(0);
    setViewMode("preview");
  }, [artifact?.id]);

  // Citation Inspector Mode takes priority when user explicitly clicks [1]
  if (activeCitation) {
    const doc = documents.find((d) => d.id === activeCitation.docId);
    const page =
      doc?.pages.find((p) => p.pageNumber === activeCitation.pageNumber) ||
      doc?.pages[0];

    return (
      <aside className="w-full lg:w-[46%] lg:sticky lg:top-6 surface-card rounded-2xl flex flex-col max-h-[85vh] animate-fade-up">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-[13px] font-semibold text-[#111827] truncate">
              原文页码溯源 · 引用 [{activeCitation.index}]
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {artifact && (
              <button
                type="button"
                onClick={() => onSelectCitation(null)}
                className="px-2.5 py-1 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[11.5px] font-medium text-[#111827] cursor-pointer"
              >
                返回作品画布
              </button>
            )}
            {doc?.rawBlobPath && (
              <a
                href={`/api/documents/${doc.id}?raw=1`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11.5px] font-medium"
              >
                <Download className="w-3 h-3" /> 原件
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                onSelectCitation(null);
                if (!artifact) onClose();
              }}
              className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#111827] hover:bg-black/[0.05] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {doc && page ? (
          <div className="p-5 overflow-y-auto space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11.5px] text-[#6B7280]">
                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold">
                  {page.anchorLabel}
                </span>
                <span>{SOURCE_CHANNEL_META[doc.sourceChannel].label}</span>
                <span>·</span>
                <span className="tabular-nums">{doc.publishDate}</span>
              </div>
              <h3 className="text-[15px] font-semibold text-[#111827]">
                {doc.title}
              </h3>
              <div className="text-[12px] text-[#6B7280]">{doc.brokerOrAuthor}</div>
            </div>
            <div className="rounded-xl bg-[#FAFBFD] border border-blue-200/80 p-4">
              <MarkdownRenderer content={page.content} compact />
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-[13px] text-[#9CA3AF]">
            未能定位该原文片段
          </div>
        )}
      </aside>
    );
  }

  if (!artifact) return null;

  async function handleExportPptx() {
    if (!artifact?.ppt) return;
    setExporting(true);
    try {
      const res = await fetch("/api/artifacts/export-pptx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deck: artifact.ppt }),
      });
      if (!res.ok) {
        notify("导出 PowerPoint 失败", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${artifact.ppt.title}_${new Date().toISOString().slice(0, 10)}.pptx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("已导出标准 PowerPoint (.pptx) 文件", "success");
    } finally {
      setExporting(false);
    }
  }

  async function handleExportDocx() {
    if (!artifact?.document) return;
    setExporting(true);
    try {
      const res = await fetch("/api/artifacts/export-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: artifact.document, citations }),
      });
      if (!res.ok) {
        notify("导出 Word 失败", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${artifact.document.title}_${new Date().toISOString().slice(0, 10)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("已导出标准 Word (.docx) 文件", "success");
    } finally {
      setExporting(false);
    }
  }

  function handleDownloadHtml() {
    if (!artifact?.webpage) return;
    const blob = new Blob([artifact.webpage.html], {
      type: "text/html;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artifact.webpage.title}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify("已下载交互网页 .html 文件", "success");
  }

  function handleOpenHtmlNewTab() {
    if (!artifact?.webpage) return;
    const blob = new Blob([artifact.webpage.html], {
      type: "text/html;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function handleDownloadSvgPng() {
    if (!artifact?.image) return;
    if (artifact.image.kind === "raster" && artifact.image.imageUrl) {
      const a = document.createElement("a");
      a.href = artifact.image.imageUrl;
      a.download = `${artifact.image.title}.png`;
      a.click();
      return;
    }
    const svg = artifact.image.svg;
    if (!svg) return;
    const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2400;
      canvas.height = 1360;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement("a");
          a.href = pngUrl;
          a.download = `${artifact.image!.title}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(pngUrl);
          notify("已导出 2x 超清 PNG 图片（可直接插入 Word / PPT）", "success");
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function handleCopyCode(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    notify("源码已复制到剪贴板", "success");
    setTimeout(() => setCopied(false), 2000);
  }

  const TypeIcon =
    artifact.type === "ppt"
      ? Presentation
      : artifact.type === "webpage"
        ? Globe
        : artifact.type === "image"
          ? ImageIcon
          : FileText;

  return (
    <aside className="w-full lg:w-[54%] lg:sticky lg:top-6 surface-card rounded-2xl flex flex-col max-h-[86vh] overflow-hidden animate-fade-up">
      {/* Studio Top Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-black/[0.06] bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center shrink-0">
            <TypeIcon className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#111827] truncate max-w-[220px] sm:max-w-[260px]">
              {artifact.title}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Preview / Source Toggle for Webpage & Image */}
          {(artifact.type === "webpage" || artifact.type === "image") && (
            <div className="inline-flex rounded-lg bg-[#EEF0F4] p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium cursor-pointer ${
                  viewMode === "preview"
                    ? "bg-white text-[#111827] shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                <Eye className="w-3 h-3" /> 预览
              </button>
              <button
                type="button"
                onClick={() => setViewMode("source")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium cursor-pointer ${
                  viewMode === "source"
                    ? "bg-white text-[#111827] shadow-xs"
                    : "text-[#6B7280]"
                }`}
              >
                <Code2 className="w-3 h-3" /> 源码
              </button>
            </div>
          )}

          {/* Type-specific Export Actions */}
          {artifact.type === "ppt" && (
            <button
              type="button"
              onClick={handleExportPptx}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[12px] font-medium transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? "导出中..." : "导出 .pptx"}
            </button>
          )}

          {artifact.type === "webpage" && (
            <>
              <button
                type="button"
                onClick={handleOpenHtmlNewTab}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.09] text-[#374151] text-[12px] font-medium cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" /> 全屏
              </button>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[12px] font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 下载 .html
              </button>
            </>
          )}

          {artifact.type === "document" && artifact.document && (
            <>
              {onOpenInReportWriter && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenInReportWriter(
                      artifact.document!.title,
                      artifact.document!.markdown,
                      citations
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-black/[0.09] text-[#374151] text-[12px] font-medium cursor-pointer"
                >
                  <FilePenLine className="w-3.5 h-3.5" /> 精修台
                </button>
              )}
              <button
                type="button"
                onClick={handleExportDocx}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-[12px] font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {exporting ? "生成中..." : "导出 Word"}
              </button>
            </>
          )}

          {artifact.type === "image" && (
            <button
              type="button"
              onClick={handleDownloadSvgPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[12px] font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 导出高清 PNG
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#111827] hover:bg-black/[0.05] cursor-pointer"
            title="收起画布"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Studio Body */}
      <div className="flex-1 overflow-y-auto bg-[#F4F6FA] p-4 sm:p-5">
        {/* 1. PPT DECK VIEWER */}
        {artifact.type === "ppt" && artifact.ppt && (
          <div className="space-y-4">
            <SlidePreviewStage
              slide={artifact.ppt.slides[slideIdx] || artifact.ppt.slides[0]}
              index={slideIdx}
              total={artifact.ppt.slides.length}
              deckTitle={artifact.ppt.title}
              author={artifact.ppt.author}
              date={artifact.ppt.date}
            />

            {/* Slide Controls & Strip */}
            <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-black/[0.07] px-3 py-2">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" /> 上一页
              </button>

              <div className="flex items-center gap-1 overflow-x-auto">
                {artifact.ppt.slides.map((s, idx) => (
                  <button
                    key={s.id || idx}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold tabular-nums transition cursor-pointer ${
                      idx === slideIdx
                        ? "bg-[#111827] text-white"
                        : "bg-[#F3F4F6] text-[#6B7280] hover:bg-[#E5E7EB]"
                    }`}
                  >
                    P{idx + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={slideIdx >= artifact.ppt.slides.length - 1}
                onClick={() =>
                  setSlideIdx((i) =>
                    Math.min(artifact.ppt!.slides.length - 1, i + 1)
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer"
              >
                下一页 <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 2. WEBPAGE LIVE IFRAME OR SOURCE */}
        {artifact.type === "webpage" && artifact.webpage && (
          <div className="h-[620px] rounded-xl overflow-hidden bg-white border border-black/[0.08] shadow-sm flex flex-col">
            {viewMode === "preview" ? (
              <iframe
                title={artifact.webpage.title}
                sandbox="allow-scripts allow-forms"
                srcDoc={artifact.webpage.html}
                className="w-full h-full border-0 bg-white"
              />
            ) : (
              <div className="flex flex-col h-full bg-[#0F172A] text-slate-200">
                <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between text-[11.5px]">
                  <span className="text-slate-400 font-mono">index.html</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(artifact.webpage!.html)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copied ? "已复制" : "复制代码"}
                  </button>
                </div>
                <pre className="p-4 text-[11.5px] font-mono overflow-auto flex-1 leading-relaxed">
                  {artifact.webpage.html}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* 3. DOCUMENT / WORD PREVIEW */}
        {artifact.type === "document" && artifact.document && (
          <div className="rounded-xl bg-white border border-black/[0.08] p-6 sm:p-8 shadow-xs">
            <div className="pb-4 mb-5 border-b border-black/[0.07]">
              <div className="text-[11.5px] font-semibold text-blue-600 mb-1">
                {artifact.document.sector} · 投研文档草稿
              </div>
              <h2 className="text-[20px] font-bold text-[#111827] leading-snug">
                {artifact.document.title}
              </h2>
              {artifact.document.subtitle && (
                <p className="text-[12.5px] text-[#6B7280] mt-1">
                  {artifact.document.subtitle}
                </p>
              )}
            </div>
            <MarkdownRenderer
              content={artifact.document.markdown}
              onCitationClick={(idx) => {
                const found = citations.find((c) => c.index === idx);
                if (found) onSelectCitation(found);
              }}
            />
          </div>
        )}

        {/* 4. IMAGE / VECTOR INFOGRAPHIC STUDIO */}
        {artifact.type === "image" && artifact.image && (
          <div className="space-y-3">
            {viewMode === "preview" ? (
              <div className="rounded-xl bg-white border border-black/[0.08] p-3 shadow-xs overflow-hidden">
                {artifact.image.kind === "raster" && artifact.image.imageUrl ? (
                  <img
                    src={artifact.image.imageUrl}
                    alt={artifact.image.title}
                    className="w-full h-auto rounded-lg"
                  />
                ) : artifact.image.svg ? (
                  <div
                    className="w-full [&>svg]:w-full [&>svg]:h-auto rounded-lg overflow-hidden"
                    dangerouslySetInnerHTML={{ __html: artifact.image.svg }}
                  />
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden bg-[#0F172A] text-slate-200 max-h-[540px] flex flex-col">
                <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between text-[11.5px]">
                  <span className="text-slate-400 font-mono">diagram.svg</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(artifact.image!.svg || "")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> 复制 SVG
                  </button>
                </div>
                <pre className="p-4 text-[11.5px] font-mono overflow-auto">
                  {artifact.image.svg || "(栅格图片)"}
                </pre>
              </div>
            )}
            <p className="text-[12px] text-[#6B7280] text-center">
              {artifact.image.caption}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
