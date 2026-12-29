"use client";

import React from "react";

interface MarkdownRendererProps {
  content: string;
  onCitationClick?: (index: number) => void;
  compact?: boolean;
}

function renderInline(
  text: string,
  onCitationClick?: (index: number) => void
): React.ReactNode[] {
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <React.Fragment key={key++}>
          {text.slice(lastIndex, match.index)}
        </React.Fragment>
      );
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#111827]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded-md bg-black/[0.045] text-[#111827] text-[0.86em] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (/^\[\d+\]$/.test(token)) {
      const idx = Number(token.slice(1, -1));
      if (onCitationClick) {
        parts.push(
          <button
            key={key++}
            type="button"
            onClick={() => onCitationClick(idx)}
            title={`查看第 [${idx}] 条原文页码溯源`}
            className="inline-flex items-center justify-center mx-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200/80 text-[10px] font-semibold align-text-top transition cursor-pointer"
          >
            {idx}
          </button>
        );
      } else {
        parts.push(
          <sup
            key={key++}
            className="mx-0.5 text-blue-600 font-semibold text-[10.5px]"
          >
            [{idx}]
          </sup>
        );
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(<React.Fragment key={key++}>{text.slice(lastIndex)}</React.Fragment>);
  }

  return parts;
}

export function MarkdownRenderer({
  content,
  onCitationClick,
  compact = false,
}: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i++;
      continue;
    }

    // Refined editorial financial table (soft tinted header, crisp hairlines, right-aligned numbers)
    if (line.startsWith("|") && line.endsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parsedRows = tableLines
        .map((l) =>
          l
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

      if (parsedRows.length > 0) {
        const header = parsedRows[0];
        const body = parsedRows.slice(1);
        blocks.push(
          <div
            key={blockKey++}
            className="my-4 overflow-x-auto rounded-xl border border-black/[0.08] bg-white"
          >
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#F8F9FB] border-b border-black/[0.08]">
                  {header.map((cell, ci) => (
                    <th
                      key={ci}
                      className="px-3.5 py-2.5 text-[12px] font-semibold text-[#4B5563] whitespace-nowrap"
                    >
                      {cell.replace(/\*\*/g, "")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {body.map((row, ri) => (
                  <tr
                    key={ri}
                    className="hover:bg-[#FAFBFD] transition-colors"
                  >
                    {header.map((_, ci) => {
                      const val = row[ci] || "";
                      const isNum = /^[\d,.\-%+~（）()亿元万倍xX]+$/.test(
                        val.replace(/\s+/g, "")
                      );
                      return (
                        <td
                          key={ci}
                          className={`px-3.5 py-2.5 leading-relaxed ${
                            ci === 0
                              ? "font-medium text-[#111827]"
                              : isNum
                                ? "tabular-nums font-medium text-[#111827]"
                                : "text-[#374151]"
                          }`}
                        >
                          {renderInline(val, onCitationClick)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h4
          key={blockKey++}
          className="text-[14px] font-semibold text-[#111827] mt-5 mb-2 tracking-[-0.01em]"
        >
          {renderInline(line.slice(4), onCitationClick)}
        </h4>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h3
          key={blockKey++}
          className="text-[15.5px] font-semibold text-[#111827] mt-5 mb-2.5 pb-1.5 border-b border-black/[0.06] tracking-[-0.015em]"
        >
          {renderInline(line.slice(3), onCitationClick)}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      blocks.push(
        <h2
          key={blockKey++}
          className="text-[18px] font-bold text-[#111827] mt-3 mb-3 tracking-[-0.02em]"
        >
          {renderInline(line.slice(2), onCitationClick)}
        </h2>
      );
      i++;
      continue;
    }

    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-3 pl-3.5 pr-3 py-2 border-l-2 border-blue-500/70 bg-blue-50/40 rounded-r-lg text-[13px] text-[#374151] leading-relaxed"
        >
          {renderInline(line.slice(2), onCitationClick)}
        </blockquote>
      );
      i++;
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul
          key={blockKey++}
          className={`my-2.5 space-y-2 pl-4 list-disc marker:text-black/25 ${
            compact ? "text-[13px] leading-6" : "text-[14px] leading-7"
          } text-[#374151]`}
        >
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, onCitationClick)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+[.)、]\s*/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)、]\s*/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)、]\s*/, ""));
        i++;
      }
      blocks.push(
        <ol
          key={blockKey++}
          className={`my-2.5 space-y-2 pl-5 list-decimal marker:text-[#9CA3AF] marker:font-medium ${
            compact ? "text-[13px] leading-6" : "text-[14px] leading-7"
          } text-[#374151]`}
        >
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, onCitationClick)}</li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p
        key={blockKey++}
        className={`${
          compact ? "text-[13px] leading-6" : "text-[14.5px] leading-[1.8]"
        } text-[#374151] my-2`}
      >
        {renderInline(line, onCitationClick)}
      </p>
    );
    i++;
  }

  return <div className="min-w-0">{blocks}</div>;
}
