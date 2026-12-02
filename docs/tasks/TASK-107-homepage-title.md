# TASK-107：首页标题更改为逆合成与虚拟仿真主题

## 合同元数据
- 任务ID：TASK-107
- 状态：Completed（已验收）
- 基线分支：codex/vue-integration（本工作区尚无提交，全部文件未跟踪）
- 基线提交：无（working tree 即基线）
- 授权来源：human_direct（所有者 2026-11-20 对话直接命令：“把网站首页的标题改成智能算法驱动的药物逆合成路线设计与虚拟仿真合成实验”）
- 人工负责人：所有者
- 执行者：Kimi Code Agent
- 修改预算（逐路径允许清单）：`portal/src/components/home/HomeHero.vue`、`tests/test_task094_browser.mjs`（仅标题断言）、`portal/dist/`（构建产物）、`temp/task-107/`（本地证据）、`docs/tasks/TASK-107-*`、`docs/reports/REPORT-107-*`、`STATE.md`
- 关联ADR：无（不新增长期决定）

## 目标
站点根路径 `/`（8766 公网同源与 8769 LAN 共用的 Vue 门户）首页 h1 显示为“智能算法驱动的药物逆合成路线设计与虚拟仿真合成实验”，逐字一致；不改其它文案、路由、状态或科学内容。

## 背景与已核实事实
- `scripts/serve_lab.py` 根路径服务 `portal/dist/`；8766 与 8769 实测返回同一 Vue 入口。首页由 `portal/src/pages/HomePage.vue` 仅挂载 `HomeHero.vue`，h1 位于 `HomeHero.vue:29`。
- 旧标题“黄酮糖苷智能生物制造／虚拟实验室”在运行源码中仅出现于 `HomeHero.vue`；`portal/legacy/student/views/pages.js` 的同名标题属 `/lab/` 冻结历史参照（TASK-089：原文件未修改，TASK-088 后两者首页有意不同）。
- `tests/test_task094_browser.mjs:57` 以正则断言旧标题；`tests/test_homepage_browser.mjs:17` 的 `.home-stages` 等选择器只存在于 legacy 首页，守护的是冻结旧版，不随本次更改。
- npm test 基线 176/179，3 项失败为先前已存在的过时 case.html/data 断言（STATE TASK-106 已记录）。

## 范围
### 允许项
- 上述 h1 文本与分行 span 结构；同步 task094 守卫的标题正则；重新构建 dist；本地浏览器验证证据。
### 禁止项
- 不改 `portal/legacy/student/` 任何字节；不改首页副标题、meta description、浏览器标签标题（FlavoGlycoLab）与其它页面文案；不改路由、学习状态、科学内容与三个状态门；不提交/推送 Git。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| Vue 首页封面 | portal/src/components/home/HomeHero.vue | h1 文本替换，按语义单元分三行 span |
| TASK-094 浏览器守卫 | tests/test_task094_browser.mjs | 仅第 57 行标题正则同步为新标题 |
| 构建产物 | portal/dist/ | `npm run build` 重新生成，供运行服务直接读取 |

## 非目标
- 不重写 task094 脚本中已失效的旧首页流程断言（`.home-course-routes`、“开始新实验”按钮，TASK-095/098 改版后已不存在）；不修复 3 项既有 npm test 失败；不改 legacy 首页及其守卫。

## 必须执行的操作
1. 替换 h1 文本并按语义单元分行。
2. 同步 task094 标题断言。
3. `cd portal && npm run build`。
4. Playwright 实测 8769 与 8766 首页标题、三视口无横向溢出、页面零报错；确认 `/lab/` 历史桥接行为不变。
5. `npm test` 与基线比对。

## 验收标准
- [x] 两入口 × 三视口 h1 逐字等于新标题，无横向溢出，pageerror 为 0。
- [x] 新标题进入运行中的 dist  bundle；旧标题不再出现在 Vue bundle。
- [x] npm test 176/179，失败项与基线完全一致，无新增失败。
- [x] 三个状态门不晋级；legacy 字节未动。

## 验证
    cd portal && npm run build
    node temp/task-107/verify-home-title.mjs   # 7 项检查（6 标题/溢出 + 1 历史桥接）
    npm test                                   # 176/179，3 项既有失败

## 停止条件
- 构建失败、标题未进入运行产物、出现新增测试失败或页面报错、需要触碰 legacy/科学内容时停止并报告。

## 报告要求
已生成 docs/reports/REPORT-107-homepage-title.md 并更新 STATE.md。不自动执行下一 TASK。
