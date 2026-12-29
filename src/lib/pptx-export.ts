import PptxGenJS from "pptxgenjs";
import type { PptDeckData, PptSlideSpec, Sector } from "./types";

const NAVY = "0F172A";
const BLUE = "2563EB";
const SLATE = "334155";
const MUTED = "64748B";
const LIGHT_BG = "F8FAFC";
const BORDER = "E2E8F0";
const WHITE = "FFFFFF";
const TEAL = "0F766E";

function toSafeText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(toSafeText).filter(Boolean).join(" / ");
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const head = obj.title ?? obj.name ?? obj.label ?? obj.heading ?? obj.key;
    const body =
      obj.content ?? obj.text ?? obj.desc ?? obj.description ?? obj.value ?? obj.detail;
    if (head && body) return `${toSafeText(head)}：${toSafeText(body)}`;
    if (body) return toSafeText(body);
    if (head) return toSafeText(head);
    return Object.values(obj).map(toSafeText).filter(Boolean).join(" · ");
  }
  return "";
}

function toSafeStringArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) {
    const single = toSafeText(arr);
    return single ? [single] : [];
  }
  return arr.map(toSafeText).filter(Boolean);
}

const VALID_LAYOUTS = new Set<PptSlideSpec["layout"]>([
  "cover",
  "bullets",
  "metrics",
  "table",
  "two_col",
  "summary",
]);

export function sanitizePptDeck(
  raw: Partial<PptDeckData> | null | undefined,
  fallbackTitle = "投研路演演示文稿",
  fallbackSector: Sector = "AI"
): PptDeckData {
  const today = new Date().toISOString().slice(0, 10);
  const title = toSafeText(raw?.title) || fallbackTitle;
  const subtitle =
    toSafeText(raw?.subtitle) || "白同学 AI 全能工作台自动编排演示文稿";
  const author = toSafeText(raw?.author) || "白同学";
  const date = toSafeText(raw?.date) || today;
  const sector = (raw?.sector || fallbackSector) as Sector;

  const rawSlides = Array.isArray(raw?.slides) ? raw!.slides : [];
  const slides: PptSlideSpec[] = rawSlides
    .map((s, idx) => {
      const rec = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
      const rawLayout = toSafeText(rec.layout) as PptSlideSpec["layout"];
      const layout: PptSlideSpec["layout"] = VALID_LAYOUTS.has(rawLayout)
        ? rawLayout
        : idx === 0
          ? "cover"
          : "bullets";

      const metrics = Array.isArray(rec.metrics)
        ? rec.metrics
            .slice(0, 4)
            .map((m) => {
              const mObj = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
              return {
                label: toSafeText(mObj.label ?? mObj.name ?? mObj.title) || "核心指标",
                value: toSafeText(mObj.value ?? mObj.metric ?? mObj.num) || "-",
                delta: toSafeText(mObj.delta ?? mObj.note ?? mObj.trend) || undefined,
              };
            })
            .filter((m) => m.label || m.value)
        : undefined;

      const tableHeaders = Array.isArray(rec.tableHeaders)
        ? rec.tableHeaders.map(toSafeText).filter(Boolean).slice(0, 6)
        : undefined;
      const tableRows = Array.isArray(rec.tableRows)
        ? rec.tableRows
            .slice(0, 7)
            .map((r) => (Array.isArray(r) ? r.map(toSafeText) : [toSafeText(r)]))
            .filter((r) => r.some(Boolean))
        : undefined;

      const bullets = toSafeStringArray(rec.bullets ?? rec.points ?? rec.items);
      const leftBullets = toSafeStringArray(rec.leftBullets);
      const rightBullets = toSafeStringArray(rec.rightBullets);

      return {
        id: toSafeText(rec.id) || `s-${idx + 1}`,
        layout,
        eyebrow: toSafeText(rec.eyebrow) || undefined,
        title: toSafeText(rec.title) || (idx === 0 ? title : `第 ${idx + 1} 页核心要点`),
        subtitle: toSafeText(rec.subtitle) || undefined,
        bullets: bullets.length ? bullets : undefined,
        metrics: metrics?.length ? metrics : undefined,
        tableHeaders: tableHeaders?.length ? tableHeaders : undefined,
        tableRows: tableRows?.length ? tableRows : undefined,
        leftTitle: toSafeText(rec.leftTitle) || undefined,
        leftBullets: leftBullets.length ? leftBullets : undefined,
        rightTitle: toSafeText(rec.rightTitle) || undefined,
        rightBullets: rightBullets.length ? rightBullets : undefined,
        takeaway: toSafeText(rec.takeaway) || undefined,
      };
    })
    .filter((s) => Boolean(s.title));

  return { title, subtitle, author, date, sector, slides };
}

