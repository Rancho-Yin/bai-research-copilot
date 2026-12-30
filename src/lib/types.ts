export type Sector = "AI" | "硬科技" | "医药" | "新能源" | "消费" | "宏观策略";

export const ALL_SECTORS: Sector[] = [
  "AI",
  "硬科技",
  "医药",
  "新能源",
  "消费",
  "宏观策略",
];

export const CORE_FIVE_SECTORS: Sector[] = [
  "AI",
  "硬科技",
  "医药",
  "新能源",
  "消费",
];

export type SourceChannel =
  | "local"
  | "feishu"
  | "notion"
  | "wecom"
  | "broker"
  | "frontier";

export const SOURCE_CHANNEL_META: Record<
  SourceChannel,
  { label: string; shortLabel: string; group: "本地知识库" | "网上知识库" | "私募前沿" }
> = {
  local: { label: "本地上传底稿", shortLabel: "本地库", group: "本地知识库" },
  feishu: { label: "飞书知识库", shortLabel: "飞书", group: "网上知识库" },
  notion: { label: "Notion 文档", shortLabel: "Notion", group: "网上知识库" },
  wecom: { label: "企业微信纪要", shortLabel: "企微", group: "网上知识库" },
  broker: { label: "券商研报平台", shortLabel: "券商平台", group: "网上知识库" },
  frontier: { label: "五大赛道前沿库", shortLabel: "前沿情报", group: "私募前沿" },
};

export type FileFormat = "docx" | "pdf" | "xlsx" | "md" | "txt" | "web";

export interface DocumentPage {
  pageNumber: number;
  anchorLabel: string; // e.g., "第 1 页" or "Sheet: 盈利预测"
  content: string;
}

