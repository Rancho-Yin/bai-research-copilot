"use client";

import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const SECTORS = [
  { name: "AI", dot: "bg-blue-500" },
  { name: "硬科技", dot: "bg-indigo-500" },
  { name: "医药", dot: "bg-emerald-500" },
  { name: "新能源", dot: "bg-teal-500" },
  { name: "消费", dot: "bg-amber-500" },
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("bai");
  const [passcode, setPasscode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, passcode }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "账号或口令有误，请重新核对");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("网络连接异常，请稍后重试");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col justify-between relative overflow-hidden">
      {/* Subtle luminous radial glow */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[520px] opacity-60"
        style={{
          background:
            "radial-gradient(ellipse at 50% 0%, rgba(37,99,235,0.09) 0%, rgba(255,255,255,0) 70%)",
        }}
      />

      {/* Minimal Top Brand Bar */}
      <header className="relative z-10 px-6 sm:px-10 py-6 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[#111827] text-white flex items-center justify-center text-sm font-bold tracking-tight shadow-sm">
            白
          </div>
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#111827]">
            白同学投研工作台
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-[12px] text-[#6B7280]">
          {SECTORS.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
              {s.name}
            </span>
          ))}
        </div>
      </header>

      {/* Centered Clean Vault Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-8">
        <div className="w-full max-w-[400px] animate-fade-up">
          <div className="text-center mb-8">
            <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[#111827] leading-tight">
              私募证券投研空间
            </h1>
            <p className="text-[14px] text-[#6B7280] mt-2 leading-relaxed">
              查数有页码、整理有矩阵、成稿导 Word
            </p>
          </div>

          <div className="surface-card rounded-[22px] p-7 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#4B5563] mb-1.5">
                  研究员账号
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  placeholder="bai"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/10 transition"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#4B5563] mb-1.5">
                  专属访问口令
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="请输入专属口令"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] border border-black/[0.09] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-3 focus:ring-blue-500/10 transition"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200/80 px-3.5 py-2.5 text-[12.5px] text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-[#1F2937] disabled:bg-black/30 text-white text-[14px] font-medium flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
              >
                {loading ? "正在验证..." : "进入工作台"}
                {!loading && <ArrowRight className="w-4 h-4 opacity-80" />}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-black/[0.06] flex items-center justify-center gap-4 text-[11.5px] text-[#9CA3AF]">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> 香港私有加密存储
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> 独立账号隔离
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-5 text-center text-[12px] text-[#9CA3AF]">
        专为白同学定制 · 支持桌面端与 iPad 浏览器云端同步访问
      </footer>
    </div>
  );
}
