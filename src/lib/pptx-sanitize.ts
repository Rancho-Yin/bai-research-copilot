import type { PptDeckData, PptSlideSpec, Sector } from "./types";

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
      obj.content ??
      obj.text ??
      obj.desc ??
      obj.description ??
      obj.value ??
      obj.detail;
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
      const rec = (s && typeof s === "object" ? s : {}) as Record<
        string,
        unknown
      >;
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
              const mObj = (m && typeof m === "object" ? m : {}) as Record<
                string,
                unknown
              >;
              return {
                label:
                  toSafeText(mObj.label ?? mObj.name ?? mObj.title) ||
                  "核心指标",
                value: toSafeText(mObj.value ?? mObj.metric ?? mObj.num) || "-",
                delta:
                  toSafeText(mObj.delta ?? mObj.note ?? mObj.trend) ||
                  undefined,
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
        title:
          toSafeText(rec.title) || (idx === 0 ? title : `第 ${idx + 1} 页核心要点`),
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
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const heading = (lines[0] || `核心内容 ${idx + 1}`).replace(/^#+\s*/, "");
    const bodyLines = lines.slice(1);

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
      .map((l) =>
        l
          .replace(/^([-*•]|\d+\.)\s+/, "")
          .replace(/\*\*/g, "")
          .trim()
      )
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
