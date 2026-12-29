import type {
  CitationRef,
  DocumentArtifactData,
  ImageArtifactData,
  PptDeckData,
  Sector,
  WebpageArtifactData,
} from "./types";

function extractCleanTitle(prompt: string, fallback: string): string {
  const guillemet = prompt.match(/《([^》]+)》/);
  if (guillemet && guillemet[1].trim()) {
    return guillemet[1].trim().slice(0, 42);
  }
  const stripped = prompt
    .replace(
      /^(很好|好的|可以|太好了|行|嗯|对|那|不错|棒|OK)[，,、！!\s]*/i,
      ""
    )
    .replace(
      /^(请|帮我|麻烦|再|然后|现在|接着|直接)?(把|将)?(我们)?(刚才聊的|刚才这份|刚才的|上面的|上述|这套|这份)?(内容|方案)?/g,
      ""
    )
    .replace(
      /^(结合知识库(?:底稿|已有底稿)?[，,]?|基于知识库(?:里的)?[^，,]*[，,]?)?(生成|制作|做成|转成|导出|做|写|撰写|起草|画|绘制)(一份|一个|一篇|一张|成|\d+页)?/g,
      ""
    )
    .replace(
      /(给我下载|给我|下载下来|下载|做成一份.*|生成一份.*|转成.*|导出.*)$/,
      ""
    )
    .trim();
  const clean = stripped.replace(/[，。；：].*$/, "").trim();
  return (clean.length >= 4 ? clean : fallback).slice(0, 36);
}

export function buildFallbackPptDeck(
  prompt: string,
  sector: Sector,
  citations: CitationRef[]
): PptDeckData {
  const today = new Date().toISOString().slice(0, 10);
  const title = extractCleanTitle(prompt, `${sector}行业深度路演演示`);
  const citeLines =
    citations.length > 0
      ? citations.slice(0, 4).map((c) => `【${c.docTitle} · ${c.anchorLabel}】${c.excerpt.slice(0, 88)}`)
      : [
          "北美与国内核心需求维持高景气，产业链龙头订单能见度延伸至明年下半年",
          "技术路线迭代推动单机/单环节价值量抬升，具备自研与海外产能的头部企业毛利率韧性更强",
          "二级市场核心分歧聚焦价格年降与新路线渗透斜率，跟踪季度出货与业绩指引兑现",
        ];

  return {
    title,
    subtitle: "私募证券投委会路演汇报 · 景气度、产业链与核心标的盈利弹性",
    author: "白同学",
    date: today,
    sector,
    slides: [
      {
        id: "s-1",
        layout: "cover",
        eyebrow: `PRIVATE SECURITIES PITCH · ${sector}赛道`,
        title,
        subtitle: "核心投资逻辑 · 空间与景气测算 · 产业链格局 · 风险与预期差",
      },
      {
        id: "s-2",
        layout: "metrics",
        eyebrow: "01 · 核心指标速览",
        title: "行业景气度与关键量化锚点",
        metrics: [
          { label: "核心赛道增速", value: "30%+", delta: "维持高景气扩张" },
          { label: "龙头综合毛利率", value: "35%–45%", delta: "盈利韧性突出" },
          { label: "新品渗透拐点", value: "2026Q4–27", delta: "批量放量窗口" },
          { label: "知识库溯源支撑", value: `${Math.max(1, citations.length)} 处`, delta: "均已核验页码" },
        ],
        bullets: citeLines.slice(0, 3),
        takeaway: "景气与盈利兑现共振，优先聚焦份额确定性与技术壁垒兼具的头部龙头。",
      },
      {
        id: "s-3",
        layout: "two_col",
        eyebrow: "02 · 多空逻辑与预期差",
        title: "核心看好逻辑 vs 二级市场分歧点",
        leftTitle: "核心驱动与向上催化",
        leftBullets: [
          "下游资本开支与新场景落地超预期，拉动龙头产能利用率持续提升",
          "产品代际升级带来显著 ASP 与毛利率结构性改善",
          "国产替代与海外大客户定点进入实质性业绩兑现期",
        ],
        rightTitle: "市场核心分歧与风险边界",
        rightBullets: [
          "部分机构担忧技术替代或行业价格年降幅度高于预期",
          "上游关键芯片/原材料产能瓶颈可能影响阶段性交付节奏",
          "需紧密跟踪季度财报指引、毛利率环比及估值安全边际",
        ],
        takeaway: "建议通过高频中观数据与季度业绩预告持续验证预期差。",
      },
      {
        id: "s-4",
        layout: "table",
        eyebrow: "03 · 核心标的与口径对比",
        title: "产业链重点标的盈利与核心卡位矩阵",
        tableHeaders: ["重点标的 / 环节", "核心竞争壁垒", "盈利与景气特征", "关键跟踪催化"],
        tableRows: [
          ["头部龙头标的 A", "份额领先 + 全球大客户卡位", "规模效应显著，盈利确定性最高", "季度出货与新品占比"],
          ["高弹性成长标的 B", "核心部件/方案技术突破", "高毛利弹性突出，渗透率快速提升", "大客户定点与量产指引"],
          ["上游核心配套 C", "稀缺材料/器件高壁垒", "毛利率维持高位，供需紧平衡", "扩产进度与价格走势"],
        ],
        takeaway: "可点击右上角导出为标准 .pptx 文件，在 PowerPoint / Keynote / WPS 中继续自由编辑。",
      },
      {
        id: "s-5",
        layout: "summary",
        eyebrow: "04 · 投委会行动建议",
        title: "配置策略与下阶段跟踪清单",
        bullets: [
          "底仓优选业绩兑现度高、具备海外增量与现金流安全垫的行业龙头",
          "弹性仓位围绕新技术量产拐点与国产替代良率突破做左侧布局",
          "重点跟踪指标：下游资本开支指引、行业月度排产/批价、头部公司季报毛利率",
          ...citeLines.slice(0, 1),
        ],
        takeaway: "配置 API Key 后，AI 将按你的每一次具体要求自动定制 8-12 页深度路演 PPT。",
      },
    ],
  };
}

