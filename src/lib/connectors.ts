import { buildSummaryFromPages, splitTextIntoPages } from "./parsers";
import { detectSectorFromText, extractTickersFromText } from "./rag";
import type { ResearchDocument } from "./types";

interface NotionSearchResult {
  id: string;
  url?: string;
  last_edited_time?: string;
  properties?: Record<
    string,
    {
      type?: string;
      title?: Array<{ plain_text?: string }>;
    }
  >;
}

function extractNotionTitle(page: NotionSearchResult): string {
  const props = page.properties || {};
  for (const val of Object.values(props)) {
    if (val?.type === "title" && Array.isArray(val.title)) {
      const joined = val.title.map((t) => t.plain_text || "").join("").trim();
      if (joined) return joined;
    }
  }
  return `Notion 投研页面 ${page.id.slice(0, 8)}`;
}

async function fetchNotionBlocksText(token: string, blockId: string): Promise<string> {
  const res = await fetch(
    `https://api.notion.com/v1/blocks/${blockId}/children?page_size=100`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": "2022-06-28",
      },
    }
  );
  if (!res.ok) return "";
  const json = (await res.json()) as {
    results?: Array<Record<string, unknown>>;
  };
  const lines: string[] = [];
  for (const block of json.results || []) {
    const type = String(block.type || "");
    const payload = block[type] as
      | { rich_text?: Array<{ plain_text?: string }> }
      | undefined;
    if (payload?.rich_text) {
      const line = payload.rich_text.map((r) => r.plain_text || "").join("").trim();
      if (line) {
        if (type === "heading_1") lines.push(`# ${line}`);
        else if (type === "heading_2") lines.push(`## ${line}`);
        else if (type === "heading_3") lines.push(`### ${line}`);
        else if (type === "bulleted_list_item") lines.push(`- ${line}`);
        else lines.push(line);
      }
    }
  }
  return lines.join("\n\n");
}

export async function syncNotionDocuments(
  notionToken: string
): Promise<ResearchDocument[]> {
  const searchRes = await fetch("https://api.notion.com/v1/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${notionToken}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filter: { property: "object", value: "page" },
      sort: { direction: "descending", timestamp: "last_edited_time" },
      page_size: 10,
    }),
  });

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Notion API 鉴权或查询失败 (${searchRes.status})：${errText.slice(0, 140)}`);
  }

  const data = (await searchRes.json()) as { results?: NotionSearchResult[] };
  const docs: ResearchDocument[] = [];
  const now = new Date().toISOString();

  for (const page of (data.results || []).slice(0, 8)) {
    const title = extractNotionTitle(page);
    const bodyText = await fetchNotionBlocksText(notionToken, page.id);
    if (!bodyText || bodyText.length < 15) continue;

    const pages = splitTextIntoPages(bodyText, 1800, "第");
    const sector = detectSectorFromText(`${title} ${bodyText}`);
    const tickers = extractTickersFromText(`${title} ${bodyText}`);

    docs.push({
      id: `notion-${page.id.replace(/-/g, "").slice(0, 16)}`,
      title,
      sector,
      sourceChannel: "notion",
      format: "md",
      brokerOrAuthor: "Notion 同步文档",
      publishDate: (page.last_edited_time || now).slice(0, 10),
      tickers,
      tags: ["Notion同步", sector],
      summary: buildSummaryFromPages(pages),
      pageCount: pages.length,
      pages,
      sourceUrl: page.url,
      createdAt: now,
      updatedAt: now,
    });
  }

  return docs;
}

export async function syncFeishuDocuments(params: {
  appId: string;
  appSecret: string;
  spaceId?: string;
}): Promise<ResearchDocument[]> {
  const tokenRes = await fetch(
    "https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: params.appId.trim(),
        app_secret: params.appSecret.trim(),
      }),
    }
  );
  const tokenJson = (await tokenRes.json()) as {
    code?: number;
    msg?: string;
    tenant_access_token?: string;
  };
  if (tokenJson.code !== 0 || !tokenJson.tenant_access_token) {
    throw new Error(`飞书获取访问令牌失败：${tokenJson.msg || "请检查 App ID 与 App Secret"}`);
  }

  const token = tokenJson.tenant_access_token;
  let spaceId = params.spaceId?.trim();

  if (!spaceId) {
    const spacesRes = await fetch(
      "https://open.feishu.cn/open-apis/wiki/v2/spaces?page_size=10",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const spacesJson = (await spacesRes.json()) as {
      data?: { items?: Array<{ space_id?: string }> };
    };
    spaceId = spacesJson.data?.items?.[0]?.space_id;
  }

  if (!spaceId) {
    throw new Error("未在飞书应用权限下发现可用知识空间，请确认应用已被添加为知识库成员或手动填入 Space ID。");
  }

  const nodesRes = await fetch(
    `https://open.feishu.cn/open-apis/wiki/v2/spaces/${spaceId}/nodes?page_size=12`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const nodesJson = (await nodesRes.json()) as {
    data?: {
      items?: Array<{
        title?: string;
        obj_token?: string;
        obj_type?: string;
      }>;
    };
  };

  const docs: ResearchDocument[] = [];
  const now = new Date().toISOString();

  for (const node of nodesJson.data?.items || []) {
    if (!node.obj_token || (node.obj_type !== "docx" && node.obj_type !== "doc")) {
      continue;
    }
    const rawRes = await fetch(
      `https://open.feishu.cn/open-apis/docx/v1/documents/${node.obj_token}/raw_content`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const rawJson = (await rawRes.json()) as {
      data?: { content?: string };
    };
    const content = rawJson.data?.content?.trim();
    if (!content || content.length < 15) continue;

    const title = node.title || `飞书文档 ${node.obj_token.slice(0, 8)}`;
    const pages = splitTextIntoPages(content, 1800, "第");
    const sector = detectSectorFromText(`${title} ${content}`);
    const tickers = extractTickersFromText(`${title} ${content}`);

    docs.push({
      id: `feishu-${node.obj_token.slice(0, 16)}`,
      title,
      sector,
      sourceChannel: "feishu",
      format: "docx",
      brokerOrAuthor: "飞书知识库同步",
      publishDate: now.slice(0, 10),
      tickers,
      tags: ["飞书同步", sector],
      summary: buildSummaryFromPages(pages),
      pageCount: pages.length,
      pages,
      createdAt: now,
      updatedAt: now,
    });
  }

  return docs;
}
