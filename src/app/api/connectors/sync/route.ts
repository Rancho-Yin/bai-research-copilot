import { syncFeishuDocuments, syncNotionDocuments } from "@/lib/connectors";
import { loadWorkspaceData, updateWorkspaceData } from "@/lib/storage";
import type { ResearchDocument } from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { provider: "notion" | "feishu" };
    const ws = await loadWorkspaceData();

    let syncedDocs: ResearchDocument[] = [];

    if (body.provider === "notion") {
      if (!ws.settings.notionToken) {
        return NextResponse.json(
          { error: "请先保存您的 Notion Integration Token 再执行同步" },
          { status: 400 }
        );
      }
      syncedDocs = await syncNotionDocuments(ws.settings.notionToken);
    } else if (body.provider === "feishu") {
      if (!ws.settings.feishuAppId || !ws.settings.feishuAppSecret) {
        return NextResponse.json(
          { error: "请先保存飞书应用的 App ID 与 App Secret 再执行同步" },
          { status: 400 }
        );
      }
      syncedDocs = await syncFeishuDocuments({
        appId: ws.settings.feishuAppId,
        appSecret: ws.settings.feishuAppSecret,
        spaceId: ws.settings.feishuSpaceId,
      });
    } else {
      return NextResponse.json({ error: "不支持的同步平台" }, { status: 400 });
    }

    await updateWorkspaceData((data) => {
      for (const doc of syncedDocs) {
        const idx = data.documents.findIndex((d) => d.id === doc.id);
        if (idx !== -1) {
          data.documents[idx] = doc;
        } else {
          data.documents.unshift(doc);
        }
      }
    });

    metric("connectors.synced", 1, {
      provider: body.provider,
      outcome: "success",
    });

    return NextResponse.json({
      ok: true,
      syncedCount: syncedDocs.length,
      message:
        syncedDocs.length > 0
          ? `成功同步 ${syncedDocs.length} 篇${body.provider === "notion" ? "Notion" : "飞书"}投研文档入库`
          : "连接成功，但未在授权范围内发现包含正文的新文档（请检查页面是否已授权给该应用）",
    });
  } catch (err) {
    metric("connectors.synced", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "云文档同步失败" },
      { status: 500 }
    );
  }
}
