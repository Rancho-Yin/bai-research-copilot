import mammoth from "mammoth";
import { extractText } from "unpdf";
import * as XLSX from "xlsx";
import type { DocumentPage, FileFormat } from "./types";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ")
    .trim();
}

function htmlToStructuredMarkdown(html: string): string {
  let text = html;

  // Convert HTML tables into Markdown tables so financial data stays structured
  text = text.replace(/<table[\s\S]*?<\/table>/gi, (tableHtml) => {
    const rowMatches = tableHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    if (rowMatches.length === 0) return "";
    const rows: string[][] = [];
    for (const rowHtml of rowMatches) {
      const cellMatches = rowHtml.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || [];
      const cells = cellMatches.map((cell) =>
        stripTags(cell).replace(/\|/g, "｜").replace(/\n+/g, " ")
      );
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    }
    if (rows.length === 0) return "";
    const colCount = Math.max(...rows.map((r) => r.length));
    const normalized = rows.map((r) => {
      const padded = [...r];
      while (padded.length < colCount) padded.push("");
      return padded;
    });
    const header = `| ${normalized[0].join(" | ")} |`;
    const sep = `| ${normalized[0].map(() => "---").join(" | ")} |`;
    const body = normalized
      .slice(1)
      .map((r) => `| ${r.join(" | ")} |`)
      .join("\n");
    return `\n\n${header}\n${sep}${body ? `\n${body}` : ""}\n\n`;
  });

  text = text
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(text)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function splitTextIntoPages(
  text: string,
  charsPerPage = 1600,
  prefix = "第"
): DocumentPage[] {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) {
    return [{ pageNumber: 1, anchorLabel: `${prefix} 1 页`, content: "(空文档)" }];
  }

  const paragraphs = cleaned.split(/\n{2,}/);
  const pages: DocumentPage[] = [];
  let current = "";
  let pageNum = 1;

  for (const para of paragraphs) {
    if (current.length > 0 && current.length + para.length + 2 > charsPerPage) {
      pages.push({
        pageNumber: pageNum,
        anchorLabel: `${prefix} ${pageNum} 页`,
        content: current.trim(),
      });
      pageNum++;
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }

  if (current.trim()) {
    pages.push({
      pageNumber: pageNum,
      anchorLabel: `${prefix} ${pageNum} 页`,
      content: current.trim(),
    });
  }

  return pages;
}

export async function parseUploadedBuffer(
  fileName: string,
  buffer: Buffer
): Promise<{ format: FileFormat; pages: DocumentPage[]; summary: string }> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    const result = await extractText(new Uint8Array(buffer), {
      mergePages: false,
    });
    const rawPages = Array.isArray(result.text) ? result.text : [String(result.text || "")];
    const pages: DocumentPage[] = rawPages
      .map((content, idx) => ({
        pageNumber: idx + 1,
        anchorLabel: `第 ${idx + 1} 页`,
        content: content.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
      }))
      .filter((p) => p.content.length > 0);

    const finalPages =
      pages.length > 0
        ? pages
        : [
            {
              pageNumber: 1,
              anchorLabel: "第 1 页",
              content:
                "该 PDF 可能为纯图片扫描件，暂未提取到可复制文本。建议先 OCR 或粘贴核心纪要文字入库。",
            },
          ];

    return {
      format: "pdf",
      pages: finalPages,
      summary: buildSummaryFromPages(finalPages),
    };
  }

  if (lower.endsWith(".docx") || lower.endsWith(".doc")) {
    const htmlRes = await mammoth.convertToHtml({ buffer });
    const markdown = htmlToStructuredMarkdown(htmlRes.value || "");
    const pages = splitTextIntoPages(markdown, 1800, "第");
    return {
      format: "docx",
      pages,
      summary: buildSummaryFromPages(pages),
    };
  }

  if (
    lower.endsWith(".xlsx") ||
    lower.endsWith(".xls") ||
    lower.endsWith(".csv")
  ) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const pages: DocumentPage[] = [];

    workbook.SheetNames.forEach((sheetName, idx) => {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(
        sheet,
        { header: 1, defval: "" }
      );
      const nonEmptyRows = rows
        .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""))
        .slice(0, 120);

      if (nonEmptyRows.length === 0) return;

      const maxCols = Math.min(
        18,
        Math.max(...nonEmptyRows.map((r) => r.length))
      );
      const formattedRows = nonEmptyRows.map((row) =>
        Array.from({ length: maxCols }, (_, colIdx) =>
          String(row[colIdx] ?? "")
            .replace(/\|/g, "｜")
            .replace(/\s+/g, " ")
            .trim()
        )
      );

      const header = `| ${formattedRows[0].join(" | ")} |`;
      const sep = `| ${formattedRows[0].map(() => "---").join(" | ")} |`;
      const body = formattedRows
        .slice(1)
        .map((r) => `| ${r.join(" | ")} |`)
        .join("\n");

      pages.push({
        pageNumber: idx + 1,
        anchorLabel: `Sheet: ${sheetName}`,
        content: `工作表《${sheetName}》（共 ${rows.length} 行数据，已提取核心结构化表格）：\n\n${header}\n${sep}${body ? `\n${body}` : ""}`,
      });
    });

    const finalPages =
      pages.length > 0
        ? pages
        : [{ pageNumber: 1, anchorLabel: "Sheet: 1", content: "(空表格文件)" }];

    return {
      format: "xlsx",
      pages: finalPages,
      summary: buildSummaryFromPages(finalPages),
    };
  }

  // Plain text / Markdown fallback
  const text = buffer.toString("utf-8");
  const pages = splitTextIntoPages(text, 1800, "第");
  return {
    format: lower.endsWith(".md") ? "md" : "txt",
    pages,
    summary: buildSummaryFromPages(pages),
  };
}

export async function fetchAndClipWebPage(url: string): Promise<{
  title: string;
  pages: DocumentPage[];
  summary: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) {
      throw new Error(`目标页面返回状态码 ${res.status}（若是登录态券商研报平台，请使用「快速粘贴全文」或「书签剪藏工具」）`);
    }
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 120) : url;

    const cleanedHtml = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
      .replace(/<nav[\s\S]*?<\/nav>/gi, "")
      .replace(/<footer[\s\S]*?<\/footer>/gi, "");

    const articleMatch =
      cleanedHtml.match(/<article[\s\S]*?<\/article>/i) ||
      cleanedHtml.match(/<main[\s\S]*?<\/main>/i) ||
      cleanedHtml.match(/<body[\s\S]*?<\/body>/i);

    const bodyMd = htmlToStructuredMarkdown(
      articleMatch ? articleMatch[0] : cleanedHtml
    );
    if (bodyMd.length < 40) {
      throw new Error(
        "未能从该链接提取到有效正文（可能是动态渲染或需登录权限的券商页面，建议直接复制全文粘贴导入或使用书签剪藏）。"
      );
    }
    const pages = splitTextIntoPages(bodyMd, 1800, "第");
    return {
      title,
      pages,
      summary: buildSummaryFromPages(pages),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function buildSummaryFromPages(pages: DocumentPage[]): string {
  const first = pages
    .slice(0, 2)
    .map((p) => p.content)
    .join(" ")
    .replace(/\|[-:\s|]+\|/g, " ")
    .replace(/[#|`*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return first.slice(0, 160) + (first.length > 160 ? "..." : "");
}
