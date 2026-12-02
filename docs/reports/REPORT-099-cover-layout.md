# REPORT-099 优化 8769 封面布局

## 对应任务

- 任务为 [TASK-099](../tasks/TASK-099-cover-layout.md)，状态 Completed，授权来源 human_direct。
- 基线为 8769 的 TASK-098 构建及 `codex/vue-integration` 无 HEAD 工作树。结果未提交、未推送，未运行远程 CI。

## 实际改动

| 文件 | 改动 |
| --- | --- |
| `portal/src/components/home/HomeHero.vue` | 以网格排列左上标题和说明、左中操作、左下学习路线、右侧分子卡。加大分子画布，默认折叠详细解读和来源。窄屏依次显示介绍、分子卡、学习路线。 |
| `portal/src/components/home/HomeJourney.vue` | 四步学习路线复用项目线条图标，保留逆合成快捷入口。有最近实验时，补充独立的任务列表入口。 |
| `portal/src/pages/HomePage.vue` | 用同一次读取得到完成数和最近实验。空白会话显示“选择实验”，有记录时显示“继续实验”。首页说明明确使用目标名称“异槲皮苷”。 |
| `portal/vite.config.js` | 将分子 JSON 作为同源文件输出。此前 3,352 字节的槲皮素 JSON 被 Vite 内联后遭活动 CSP 拦截，线上旧版可复现二维回退。构建资源与原 JSON 字节一致，使用原有 CSP。 |

## 验证

| 检查 | 结果 |
| --- | --- |
| Vite 暂存构建 | `npm --prefix portal run build -- --outDir ../temp/task-099/portal-stage --emptyOutDir` 成功。 |
| 暂存及真实 LAN 浏览器 | Browser 插件未提供，使用 Playwright Chromium。暂存和线上各 100/100 项。视口为 1440×900、1024×768、900×720、768×900、390×844、320×720，检查首屏内容、标题换行、横向溢出、画布尺寸和区域位置。查看了 1440 与 390 的线上截图。线上复测使用原地址，直接读取服务端资源。各视口 0 相关页面错误、控制台错误、警告或 HTTP 4xx/5xx。 |
| 封面交互 | 1440 与 390 各验证五种分子加载为三维、方向键旋转、复位反馈、展开背景及结构来源、开始学习进入第一幕、选择实验到四条主路线、检索进入逆合成页、使用隔离浏览器中的记录恢复到对应结果。另在 LAN 验证嵌入的 FlavoRetro 工作台成功加载。 |
| 单元测试 | `npm test` 179/179。另试历史定向脚本 `tests/test_task094_journey.mjs` 9/11。该脚本的 R1 结果夹具缺少现行操作修订号，导致 R1 结果校验及对应组合探究前置条件两项失败。封面的变更没有进入该脚本的依赖。 |
| 部署字节 | 先核对 TASK-098 活动入口，追加 4 个哈希资源，再原子替换 `portal/dist/index.html`。实际 HTTP 字节与暂存入口一致。新入口 SHA-256 为 `6eabadad70b764d6002d59092543a2f745b71cd58333d6488d0c2109f05c0bf3`。线上三维课程目录与更新前 SHA 一致，服务进程未重启。 |

首轮暂存验证因 Chromium 的私网访问限制无法请求已有课程内容。暂存测试改用同一地址的 HTTP 响应转发后完成。根据窄桌面预览调整了卡片下限和间距。旧版槲皮素问题用构建配置修复后，五分子验证全部通过。

## 数据、许可与审核门

- `research_evaluation` 沿用历史候选状态，封面验收没有新增化学实验观测。
- `teaching_case_review` 沿用已有历史记录，使用流程按 TASK-083 执行。
- `public_teaching_release` 仍为 `not_started`，本次更新适用现有内网入口。

## 遗留范围与回退

本次覆盖封面及目的页入口，浏览器验证限 Chromium。历史 TASK-094 两项夹具偏差独立记录。源文件及上线前入口保存在 `temp/task-099/before/`，活动资源校验和见 `temp/task-099/live-receipt.json`，暂存与线上验收日志同目录。
