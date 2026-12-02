# REPORT-109：旧内核 webview 兼容垫片（手机流量入口白屏修复）

## 合同元数据
- 任务ID：TASK-109（docs/tasks/TASK-109-old-webview-compat.md）
- 授权来源：human_direct（所有者指令链"解決問題→继续排查→流量还是无法访问，本机部署还有哪里没有部署吗？"）
- 基线提交：分支 codex/vue-integration 尚无任何提交（unborn）
- 执行者：Kimi Code agent
- 完成时间：2026-11-20

## 根因链（完整）
1. 网关侧（TASK-108 补记二之后已排除）：16:44 小米手机（浙大钉钉 webview UA，UWS 内核报 Chrome/100）经网关 SNAT 池地址 10.196.237.165、Host flc.zju.edu.cn:8766 取得门户 shell 全 200 → 网络链路已通，"无法访问"不是网络阻断。
2. 客户端侧根因：手机请求指纹仅 8 项（/、index js/css、demo-content、keyword-tips、literature-analysis、engine js/css），无 course-catalog/api/health//retro/*。Playwright 删除面模拟逐项判别复现同指纹与"实验内容暂时无法加载"错误页（engine.js:993-994 catch）：**缺 Object.hasOwn（Chrome 93+）与 Array.findLast/findLastIndex（97+）各自独立致 stall**。命中点：CoursePage.vue:198、pageHost.js:16、courseJourney.js:73/80/86、scoring.js:37、bench/state.js:32、bench/engine.js:17；lab-state.js:83、engine.js:644。UWS 内核实际 API 面老于其 UA 标称。
3. 第二层：门户修好后，retro iframe 内 FlavoRetro app.js 自身亦用 Object.hasOwn(3 处)/Array.at(-1)(2 处)，独立文档不受门户垫片覆盖 → 边缘层注入兜底。
4. 已排除假设：语法缺口（esbuild target=chrome100 通过）、localStorage 阻断（全 guarded，模拟不 stall）、.at/structuredClone/Intl.Segmenter/AbortSignal.timeout 单独删除（启动路径不 stall）。

## 实际改动
1. portal/src/compat.js（新增）：特征检测垫片 Object.hasOwn、Array.findLast/findLastIndex、Array/String.at、structuredClone（JSON 回退，仅纯数据状态）、AbortSignal.timeout、Promise.withResolvers；仅缺失时 defineProperty 定义，现代浏览器零行为变化。
2. portal/src/main.js：首行 import './compat.js'。
3. portal/vite.config.js：build.target='chrome87'（语法降级兜更老内核）。
4. portal/dist 重建：index-Od2Yv_zN.js / engine-BCVwXSTo.js 等新哈希。
5. /home/ljx/flc-proxy/default.conf（仓库外）：/retro/ 增加 sub_filter 注入规则，在 `<script src="/app.js" defer>` 前插入内联 shim（hasOwn/at/findLast），替换输出直接写已重写的 `/retro/app.js` 标签。FlavoRetro 源码未动。
   - 运维语义记录：nginx sub_filter 替换输出不再被后续规则重扫；匹配在输入流上按位置竞争，故注入规则的替换必须自带最终形态标签；配置中保留 /app.js 与 /retro/app.js 两种匹配形态以兼容规则次序。

## 验证分母与结果
- 全删除面模拟（hasOwn/findLast/findLastIndex/at×2/structuredClone/AbortSignal.timeout/withResolvers/toSorted/toReversed/toSpliced 全删）：修复前 STALL（8 请求+错误页，与手机指纹逐字一致）；修复后 **0 pageerror、iframe=1、工作台完整渲染、/api/health 恢复请求**。
- 现代浏览器三入口回归（10.70.160.64:8766、flc.zju.edu.cn:8766、127.0.0.1:80，temp/task-108 脚本）：iframe 全加载、API 200、0 页面报错。
- npm test 176/179，3 项失败为既有基线（case/data 页过时断言）。
- 8766/80 入口新哈希资产 200；/retro/ HTML 注入计数 1、app.js 标签为 /retro/app.js（无重复注入、无未重写标签）。
- 最终手机客户端确认待所有者手机钉钉重试原 URL。

## 偏差与未解决问题
- pdf.worker.min.js 为独立 worker 资产、不经 vite 转译：旧内核下 PDF 阅读器可能降级（启动与 retro 不受影响）；如需旧内核 PDF 全功能另立 TASK。
- structuredClone 回退为 JSON 克隆，仅覆盖本项目纯数据状态；含 Date/Map 的对象不在回退语义内（当前调用点均为纯数据）。
- UWS 内核精确版本未知；垫片按特征检测兜底，不做 UA sniffing。
- 抓包诊断路径（TASK-108 补记二 bash-3hl4bzmr）容器挂载失败未产出，已废弃；根因由删除面模拟定位，不影响结论。
- 三门状态不变；不声称 public_teaching_release 验收通过。

## 回滚方式
移除 main.js 首行 import 与 compat.js、恢复 vite build.target 默认、重建 dist；删除 nginx 两条注入 sub_filter 并 reload。