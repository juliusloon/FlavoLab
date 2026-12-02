# REPORT-120：流畅度与负载能力第二轮修复

## 对应任务
- TASK文件：docs/tasks/TASK-120-performance-round2.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration（仓库无提交）
- 结果提交：pending（未执行 git commit）
- 授权来源：human_direct（所有者 2026-11-20：提升流畅度/响应/负载能力，可优化架构/代码/仓库精简，但不改前端视觉和功能）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 冻结 legacy 共享模块（Vue 引入，/lab/ 壳页不加载） | portal/legacy/student/flavo-keyword-tips.js:354-379 | MutationObserver 自激修复：批处理前 takeRecords 收取真实记录→disconnect→原处理逻辑逐行不动→takeRecords 丢弃自生记录→observe 恢复。图片 base64 字节、扫描标记、悬浮卡、事件委托未动 |
| Vue 壳层/内容服务 | portal/src/App.vue:16-26、portal/src/services/content.js:3-6 | loadContent 与 engine import 改 Promise.all 并行；两个 JSON fetch 并行；startLab 时序、错误文案与校验顺序不变 |
| 构建配置 | portal/vite.config.js | manualChunks：vue/@vue → vue chunk（73.7KB，跨构建哈希稳定）；emptyOutDir:false（留存政策，防再次清空旧资产） |
| 构建配置 | platforms/lab3d-source/vite.config.ts | manualChunks：three → three-vendor；emptyOutDir:false |
| 门户产物 | portal/dist | 重建（index-DOFOlKPi.js/vue-eg8B_-_d.js/engine-C8w9WDei.js/flavo-keyword-tips-DhqcqBQG.js）；被默认清空误删的旧哈希已从证据目录恢复 61 个 |
| 本项目服务代码 | scripts/serve_lab.py | ①client_rate_key helper：回环 peer 信任 X-Real-IP（ipaddress 校验、≤45 字符、非法回退 peer），五处限速键与 eval_inflight 改用；②serve_paper no-cache＋Last-Modified＋IMS→304（SHA 门之后）；③read_config 走 mtime 缓存；④STUDENT/portal/lab3d 根路径模块级预解析 |
| 工程守卫 | tests/test_lab_server.py | PDF 缓存断言同步；新增 5 项回归（PDF 304/SHA 门、helper 信任面、chat/evaluate 分桶、配置缓存语义） |
| 三维台（TASK-096 登记资产） | platforms/lab3d-source/src/student/immersiveScene.ts | 可见性暂停：sceneNow() 冻结隐藏期动画时钟（31 处时间源替换）、setAnimationLoop 隐藏即返回（零 draw）、resize 隐藏门（修复基线隐藏→相机 NaN 隐患）、dispose 清理监听。材质/几何/光照未动；zoneExplorer.ts 未触碰 |
| 三维台产物 | platforms/lab3d-source/dist | scripts/build_lab3d.py 重建；course-catalog.json SHA 逐字一致（d1a6745e…72d96ad）；被清空的 23 个旧哈希已逐字节恢复 |
| 站点边缘 | /home/ljx/flc-proxy/default.conf:34 | gzip_types 追加 model/gltf-binary（唯一改动行；备份 default.conf.bak-task120；保留 TASK-117 全部改动） |
| 验证工件 | temp/task-120/{portal-frontend,backend,lab3d,edge-gzip}/ | 测量脚本、前后对照、截图、基线备份、在线验证结果 |

## 实际操作与观察
1. 六路只读调研（playwright/CDP/并发实测）定位根因，详见 TASK-120 背景；四路 coder 子代理并行实施，各自带验证。
2. 自激循环 A/B 实锤与修复效果：修复前 /#/papers 停留 12s 批记录 6,266,880 条、逐批翻倍、最长长任务 5085ms、悬停超时；修复后 0 批/0 条/0 长任务，7 关键词全部标记，悬停出卡正常。
3. 限速分桶在线验证：A 桶 12 个 evidence_guard 请求全 200、第 13 个 429；B 桶同时真实 chat 200 mode=model；无头请求落回 peer 桶。课堂共享桶问题消除（网关 SNAT 聚合情形仍会部分聚合，见遗留）。
4. 启动并行：engine 与两个 JSON 同时发起（41.1ms vs 40.7/40.8ms，串行 gap 消除）；首页截图像素级一致（0 差异）。
5. lab3d 隐藏暂停：顶层可见 60fps draw 数与基线逐字相同；iframe display:none 后 draws=0（基线 39480/2s），恢复续渲；嵌套拓扑（BenchPage 真实结构）同样生效；可见空闲帧截图 0/1,296,000 像素差异；547/547 三维测试通过。附带消除基线隐患：隐藏时 ResizeObserver 0×0 → camera.aspect=0 → NaN 永久损坏视图。
6. GLB 压缩：三件合计 873792→237866 字节（-72.8%），gunzip 后 SHA 与原件逐字一致。实际路径为 /lab3d/models/（非 assets/models/），不落入哈希缓存 map。
7. PDF 304：3 篇原件边缘/直连 GET 200 字节不变（153626/712382/4608260），重复 IMS GET/HEAD→304 零字节；SHA 门失败仍 503。
8. 构建清空事故两起（portal 与 lab3d 各一）：vite 默认 emptyOutDir 清掉旧哈希，违背 REPORT-096 留存政策；子代理已从证据/备份恢复 61＋23 个；主代理收尾在两个 vite 配置显式 emptyOutDir:false 防复发。portal 有 4 个旧文件无本地备份不可恢复（engine-BCVwXSTo.js、engine-Wal-EQgH.css、flavo-keyword-tips-BDWkLjsv.js、index-B43JohRI.css），仅影响仍缓存极旧 index.html 的客户端。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| 自激 A/B（temp/task-120/portal-frontend/measure.mjs） | 修复前 6.27M 记录/5085ms 最长任务 → 修复后 0/0；关键词回归 11/11 |
| resource timing 并行实证 | engine 与两 JSON 同刻发起（gap −20.6ms→重叠） |
| 门户路由/h1/截图 | /、intro/1、intro/2、experiments、papers、records h1 逐字一致；首页截图 0 像素差；零页面报错 |
| npm test（根目录） | 176/179，失败集合与基线相同（#12/#17/#18 既有） |
| tests.test_lab_server | 58 项，2 失败均在既有基线内；新增 5 项全过 |
| Python 全量 unittest | 105 项 7 失败 3 跳过，失败集合与 temp/task-113 基线完全一致，无新增 |
| 后端在线验证（temp/task-120/backend/verify-live-results.json） | 35/35：分桶/PDF 304/安全面/静态入口 |
| lab3d npm test | 547/547（改动前后相同） |
| lab3d 隐藏暂停 draw 计数＋截图 | 可见 60fps 不变；隐藏 draws=0；恢复 0 像素差；course-catalog SHA 一致 |
| GLB gzip（temp/task-120/edge-gzip/） | -72.8% 传输；解压 SHA 与原件一致；边缘回归（/、lab3d、retro、HIT、304）逐项通过 |
| 主代理汇总复核 | 边缘 / /lab/ /lab3d/ /retro 全 200；最新 index 哈希 HIT；GLB Content-Encoding: gzip；导师 configured/live；两服务 active；浏览器门户+正文页零报错 |

