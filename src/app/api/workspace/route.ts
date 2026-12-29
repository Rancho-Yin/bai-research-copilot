import { createInitialSeedData } from "@/lib/seed-data";
import {
  deleteRawDocumentFile,
  isCloudBlobConfigured,
  loadWorkspaceData,
  updateWorkspaceData,
} from "@/lib/storage";
import type { WorkspaceSettings } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const data = await loadWorkspaceData();
  // Mask sensitive secrets before sending settings to client
  const maskedSettings = {
    ...data.settings,
    customApiKey: data.settings.customApiKey ? "••••••••(已保存)" : "",
    feishuAppSecret: data.settings.feishuAppSecret ? "••••••••(已保存)" : "",
    notionToken: data.settings.notionToken ? "••••••••(已保存)" : "",
  };

  return NextResponse.json({
    ...data,
    settings: maskedSettings,
    meta: {
      storageMode: isCloudBlobConfigured() ? "vercel-private-blob" : "local-disk",
      region: process.env.VERCEL_REGION || "local",
      hasCustomApiKey: Boolean(data.settings.customApiKey),
      hasNotionToken: Boolean(data.settings.notionToken),
      hasFeishuCreds: Boolean(
        data.settings.feishuAppId && data.settings.feishuAppSecret
      ),
    },
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "update_settings" | "clear_samples" | "restore_samples";
      settings?: Partial<WorkspaceSettings>;
    };

    if (body.action === "clear_samples") {
      const { data } = await updateWorkspaceData(async (ws) => {
        const samples = ws.documents.filter((d) => d.isSample);
        for (const s of samples) {
          await deleteRawDocumentFile(s.rawBlobPath);
        }
        ws.documents = ws.documents.filter((d) => !d.isSample);
      });
      return NextResponse.json({
        ok: true,
        remainingDocs: data.documents.length,
      });
    }

    if (body.action === "restore_samples") {
      const seed = createInitialSeedData();
      await updateWorkspaceData((ws) => {
        const existingIds = new Set(ws.documents.map((d) => d.id));
        for (const doc of seed.documents) {
          if (!existingIds.has(doc.id)) {
            ws.documents.push(doc);
          }
        }
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "update_settings" && body.settings) {
      await updateWorkspaceData((ws) => {
        const incoming = body.settings!;
        ws.settings = {
          ...ws.settings,
          aiModel: incoming.aiModel ?? ws.settings.aiModel,
          customBaseUrl: incoming.customBaseUrl ?? ws.settings.customBaseUrl,
          customModel: incoming.customModel ?? ws.settings.customModel,
          watchlistKeywords:
            incoming.watchlistKeywords ?? ws.settings.watchlistKeywords,
          feishuAppId: incoming.feishuAppId ?? ws.settings.feishuAppId,
          feishuSpaceId: incoming.feishuSpaceId ?? ws.settings.feishuSpaceId,
          wecomCorpNote: incoming.wecomCorpNote ?? ws.settings.wecomCorpNote,
          reportHeaderText:
            incoming.reportHeaderText ?? ws.settings.reportHeaderText,
          reportFooterText:
            incoming.reportFooterText ?? ws.settings.reportFooterText,
          // Keep existing secret if masked placeholder was submitted back
          customApiKey:
            incoming.customApiKey !== undefined &&
            !incoming.customApiKey.includes("••••")
              ? incoming.customApiKey.trim()
              : ws.settings.customApiKey,
          feishuAppSecret:
            incoming.feishuAppSecret !== undefined &&
            !incoming.feishuAppSecret.includes("••••")
              ? incoming.feishuAppSecret.trim()
              : ws.settings.feishuAppSecret,
          notionToken:
            incoming.notionToken !== undefined &&
            !incoming.notionToken.includes("••••")
              ? incoming.notionToken.trim()
              : ws.settings.notionToken,
        };
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "未知操作类型" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "更新失败" },
      { status: 500 }
    );
  }
}
