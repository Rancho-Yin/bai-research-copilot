import {
  deleteRawDocumentFile,
  loadWorkspaceData,
  readRawDocumentFile,
  updateWorkspaceData,
} from "@/lib/storage";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const data = await loadWorkspaceData();
  const doc = data.documents.find((d) => d.id === id);

  if (!doc) {
    return NextResponse.json({ error: "未找到该文档" }, { status: 404 });
  }

  if (req.nextUrl.searchParams.get("raw") === "1") {
    if (!doc.rawBlobPath) {
      return NextResponse.json(
        { error: "该文档暂无原始二进制附件（可能为剪藏或示例底稿）" },
        { status: 404 }
      );
    }
    const raw = await readRawDocumentFile(doc.rawBlobPath);
    if (!raw) {
      return NextResponse.json({ error: "原始文件读取失败" }, { status: 404 });
    }
    const ext = doc.format === "web" ? "txt" : doc.format;
    const encodedName = encodeURIComponent(`${doc.title}.${ext}`);
    return new NextResponse(new Uint8Array(raw.buffer), {
      headers: {
        "Content-Type": raw.contentType,
        "Content-Disposition": `inline; filename*=UTF-8''${encodedName}`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json({ document: doc });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let found = false;

  await updateWorkspaceData(async (ws) => {
    const idx = ws.documents.findIndex((d) => d.id === id);
    if (idx !== -1) {
      found = true;
      const [removed] = ws.documents.splice(idx, 1);
      await deleteRawDocumentFile(removed.rawBlobPath);
    }
  });

  if (!found) {
    return NextResponse.json({ error: "文档不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
