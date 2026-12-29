import { createOpenAI } from "@ai-sdk/openai";
import { loadWorkspaceData } from "@/lib/storage";
import { metric } from "@vercel/functions";
import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as {
      customBaseUrl?: string;
      customModel?: string;
      customApiKey?: string;
    };

    const ws = await loadWorkspaceData();
    const baseUrl = (body.customBaseUrl ?? ws.settings.customBaseUrl ?? "").trim();
    const modelName = (body.customModel ?? ws.settings.customModel ?? "").trim();
    const incomingKey = (body.customApiKey ?? "").trim();
    const apiKey =
      incomingKey && !incomingKey.includes("••••")
        ? incomingKey
        : ws.settings.customApiKey;

    if (!baseUrl || !modelName || !apiKey) {
      return NextResponse.json(
        { error: "请先完整填写 Base URL、模型名与 API Key（可点上方一键预设快速填充）" },
        { status: 400 }
      );
    }

    const provider = createOpenAI({
      baseURL: baseUrl,
      apiKey,
    });

    const res = await generateText({
      model: provider.chat(modelName),
      prompt: "请仅回复：连通正常",
      maxOutputTokens: 32,
      temperature: 0,
    });

    const elapsedMs = Math.round(performance.now() - startedAt);
    metric("research_ai.byok_test", 1, { outcome: "success" });
    metric("research_ai.byok_test_ms", elapsedMs);

    return NextResponse.json({
      ok: true,
      model: modelName,
      elapsedMs,
      reply: res.text.trim().slice(0, 60),
    });
  } catch (err) {
    metric("research_ai.byok_test", 1, { outcome: "error" });
    const msg = err instanceof Error ? err.message : "连通测试失败";
    return NextResponse.json(
      {
        error: `连通失败：${msg.slice(0, 220)}（请核对 Base URL、模型名或 API Key 余额）`,
      },
      { status: 400 }
    );
  }
}
