"use client";

import {
  ALL_SECTORS,
  type FrontierBrief,
  type ResearchDocument,
  type Sector,
} from "@/lib/types";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";

interface FrontierTabProps {
  briefs: FrontierBrief[];
  watchlistKeywords: string[];
  onBriefsUpdated: (briefs: FrontierBrief[]) => void;
  onBriefSavedToKb: (briefId: string, doc: ResearchDocument) => void;
  onWatchlistUpdated: (keywords: string[]) => Promise<void>;
  onAskAboutBrief: (brief: FrontierBrief) => void;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const SECTOR_DOT: Record<Sector, string> = {
  AI: "bg-blue-500",
  硬科技: "bg-indigo-500",
  医药: "bg-emerald-500",
  新能源: "bg-teal-500",
  消费: "bg-amber-500",
  宏观策略: "bg-slate-400",
};

export function FrontierTab({
  briefs,
  watchlistKeywords,
  onBriefsUpdated,
  onBriefSavedToKb,
  onWatchlistUpdated,
  onAskAboutBrief,
  notify,
}: FrontierTabProps) {
  const [selectedSector, setSelectedSector] = useState<Sector | "全部">("全部");
  const [onlyHighImpact, setOnlyHighImpact] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newKeyword, setNewKeyword] = useState("");

