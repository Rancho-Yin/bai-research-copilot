# 白同学 · 私募证券投研知识库小助手 (Bai Research Copilot)

面向二级市场**私募证券行业研究员**打造的开源 AI 投研知识库与行研协作工作台。  
深度聚焦 **AI · 硬科技 · 医药 · 新能源 · 消费** 五大核心赛道，打通**本地知识库 + 网上云端知识库（飞书 / Notion / 企业微信 / 券商研报平台）+ 五大赛道前沿情报**，实现页码级精准溯源查数、多研报卖方分歧对比以及标准排版 **Word (`.docx`)** 一键交付。

![产品系统架构与用户使用流程全景图](./docs/architecture-blueprint.png)

---

## 核心特性

1. **✨ AI 全能搭子与右侧实时作品画布（WorkBuddy / ChatGPT / Codex Canvas 体验）**
   - **全能对话 & `@知识库` 自由切换**：既能像 ChatGPT 一样处理通用办公任务（写 LP 邮件、整理纪要、写 Excel/Python 公式、商业推演），也能随时开启 `@知识库` 联动本地/飞书/Notion/企微/券商底稿逐页溯源。
   - **一键做路演 PPT（`.pptx`）**：自动编排 6~8 页 16:9 专业幻灯片（封面、KPI 指标卡、财务对比表、多空分栏、总结），右侧逐页翻阅预览并一键导出标准 PowerPoint (`.pptx`)。
   - **一键做交互网页（`.html`）**：实时编写独立运行的交互式小工具与数据看板（如盈利弹性/PE 估值敏感性测算器），右侧沙箱内实时操作、切换源码、全屏预览或下载 `.html`。
   - **一键画信息图/配图（2x PNG / SVG）**：自动绘制清晰无中文乱码的产业链全景图、架构图与数据信息图，一键导出 2400×1360 超清 PNG 直接插入 Word / PPT；同时兼容支持 `/images/generations` 的 BYOK 接口生图。
   - **一键写报告/文档（`.docx`）& 随手传临时附件**：聊天框随时点击 `传文件` 上传临时 Word/PDF/Excel/TXT 参与对话或做 PPT，所有多轮对话与历史任务自动云端留档在左侧「最近任务」栏。

2. **🔍 多研报分歧对比（零幻觉查数）**
   - 自由勾选检索范围（本地底稿 / 飞书 / Notion / 企业微信 / 券商平台 / 前沿情报，或指定 2~10 篇研报定向对比）。
   - 回答强制标注原文页码角标 `[1]` `[2]`，点击角标右侧即时滑出原文页码与原始财务表格高亮核验。
   - 一键将深度结论或对比矩阵保存为「投研卡片」或直接送入 Word 精修台。

2. **📰 五大赛道前沿早报（私募证券情报雷达）**
   - 围绕 **AI、硬科技、医药、新能源、消费** 及自定义盯盘关键词实时聚合政策催化、业绩预告、高频景气与机构观点。
   - 发现高价值线索一键「收入知识库」，或点击「AI 深挖」结合本地底稿研判标的弹性。

3. **🗂️ 统一投研资产库（多源多格式深度解析）**
   - **本地文件解析**：支持拖拽上传 **Word (`.docx`)**、**PDF（按页解析保留精确页码）**、**Excel (`.xlsx`/`.xls`/`.csv` 多 Sheet 表格还原)** 及 Markdown/TXT，原文件加密存档可下载核对。
   - **网上知识库打通**：内置 **Notion / 飞书知识库 API 一键同步**、公开网页/公告链接自动抓取、券商研报平台浏览器一键剪藏书签脚本，以及企业微信群纪要快速粘贴导入。

4. **✍️ 行研 Word 协作室（原生 `.docx` 交付 + 知识复利闭环）**
   - 内置 4 套私募证券二级行研标准模板（行业深度、财报业绩点评、调研电话会纪要、赛道周度复盘）。
   - 支持左侧一键插入投研卡片、AI 结合知识库查数撰稿与投研文风润色。
   - **一键导出标准排版 Word (`.docx`)**：自动生成机构头块、藏蓝财务表格、数字右对齐、上标引用角标、页眉/页脚动态页码以及文末「数据来源与原文页码溯源清单」。
   - 支持定稿报告一键「沉淀入库」，越用越懂个人投研框架。

