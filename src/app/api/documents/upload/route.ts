import { parseUploadedBuffer } from "@/lib/parsers";
import { detectSectorFromText, extractTickersFromText } from "@/lib/rag";
import { saveRawDocumentFile, updateWorkspaceData } from "@/lib/storage";
import type { ResearchDocument, Sector, SourceChannel } from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import path from "node:path";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请选择要上传的文件" }, { status: 400 });
    }

    // Protect Vercel 4.5MB serverless payload budget cleanly
    if (file.size > 4.2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "单个上传文件请控制在 4MB 以内（超长 PDF 建议拆分或按正文粘贴导入）" },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parsed = await parseUploadedBuffer(file.name, buffer);
    const fullTextSample = parsed.pages
      .slice(0, 3)
      .map((p) => p.content)
      .join("\n");

    const requestedSector = formData.get("sector")?.toString() as Sector | "";
    const requestedChannel =
      (formData.get("sourceChannel")?.toString() as SourceChannel) || "local";
    const brokerOrAuthor =
      formData.get("brokerOrAuthor")?.toString().trim() ||
      (requestedChannel === "broker"
        ? "券商研报上传"
        : requestedChannel === "wecom"
          ? "企业微信导出文件"
          : "白同学本地底稿");

    const customTitle = formData.get("title")?.toString().trim();
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = customTitle || defaultTitle;
    const sector: Sector =
      requestedSector || detectSectorFromText(`${title}\n${fullTextSample}`);
    const tickers = extractTickersFromText(`${title}\n${fullTextSample}`);

    const docId = `doc-${crypto.randomBytes(6).toString("hex")}`;
    const ext = path.extname(file.name).replace(".", "") || parsed.format;
    const rawBlobPath = await saveRawDocumentFile(
      docId,
      ext,
      buffer,
      file.type || "application/octet-stream"
    );

    const now = new Date().toISOString();
    const doc: ResearchDocument = {
      id: docId,
      title,
      sector,
      sourceChannel: requestedChannel,
      format: parsed.format,
      brokerOrAuthor,
      publishDate: now.slice(0, 10),
      tickers,
      tags: [sector, parsed.format.toUpperCase()],
      summary: parsed.summary,
      pageCount: parsed.pages.length,
      pages: parsed.pages,
      rawBlobPath,
      fileSize: file.size,
      createdAt: now,
      updatedAt: now,
    };

    await updateWorkspaceData((ws) => {
      ws.documents.unshift(doc);
    });

    metric("documents.uploaded", 1, {
      format: parsed.format,
      sector,
      outcome: "success",
    });
    metric("documents.parse_duration_ms", performance.now() - startedAt, {
      format: parsed.format,
    });

    return NextResponse.json({ ok: true, document: doc });
  } catch (err) {
    metric("documents.uploaded", 1, { outcome: "error" });
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `文件解析入库失败：${err.message}`
            : "文件解析入库失败",
      },
      { status: 500 }
    );
  }
}
