import { buildGroundedFallbackQA, runResearchAI } from "@/lib/ai";
import {
  buildCitations,
  formatGroundedContext,
  retrieveRelevantChunks,
} from "@/lib/rag";
import { loadWorkspaceData } from "@/lib/storage";
import type { Sector, SourceChannel } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      question?: string;
      mode?: "qa" | "compare";
      sectors?: Sector[];
      sourceChannels?: SourceChannel[];
      docIds?: string[];
    };

    const mode = body.mode === "compare" ? "compare" : "qa";
    const question = (body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "请输入您要检索或对比的问题" }, { status: 400 });
    }

    const ws = await loadWorkspaceData();
    const chunks = retrieveRelevantChunks(question, ws.documents, {
      sectors: body.sectors,
      sourceChannels: body.sourceChannels,
      docIds: body.docIds,
      topK: mode === "compare" ? 10 : 8,
    });

    const citations = buildCitations(chunks);

    if (chunks.length === 0) {
      return NextResponse.json({
        answer:
          "当前勾选的知识库范围内暂无匹配文档。请尝试勾选更多来源/赛道，或先在「统一投研资产库」上传相关 Word/PDF/Excel 研报。",
        citations: [],
        engine: "local-rag",
        modelUsed: "知识库检索器",
      });
    }

    const contextBlock = formatGroundedContext(chunks);

    const systemPrompt =
      mode === "compare"
        ? `你是白同学专属的私募证券二级市场资深行业研究助手。你的任务是严格依据给定的【知识库原文片段】，输出一份专业、高信息密度的「多研报/多文档横向对比矩阵」。
硬性铁律：
1. 严禁编造任何原文未出现的财务数字、预测值、毛利率、市占率或日期！若某文档未提及某指标，必须写“原文未披露”。
2. 每一个核心数据和观点句尾必须严格附带角标 [1]、[2] 等，对应给定片段编号 [[1]]、[[2]]。
3. 请先给出一个规范的 Markdown 对比表格（列建议：来源机构/文档、核心逻辑与结论、关键财务/空间数据、核心假设与分歧点），随后用 3-4 条要点总结「卖方/调研的核心分歧点与二级市场预期差」。
4. 语言风格精炼、专业、客观，贴合私募证券投委会汇报标准。`
        : `你是白同学专属的私募证券二级市场资深行业研究助手。你的任务是严格依据给定的【知识库原文片段】，回答白同学的投研问题。
硬性铁律：
1. 零幻觉原则：所有财务数据（营收、净利润、毛利率、增速、估值、产能、批价等）必须 100% 源自所给原文片段，严禁编造！若知识库资料不足以回答某部分，请明确标注“当前知识库未覆盖该口径”。
2. 页码级溯源：每一句事实、数据或观点句末必须用 [1]、[2] 等角标对应原文片段编号 [[1]]、[[2]]。
3. 结构清晰：先给 2-3 句「核心投研结论」，再用分点或 Markdown 表格拆解「关键数据与口径」「分歧与风险提示」。
4. 仅使用简体中文和规范金融术语。`;

    const aiRes = await runResearchAI({
      task: mode,
      system: systemPrompt,
      prompt: `白同学提问：${question}\n\n【知识库原文片段】\n${contextBlock}`,
      settings: ws.settings,
      fallbackText: () => buildGroundedFallbackQA(question, citations, mode),
    });

    return NextResponse.json({
      answer: aiRes.text,
      citations,
      engine: aiRes.engine,
      modelUsed: aiRes.modelUsed,
      notice: aiRes.notice,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "溯源问答服务异常" },
      { status: 500 }
    );
  }
}
