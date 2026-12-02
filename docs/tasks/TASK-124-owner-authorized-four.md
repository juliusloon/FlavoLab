# TASK-124：所有者最高授权四项（证据冷归档、词典图片外置、3D 画质自适应、门户懒加载与 3Dmol 复用）

## 合同元数据
- 任务ID：TASK-124
- 状态：Approved（human_direct，最高授权）
- 基线分支：codex/vue-integration（仓库无提交）
- 基线提交：无
- 授权来源：human_direct（所有者 2026-11-21 对 REPORT-121 遗留四项明确批示：“你调研后直接解决。你具有最高权限”）
- 人工负责人：所有者（ljx）
- 执行者：Kimi Code agent（含并行实施子代理）
- 修改预算（逐路径允许清单）：
  - `/home/ljx/FlavoGlycoLab-archive/`（新增：temp 证据冷归档库，仓库外、不入 Git）
  - `temp/task-095~119`（归档后原件移除，留指针 README；**活跃任务 temp/task-120~124 与并行会话正在使用的目录不动**）
  - `temp/ARCHIVED.md`（新增：归档索引与恢复方法）
  - `portal/node_modules/.vite`（可再生缓存清理）
  - `portal/legacy/student/flavo-keyword-tips.js`＋`portal/legacy/student/assets/keyword-tips/`（图片外置，字节级解码一致；所有者已批准触及冻结字节）
  - `portal/src/**`（懒加载架构与 3Dmol 复用；pageHost/engine/pages/components 热区，所有者已批准；编辑前后核对基线防并行冲突）
  - `portal/vite.config.js`、`portal/dist`（如需配置与重建）
  - `platforms/lab3d-source/src/student/immersiveScene.ts`、`renderQuality.ts` 接线、`platforms/lab3d-source/dist`（透射分辨率＋自适应画质；所有者已批准近似视觉变化，须截图验收记录差异）
  - `tests/`、`portal/tests/`（守卫同步；过期 keyword-tips.browser.mjs 可同步至 v1.8 行为）
  - `docs/tasks/TASK-124-*.md`、`docs/reports/REPORT-124-*.md`、`STATE.md`、`docs/operations/lan-site.md`、`temp/task-124/`
- 关联ADR：归档与懒加载若成长期架构补 ADR（本报告先记录决定）

## 目标
1. temp/ ~950M 证据冷归档：可恢复（tar＋SHA256 manifest＋完整性验证）、原路径留指针、REPORT 引用可经索引追溯；活跃任务与禁动项不归档。
2. 词典 262KB base64 图片外置：JS chunk 204KB gz → ~20KB gz 量级；卡片渲染像素级不变；图片字节解码一致。
3. lab3d 透射 FBO 降分辨率（transmissionResolutionScale=0.5，旧台 renderQuality.ts:8 先例）＋自适应 pixelRatio 接入 immersive 循环（renderQuality.ts:14-29 先例）：弱 GPU 客户端帧率改善；正常机器视觉差异最小化并截图记录。
4. 门户页面/对话框懒加载（关键路径 gz −24% 潜力）＋3Dmol viewer 同分子复用（消除 home↔intro 295–404ms 重建阻塞）：功能与视觉不变，pageHost 同步契约与后渲染钩子语义保留。

## 背景与已核实事实
- 调研（TASK-120 六路）：词典 chunk 261,888B 为 3 张内嵌图片，真实 JS ~22KB；pageHost.js:5 eager glob 14 页；App.vue eager 引入 CourseNotebookDialog(59KB)/TeacherReport(17KB)；engine.js:255-265 后渲染钩子、:86/:995-1012 启动即查询对话框 DOM；molecule-viewer.js:18-38 已有 createDisposableViewer。
- lab3d：immersiveScene 未设 transmissionResolutionScale（旧台 0.5 已上线）；自适应降档仅接旧 scene.ts:655；281 draw/帧中 132 为透射预通道。
- temp/task-096 981M（qa 598M 截图＋stage/备份）；handoff 49M×4 字节级相同副本（主本 platforms/lab3d-source/handoff 保留）；REPORT-096/STATE 明文留存 rollback/before 证据——归档＝留存形式变更，非删除，须可恢复。
- 并行会话：engine.js/pageHost.js 自 2026-11-20 00:07 未再改动（本任务窗口）；最新 TASK-123；重建门户须 emptyOutDir:false＋postbuild 预压缩（TASK-120/121 既定）。
- 词典文件为 IIFE 经典脚本（零依赖单文件设计），仅 Vue main.js 动态 import 使用；/lab/ 壳页不加载它。

