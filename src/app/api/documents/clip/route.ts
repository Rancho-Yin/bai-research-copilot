import {
  buildSummaryFromPages,
  fetchAndClipWebPage,
  splitTextIntoPages,
} from "@/lib/parsers";
import { detectSectorFromText, extractTickersFromText } from "@/lib/rag";
import { updateWorkspaceData } from "@/lib/storage";
import type { ResearchDocument, Sector, SourceChannel } from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode: "url" | "paste";
      url?: string;
      title?: string;
      content?: string;
      sector?: Sector | "";
      sourceChannel?: SourceChannel;
      brokerOrAuthor?: string;
    };

    const sourceChannel: SourceChannel = body.sourceChannel || "broker";
    let title = (body.title || "").trim();
    let pages;
    let summary = "";
    let sourceUrl: string | undefined;

    if (body.mode === "url") {
      const targetUrl = (body.url || "").trim();
      if (!/^https?:\/\//i.test(targetUrl)) {
        return NextResponse.json(
          { error: "请输入有效的 http:// 或 https:// 网页/研报链接" },
          { status: 400 }
        );
      }
      sourceUrl = targetUrl;
      const clipped = await fetchAndClipWebPage(targetUrl);
      title = title || clipped.title;
      pages = clipped.pages;
      summary = clipped.summary;
    } else {
      const text = (body.content || "").trim();
      if (text.length < 10) {
        return NextResponse.json(
          { error: "请粘贴不少于 10 字的研报正文、纪要或云文档内容" },
          { status: 400 }
        );
      }
      title = title || text.split("\n")[0].slice(0, 50) || "未命名剪藏资料";
      pages = splitTextIntoPages(text, 1800, "第");
      summary = buildSummaryFromPages(pages);
      sourceUrl = body.url?.trim() || undefined;
    }

    const sampleText = `${title}\n${pages
      .slice(0, 2)
      .map((p) => p.content)
      .join("\n")}`;
    const sector: Sector = body.sector || detectSectorFromText(sampleText);
    const tickers = extractTickersFromText(sampleText);

    const now = new Date().toISOString();
    const doc: ResearchDocument = {
      id: `clip-${crypto.randomBytes(6).toString("hex")}`,
      title,
      sector,
      sourceChannel,
      format: body.mode === "url" ? "web" : "txt",
      brokerOrAuthor:
        body.brokerOrAuthor?.trim() ||
        (sourceChannel === "broker"
          ? "券商平台剪藏"
          : sourceChannel === "wecom"
            ? "企业微信纪要导入"
            : sourceChannel === "feishu"
              ? "飞书文档导入"
              : sourceChannel === "notion"
                ? "Notion 文档导入"
                : "网页剪藏"),
      publishDate: now.slice(0, 10),
      tickers,
      tags: [sector, body.mode === "url" ? "网页剪藏" : "全文导入"],
      summary,
      pageCount: pages.length,
      pages,
      sourceUrl,
      createdAt: now,
      updatedAt: now,
    };

    await updateWorkspaceData((ws) => {
      ws.documents.unshift(doc);
    });

    metric("documents.clipped", 1, {
      mode: body.mode,
      channel: sourceChannel,
      outcome: "success",
    });

    return NextResponse.json({ ok: true, document: doc });
  } catch (err) {
    metric("documents.clipped", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "剪藏入库失败" },
      { status: 500 }
    );
  }
}
