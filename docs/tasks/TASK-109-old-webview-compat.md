# TASK-109：旧内核 webview 兼容垫片（手机流量入口白屏修复）

## 合同元数据
- 任务ID：TASK-109
- 状态：Done（见 REPORT-109；最终手机客户端确认待所有者重试）
- 基线分支：codex/vue-integration（unborn，无 HEAD）
- 授权来源：human_direct（所有者 ljx 2026-11-20 对话指令链："解決問題"→"继续排查"→"流量还是无法访问，本机部署还有哪里没有部署吗？"；本任务为该指令链下定位到的客户端兼容根因修复）
- 人工负责人：ljx
- 执行者：Kimi Code agent
- 修改预算（逐路径允许清单）：
  - portal/src/compat.js（新增）
  - portal/src/main.js（首行引入 compat）
  - portal/vite.config.js（build.target 降低）
  - portal/dist/**（仅 npm run build 产物）
  - docs/reports/REPORT-109-old-webview-compat.md、STATE.md
- 关联ADR：无（兼容决定记录于 REPORT）

## 目标
手机流量经学校网关（SNAT 已验证可达）打开门户时，钉钉 webview（UWS 内核，UA 报 Chrome/100 但实测缺 Chrome 93/97 运行时 API）不再落入"实验内容暂时无法加载"错误页；retro 视图 iframe 与全链路在旧内核表面下可渲染。

## 背景与已核实事实
- 网关侧已通：16:44 小米手机（浙大钉钉 UA）源 10.196.237.165（网关 SNAT 池，与 REPORT-106 外部客户端同段）经 Host flc.zju.edu.cn:8766 取得门户 shell 全 200；网络不再是阻断点。
- 手机请求指纹仅 8 项（shell+content+glossary+engine），无 /lab3d/course-catalog.json、/api/health、/retro/*：startLab 的 try/catch（engine.js:993-994）捕获渲染期异常后显示错误页。
- Playwright 删除面模拟逐项判别：删 Object.hasOwn → STALL（指纹 8 项逐字一致）；删 Array.findLast/findLastIndex → STALL；删 .at/structuredClone/Intl.Segmenter/AbortSignal.timeout 等 → 启动路径不 stall（但 .at/structuredClone 在其它视图仍会被旧内核命中）。
- 命中点：CoursePage.vue:198、pageHost.js:16、courseJourney.js:73/80/86、scoring.js:37、bench/state.js:32、bench/engine.js:17（Object.hasOwn）；lab-state.js:83、engine.js:644（findLast）。
- esbuild target=chrome100 语法检查通过 → 非语法缺口；vite 未设 build.target（默认 baseline-widely-available ≈ chrome107）。
- 存储全 guarded（lab-state.js:114/122/123/141），阻断 localStorage 不致 stall，排除存储假设。

## 范围
### 允许项
- 新增特征检测垫片：Object.hasOwn、Array.prototype.findLast/findLastIndex、Array/String.prototype.at、structuredClone（JSON 回退）、AbortSignal.timeout、Promise.withResolvers；仅缺失时定义，现代浏览器零行为变化。
- vite build.target 降至 chrome87（语法降级，覆盖更老内核的类静态块等）。
- portal 重新构建。
### 禁止项
- 不改各业务文件中的 API 调用点（垫片统一兜底，避免散改）。
- 不改 FlavoRetro、serve_lab.py、nginx、科学内容、数据、许可登记。
- 不声称 public_teaching_release 门通过；三门状态不变。
### 非目标
- pdf.worker.min.js 为独立 worker 资产不经 vite 转译，旧内核下 PDF 阅读器可能降级（启动与 retro 不受影响）；钉钉内核精确版本未知，垫片按特征检测兜底而非按 UA  sniffing。

## 必须执行的操作
1. 新增 portal/src/compat.js 并在 main.js 首行引入。
2. vite.config.js build.target='chrome87'；npm run build。
3. 验证：全删除面模拟（hasOwn/findLast/at/structuredClone/AbortSignal.timeout/withResolvers）下 retro 全链路渲染（请求数 ≥15 且含 /retro/）；正常浏览器三入口回归（temp/task-108 脚本）；npm test 与既有基线一致；8766/80 入口新哈希资产 200。
4. 所有者手机钉钉重试原 URL 确认（最终客户端确认待所有者）。

## 验收标准
- [x] 全删除面模拟下不再出现"实验内容暂时无法加载"，retro iframe 加载。
- [x] 现代浏览器行为回归不变；npm test 基线一致。
- [x] 三门状态不变。

## 停止条件
- 垫片引入后现代浏览器回归失败 → 回滚垫片与 target，报告。
- 构建失败 → 停止，不降级绕过。

## 报告要求
生成 docs/reports/REPORT-109-old-webview-compat.md，更新 STATE.md。不自动执行下一 TASK。