## 与任务合同的偏差
- 两个 vite 配置追加 emptyOutDir:false（合同允许清单内文件的防复发最小改动，依据 REPORT-096 留存政策）。
- portal 4 个旧哈希资产不可恢复（清空事故后果，已如实记录）；lab3d 旧资产全数恢复。
- 停留页用 /#/papers 复现自激（intro/2 对新访客锁页）；intro/2 经公开“开发预览”入口验证可达。
- lab3d 附带修复隐藏 resize→NaN 基线隐患（属“恢复无跳变”必要条件，未改视觉参数）。
- helper 信任面含 ::ffff:127.0.0.1 映射回环（合同的安全超集，8767 仅回环监听）。
- 既有 portal/tests/keyword-tips.browser.mjs 基线即过期失败（等待 1.2 版本而冻结文件为 1.8），非本次引入；改编回归在 temp/task-120/portal-frontend/keyword-regression.mjs。

## 数据、许可与审核门
- research_evaluation：不变。
- teaching_case_review：不变。守卫/提示词/preset/slots=2 未动；关键词与三维视觉逐像素/逐帧验证不变。
- public_teaching_release：不变。限速键修复恢复的是“每来源 IP”既定语义，非放宽；信任面仍限回环 peer＋nginx 覆盖头。

## 已发现但未改的问题（下一轮候选）
- 边缘大资产每请求现 gzip：5 个 worker 饱和、大资产 ~1.1k rps 封顶。方案：构建期 .gz 预压缩＋gzip_static 直供（需容器挂载 dist 与主配置）或 serve_lab 预压缩流式供应；worker_processes 96→8 收敛（需容器重建）。
- 内容 JSON 无边缘缓存（每次进页 2×~150KB 走 Python）；短 TTL 缓存与并行开发 freshness 冲突，需协调 purge 机制。
- 页面级懒加载（关键路径 gz −24%）受 pageHost 同步契约阻碍，且为并行功能热区，待 TASK-116/117 类工作合入后立项。
- keyword-tips 262KB base64 图片外置（每次冷加载 −190KB gz）：触及冻结 legacy 字节，需所有者单独批准。
- 3Dmol viewer home↔intro 切换销毁重建（295–404ms/次）：engine.js 为并行高冲突文件，需协调。
- lab3d 透射双通道全分辨率＋无自适应降档（弱 GPU 客户端）：transmissionResolutionScale/降帧属近似视觉变化，需截图验收与所有者批准。
- 仓库精简（审计分级清单）：temp/task-096 qa 598M 与 stage 快照 ~170M 冷归档、handoff 冗余副本 147M、portal/public/lab3d 死重 7.7M（publicDir 治本）、旧哈希“发布 7 天后按引用闭包清理”政策——均需所有者确认归档位置与政策变更，不删证据。
- 过期测试 portal/tests/keyword-tips.browser.mjs 待同步 v1.8 冻结行为。
- 网关 SNAT 若聚合学生 IP，X-Real-IP 分桶仅部分缓解（REPORT-108 疑似 SNAT），需真实课堂日志确认。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，无提交，未 push、未运行 CI。
- 并行会话重建门户务必使用 npm run build（配置已 emptyOutDir:false）；若用自定义命令需自带保留策略。
- 回滚：各文件基线备份在 temp/task-120/{backend,lab3d}/；边缘备份 default.conf.bak-task120；前端回滚需重建（旧 chunk 大部分仍在 dist）。
- 本机测量不代表弱客户端/公网 WAN；自激修复与分桶修复对真实课堂的收益待用户反馈确认。

## 建议的下一TASK
- 仅建议：边缘预压缩＋worker 收敛（容器重建窗口）；内容 JSON 缓存与发布 purge 协同；仓库冷归档与旧资产清理政策；懒加载架构改造。不自动实施。
