"use client";

import { PDFDocument } from "pdf-lib";
import type { CitationRef, PptDeckData, PptSlideSpec } from "./types";

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif';

function toSafeText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(toSafeText).filter(Boolean).join(" / ");
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const title = obj.title ?? obj.name ?? obj.label ?? obj.heading;
    const body = obj.content ?? obj.text ?? obj.desc ?? obj.description ?? obj.value;
    if (title && body) return `${toSafeText(title)}：${toSafeText(body)}`;
    if (body) return toSafeText(body);
    if (title) return toSafeText(title);
    return Object.values(obj).map(toSafeText).filter(Boolean).join(" ");
  }
  return "";
}

function stripMarkdownInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.replace(/\r/g, "");
  const paragraphs = clean.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const ch of Array.from(para)) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error("Canvas 转 PNG 失败"));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      "image/png",
      0.95
    );
  });
}

function triggerBlobDownload(bytes: Uint8Array, fileName: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

type DocBlock =
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "bullet"; prefix: string; text: string }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | { kind: "paragraph"; text: string };

function parseMarkdownBlocks(markdown: string): DocBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: DocBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || /^---+$/.test(trimmed)) {
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim()) &&
      lines[i + 1].includes("-")
    ) {
      const parseRow = (line: string) =>
        line
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => stripMarkdownInline(c.trim()));

      const headers = parseRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      if (headers.length > 0) {
        blocks.push({ kind: "table", headers, rows });
      }
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push({ kind: "h3", text: stripMarkdownInline(trimmed.slice(4).trim()) });
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push({ kind: "h2", text: stripMarkdownInline(trimmed.slice(3).trim()) });
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push({ kind: "h1", text: stripMarkdownInline(trimmed.slice(2).trim()) });
      i++;
      continue;
    }
    if (trimmed.startsWith("> ")) {
      const qLines = [stripMarkdownInline(trimmed.slice(2).trim())];
      i++;
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        qLines.push(stripMarkdownInline(lines[i].trim().slice(2).trim()));
        i++;
      }
      blocks.push({ kind: "quote", text: qLines.join("\n") });
      continue;
    }

    const bulletMatch = trimmed.match(/^([-*•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      blocks.push({
        kind: "bullet",
        prefix: /^\d+\./.test(bulletMatch[1]) ? bulletMatch[1] : "•",
        text: stripMarkdownInline(bulletMatch[2]),
      });
      i++;
      continue;
    }

    // Normal paragraph (merge adjacent plain lines)
    const pLines = [stripMarkdownInline(trimmed)];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("|") &&
      !lines[i].trim().startsWith(">") &&
      !/^([-*•]|\d+\.)\s+/.test(lines[i].trim())
    ) {
      pLines.push(stripMarkdownInline(lines[i].trim()));
      i++;
    }
    blocks.push({ kind: "paragraph", text: pLines.join(" ") });
  }

  return blocks;
}

