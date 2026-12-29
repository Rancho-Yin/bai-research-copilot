"use client";

import {
  ALL_SECTORS,
  SOURCE_CHANNEL_META,
  type ResearchDocument,
  type Sector,
  type SourceChannel,
} from "@/lib/types";
import {
  ArrowUpRight,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  MessageSquareText,
  Plus,
  Scale,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { FormEvent, useRef, useState } from "react";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface LibraryTabProps {
  documents: ResearchDocument[];
  onDocumentAdded: (doc: ResearchDocument) => void;
  onDocumentDeleted: (id: string) => void;
  onJumpToQaWithDocs: (docIds: string[], mode: "qa" | "compare") => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const CHANNEL_LIST: Array<SourceChannel | "all"> = [
  "all",
  "local",
  "broker",
  "feishu",
  "notion",
  "wecom",
  "frontier",
];

const SECTOR_DOT: Record<Sector, string> = {
  AI: "bg-blue-500",
  硬科技: "bg-indigo-500",
  医药: "bg-emerald-500",
  新能源: "bg-teal-500",
  消费: "bg-amber-500",
  宏观策略: "bg-slate-400",
};

export function LibraryTab({
  documents,
  onDocumentAdded,
  onDocumentDeleted,
  onJumpToQaWithDocs,
  notify,
}: LibraryTabProps) {
  const [channelFilter, setChannelFilter] = useState<SourceChannel | "all">("all");
  const [sectorFilter, setSectorFilter] = useState<Sector | "全部">("全部");
  const [search, setSearch] = useState("");
  const [activeDocId, setActiveDocId] = useState<string>(documents[0]?.id || "");
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  // Unified Import Modal (3 clean tabs: upload | paste | url)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTab, setImportTab] = useState<"upload" | "paste" | "url">("upload");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formSector, setFormSector] = useState<Sector | "">("");
  const [formChannel, setFormChannel] = useState<SourceChannel>("local");
  const [formAuthor, setFormAuthor] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formContent, setFormContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const filteredDocs = documents.filter((doc) => {
    if (channelFilter !== "all" && doc.sourceChannel !== channelFilter) return false;
    if (sectorFilter !== "全部" && doc.sector !== sectorFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${doc.title} ${doc.brokerOrAuthor} ${doc.tickers.join(" ")} ${doc.tags.join(" ")} ${doc.summary}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeDoc =
    filteredDocs.find((d) => d.id === activeDocId) || filteredDocs[0] || null;

  function toggleChecked(id: string) {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function resetModal() {
    setUploadFile(null);
    setFormTitle("");
    setFormSector("");
    setFormAuthor("");
    setFormUrl("");
    setFormContent("");
  }

  async function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let data: { ok?: boolean; document?: ResearchDocument; error?: string };

      if (importTab === "upload") {
        if (!uploadFile) {
          notify("请先选择一个 Word / PDF / Excel 文件", "error");
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", uploadFile);
        if (formTitle.trim()) fd.append("title", formTitle.trim());
        if (formSector) fd.append("sector", formSector);
        fd.append("sourceChannel", formChannel);
        if (formAuthor.trim()) fd.append("brokerOrAuthor", formAuthor.trim());

        const res = await fetch("/api/documents/upload", {
          method: "POST",
          body: fd,
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "上传解析失败");
      } else {
        const res = await fetch("/api/documents/clip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: importTab === "url" ? "url" : "paste",
            url: formUrl,
            title: formTitle,
            content: formContent,
            sourceChannel: formChannel === "local" ? "broker" : formChannel,
            sector: formSector,
            brokerOrAuthor: formAuthor,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "导入失败");
      }

      if (data.document) {
        onDocumentAdded(data.document);
        setActiveDocId(data.document.id);
        setActivePageIdx(0);
        setShowImportModal(false);
        resetModal();
        notify(
          `《${data.document.title}》已解析入库（${data.document.pageCount} 页）`,
          "success"
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "导入失败", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(doc: ResearchDocument) {
    if (!confirm(`确定删除《${doc.title}》吗？`)) return;
    const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    if (res.ok) {
      onDocumentDeleted(doc.id);
      setCheckedIds((prev) => prev.filter((x) => x !== doc.id));
      notify("已移除该文档", "info");
    }
  }

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-black/[0.06]">
        <div>
          <div className="text-[12px] font-medium text-[#6B7280] mb-1">
            本地底稿 · 飞书 / Notion / 企业微信 · 券商研报平台
          </div>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#111827]">
            投研资产库
            <span className="ml-2.5 text-[14px] font-medium text-[#9CA3AF] tabular-nums">
              {documents.length} 篇
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索标题、标的或关键词..."
              className="w-52 sm:w-60 pl-8 pr-3 py-2 rounded-xl bg-white border border-black/[0.09] text-[13px] placeholder:text-[#9CA3AF] focus:outline-none focus:border-blue-500 transition"
            />
          </div>

          {checkedIds.length >= 2 && (
            <button
              type="button"
              onClick={() => onJumpToQaWithDocs(checkedIds, "compare")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              对比已选 ({checkedIds.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setImportTab("upload");
              setFormChannel("local");
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium transition shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            导入资料
          </button>
        </div>
      </div>

      {/* Subtle Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {CHANNEL_LIST.map((ch) => {
            const label =
              ch === "all" ? "全部来源" : SOURCE_CHANNEL_META[ch].shortLabel;
            const active = channelFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`px-3 py-1 rounded-full text-[12.5px] font-medium transition cursor-pointer ${
                  active
                    ? "bg-[#111827] text-white"
                    : "text-[#4B5563] hover:bg-black/[0.045]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(["全部", ...ALL_SECTORS] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectorFilter(sec)}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition cursor-pointer ${
                sectorFilter === sec
                  ? "bg-blue-50 text-blue-700 font-semibold"
                  : "text-[#6B7280] hover:text-[#111827]"
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Airy Split Reading Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Document List */}
        <div className="lg:col-span-4 surface-card rounded-2xl divide-y divide-black/[0.05] max-h-[72vh] overflow-y-auto">
          {filteredDocs.map((doc) => {
            const isSelected = activeDoc?.id === doc.id;
            const isChecked = checkedIds.includes(doc.id);
            const FormatIcon =
              doc.format === "xlsx"
                ? FileSpreadsheet
                : doc.format === "web"
                  ? Globe
                  : FileText;

            return (
              <div
                key={doc.id}
                onClick={() => {
                  setActiveDocId(doc.id);
                  setActivePageIdx(0);
                }}
                className={`group p-4 transition cursor-pointer ${
                  isSelected ? "bg-[#F4F7FF]" : "hover:bg-[#FAFBFD]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleChecked(doc.id);
                    }}
                    title="勾选后可发起多研报横向对比"
                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      isChecked
                        ? "bg-blue-600 border-blue-600 text-white"
                        : "border-black/15 bg-white opacity-40 group-hover:opacity-100"
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#6B7280] mb-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${SECTOR_DOT[doc.sector]}`}
                      />
                      <span className="font-medium text-[#374151]">
                        {doc.sector}
                      </span>
                      <span className="text-black/15">·</span>
                      <span>{SOURCE_CHANNEL_META[doc.sourceChannel].shortLabel}</span>
                      <span className="text-black/15">·</span>
                      <span className="inline-flex items-center gap-0.5 uppercase">
                        <FormatIcon className="w-3 h-3" />
                        {doc.format}
                      </span>
                      <span className="ml-auto text-[11px] text-[#9CA3AF] tabular-nums">
                        {doc.pageCount}P
                      </span>
                    </div>

                    <h3
                      className={`text-[13.5px] leading-snug mb-1 ${
                        isSelected
                          ? "font-semibold text-[#111827]"
                          : "font-medium text-[#1F2937]"
                      }`}
                    >
                      {doc.title}
                    </h3>

                    <p className="text-[12px] text-[#6B7280] line-clamp-2 leading-relaxed">
                      {doc.summary}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredDocs.length === 0 && (
            <div className="p-10 text-center text-[13px] text-[#9CA3AF]">
              暂无匹配资料，点击右上角「导入资料」添加底稿或研报。
            </div>
          )}
        </div>

        {/* Right Paper Reading Canvas */}
        <div className="lg:col-span-8 surface-card rounded-2xl flex flex-col min-h-[560px] max-h-[72vh]">
          {activeDoc ? (
            <>
              <div className="px-7 pt-6 pb-4 border-b border-black/[0.06]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280] mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
                        <span
                          className={`w-2 h-2 rounded-full ${SECTOR_DOT[activeDoc.sector]}`}
                        />
                        {activeDoc.sector}
                      </span>
                      <span className="text-black/15">·</span>
                      <span>{activeDoc.brokerOrAuthor}</span>
                      <span className="text-black/15">·</span>
                      <span className="tabular-nums">{activeDoc.publishDate}</span>
                      {activeDoc.isSample && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[10.5px] text-[#6B7280]">
                          示例底稿
                        </span>
                      )}
                    </div>
                    <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#111827] leading-snug">
                      {activeDoc.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToQaWithDocs([activeDoc.id], "qa")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[12.5px] font-medium transition cursor-pointer"
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      定向提问
                    </button>
                    {activeDoc.rawBlobPath && (
                      <a
                        href={`/api/documents/${activeDoc.id}?raw=1`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#374151] text-[12px] font-medium"
                      >
                        <Download className="w-3.5 h-3.5" /> 原件
                      </a>
                    )}
                    {activeDoc.sourceUrl && (
                      <a
                        href={activeDoc.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#374151]"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(activeDoc)}
                      className="p-1.5 rounded-xl text-[#9CA3AF] hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="删除文档"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clean Page Selector Pills */}
                <div className="flex flex-wrap items-center gap-1.5 mt-4">
                  {activeDoc.pages.map((p, idx) => (
                    <button
                      key={p.pageNumber}
                      type="button"
                      onClick={() => setActivePageIdx(idx)}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-medium transition cursor-pointer ${
                        activePageIdx === idx
                          ? "bg-[#111827] text-white"
                          : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
                      }`}
                    >
                      {p.anchorLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="px-7 py-6 overflow-y-auto flex-1">
                {activeDoc.pages[activePageIdx] && (
                  <MarkdownRenderer
                    content={activeDoc.pages[activePageIdx].content}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[13.5px] text-[#9CA3AF] p-10">
              在左侧选择一篇投研底稿以阅读原文与表格
            </div>
          )}
        </div>
      </div>

      {/* Unified Clean Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="surface-card rounded-[22px] w-full max-w-lg p-6 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-[16px] font-bold text-[#111827]">
                导入投研资料至云端资产库
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 rounded-lg text-[#9CA3AF] hover:text-[#111827] hover:bg-black/[0.05] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3-Tab Switcher */}
            <div className="grid grid-cols-3 gap-1 bg-[#F3F4F6] p-1 rounded-xl mb-5">
              {[
                { id: "upload" as const, label: "本地文件上传" },
                { id: "paste" as const, label: "粘贴研报/纪要" },
                { id: "url" as const, label: "网页/公告链接" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setImportTab(t.id);
                    if (t.id === "upload") setFormChannel("local");
                    else if (formChannel === "local") setFormChannel("broker");
                  }}
                  className={`py-1.5 rounded-[9px] text-[12.5px] font-medium transition cursor-pointer ${
                    importTab === t.id
                      ? "bg-white text-[#111827] shadow-xs font-semibold"
                      : "text-[#6B7280] hover:text-[#111827]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              {importTab === "upload" && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border border-dashed border-black/20 hover:border-blue-500 rounded-2xl p-6 text-center cursor-pointer bg-[#FAFBFD] hover:bg-blue-50/30 transition"
                >
                  <Upload className="w-6 h-6 text-[#4B5563] mx-auto mb-2" />
                  <div className="text-[13.5px] font-semibold text-[#111827]">
                    {uploadFile
                      ? `${uploadFile.name} (${(uploadFile.size / 1024).toFixed(1)} KB)`
                      : "选择 Word (.docx) · PDF · Excel (.xlsx/.csv) · TXT"}
                  </div>
                  <p className="text-[12px] text-[#6B7280] mt-1">
                    自动保留页码定位与财务表格，原件加密归档
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setUploadFile(f);
                      if (f && !formTitle) setFormTitle(f.name.replace(/\.[^.]+$/, ""));
                    }}
                  />
                </div>
              )}

              {importTab === "paste" && (
                <textarea
                  rows={6}
                  required
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="直接 Ctrl+V 粘贴来自券商研报平台、企业微信调研群、飞书或 Notion 的完整正文与数据..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13px] leading-relaxed focus:bg-white focus:outline-none focus:border-blue-500"
                />
              )}

              {importTab === "url" && (
                <input
                  type="url"
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="输入公开文章、公告或研报链接 https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13px] focus:bg-white focus:outline-none focus:border-blue-500"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="标题（可选，默认自动提取）"
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px] focus:bg-white focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={formAuthor}
                  onChange={(e) => setFormAuthor(e.target.value)}
                  placeholder="券商机构 / 作者（可选）"
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px] focus:bg-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={formSector}
                  onChange={(e) => setFormSector(e.target.value as Sector | "")}
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px]"
                >
                  <option value="">自动识别赛道</option>
                  {ALL_SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}赛道
                    </option>
                  ))}
                </select>
                <select
                  value={formChannel}
                  onChange={(e) => setFormChannel(e.target.value as SourceChannel)}
                  className="px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px]"
                >
                  <option value="local">本地上传底稿</option>
                  <option value="broker">券商研报平台</option>
                  <option value="wecom">企业微信纪要</option>
                  <option value="feishu">飞书文档</option>
                  <option value="notion">Notion 文档</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-xl text-[13px] font-medium text-[#4B5563] hover:bg-black/[0.04] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#111827] hover:bg-blue-600 disabled:bg-black/30 text-white text-[13px] font-medium transition cursor-pointer"
                >
                  {submitting ? "正在解析入库..." : "确认入库"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
