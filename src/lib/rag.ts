import type {
  CitationRef,
  ResearchDocument,
  Sector,
  SourceChannel,
} from "./types";

export interface RetrievalFilter {
  sectors?: Sector[];
  sourceChannels?: SourceChannel[];
  docIds?: string[];
  topK?: number;
}

export interface RetrievedChunk {
  doc: ResearchDocument;
  pageNumber: number;
  anchorLabel: string;
  content: string;
  score: number;
}

const STOP_WORDS = new Set([
  "的",
  "了",
  "是",
  "在",
  "和",
  "与",
  "及",
  "对",
  "为",
  "有",
  "中",
  "上",
  "下",
  "请",
  "帮",
  "我",
  "一下",
  "什么",
  "哪些",
  "怎么",
  "如何",
  "目前",
  "关于",
  "进行",
  "分析",
  "总结",
  "对比",
]);

function extractTerms(text: string): string[] {
  const normalized = text.toLowerCase();
  const terms = new Set<string>();

  // Alphanumeric / financial / ticker tokens (e.g., 1.6t, 300308, cagr, pe, ai)
  const alphaMatches = normalized.match(/[a-z0-9]+(?:\.[a-z0-9]+)?/g) || [];
  for (const m of alphaMatches) {
    if (m.length >= 2 || /^\d+$/.test(m)) terms.add(m);
  }

  // Chinese sequences -> bigrams & trigrams for high-precision Chinese financial retrieval
  const zhRuns = normalized.match(/[\u4e00-\u9fff]+/g) || [];
  for (const run of zhRuns) {
    if (run.length === 1) {
      if (!STOP_WORDS.has(run)) terms.add(run);
      continue;
    }
    if (run.length <= 6 && !STOP_WORDS.has(run)) {
      terms.add(run);
    }
    for (let i = 0; i < run.length - 1; i++) {
      const bi = run.slice(i, i + 2);
      if (!STOP_WORDS.has(bi)) terms.add(bi);
      if (i + 3 <= run.length) {
        const tri = run.slice(i, i + 3);
        terms.add(tri);
      }
    }
  }

  return Array.from(terms);
}

function recencyBonus(publishDate: string): number {
  const parsed = Date.parse(publishDate);
  if (Number.isNaN(parsed)) return 0;
  const daysAgo = Math.max(0, (Date.now() - parsed) / (1000 * 60 * 60 * 24));
  if (daysAgo <= 30) return 1.25;
  if (daysAgo <= 90) return 1.12;
  if (daysAgo <= 180) return 1.05;
  return 1.0;
}

function sourceWeight(channel: SourceChannel): number {
  switch (channel) {
    case "local":
      return 1.15;
    case "broker":
      return 1.12;
    case "feishu":
    case "notion":
    case "wecom":
      return 1.08;
    case "frontier":
      return 1.0;
  }
}

