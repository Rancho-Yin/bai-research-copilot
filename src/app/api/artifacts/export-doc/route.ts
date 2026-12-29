import { loadWorkspaceData } from "@/lib/storage";
import type { CitationRef, DocumentArtifactData, ResearchReport } from "@/lib/types";
import { generateReportDocxBuffer } from "@/lib/word-export";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      document?: DocumentArtifactData;
      citations?: CitationRef[];
    };
    if (!body.document) {
      return NextResponse.json({ error: "缺少文档数据" }, { status: 400 });
    }

    const ws = await loadWorkspaceData();
    const now = new Date().toISOString();

    // Split markdown by ## headings into structured Word sections
    const rawParts = body.document.markdown
      .split(/\n(?=##\s+)/)
      .map((p) => p.trim())
      .filter(Boolean);

    const sections =
      rawParts.length > 0
        ? rawParts.map((part, idx) => {
            const lines = part.split("\n");
            const firstLine = lines[0];
            if (firstLine.startsWith("## ")) {
              return {
                id: `s-${idx + 1}`,
                title: firstLine.slice(3).trim(),
                content: lines.slice(1).join("\n").trim(),
                citations: idx === 0 ? body.citations || [] : [],
              };
            }
            return {
              id: `s-${idx + 1}`,
              title: idx === 0 ? "正文内容" : `第 ${idx + 1} 部分`,
              content: part,
              citations: idx === 0 ? body.citations || [] : [],
            };
          })
        : [
            {
              id: "s-1",
              title: "正文内容",
              content: body.document.markdown,
              citations: body.citations || [],
            },
          ];

    const virtualReport: ResearchReport = {
      id: "artifact-export",
      title: body.document.title,
      subtitle: body.document.subtitle || "",
      sector: body.document.sector || "AI",
      templateType: "industry_deep",
      author: "白同学",
      tickers: [],
      sections,
      createdAt: now,
      updatedAt: now,
    };

    const buffer = await generateReportDocxBuffer(virtualReport, ws.settings);
    const safeName = `${body.document.title.replace(/[\\/:*?"<>|]/g, "_")}_${now.slice(0, 10)}.docx`;

    metric("artifacts.exported_docx", 1, { outcome: "success" });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Word 文档导出失败" },
      { status: 500 }
    );
  }
}
