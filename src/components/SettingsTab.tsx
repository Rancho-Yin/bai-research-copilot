"use client";

import type { WorkspaceSettings } from "@/lib/types";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

const BYOK_PRESETS = [
  {
    name: "DeepSeek 官方",
    tag: "推荐中文投研",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  {
    name: "通义千问",
    tag: "阿里云百炼",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-max",
  },
  {
    name: "Kimi",
    tag: "长文本强",
    baseUrl: "https://api.moonshot.cn/v1",
    model: "moonshot-v1-128k",
  },
  {
    name: "智谱 GLM",
    tag: "glm-4-plus",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-plus",
  },
  {
    name: "OpenRouter",
    tag: "多模型中转",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "deepseek/deepseek-chat",
  },
] as const;

interface SettingsTabProps {
  settings: WorkspaceSettings;
  meta: {
    storageMode: string;
    region: string;
    hasCustomApiKey: boolean;
    hasNotionToken: boolean;
    hasFeishuCreds: boolean;
  };
  sampleCount: number;
  onRefreshWorkspace: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export function SettingsTab({
  settings,
  meta,
  sampleCount,
  onRefreshWorkspace,
  notify,
}: SettingsTabProps) {
  const [form, setForm] = useState<WorkspaceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState<
    "notion" | "feishu" | null
  >(null);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const bookmarkletCode = `javascript:(function(){var t=document.title;var c=(document.querySelector('article,main,.article-content')||document.body).innerText.slice(0,20000);fetch('${origin}/api/documents/clip',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'paste',title:t,content:c,url:location.href,sourceChannel:'broker',brokerOrAuthor:location.hostname})}).then(r=>r.json()).then(d=>alert(d.ok?'已一键收入白同学云端知识库：'+t:'入库失败（请先登录工作台）：'+(d.error||''))).catch(()=>alert('跨域限制：请复制正文后在工作台粘贴导入'));})();`;

  async function handleTestByok() {
    setTestingAi(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customBaseUrl: form.customBaseUrl,
          customModel: form.customModel,
          customApiKey: form.customApiKey,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        elapsedMs?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTestResult({ ok: false, message: data.error || "连通测试失败" });
        notify(data.error || "连通失败", "error");
        return;
      }
      const msg = `连通成功 · 模型 ${data.model} 响应正常（${data.elapsedMs}ms），点击「保存并启用」即可生效。`;
      setTestResult({ ok: true, message: msg });
      notify(`模型 ${data.model} 连通正常`, "success");
    } catch {
      setTestResult({ ok: false, message: "测试请求发送失败" });
    } finally {
      setTestingAi(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_settings", settings: form }),
      });
      if (!res.ok) {
        notify("保存设置失败", "error");
        return;
      }
      await onRefreshWorkspace();
      notify("配置已加密保存至云端私有空间", "success");
    } finally {
      setSaving(false);
    }
  }

  async function handleSync(provider: "notion" | "feishu") {
    setSyncingProvider(provider);
    try {
      const res = await fetch("/api/connectors/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        notify(data.error || "同步失败", "error");
        return;
      }
      await onRefreshWorkspace();
      notify(data.message || "同步完成", "success");
    } finally {
      setSyncingProvider(null);
    }
  }

  async function handleSampleAction(action: "clear_samples" | "restore_samples") {
    if (
      action === "clear_samples" &&
      !confirm("确定清空 5 篇预置示例底稿吗？（不会影响你自己上传或剪藏的文件）")
    ) {
      return;
    }
    const res = await fetch("/api/workspace", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await onRefreshWorkspace();
      notify(
        action === "clear_samples" ? "已清空预置示例底稿" : "已恢复示例底稿",
        "success"
      );
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="max-w-[820px] mx-auto space-y-6 animate-fade-up"
    >
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-black/[0.06]">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] text-[#111827]">
            连接与设置
          </h1>
          <p className="text-[13.5px] text-[#6B7280] mt-1">
            配置你的大模型 API Key、云文档同步及 Word 导出样式
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-black/[0.08] text-[12px] font-medium text-[#4B5563]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          {meta.storageMode === "vercel-private-blob"
            ? `香港私有加密云 (${meta.region})`
            : "本地开发存储"}
        </span>
      </div>

      {/* CARD 1: AI Model BYOK (Top Priority) */}
      <section className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#111827]">
                AI 大模型引擎（自带 API Key）
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                点选服务商自动填充接口地址，粘入密钥即可解锁深度问答与行研撰写
              </p>
            </div>
          </div>

          {meta.hasCustomApiKey ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[12px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> 已启用
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[12px] font-medium">
              待配置 Key
            </span>
          )}
        </div>

        {/* Clean Preset Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {BYOK_PRESETS.map((preset) => {
            const active = form.customBaseUrl === preset.baseUrl;
            return (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setForm({
                    ...form,
                    customBaseUrl: preset.baseUrl,
                    customModel: preset.model,
                  });
                  setTestResult(null);
                  notify(`已填充 ${preset.name} 配置，请输入 API Key`, "info");
                }}
                className={`text-left px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                  active
                    ? "bg-[#111827] text-white border-[#111827]"
                    : "bg-[#F8F9FB] hover:bg-white text-[#111827] border-black/[0.07] hover:border-black/20"
                }`}
              >
                <div className="text-[12.5px] font-semibold truncate">
                  {preset.name}
                </div>
                <div
                  className={`text-[10.5px] truncate mt-0.5 ${
                    active ? "text-white/70" : "text-[#9CA3AF]"
                  }`}
                >
                  {preset.tag}
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
              Base URL
            </label>
            <input
              type="text"
              value={form.customBaseUrl}
              onChange={(e) =>
                setForm({ ...form, customBaseUrl: e.target.value })
              }
              placeholder="https://api.deepseek.com/v1"
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13px] focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
              模型名 (Model)
            </label>
            <input
              type="text"
              value={form.customModel}
              onChange={(e) =>
                setForm({ ...form, customModel: e.target.value })
              }
              placeholder="deepseek-chat"
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13px] focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
              API Key
            </label>
            <input
              type="password"
              value={form.customApiKey}
              onChange={(e) =>
                setForm({ ...form, customApiKey: e.target.value })
              }
              placeholder="sk-..."
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[13px] focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {testResult && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium border ${
              testResult.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {testResult.message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleTestByok}
            disabled={testingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] text-[12.5px] font-medium transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-blue-600" />
            {testingAi ? "测试中..." : "测试连通性"}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[13px] font-medium transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "保存中..." : "保存并启用"}
          </button>
        </div>
      </section>

      {/* CARD 2: Cloud Knowledge Base Connectors */}
      <section className="surface-card rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-[15.5px] font-semibold text-[#111827]">
            网上知识库同步（飞书 · Notion · 券商平台 · 企微）
          </h2>
          <p className="text-[12px] text-[#6B7280] mt-0.5">
            绑定后可定时或一键拉取云端投研文档入库
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Notion */}
          <div className="rounded-xl bg-[#FAFBFD] border border-black/[0.07] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[13.5px] font-semibold text-[#111827]">
                Notion 知识库
              </span>
              <span className="text-[11px] font-medium text-[#6B7280]">
                {meta.hasNotionToken ? "● 已绑定" : "未绑定"}
              </span>
            </div>
            <input
              type="password"
              value={form.notionToken}
              onChange={(e) => setForm({ ...form, notionToken: e.target.value })}
              placeholder="Notion Integration Token (ntn_...)"
              className="w-full px-3 py-2 rounded-xl bg-white border border-black/[0.09] text-[12.5px]"
            />
            <button
              type="button"
              disabled={syncingProvider !== null}
              onClick={() => handleSync("notion")}
              className="w-full py-2 rounded-xl bg-white hover:bg-[#111827] hover:text-white border border-black/[0.09] text-[12.5px] font-medium text-[#111827] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingProvider === "notion" ? "animate-spin" : ""}`}
              />
              {syncingProvider === "notion" ? "同步中..." : "同步 Notion 页面"}
            </button>
          </div>

          {/* Feishu */}
          <div className="rounded-xl bg-[#FAFBFD] border border-black/[0.07] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13.5px] font-semibold text-[#111827]">
                飞书知识库
              </span>
              <span className="text-[11px] font-medium text-[#6B7280]">
                {meta.hasFeishuCreds ? "● 已绑定" : "未绑定"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={form.feishuAppId}
                onChange={(e) =>
                  setForm({ ...form, feishuAppId: e.target.value })
                }
                placeholder="App ID"
                className="px-2.5 py-2 rounded-xl bg-white border border-black/[0.09] text-[12px]"
              />
              <input
                type="password"
                value={form.feishuAppSecret}
                onChange={(e) =>
                  setForm({ ...form, feishuAppSecret: e.target.value })
                }
                placeholder="App Secret"
                className="px-2.5 py-2 rounded-xl bg-white border border-black/[0.09] text-[12px]"
              />
            </div>
            <input
              type="text"
              value={form.feishuSpaceId}
              onChange={(e) =>
                setForm({ ...form, feishuSpaceId: e.target.value })
              }
              placeholder="知识空间 Space ID（可选）"
              className="w-full px-2.5 py-2 rounded-xl bg-white border border-black/[0.09] text-[12px]"
            />
            <button
              type="button"
              disabled={syncingProvider !== null}
              onClick={() => handleSync("feishu")}
              className="w-full py-2 rounded-xl bg-white hover:bg-[#111827] hover:text-white border border-black/[0.09] text-[12.5px] font-medium text-[#111827] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingProvider === "feishu" ? "animate-spin" : ""}`}
              />
              {syncingProvider === "feishu" ? "同步中..." : "同步飞书知识库"}
            </button>
          </div>
        </div>

        {/* Broker Bookmarklet */}
        <div className="rounded-xl bg-[#F8F9FB] border border-black/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[13px] font-semibold text-[#111827] flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-blue-600" />
              券商研报平台浏览器一键剪藏书签
            </div>
            <p className="text-[12px] text-[#6B7280]">
              存为 Chrome 书签后，在慧博 / 萝卜投研 / Choice 等登录态网页点击即可一键收进知识库
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(bookmarkletCode);
              setCopiedBookmarklet(true);
              notify("已复制书签代码，新建书签粘贴为网址即可", "success");
              setTimeout(() => setCopiedBookmarklet(false), 2500);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#111827] hover:text-white border border-black/[0.1] text-[12.5px] font-medium text-[#111827] transition cursor-pointer"
          >
            {copiedBookmarklet ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedBookmarklet ? "已复制" : "复制书签脚本"}
          </button>
        </div>
      </section>

      {/* CARD 3: Word Styling & Sample Data */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-teal-700" />
          <h2 className="text-[15.5px] font-semibold text-[#111827]">
            Word (.docx) 导出模板与示例底稿管理
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
              页眉文字
            </label>
            <input
              type="text"
              value={form.reportHeaderText}
              onChange={(e) =>
                setForm({ ...form, reportHeaderText: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px]"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">
              页脚文字
            </label>
            <input
              type="text"
              value={form.reportFooterText}
              onChange={(e) =>
                setForm({ ...form, reportFooterText: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] border border-black/[0.08] text-[12.5px]"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
          {sampleCount > 0 ? (
            <button
              type="button"
              onClick={() => handleSampleAction("clear_samples")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-medium text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空 {sampleCount} 篇预置示例底稿
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSampleAction("restore_samples")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-medium text-[#4B5563] hover:bg-black/[0.04] transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              恢复预置示例底稿
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#111827] hover:bg-blue-600 text-white text-[13px] font-medium transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "保存中..." : "保存全部更改"}
          </button>
        </div>
      </section>
    </form>
  );
}