export function retrieveRelevantChunks(
  query: string,
  documents: ResearchDocument[],
  filter: RetrievalFilter = {}
): RetrievedChunk[] {
  const topK = filter.topK ?? 8;

  const filteredDocs = documents.filter((doc) => {
    if (filter.docIds && filter.docIds.length > 0) {
      if (!filter.docIds.includes(doc.id)) return false;
    }
    if (filter.sectors && filter.sectors.length > 0) {
      if (!filter.sectors.includes(doc.sector)) return false;
    }
    if (filter.sourceChannels && filter.sourceChannels.length > 0) {
      if (!filter.sourceChannels.includes(doc.sourceChannel)) return false;
    }
    return true;
  });

  if (filteredDocs.length === 0) return [];

  const queryTerms = extractTerms(query);
  const candidates: RetrievedChunk[] = [];

  for (const doc of filteredDocs) {
    const titleLower = doc.title.toLowerCase();
    const metaLower = `${doc.sector} ${doc.brokerOrAuthor} ${doc.tickers.join(" ")} ${doc.tags.join(" ")}`.toLowerCase();
    const recency = recencyBonus(doc.publishDate);
    const weight = sourceWeight(doc.sourceChannel);

    for (const page of doc.pages) {
      const contentLower = page.content.toLowerCase();
      let rawScore = 0;

      if (queryTerms.length === 0) {
        rawScore = 1;
      } else {
        for (const term of queryTerms) {
          const isStrong = term.length >= 3 || /\d/.test(term);
          const mult = isStrong ? 2.4 : 1.0;

          if (contentLower.includes(term)) {
            // Count occurrences capped at 4 for BM25-like saturation
            let count = 0;
            let idx = 0;
            while ((idx = contentLower.indexOf(term, idx)) !== -1 && count < 4) {
              count++;
              idx += term.length;
            }
            rawScore += (1 + Math.log(1 + count)) * mult;
          }
          if (titleLower.includes(term)) {
            rawScore += 3.2 * mult;
          }
          if (metaLower.includes(term)) {
            rawScore += 2.6 * mult;
          }
        }
      }

      // Bonus for pages containing quantitative data tables or numbers when user asks data questions
      if (
        (query.includes("预测") ||
          query.includes("数据") ||
          query.includes("毛利") ||
          query.includes("营收") ||
          query.includes("净利") ||
          query.includes("对比") ||
          query.includes("空间") ||
          query.includes("价格") ||
          query.includes("批价")) &&
        (page.content.includes("| ---") || /\d+%/.test(page.content))
      ) {
        rawScore *= 1.18;
      }

      const finalScore = rawScore * recency * weight;
      candidates.push({
        doc,
        pageNumber: page.pageNumber,
        anchorLabel: page.anchorLabel,
        content: page.content,
        score: finalScore,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // If user specifically picked docs for comparison, ensure diversity across docs
  const positive = candidates.filter((c) => c.score > 0);
  const pool = positive.length > 0 ? positive : candidates;

  if (filter.docIds && filter.docIds.length > 1) {
    const selected: RetrievedChunk[] = [];
    const perDocCount = new Map<string, number>();
    const maxPerDoc = Math.max(2, Math.ceil(topK / filter.docIds.length));

    for (const c of pool) {
      const count = perDocCount.get(c.doc.id) ?? 0;
      if (count < maxPerDoc) {
        selected.push(c);
        perDocCount.set(c.doc.id, count + 1);
      }
      if (selected.length >= topK) break;
    }
    return selected;
  }

  return pool.slice(0, topK);
}

export function buildCitations(chunks: RetrievedChunk[]): CitationRef[] {
  return chunks.map((chunk, i) => {
    const cleanText = chunk.content
      .replace(/^\s*\|[\s\-:|]+\|\s*$/gm, " ")
      .replace(/\|/g, " · ")
      .replace(/[#*`]/g, "")
      .replace(/(?:\s*·\s*){2,}/g, " · ")
      .replace(/\s+/g, " ")
      .trim();
    return {
      index: i + 1,
      docId: chunk.doc.id,
      docTitle: chunk.doc.title,
      sourceChannel: chunk.doc.sourceChannel,
      sector: chunk.doc.sector,
      pageNumber: chunk.pageNumber,
      anchorLabel: chunk.anchorLabel,
      excerpt: cleanText.slice(0, 170) + (cleanText.length > 170 ? "..." : ""),
    };
  });
}

export function formatGroundedContext(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (chunk, i) =>
        `[[${i + 1}]] 文档：《${chunk.doc.title}》 | 赛道：${chunk.doc.sector} | 来源：${chunk.doc.brokerOrAuthor} (${chunk.doc.publishDate}) | 定位：${chunk.anchorLabel}\n内容：\n${chunk.content}`
    )
    .join("\n\n---\n\n");
}

export function detectSectorFromText(text: string): Sector {
  const lower = text.toLowerCase();
  const scores: Record<Sector, number> = {
    AI: 0,
    硬科技: 0,
    医药: 0,
    新能源: 0,
    消费: 0,
    宏观策略: 0,
  };

  const rules: Array<[Sector, string[]]> = [
    ["AI", ["ai", "大模型", "算力", "光模块", "gpu", "英伟达", "agent", "服务器", "1.6t", "800g", "硅光", "液冷", "deepseek"]],
    ["硬科技", ["半导体", "芯片", "光刻", "机器人", "人形", "灵巧手", "丝杠", "低空", "军工", "电子", "传感器", "工业母机", "国产替代"]],
    ["医药", ["医药", "创新药", "adc", "双抗", "临床", "cxo", "医疗器械", "医保", "fda", "bd出海", "生物", "肿瘤", "glp-1"]],
    ["新能源", ["新能源", "固态电池", "锂电", "光伏", "储能", "风电", "电网", "碳酸锂", "宁德", "干法电极", "硫化物", "逆变器"]],
    ["消费", ["消费", "白酒", "茅台", "五粮液", "批价", "社零", "食品", "饮料", "医美", "零售", "出海", "免税", "家电", "动销"]],
    ["宏观策略", ["私募", "美联储", "利率", "降息", "流动性", "汇率", "策略", "基金业协会", "政策", "社融", "红利", "仓位"]],
  ];

  for (const [sector, keywords] of rules) {
    for (const kw of keywords) {
      if (lower.includes(kw)) scores[sector] += 1;
    }
  }

  let best: Sector = "AI";
  let maxScore = 0;
  for (const [sector, score] of Object.entries(scores) as [Sector, number][]) {
    if (score > maxScore) {
      maxScore = score;
      best = sector;
    }
  }
  return maxScore > 0 ? best : "宏观策略";
}

export function extractTickersFromText(text: string): string[] {
  const matches = new Set<string>();
  const cnMatches = text.match(/(?:[\u4e00-\u9fff]{2,6}\s*[（(]?\d{6}(?:\.(?:SH|SZ|BJ))?[)）]?)|(?:\d{5}\.HK)/g) || [];
  for (const m of cnMatches) {
    matches.add(m.replace(/[（()）]/g, " ").replace(/\s+/g, " ").trim());
    if (matches.size >= 8) break;
  }
  return Array.from(matches);
}
