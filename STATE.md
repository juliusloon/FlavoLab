# FlavoLab 当前状态

## 2026-12-07 · TASK-145 公开 CI 依赖

公开 CI 显式准备 Poppler，保留真实 PDF 摘录、哈希和拒绝路径的检查。Cano 上无私有资产的 GitHub 检出通过公开工程检查；跨平台结果以提交的 GitHub Actions 为准。见 [REPORT-145](docs/reports/REPORT-145-public-ci-pdf-tool.md)。

## 2026-12-07 · TASK-144 GitHub同步

当前项目工作区已同步至公开仓库 [juliusloon/FlavoLab](https://github.com/juliusloon/FlavoLab) 的 `main`。以非强制合并提交 `a85ea03` 保留原远端历史并接入本地项目主线；任务/状态报告随后推送，最终本地与远端主线一致、工作区干净。同步未提升科学、教学或公众发布状态。Git差异范围、边界核验和未运行CI见[REPORT-144](docs/reports/REPORT-144-github-sync.md)。

## 2026-12-05 · TASK-143 完整链路展示版

已完成本地[26页项目介绍](docs/presentations/20261205/项目介绍_从蛋白靶点到自动化合成_20261205.pptx)和同版PDF。开篇用SARS-CoV-2 Mpro和异槲皮苷介绍文献证据，中段展示现有逆合成和三维虚拟实验，结尾展示自动化、检测反馈与网页入口构想。26页实际渲染及423段文字核对通过。现行产品和三门状态沿原登记。见[REPORT-143](docs/reports/REPORT-143-target-to-synthesis-presentation.md)。

## 2026-12-05 · TASK-142 源程序DOCX原文与自动折行

现行[源程序](docs/copyright/源程序.docx)已改为每个原始源码行一个完整Word段落，长行由Office自动折行；[源代码.docx](docs/copyright/源代码.docx)为同字节交付名。实际60页，2639个段落逐字符对照归档通过，每页50—53行非空程序显示内容；人工行内换行、ASCII单词内部视觉断行及溢出均为0。370文件/45,311行源码、源码归档、说明书及申请表字节保持。核验见[REPORT-142](docs/reports/REPORT-142-copyright-source-native-wrap.md)，科学、教学和公众发布状态不变，未commit/push。

## 2026-12-04 · TASK-141 软著源码去AI化与源程序重导出

软著源码清单现为**370文件/45,311行**（原364＋6个去重共享叶子）。按导师意见完成行为保持去AI化：页首黑框（段前分页非打印标记）改为run级显式分页符，86列逐字符硬折行改为90列词元边界折行（标识符与字符串不拆、中文按字可断、续行缩进两空格），注释按三路政策处理（纯叙事删、WHY/约束/安全译简短中文留、引文保留名称＋URL），产品源码注释去内部任务编号。17区编辑员→独立怀疑者全部pass、0违规；288个源码文件＋5个测试文件改动，范围溢出0。冻结三件套（lab/engine.js、两份vite配置）与100个.vue模板**逐字节零改动**。四门全绿：仓库根177/177、lab3d 545/545、lab3d build（tsc）、portal build。[现行软著材料](docs/copyright/README.md)已重导出：源程序60页、申请表4页（LibreOffice 25.8.7.3实际渲染），**使用说明书沿用12月3日24.2.7.2的21页版本与原始字节**（新渲染器对未改动说明书产生20页漂移），混合渲染器已逐文档如实记录；validate status=passed，370哈希全匹配。科学/教学/公众发布三门状态不变，未commit/push。行为变更缺陷、.vue模板重排（parity门）、parseFloat改革、EOL卫生、孤儿组件删除等列入另批。见[REPORT-141](docs/reports/REPORT-141-copyright-source-deai.md)。

## 2026-12-03 · TASK-140 新版项目介绍PPT

已完成本地[22页项目介绍PPT](docs/presentations/20261203/FlavoLab_项目介绍_20261203.pptx)、同版PDF及总览。沿旧版目录，结合申报书与当前五文献、四主一拓展、三系统协同和65＋35课程评价，采用指定模板视觉风格。22页实际渲染及361段文字核对通过，原件未改、三门状态不提升。见[REPORT-140](docs/reports/REPORT-140-project-introduction-ppt.md)。

## 2026-12-03 · TASK-139 首页主体垂直居中

首页主体已在可用视口内整体垂直居中，超高内容正常滚动。四视口简要验证、暂存构建和发布字节核对通过，已更新现有网页。见[REPORT-139](docs/reports/REPORT-139-home-vertical-center.md)。

## 2026-12-03 · TASK-138 首页重心调整

首页已发布等宽双栏、底边对齐与自适应分子画布；标题和宽屏内容宽度适当收敛，窄屏使用单栏。文案与流程保留。暂存响应式及分子操作验证通过，按用户最新要求收尾，不追加线上复验。见[REPORT-138](docs/reports/REPORT-138-home-visual-balance.md)。

## 2026-12-03 · TASK-136 三份软著DOCX已完成

已按TASK-135文字更新三份[现行软著材料](docs/copyright/README.md)：使用说明书21页全文、源程序60页、申请表4页。LibreOffice实际渲染核验通过：源程序60/60页内容匹配、每页至少50行；说明书17张截图及1张架构图、30项目录和普通正文每页31—43行；申请表九项功能完整显示。源码清单364文件/36,834行，原附件及更新前材料保留。见[REPORT-136](docs/reports/REPORT-136-copyright-docx-refresh.md)。

## 2026-12-03 · TASK-137 治理检查恢复与界面部署

全仓默认检查通过，TASK-134剩余验收闭合；TASK-136已由原执行流程完成文档制作和排版核验。当前8766/80/8769及学校域名已发布TASK-132—134的现行界面与兼容服务更新。桌面/手机的分子、方案、3D输入操作与会话续接通过，五篇PDF可取；真实评分写入与模型请求在QA中拦截模拟。服务健康、旧哈希保留、部署字节和回滚副本见[REPORT-137](docs/reports/REPORT-137-governance-and-ui-deployment.md)。科学及公众教学发布门保持原登记。

## 2026-12-03 · TASK-134 截图标注界面调整

本地首页已缩小顶部留白、调整标题、移动分子选择与复位，并移除标出的重复呈现；方案依据与3D操作卡已统一字号、按钮层级和间距，桌面快捷提示单行。两视口的分子/草稿/文献、正常R4操作及保存续接、R3数字输入通过；已由TASK-137部署。工程分母、截图对照及并行任务治理检查见[REPORT-134](docs/reports/REPORT-134-annotated-interface-layout.md)。

## 2026-12-03 · TASK-135 三份软著材料文字更新

已读取用户提供的三份Word及当前源码，完成[Markdown更新总览](docs/copyright/updates-2026-12-03/00-三个文件更新总览.md)、说明书正文、源程序更新说明和申请表填写稿。统一当前品牌、五文献、四主一拓展、实验交接、65＋35总评及实际导出格式。源码快照清点为364文件/36,834行，复算及路径检查通过；原Word和旧清单保留。详见[REPORT-135](docs/reports/REPORT-135-copyright-markdown-refresh.md)。

## 2026-12-03 · TASK-133 界面局部精修

本地源码已修复手机原文定位、课程标题与当前位置、当前底栏品牌、AI 局部提示的等待/失败重开，以及比较页原理重复。新增 AI 浏览器回归，默认检查、类型检查、外置构建及桌面/手机专项通过。3D 两个条件候选未达到实施门槛，保持原实现。界面修改已由TASK-137部署，实际覆盖、独立质疑关闭及用量限制见 [REPORT-133](docs/reports/REPORT-133-audited-ui-refinements.md)。

## 2026-12-03 · TASK-132 源码与工程检查清理

本地工作区已退役旧门户 SPA 和旧 3D 表单，保留旧地址跳转和旧笔记读取。五组历史浏览器脚本各保留一个实现。当前课程、兼容入口、默认工程测试与暂存构建均已验证。已由TASK-137部署，历史对照的测试限制见 [REPORT-132](docs/reports/REPORT-132-audited-clutter-cleanup.md)。

## 2026-12-02 · TASK-131 品牌与工作路径

平台现行名称为 **FlavoLab**，工作区在 `/home/ljx/FlavoLab`，本地 Git 主线为 `main`。后端由 `flavolab-portal.service` 常驻，课程仍通过 8766 访问，80 和 8769 提供同一站点。浏览器记录、既有评阅协议和现行数据随原配置继续使用。见 [REPORT-131](docs/reports/REPORT-131-flavolab-rename.md)。

## 2026-12-02 · TASK-130 Vue 工作区闭合

本轮建立了本地 Git `main` 基线，干净检出可重建门户与三维。public 为日常默认，research 在本工作区已可显式启用。受限研究包与 21 份历史归档的唯一活跃位置及操作分别见[协作说明](docs/operations/collaboration.md)和[归档索引](docs/operations/historical-archives.md)。

原版、`-integrated`、`-final`、`-archive` 四个旧目录已按所有者指令直接移除，8768 已退役。现行 Vue 由 8766、8769 和 80 提供。线上逆合成和实时导师继续使用独立服务。三类科学、教学和发布状态按原登记保留。见 [REPORT-130](docs/reports/REPORT-130-vue-workspace-consolidation.md)。

## 2026-11-21 · TASK-129 两个主探究与课程总评

8766 实验记录显示单轮百分制基础分与课程 65 分基础项。完成两组主探究后，教师凭链接及评阅码一次评定 35 分并公布总评。见 [REPORT-129](docs/reports/REPORT-129-course-portfolio.md)。

## 2026-11-21 · TASK-128 结果页评分显示

8766 评分移至结果标题区，旧版成绩标为「历史评分」，有评分的 3D 实验使用明确的完结按钮。计分规则沿用 TASK-127。见 [REPORT-128](docs/reports/REPORT-128-visible-result-grade.md)。

## 2026-11-21 · TASK-127 65 分基础与 35 分评阅

8766 历史 v3 的四条标准路线曾按 65 分自动评分与 35 分文字评阅生成单轮成绩。学生端显示一个当前分数，教师凭评阅码确认正式成绩。四个路线完结包均已核验。见 [REPORT-127](docs/reports/REPORT-127-course-score-100.md)。

## 2026-11-21 · TASK-124 所有者最高授权四项（性能与精简）

词典 262KB base64 图片外置（chunk gz −96.1%，卡片像素级一致）；门户 12 页懒加载＋对话框分包（阻塞 JS −15.7%）＋3Dmol viewer 复用（home↔intro 阻塞 −90%）；lab3d 共享自适应 pixelRatio（弱机 25→43fps；透射前提被证伪——132 draw 实为阴影通道，.5 设置保留为防御）；temp 证据冷归档完成：21 目录、689M 归档库（manifest＋完整性全验证可恢复），temp 1.2G→122M，ARCHIVED.md 索引＋指针齐全。全量回归通过（npm 176/179、Python 基线、lab3d 547/547、live 19/19）。归档库与仓库同盘（建议异地副本）。三门状态不变。见 [REPORT-124](docs/reports/REPORT-124-owner-authorized-four.md)。

## 2026-11-21 · TASK-126 AI 引导学习

8766 文献题、报告、实验准备、结果和比较共用 AI 引导学习。文献题有中文参考与原文定位，AI 按当前答题状态提供阅读提示或核对。见 [REPORT-126](docs/reports/REPORT-126-ai-learning-guide.md)。

## 2026-11-21 · TASK-125 实验流程评分

8766 历史 v2 标准实验仍按流程评分读取，准备页和结果页各有一段文字，基础分由可核验记录生成。后台保留 28 步映射，AI 建议随教师报告呈现。见 [REPORT-125](docs/reports/REPORT-125-workflow-course-grading.md)。

## 2026-11-21 · TASK-123 课程评分与 AI 复核

历史 v1 评分继续可查，四条主路线的旧量规分母为 42/42/45/45。逆合成真实回传与部分操作细项尚待补采。见 [REPORT-123](docs/reports/REPORT-123-course-grading.md)。

## 2026-11-20 · TASK-121 预压缩供应与 publicDir 治本

大资产每请求现 gzip 的 CPU 瓶颈已消除：构建期 gzip -9 预压缩（scripts/precompress_assets.py，portal postbuild 与 build_lab3d 自动调用）＋serve_lab 协商直供 .gz（新鲜度 mtime 校验、缺失/过期自动回退 identity、Vary 双变体边缘各自缓存）。64 并发基准：大 JS 资产 1313→22902 rps（17.4×）、p95 50.5→3.85ms；nginx CPU 由 5 worker 饱和降至 ~25%。字节级一致（gunzip SHA==原件、首页截图 SHA 不变）；66/66 边缘检查、新增 10 项守卫、npm test 176/179 与 Python 基线一致。门户 publicDir:false 治本：构建不再复制 7.7M lab3d 旧快照（dist −7.7M），dev 经代理取最新 lab3d，生产行为零变化；portal/dist/lab3d 死重已删（源快照保留）。旧 identity 缓存变体已一次性清除。三门状态不变。见 [REPORT-121](docs/reports/REPORT-121-precompressed-serving-publicdir.md)。

## 2026-11-20 · TASK-122 AI 导师来源校验

8766 的 `/api/tutor` 转发保留原访问端口，浏览器实测可收到模型回答。学校域名通过同源检查，两个入口的外站请求仍被拦截。见 [REPORT-122](docs/reports/REPORT-122-tutor-origin-port.md)。

## 2026-11-20 · TASK-120 流畅度第二轮修复（视觉/功能不变）

六路调研定位并修复剩余卡顿根因：①keyword-tips MutationObserver 自激循环（正文页 30–60s 后标签页冻结，批记录 12s 达 627 万条、长任务 5s）已消除，修复后 0 自激/0 长任务，关键词功能 11/11 回归；②反代后限速键恒为 127.0.0.1 致全校共享桶，改回环信任 X-Real-IP 分桶（在线 35/35 验证，slots=2/守卫不变）；③启动 4 级串行瀑布改 Promise.all 并行（engine 与两 JSON 同刻发起）；④lab3d 隐藏 iframe 满帧空转改为可见性暂停（隐藏 draws=0、可见渲染逐帧不变、547/547 测试、目录指纹一致，附带修复隐藏 resize→相机 NaN 隐患）；⑤GLB 边缘 gzip −72.8%（字节级一致）；⑥PDF 原件 no-cache＋304（重复阅读零字节，SHA 门不变）。vue/three vendor 分包改善回访缓存；两 vite 配置 emptyOutDir:false 防旧资产再被清空（事故已恢复 61＋23 个旧哈希，portal 4 个无备份不可恢复）。首页截图像素级一致；npm test 176/179、Python 失败集合与基线一致。三门状态不变。见 [REPORT-120](docs/reports/REPORT-120-performance-round2.md)。

## 2026-11-20 · TASK-115 AI 导师已启用（本机 Strata）

8766/8769/80 的 AI 导师恢复可用：本机 Strata（Qwen3.8-Flash-Next IQ3_S，127.0.0.1:8080/v1，强制 api_key）由 systemd --user 单元 strata-iq3s.service 常驻（Restart=always，失败自动重启实测）。配置 gpu=1 为双卡旧值，以运行时 --gpu 0 覆盖（本机单卡）；冷启动超时以 STRATA_ENGINE_READY_S=1800 覆盖；Strata 文件未改。tutor.json 新建（0600、Git 忽略），/api/health configured/live。端到端实测：chat/evaluate/analyze 真实应答（mode=model），定量索要 evidence_guard 拒绝，跨源 403，slots=2 与限速 429 边界生效，observations=[] 不变。Strata 约占 84 GB RAM＋12 GB VRAM。三门状态不变。见 [REPORT-115](docs/reports/REPORT-115-enable-local-strata-tutor.md)。

## 2026-11-20 · TASK-116 文献问答笔记

8766 的五篇论文各有两道开放问答、中文提示及原文定位，回答单题保存，可按本轮报告引用并进入教师阅览及打印。旧笔记可继续查看，线上 10 个定位、问答与报告及 3D 衔接通过。见 [REPORT-116](docs/reports/REPORT-116-literature-question-notes.md)。

## 2026-11-20 · TASK-117 完整 FlavoRetro 工作台经 8766 接入

课程和独立 `/retro/` 共用 8766，由 NGINX 访问 8877 原服务。四张文献示例图和教材返回链接已修复。一次实时 MCTS、搜索历史回放及五条教学候选进入实验准备均通过。三个站点端口 72/72 请求通过。公网探测覆盖门户、工作台、脚本和引擎健康接口，四条路径均有校外 HTTP 200，单一探测节点对工作台连接超时。见 [REPORT-117](docs/reports/REPORT-117-full-flavoretro-8766.md)。

三系统开发架构提供核心展示版与开发详图。核心版呈现 Vue、三维实验室及 FlavoRetro 的主要模块与连接。见 [核心架构 SVG](docs/design/教学平台-三维实验室-FlavoRetro-核心开发架构.svg) 和 [REPORT-119](docs/reports/REPORT-119-core-development-diagram.md)。

## 2026-11-20 · TASK-114 R1 全文在线阅读

用户确认已获授权。8766 的 R1 使用同源教学副本显示四页全文，每页底端有教学使用标识。原件指纹保持，线上原文页码、R2/R3 与移动端复测通过。见 [REPORT-114](docs/reports/REPORT-114-r1-fulltext.md)。

## 2026-11-20 · TASK-113 多用户并发供应能力扩容

8766/8769/80 入口并发卡顿根因已修复：后端 accept backlog 5→128、HTTP/1.1 keepalive、静态分级缓存（哈希资产 immutable＋边缘 nginx 缓存，其余 no-cache/304，API 仍 no-store）、内容 JSON 内存缓存，并修复 keepalive 跨静态根污染缺陷。8767 门户后端由 nohup 改为 systemd --user 常驻（flavoglycolab-portal.service，Restart=always，kill -9 实测自动恢复）。本机基准：32/64/128 并发 p95 由 ~1.05–1.28 s 降至 43–47 ms，0 错误，吞吐 13.5k–66.6k rps；浏览器 reload 仅 index 304、哈希资产零重下。安全拒绝面、CSP、/retro/ 反代、导师 slots=2 与限速均未变；npm test 176/179 与 Python 测试失败集合均与既有基线一致。边缘配置备份 /home/ljx/flc-proxy/default.conf.bak-task113。三门状态不变。见 [REPORT-113](docs/reports/REPORT-113-serving-capacity.md)。

## 2026-11-20 · TASK-112 R1 在线阅读器与教学导读

8766 R1 使用与 R3 相同的 PDF 阅读器显示两页原创教学导读，定位按钮分别映射导读页和原文页。R1 全文保持私有归档，原文接口未公开。R1、R2、R3 线上阅读回归通过。见 [REPORT-112](docs/reports/REPORT-112-r1-reader-teaching-guide.md)。

## 2026-11-20 · TASK-111 在线文献引导与教师阅览

8766 上线按实验前后引导的记录本和末页教师阅览。两篇化学文献原件已归档，R2 原文可在线读，R1 显示导读与出版方原文入口。原件匿名全文发布权限尚待核实。在线浏览器与 3D 测试通过。见 [REPORT-111](docs/reports/REPORT-111-guided-notebook-teacher-view.md)。

## 2026-11-20 · TASK-110 现行实验记录本审阅版

8766 现行记录本接入五篇阅读笔记、每轮报告、可用证据题目和提交快照。两篇化学 PDF 可在浏览器内导入保存，教师评阅通过报告包交接。基础评分覆盖当前可核验项。生产构建、在线浏览器及 3D 场景续用通过。见 [REPORT-110](docs/reports/REPORT-110-course-notebook-review.md)。

## 2026-11-20 · TASK-109 旧内核 webview 兼容（手机流量白屏根因修复）

手机流量"无法访问"的客户端根因已定位并修复：16:44 手机钉钉会话（源 10.196.237.165，与 REPORT-106 网关转发客户端同地址段，疑似经网关 SNAT）已取得门户 shell 全 200，但 UWS webview 内核缺 Object.hasOwn/findLast 等运行时 API，渲染期抛错落入"实验内容暂时无法加载"错误页（请求指纹 8 项与删除面模拟逐字一致）；网关公网路径的最终确认仍待手机流量重试。修复：portal/src/compat.js 特征检测垫片（hasOwn/findLast/findLastIndex/at/structuredClone/AbortSignal.timeout/withResolvers）+ main.js 首行引入 + vite build.target=chrome87 + dist 重建；retro iframe 内 FlavoRetro app.js 的同类缺口由 nginx sub_filter 边缘注入内联 shim 兜底（FlavoRetro 源码未动）。全删除面模拟修复后 0 报错、工作台完整渲染；三入口现代浏览器回归 0 报错；npm test 176/179 基线一致。旧内核 PDF worker 不经转译可能降级（另议）。最终手机确认待所有者重试。三门状态不变。见 [REPORT-109](docs/reports/REPORT-109-old-webview-compat.md)。

## 2026-11-20 · TASK-108 8766 入口逆合成可达性修复

8766 入口（校园网直连两网卡与域名校园解析）实验页 view=retro 的逆合成工作台恢复可用。根因：同源 /retro/ 仅由 nginx 反代，而 8766 原由 dev.py 直接监听、无该路由（iframe 404）；引擎本体始终健康。修复为纯运维拓扑：nginx 增加 listen 8766，dev.py 迁至 127.0.0.1:8767（回环），全部入口统一经 nginx 边缘层；未改任何仓库源码与 FlavoRetro。4 入口×5 路径 20/20 200，3 入口浏览器实测 iframe 完整加载、零页面报错，重写无内网残留；npm test 176/179 与既有基线一致。学校网关原仅转发 80/443；2026-11-20 约 16:00 网关管理员（赵云意）通知已开通 8766 转发。16:00:21 nginx 收到 :8766 上来自 10.196.142.2 的 GET / → 200（与 REPORT-106 网关转发客户端同地址段，疑似开通后首测，归因未确证）；16:08–16:10 另有校园网直连客户端经 :8766 完成门户+逆合成+3D 台全链路 200。本机无校外观察点（两网卡 hairpin 均被阻、代理/代抓/tailnet 路径均不可用），公网 :8766 最终浏览器确认待所有者或网关管理员校外实测；25 分钟日志监视已结束，捕捉到 16:44 手机钉钉会话（shell 全 200 后落入 webview 兼容错误页，根因与修复见 TASK-109）。公网 :80 入口行为不变。dev.py 现为 nohup 回环进程，无常驻托管。三门状态不变。见 [REPORT-108](docs/reports/REPORT-108-retro-8766-edge-routing.md)。

## 2026-11-20 · TASK-107 首页标题更改

8766/8769 共用 Vue 门户首页 h1 改为「智能算法驱动的药物逆合成路线设计与虚拟仿真合成实验」，按语义单元分三行显示；portal/dist 已重建并被运行服务直接提供。两入口 × 三视口（1536/900/390）标题逐字一致、无横向溢出、零页面报错；/lab/ 冻结历史参照及其桥接未动，旧版保留旧标题。npm test 176/179，3 项失败与既有基线一致。首页副标题、meta description 与标签标题仍为原黄酮主题，未在本次范围内。公网域名本机不可达，最终公网浏览器确认沿用 TASK-106 待所有者实测；三门状态不变。见 [REPORT-107](docs/reports/REPORT-107-homepage-title.md)。

## 2026-11-20 · TASK-106 FlavoRetro 入口公网同源化

门户经 flc.zju.edu.cn 公网提供（学校网关 210.32.132.45:80 → 本机 nginx → dev.py 8766,所有者指定端口）。首页与课程页 FlavoRetro 入口改为同源 /retro/,由 nginx 反代 127.0.0.1:8877 并在边缘层重写其绝对路径与两处写死回跳端口;FlavoRetro 源码未动。域名实测 /retro/ 页面、API、分子图像全链路 200,JS 无内网地址/端口残留。npm test 176/179,3 项失败为先前已存在的过时 case.html 断言,与本改动无关。公网浏览器端最终确认待所有者手机流量实测;HTTPS 未配置。三门状态不变。见 [REPORT-106](docs/reports/REPORT-106-retro-public-same-origin.md)。

## 2026-11-20 · TASK-105 现行课程实验记录本

8766 的实验页和三维台右下角共用实验记录本，保留原标签、PDF 阅读和报告目录布局。报告关联现行实验及跨路线比较，旧入口转往现行页面。同源历史档案可原样导出，8769 本机记录与 8766 独立。见 [REPORT-105](docs/reports/REPORT-105-current-course-notebook.md)。

## 2026-11-19 · TASK-103 3D 画布与悬浮控件

8769 的 3D 画布覆盖整个浏览器视口。左侧学习进展、左下设置、右下文献及导师悬浮于画布上方。操作提示和器材认识使用实际布局边距。桌面、手机与矮屏在线 18/18，course-5 目录指纹一致。 见 [REPORT-103](docs/reports/REPORT-103-full-viewport-3d-bench.md)。

## 2026-11-19 · TASK-104 首页内容常显与主面板对齐

8769 首页常显来源与研究背景、分子解读、来源链接和 SMILES。首页隐藏学习进展和底部工具，左右内容边界与 `#/intro/1` 的主面板对齐。七视口和 12 种侧栏状态线上验证通过。见 [REPORT-104](docs/reports/REPORT-104-cover-inline-content.md)。

## 2026-11-19 · TASK-100 统一课程与三维实验台界面已上线

8769 三幕引导、FlavoRetro、实验任务与准备及 3D 台共用「学习进展」、设置、文献和 AI 导师。3D 配液区、反应区、分析区与保存返回由左侧进展触发，沿用原场景交互。桌面与手机在线 35 项及一份更新前操作存档续接通过，课程目录指纹一致。导师面板可用，模型服务显示未配置。见 [REPORT-100](docs/reports/REPORT-100-unified-course-shell.md)。

## 2026-11-19 · TASK-098 逆合成进入学习主线

8769 的“开始学习”从结构和合成难点进入 FlavoRetro，再进入含四条主路线及工程菌拓展的路线总览。难点、候选与五篇文献转为虚拟实验的关系已在相关页面说明。桌面和手机实测初次引导、往返、刷新、五篇候选和实验准备通过。见 [REPORT-098](docs/reports/REPORT-098-retrosynthesis-in-learning-journey.md)。

## 2026-11-19 · TASK-097 五文献逆合成演练

8769 首页和实验任务页可进入异槲皮苷逆合成演练，课程页嵌入 FlavoRetro 原工作台。五篇文献按既有评分排序并逐项交接到四条主路线和 R3 工程菌拓展的标准实验准备。桌面和手机各验证五个交接，五套现有三维实验台启动通过。当前 A9 目录及运行文件的科学内容未因本次入口变更而更新。见 [REPORT-097](docs/reports/REPORT-097-flavoretro-course-entry.md)。

## 2026-11-19：TASK-096 A9 三区域器材认识已更新

8769在A7基线上增加配液区/反应区/分析区只读器材认识；复用现有模型并按路线展示清单、名称、用途、本实验用法与要点，可点模型/标签、转动观察、翻页并返回当前操作。五路线共147条分路线条目（含跨路线重复），已有模型全部可达。化学试剂分项展示，补工作站、独立滤器、进样瓶和分离/氢解相关设备的展示；TLC展开/显色与完整冻干尚未实体化，单酶水解分析区明确标注。

隔离18项区域/视口检查、8项交互恢复检查和547/547单元通过；线上无替换资源冒烟与精确SHA通过。浏览不写实验状态；动作中请求待当前动作结束，检查自动演示在动作边界暂停。course-5/workflow14/R1修订2和门户根入口保持A7；未恢复A8。台账仍9/55关闭、整体In Progress。该功能不等于完整SOP、全部模型或全量穿模验收；备份/版本与边界见REPORT-096。

## 2026-11-18：按用户要求撤回A8，恢复A7

8769当前运行A7，course-5/workflow14/R1修订2；A8加样弹窗已撤下。源与运行文件按A8前精确SHA恢复，A8候选、测试和回退前备份留存。未清空浏览器实验记录；A8新建course-6会话未降版转换，不声明A7可续用新版会话。整体仍9/55严格关闭、In Progress。回退记录见REPORT-096及temp/task-096/rollback-a8-to-a7.json。

## 2026-11-18：TASK-096 A7化学法主线已更新

8769已更新A7，原55项台账仍9项严格关闭，整体进行中。R1补分项加样、三处分离/浓缩、独立去乙酰、气球氢解、湿钯过滤/专用含水废物、MS/NMR独立制样。未披露条件明确未知或独立教学设置，不冒称完整专业SOP。五标准717次普通鼠标操作通过（R1 209、R2 63、双酶129、单酶214、工程菌102），镜头采样0报警；3D544/544、门户179/179、版本桥3/3、关键词7/7。线上R1恢复91次、新建保护段14次及两比较复用/保存/刷新通过。course-5/workflow14/R1修订2，旧记录保留，旧R1不自动抵新增操作。其他路线配方未改，次要探究、全面模型和恢复边界继续。精确版本、来源和备份见REPORT-096。


## 2026-11-18：TASK-096 A至A6已更新，持续执行

8769已更新A至A6，9/55关闭（初始54项加复测新增F55），整体未完成。3D最新526/526；五标准548、三探究230及56专项操作通过，镜头采样0报警，不等于全部连续几何证明。A5补盖子落点/路径、共同处理后的取景、核磁取景、过滤倒液镜头空间及关键词DOM循环；A6补Vue与/lab历史工具进入当前五路线/两比较的衔接，74入口在空白/非空笔记QA存档下各通过，桌面/手机模态框4项及线上R3全视口入口通过。旧完成状态、作答与原编号保留；179门户、7关键词DOM通过。/lab三篇阅读笔记预填/人工文字/有意清空和刷新通过，F49全部开放作答仍待完整验收。R1核心操作、H2、R4前处理/TLC及其他边界继续；H2仍隔离未发布。见[REPORT-096](docs/reports/REPORT-096-five-route-defect-repair.md)与唯一台账。

## 2026-11-17：TASK-096 全部缺陷修复章程已建档

用户 human_direct 要求制定章程并覆盖五路线全部缺陷。已建立 [TASK-096](docs/tasks/TASK-096-five-route-defect-repair.md)、54 项结构化工作台账及两轮只读审计基线；原审计 35 个编号全部覆盖。建档时关闭 0 项、未开始业务修复；该段为初始基线，当前状态见上文。P0 为 R1 核磁关盖动画异常及酸水解配平管归位阻断；其余镜头、动画、几何、五路线操作、编号、证据解释、开放作答与回归均纳入。见 [REPORT-096](docs/reports/REPORT-096-five-route-defect-repair.md)。TASK-095 的已实现功能与下列限制继续有效；本次建档不代表修复完成。


截至 2026-11-16，TASK-095 部分完成：已按用户指定总体路线图更新现有 8769 项目的首页、知识引导、任务、全屏三维实验和结果比较。R1 完整专业 SOP、氢解实体动画及全部模型穷举穿模验收仍未完成，不能据本轮界面验收声称已补齐。

- 当时的验收入口为 **http://10.70.160.64:8769/**，使用当时的 Vue 工作目录。保留原项目名、首页球棍分子和原三幕页面风格。
- 首页去重；三幕引导接入四主一拓展可点击路线图。活动编号为 R1 化学糖基化、R2 化学水解、R3 双酶糖基化、R3 拓展工程菌、R4 单酶水解。Niu 2024 工程菌为枯草芽孢杆菌。
- 主探究：R1/R3 加糖比较、R2/R4 去糖比较。按任务选择相关实验，不要求五条都做；工程菌与路线内条件探究选做。逆向分子设计尚未接入，只保留缺口。
- 三维默认填满视口，支持浏览器全屏与退出；按需原理不会重建场景。修复共同准备反复定位、部分窗口适配、烧瓶标签及微量管/大管的管架适配，加入高温装置示意和通风橱板件镜头避障。
- R1 当前活动标准任务为 `r1-a-map-standard` / `scheme-2002`，按指定图和 Bouktaib 2002 独立组织。未公开用量与时长保留缺失，不把 2011 的 10 min、投料和收率拼入。旧 2011 标准和保护策略数据保留存档；区域选择性在结构判读和化学/酶法比较中体现。
- 目录 course-4 兼容 course-3 已存在任务，读取时保留原计划版本、来源和数值；旧 R1 不自动成为新图示标准的完成依据。单次计划、进度、结果沿用 protocol 3 与浏览器本地记录；未实现服务器或跨设备保存。
- 本轮验证：流程/来源/兼容/管架合同 16/16；三维单元 500/500；适用门户历史状态 129/129；五标准、两比较与移动端 9 项浏览器里程碑；三项多组探究及 R4 时间序列复用 4 项；普通动画模式的共同加样与样品持续性专项通过。
- 原目录 23/23 任务的条件、读数、来源、方法与取样元数据保持一致，新增 1 项图示 R1。改前源码备份和日志在 `temp/task-095/`。
- 本轮未修改独立 5177 或私有服务配置；未暂存、提交、推送；不提升科学审定或公众教学发布状态。

本轮实际改动、验证与尚未完成项见 [REPORT-095](docs/reports/REPORT-095-route-map-immersive-refinement.md)，决定见 [ADR-0018](docs/adr/0018-owner-route-map-and-source-profiles.md)。前一版连续流程基线见 REPORT-094，旧模块迁移见 REPORT-093、REPORT-090。
