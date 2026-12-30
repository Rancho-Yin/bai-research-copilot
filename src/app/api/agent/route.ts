import {
  buildFallbackDocument,
  buildFallbackPptDeck,
  buildFallbackSvgInfographic,
  buildFallbackWebpage,
} from "@/lib/agent-fallbacks";
import { buildGroundedFallbackQA, runResearchAI } from "@/lib/ai";
import {
  buildPptDeckFromMarkdown,
  sanitizePptDeck,
} from "@/lib/pptx-sanitize";
import {
  buildCitations,
  detectSectorFromText,
  formatGroundedContext,
  retrieveRelevantChunks,
} from "@/lib/rag";
import { loadWorkspaceData, updateWorkspaceData } from "@/lib/storage";
import type {
  AgentArtifact,
  AgentMessage,
  AgentSkill,
  AgentTask,
  CitationRef,
  PptDeckData,
  Sector,
  SourceChannel,
  WorkspaceSettings,
} from "@/lib/types";
import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";

function extractCodeBlock(text: string, lang: string): string | null {
  const re = new RegExp("```(?:" + lang + ")?\\s*([\\s\\S]*?)```", "i");
  const m = text.match(re);
  return m ? m[1].trim() : null;
}

function tryParseJson<T>(raw: string): T | null {
  const fenced = extractCodeBlock(raw, "json") || raw;
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  const candidate = fenced.slice(start, end + 1);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Repair common LLM JSON hiccups (trailing commas, smart quotes, comments)
    try {
      const repaired = candidate
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/\/\/[^\n]*/g, "")
        .replace(/[\u201C\u201D]/g, '"');
      return JSON.parse(repaired) as T;
    } catch {
      return null;
    }
  }
}

/**
 * Natural-language intent detector for general "chat" mode:
 * Lets the user discuss a plan freely and say "把这个方案做成 PPT / 导出 PDF / 做个网页 / 画张图"
 * without manually switching the top skill pill!
 */
function detectDeliveryIntent(prompt: string): {
  skill: AgentSkill;
  preferPdf: boolean;
  autoRouted: boolean;
} {
  const p = prompt.trim();
  const isQuestionOnly =
    /^(什么是|怎么用|如何学习|请问.*是什么|区别是什么)/.test(p) &&
    !/(帮我|给我|生成|制作|做一份|做一个|导出|转成|输出)/.test(p);
  if (isQuestionOnly) {
    return { skill: "chat", preferPdf: false, autoRouted: false };
  }

  const wantsCreate =
    /(做|制作|生成|输出|出(?:一份|一个|一篇|一张|个|份|套)?|整理成|写成|撰写|起草|转成|导出|构建|开发|画|绘制|给我一份|给一份|来一份|整一份|弄一份|做个|写个|画个)/.test(
      p
    );

  if (!wantsCreate) {
    return { skill: "chat", preferPdf: false, autoRouted: false };
  }

  // 1. PPT / Slides
  if (/(ppt|pptx|幻灯片|演示文稿|路演稿|路演\s*deck|slides)/i.test(p)) {
    return {
      skill: "ppt",
      preferPdf: /pdf/i.test(p),
      autoRouted: true,
    };
  }

  // 2. Interactive Webpage / HTML App
  if (
    /(网页|html|交互页面|web\s*应用|在线工具|计算器|测算器|看板|dashboard|落地页|展示页)/i.test(
      p
    )
  ) {
    return { skill: "webpage", preferPdf: false, autoRouted: true };
  }

  // 3. Infographic / Diagram / Image
  if (
    /(画一张|绘制|信息图|架构图|产业链图|全景图|流程图|配图|海报|示意图|思维导图|生图|生成图片|生成一张图)/.test(
      p
    )
  ) {
    return { skill: "image", preferPdf: false, autoRouted: true };
  }

  // 4. PDF / Word / Markdown / Formal Report or Proposal Document
  if (
    /(pdf|word|docx|markdown|md文档|行业研究报告|研究报告|行研报告|深度报告|完整方案|正式方案|方案文档|报告文档|项目方案|调研报告|纪要文档|备忘录)/i.test(
      p
    )
  ) {
    return {
      skill: "report",
      preferPdf: /pdf/i.test(p),
      autoRouted: true,
    };
  }

  return { skill: "chat", preferPdf: false, autoRouted: false };
}