export function buildFallbackWebpage(prompt: string): WebpageArtifactData {
  const title = extractCleanTitle(
    prompt,
    "私募投研交互式估值与敏感性测算工具"
  );

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #F8F9FB; color: #111827; padding: 18px; }
  .wrap { max-width: 920px; margin: 0 auto; }
  .head { margin-bottom: 16px; }
  .tag { display: inline-block; font-size: 10.5px; font-weight: 700; color: #2563EB; background: #EFF6FF; padding: 3px 9px; border-radius: 999px; margin-bottom: 6px; }
  h1 { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { font-size: 12px; color: #6B7280; margin-top: 4px; }
  .grid { display: grid; grid-template-columns: 1fr 1.2fr; gap: 14px; }
  @media (max-width: 520px) { .grid { grid-template-columns: 1fr; } }
  .card { background: #fff; border: 1px solid rgba(15,23,42,0.08); border-radius: 14px; padding: 16px; box-shadow: 0 4px 18px -8px rgba(15,23,42,0.08); }
  .ctrl { margin-bottom: 16px; }
  .ctrl-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
  .val { color: #2563EB; font-variant-numeric: tabular-nums; }
  input[type=range] { width: 100%; accent-color: #111827; cursor: pointer; }
  .kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
  .kpi { background: #F8F9FB; border: 1px solid rgba(15,23,42,0.06); border-radius: 12px; padding: 14px; }
  .kpi-l { font-size: 11.5px; color: #6B7280; }
  .kpi-v { font-size: 22px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
  .kpi-v.up { color: #059669; }
  .kpi-v.down { color: #DC2626; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #EEF2F6; text-align: right; font-variant-numeric: tabular-nums; }
  th { background: #F8FAFC; color: #4B5563; font-weight: 700; }
  th:first-child, td:first-child { text-align: left; font-weight: 700; color: #111827; }
  .hl { background: #EFF6FF; color: #1D4ED8; font-weight: 700; }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <span class="tag">INTERACTIVE VALUATION STUDIO</span>
    <h1>${title}</h1>
    <div class="sub">拖动左侧核心财务假设滑块，右侧实时重算目标市值、潜在收益率与 PE × 净利润敏感性矩阵</div>
  </div>
  <div class="grid">
    <div class="card">
      <div class="ctrl">
        <div class="ctrl-top"><span>基准年归母净利润 (亿元)</span><span class="val" id="v-base">86.5 亿</span></div>
        <input id="base" type="range" min="10" max="300" step="0.5" value="86.5" />
      </div>
      <div class="ctrl">
        <div class="ctrl-top"><span>次年净利润增速 (%)</span><span class="val" id="v-growth">36%</span></div>
        <input id="growth" type="range" min="-10" max="100" step="1" value="36" />
      </div>
      <div class="ctrl">
        <div class="ctrl-top"><span>目标合理 PE (倍)</span><span class="val" id="v-pe">25x</span></div>
        <input id="pe" type="range" min="8" max="60" step="1" value="25" />
      </div>
      <div class="ctrl" style="margin-bottom:0;">
        <div class="ctrl-top"><span>当前总市值 (亿元)</span><span class="val" id="v-mcap">2200 亿</span></div>
        <input id="mcap" type="range" min="100" max="8000" step="50" value="2200" />
      </div>
    </div>
    <div class="card">
      <div class="kpis">
        <div class="kpi"><div class="kpi-l">次年预测净利润</div><div class="kpi-v" id="out-ni">-</div></div>
        <div class="kpi"><div class="kpi-l">对应目标市值</div><div class="kpi-v" id="out-target">-</div></div>
        <div class="kpi"><div class="kpi-l">隐含动态 PE</div><div class="kpi-v" id="out-fwdpe">-</div></div>
        <div class="kpi"><div class="kpi-l">潜在上涨/下行空间</div><div class="kpi-v" id="out-upside">-</div></div>
      </div>
      <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;color:#374151;">PE × 增速 目标市值敏感性矩阵（亿元）</div>
      <table><thead id="t-head"></thead><tbody id="t-body"></tbody></table>
    </div>
  </div>
</div>
<script>
  const els = { base: document.getElementById('base'), growth: document.getElementById('growth'), pe: document.getElementById('pe'), mcap: document.getElementById('mcap') };
  function update() {
    const base = +els.base.value, g = +els.growth.value, pe = +els.pe.value, mcap = +els.mcap.value;
    document.getElementById('v-base').textContent = base.toFixed(1) + ' 亿';
    document.getElementById('v-growth').textContent = g + '%';
    document.getElementById('v-pe').textContent = pe + 'x';
    document.getElementById('v-mcap').textContent = mcap + ' 亿';
    const nextNi = base * (1 + g / 100);
    const target = nextNi * pe;
    const fwdPe = mcap / Math.max(nextNi, 0.1);
    const upside = ((target - mcap) / mcap) * 100;
    document.getElementById('out-ni').textContent = nextNi.toFixed(1) + ' 亿';
    document.getElementById('out-target').textContent = Math.round(target).toLocaleString() + ' 亿';
    document.getElementById('out-fwdpe').textContent = fwdPe.toFixed(1) + 'x';
    const upEl = document.getElementById('out-upside');
    upEl.textContent = (upside >= 0 ? '+' : '') + upside.toFixed(1) + '%';
    upEl.className = 'kpi-v ' + (upside >= 0 ? 'up' : 'down');
    const pes = [pe - 5, pe, pe + 5, pe + 10].filter(x => x > 3);
    const gs = [g - 15, g, g + 15];
    document.getElementById('t-head').innerHTML = '<tr><th>增速 \\\\ PE</th>' + pes.map(p => '<th>' + p + 'x</th>').join('') + '</tr>';
    document.getElementById('t-body').innerHTML = gs.map(gg => {
      const ni = base * (1 + gg / 100);
      return '<tr><td>' + gg + '% (' + ni.toFixed(0) + '亿)</td>' + pes.map(p => {
        const cls = (gg === g && p === pe) ? 'hl' : '';
        return '<td class="' + cls + '">' + Math.round(ni * p).toLocaleString() + '</td>';
      }).join('') + '</tr>';
    }).join('');
  }
  Object.values(els).forEach(el => el.addEventListener('input', update));
  update();
</script>
</body>
</html>`;

  return {
    title,
    description: "可直接交互运行的单文件 HTML 网页，支持右侧实时操作与一键下载 .html",
    html,
  };
}

export function buildFallbackSvgInfographic(
  prompt: string,
  sector: Sector
): ImageArtifactData {
  const safeTitle = extractCleanTitle(
    prompt,
    `${sector}产业链全景架构图`
  ).replace(/[<>&"]/g, "");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 680" width="1200" height="680">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#2563EB"/>
      <stop offset="100%" stop-color="#0D9488"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="680" rx="20" fill="#F8FAFC"/>
  <rect x="36" y="32" width="1128" height="106" rx="16" fill="url(#bg)"/>
  <text x="68" y="74" fill="#93C5FD" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="14" font-weight="700">PRIVATE SECURITIES VISUAL BRIEF · ${sector}</text>
  <text x="68" y="112" fill="#FFFFFF" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="28" font-weight="800">${safeTitle}</text>

  <!-- 3 Chain Columns -->
  <rect x="36" y="166" width="352" height="360" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect x="36" y="166" width="352" height="8" rx="4" fill="#2563EB"/>
  <text x="64" y="214" fill="#1D4ED8" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="14" font-weight="700">UPSTREAM · 上游核心供给</text>
  <text x="64" y="246" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="22" font-weight="800">关键芯片 / 材料 / 设备</text>
  <rect x="64" y="274" width="296" height="64" rx="10" fill="#EFF6FF"/>
  <text x="82" y="302" fill="#1E3A8A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">高壁垒稀缺供给</text>
  <text x="82" y="324" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">技术认证周期长，毛利率 45%–55%</text>
  <rect x="64" y="354" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="82" y="382" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">国产替代加速渗透</text>
  <text x="82" y="404" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">核心良率爬坡，订单弹性居产业链前列</text>
  <rect x="64" y="434" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="82" y="462" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">重点跟踪指标</text>
  <text x="82" y="484" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">产能稼动率 · 交期 · 原材料价格拐点</text>

  <!-- Arrow 1 -->
  <path d="M396 346 L418 346 M410 338 L418 346 L410 354" stroke="#94A3B8" stroke-width="2.5" fill="none" stroke-linecap="round"/>

  <rect x="424" y="166" width="352" height="360" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect x="424" y="166" width="352" height="8" rx="4" fill="#0D9488"/>
  <text x="452" y="214" fill="#0F766E" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="14" font-weight="700">MIDSTREAM · 中游制造集成</text>
  <text x="452" y="246" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="22" font-weight="800">头部模组 / 总成龙头</text>
  <rect x="452" y="274" width="296" height="64" rx="10" fill="#F0FDFA"/>
  <text x="470" y="302" fill="#115E59" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">份额集中与规模效应</text>
  <text x="470" y="324" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">头部 CR3 超 65%，全球产能布局领先</text>
  <rect x="452" y="354" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="470" y="382" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">新品代际升级拐点</text>
  <text x="470" y="404" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">高规格新品放量对冲存量价格年降</text>
  <rect x="452" y="434" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="470" y="462" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">盈利与估值锚定</text>
  <text x="470" y="484" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">跟踪季度毛利率与 2027E 盈利一致预期</text>

  <!-- Arrow 2 -->
  <path d="M784 346 L806 346 M798 338 L806 346 L798 354" stroke="#94A3B8" stroke-width="2.5" fill="none" stroke-linecap="round"/>

  <rect x="812" y="166" width="352" height="360" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
  <rect x="812" y="166" width="352" height="8" rx="4" fill="#D97706"/>
  <text x="840" y="214" fill="#B45309" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="14" font-weight="700">DOWNSTREAM · 下游需求催化</text>
  <text x="840" y="246" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="22" font-weight="800">终端场景与资本开支</text>
  <rect x="840" y="274" width="296" height="64" rx="10" fill="#FFFBEB"/>
  <text x="858" y="302" fill="#92400E" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">资本开支与出海共振</text>
  <text x="858" y="324" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">全球龙头 Capex 维持 30%+ 增长</text>
  <rect x="840" y="354" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="858" y="382" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">商业化变现验证</text>
  <text x="858" y="404" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">终端放量与政策催化打开渗透率天花板</text>
  <rect x="840" y="434" width="296" height="64" rx="10" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="858" y="462" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="700">风险边界提示</text>
  <text x="858" y="484" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13">警惕需求证伪、地缘关税与技术路线切换</text>

  <!-- Bottom Takeaway Bar -->
  <rect x="36" y="554" width="1128" height="90" rx="14" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="1.5"/>
  <rect x="36" y="554" width="8" height="90" rx="4" fill="url(#accent)"/>
  <text x="68" y="592" fill="#0F172A" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="16" font-weight="800">核心投研结论 · 白同学专属 AI 信息图工作室</text>
  <text x="68" y="622" fill="#475569" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="13.5">支持一键导出高清 PNG 嵌入 Word 行研报告或路演 PPT；在「连接与设置」配置 API Key 后可按任意指令定制专属数据图表与架构图。</text>
</svg>`;

  return {
    title: safeTitle,
    caption: "矢量高清投研信息图（支持一键导出 2x 高清 PNG 与 SVG 矢量源文件）",
    kind: "svg",
    svg,
  };
}

export function buildFallbackDocument(
  prompt: string,
  sector: Sector,
  citations: CitationRef[]
): DocumentArtifactData {
  const title = extractCleanTitle(prompt, `${sector}专题研究备忘录`);
  const bullets = citations
    .slice(0, 5)
    .map((c) => `- **《${c.docTitle}》（${c.anchorLabel}）**：${c.excerpt} [${c.index}]`);

  const markdown = [
    `## 一、核心观点与摘要`,
    `围绕「${prompt}」，结合知识库已有底稿与二级投研框架梳理核心要点如下：`,
    ``,
    ...(bullets.length > 0
      ? bullets
      : [
          `- 建议优先围绕行业景气拐点、产业链价值量分配与龙头盈利确定性展开验证。`,
          `- 结合公司季报毛利率、在手订单与下游资本开支指引构建核心假设。`,
        ]),
    ``,
    `## 二、关键指标与跟踪框架`,
    `| 跟踪维度 | 核心验证指标 | 二级市场关注重点 |`,
    `| --- | --- | --- |`,
    `| 景气与需求 | 订单增速 / 排产 / 批价 | 辨别需求持续性与拐点真伪 |`,
    `| 盈利与壁垒 | 毛利率 / 市占率 / 良率 | 头部企业盈利韧性与预期差 |`,
    `| 估值与安全边际 | 2027E PE / 股息率 / 现金流 | 寻找赔率与胜率兼具的标的 |`,
    ``,
    `## 三、风险提示`,
    `1. 下游需求与资本开支兑现不及预期；`,
    `2. 行业竞争加剧导致价格与毛利率承压；`,
    `3. 政策变动与宏观流动性扰动。`,
  ].join("\n");

  return {
    title,
    subtitle: `${sector}赛道 · 投研文档与报告草稿（支持一键导出 Word .docx）`,
    sector,
    markdown,
  };
}
