import { loadWorkspaceData } from "@/lib/storage";
import type { ResearchReport } from "@/lib/types";
import { generateReportDocxBuffer } from "@/lib/word-export";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as {
      reportId?: string;
      report?: ResearchReport;
    };
    const ws = await loadWorkspaceData();
    const targetReport =
      body.report || ws.reports.find((r) => r.id === body.reportId);

    if (!targetReport) {
      return NextResponse.json({ error: "未找到要导出的报告" }, { status: 404 });
    }

    const buffer = await generateReportDocxBuffer(targetReport, ws.settings);
    const safeFileName = `${targetReport.title.replace(/[\\/:*?"<>|]/g, "_")}_${new Date()
      .toISOString()
      .slice(0, 10)}.docx`;

    metric("reports.exported_docx", 1, {
      sector: targetReport.sector,
      outcome: "success",
    });
    metric("reports.export_duration_ms", performance.now() - startedAt);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeFileName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    metric("reports.exported_docx", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Word 导出失败" },
      { status: 500 }
    );
  }
}