export interface ResearchDocument {
  id: string;
  title: string;
  sector: Sector;
  sourceChannel: SourceChannel;
  format: FileFormat;
  brokerOrAuthor: string;
  publishDate: string; // YYYY-MM-DD
  tickers: string[];
  tags: string[];
  summary: string;
  pageCount: number;
  pages: DocumentPage[];
  sourceUrl?: string;
  rawBlobPath?: string;
  fileSize?: number;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FrontierCategory =
  | "业绩预告"
  | "政策催化"
  | "高频景气"
  | "机构观点"
  | "公司公告";

export interface FrontierBrief {
  id: string;
  title: string;
  sector: Sector;
  category: FrontierCategory;
  source: string;
  publishedAt: string;
  summary: string;
  takeaway: string;
  impactLevel: "高" | "中";
  tickers: string[];
  url?: string;
  savedDocId?: string;
  isLive?: boolean;
}

export interface CitationRef {
  index: number;
  docId: string;
  docTitle: string;
  sourceChannel: SourceChannel;
  sector: Sector;
  pageNumber: number;
  anchorLabel: string;
  excerpt: string;
}

export type CardCategory =
  | "核心论点"
  | "财务数据"
  | "卖方分歧"
  | "产业链要点"
  | "估值假设";

export interface ResearchCard {
  id: string;
  title: string;
  sector: Sector;
  category: CardCategory;
  content: string;
  citations: CitationRef[];
  tickers: string[];
  createdAt: string;
}

export type ReportTemplateType =
  | "industry_deep"
  | "company_earnings"
  | "expert_memo"
  | "sector_weekly";

export interface ReportSection {
  id: string;
  title: string;
  content: string;
  citations: CitationRef[];
}

export interface ResearchReport {
  id: string;
  title: string;
  subtitle: string;
  sector: Sector;
  templateType: ReportTemplateType;
  author: string;
  tickers: string[];
  sections: ReportSection[];
  savedBackToKbDocId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  aiModel: string;
  customBaseUrl: string;
  customApiKey: string;
  customModel: string;
  watchlistKeywords: string[];
  feishuAppId: string;
  feishuAppSecret: string;
  feishuSpaceId: string;
  notionToken: string;
  wecomCorpNote: string;
  reportHeaderText: string;
  reportFooterText: string;
}

export type AgentSkill =
  | "chat"
  | "ppt"
  | "report"
  | "webpage"
  | "image"
  | "mood"
  | "kb_search"
  | "compare";

export interface PptMetricItem {
  label: string;
  value: string;
  delta?: string;
}

export interface PptSlideSpec {
  id: string;
  layout: "cover" | "bullets" | "metrics" | "table" | "two_col" | "summary";
  eyebrow?: string;
  title: string;
  subtitle?: string;
  bullets?: string[];
  metrics?: PptMetricItem[];
  tableHeaders?: string[];
  tableRows?: string[][];
  leftTitle?: string;
  leftBullets?: string[];
  rightTitle?: string;
  rightBullets?: string[];
  takeaway?: string;
}

export interface PptDeckData {
  title: string;
  subtitle: string;
  author: string;
  date: string;
  sector?: Sector;
  slides: PptSlideSpec[];
}

export interface DocumentArtifactData {
  title: string;
  subtitle: string;
  sector: Sector;
  markdown: string;
}

export interface WebpageArtifactData {
  title: string;
  description: string;
  html: string;
}

export interface ImageArtifactData {
  title: string;
  caption: string;
  kind: "svg" | "raster";
  svg?: string;
  imageUrl?: string; // data URL or remote URL
  promptUsed?: string;
}

export interface AgentArtifact {
  id: string;
  type: "ppt" | "webpage" | "document" | "image";
  title: string;
  createdAt: string;
  ppt?: PptDeckData;
  webpage?: WebpageArtifactData;
  document?: DocumentArtifactData;
  image?: ImageArtifactData;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  skill: AgentSkill;
  content: string;
  citations?: CitationRef[];
  artifact?: AgentArtifact;
  attachmentNames?: string[];
  modelUsed?: string;
  engine?: string;
  notice?: string;
  createdAt: string;
}

export interface AgentTask {
  id: string;
  title: string;
  skill: AgentSkill;
  useKnowledgeBase: boolean;
  messages: AgentMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceData {
  version: number;
  documents: ResearchDocument[];
  briefs: FrontierBrief[];
  cards: ResearchCard[];
  reports: ResearchReport[];
  tasks?: AgentTask[];
  settings: WorkspaceSettings;
}

export const REPORT_TEMPLATES: Record<
  ReportTemplateType,
  { name: string; desc: string; defaultSections: string[] }
> = {
  industry_deep: {
    name: "行业深度研究报告",
    desc: "标准私募证券二级行研框架，涵盖景气、空间、产业链与标的估值",
    defaultSections: [
      "一、核心投资观点与预期差",
      "二、行业景气度与市场空间测算",
      "三、产业链上下游与商业模式拆解",
      "四、竞争格局与核心壁垒",
      "五、重点标的梳理与盈利估值",
      "六、核心风险提示",
    ],
  },
  company_earnings: {
    name: "上市公司财报与业绩点评",
    desc: "季报/中报/年报及业绩预告深度拆解，聚焦超预期点与指引变化",
    defaultSections: [
      "一、业绩核心摘要（对比一致预期）",
      "二、分业务收入与毛利率结构拆解",
      "三、订单/产能/指引等边际变化",
      "四、盈利预测调整与估值锚定",
      "五、风险提示与后续跟踪指标",
    ],
  },
  expert_memo: {
    name: "调研与电话会纪要整理",
    desc: "将零散调研录音/纪要提炼为结构化 Q&A、高频数据与投资启示",
    defaultSections: [
      "一、核心调研结论（3 分钟速览）",
      "二、订单、价格与库存高频数据",
      "三、关键 Q&A 结构化整理",
      "四、与市场一致预期的分歧点",
    ],
  },
  sector_weekly: {
    name: "赛道周度/月度跟踪复盘",
    desc: "适配 AI/硬科技/医药/新能源/消费高频中观数据与催化跟踪",
    defaultSections: [
      "一、本周板块表现与资金面复盘",
      "二、中观高频景气数据更新",
      "三、核心政策、公告与卖方观点变化",
      "四、下阶段重点催化与关注标的",
    ],
  },
};