export async function exportDocumentToPdf(params: {
  title: string;
  subtitle?: string;
  sector?: string;
  author?: string;
  markdown: string;
  citations?: CitationRef[];
}): Promise<string> {
  // High-DPI A4 Canvas (1588 x 2246 px => crisp 190+ DPI on A4)
  const W = 1588;
  const H = 2246;
  const MARGIN_X = 112;
  const CONTENT_W = W - MARGIN_X * 2;
  const TOP_Y = 128;
  const BOTTOM_LIMIT = H - 120;

  const today = new Date().toISOString().slice(0, 10);
  const safeTitle = toSafeText(params.title).trim() || "AI 投研方案文档";
  const safeSubtitle =
    toSafeText(params.subtitle).trim() ||
    `${params.sector || "综合"} · 白同学 AI 全能工作台正式导出`;
  const author = params.author || "白同学";

  const pages: HTMLCanvasElement[] = [];

  const createPage = (isFirst: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // Top subtle accent bar
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, W, 10);

    if (!isFirst) {
      ctx.font = `500 22px ${FONT_STACK}`;
      ctx.fillStyle = "#94A3B8";
      ctx.fillText(safeTitle.slice(0, 42), MARGIN_X, 74);
      const rightHdr = "白同学 AI 全能工作台";
      const rw = ctx.measureText(rightHdr).width;
      ctx.fillText(rightHdr, W - MARGIN_X - rw, 74);
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, 94);
      ctx.lineTo(W - MARGIN_X, 94);
      ctx.stroke();
    }

    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage(true);
  let y = 78;

  // Page 1 Institutional Masthead Card
  ctx.font = `700 44px ${FONT_STACK}`;
  const titleLines = wrapText(ctx, safeTitle, CONTENT_W - 88).slice(0, 3);
  const bannerH = 236 + titleLines.length * 58;

  const grad = ctx.createLinearGradient(MARGIN_X, y, W - MARGIN_X, y + bannerH);
  grad.addColorStop(0, "#0B1222");
  grad.addColorStop(1, "#1E293B");
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, bannerH, 24);
  ctx.fillStyle = grad;
  ctx.fill();

  // Blue accent strip inside banner
  drawRoundedRect(ctx, MARGIN_X + 44, y + 36, 72, 7, 4);
  ctx.fillStyle = "#60A5FA";
  ctx.fill();

  ctx.font = `700 21px ${FONT_STACK}`;
  ctx.fillStyle = "#93C5FD";
  ctx.fillText(
    `${(params.sector || "PRIVATE RESEARCH").toUpperCase()}  ·  EXECUTIVE BRIEF`,
    MARGIN_X + 44,
    y + 82
  );

  ctx.font = `700 44px ${FONT_STACK}`;
  ctx.fillStyle = "#FFFFFF";
  let ty = y + 142;
  for (const tl of titleLines) {
    ctx.fillText(tl, MARGIN_X + 44, ty);
    ty += 58;
  }

  ctx.font = `400 24px ${FONT_STACK}`;
  ctx.fillStyle = "#CBD5E1";
  ctx.fillText(safeSubtitle.slice(0, 62), MARGIN_X + 44, ty + 14);

  ctx.font = `500 20px ${FONT_STACK}`;
  ctx.fillStyle = "#94A3B8";
  ctx.fillText(
    `作者：${author}    |    生成日期：${today}    |    白同学 AI 工作台`,
    MARGIN_X + 44,
    y + bannerH - 30
  );

  y += bannerH + 54;

  const ensureSpace = (needed: number) => {
    if (y + needed > BOTTOM_LIMIT) {
      const next = createPage(false);
      ctx = next.ctx;
      y = TOP_Y;
    }
  };

  const blocks = parseMarkdownBlocks(params.markdown || "");

  for (const block of blocks) {
    if (block.kind === "h1" || block.kind === "h2") {
      ctx.font = `700 32px ${FONT_STACK}`;
      const lines = wrapText(ctx, block.text, CONTENT_W - 24);
      const blockH = lines.length * 44 + 40;
      ensureSpace(blockH + 40);
      y += 14;

      // Left accent bar
      drawRoundedRect(ctx, MARGIN_X, y + 6, 8, lines.length * 44 - 8, 4);
      ctx.fillStyle = "#2563EB";
      ctx.fill();

      ctx.font = `700 32px ${FONT_STACK}`;
      ctx.fillStyle = "#0F172A";
      for (const l of lines) {
        ctx.fillText(l, MARGIN_X + 24, y + 32);
        y += 44;
      }

      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + 8);
      ctx.lineTo(W - MARGIN_X, y + 8);
      ctx.stroke();
      y += 28;
    } else if (block.kind === "h3") {
      ctx.font = `700 27px ${FONT_STACK}`;
      const lines = wrapText(ctx, block.text, CONTENT_W);
      ensureSpace(lines.length * 38 + 24);
      y += 8;
      ctx.fillStyle = "#1E293B";
      for (const l of lines) {
        ctx.fillText(l, MARGIN_X, y + 28);
        y += 38;
      }
      y += 10;
    } else if (block.kind === "quote") {
      ctx.font = `500 24px ${FONT_STACK}`;
      const lines = wrapText(ctx, block.text, CONTENT_W - 64);
      const boxH = lines.length * 38 + 36;
      ensureSpace(boxH + 20);

      drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, boxH, 14);
      ctx.fillStyle = "#EFF6FF";
      ctx.fill();
      drawRoundedRect(ctx, MARGIN_X, y, 8, boxH, 4);
      ctx.fillStyle = "#2563EB";
      ctx.fill();

      ctx.font = `500 24px ${FONT_STACK}`;
      ctx.fillStyle = "#1E3A8A";
      let qy = y + 40;
      for (const l of lines) {
        ctx.fillText(l, MARGIN_X + 34, qy);
        qy += 38;
      }
      y += boxH + 22;
    } else if (block.kind === "bullet") {
      ctx.font = `400 25px ${FONT_STACK}`;
      const indent = 38;
      const lines = wrapText(ctx, block.text, CONTENT_W - indent);
      const h = lines.length * 40 + 10;
      ensureSpace(h);

      ctx.font = `700 25px ${FONT_STACK}`;
      ctx.fillStyle = "#2563EB";
      ctx.fillText(block.prefix, MARGIN_X + 6, y + 28);

      ctx.font = `400 25px ${FONT_STACK}`;
      ctx.fillStyle = "#1F2937";
      for (const l of lines) {
        ctx.fillText(l, MARGIN_X + indent, y + 28);
        y += 40;
      }
      y += 10;
    } else if (block.kind === "table") {
      const cols = Math.max(1, block.headers.length);
      const colW = CONTENT_W / cols;
      const padX = 16;
      const padY = 14;
      const lineH = 32;

      const measureRow = (cells: string[], bold: boolean) => {
        ctx.font = `${bold ? 700 : 400} 21px ${FONT_STACK}`;
        const wrapped = Array.from({ length: cols }, (_, ci) =>
          wrapText(ctx, cells[ci] ?? "", colW - padX * 2)
        );
        const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
        return { wrapped, rowH: maxLines * lineH + padY * 2 };
      };

      const hdr = measureRow(block.headers, true);
      const bodyRows = block.rows.map((r) => measureRow(r, false));

      const drawHeader = () => {
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(MARGIN_X, y, CONTENT_W, hdr.rowH);
        ctx.font = `700 21px ${FONT_STACK}`;
        ctx.fillStyle = "#FFFFFF";
        hdr.wrapped.forEach((lines, ci) => {
          lines.forEach((line, li) => {
            ctx.fillText(
              line,
              MARGIN_X + ci * colW + padX,
              y + padY + 22 + li * lineH
            );
          });
        });
        y += hdr.rowH;
      };

      ensureSpace(hdr.rowH + (bodyRows[0]?.rowH || 60) + 20);
      drawHeader();

      bodyRows.forEach((row, rIdx) => {
        if (y + row.rowH > BOTTOM_LIMIT) {
          const next = createPage(false);
          ctx = next.ctx;
          y = TOP_Y;
          drawHeader();
        }
        ctx.fillStyle = rIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
        ctx.fillRect(MARGIN_X, y, CONTENT_W, row.rowH);
        ctx.strokeStyle = "#E2E8F0";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(MARGIN_X, y, CONTENT_W, row.rowH);

        row.wrapped.forEach((lines, ci) => {
          ctx.font = `${ci === 0 ? 600 : 400} 21px ${FONT_STACK}`;
          ctx.fillStyle = ci === 0 ? "#0F172A" : "#334155";
          lines.forEach((line, li) => {
            ctx.fillText(
              line,
              MARGIN_X + ci * colW + padX,
              y + padY + 22 + li * lineH
            );
          });
        });
        y += row.rowH;
      });
      y += 28;
    } else {
      ctx.font = `400 25px ${FONT_STACK}`;
      const lines = wrapText(ctx, block.text, CONTENT_W);
      for (const l of lines) {
        ensureSpace(44);
        ctx.font = `400 25px ${FONT_STACK}`;
        ctx.fillStyle = "#1F2937";
        ctx.fillText(l, MARGIN_X, y + 28);
        y += 42;
      }
      y += 14;
    }
  }

  // Citations Appendix
  if (params.citations && params.citations.length > 0) {
    ensureSpace(140);
    y += 20;
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillStyle = "#0F172A";
    ctx.fillText("附：数据来源与原文页码溯源清单", MARGIN_X, y + 30);
    y += 46;
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, y);
    ctx.lineTo(W - MARGIN_X, y);
    ctx.stroke();
    y += 22;

    for (const c of params.citations) {
      ctx.font = `400 21px ${FONT_STACK}`;
      const line = `[${c.index}] 《${c.docTitle}》 · ${c.anchorLabel} — ${c.excerpt.slice(0, 120)}`;
      const wrapped = wrapText(ctx, line, CONTENT_W);
      ensureSpace(wrapped.length * 32 + 12);
      ctx.fillStyle = "#475569";
      for (const l of wrapped) {
        ctx.fillText(l, MARGIN_X, y + 22);
        y += 32;
      }
      y += 8;
    }
  }

  // Stamp footers with exact total page counts on every page
  const totalPages = pages.length;
  pages.forEach((pg, idx) => {
    const pctx = pg.getContext("2d")!;
    pctx.strokeStyle = "#E2E8F0";
    pctx.lineWidth = 1.5;
    pctx.beginPath();
    pctx.moveTo(MARGIN_X, H - 86);
    pctx.lineTo(W - MARGIN_X, H - 86);
    pctx.stroke();

    pctx.font = `400 20px ${FONT_STACK}`;
    pctx.fillStyle = "#94A3B8";
    pctx.fillText(
      `仅供内部研究参考 · 由白同学 AI 工作台自动排版生成`,
      MARGIN_X,
      H - 48
    );
    const pgLabel = `第 ${idx + 1} / ${totalPages} 页`;
    const pw = pctx.measureText(pgLabel).width;
    pctx.fillText(pgLabel, W - MARGIN_X - pw, H - 48);
  });

  // Pack all rendered A4 pages into a real PDF binary via pdf-lib
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(safeTitle);
  pdfDoc.setAuthor(author);
  pdfDoc.setCreator("白同学 AI 全能工作台");

  for (const pg of pages) {
    const pngBytes = await canvasToPngBytes(pg);
    const pngImg = await pdfDoc.embedPng(pngBytes);
    const pdfPage = pdfDoc.addPage([595.28, 841.89]); // Standard A4 in points
    pdfPage.drawImage(pngImg, {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const fileName = `${safeTitle.replace(/[\\/:*?"<>|]/g, "_")}_${today}.pdf`;
  triggerBlobDownload(pdfBytes, fileName);
  return fileName;
}

function renderSlideToCanvas(
  slide: PptSlideSpec,
  idx: number,
  total: number,
  deck: PptDeckData
): HTMLCanvasElement {
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const safeDeckTitle = toSafeText(deck.title) || "投研路演演示文稿";
  const safeSlideTitle = toSafeText(slide.title) || safeDeckTitle;
  const safeEyebrow = toSafeText(slide.eyebrow);
  const safeSubtitle = toSafeText(slide.subtitle || deck.subtitle);
  const safeTakeaway = toSafeText(slide.takeaway);

  // Cover slide
  if (slide.layout === "cover" || idx === 0) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#0B1222");
    grad.addColorStop(0.55, "#132040");
    grad.addColorStop(1, "#1E293B");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle radial highlight
    const glow = ctx.createRadialGradient(W - 220, 180, 30, W - 220, 180, 520);
    glow.addColorStop(0, "rgba(96, 165, 250, 0.28)");
    glow.addColorStop(1, "rgba(96, 165, 250, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    drawRoundedRect(ctx, 130, 240, 130, 11, 6);
    ctx.fillStyle = "#60A5FA";
    ctx.fill();

    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillStyle = "#93C5FD";
    ctx.fillText(
      (safeEyebrow || `PRIVATE SECURITIES PITCH · ${deck.sector || "综合"}`).toUpperCase(),
      130,
      308
    );

    ctx.font = `800 68px ${FONT_STACK}`;
    ctx.fillStyle = "#FFFFFF";
    const tLines = wrapText(ctx, safeSlideTitle, W - 280).slice(0, 3);
    let ty = 408;
    for (const l of tLines) {
      ctx.fillText(l, 130, ty);
      ty += 92;
    }

    if (safeSubtitle) {
      ctx.font = `400 32px ${FONT_STACK}`;
      ctx.fillStyle = "#CBD5E1";
      const sLines = wrapText(ctx, safeSubtitle, W - 360).slice(0, 2);
      ty += 24;
      for (const l of sLines) {
        ctx.fillText(l, 130, ty);
        ty += 48;
      }
    }

    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(130, H - 130);
    ctx.lineTo(W - 130, H - 130);
    ctx.stroke();

    ctx.font = `500 26px ${FONT_STACK}`;
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(
      `研究员：${deck.author || "白同学"}    |    ${deck.date || new Date().toISOString().slice(0, 10)}    |    白同学 AI 投研工作台`,
      130,
      H - 76
    );
    const pgTxt = `${idx + 1} / ${total}`;
    ctx.fillText(pgTxt, W - 130 - ctx.measureText(pgTxt).width, H - 76);

    return canvas;
  }

  // Content slides
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#2563EB";
  ctx.fillRect(0, 0, W, 12);

  if (safeEyebrow) {
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillStyle = "#2563EB";
    ctx.fillText(safeEyebrow, 108, 76);
  }

  ctx.font = `800 46px ${FONT_STACK}`;
  ctx.fillStyle = "#0F172A";
  ctx.fillText(safeSlideTitle.slice(0, 38), 108, 144);

  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(108, 174);
  ctx.lineTo(W - 108, 174);
  ctx.stroke();

  let bodyY = 220;
  const contentW = W - 216;
  const bodyMaxY = safeTakeaway ? H - 215 : H - 120;

  if (slide.layout === "metrics" && Array.isArray(slide.metrics) && slide.metrics.length > 0) {
    const items = slide.metrics.slice(0, 4);
    const gap = 28;
    const cardW = (contentW - gap * (items.length - 1)) / items.length;
    const cardH = 224;

    items.forEach((m, i) => {
      const cx = 108 + i * (cardW + gap);
      drawRoundedRect(ctx, cx, bodyY, cardW, cardH, 20);
      ctx.fillStyle = "#F8FAFC";
      ctx.fill();
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = `500 24px ${FONT_STACK}`;
      ctx.fillStyle = "#64748B";
      ctx.fillText(toSafeText(m.label).slice(0, 14), cx + 30, bodyY + 54);

      ctx.font = `800 44px ${FONT_STACK}`;
      ctx.fillStyle = "#0F172A";
      ctx.fillText(toSafeText(m.value).slice(0, 12), cx + 30, bodyY + 130);

      if (m.delta) {
        ctx.font = `600 22px ${FONT_STACK}`;
        ctx.fillStyle = "#0F766E";
        ctx.fillText(toSafeText(m.delta).slice(0, 16), cx + 30, bodyY + 186);
      }
    });

    bodyY += cardH + 46;
  }

  if (
    slide.layout === "table" &&
    Array.isArray(slide.tableHeaders) &&
    Array.isArray(slide.tableRows) &&
    slide.tableHeaders.length > 0
  ) {
    const headers = slide.tableHeaders.map(toSafeText);
    const rows = slide.tableRows.slice(0, 6).map((r) => (Array.isArray(r) ? r.map(toSafeText) : []));
    const cols = headers.length;
    const colW = contentW / cols;
    const rowH = 82;

    // Header
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(108, bodyY, contentW, rowH);
    ctx.font = `700 25px ${FONT_STACK}`;
    ctx.fillStyle = "#FFFFFF";
    headers.forEach((h, ci) => {
      ctx.fillText(h.slice(0, 16), 108 + ci * colW + 24, bodyY + 50);
    });
    bodyY += rowH;

    rows.forEach((r, ri) => {
      if (bodyY + rowH > bodyMaxY) return;
      ctx.fillStyle = ri % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
      ctx.fillRect(108, bodyY, contentW, rowH);
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(108, bodyY, contentW, rowH);

      headers.forEach((_, ci) => {
        ctx.font = `${ci === 0 ? 700 : 400} 23px ${FONT_STACK}`;
        ctx.fillStyle = ci === 0 ? "#0F172A" : "#334155";
        const cell = toSafeText(r[ci]);
        const wrapped = wrapText(ctx, cell, colW - 44).slice(0, 2);
        wrapped.forEach((wl, li) => {
          ctx.fillText(
            wl,
            108 + ci * colW + 24,
            bodyY + (wrapped.length === 1 ? 48 : 34 + li * 30)
          );
        });
      });
      bodyY += rowH;
    });
  } else if (slide.layout === "two_col") {
    const gap = 42;
    const colW = (contentW - gap) / 2;
    const cardH = Math.max(420, bodyMaxY - bodyY - 20);

    const drawCol = (
      x: number,
      title: string,
      titleColor: string,
      bullets: unknown[]
    ) => {
      drawRoundedRect(ctx, x, bodyY, colW, cardH, 22);
      ctx.fillStyle = "#F8FAFC";
      ctx.fill();
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = `700 30px ${FONT_STACK}`;
      ctx.fillStyle = titleColor;
      ctx.fillText(title, x + 36, bodyY + 60);

      let cy = bodyY + 116;
      ctx.font = `400 26px ${FONT_STACK}`;
      for (const rawB of bullets.slice(0, 6)) {
        const bText = stripMarkdownInline(toSafeText(rawB));
        if (!bText || cy > bodyY + cardH - 40) continue;
        ctx.fillStyle = titleColor;
        ctx.fillText("•", x + 36, cy);
        ctx.fillStyle = "#334155";
        const lines = wrapText(ctx, bText, colW - 104).slice(0, 3);
        for (const l of lines) {
          ctx.fillText(l, x + 64, cy);
          cy += 42;
        }
        cy += 18;
      }
    };

    drawCol(
      108,
      toSafeText(slide.leftTitle) || "核心驱动与优势",
      "#1D4ED8",
      Array.isArray(slide.leftBullets) ? slide.leftBullets : []
    );
    drawCol(
      108 + colW + gap,
      toSafeText(slide.rightTitle) || "分歧与风险边界",
      "#0F766E",
      Array.isArray(slide.rightBullets) ? slide.rightBullets : []
    );
  } else if (Array.isArray(slide.bullets) && slide.bullets.length > 0) {
    let cy = bodyY + 16;
    for (const rawB of slide.bullets.slice(0, 7)) {
      const bText = stripMarkdownInline(toSafeText(rawB));
      if (!bText || cy > bodyMaxY - 30) continue;
      ctx.font = `700 30px ${FONT_STACK}`;
      ctx.fillStyle = "#2563EB";
      ctx.fillText("•", 116, cy);

      ctx.font = `400 29px ${FONT_STACK}`;
      ctx.fillStyle = "#1F2937";
      const lines = wrapText(ctx, bText, contentW - 56).slice(0, 3);
      for (const l of lines) {
        if (cy > bodyMaxY - 12) break;
        ctx.fillText(l, 152, cy);
        cy += 46;
      }
      cy += 22;
    }
  }

  // Takeaway bar
  if (safeTakeaway) {
    const barY = H - 176;
    drawRoundedRect(ctx, 108, barY, contentW, 74, 16);
    ctx.fillStyle = "#EFF6FF";
    ctx.fill();
    ctx.strokeStyle = "#BFDBFE";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillStyle = "#1E3A8A";
    ctx.fillText(`核心结论：${safeTakeaway.slice(0, 62)}`, 140, barY + 46);
  }

  // Footer
  ctx.strokeStyle = "#F1F5F9";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(108, H - 78);
  ctx.lineTo(W - 108, H - 78);
  ctx.stroke();

  ctx.font = `500 22px ${FONT_STACK}`;
  ctx.fillStyle = "#94A3B8";
  ctx.fillText(`${safeDeckTitle}  ·  白同学 AI 投研工作台`, 108, H - 36);
  const pgTxt = `${idx + 1} / ${total}`;
  ctx.fillText(pgTxt, W - 108 - ctx.measureText(pgTxt).width, H - 36);

  return canvas;
}

export async function exportPptToPdf(deck: PptDeckData): Promise<string> {
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  if (slides.length === 0) {
    throw new Error("没有可导出的幻灯片页面");
  }

  const pdfDoc = await PDFDocument.create();
  const safeTitle = toSafeText(deck.title) || "演示文稿";
  pdfDoc.setTitle(safeTitle);
  pdfDoc.setAuthor(deck.author || "白同学");
  pdfDoc.setCreator("白同学 AI 全能工作台");

  for (let i = 0; i < slides.length; i++) {
    const canvas = renderSlideToCanvas(slides[i], i, slides.length, deck);
    const pngBytes = await canvasToPngBytes(canvas);
    const pngImg = await pdfDoc.embedPng(pngBytes);
    // 16:9 widescreen PDF page (960 x 540 pt)
    const pdfPage = pdfDoc.addPage([960, 540]);
    pdfPage.drawImage(pngImg, { x: 0, y: 0, width: 960, height: 540 });
  }

  const pdfBytes = await pdfDoc.save();
  const today = new Date().toISOString().slice(0, 10);
  const fileName = `${safeTitle.replace(/[\\/:*?"<>|]/g, "_")}_${today}.pdf`;
  triggerBlobDownload(pdfBytes, fileName);
  return fileName;
}