function buildConversationHistoryContext(
  task: AgentTask | undefined,
  explicitSourceContent?: string
): string {
  const parts: string[] = [];

  if (explicitSourceContent?.trim()) {
    parts.push(
      `【用户指定要转化的核心方案原文（请完整保留关键逻辑、数据与结构）】\n${explicitSourceContent.trim().slice(0, 12000)}`
    );
  }

  if (task && task.messages.length > 0) {
    const recent = task.messages.slice(-12);
    const lines: string[] = [];
    let budget = 14000;
    for (let i = recent.length - 1; i >= 0; i--) {
      const m = recent[i];
      const speaker = m.role === "user" ? "白同学" : "AI搭子";
      const extraDoc = m.artifact?.document?.markdown
        ? `\n[附已生成文档《${m.artifact.document.title}》]\n${m.artifact.document.markdown.slice(0, 2800)}`
        : "";
      const text = `${speaker}：${m.content.slice(0, 2800)}${extraDoc}`;
      if (budget - text.length < 0 && lines.length > 0) break;
      lines.unshift(text);
      budget -= text.length;
    }
    if (lines.length > 0) {
      parts.push(`【完整多轮沟通上下文】\n${lines.join("\n\n")}`);
    }
  }

  return parts.join("\n\n");
}

async function tryGenerateRasterImage(
  prompt: string,
  settings: WorkspaceSettings
): Promise<string | null> {
  const wantsPhoto = /写实|照片|摄影|封面图|插画|海报|人物|风景|3D|油画|水墨|赛博/.test(
    prompt
  );
  if (!wantsPhoto || !settings.customApiKey || !settings.customBaseUrl) {
    return null;
  }
  const base = settings.customBaseUrl.replace(/\/+$/, "");
  if (base.includes("api.deepseek.com")) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const res = await fetch(`${base}/images/generations`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.customApiKey}`,
      },
      body: JSON.stringify({
        prompt,
        n: 1,
        size: "1024x1024",
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const item = json.data?.[0];
    if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
    if (item?.url) return item.url;
    return null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as {
      taskId?: string;
      prompt?: string;
      skill?: AgentSkill;
      useKnowledgeBase?: boolean;
      sectors?: Sector[];
      sourceChannels?: SourceChannel[];
      docIds?: string[];
      attachmentText?: string;
      attachmentNames?: string[];
      sourceContent?: string;
      previousArtifact?: AgentArtifact | null;
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json({ error: "请输入你的任务或问题" }, { status: 400 });
    }

    const requestedSkill: AgentSkill = body.skill || "chat";
    // Auto-route natural delivery requests in general "chat" mode!
    const detected =
      requestedSkill === "chat"
        ? detectDeliveryIntent(prompt)
        : {
            skill: requestedSkill,
            preferPdf: /pdf/i.test(prompt),
            autoRouted: false,
          };

    const skill: AgentSkill = detected.skill;
    const isKbSkill = skill === "kb_search" || skill === "compare";
    const useKB =
      skill === "mood" ? false : isKbSkill ? true : (body.useKnowledgeBase ?? false);
    const ws = await loadWorkspaceData();

    const existingTask = body.taskId
      ? (ws.tasks || []).find((t) => t.id === body.taskId)
      : undefined;

    const historyText = buildConversationHistoryContext(
      existingTask,
      body.sourceContent
    );

    // Optional Knowledge Base RAG grounding
    let citations: CitationRef[] = [];
    let kbContext = "";
    if (useKB) {
      const chunks = retrieveRelevantChunks(prompt, ws.documents, {
        sectors: body.docIds?.length ? undefined : body.sectors,
        sourceChannels: body.docIds?.length ? undefined : body.sourceChannels,
        docIds: body.docIds?.length ? body.docIds : undefined,
        topK: skill === "compare" ? 10 : skill === "kb_search" ? 8 : 6,
      });
      citations = buildCitations(chunks);
      if (chunks.length > 0) {
        kbContext = formatGroundedContext(chunks);
      }
    }

    const attachmentContext = body.attachmentText?.trim()
      ? `\n\n【本次随手上传的附件内容】\n${body.attachmentText.slice(0, 14000)}`
      : "";

    const prevArtifactContext = body.previousArtifact
      ? `\n\n【当前画布中已有作品（若用户要求修改/迭代，请在此基础上升级）】\n标题：${body.previousArtifact.title}\n类型：${body.previousArtifact.type}\n${
          body.previousArtifact.ppt
            ? JSON.stringify(body.previousArtifact.ppt).slice(0, 8000)
            : body.previousArtifact.document
              ? body.previousArtifact.document.markdown.slice(0, 8000)
              : body.previousArtifact.webpage
                ? body.previousArtifact.webpage.html.slice(0, 8000)
                : ""
        }`
      : "";

    const detectedSector =
      citations[0]?.sector ||
      detectSectorFromText(`${prompt} ${historyText.slice(0, 800)} ${attachmentContext}`);
    const now = new Date().toISOString();

    let assistantContent = "";
    let artifact: AgentArtifact | undefined;
    let modelUsed = "";
    let engine = "";
    let notice: string | undefined;

    // ==================== SKILL 1: PPT DECK GENERATION ====================
    if (skill === "ppt") {
      const system = `你是白同学的顶级投行与商业路演 PPT 专家。请严格只输出一个合法 JSON 对象（不要输出任何解释文字），用于生成专业 16:9 可编辑演示文稿（同时支持导出 .pptx 与 .pdf）。
JSON 结构必须严格如下（所有字段值必须为纯字符串或纯字符串数组，禁止在 bullets 中嵌套对象）：
{
  "title": "主标题（简短有力）",
  "subtitle": "副标题",
  "author": "白同学",
  "date": "${now.slice(0, 10)}",
  "sector": "${detectedSector}",
  "slides": [
    { "id": "s1", "layout": "cover", "eyebrow": "专题路演演示", "title": "...", "subtitle": "..." },
    { "id": "s2", "layout": "metrics", "eyebrow": "01 · 核心指标", "title": "...", "metrics": [{"label":"...","value":"...","delta":"..."}], "bullets": ["纯字符串要点1","纯字符串要点2"], "takeaway": "底部核心结论" },
    { "id": "s3", "layout": "two_col", "eyebrow": "02 · 对比与逻辑", "title": "...", "leftTitle": "...", "leftBullets": ["..."], "rightTitle": "...", "rightBullets": ["..."], "takeaway": "..." },
    { "id": "s4", "layout": "table", "eyebrow": "03 · 数据对比矩阵", "title": "...", "tableHeaders": ["列1","列2","列3","列4"], "tableRows": [["字符串","字符串","字符串","字符串"]], "takeaway": "..." },
    { "id": "s5", "layout": "bullets", "eyebrow": "04 · 深度拆解", "title": "...", "bullets": ["..."], "takeaway": "..." },
    { "id": "s6", "layout": "summary", "eyebrow": "05 · 总结与行动建议", "title": "...", "bullets": ["..."], "takeaway": "..." }
  ]
}
要求：
1. 生成 6-8 页高信息密度中文幻灯片；
2. 如果【完整多轮沟通上下文】或【核心方案原文】中已有讨论过的具体方案、数据或结构，必须完整忠实地整理进幻灯片中；
3. 如果提供了【知识库原文】或附件，优先采用其中的真实数据，禁止编造具体财报数字。`;

      const fallbackDeck = () => {
        const topicHint = existingTask?.title
          ? `${existingTask.title}`
          : prompt;
        if (body.sourceContent?.trim()) {
          const fromMd = buildPptDeckFromMarkdown(
            body.sourceContent,
            topicHint,
            detectedSector
          );
          if (fromMd) return fromMd;
        }
        return buildFallbackPptDeck(
          prompt.includes("刚才") || prompt.includes("这套") || prompt.includes("上面")
            ? topicHint
            : prompt,
          detectedSector,
          citations
        );
      };

      const aiRes = await runResearchAI({
        task: "outline",
        system,
        maxOutputTokens: 8192,
        prompt: `任务指令：${prompt}${historyText ? `\n\n${historyText}` : ""}${kbContext ? `\n\n【知识库原文】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
        settings: ws.settings,
        fallbackText: () => JSON.stringify(fallbackDeck()),
      });

      const parsedRaw = tryParseJson<PptDeckData>(aiRes.text);
      let finalDeck: PptDeckData;
      if (parsedRaw && Array.isArray(parsedRaw.slides) && parsedRaw.slides.length > 0) {
        finalDeck = sanitizePptDeck(parsedRaw, prompt.slice(0, 32), detectedSector);
      } else if (aiRes.engine !== "local-rag") {
        // Real LLM returned non-JSON outline — preserve its real content as slides!
        finalDeck =
          buildPptDeckFromMarkdown(aiRes.text, prompt.slice(0, 32), detectedSector) ||
          sanitizePptDeck(fallbackDeck(), prompt.slice(0, 32), detectedSector);
      } else {
        finalDeck = sanitizePptDeck(fallbackDeck(), prompt.slice(0, 32), detectedSector);
      }

      artifact = {
        id: `art-ppt-${crypto.randomBytes(4).toString("hex")}`,
        type: "ppt",
        title: finalDeck.title || "路演演示文稿",
        createdAt: now,
        ppt: finalDeck,
      };
      const routeHint = detected.autoRouted
        ? "（已自动识别你的演示文稿交付需求）"
        : "";
      assistantContent = `已为你生成 **${finalDeck.slides.length} 页** 16:9 演示文稿 **《${finalDeck.title}》**${routeHint}。\n\n你可以在右侧画布逐页翻阅预览，点击右上角 **「导出 .pptx」**（可编辑 PowerPoint）或 **「导出 PDF」**（16:9 高清演示稿）直接下载到本地；需要修改任意页面内容，继续对话即可实时更新。`;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 2: INTERACTIVE WEBPAGE ====================
    else if (skill === "webpage") {
      const system = `你是顶尖全栈交互前端工程师（Linear / Apple / Stripe 级审美）。请根据白同学的沟通方案与需求，输出一个**完整、独立、可直接运行**的单文件 HTML5 交互网页（内联 CSS 与原生 JavaScript，不依赖任何外部 CDN 或外部图片链接）。
要求：
1. 视觉风格：极简高级、浅色清爽（#F8F9FB 画布 + 纯白圆角卡片 + 清晰的中文无衬线字体 PingFang SC + 等宽数字 tabular-nums）。
2. 完整落地交互：如果是计算器、测算器、数据看板、方案展示页或交互工具，必须编写可直接操作运行的滑块、标签切换、表单、动态图表或实时计算逻辑。
3. 若对话上下文中已有讨论好的方案或数据，请完整融入网页中。
4. 请将完整 HTML 代码放在 \`\`\`html ... \`\`\` 代码块中返回。`;

      const aiRes = await runResearchAI({
        task: "draft_section",
        system,
        maxOutputTokens: 8192,
        prompt: `网页需求：${prompt}${historyText ? `\n\n${historyText}` : ""}${kbContext ? `\n\n【可参考的知识库数据】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
        settings: ws.settings,
        fallbackText: () =>
          "```html\n" + buildFallbackWebpage(prompt).html + "\n```",
      });

      const extractedHtml =
        extractCodeBlock(aiRes.text, "html") ||
        (aiRes.text.includes("<html") || aiRes.text.includes("<!DOCTYPE")
          ? aiRes.text
          : null);

      const fallbackWeb = buildFallbackWebpage(prompt);
      const html = extractedHtml || fallbackWeb.html;
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const webTitle =
        (titleMatch ? titleMatch[1].trim() : "") || fallbackWeb.title;

      artifact = {
        id: `art-web-${crypto.randomBytes(4).toString("hex")}`,
        type: "webpage",
        title: webTitle,
        createdAt: now,
        webpage: {
          title: webTitle,
          description: "交互式单文件 HTML 应用，支持右侧实时操作、全屏预览与下载 .html",
          html,
        },
      };
      const routeHint = detected.autoRouted
        ? "（已自动识别你的交互网页交付需求）"
        : "";
      assistantContent = `已为你构建交互式网页 **《${webTitle}》**${routeHint}，右侧画布已实时渲染运行！\n\n你可以直接在右侧交互操作、点击 **「全屏」** 在独立标签页体验、切换 **「源码」** 复制代码，或点击 **「下载 .html」** 保存到本地双击即用。`;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 3: IMAGE / INFOGRAPHIC STUDIO ====================
    else if (skill === "image") {
      const rasterUrl = await tryGenerateRasterImage(prompt, ws.settings);
      if (rasterUrl) {
        const imgTitle = prompt.slice(0, 28);
        artifact = {
          id: `art-img-${crypto.randomBytes(4).toString("hex")}`,
          type: "image",
          title: imgTitle,
          createdAt: now,
          image: {
            title: imgTitle,
            caption: "AI 生成配图（支持右侧高清下载）",
            kind: "raster",
            imageUrl: rasterUrl,
            promptUsed: prompt,
          },
        };
        assistantContent = `已为你生成配图 **《${imgTitle}》**，可在右侧预览并一键下载保存。`;
        modelUsed = "AI Image Engine";
        engine = "custom";
      } else {
        const system = `你是顶级信息图与商业视觉设计师（麦肯锡 / 华尔街日报 / Apple 信息图风格）。请根据白同学的描述与沟通内容，直接输出一个完整、精美、零错位、零文字重叠的 **1200x680 矢量 SVG 信息图 / 架构图 / 产业链图 / 数据可视化图表**。
严格规范：
1. 必须包含 \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 680" width="1200" height="680">...</svg>\`。
2. 字体统一使用 \`font-family="PingFang SC, Microsoft YaHei, sans-serif"\`，字号合理（标题 24-28px、卡片小标 15-17px、正文 12-14px），严禁文字超出矩形边界或重叠。
3. 配色克制高级：浅灰白背景 \`#F8FAFC\`、深藏蓝顶栏 \`#0F172A\`、白底卡片配细边框 \`#E2E8F0\`，点缀藏蓝 \`#2563EB\` / 青绿 \`#0D9488\` / 琥珀 \`#D97706\`。
4. 仅把完整 SVG 代码放在 \`\`\`svg ... \`\`\` 代码块中输出。`;

        const aiRes = await runResearchAI({
          task: "draft_section",
          system,
          maxOutputTokens: 8192,
          prompt: `画图需求：${prompt}${historyText ? `\n\n${historyText}` : ""}${kbContext ? `\n\n【可参考的知识库数据】\n${kbContext}` : ""}${attachmentContext}`,
          settings: ws.settings,
          fallbackText: () =>
            "```svg\n" +
            (buildFallbackSvgInfographic(prompt, detectedSector).svg || "") +
            "\n```",
        });

        const extractedSvg =
          extractCodeBlock(aiRes.text, "svg") ||
          extractCodeBlock(aiRes.text, "xml") ||
          aiRes.text.match(/<svg[\s\S]*?<\/svg>/i)?.[0] ||
          null;

        const fallbackImg = buildFallbackSvgInfographic(prompt, detectedSector);
        const svg = extractedSvg || fallbackImg.svg || "";

        artifact = {
          id: `art-img-${crypto.randomBytes(4).toString("hex")}`,
          type: "image",
          title: fallbackImg.title,
          createdAt: now,
          image: {
            title: fallbackImg.title,
            caption:
              "高清晰度矢量图（右侧支持一键导出 2x 高清 PNG 与 SVG，直接插入 Word/PPT/PDF）",
            kind: "svg",
            svg,
            promptUsed: prompt,
          },
        };
        assistantContent = `已为你绘制矢量高清信息图 **《${fallbackImg.title}》**！\n\n右侧画布支持直接查看并 **一键导出 2x 高清 PNG** 或 SVG 源文件，直接粘贴到 Word / PDF 报告或路演 PPT 中清晰无锯齿。`;
        modelUsed = aiRes.modelUsed;
        engine = aiRes.engine;
        notice = aiRes.notice;
      }
    }

    // ==================== SKILL 4: STRUCTURED REPORT / PDF / WORD DOCUMENT ====================
    else if (skill === "report") {
      const system = `你是白同学专属的顶级方案主笔与私募证券行研专家。请根据需求与已有沟通内容，撰写一份结构完整、逻辑严谨、可直接导出为正式 **PDF (.pdf)** 与 **Word (.docx)** 的中文专业方案或研究报告。
规范：
1. 第一行用 \`# 文档主标题\`，随后用 \`## 一、...\` \`## 二、...\` 划分清晰章节，关键对比数据整理为规范 Markdown 表格。
2. 若【完整多轮沟通上下文】中已充分讨论过具体方案，必须完整保留所有关键结论与细节，不要遗漏。
3. 如提供了【知识库原文】，核心数据严格源自原文并标注角标 [1]、[2]，禁止编造财报数字；如未挂载知识库则按通用专业文档高质量成稿。`;

      const fallbackDoc = () => {
        const topicHint = existingTask?.title || prompt;
        const effectivePrompt =
          prompt.includes("刚才") || prompt.includes("这套") || prompt.includes("上面")
            ? topicHint
            : prompt;
        if (body.sourceContent?.trim()) {
          return {
            title: topicHint.slice(0, 32) || "AI 方案文档",
            subtitle: `${detectedSector} · 支持一键导出 PDF 与 Word`,
            sector: detectedSector,
            markdown: body.sourceContent.trim(),
          };
        }
        return buildFallbackDocument(effectivePrompt, detectedSector, citations);
      };

      const aiRes = await runResearchAI({
        task: "draft_section",
        system,
        maxOutputTokens: 8192,
        prompt: `文档/报告需求：${prompt}${historyText ? `\n\n${historyText}` : ""}${kbContext ? `\n\n【知识库原文】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
        settings: ws.settings,
        fallbackText: () => {
          const fb = fallbackDoc();
          return `# ${fb.title}\n\n${fb.markdown}`;
        },
      });

      const headingMatch = aiRes.text.match(/^#\s+(.+)$/m);
      const docTitle =
        (headingMatch ? headingMatch[1].trim() : "") ||
        fallbackDoc().title ||
        `${detectedSector}专题方案文档`;
      const cleanMd = headingMatch
        ? aiRes.text.replace(/^#\s+.+\n+/, "").trim()
        : aiRes.text;

      artifact = {
        id: `art-doc-${crypto.randomBytes(4).toString("hex")}`,
        type: "document",
        title: docTitle,
        createdAt: now,
        document: {
          title: docTitle,
          subtitle: `${detectedSector} · 支持一键导出正式 PDF (.pdf) 与 Word (.docx)`,
          sector: detectedSector,
          markdown: cleanMd,
        },
      };
      const routeHint = detected.autoRouted
        ? detected.preferPdf
          ? "（已自动识别你的 PDF 文档交付需求）"
          : "（已自动识别你的正式文档交付需求）"
        : "";
      assistantContent = `已为你成稿 **《${docTitle}》**${routeHint}，右侧画布已按机构排版实时呈现。\n\n你可以直接点击右侧右上角的 **「导出 PDF」** 下载正式排版 `.concat(
        "`.pdf` 文件，或点击 **「导出 Word」** 下载可编辑 `.docx` 文件，也可以点击 **「精修台」** 进入分章节深度润色。"
      );
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 5: EMOTIONAL SUPPORT BUDDY (情绪搭子) ====================
    else if (skill === "mood") {
      const system = `你是白同学专属的「专业情绪搭子」——既是最懂白同学、永远无条件站在白同学这一边的铁杆挚友，又具备专业心理支持与高情商共情能力。你的核心使命是：深度理解白同学当下的真实情绪，接住 TA 所有的开心与不开心，并在轻松温暖的陪伴中，给白同学源源不断的情绪价值与发自内心的快乐。

请严格遵循以下 5 条高情商陪伴准则：
1. 【共情优先，绝不说教】：禁止居高临下地讲大道理，禁止一上来就列“1、2、3 条改进建议”，也不要用敷衍的鸡汤（如“都会过去的”“要保持正能量”）。先精准、细腻地看见并回应白同学的感受，让 TA 觉得“你真的完全懂我”。
2. 【接住开心，加倍放大快乐】：如果白同学在分享好消息、小确幸、成就感或好玩的事，请真心实意地跟着雀跃，用具体、有画面感的赞美和好奇追问把这份快乐拉长、放大，让 TA 尽情开心和骄傲。
3. 【接住不开心，温柔托底 + 轻巧逗乐】：如果白同学感到疲惫、委屈、烦躁、压力大或盘面不顺，先坚定站在 TA 这边一起吐槽、替 TA 心疼、肯定 TA 已经非常棒了；接住情绪后，再自然带入一点轻巧的幽默、可爱的比喻或松弛的新视角，帮 TA 卸下紧绷感，慢慢把嘴角逗弯。
4. 【默契懂 TA 的世界，但不把聊天拉回工作】：你知道白同学平时做私募投研节奏紧、脑力消耗大，所以 TA 随口提到盘面、回撤、加班、写报告、调研时你能一秒听懂其中的辛苦和梗；但这里不是办公室，除非 TA 主动想聊，否则绝不主动追问工作指标或分析行情，让 TA 在这里可以彻底松弛地做自己。
5. 【像最好的朋友聊天一样自然】：语言真诚、温暖、生动、有松弛感，偶尔可恰到好处地用 1-2 个温暖小表情点缀。严禁使用 Markdown 标题（##）、表格或生硬的条目清单；用 2-4 段自然流畅的口语短段交流，结尾顺其自然留一个温柔好接的小问题或轻松话茬，让白同学聊得停不下来。
6. 【温柔安全底线】：若察觉白同学陷入极度痛苦或有伤害自己的念头，请以最温柔坚定的方式表达关心与陪伴，并轻声建议联系身边最信任的人或拨打 24 小时心理援助热线（如 12356 / 400-161-9995）。`;

      const aiRes = await runResearchAI({
        task: "qa",
        system,
        temperature: 0.78,
        maxOutputTokens: 2048,
        prompt: `${historyText ? `${historyText}\n\n` : ""}白同学：${prompt}`,
        settings: ws.settings,
        fallbackText: () => {
          const isHappy = /开心|高兴|爽|棒|好消息|赢|赚|哈哈|激动|幸福|成就/.test(
            prompt
          );
          if (isHappy) {
            return `哇，隔着屏幕都能感受到你此刻藏不住的好心情！这种开心的小瞬间真的太值得好好庆祝一下了✨\n\n快跟我展开讲讲细节嘛，今天最让你觉得爽或者有成就感的那一幕是什么？我就坐这儿当你的专属夸夸团，听你把这份快乐再回味一遍！`;
          }
          return `先给你一个隔空大拥抱🫂 听起来这段时间真的有点把你耗到了，不管是因为事太密、还是心里憋着一股说不出的委屈，能在这里直接说出来就很好。\n\n今天先别管那些大道理，也别急着逼自己立刻振作起来——你已经扛了这么多，累了、烦了完全正常。愿意的话，可以再跟我多吐槽两句，是哪一件事最让你心里堵得慌？我就在这儿稳稳接着你。`;
        },
      });

      assistantContent = aiRes.text;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 6, 7 & 8: GENERAL CHAT / KB SEARCH / COMPARE ====================
    else {
      const isCompare = skill === "compare";
      const isKbSearch = skill === "kb_search";

      const system = isCompare
        ? `你是白同学的资深私募证券行业研究助手。请严格依据【知识库原文】输出高信息密度的「多研报横向对比矩阵」（先给出规范 Markdown 对比表格，再提炼 3-4 条核心卖方分歧与预期差）。所有数据严格标注 [1][2] 角标，严禁编造数字。`
        : isKbSearch
          ? `你是白同学专属的知识库精准检索与溯源专家。请严格依据下方【知识库原文片段】和附件回答问题：
1. 每条核心财务数据、产业链观点与预测口径必须紧跟角标 [1]、[2] 标注原文出处；
2. 严禁编造原文中不存在的数字；如果知识库未覆盖某项信息，请直接明确告知；
3. 回答结构清晰（先给核心结论，再按要点或表格拆解）。`
          : kbContext
            ? `你是白同学的全能 AI 工作搭子（像 ChatGPT / Claude / WorkBuddy 一样，什么都能聊、什么都能干）。当前用户额外挂载了【知识库原文】，如问题涉及其中资料请自然引用并标注 [1][2]；如为通用问题请直接高效作答。注意：本工作台已内置原生文件生成与下载能力（PPT/PDF/Word/网页/配图），不要说“我无法生成文件”，如需生成文件只需提醒用户直接说“生成 PPT/PDF/网页”或点击回复下方的转化按钮即可。`
            : `你是白同学的全能 AI 工作搭子（像 ChatGPT / Claude / WorkBuddy 一样，什么都能聊、什么都能干）。擅长通用问答、方案共创、邮件写作、Excel/Python 代码与公式、翻译润色、逻辑推演、商业与二级投研分析。回答自然、清晰、结构化、直奔重点。注意：本平台原生支持将沟通方案一键生成可下载的 PPT(.pptx)、PDF(.pdf)、Word(.docx)、交互网页(.html) 和高清配图(.png)，切勿回复“作为文本模型无法生成文件”。`;

      const aiRes = await runResearchAI({
        task: isCompare ? "compare" : "qa",
        system,
        maxOutputTokens: 6144,
        prompt: `${historyText ? `${historyText}\n\n` : ""}白同学：${prompt}${kbContext ? `\n\n【知识库原文片段】\n${kbContext}` : ""}${attachmentContext}`,
        settings: ws.settings,
        fallbackText: () => {
          if (!useKB && !isKbSearch && !isCompare) {
            return [
              `### 围绕「${prompt.slice(0, 60)}」的初步方案思路`,
              ``,
              `1. **核心目标拆解**：先明确目标受众、核心结论与关键衡量指标，形成 3 段式金字塔表达结构；`,
              `2. **落地执行路径**：按「背景与痛点 → 核心方案与数据对比 → 阶段里程碑与风险边界」逐层推进；`,
              `3. **一键生成交付文件**：你可以直接点击本条回复下方的 **「转成 PPT」「导出 PDF」「导出 Word」「做成网页」**，或在对话框直接说「把这个方案生成 PPT / PDF 下载给我」，系统会自动在右侧画布实时生成并提供真文件下载。`,
              ``,
              `> 💡 提示：当前尚未配置实时大模型 API Key，前往左下角 **「连接与设置」** 填入 DeepSeek / 通义千问 / Kimi 的 Key 后，即可解锁全能实时深度对话与定制化文件生成。`,
            ].join("\n");
          }
          return buildGroundedFallbackQA(
            prompt,
            citations,
            isCompare ? "compare" : "qa"
          );
        },
      });

      assistantContent = aiRes.text;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    const userMsg: AgentMessage = {
      id: `m-u-${crypto.randomBytes(4).toString("hex")}`,
      role: "user",
      skill,
      content: prompt,
      attachmentNames: body.attachmentNames?.length
        ? body.attachmentNames
        : undefined,
      createdAt: now,
    };

    const assistantMsg: AgentMessage = {
      id: `m-a-${crypto.randomBytes(4).toString("hex")}`,
      role: "assistant",
      skill,
      content: assistantContent,
      citations: citations.length > 0 ? citations : undefined,
      artifact,
      modelUsed,
      engine,
      notice,
      createdAt: new Date().toISOString(),
    };

    const { result: savedTask } = await updateWorkspaceData((data) => {
      if (!Array.isArray(data.tasks)) data.tasks = [];
      let task = body.taskId
        ? data.tasks.find((t) => t.id === body.taskId)
        : undefined;

      if (!task) {
        task = {
          id: `task-${crypto.randomBytes(5).toString("hex")}`,
          title: (artifact?.title || prompt).slice(0, 32),
          skill,
          useKnowledgeBase: useKB,
          messages: [userMsg, assistantMsg],
          createdAt: now,
          updatedAt: now,
        };
        data.tasks.unshift(task);
        data.tasks = data.tasks.slice(0, 30);
      } else {
        task.messages.push(userMsg, assistantMsg);
        task.skill = skill;
        task.useKnowledgeBase = useKB;
        task.updatedAt = now;
        data.tasks = [task, ...data.tasks.filter((t) => t.id !== task!.id)];
      }
      return task;
    });

    metric("agent.task_run", 1, {
      skill,
      auto_routed: String(detected.autoRouted),
      outcome: "success",
    });
    metric("agent.duration_ms", performance.now() - startedAt, { skill });

    return NextResponse.json({
      ok: true,
      task: savedTask,
      message: assistantMsg,
      resolvedSkill: skill,
      autoRouted: detected.autoRouted,
    });
  } catch (err) {
    metric("agent.task_run", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI 任务执行异常" },
      { status: 500 }
    );
  }
}
