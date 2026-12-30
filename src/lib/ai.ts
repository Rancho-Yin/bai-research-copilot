import { createOpenAI } from "@ai-sdk/openai";
import { metric } from "@vercel/functions";
import { generateText } from "ai";
import type { CitationRef, WorkspaceSettings } from "./types";

export const AVAILABLE_GATEWAY_MODELS = [
  {
    id: "deepseek/deepseek-v4.1-flash",
    label: "DeepSeek V4.1 Flash（中文投研默认 · 1M 上下文）",
    tag: "推荐",
  },
  {
    id: "google/gemini-3.8-flash",
    label: "Gemini 3.8 Flash（超快多文档分析 · 1M 上下文）",
    tag: "极速",
  },
  {
    id: "deepseek/deepseek-v4-pro",
    label: "DeepSeek V4 Pro（深度行研推演 · 1M 上下文）",
    tag: "深度",
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash（均衡稳定 · 1M 上下文）",
    tag: "稳定",
  },
] as const;

export interface AiExecutionResult {
  text: string;
  engine: "gateway" | "custom" | "local-rag";
  modelUsed: string;
  notice?: string;
}

function resolveModel(settings: WorkspaceSettings) {
  if (settings.customApiKey && settings.customBaseUrl && settings.customModel) {
    const provider = createOpenAI({
      baseURL: settings.customBaseUrl.trim(),
      apiKey: settings.customApiKey.trim(),
    });
    return {
      model: provider.chat(settings.customModel.trim()),
      engine: "custom" as const,
      modelUsed: settings.customModel.trim(),
    };
  }

  const gatewayModel =
    settings.aiModel ||
    process.env.AI_GATEWAY_MODEL ||
    "deepseek/deepseek-v4.1-flash";

  return {
    model: gatewayModel,
    engine: "gateway" as const,
    modelUsed: gatewayModel,
  };
}

export async function runResearchAI(params: {
  task: "qa" | "compare" | "outline" | "draft_section" | "brief_summary";
  system: string;
  prompt: string;
  settings: WorkspaceSettings;
  temperature?: number;
  maxOutputTokens?: number;
  fallbackText: () => string;
}): Promise<AiExecutionResult> {
  const startedAt = performance.now();
  const resolved = resolveModel(params.settings);

  try {
    const result = await generateText({
      model: resolved.model,
      system: params.system,
      prompt: params.prompt,
      temperature: params.temperature ?? 0.25,
      maxOutputTokens: params.maxOutputTokens ?? 8192,
    });

    metric("research_ai.requests", 1, {
      task: params.task,
      engine: resolved.engine,
      outcome: "success",
    });
    metric("research_ai.duration_ms", performance.now() - startedAt, {
      task: params.task,
      engine: resolved.engine,
    });

    return {
      text: result.text.trim(),
      engine: resolved.engine,
      modelUsed: resolved.modelUsed,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    metric("research_ai.requests", 1, {
      task: params.task,
      engine: resolved.engine,
      outcome: "fallback",
    });
    metric("research_ai.duration_ms", performance.now() - startedAt, {
      task: params.task,
      engine: "local-rag",
    });

    console.warn(`[ai] Falling back to grounded synthesis for ${params.task}:`, errMsg);
    return {
      text: params.fallbackText(),
      engine: "local-rag",
      modelUsed: "本地混合检索溯源引擎",
      notice:
        "当前运行在本地混合检索溯源模式（原文页码定位 100% 可用）。前往左侧「连接与设置」填入你的 DeepSeek / 通义千问 API Key，即可解锁深度 AI 总结与撰写。",
    };
  }
}

export function buildGroundedFallbackQA(
  question: string,
  citations: CitationRef[],
  mode: "qa" | "compare"
): string {
  if (citations.length === 0) {
    return `围绕「${question}」，在当前勾选的知识库范围内暂未检索到直接相关的原文依据。建议放宽赛道或来源勾选范围，或先上传相关研报/纪要文件。`;
  }

  if (mode === "compare") {
    const rows = citations.map(
      (c) =>
        `| ${c.docTitle} (${c.anchorLabel}) | ${c.sector} | ${c.excerpt.replace(/\|/g, "｜")} [${c.index}] |`
    );
    return [
      `### 多文档横向对比矩阵（基于知识库原文精确摘录）`,
      ``,
      `| 来源文档与页码 | 所属赛道 | 核心数据与观点摘录 |`,
      `| --- | --- | --- |`,
      ...rows,
      ``,
      `> 点击任意角标 \`[1]\` ~ \`[${citations.length}]\` 可直接在右侧原文面板定位核对完整上下文。`,
    ].join("\n");
  }

  const bullets = citations.map(
    (c) =>
      `- **《${c.docTitle}》（${c.anchorLabel}）**：${c.excerpt} [${c.index}]`
  );

  return [
    `### 围绕「${question}」的知识库溯源检索结论`,
    ``,
    `已从白同学知识库中精准命中 **${citations.length}** 处高相关原文片段（按时效性与投研信源权重排序）：`,
    ``,
    ...bullets,
    ``,
    `**投研核验提示**：点击上方任意引用角标（如 \`[1]\`），右侧将立即跳转并高亮展示原文完整段落与表格数据。`,
  ].join("\n");
}

export function buildGroundedFallbackSection(
  sectionTitle: string,
  reportTitle: string,
  citations: CitationRef[]
): string {
  if (citations.length === 0) {
    return `围绕《${reportTitle}》的「${sectionTitle}」章节，当前勾选的知识库中暂未命中高相关资料，建议先在资产库上传对应赛道的研报、财报或专家纪要后再生成。`;
  }

  const lines = citations.slice(0, 5).map((c) => {
    return `- 依据《${c.docTitle}》（${c.anchorLabel}）：${c.excerpt} [${c.index}]`;
  });

  return [
    `结合白同学知识库中最新研报、财报与调研纪要，针对「${sectionTitle}」梳理核心论据与数据如下：`,
    ``,
    ...lines,
    ``,
    `（以上内容已严格绑定知识库原文页码出处，你可继续补充个人判断或在「生态与设置」启用云端大模型进行深度行研扩写与润色。）`,
  ].join("\n");
}