## 范围
### 允许项
- 上述清单；归档库建在仓库外同盘；tar.zst（无 zstd 则 tar.gz）；归档前逐目录 SHA manifest、归档后 tar 完整性校验＋抽样解包比对，再移除原件。
- 门户与 lab3d 重建（保留旧哈希、postbuild 预压缩）；nginx 不改。
### 禁止项
- 不删除任何证据（归档必须可恢复且验证后才移原件）；不动 temp/task-120~124 与并行活跃目录；不动 data/raw|private、其它工作区、FlavoRetro/Strata。
- 不改守卫/slots/限速/提示词；不改词典扫描标记/悬浮卡行为与加载时机（main.js 引入点不动）。
- lab3d 不得停常动动画（sourceMarker 脉冲等）；降帧不做（仅透射分辨率＋自适应 pixelRatio）。
- 懒加载不得破坏 pageHost 跨更新实例保持语义（key 策略）与后渲染钩子时序。
### 涉及目录及文件职责
| 目录职责 | 文件 | 拟改动 |
| --- | --- | --- |
| 证据归档 | /home/ljx/FlavoGlycoLab-archive/、temp/ARCHIVED.md | 冷归档库＋索引 |
| 冻结 legacy（已批准） | flavo-keyword-tips.js、assets/keyword-tips/ | 图片外置 |
| Vue 门户 | portal/src（pageHost/engine/pages/components）、vite.config.js | 懒加载＋viewer 复用 |
| 三维台 | immersiveScene.ts、renderQuality 接线 | 画质自适应 |

## 非目标
- GLB/内容 JSON 边缘缓存策略、worker 收敛（已不需要）、公网 WAN 复测。

## 必须执行的操作
1. 三路并行实施（门户／lab3d／归档），门户路内部先词典后架构、收尾统一重建。
2. 全量回归：npm test 176/179 基线、Python 失败集合不高于基线、lab3d 547/547、course-catalog 指纹一致、浏览器全路由＋记录本＋PDF＋关键词＋3D 交互零报错、截图对比（词典卡片像素级；lab3d 差异记录）。
3. REPORT-124 与 STATE/lan-site 更新；归档恢复方法写入 ARCHIVED.md。

## 验收标准
- [ ] 归档：manifest SHA 全量、tar 完整性校验通过、抽样解包字节一致；原路径指针可追溯；temp 体积下降 ≥900M；活跃目录未动。
- [ ] 词典：chunk gz ≤30KB；3 张图片解码字节与原 base64 一致；卡片截图像素级一致；关键词回归 11/11；冷加载不再随 JS 下载图片。
- [ ] lab3d：透射 FBO 像素成本下降（draw/分辨率实证）；自适应降档接线；547/547；目录指纹一致；可见动画不冻结；截图差异如实记录。
- [ ] 门户：关键路径 gz 下降（量化）；home↔intro 切换长任务显著下降（量化）；全路由/记录本/PDF/评分/关键词功能回归通过；视觉截图一致。
- [ ] 三门状态不变；无证据丢失。

## 验证
    # 各子代理自带脚本（temp/task-124/），主代理汇总复跑关键项
    npm test；FLAVOGLYCOLAB_TEST_RESEARCH=0 python3 -m unittest discover -s tests
    du -sh temp；sha256sum -c 归档 manifest（抽样）

## 停止条件
- 归档完整性校验失败：不得移除原件，报告。
- 功能回归（路由/记录本/评分/关键词/3D 交互）任何破坏：回滚对应改动。
- 并行会话冲突（基线 SHA 不符）：停止该文件，报告。
- course-catalog 指纹变化：停止 lab3d 发布。

## 报告要求
生成 docs/reports/REPORT-124-owner-authorized-four.md，更新 STATE.md 与 lan-site.md。不自动执行下一 TASK。
