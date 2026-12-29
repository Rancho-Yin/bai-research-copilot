import { generatePptxBuffer } from "@/lib/pptx-export";
import type { PptDeckData } from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as { deck?: PptDeckData };
    if (!body.deck || !Array.isArray(body.deck.slides)) {
      return NextResponse.json({ error: "缺少 PPT 幻灯片数据" }, { status: 400 });
    }

    const buffer = await generatePptxBuffer(body.deck);
    const safeName = `${(body.deck.title || "投研路演").replace(/[\\/:*?"<>|]/g, "_")}_${new Date()
      .toISOString()
      .slice(0, 10)}.pptx`;

    metric("artifacts.exported_pptx", 1, { outcome: "success" });
    metric("artifacts.pptx_duration_ms", performance.now() - startedAt);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    metric("artifacts.exported_pptx", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "PPT 导出失败" },
      { status: 500 }
    );
  }
}
