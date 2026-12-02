# REPORT-117 完整 FlavoRetro 工作台经 8766 接入

## 对应任务

[TASK-117](../tasks/TASK-117-full-flavoretro-8766.md) 已完成。所有者于 2026-11-20 直接批准。当前 `codex/vue-integration` 分支无 HEAD，工作区尚未提交，本次没有 Git 提交、推送或远端 CI。

## 部署

- [站点边缘配置](../../ops/nginx/flc-proxy.conf)登记 8766、80 和 8769 共用的端口拓扑。`/retro/` 直接反代 FlavoRetro 的 8877 服务。课程 iframe 与可直接打开的独立工作台均使用该路径。
- 加入教材脚本的站内哈希链接适配。对 `teaching-examples.json` 单独处理 SVG 地址，业务 API 仍透传原响应。保留旧 WebView 垫片，并补 `URLSearchParams.size` 的特征检测，以便旧内核保留路线编号等查询参数。
- `nginx -t` 检查候选和实际部署，热重载成功。挂载文件与项目配置逐字节一致，部署配置 SHA-256 为 `8c9cba635ddbe2968a3826b637f70edfd4cea3214e453a715626a6e5aa21a100`。回滚副本位于 `/home/ljx/flc-proxy/default.conf.bak-task117`，步骤见[站点运维](../operations/lan-site.md)。

## 验证

| 检查 | 实测结果 |
| --- | --- |
| 路径故障复现与修复 | 变更前四张示例图均访问门户根目录并返回 404，教材反应详情链接指向 `/#/literature/tools/lessons`。变更后四张 SVG 均在 8766 `/retro/` 下成功渲染，实点教材链接回到工作台文献页。 |
| 端口与上游一致性 | 8766、80、8769 各测 24 条路径，72/72 HTTP 200。覆盖门户、三维入口、工作台、教材及健康接口。所测 FlavoRetro API 与 SVG 响应逐字节对照 8877 一致。 |
| 实时运行与历史 | Chromium 从 8766 课程 iframe 发起一次异槲皮苷实时快速搜索，设置 8 秒搜索时限，HTTP 200，执行来源 `live_aizynthfinder_mcts`，返回 5 条候选。运行 `20261120T131330-d3a8520b60f142068e71219d481b9643` 已通过搜索历史回放。 |
| 课程与独立工作台 | 桌面 1536×960 实测资源列表、研究范围、教材往返和课程演练五条候选的实验准备页。390 像素手机视口从首页选择实验进入课程 iframe，独立工作台可进入教材和文献。移除旧内核缺失 API 的模拟通过，选择第二条路线后保留 `route=2`，门户无横向溢出。通过的工作台交互无脚本错误或资源失败。Chromium 由 Playwright 驱动，当前会话没有 Browser 插件。 |
| 公网 | 公共 DNS 返回 `210.32.132.45`。独立 Check-Host 首轮五条路径各三个探测结果，门户 `/` 3/3、`/ping.html` 3/3、`/retro/` 2/3、`/retro/app.js` 3/3、`/retro/api/health` 3/3 为 HTTP 200，服务器日志确认请求到达 8766。一个探测节点对 `/retro/` 连接超时，单节点复测仍超时。浏览器交互使用校园解析，校外验收为 HTTP 探测。 [公网检测记录](https://check-host.net/check-report/5947b109k58b) |
| 既有回归与访问边界 | `npm test` 为 176/179，三项既有 case/data 断言失败。教材全文预览页面经 8766 返回 404，全文检索无匹配。 |

## 偏差、审核与运行边界

首轮浏览器受本机代理干扰返回 502，关闭代理并指定校园 DNS 结果后完成交互验收。公网多节点 HTTP 探测单独验证学校网关链路。入口接入复用独立 FlavoRetro 运行服务及其部署资产，8877 当前上游为独立临时 systemd 单元，主机重启的上游恢复未验收。

`research_evaluation` 沿用候选计算证据，`teaching_case_review` 沿用历史状态，`public_teaching_release` 无新增验收。本次实时搜索与教学演练分别核验，课程的五文献演练读取已保存的候选，实时搜索新建 MCTS。
