# REPORT-107：首页标题更改为逆合成与虚拟仿真主题

## 对应任务
- TASK文件：docs/tasks/TASK-107-homepage-title.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration，无提交（working tree 即基线）
- 结果提交：pending（未提交、未推送，按任务禁区）
- 授权来源：human_direct（所有者 2026-11-20 对话直接命令）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| Vue 首页封面 | portal/src/components/home/HomeHero.vue | h1 由“黄酮糖苷智能生物制造／虚拟实验室”改为“智能算法驱动的药物逆合成路线设计／与虚拟仿真合成实验”，最终按语义单元分三个 block span：智能算法驱动的／药物逆合成路线设计／与虚拟仿真合成实验 |
| TASK-094 浏览器守卫 | tests/test_task094_browser.mjs | 仅第 57 行标题正则由 /黄酮糖苷智能生物制造/ 同步为 /智能算法驱动的药物逆合成路线设计/ |
| 构建产物（不入 Git） | portal/dist/ | `npm run build` 两次重建；最终运行 bundle 为 index-B47UjwGl.js + engine-BbvVyEmx.js |
| 本地验证证据（不入 Git） | temp/task-107/ | verify-home-title.mjs、checks.json、home-{8769,8766}-{1536,900,390}.png 六张全页截图 |
| 闭环文档 | docs/tasks/TASK-107-homepage-title.md、本报告、STATE.md | 合同、事实与当前状态 |

## 实际操作与观察
1. 定位：根路径 `/` 由 serve_lab.py 服务 `portal/dist/`；8766 与 8769 实测返回同一入口。首页仅挂载 HomeHero，旧标题在运行源码中仅此一处。
2. 首次替换为两个 span（17 字＋9 字）。布局实测：1536px 时第一行折成两行并出现孤行“路线设计”，900px 时在“逆合成”词中折断。
3. 调整为三个语义 span 后复测：1536/900/390 三视口每行均单行显示（字号 54/32.85/28px），无词中折断。
4. 重建 dist 后运行服务无需重启即提供新 bundle（静态文件按请求读取）；两入口 curl 均返回 index-B47UjwGl.js。
5. `/lab/` 探针最初假设旧首页可直接渲染，实测其经既有桥接（TASK-096 A6）重定向到当前 `#/experiments`；修正探针后确认桥接行为不变，legacy 源文件未触碰。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `node temp/task-107/verify-home-title.mjs` | 7/7 通过，pageerror 0：8769 与 8766 × 1536/900/390 共 6 项 h1 逐字等于新标题且无横向溢出；1 项 `/lab/` 桥接仍重定向至当前课程页（标题“选择本次实验任务”）。证据 temp/task-107/checks.json 与 6 张截图 |
| 布局测量探针（h1 span 行数） | 3 视口 × 3 span 全部单行；h1 总高 1536px 时约 199px（三行） |
| `grep` dist bundle | 新标题存在于 engine-BbvVyEmx.js；旧标题“黄酮糖苷智能生物制造”不再出现在任何 Vue bundle |
| `npm test` | 179 项，176 通过 / 3 失败，与 STATE TASK-106 基线完全一致：test_case_page.mjs:79、test_data_query.mjs:62、test_data_query.mjs:78（既有过时 case.html/data 断言），无新增失败 |
| `curl http://flc.zju.edu.cn/` | 本机 8 秒内不可达（学校网关在外部网络）；nginx 反代同一 8766 dist，公网浏览器最终确认沿用 TASK-106 待所有者实测 |

## 与任务合同的偏差
- 分行结构由最初两 span 调整为三 span，属同一文件内的呈现优化，未超出修改预算；标题逐字文本与用户命令完全一致。
- `/lab/` 验证探针预期修正一次（旧首页实际经既有桥接重定向），未改应用代码。

## 数据、许可与审核门
- research_evaluation：不变，历史候选，未在本项目确认化学泛化。
- teaching_case_review：不变，22/22 pending_teacher_review；本次仅界面标题文本，不构成教学审定。
- public_teaching_release：不变，not_started；公网网关原型文案更改不等于发布验收。
- 未改原始来源字节、许可登记或私有数据；legacy 冻结字节未动。

## 已发现但未改的问题
1. `tests/test_homepage_browser.mjs:17` 仍断言“虚拟实验室”：其 `.home-stages` 等选择器只存在于 legacy 首页，守护冻结旧版（8786 独立服务场景），旧版保留旧标题属有意设计，不改。
2. `tests/test_task094_browser.mjs` 首页流程段（56–61 行）先前已失效：`.home-course-routes` 与“开始新实验”按钮在 TASK-095/098 改版后已不存在；本次仅同步标题正则，整段脚本对当前首页仍不能通过，属既有问题，未越权重写。
3. npm test 3 项既有失败（case.html/data 过时断言）未修复。
4. 首页副标题（“从异槲皮苷的结构出发……”）、index.html meta description 与浏览器标签标题 FlavoGlycoLab 仍为原黄酮主题；用户仅命令改标题，未顺手更改，是否对齐新主题由所有者决定。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，HEAD 无提交，全部文件未跟踪；未 commit、未 push，CI 未运行。
- dist 为构建产物（Artifact Registry 约定不入 Git），运行服务直接读取，重建即生效；如需回滚，恢复 HomeHero.vue 原文本并重建即可。
- 公网域名最终浏览器确认待所有者实测（与 TASK-106 相同限制）；HTTPS 仍未配置。

## 建议的下一TASK
- 若所有者确认新主题定位，另立 TASK 对齐首页副标题、meta description、标签标题及其余首页文案，并清理 task094 失效首页断言与 3 项既有测试失败。仅建议，不自动实施。
