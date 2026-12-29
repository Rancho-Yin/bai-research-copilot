import {
  buildFallbackDocument,
  buildFallbackPptDeck,
  buildFallbackSvgInfographic,
  buildFallbackWebpage,
} from "@/lib/agent-fallbacks";
import { buildGroundedFallbackQA, runResearchAI } from "@/lib/ai";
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
  try {
    return JSON.parse(fenced.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

async function tryGenerateRasterImage(
  prompt: string,
  settings: WorkspaceSettings
): Promise<string | null> {
  // Only attempt raster image generation if user configured a custom OpenAI-compatible key
  // AND explicitly asks for photographic/illustrative art (not Chinese infographic/architecture)
  const wantsPhoto = /写实|照片|摄影|封面图|插画|海报|人物|风景|3D|油画|水墨|赛博/.test(
    prompt
  );
  if (!wantsPhoto || !settings.customApiKey || !settings.customBaseUrl) {
    return null;
  }
  const base = settings.customBaseUrl.replace(/\/+$/, "");
  // DeepSeek official API doesn't support /images/generations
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
      previousArtifact?: AgentArtifact | null;
    };

    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json({ error: "请输入你的任务或问题" }, { status: 400 });
    }

    const skill: AgentSkill = body.skill || "chat";
    const isKbSkill = skill === "kb_search" || skill === "compare";
    const useKB = isKbSkill ? true : (body.useKnowledgeBase ?? false);
    const ws = await loadWorkspaceData();

    // Retrieve existing task conversation history for multi-turn continuity
    const existingTask = body.taskId
      ? (ws.tasks || []).find((t) => t.id === body.taskId)
      : undefined;

    const historyText = existingTask
      ? existingTask.messages
          .slice(-6)
          .map(
            (m) =>
              `${m.role === "user" ? "白同学" : "AI搭子"}：${m.content.slice(0, 600)}`
          )
          .join("\n")
      : "";

    // Optional Knowledge Base RAG grounding (only runs in kb_search/compare or when user explicitly enabled @知识库)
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
            ? JSON.stringify(body.previousArtifact.ppt).slice(0, 6000)
            : body.previousArtifact.document
              ? body.previousArtifact.document.markdown.slice(0, 6000)
              : body.previousArtifact.webpage
                ? body.previousArtifact.webpage.html.slice(0, 6000)
                : ""
        }`
      : "";

    const detectedSector =
      citations[0]?.sector || detectSectorFromText(`${prompt} ${attachmentContext}`);
    const now = new Date().toISOString();

    let assistantContent = "";
    let artifact: AgentArtifact | undefined;
    let modelUsed = "";
    let engine = "";
    let notice: string | undefined;

    // ==================== SKILL 1: PPT DECK GENERATION ====================
    if (skill === "ppt") {
      const system = `你是白同学的顶级投行与私募证券路演 PPT 专家。请严格只输出一个合法 JSON 对象（不要任何多余文字或解释），用于生成专业 16:9 演示文稿。
