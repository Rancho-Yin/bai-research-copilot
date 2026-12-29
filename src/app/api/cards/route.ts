import { updateWorkspaceData } from "@/lib/storage";
import type { CardCategory, CitationRef, ResearchCard, Sector } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      title?: string;
      sector?: Sector;
      category?: CardCategory;
      content?: string;
      citations?: CitationRef[];
      tickers?: string[];
    };

    if (!body.title?.trim() || !body.content?.trim()) {
      return NextResponse.json(
        { error: "卡片标题与内容不能为空" },
        { status: 400 }
      );
    }

    const card: ResearchCard = {
      id: `card-${crypto.randomBytes(5).toString("hex")}`,
      title: body.title.trim(),
      sector: body.sector || "AI",
      category: body.category || "核心论点",
      content: body.content.trim(),
      citations: Array.isArray(body.citations) ? body.citations : [],
      tickers: Array.isArray(body.tickers) ? body.tickers : [],
      createdAt: new Date().toISOString(),
    };

    await updateWorkspaceData((ws) => {
      ws.cards.unshift(card);
    });

    return NextResponse.json({ ok: true, card });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存卡片失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "缺少卡片 id" }, { status: 400 });
  }
  await updateWorkspaceData((ws) => {
    ws.cards = ws.cards.filter((c) => c.id !== id);
  });
  return NextResponse.json({ ok: true });
}
