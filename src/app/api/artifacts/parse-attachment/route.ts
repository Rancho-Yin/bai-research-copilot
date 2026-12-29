import { parseUploadedBuffer } from "@/lib/parsers";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "未选择附件" }, { status: 400 });
    }
    if (file.size > 4.2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "单个临时附件请控制在 4MB 以内" },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parseUploadedBuffer(file.name, buffer);
    const merged = parsed.pages
      .map((p) => `[${p.anchorLabel}]\n${p.content}`)
      .join("\n\n")
      .slice(0, 16000);

    return NextResponse.json({
      ok: true,
      fileName: file.name,
      format: parsed.format,
      pageCount: parsed.pages.length,
      text: merged,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "附件解析失败" },
      { status: 500 }
    );
  }
}
