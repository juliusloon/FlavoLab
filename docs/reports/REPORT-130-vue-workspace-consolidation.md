# REPORT-130 Vue 工作区闭合与旧副本退役

## 对应任务

[TASK-130](../tasks/TASK-130-vue-workspace-consolidation.md)已完成。基线是无提交的 `codex/vue-integration`。所有者确认在验收后直接移除四个旧目录，无需另做封存。

## 实际操作

- 以当前路由行为更新 JS、Python 与浏览器守卫，保留同源服务和私有路径检查。ADR 守卫核对连续编号。并发测试在同一 HTTP 连接的下一次请求后检查前次请求清理。
- 旧笔记本评分接受逐字学生引用中与本路线登记同时吻合的时点、计算和口径。错配数字、错配时间、本次实验预测和 AI 数字输出仍拦截。当前课程量规保持原有定义。
- 将 R1 全文教学副本留在部署机。干净检出构建时直接使用教学导读，文献资料页和笔记本共享阅读资源入口。修复了两个化学文献指向未登记全文 API 的链接。
- 研究包和原提供方 SHA 存于 `data/private/research/`，通过既有导入器安装 117 项证据和 4 项派生文件。实际证据和派生位置仍由现行登记维护。
- 冷归档和原清单迁入 `data/private/archives/temp-cold-20261121/`。现行索引及任务目录指针均指向 Vue。校正 TASK-110、TASK-111 和 TASK-116 的索引 SHA。原归档字节与原清单一致。
- 更新本机构建、CI、Vite 开发代理、协作入口和线上运维。由本地 `main` 持有 Vue 源码。首次源码提交为 `fa485df`，干净检出复验的源码提交为 `4b97bde`。三个登记的原始公开 PDF 按精确路径和 SHA 保留在 Git。
- 重新构建门户并重启现行门户后端。退役 8768 和旧 LAN 的两个 systemd 用户单元，直接移除同级的原版、`-integrated`、`-final`、`-archive` 四个目录。

## 验证

| 检查 | 结果 |
| --- | --- |
| 干净 Git 检出，屏蔽其他工作区和外网，以锁定依赖离线重建 | Vue 和 3D 构建通过，R1 教学导读构建并可读取 |
| `python scripts/dev.py check` | Python 115 项，112 通过，3 个可选研究项按配置跳过，0 失败。JS 179/179 |
| `python scripts/dev.py check --profile research` | Python 115/115，0 跳过。JS 179/179。当前 Vue 读取 117 项证据、3,059 条历史候选记录 |
| `npm --prefix platforms/lab3d-source test` | 547/547 |
| `npm run test:browser` | 干净克隆和 8766 均通过桌面和手机首页、课题选择、3D 接收计划、旧入口跳转及文献 PDF 请求 |
| 退役后核查 | 四个旧路径均不存在，8768 无监听。80、8766、8769 根页、8767 健康、3D 页面和目录、FlavoRetro 页面和健康共 8/8 请求返回 200 |
| 数据保全 | 21/21 归档与修订后的索引一致。TASK-110 与 TASK-111 文件级复核分别为 247/247、249/249。评分库 `PRAGMA quick_check` 返回 `ok` |

## 偏差与边界

初查漏计 TASK-116 的 63 位索引值，逐项核验发现后修正。第一次 research 工程回归遇到原有的请求清理时序竞争，修订守卫后从干净检出复验通过。浏览器用 Playwright 执行，当前会话未提供 Browser 插件。

独立 FlavoRetro、Strata 和实际部署配置仍提供现行站点集成。旧站浏览器记录按来源隔离，本轮没有迁移 8768 的浏览器本地记录。Git 主线无外部远端，本轮未推送，未运行托管 CI。研究包、归档、模型配置、评分库及受限原件均在 Git 排除范围。research_evaluation、历史 teaching_case_review 和 public_teaching_release 的批准状态维持原记录。
