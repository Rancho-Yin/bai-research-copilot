import { updateWorkspaceData } from "@/lib/storage";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "缺少任务 id" }, { status: 400 });
  }
  await updateWorkspaceData((ws) => {
    ws.tasks = (ws.tasks || []).filter((t) => t.id !== id);
  });
  return NextResponse.json({ ok: true });
}
