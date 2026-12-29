import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type { CitationRef, ResearchReport, WorkspaceSettings } from "./types";
import { SOURCE_CHANNEL_META } from "./types";

const FONT_MAIN = "Microsoft YaHei";
const COLOR_NAVY = "0F172A";
const COLOR_BLUE = "1D4ED8";
const COLOR_SLATE = "334155";
const COLOR_MUTED = "64748B";
const COLOR_BORDER = "CBD5E1";

function parseInlineRuns(text: string, fontSizeHalfPt = 21, color = COLOR_SLATE): TextRun[] {
  const runs: TextRun[] = [];
  // Handle **bold** and [1] citation badges
  const tokenRegex = /(\*\*[^*]+\*\*|\[\d+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          font: FONT_MAIN,
          size: fontSizeHalfPt,
          color,
        })
      );
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          bold: true,
          font: FONT_MAIN,
          size: fontSizeHalfPt,
          color: COLOR_NAVY,
        })
      );
    } else if (/^\[\d+\]$/.test(token)) {
      runs.push(
        new TextRun({
          text: token,
          superScript: true,
          bold: true,
          font: FONT_MAIN,
          size: 16,
          color: COLOR_BLUE,
        })
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        font: FONT_MAIN,
        size: fontSizeHalfPt,
        color,
      })
    );
  }

  return runs.length > 0
    ? runs
    : [new TextRun({ text, font: FONT_MAIN, size: fontSizeHalfPt, color })];
}

function buildWordTable(lines: string[]): Table {
  const parsedRows = lines
    .map((line) =>
      line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim())
    )
    .filter((cells, idx) => {
      if (idx === 1 && cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        return false;
      }
      return cells.length > 0;
    });

  const colCount = Math.max(1, ...parsedRows.map((r) => r.length));

  const rows = parsedRows.map((cells, rowIdx) => {
    const isHeader = rowIdx === 0;
    const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? "");

    return new TableRow({
      tableHeader: isHeader,
      children: padded.map((cellText) => {
        const isNumeric =
          !isHeader && /^[\d,.\-%+~（）()亿元万倍xX]+$/.test(cellText.replace(/\s+/g, ""));
        return new TableCell({
          shading: isHeader
            ? { type: ShadingType.SOLID, color: "1E3A8A", fill: "1E3A8A" }
            : rowIdx % 2 === 0
              ? { type: ShadingType.SOLID, color: "F8FAFC", fill: "F8FAFC" }
              : undefined,
          margins: { top: 90, bottom: 90, left: 120, right: 120 },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
          },
          children: [
            new Paragraph({
              alignment: isNumeric ? AlignmentType.RIGHT : AlignmentType.LEFT,
              spacing: { before: 20, after: 20 },
              children: [
                new TextRun({
                  text: cellText.replace(/\*\*/g, ""),
                  bold: isHeader,
                  font: FONT_MAIN,
                  size: isHeader ? 19 : 18,
                  color: isHeader ? "FFFFFF" : COLOR_NAVY,
                }),
              ],
            }),
          ],
        });
      }),
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

function markdownToDocxBlocks(markdown: string): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i++;
      continue;
    }

    // Markdown Table block
    if (line.startsWith("|") && line.endsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      if (tableLines.length >= 2) {
        blocks.push(buildWordTable(tableLines));
        blocks.push(new Paragraph({ spacing: { before: 60, after: 80 }, children: [] }));
      }
      continue;
    }

    // Sub-headings
    if (line.startsWith("### ")) {
      blocks.push(
        new Paragraph({
          spacing: { before: 180, after: 80 },
          children: [
            new TextRun({
              text: line.slice(4),
              bold: true,
              font: FONT_MAIN,
              size: 22,
              color: COLOR_BLUE,
            }),
          ],
        })
      );
      i++;
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push(
        new Paragraph({
          spacing: { before: 200, after: 100 },
          children: [
            new TextRun({
              text: line.slice(3),
              bold: true,
              font: FONT_MAIN,
              size: 24,
              color: COLOR_NAVY,
            }),
          ],
        })
      );
      i++;
      continue;
    }

    // Bullet item
    if (/^[-*•]\s+/.test(line)) {
      blocks.push(
        new Paragraph({
          indent: { left: 360, hanging: 180 },
          spacing: { before: 50, after: 60, line: 340 },
          children: [
            new TextRun({
              text: "•  ",
              bold: true,
              font: FONT_MAIN,
              size: 21,
              color: COLOR_BLUE,
            }),
            ...parseInlineRuns(line.replace(/^[-*•]\s+/, "")),
          ],
        })
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      blocks.push(
        new Paragraph({
          indent: { left: 280 },
          shading: { type: ShadingType.SOLID, color: "EFF6FF", fill: "EFF6FF" },
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, color: COLOR_BLUE },
          },
          spacing: { before: 80, after: 100, line: 330 },
          children: parseInlineRuns(line.slice(2), 20, "1E3A8A"),
        })
      );
      i++;
      continue;
    }

    // Regular paragraph
    blocks.push(
      new Paragraph({
        spacing: { before: 60, after: 110, line: 360 },
        children: parseInlineRuns(line),
      })
    );
    i++;
  }

  return blocks;
}

