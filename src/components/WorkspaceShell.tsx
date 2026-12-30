"use client";

import type {
  AgentSkill,
  AgentTask,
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
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AgentWorkbenchTab,
  getSkillIconComponent,
} from "./AgentWorkbenchTab";
import { FrontierTab } from "./FrontierTab";
import { LibraryTab } from "./LibraryTab";
import { ReportWriterTab } from "./ReportWriterTab";
import { SettingsTab } from "./SettingsTab";

type ActiveTab = "agent" | "frontier" | "library" | "report" | "settings";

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
  const [tab, setTab] = useState<ActiveTab>("agent");
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active multi-turn Agent task thread
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Cross-tab handoff states
  const [agentLaunchConfig, setAgentLaunchConfig] = useState<{
    prompt?: string;
    skill?: AgentSkill;
    docIds?: string[];
    useKnowledgeBase?: boolean;
    nonce: number;
  } | null>(null);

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
      if (!Array.isArray(data.tasks)) data.tasks = [];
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

  function handleStartNewTask() {
    setActiveTaskId(null);
    setTab("agent");
    setMobileMenuOpen(false);
  }

  function handleSelectTask(taskId: string) {
    setActiveTaskId(taskId);
    setTab("agent");
    setMobileMenuOpen(false);
  }

  async function handleDeleteTask(taskId: string, e: React.MouseEvent) {
    e.stopPropagation();
    setWorkspace((prev) =>
      prev
        ? { ...prev, tasks: (prev.tasks || []).filter((t) => t.id !== taskId) }
        : prev
    );
    if (activeTaskId === taskId) setActiveTaskId(null);
    await fetch(`/api/tasks?id=${encodeURIComponent(taskId)}`, {
      method: "DELETE",
    });
    notify("已删除历史任务", "info");
  }

  const primaryNav: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: "agent", label: "AI 全能搭子", icon: Sparkles },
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
      label: "Word 精修台",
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
            正在进入全能投研空间...
          </span>
        </div>
      </div>
    );
  }

  const tasks = workspace.tasks || [];
  const activeTask: AgentTask | null = activeTaskId
    ? tasks.find((t) => t.id === activeTaskId) || null
    : null;
  const sampleCount = workspace.documents.filter((d) => d.isSample).length;

  const renderSidebarContent = () => (
    <>
      <div className="flex flex-col min-h-0 flex-1 space-y-5">
        {/* Brand Identity + New Task CTA */}
        <div className="space-y-3 shrink-0">
          <div className="px-2 pt-0.5 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center text-[13px] font-bold shadow-xs shrink-0">
              白
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[#111827] tracking-[-0.015em] leading-tight truncate">
                白同学 AI 工作台
              </div>
              <div className="text-[11px] text-[#6B7280] leading-tight mt-0.5">
                私募投研 · 全能搭子
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartNewTask}
            className="w-full py-2 px-3 rounded-[11px] bg-white hover:bg-[#111827] text-[#111827] hover:text-white border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[13px] font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            新建任务
          </button>
        </div>

        {/* Primary Workspace Navigation */}
        <nav className="space-y-1 shrink-0">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-[#9CA3AF] tracking-wide">
            工作区
          </div>
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active =
              tab === item.id && (item.id !== "agent" || activeTaskId === null);
            const isAgentWithHistory = item.id === "agent" && tab === "agent";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "agent") {
                    setActiveTaskId(null);
                  }
                  setTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-[10px] text-[13.5px] transition flex items-center justify-between cursor-pointer ${
                  active || (isAgentWithHistory && !activeTaskId)
                    ? "bg-white text-[#111827] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-black/[0.06]"
                    : "text-[#4B5563] font-medium hover:bg-black/[0.04] hover:text-[#111827] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-[16px] h-[16px] ${
                      active || isAgentWithHistory
                        ? "text-[#111827]"
                        : "text-[#6B7280]"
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

        {/* Persistent Recent Tasks List (WorkBuddy / ChatGPT / Codex style) */}
        <div className="flex-1 min-h-0 flex flex-col pt-2 border-t border-black/[0.06]">
          <div className="px-2.5 pb-1.5 flex items-center justify-between shrink-0">
            <span className="text-[11px] font-medium text-[#9CA3AF]">
              最近任务
            </span>
            {tasks.length > 0 && (
              <span className="text-[10.5px] text-[#9CA3AF] tabular-nums">
                {tasks.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
            {tasks.length === 0 ? (
              <div className="px-2.5 py-2 text-[11.5px] text-[#9CA3AF] leading-relaxed">
                做 PPT、做网页、画图或深度问答后，历史任务会自动保存在云端。
              </div>
            ) : (
              tasks.map((t) => {
                const SkillIcon = getSkillIconComponent(t.skill);
                const selected = tab === "agent" && activeTaskId === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => handleSelectTask(t.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSelectTask(t.id);
                    }}
                    className={`group w-full px-2.5 py-2 rounded-[9px] text-[12.5px] transition flex items-center justify-between gap-2 cursor-pointer ${
                      selected
                        ? "bg-white text-[#111827] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-black/[0.06]"
                        : "text-[#4B5563] hover:bg-black/[0.04] hover:text-[#111827] border border-transparent"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <SkillIcon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          t.skill === "mood"
                            ? "text-rose-500"
                            : selected
                              ? "text-blue-600"
                              : "text-[#9CA3AF]"
                        }`}
                      />
                      <span className="truncate">{t.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteTask(t.id, e)}
                      title="删除任务"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/[0.07] text-[#9CA3AF] hover:text-rose-600 transition shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Settings & Profile */}
      <div className="space-y-1.5 pt-3 border-t border-black/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => {
            setTab("settings");
            setMobileMenuOpen(false);
          }}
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
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-[#111827]">
      {/* Calm Light Desktop Left Rail (WorkBuddy / ChatGPT / Linear style) */}
      <aside className="hidden lg:flex w-[244px] shrink-0 bg-[#F3F4F7] border-r border-black/[0.06] flex-col justify-between px-3 py-4 sticky top-0 h-screen select-none">
        {renderSidebarContent()}
      </aside>

      {/* Main Fluid Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Compact Mobile Top Bar */}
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
          <button
            type="button"
            onClick={handleStartNewTask}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111827] text-white text-[12px] font-medium"
          >
            <Plus className="w-3.5 h-3.5" /> 新任务
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-68 bg-[#F3F4F7] border-r border-black/[0.08] p-4 flex flex-col justify-between relative">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute top-3.5 right-3 p-1 text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
              {renderSidebarContent()}
            </div>
            <div
              className="flex-1 bg-black/25 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Active Workspace Canvas */}
        <main className="flex-1 px-4 sm:px-7 lg:px-9 py-6 lg:py-7 max-w-[1520px] w-full mx-auto">
          {tab === "agent" && (
            <AgentWorkbenchTab
              documents={workspace.documents}
              activeTask={activeTask}
              briefCount={workspace.briefs.length}
              hasCustomApiKey={workspace.meta.hasCustomApiKey}
              launchConfig={agentLaunchConfig}
              onLaunchConsumed={() => setAgentLaunchConfig(null)}
              onTaskUpdated={(savedTask) => {
                setActiveTaskId(savedTask.id);
                setWorkspace((prev) => {
                  if (!prev) return prev;
                  const others = (prev.tasks || []).filter(
                    (t) => t.id !== savedTask.id
                  );
                  return { ...prev, tasks: [savedTask, ...others] };
                });
              }}
              onNewTask={handleStartNewTask}
              onCardCreated={(card: ResearchCard) =>
                setWorkspace((prev) =>
                  prev ? { ...prev, cards: [card, ...prev.cards] } : prev
                )
              }
              onSendToReportWriter={(title, content, citations) => {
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
                setActiveTaskId(null);
                setAgentLaunchConfig({
                  skill: "kb_search",
                  docIds: [],
                  useKnowledgeBase: true,
                  prompt: `结合知识库已有底稿，评估这条前沿动态的影响与标的弹性：${brief.title}`,
                  nonce: Date.now(),
                });
                setTab("agent");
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
                setActiveTaskId(null);
                setAgentLaunchConfig({
                  skill: mode === "compare" ? "compare" : "kb_search",
                  docIds,
                  useKnowledgeBase: true,
                  prompt:
                    mode === "compare"
                      ? "横向对比所选文档的核心逻辑、关键盈利/空间数据与主要分歧点。"
                      : "",
                  nonce: Date.now(),
                });
                setTab("agent");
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
