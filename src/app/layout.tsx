import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "白同学 · 私募证券投研工作台",
  description:
    "静谧、专注、可溯源的私募证券 AI 投研工作台 — 覆盖 AI、硬科技、医药、新能源、消费五大赛道，支持页码级溯源与标准 Word 报告导出。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#F8F9FB] text-[#111827] antialiased selection:bg-blue-100 selection:text-blue-950">
        {children}
      </body>
    </html>
  );
}
