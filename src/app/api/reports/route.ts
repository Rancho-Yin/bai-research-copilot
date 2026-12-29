import { buildSummaryFromPages } from "@/lib/parsers";
import { updateWorkspaceData } from "@/lib/storage";
import {
  REPORT_TEMPLATES,
  type ReportSection,
  type ReportTemplateType,
  type ResearchDocument,
  type ResearchReport,
  type Sector,
} from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      title?: string;
      subtitle?: string;
      sector?: Sector;
      templateType?: ReportTemplateType;
      tickers?: string[];
      sections?: ReportSection[];
    };

    const templateType: ReportTemplateType =
      body.templateType || "industry_deep";
    const template = REPORT_TEMPLATES[templateType];
    const now = new Date().toISOString();

    const sections: ReportSection[] =
      body.sections && body.sections.length > 0
        ? body.sections
        : template.defaultSections.map((t, idx) => ({
            id: `sec-${idx + 1}-${crypto.randomBytes(2).toString("hex")}`,
            title: t,
            content: "",
            citations: [],
          }));

    const report: ResearchReport = {
      id: `rep-${crypto.randomBytes(5).toString("hex")}`,
      title: body.title?.trim() || `${body.sector || "AI"}行业深度研究报告`,
      subtitle: body.subtitle?.trim() || template.desc,
      sector: body.sector || "AI",
      templateType,
      author: "白同学",
      tickers: body.tickers || [],
      sections,
      createdAt: now,
      updatedAt: now,
    };

    await updateWorkspaceData((ws) => {
      ws.reports.unshift(report);
    });

    return NextResponse.json({ ok: true, report });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "创建报告失败" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as { report?: ResearchReport };
    if (!body.report?.id) {
      return NextResponse.json({ error: "缺少报告数据" }, { status: 400 });
    }

    const updatedReport: ResearchReport = {
      ...body.report,
      updatedAt: new Date().toISOString(),
    };

    await updateWorkspaceData((ws) => {
      const idx = ws.reports.findIndex((r) => r.id === updatedReport.id);
      if (idx === -1) {
        ws.reports.unshift(updatedReport);
      } else {
        ws.reports[idx] = updatedReport;
      }
    });

    return NextResponse.json({ ok: true, report: updatedReport });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存报告失败" },
      { status: 500 }
    );
  }
}

// Flywheel: archive finalized report back into 白同学's Knowledge Base
export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { reportId?: string };
    if (!body.reportId) {
      return NextResponse.json({ error: "缺少 reportId" }, { status: 400 });
    }

    const { result } = await updateWorkspaceData((ws) => {
      const report = ws.reports.find((r) => r.id === body.reportId);
      if (!report) return null;

      const now = new Date().toISOString();
      const docId =
        report.savedBackToKbDocId ||
        `repdoc-${crypto.randomBytes(5).toString("hex")}`;

      const pages = report.sections.map((sec, idx) => ({
        pageNumber: idx + 1,
        anchorLabel: `第 ${idx + 1} 章`,
        content: `## ${sec.title}\n\n${sec.content || "(本章暂无正文)"}`,
      }));

      const doc: ResearchDocument = {
        id: docId,
        title: `[白同学成稿] ${report.title}`,
        sector: report.sector,
        sourceChannel: "local",
        format: "docx",
        brokerOrAuthor: `${report.author || "白同学"} · 内部定稿行研`,
        publishDate: now.slice(0, 10),
        tickers: report.tickers,
        tags: [report.sector, "历史定稿", "知识复利"],
        summary: buildSummaryFromPages(pages),
        pageCount: pages.length,
        pages,
        createdAt: now,
        updatedAt: now,
      };

      const existingIdx = ws.documents.findIndex((d) => d.id === docId);
      if (existingIdx !== -1) {
        ws.documents[existingIdx] = doc;
      } else {
        ws.documents.unshift(doc);
      }
      report.savedBackToKbDocId = docId;
      return doc;
    });

    if (!result) {
      return NextResponse.json({ error: "报告不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, document: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "沉淀回知识库失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "缺少报告 id" }, { status: 400 });
  }
  await updateWorkspaceData((ws) => {
    ws.reports = ws.reports.filter((r) => r.id !== id);
  });
  return NextResponse.json({ ok: true });
}
