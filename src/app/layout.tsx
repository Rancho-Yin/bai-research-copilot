import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "白同学 · AI 全能投研工作台",
  description:
    "WorkBuddy / ChatGPT / Canvas 级全能 AI 投研工作台 — 一站式做路演 PPT、写深度 Word 报告、做交互网页、画高清信息图，并支持私募证券五大赛道 @知识库 页码级溯源。",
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