export async function generateReportDocxBuffer(
  report: ResearchReport,
  settings: WorkspaceSettings
): Promise<Buffer> {
  const dateStr = report.updatedAt.slice(0, 10);
  const allCitations: CitationRef[] = [];
  const seenKeys = new Set<string>();

  for (const sec of report.sections) {
    for (const c of sec.citations) {
      const key = `${c.docId}::${c.pageNumber}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        allCitations.push(c);
      }
    }
  }

  const children: (Paragraph | Table)[] = [
    // Institutional top eyebrow
    new Paragraph({
      spacing: { before: 40, after: 80 },
      children: [
        new TextRun({
          text: `私募证券行业深度研究报告  |  ${report.sector}赛道`,
          bold: true,
          font: FONT_MAIN,
          size: 20,
          color: COLOR_BLUE,
        }),
      ],
    }),
    // Main report title
    new Paragraph({
      spacing: { before: 60, after: 100 },
      children: [
        new TextRun({
          text: report.title,
          bold: true,
          font: FONT_MAIN,
          size: 40,
          color: COLOR_NAVY,
        }),
      ],
    }),
    // Subtitle
    ...(report.subtitle
      ? [
          new Paragraph({
            spacing: { before: 0, after: 180 },
            children: [
              new TextRun({
                text: report.subtitle,
                font: FONT_MAIN,
                size: 22,
                color: COLOR_MUTED,
              }),
            ],
          }),
        ]
      : []),
    // Metadata summary strip table
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.SOLID, color: "F1F5F9", fill: "F1F5F9" },
              margins: { top: 100, bottom: 100, left: 160, right: 160 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 12, color: "1E3A8A" },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
                left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
                right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
              },
              children: [
                new Paragraph({
                  spacing: { before: 20, after: 40 },
                  children: [
                    new TextRun({
                      text: `研究员：${report.author || "白同学"}    |    核心赛道：${report.sector}    |    日期：${dateStr}`,
                      bold: true,
                      font: FONT_MAIN,
                      size: 19,
                      color: COLOR_NAVY,
                    }),
                  ],
                }),
                ...(report.tickers.length > 0
                  ? [
                      new Paragraph({
                        spacing: { before: 20, after: 20 },
                        children: [
                          new TextRun({
                            text: `重点跟踪标的：${report.tickers.join("、")}`,
                            font: FONT_MAIN,
                            size: 18,
                            color: COLOR_SLATE,
                          }),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 120, after: 120 }, children: [] }),
  ];

  // Report Sections
  for (const section of report.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 120 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 8, color: "DBEAFE" },
        },
        children: [
          new TextRun({
            text: section.title,
            bold: true,
            font: FONT_MAIN,
            size: 28,
            color: COLOR_NAVY,
          }),
        ],
      })
    );

    const sectionBlocks = markdownToDocxBlocks(section.content);
    children.push(...sectionBlocks);
  }

  // Grounded Citations & References Appendix
  if (allCitations.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 360, after: 120 },
        border: {
          top: { style: BorderStyle.SINGLE, size: 10, color: "1E3A8A" },
        },
        children: [
          new TextRun({
            text: "附：数据来源与原文页码溯源清单",
            bold: true,
            font: FONT_MAIN,
            size: 24,
            color: COLOR_NAVY,
          }),
        ],
      })
    );

    allCitations.forEach((c, idx) => {
      const ch = SOURCE_CHANNEL_META[c.sourceChannel]?.label || c.sourceChannel;
      children.push(
        new Paragraph({
          spacing: { before: 40, after: 60, line: 300 },
          children: [
            new TextRun({
              text: `[${idx + 1}] `,
              bold: true,
              font: FONT_MAIN,
              size: 18,
              color: COLOR_BLUE,
            }),
            new TextRun({
              text: `《${c.docTitle}》 · ${c.anchorLabel}（${ch} / ${c.sector}）`,
              bold: true,
              font: FONT_MAIN,
              size: 18,
              color: COLOR_NAVY,
            }),
            new TextRun({
              text: ` — 摘录：${c.excerpt}`,
              font: FONT_MAIN,
              size: 17,
              color: COLOR_MUTED,
            }),
          ],
        })
      );
    });
  }

  // Disclaimer
  children.push(
    new Paragraph({
      spacing: { before: 320, after: 40 },
      children: [
        new TextRun({
          text: "免责声明：本报告由白同学专属私募证券投研知识库小助手辅助整理并经研究员审核，仅供内部投研决策参考，不构成公开投资建议。",
          italics: true,
          font: FONT_MAIN,
          size: 16,
          color: COLOR_MUTED,
        }),
      ],
    })
  );

  const doc = new Document({
    creator: report.author || "白同学",
    title: report.title,
    description: report.subtitle,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1200, right: 1200, bottom: 1200, left: 1200 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text:
                      settings.reportHeaderText ||
                      "私募证券内部投研报告 · 仅供内部投委会参考",
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${settings.reportFooterText || "白同学投研工作台"}   |   第 `,
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                  new TextRun({
                    text: " 页 / 共 ",
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                  new TextRun({
                    text: " 页",
                    font: FONT_MAIN,
                    size: 16,
                    color: COLOR_MUTED,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
