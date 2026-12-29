import { createRequire } from "node:module";
import type PptxGenJSType from "pptxgenjs";
import { sanitizePptDeck } from "./pptx-sanitize";
import type { PptDeckData } from "./types";

const nodeRequire = createRequire(import.meta.url);

// pptxgenjs v4 declares "import": "./dist/pptxgen.es.js" without "type": "module",
// which crashes Node 26 ESM external imports on Vercel. Loading via createRequire
// resolves the clean CommonJS entry ("require": "./dist/pptxgen.cjs.js") on all Node versions.
function loadPptxGenJS(): typeof PptxGenJSType {
  const mod = nodeRequire("pptxgenjs");
  return (mod?.default || mod) as typeof PptxGenJSType;
}

const NAVY = "0F172A";
const BLUE = "2563EB";
const SLATE = "334155";
const MUTED = "64748B";
const LIGHT_BG = "F8FAFC";
const BORDER = "E2E8F0";
const WHITE = "FFFFFF";
const TEAL = "0F766E";

export async function generatePptxBuffer(rawDeck: PptDeckData): Promise<Buffer> {
  const deck = sanitizePptDeck(rawDeck);
  const PptxGenJS = loadPptxGenJS();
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
          (
            spec.eyebrow ||
            `私募证券投研路演 · ${deck.sector || "行业研究"}`
          ).toUpperCase(),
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

    // Content slides
    slide.background = { color: WHITE };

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
      const tableData: PptxGenJSType.TableRow[] = [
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