  const filtered = briefs.filter((b) => {
    if (selectedSector !== "全部" && b.sector !== selectedSector) return false;
    if (onlyHighImpact && b.impactLevel !== "高") return false;
    return true;
  });

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/frontier/refresh", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        briefs?: FrontierBrief[];
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "刷新失败", "error");
        return;
      }
      if (data.briefs) onBriefsUpdated(data.briefs);
      notify(data.message || "已更新五大赛道最新动态", "success");
    } catch {
      notify("网络异常，未能拉取实时资讯", "error");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSaveBrief(brief: FrontierBrief) {
    setSavingId(brief.id);
    try {
      const res = await fetch("/api/frontier/refresh", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ briefId: brief.id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        document?: ResearchDocument;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.document) {
        notify(data.error || "入库失败", "error");
        return;
      }
      onBriefSavedToKb(brief.id, data.document);
      notify("已收入云端投研资产库", "success");
    } catch {
      notify("收藏入库失败", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function addKeyword() {
    const kw = newKeyword.trim();
    if (!kw || watchlistKeywords.includes(kw)) return;
    const next = [...watchlistKeywords, kw];
    setNewKeyword("");
    await onWatchlistUpdated(next);
    notify(`已添加盯盘词「${kw}」`, "success");
  }

  async function removeKeyword(kw: string) {
    await onWatchlistUpdated(watchlistKeywords.filter((k) => k !== kw));
  }

  const todayStr = new Date().toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Editorial Masthead */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-black/[0.06]">
        <div>
          <div className="text-[12px] font-medium text-[#6B7280] mb-1">
            {todayStr} · 私募证券前沿情报
          </div>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#111827] leading-tight">
            今日五大赛道早报
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowWatchlist((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-medium border transition cursor-pointer ${
              showWatchlist
                ? "bg-[#111827] text-white border-[#111827]"
                : "bg-white text-[#374151] border-black/[0.09] hover:border-black/20"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            盯盘词 ({watchlistKeywords.length})
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] disabled:bg-black/30 text-white text-[13px] font-medium transition shadow-xs cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "抓取中..." : "刷新实时动态"}
          </button>
        </div>
      </div>

      {/* Collapsible Watchlist Editor */}
      {showWatchlist && (
        <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center gap-2 animate-fade-up">
          <span className="text-[12.5px] font-medium text-[#6B7280] mr-1">
            自定义跟踪词：
          </span>
          {watchlistKeywords.map((kw) => (
            <span
              key={kw}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[12.5px] font-medium text-[#111827]"
            >
              {kw}
              <button
                type="button"
                onClick={() => removeKeyword(kw)}
                className="text-[#9CA3AF] hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <div className="inline-flex items-center bg-[#F8F9FB] border border-black/[0.1] rounded-full pl-3 pr-1 py-0.5">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addKeyword()}
              placeholder="新增赛道或标的..."
              className="bg-transparent text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none w-32"
            />
            <button
              type="button"
              onClick={addKeyword}
              className="w-6 h-6 rounded-full bg-[#111827] hover:bg-blue-600 text-white flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Minimal Sector Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["全部", ...ALL_SECTORS] as const).map((sec) => {
            const active = selectedSector === sec;
            const count =
              sec === "全部"
                ? briefs.length
                : briefs.filter((b) => b.sector === sec).length;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedSector(sec)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] transition cursor-pointer ${
                  active
                    ? "bg-[#111827] text-white font-medium"
                    : "bg-transparent text-[#4B5563] hover:bg-black/[0.045] font-medium"
                }`}
              >
                {sec !== "全部" && !active && (
                  <span className={`w-1.5 h-1.5 rounded-full ${SECTOR_DOT[sec]}`} />
                )}
                {sec}
                <span
                  className={`text-[11.5px] tabular-nums ${
                    active ? "text-white/65" : "text-[#9CA3AF]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#4B5563] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyHighImpact}
            onChange={(e) => setOnlyHighImpact(e.target.checked)}
            className="rounded accent-[#111827]"
          />
          仅看高催化
        </label>
      </div>

      {/* Editorial 2-Column Card Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((brief) => (
          <article
            key={brief.id}
            className="surface-card surface-card-hover rounded-2xl p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              {/* Quiet Meta Line */}
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-2.5 text-[#4B5563] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[#111827] font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${SECTOR_DOT[brief.sector]}`}
                    />
                    {brief.sector}
                  </span>
                  <span className="text-black/15">·</span>
                  <span>{brief.category}</span>
                  {brief.impactLevel === "高" && (
                    <>
                      <span className="text-black/15">·</span>
                      <span className="text-amber-700 font-semibold">高催化</span>
                    </>
                  )}
                </div>
                <span className="text-[#9CA3AF] tabular-nums truncate max-w-[190px]">
                  {brief.source} · {brief.publishedAt.slice(5)}
                </span>
              </div>

              {/* Headline */}
              <h2 className="text-[16px] font-semibold text-[#111827] leading-[1.45] tracking-[-0.01em]">
                {brief.title}
              </h2>

              {/* Body Summary */}
              <p className="text-[13.5px] text-[#4B5563] leading-[1.68]">
                {brief.summary}
              </p>

              {/* Subtle Editorial Takeaway */}
              <div className="border-l-2 border-blue-500/50 pl-3.5 py-0.5 text-[13px] text-[#374151] leading-relaxed">
                <span className="font-semibold text-[#111827] mr-1">
                  投研启示：
                </span>
                {brief.takeaway}
              </div>
            </div>

            {/* Quiet Footer */}
            <div className="pt-3.5 border-t border-black/[0.05] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {brief.tickers.slice(0, 3).map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-md bg-[#F3F4F6] text-[11.5px] font-medium text-[#4B5563] tabular-nums"
                  >
                    {t}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                {brief.url && (
                  <a
                    href={brief.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-black/[0.04] transition"
                  >
                    原文 <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => onAskAboutBrief(brief)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  AI 深挖
                </button>

                {brief.savedDocId ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[12px] font-medium">
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    已入库
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={savingId === brief.id}
                    onClick={() => handleSaveBrief(brief)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-[#111827] text-[#111827] hover:text-white text-[12px] font-medium transition cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {savingId === brief.id ? "入库中..." : "收入库"}
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="surface-card rounded-2xl p-12 text-center text-[13.5px] text-[#6B7280]">
          当前筛选下暂无早报，点击右上角「刷新实时动态」获取最新前沿情报。
        </div>
      )}
    </div>
  );
}
