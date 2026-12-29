import { detectSectorFromText, extractTickersFromText } from "./rag";
import type { FrontierBrief, FrontierCategory, Sector } from "./types";

interface RssFeedSource {
  sectorHint?: Sector;
  label: string;
  query: string;
}

const SECTOR_QUERIES: RssFeedSource[] = [
  { sectorHint: "AI", label: "AI算力前沿", query: "AI算力 OR 光模块 OR 大模型 A股 研报" },
  { sectorHint: "硬科技", label: "硬科技动态", query: "半导体 OR 人形机器人 产业链 A股" },
  { sectorHint: "医药", label: "医药出海前沿", query: "创新药 OR ADC 出海 临床 医药股" },
  { sectorHint: "新能源", label: "新能源景气", query: "固态电池 OR 储能 OR 光伏 排产 锂电" },
  { sectorHint: "消费", label: "消费动销监测", query: "白酒 批价 OR 社零 消费 业绩" },
  { sectorHint: "宏观策略", label: "私募证券前沿", query: "私募证券 OR 百亿私募 策略 持仓 基金业协会" },
];

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyCategory(text: string): FrontierCategory {
  if (/业绩|预告|快报|财报|净利|营收/.test(text)) return "业绩预告";
  if (/政策|补贴|监管|证监会|基金业协会|医保|集采|印发/.test(text)) return "政策催化";
  if (/公告|临床|获批|中标|签约|回购/.test(text)) return "公司公告";
  if (/私募|券商|研报|策略|机构|月报|评级/.test(text)) return "机构观点";
  return "高频景气";
}

function buildQuickTakeaway(sector: Sector, category: FrontierCategory): string {
  const map: Record<Sector, string> = {
    AI: "关注北美云厂Capex及国产算力链订单兑现，优先核对头部光模块/算力标的盈利弹性。",
    硬科技: "跟踪核心环节国产替代良率与下游大客户定点进展，辨别主题炒作与业绩兑现。",
    医药: "聚焦海外BD首付款、关键III期临床读出及国内医保支付边际改善带来的估值重塑。",
    新能源: "重点监测产业链排产、稼动率与碳酸锂/组件价格拐点，以及全固态中试招标节奏。",
    消费: "紧盯高端单品批价、渠道去库进度及分红率安全垫，验证终端真实动销。",
    宏观策略: "结合百亿私募仓位与风格切换动向，做好组合的成长/红利攻守平衡。",
  };
  return `[${category}] ${map[sector]}`;
}

async function fetchGoogleNewsRss(query: string): Promise<
  Array<{ title: string; link: string; source: string; pubDate: string; desc: string }>
> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; BaiResearchBot/1.0)",
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    return items.slice(0, 3).map((itemXml) => {
      const titleRaw = itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";
      const linkRaw = itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "";
      const sourceRaw = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || "";
      const pubDateRaw = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || "";
      const descRaw = itemXml.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "";

      const fullTitle = decodeXml(titleRaw);
      const source = decodeXml(sourceRaw) || "财经资讯";
      const cleanTitle = fullTitle.replace(new RegExp(`\\s*-\\s*${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "").trim();

      let formattedDate = new Date().toISOString().slice(0, 16).replace("T", " ");
      if (pubDateRaw) {
        const d = new Date(pubDateRaw);
        if (!Number.isNaN(d.getTime())) {
          formattedDate = d.toISOString().slice(0, 16).replace("T", " ");
        }
      }

      return {
        title: cleanTitle || fullTitle,
        link: decodeXml(linkRaw),
        source,
        pubDate: formattedDate,
        desc: decodeXml(descRaw).slice(0, 180),
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLiveFrontierBriefs(
  watchlistKeywords: string[]
): Promise<{ briefs: FrontierBrief[]; fetchedLiveCount: number }> {
  const customQuery: RssFeedSource[] =
    watchlistKeywords.length > 0
      ? [
          {
            label: "白同学自选跟踪",
            query: watchlistKeywords.slice(0, 4).join(" OR "),
          },
        ]
      : [];

  const sources = [...SECTOR_QUERIES, ...customQuery];
  const results = await Promise.all(
    sources.map(async (src) => {
      const items = await fetchGoogleNewsRss(src.query);
      return items.map((item) => ({ src, item }));
    })
  );

  const flattened = results.flat();
  const seenTitles = new Set<string>();
  const briefs: FrontierBrief[] = [];

  for (const { src, item } of flattened) {
    if (!item.title || seenTitles.has(item.title)) continue;
    seenTitles.add(item.title);
    const combined = `${item.title} ${item.desc}`;
    const sector = src.sectorHint || detectSectorFromText(combined);
    const category = classifyCategory(combined);
    const tickers = extractTickersFromText(combined);

    briefs.push({
      id: `live-${Buffer.from(item.title).toString("base64url").slice(0, 16)}`,
      title: item.title,
      sector,
      category,
      source: item.source,
      publishedAt: item.pubDate,
      summary: item.desc || item.title,
      takeaway: buildQuickTakeaway(sector, category),
      impactLevel: category === "业绩预告" || category === "政策催化" ? "高" : "中",
      tickers,
      url: item.link,
      isLive: true,
    });
  }

  return {
    briefs: briefs.slice(0, 18),
    fetchedLiveCount: briefs.length,
  };
}