JSON 结构必须严格如下：
{
  "title": "主标题（简短有力）",
  "subtitle": "副标题",
  "author": "白同学",
  "date": "${now.slice(0, 10)}",
  "sector": "${detectedSector}",
  "slides": [
    { "id": "s1", "layout": "cover", "eyebrow": "行业路演专题", "title": "...", "subtitle": "..." },
    { "id": "s2", "layout": "metrics", "eyebrow": "01 · 核心指标", "title": "...", "metrics": [{"label":"...","value":"...","delta":"..."}], "bullets": ["..."], "takeaway": "底部核心结论" },
    { "id": "s3", "layout": "two_col", "eyebrow": "02 · 多空与逻辑", "title": "...", "leftTitle": "...", "leftBullets": ["..."], "rightTitle": "...", "rightBullets": ["..."], "takeaway": "..." },
    { "id": "s4", "layout": "table", "eyebrow": "03 · 数据与标的对比", "title": "...", "tableHeaders": ["列1","列2","列3","列4"], "tableRows": [["...","...","...","..."]], "takeaway": "..." },
    { "id": "s5", "layout": "bullets", "eyebrow": "04 · 深度拆解", "title": "...", "bullets": ["..."], "takeaway": "..." },
    { "id": "s6", "layout": "summary", "eyebrow": "05 · 投资建议与风险", "title": "...", "bullets": ["..."], "takeaway": "..." }
  ]
}
要求：生成 6-8 页高信息密度中文幻灯片；优先引用提供的知识库与附件真实数据，禁止胡编具体财报数字。`;

      const aiRes = await runResearchAI({
        task: "outline",
        system,
        prompt: `任务指令：${prompt}${historyText ? `\n\n对话上下文：\n${historyText}` : ""}${kbContext ? `\n\n【知识库原文】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
        settings: ws.settings,
        fallbackText: () =>
          JSON.stringify(buildFallbackPptDeck(prompt, detectedSector, citations)),
      });

      const parsedDeck =
        tryParseJson<PptDeckData>(aiRes.text) ||
        buildFallbackPptDeck(prompt, detectedSector, citations);

      if (!Array.isArray(parsedDeck.slides) || parsedDeck.slides.length === 0) {
        parsedDeck.slides = buildFallbackPptDeck(
          prompt,
          detectedSector,
          citations
        ).slides;
      }

      artifact = {
        id: `art-ppt-${crypto.randomBytes(4).toString("hex")}`,
        type: "ppt",
        title: parsedDeck.title || "路演演示文稿",
        createdAt: now,
        ppt: parsedDeck,
      };
      assistantContent = `已为你生成 **${parsedDeck.slides.length} 页** 16:9 演示文稿《${parsedDeck.title}》。\n\n你可以在右侧画布逐页翻阅预览，点击右上角 **「导出 PowerPoint (.pptx)」** 即可直接下载到 PowerPoint / Keynote / WPS 中编辑；如果想调整某页内容，直接告诉我（例如：“把第 3 页改成更详细的毛利率对比表”）。`;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 2: INTERACTIVE WEBPAGE ====================
    else if (skill === "webpage") {
      const system = `你是顶尖全栈交互前端工程师（Linear / Apple / Stripe 级审美）。请根据白同学的需求，输出一个**完整、独立、可直接运行**的单文件 HTML5 交互网页（内联 CSS 与原生 JavaScript，不要依赖任何外部 CDN 或图片 URL，避免国内加载失败）。
要求：
1. 视觉风格：极简高级、浅色清爽（#F8F9FB 画布 + 纯白圆角卡片 + 清晰的中文无衬线字体 PingFang SC + 等宽数字 tabular-nums）。
2. 交互体验：如果是计算器、估值模型、数据看板或对比工具，必须编写真实可交互的滑块、筛选器、动态 SVG 图表或实时重算逻辑。
3. 请把完整 HTML 代码放在 \`\`\`html ... \`\`\` 代码块中返回。`;

      const aiRes = await runResearchAI({
        task: "draft_section",
        system,
        prompt: `网页需求：${prompt}${historyText ? `\n\n对话上下文：\n${historyText}` : ""}${kbContext ? `\n\n【可参考的知识库数据】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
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
          description: "交互式单文件 HTML 应用，支持右侧实时操作与下载 .html",
          html,
        },
      };
      assistantContent = `已为你构建交互式网页 **《${webTitle}》**，右侧画布已实时渲染运行！\n\n你可以直接在右侧交互体验、切换查看源码、在新标签页全屏打开或一键下载 \`.html\` 分享给同事。需要增减交互控件或改配色，直接继续对话即可实时迭代。`;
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
        const system = `你是顶级信息图与商业视觉设计师（麦肯锡 / 华尔街日报 / Apple 信息图风格）。请根据白同学的描述，直接输出一个完整、精美、零错位、零文字重叠的 **1200x680 矢量 SVG 信息图 / 架构图 / 产业链图 / 数据可视化图表**。
严格规范：
1. 必须包含 \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 680" width="1200" height="680">...</svg>\`。
2. 字体统一使用 \`font-family="PingFang SC, Microsoft YaHei, sans-serif"\`，字号合理（标题 24-28px、卡片小标 15-17px、正文 12-14px），严禁文字超出矩形边界或重叠。
3. 配色克制高级：浅灰白背景 \`#F8FAFC\`、深藏蓝顶栏 \`#0F172A\`、白底卡片配细边框 \`#E2E8F0\`，点缀藏蓝 \`#2563EB\` / 青绿 \`#0D9488\` / 琥珀 \`#D97706\`。
4. 仅把完整 SVG 代码放在 \`\`\`svg ... \`\`\` 代码块中输出。`;

        const aiRes = await runResearchAI({
          task: "draft_section",
          system,
          prompt: `画图需求：${prompt}${kbContext ? `\n\n【可参考的知识库数据】\n${kbContext}` : ""}${attachmentContext}`,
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
            caption: "高清晰度矢量图（右侧支持一键导出 2x 高清 PNG 与 SVG，直接插入 Word/PPT）",
            kind: "svg",
            svg,
            promptUsed: prompt,
          },
        };
        assistantContent = `已为你绘制矢量高清信息图 **《${fallbackImg.title}》**！\n\n右侧画布支持直接查看并 **一键导出 2x 高清 PNG** 或 SVG 源文件，直接粘贴到 Word 报告或路演 PPT 中清晰无锯齿。`;
        modelUsed = aiRes.modelUsed;
        engine = aiRes.engine;
        notice = aiRes.notice;
      }
    }

    // ==================== SKILL 4: STRUCTURED REPORT / WORD DOCUMENT ====================
    else if (skill === "report") {
      const system = `你是白同学专属的顶级文档与私募证券行研主笔。请根据需求撰写一份结构完整、逻辑严谨、可直接导出为正式 Word (.docx) 的中文专业文档或研究报告。
规范：
1. 第一行用 \`# 报告主标题\`，随后用 \`## 一、...\` \`## 二、...\` 划分清晰章节，关键对比数据请整理为规范 Markdown 表格。
2. 如提供了【知识库原文】，核心数据必须严格源自原文并标注角标 [1]、[2] 等，禁止编造财报数字；如未开启知识库则按通用专业文稿高质量撰写。
3. 语言凝练专业，适合直接汇报或发送客户/投委会。`;

      const aiRes = await runResearchAI({
        task: "draft_section",
        system,
        prompt: `文档/报告需求：${prompt}${historyText ? `\n\n对话上下文：\n${historyText}` : ""}${kbContext ? `\n\n【知识库原文】\n${kbContext}` : ""}${attachmentContext}${prevArtifactContext}`,
        settings: ws.settings,
        fallbackText: () => {
          const fb = buildFallbackDocument(prompt, detectedSector, citations);
          return `# ${fb.title}\n\n${fb.markdown}`;
        },
      });

      const headingMatch = aiRes.text.match(/^#\s+(.+)$/m);
      const docTitle =
        (headingMatch ? headingMatch[1].trim() : "") ||
        prompt.slice(0, 30) ||
        `${detectedSector}专题研究文档`;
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
          subtitle: `${detectedSector} · AI 辅助成稿（支持一键导出 Word .docx）`,
          sector: detectedSector,
          markdown: cleanMd,
        },
      };
      assistantContent = `已为你起草文档 **《${docTitle}》**，右侧画布已按排版样式呈现。\n\n你可以直接点击右侧 **「导出 Word (.docx)」** 下载正式排版文档，或点击 **「转入 Word 精修台」** 分章节深度润色。`;
      modelUsed = aiRes.modelUsed;
      engine = aiRes.engine;
      notice = aiRes.notice;
    }

    // ==================== SKILL 5, 6 & 7: GENERAL CHAT / KB SEARCH / COMPARE ====================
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
            ? `你是白同学的全能 AI 工作搭子（像 ChatGPT / Claude / WorkBuddy 一样，什么都能聊、什么都能干）。当前用户额外挂载了【知识库原文】，如问题涉及其中资料请自然引用并标注 [1][2]；如为通用问题（写邮件、写代码、Excel 公式、翻译、脑暴、生活或商业问题）请直接高效作答。`
            : `你是白同学的全能 AI 工作搭子（像 ChatGPT / Claude / WorkBuddy 一样，什么都能聊、什么都能干）。擅长通用问答、日常办公写作（邮件/汇报/纪要）、Excel/Python 代码与公式、翻译润色、逻辑推演、商业与二级投研分析。回答自然、清晰、结构化、直奔重点。`;

      const aiRes = await runResearchAI({
        task: isCompare ? "compare" : "qa",
        system,
        prompt: `${historyText ? `【历史对话】\n${historyText}\n\n` : ""}白同学：${prompt}${kbContext ? `\n\n【知识库原文片段】\n${kbContext}` : ""}${attachmentContext}`,
        settings: ws.settings,
        fallbackText: () => {
          if (!useKB && !isKbSearch && !isCompare) {
            return [
              `已收到你的通用指令：**「${prompt.slice(0, 80)}${prompt.length > 80 ? "..." : ""}」**`,
              ``,
              `当前工作台处于**通用模式**（未绑定本地知识库，支持自由聊任何话题、写邮件、写代码、做策划与日常办公）。`,
              ``,
              `> 💡 检测到暂未配置实时大模型 API Key，因此暂时无法进行开放式实时对话。前往左下角 **「连接与设置」** 填入 DeepSeek / 通义千问 / Kimi 的 API Key（10 秒即配即用），即可开启像 ChatGPT 一样的全能实时对话；你也可以现在直接切换上方的 **「做 PPT / 做网页 / 画图 / 文档检索」** 体验离线实时预览与导出！`,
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
      attachmentNames: body.attachmentNames?.length ? body.attachmentNames : undefined,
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

    // Persist task thread in cloud Private Blob storage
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
        // Move active task to top
        data.tasks = [task, ...data.tasks.filter((t) => t.id !== task!.id)];
      }
      return task;
    });

    metric("agent.task_run", 1, { skill, outcome: "success" });
    metric("agent.duration_ms", performance.now() - startedAt, { skill });

    return NextResponse.json({
      ok: true,
      task: savedTask,
      message: assistantMsg,
    });
  } catch (err) {
    metric("agent.task_run", 1, { outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI 任务执行异常" },
      { status: 500 }
    );
  }
}
