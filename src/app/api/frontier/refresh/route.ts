import { fetchLiveFrontierBriefs } from "@/lib/frontier";
import { loadWorkspaceData, updateWorkspaceData } from "@/lib/storage";
import type { ResearchDocument } from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export async function POST() {
  const startedAt = performance.now();
  try {
    const current = await loadWorkspaceData();
    const { briefs, fetchedLiveCount } = await fetchLiveFrontierBriefs(
      current.settings.watchlistKeywords
    );

    if (fetchedLiveCount > 0) {
      await updateWorkspaceData((ws) => {
        const existingTitles = new Set(ws.briefs.map((b) => b.title));
        const fresh = briefs.filter((b) => !existingTitles.has(b.title));
        ws.briefs = [...fresh, ...ws.briefs].slice(0, 40);
      });
    }

    const updated = await loadWorkspaceData();
    metric("frontier.refreshed", 1, {
      outcome: fetchedLiveCount > 0 ? "live_fetched" : "cached",
    });
    metric("frontier.duration_ms", performance.now() - startedAt);

    return NextResponse.json({
      ok: true,
      fetchedLiveCount,
      briefs: updated.briefs,
      message:
        fetchedLiveCount > 0
          ? `已实时拉取并聚合 ${fetchedLiveCount} 条五大赛道前沿情报`
          : "实时资讯源暂时繁忙，已展示当前最新聚合早报",
    });
  } catch (err) {
    metric("frontier.refreshed", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "刷新前沿早报失败" },
      { status: 500 }
    );
  }
}

// Save a frontier brief directly into 白同学's Knowledge Base
export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as { briefId?: string };
    if (!body.briefId) {
      return NextResponse.json({ error: "缺少 briefId" }, { status: 400 });
    }

    const { result } = await updateWorkspaceData((ws) => {
      const brief = ws.briefs.find((b) => b.id === body.briefId);
      if (!brief) return null;
      if (brief.savedDocId) {
        const existing = ws.documents.find((d) => d.id === brief.savedDocId);
        if (existing) return existing;
      }

      const now = new Date().toISOString();
      const docId = `frontier-${crypto.randomBytes(5).toString("hex")}`;
      const content = [
        `# ${brief.title}`,
        ``,
        `- **赛道分类**：${brief.sector}`,
        `- **情报类型**：${brief.category}（重要度：${brief.impactLevel}）`,
        `- **信息来源**：${brief.source}（${brief.publishedAt}）`,
        ...(brief.tickers.length > 0
          ? [`- **关联标的**：${brief.tickers.join("、")}`]
          : []),
        ...(brief.url ? [`- **原文链接**：${brief.url}`] : []),
        ``,
        `## 核心摘要`,
        brief.summary,
        ``,
        `## 私募投研启示`,
        brief.takeaway,
      ].join("\n");

      const doc: ResearchDocument = {
        id: docId,
        title: `[前沿] ${brief.title}`,
        sector: brief.sector,
        sourceChannel: "frontier",
        format: "web",
        brokerOrAuthor: `${brief.source}（前沿早报收藏）`,
        publishDate: brief.publishedAt.slice(0, 10),
        tickers: brief.tickers,
        tags: [brief.sector, brief.category, "前沿入库"],
        summary: brief.summary,
        pageCount: 1,
        pages: [{ pageNumber: 1, anchorLabel: "第 1 页", content }],
        sourceUrl: brief.url,
        createdAt: now,
        updatedAt: now,
      };

      brief.savedDocId = docId;
      ws.documents.unshift(doc);
      return doc;
    });

    if (!result) {
      return NextResponse.json({ error: "未找到该条早报" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, document: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "收入知识库失败" },
      { status: 500 }
    );
  }
}
