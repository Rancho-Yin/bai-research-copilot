import { buildGroundedFallbackSection, runResearchAI } from "@/lib/ai";
import {
  buildCitations,
  formatGroundedContext,
  retrieveRelevantChunks,
} from "@/lib/rag";
import { loadWorkspaceData } from "@/lib/storage";
import type { Sector } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action: "draft_section" | "polish_section" | "generate_outline";
      reportTitle: string;
      sector: Sector;
      sectionTitle?: string;
      existingContent?: string;
      instruction?: string;
      docIds?: string[];
      cardContents?: string[];
    };

    const ws = await loadWorkspaceData();

    if (body.action === "polish_section") {
      const content = (body.existingContent || "").trim();
      if (!content) {
        return NextResponse.json({ error: "当前章节没有可润色的正文" }, { status: 400 });
      }
      const aiRes = await runResearchAI({
        task: "draft_section",
        system:
          "你是私募证券行业研究首席编辑。请将给定草稿润色为专业、逻辑严密、适合呈报投委会的二级市场行研文风。必须严格保留原有的所有数字、表格和 [1][2] 引用角标，禁止编造任何新数字。",
        prompt: `报告：《${body.reportTitle}》\n章节：${body.sectionTitle || ""}\n额外要求：${body.instruction || "语言更凝练，突出预期差与关键数据"}\n\n待润色正文：\n${content}`,
        settings: ws.settings,
        fallbackText: () => content,
      });

      return NextResponse.json({
        content: aiRes.text,
        citations: [],
        engine: aiRes.engine,
        modelUsed: aiRes.modelUsed,
        notice: aiRes.notice,
      });
    }

    const searchQuery = `${body.reportTitle} ${body.sectionTitle || ""} ${body.instruction || ""}`;
    const chunks = retrieveRelevantChunks(searchQuery, ws.documents, {
      sectors: body.docIds?.length ? undefined : [body.sector],
      docIds: body.docIds,
      topK: 7,
    });

    // Fallback to all sectors if sector-only search yielded empty
    const effectiveChunks =
      chunks.length > 0
        ? chunks
        : retrieveRelevantChunks(searchQuery, ws.documents, { topK: 6 });

    const citations = buildCitations(effectiveChunks);
    const contextBlock = formatGroundedContext(effectiveChunks);
    const cardsBlock =
      body.cardContents && body.cardContents.length > 0
        ? `\n\n【白同学已整理的投研卡片素材】\n${body.cardContents.join("\n---\n")}`
        : "";

    if (body.action === "generate_outline") {
      const aiRes = await runResearchAI({
        task: "outline",
        system:
          "你是私募证券行业研究专家。请根据报告主题和知识库素材，生成一份 5-6 个一级章节的二级市场行业研究报告大纲。每行仅输出一个章节标题（例如：一、核心投资观点与预期差），不要输出多余解释。",
        prompt: `报告主题：《${body.reportTitle}》（赛道：${body.sector}）\n补充要求：${body.instruction || "覆盖景气度、产业链、竞争格局、标的估值与风险"}\n\n可参考知识库片段：\n${contextBlock}`,
        settings: ws.settings,
        fallbackText: () =>
          [
            "一、核心投资观点与预期差",
            "二、行业景气度与市场空间测算",
            "三、产业链上下游与商业模式拆解",
            "四、竞争格局、卖方分歧与核心壁垒",
            "五、重点标的梳理与盈利预测估值",
            "六、核心风险提示与跟踪指标",
          ].join("\n"),
      });

      const titles = aiRes.text
        .split("\n")
        .map((l) => l.replace(/^[-*#\d.\s]+/, "").trim())
        .filter((l) => l.length >= 4 && l.length <= 48)
        .slice(0, 8);

      return NextResponse.json({
        outline:
          titles.length >= 3
            ? titles
            : [
                "一、核心投资观点与预期差",
                "二、行业景气度与市场空间测算",
                "三、产业链拆解与竞争格局",
                "四、重点标的盈利预测与估值",
                "五、核心风险提示",
              ],
        engine: aiRes.engine,
        modelUsed: aiRes.modelUsed,
        notice: aiRes.notice,
      });
    }

    // draft_section
    const sectionTitle = body.sectionTitle || "核心分析";
    const aiRes = await runResearchAI({
      task: "draft_section",
      system: `你是白同学专属的私募证券行业研究写作助手。请严格依据【知识库原文片段】和【投研卡片素材】，撰写报告的指定章节正文。
严格规则：
1. 所有数字、预测值、毛利率、市占率、公司进展必须完全来自所给资料，严禁杜撰！资料中若有表格数据，请提炼整理成规范的 Markdown 表格。
2. 每句引用资料的论据末尾必须标注对应编号 [1]、[2] 等（与 [[1]]、[[2]] 严格对应）。
3. 风格客观凝练、直奔结论，适合直接导出到 Word 提交私募投委会。
4. 直接输出该章节正文内容，不要重复输出章节大标题。`,
      prompt: `报告题目：《${body.reportTitle}》（赛道：${body.sector}）\n待撰写章节：${sectionTitle}\n已有草稿（可参考补充）：${body.existingContent || "无"}\n具体指令：${body.instruction || "结合知识库最新数据与观点，写出专业、有数据支撑的分析段落"}\n\n【知识库原文片段】\n${contextBlock}${cardsBlock}`,
      settings: ws.settings,
      fallbackText: () =>
        buildGroundedFallbackSection(sectionTitle, body.reportTitle, citations),
    });

    return NextResponse.json({
      content: aiRes.text,
      citations,
      engine: aiRes.engine,
      modelUsed: aiRes.modelUsed,
      notice: aiRes.notice,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI 辅助撰写失败" },
      { status: 500 }
    );
  }
}
