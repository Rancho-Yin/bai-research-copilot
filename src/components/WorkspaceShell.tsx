"use client";

import type {
  CitationRef,
  FrontierBrief,
  ResearchCard,
  ResearchDocument,
  ResearchReport,
  WorkspaceData,
} from "@/lib/types";
import {
  FilePenLine,
  FolderOpen,
  LogOut,
  Menu,
  Newspaper,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FrontierTab } from "./FrontierTab";
import { LibraryTab } from "./LibraryTab";
import { QaCompareTab } from "./QaCompareTab";
import { ReportWriterTab } from "./ReportWriterTab";
import { SettingsTab } from "./SettingsTab";

type ActiveTab = "qa" | "frontier" | "library" | "report" | "settings";

interface WorkspaceMeta {
  storageMode: string;
  region: string;
  hasCustomApiKey: boolean;
  hasNotionToken: boolean;
  hasFeishuCreds: boolean;
}

interface WorkspacePayload extends WorkspaceData {
  meta: WorkspaceMeta;
}

export function WorkspaceShell() {
  const router = useRouter();
  const [tab, setTab] = useState<ActiveTab>("qa");
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Cross-tab handoff states
  const [qaInitDocIds, setQaInitDocIds] = useState<string[]>([]);
  const [qaInitMode, setQaInitMode] = useState<"qa" | "compare">("qa");
  const [qaInitPrompt, setQaInitPrompt] = useState("");
  const [pendingReportInsert, setPendingReportInsert] = useState<{
    title: string;
    content: string;
    citations: CitationRef[];
    nonce: number;
  } | null>(null);

  const [toast, setToast] = useState<{
    msg: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const notify = useCallback(
    (msg: string, type: "success" | "error" | "info" = "info") => {
      setToast({ msg, type });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as WorkspacePayload;
      setWorkspace(data);
    } catch {
      notify("加载云端工作台失败，请刷新重试", "error");
    } finally {
      setLoading(false);
    }
  }, [router, notify]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const primaryNav: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: "qa", label: "溯源问答", icon: Search },
    {
      id: "frontier",
      label: "今日早报",
      icon: Newspaper,
      count: workspace?.briefs.length,
    },
    {
      id: "library",
      label: "投研资产库",
      icon: FolderOpen,
      count: workspace?.documents.length,
    },
    {
      id: "report",
      label: "Word 行研",
      icon: FilePenLine,
      count: workspace?.reports.length,
    },
  ];

  if (loading || !workspace) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#111827] text-white flex items-center justify-center text-sm font-bold animate-pulse">
            白
          </div>
          <span className="text-[13px] text-[#6B7280] font-medium">
            正在进入投研空间...
          </span>
        </div>
      </div>
    );
  }

  const sampleCount = workspace.documents.filter((d) => d.isSample).length;

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-[#111827]">
      {/* Calm Light Desktop Left Rail (Linear / Notion / Claude style) */}
      <aside className="hidden lg:flex w-[226px] shrink-0 bg-[#F3F4F7] border-r border-black/[0.06] flex-col justify-between px-3 py-4 sticky top-0 h-screen select-none">
        <div className="space-y-6">
          {/* Brand Identity */}
          <div className="px-2 pt-0.5 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center text-[13px] font-bold shadow-xs shrink-0">
              白
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[#111827] tracking-[-0.015em] leading-tight truncate">
                白同学投研
              </div>
              <div className="text-[11px] text-[#6B7280] leading-tight mt-0.5">
                私募证券 · 云端空间
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-[#9CA3AF] tracking-wide">
              工作区
            </div>
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full px-2.5 py-2 rounded-[10px] text-[13.5px] transition flex items-center justify-between cursor-pointer ${
                    active
                      ? "bg-white text-[#111827] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-black/[0.06]"
                      : "text-[#4B5563] font-medium hover:bg-black/[0.04] hover:text-[#111827] border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`w-[16px] h-[16px] ${
                        active ? "text-[#111827]" : "text-[#6B7280]"
                      }`}
                    />
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        active ? "text-[#6B7280]" : "text-[#9CA3AF]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Subtle Sector Quick Summary */}
          <div className="px-2.5 pt-2 border-t border-black/[0.05]">
            <div className="text-[11px] font-medium text-[#9CA3AF] mb-2">
              核心覆盖赛道
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { name: "AI", dot: "bg-blue-500" },
                { name: "硬科技", dot: "bg-indigo-500" },
                { name: "医药", dot: "bg-emerald-500" },
                { name: "新能源", dot: "bg-teal-500" },
                { name: "消费", dot: "bg-amber-500" },
              ].map((s) => (
                <span
                  key={s.name}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/75 border border-black/[0.05] text-[11px] text-[#4B5563]"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Settings & Profile */}
        <div className="space-y-1.5 pt-3 border-t border-black/[0.06]">
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`w-full px-2.5 py-2 rounded-[10px] text-[13px] transition flex items-center justify-between cursor-pointer ${
              tab === "settings"
                ? "bg-white text-[#111827] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-black/[0.06]"
                : "text-[#4B5563] font-medium hover:bg-black/[0.04] hover:text-[#111827] border border-transparent"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Settings className="w-[15px] h-[15px] text-[#6B7280]" />
              连接与设置
            </span>
            {!workspace.meta.hasCustomApiKey && (
              <span
                className="w-2 h-2 rounded-full bg-amber-500"
                title="点击配置 AI API Key"
              />
            )}
          </button>

          <div className="px-2.5 py-2 flex items-center justify-between rounded-[10px] hover:bg-black/[0.03] transition">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-[12.5px] font-medium text-[#374151] truncate">
                白同学 · 云端已加密
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="安全退出登录"
              className="p-1 rounded-md text-[#9CA3AF] hover:text-[#111827] hover:bg-black/[0.05] transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Fluid Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Compact Mobile Top Bar Only */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#F8F9FB]/90 backdrop-blur-md border-b border-black/[0.06] px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg bg-white border border-black/[0.08] text-[#111827]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-[14px] font-semibold text-[#111827]">
              {tab === "settings"
                ? "连接与设置"
                : primaryNav.find((n) => n.id === tab)?.label}
            </span>
          </div>
          <span className="text-[11.5px] font-medium text-[#6B7280]">
            白同学投研
          </span>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-64 bg-[#F3F4F7] border-r border-black/[0.08] p-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[14px] font-semibold text-[#111827]">
                    白同学投研
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 text-[#6B7280]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {[
                    ...primaryNav,
                    { id: "settings" as const, label: "连接与设置", icon: Settings },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-[13.5px] font-medium flex items-center gap-2.5 ${
                          tab === item.id
                            ? "bg-white text-[#111827] font-semibold shadow-xs"
                            : "text-[#4B5563]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2 rounded-xl text-[13px] text-[#4B5563] flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" /> 安全退出
              </button>
            </div>
            <div
              className="flex-1 bg-black/25 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Active Workspace Canvas */}
        <main className="flex-1 px-4 sm:px-7 lg:px-10 py-6 lg:py-8 max-w-[1440px] w-full mx-auto">
          {tab === "qa" && (
            <QaCompareTab
              documents={workspace.documents}
              briefCount={workspace.briefs.length}
              hasCustomApiKey={workspace.meta.hasCustomApiKey}
              initialSelectedDocIds={qaInitDocIds}
              initialMode={qaInitMode}
              initialPrompt={qaInitPrompt}
              onCardCreated={(card: ResearchCard) =>
                setWorkspace((prev) =>
                  prev ? { ...prev, cards: [card, ...prev.cards] } : prev
                )
              }
              onSendAnswerToReport={(title, content, citations) => {
                setPendingReportInsert({
                  title,
                  content,
                  citations,
                  nonce: Date.now(),
                });
                setTab("report");
              }}
              onOpenFrontier={() => setTab("frontier")}
              onOpenSettings={() => setTab("settings")}
              notify={notify}
            />
          )}

          {tab === "frontier" && (
            <FrontierTab
              briefs={workspace.briefs}
              watchlistKeywords={workspace.settings.watchlistKeywords}
              onBriefsUpdated={(briefs: FrontierBrief[]) =>
                setWorkspace((prev) => (prev ? { ...prev, briefs } : prev))
              }
              onBriefSavedToKb={(briefId, doc) =>
                setWorkspace((prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    documents: [
                      doc,
                      ...prev.documents.filter((d) => d.id !== doc.id),
                    ],
                    briefs: prev.briefs.map((b) =>
                      b.id === briefId ? { ...b, savedDocId: doc.id } : b
                    ),
                  };
                })
              }
              onWatchlistUpdated={async (keywords) => {
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        settings: {
                          ...prev.settings,
                          watchlistKeywords: keywords,
                        },
                      }
                    : prev
                );
                await fetch("/api/workspace", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "update_settings",
                    settings: { watchlistKeywords: keywords },
                  }),
                });
              }}
              onAskAboutBrief={(brief) => {
                setQaInitMode("qa");
                setQaInitDocIds([]);
                setQaInitPrompt(
                  `结合知识库已有底稿，评估这条前沿动态的影响与标的弹性：${brief.title}`
                );
                setTab("qa");
              }}
              notify={notify}
            />
          )}

          {tab === "library" && (
            <LibraryTab
              documents={workspace.documents}
              onDocumentAdded={(doc: ResearchDocument) =>
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        documents: [
                          doc,
                          ...prev.documents.filter((d) => d.id !== doc.id),
                        ],
                      }
                    : prev
                )
              }
              onDocumentDeleted={(id) =>
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        documents: prev.documents.filter((d) => d.id !== id),
                      }
                    : prev
                )
              }
              onJumpToQaWithDocs={(docIds, mode) => {
                setQaInitDocIds(docIds);
                setQaInitMode(mode);
                setQaInitPrompt(
                  mode === "compare"
                    ? "横向对比所选文档的核心逻辑、关键盈利/空间数据与主要分歧点。"
                    : ""
                );
                setTab("qa");
              }}
              notify={notify}
            />
          )}

          {tab === "report" && (
            <ReportWriterTab
              reports={workspace.reports}
              cards={workspace.cards}
              documents={workspace.documents}
              pendingInsert={pendingReportInsert}
              onPendingInsertConsumed={() => setPendingReportInsert(null)}
              onReportSaved={(report: ResearchReport) =>
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        reports: prev.reports.map((r) =>
                          r.id === report.id ? report : r
                        ),
                      }
                    : prev
                )
              }
              onReportCreated={(report: ResearchReport) =>
                setWorkspace((prev) =>
                  prev ? { ...prev, reports: [report, ...prev.reports] } : prev
                )
              }
              onReportDeleted={(id) =>
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        reports: prev.reports.filter((r) => r.id !== id),
                      }
                    : prev
                )
              }
              onCardDeleted={(id) =>
                setWorkspace((prev) =>
                  prev
                    ? { ...prev, cards: prev.cards.filter((c) => c.id !== id) }
                    : prev
                )
              }
              onDocumentAdded={(doc) =>
                setWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        documents: [
                          doc,
                          ...prev.documents.filter((d) => d.id !== doc.id),
                        ],
                      }
                    : prev
                )
              }
              notify={notify}
            />
          )}

          {tab === "settings" && (
            <SettingsTab
              settings={workspace.settings}
              meta={workspace.meta}
              sampleCount={sampleCount}
              onRefreshWorkspace={fetchWorkspace}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* Subtle Floating Toast Pill */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-sm rounded-full px-4 py-2.5 text-[13px] font-medium shadow-lg border animate-fade-up ${
            toast.type === "error"
              ? "bg-[#1F1215] text-rose-200 border-rose-500/30"
              : toast.type === "success"
                ? "bg-[#111827] text-white border-white/10"
                : "bg-white text-[#111827] border-black/10"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
