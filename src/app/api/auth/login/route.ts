import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifyCredentials,
} from "@/lib/auth";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: string;
      passcode?: string;
    };
    const username = (body.username || "").trim();
    const passcode = body.passcode || "";

    if (!verifyCredentials(username, passcode)) {
      metric("auth.login", 1, { outcome: "invalid" });
      return NextResponse.json(
        { error: "账号或专属访问口令不正确，请检查后重试" },
        { status: 401 }
      );
    }

    const token = await createSessionToken(username);
    metric("auth.login", 1, { outcome: "success" });

    const res = NextResponse.json({
      ok: true,
      user: { username, displayName: "白同学" },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "登录请求格式异常" }, { status: 400 });
  }
}