/**
 * Fallback converter when an LLM responds with Markdown prose/outline instead of strict JSON:
 * preserves the LLM's actual generated content as real slides rather than discarding it.
 */
export function buildPptDeckFromMarkdown(
  markdown: string,
  fallbackTitle: string,
  sector: Sector = "AI"
): PptDeckData | null {
  const clean = markdown.trim();
  if (clean.length < 40) return null;

  const today = new Date().toISOString().slice(0, 10);
  const h1 = clean.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = (h1 || fallbackTitle).slice(0, 42);

  const chunks = clean
    .replace(/^#\s+.+\n*/m, "")
    .split(/\n(?=##\s+|第[一二三四五六七八九十\d]+[页节部部分章])/)
    .map((c) => c.trim())
    .filter(Boolean);

  if (chunks.length === 0) return null;

  const slides: PptSlideSpec[] = [
    {
      id: "s-1",
      layout: "cover",
      eyebrow: `${sector} · 专题方案演示`,
      title,
      subtitle: "基于多轮讨论与核心要点自动生成的 16:9 演示文稿",
    },
  ];

  chunks.slice(0, 8).forEach((chunk, idx) => {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    const heading = (lines[0] || `核心内容 ${idx + 1}`).replace(/^#+\s*/, "");
    const bodyLines = lines.slice(1);

    // Detect if chunk contains a Markdown table
    const tableLines = bodyLines.filter((l) => l.startsWith("|"));
    if (tableLines.length >= 3) {
      const parseRow = (line: string) =>
        line
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.replace(/\*\*/g, "").trim());
      const headers = parseRow(tableLines[0]);
      const rows = tableLines
        .slice(2)
        .map(parseRow)
        .filter((r) => r.some(Boolean));
      slides.push({
        id: `s-${idx + 2}`,
        layout: "table",
        eyebrow: `0${idx + 1} · 数据对比`,
        title: heading.slice(0, 36),
        tableHeaders: headers.slice(0, 5),
        tableRows: rows.slice(0, 6),
      });
      return;
    }

    const bullets = bodyLines
      .map((l) => l.replace(/^([-*•]|\d+\.)\s+/, "").replace(/\*\*/g, "").trim())
      .filter((l) => l.length > 2)
      .slice(0, 6);

    slides.push({
      id: `s-${idx + 2}`,
      layout: idx === chunks.length - 1 ? "summary" : "bullets",
      eyebrow: `0${idx + 1} · 核心拆解`,
      title: heading.slice(0, 36),
      bullets: bullets.length > 0 ? bullets : [heading],
    });
  });

  return sanitizePptDeck(
    {
      title,
      subtitle: "基于讨论方案自动整理 · 支持导出 .pptx 与 .pdf",
      author: "白同学",
      date: today,
      sector,
      slides,
    },
    fallbackTitle,
    sector
  );
}

export async function generatePptxBuffer(rawDeck: PptDeckData): Promise<Buffer> {
  const deck = sanitizePptDeck(rawDeck);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in (16:9)
  pptx.author = deck.author || "白同学";
  pptx.title = deck.title;
  pptx.subject = deck.subtitle || "私募证券投研演示文稿";

  const totalSlides = deck.slides.length;

  deck.slides.forEach((spec, idx) => {
    const slide = pptx.addSlide();

    if (spec.layout === "cover" || idx === 0) {
      slide.background = { color: NAVY };
      // Subtle sapphire accent bar on left
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.85,
        y: 1.85,
        w: 0.9,
        h: 0.08,
        fill: { color: "60A5FA" },
        line: { type: "none" },
      });

      if (spec.eyebrow || deck.sector) {
        slide.addText(
          (spec.eyebrow || `私募证券投研路演 · ${deck.sector || "行业研究"}`).toUpperCase(),
          {
            x: 0.85,
            y: 2.1,
            w: 11.4,
            h: 0.4,
            fontFace: "Microsoft YaHei",
            fontSize: 13,
            bold: true,
            color: "93C5FD",
          }
        );
      }

      slide.addText(spec.title || deck.title, {
        x: 0.85,
        y: 2.6,
        w: 11.4,
        h: 1.6,
        fontFace: "Microsoft YaHei",
        fontSize: 34,
        bold: true,
        color: WHITE,
        valign: "top",
      });

      slide.addText(spec.subtitle || deck.subtitle || "", {
        x: 0.85,
        y: 4.35,
        w: 10.6,
        h: 0.9,
        fontFace: "Microsoft YaHei",
        fontSize: 16,
        color: "CBD5E1",
      });

      slide.addText(
        `研究员：${deck.author || "白同学"}    |    日期：${deck.date || new Date().toISOString().slice(0, 10)}    |    内部投研参考`,
        {
          x: 0.85,
          y: 6.45,
          w: 11.4,
          h: 0.4,
          fontFace: "Microsoft YaHei",
          fontSize: 12,
          color: "94A3B8",
        }
      );
      return;
    }

    // Content slides: clean ivory-white institutional layout
    slide.background = { color: WHITE };

    // Top thin header line
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.07,
      fill: { color: BLUE },
      line: { type: "none" },
    });

    if (spec.eyebrow) {
      slide.addText(spec.eyebrow, {
        x: 0.75,
        y: 0.35,
        w: 10.5,
        h: 0.32,
        fontFace: "Microsoft YaHei",
        fontSize: 11,
        bold: true,
        color: BLUE,
      });
    }

    slide.addText(spec.title, {
      x: 0.75,
      y: 0.65,
      w: 11.6,
      h: 0.6,
      fontFace: "Microsoft YaHei",
      fontSize: 23,
      bold: true,
      color: NAVY,
    });

    slide.addShape(pptx.ShapeType.line, {
      x: 0.75,
      y: 1.32,
      w: 11.83,
      h: 0,
      line: { color: BORDER, width: 1 },
    });

    // Layout: Metrics KPI cards + optional bullets
    if (spec.layout === "metrics" && spec.metrics && spec.metrics.length > 0) {
      const items = spec.metrics.slice(0, 4);
      const cardW = (11.83 - (items.length - 1) * 0.25) / items.length;
      items.forEach((m, mi) => {
        const x = 0.75 + mi * (cardW + 0.25);
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y: 1.65,
          w: cardW,
          h: 1.75,
          rectRadius: 0.12,
          fill: { color: LIGHT_BG },
          line: { color: BORDER, width: 1 },
        });
        slide.addText(m.label, {
          x: x + 0.2,
          y: 1.82,
          w: cardW - 0.4,
          h: 0.35,
          fontFace: "Microsoft YaHei",
          fontSize: 11.5,
          color: MUTED,
        });
        slide.addText(m.value, {
          x: x + 0.2,
          y: 2.22,
          w: cardW - 0.4,
          h: 0.6,
          fontFace: "Microsoft YaHei",
          fontSize: 24,
          bold: true,
          color: NAVY,
        });
        if (m.delta) {
          slide.addText(m.delta, {
            x: x + 0.2,
            y: 2.88,
            w: cardW - 0.4,
            h: 0.32,
            fontFace: "Microsoft YaHei",
            fontSize: 11,
            bold: true,
            color: TEAL,
          });
        }
      });

      if (spec.bullets && spec.bullets.length > 0) {
        slide.addText(
          spec.bullets.map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
          })),
          {
            x: 0.8,
            y: 3.7,
            w: 11.7,
            h: 2.4,
            fontFace: "Microsoft YaHei",
            fontSize: 14,
            color: SLATE,
            valign: "top",
          }
        );
      }
    } else if (
      spec.layout === "table" &&
      spec.tableHeaders &&
      spec.tableRows &&
      spec.tableRows.length > 0
    ) {
      const headerMargin: [number, number, number, number] = [8, 10, 8, 10];
      const cellMargin: [number, number, number, number] = [7, 10, 7, 10];
      const tableData: PptxGenJS.TableRow[] = [
        spec.tableHeaders.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: WHITE,
            fill: { color: NAVY },
            fontFace: "Microsoft YaHei",
            fontSize: 12,
            margin: headerMargin,
          },
        })),
        ...spec.tableRows.slice(0, 7).map((row, rIdx) =>
          spec.tableHeaders!.map((_, cIdx) => ({
            text: row[cIdx] ?? "",
            options: {
              color: cIdx === 0 ? NAVY : SLATE,
              bold: cIdx === 0,
              fill: { color: rIdx % 2 === 0 ? WHITE : LIGHT_BG },
              fontFace: "Microsoft YaHei",
              fontSize: 11.5,
              margin: cellMargin,
            },
          }))
        ),
      ];

      slide.addTable(tableData, {
        x: 0.75,
        y: 1.65,
        w: 11.83,
        border: { pt: 0.75, color: BORDER },
      });
    } else if (
      spec.layout === "two_col" &&
      (spec.leftBullets?.length || spec.rightBullets?.length)
    ) {
      // Left card
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.75,
        y: 1.65,
        w: 5.75,
        h: 4.35,
        rectRadius: 0.12,
        fill: { color: LIGHT_BG },
        line: { color: BORDER, width: 1 },
      });
      slide.addText(spec.leftTitle || "核心逻辑与驱动力", {
        x: 1.0,
        y: 1.88,
        w: 5.25,
        h: 0.45,
        fontFace: "Microsoft YaHei",
        fontSize: 15.5,
        bold: true,
        color: BLUE,
      });
      slide.addText(
        (spec.leftBullets || []).map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
        })),
        {
          x: 1.0,
          y: 2.45,
          w: 5.25,
          h: 3.3,
          fontFace: "Microsoft YaHei",
          fontSize: 13.5,
          color: SLATE,
          valign: "top",
        }
      );

      // Right card
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 6.83,
        y: 1.65,
        w: 5.75,
        h: 4.35,
        rectRadius: 0.12,
        fill: { color: LIGHT_BG },
        line: { color: BORDER, width: 1 },
      });
      slide.addText(spec.rightTitle || "分歧点与风险提示", {
        x: 7.08,
        y: 1.88,
        w: 5.25,
        h: 0.45,
        fontFace: "Microsoft YaHei",
        fontSize: 15.5,
        bold: true,
        color: TEAL,
      });
      slide.addText(
        (spec.rightBullets || []).map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
        })),
        {
          x: 7.08,
          y: 2.45,
          w: 5.25,
          h: 3.3,
          fontFace: "Microsoft YaHei",
          fontSize: 13.5,
          color: SLATE,
          valign: "top",
        }
      );
    } else {
      // Standard bullets / summary layout
      const bullets = spec.bullets || [spec.subtitle || ""];
      slide.addText(
        bullets.filter(Boolean).map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true, paraSpaceAfter: 14 },
        })),
        {
          x: 0.85,
          y: 1.75,
          w: 11.6,
          h: 4.2,
          fontFace: "Microsoft YaHei",
          fontSize: 15,
          color: SLATE,
          valign: "top",
        }
      );
    }

    // Bottom Takeaway Strip
    if (spec.takeaway) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.75,
        y: 6.2,
        w: 11.83,
        h: 0.56,
        rectRadius: 0.08,
        fill: { color: "EFF6FF" },
        line: { color: "BFDBFE", width: 0.75 },
      });
      slide.addText(`核心结论：${spec.takeaway}`, {
        x: 0.95,
        y: 6.28,
        w: 11.4,
        h: 0.4,
        fontFace: "Microsoft YaHei",
        fontSize: 12,
        bold: true,
        color: "1E3A8A",
        valign: "middle",
      });
    }

    // Footer
    slide.addText(`${deck.title}  ·  白同学私募证券投研工作台`, {
      x: 0.75,
      y: 7.0,
      w: 9.5,
      h: 0.3,
      fontFace: "Microsoft YaHei",
      fontSize: 10,
      color: MUTED,
    });
    slide.addText(`${idx + 1} / ${totalSlides}`, {
      x: 11.2,
      y: 7.0,
      w: 1.4,
      h: 0.3,
      align: "right",
      fontFace: "Microsoft YaHei",
      fontSize: 10,
      color: MUTED,
    });
  });

  const out = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}