5. **🔑 支持主流国产大模型自带 API Key（BYOK · 国内直连免翻墙）**
   - 网页「连接与设置」内置一键预设：**DeepSeek 官方**、**通义千问（阿里云百炼）**、**Kimi（月之暗面）**、**智谱 GLM**、**OpenRouter**，填完 Key 可实时测试连通性并加密保存。

---

## 国内免翻墙部署指南

本项目默认自动适配**本地磁盘持久化（`.data/` 目录）**，无需配置任何海外数据库，也非常适合部署在国内云服务器或直接在自己电脑运行。

### 方式一：本机一键运行（Mac / Windows，零成本免翻墙）

> 环境要求：Node.js 22+

```bash
# 1. 克隆仓库
git clone https://github.com/Rancho-Yin/bai-research-copilot.git
cd bai-research-copilot

# 2. 安装依赖
npm install

# 3. 复制环境变量并修改登录口令
cp .env.example .env.local
# 建议编辑 .env.local，将 WORKSPACE_PASSCODE 改为你的专属口令（未设置时默认账号 bai / 口令 demo123456）

# 4. 启动生产版（或使用 npm run dev 开发模式）
npm run build
npm run start
```

打开浏览器访问 `http://localhost:3000` 即可使用，所有上传的研报、纪要与 Excel 模型 100% 存储在本地 `.data/` 目录中。

---

### 方式二：国内云服务器 Docker 部署（阿里云 / 腾讯云 / 华为云，云端免翻墙随时访问）

```bash
git clone https://github.com/Rancho-Yin/bai-research-copilot.git
cd bai-research-copilot

# 构建镜像
docker build -t bai-research-copilot .

# 启动容器并持久化数据卷到宿主机 ./bai-data
docker run -d \
  --name bai-research-copilot \
  --restart unless-stopped \
  -p 3000:3000 \
  -v "$(pwd)/bai-data:/app/.data" \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e WORKSPACE_USERNAME="bai" \
  -e WORKSPACE_PASSCODE="请替换为高强度专属口令" \
  bai-research-copilot
```

配合 Nginx / Caddy 反代并绑定 HTTPS 证书后，即可在公司电脑、家用电脑、iPad 无须翻墙直接云端登录使用。

---

### 方式三：Vercel 部署（绑定自有域名后国内也可稳定访问）

如部署在 Vercel，可配置环境变量 `AUTH_SECRET`、`WORKSPACE_USERNAME`、`WORKSPACE_PASSCODE`，并绑定一个 **Vercel Private Blob** 存储（自动写入 `BLOB_READ_WRITE_TOKEN`）即可实现无状态云端持久化。  
*注：`*.vercel.app` 默认域名在国内直连受限，在 Vercel 项目设置中绑定自有域名通常可大幅改善访问稳定性。*

---

## 配置 AI 大模型（推荐 DeepSeek / 通义千问国内直连）

1. 登录系统后，点击左下角 **「连接与设置」**。
2. 在 **「AI 大模型引擎（自带 API Key）」** 中点击 **DeepSeek 官方**（或通义千问 / Kimi / 智谱 GLM）自动填充接口地址与推荐模型。
3. 粘入你的 API Key，点击 **「测试连通性」** 验证通过后，点击 **「保存并启用」** 即可。

---

## 技术栈

- **框架**：Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4
- **AI 引擎**：Vercel AI SDK 7（兼容 DeepSeek / 通义千问 / Kimi / 智谱 / OpenRouter / Vercel AI Gateway）
- **文档解析与导出**：`unpdf`（PDF 按页提取）· `mammoth`（Word 解析）· `xlsx`（Excel 多表解析）· `docx`（原生 Word `.docx` 生成）· `pptxgenjs`（原生 PowerPoint `.pptx` 生成）
- **存储与安全**：HMAC-SHA256 签名 `HttpOnly` 会话鉴权 · 本地 `.data/` 或 Vercel Private Blob 加密持久化

---

## License

MIT License
