# TASK-133：审计后界面局部精修与验证

## 合同元数据
- 任务ID：TASK-133
- 状态：Completed（本地验收；两个条件 3D 候选未实施，详见 REPORT-133）
- 基线分支：main（保留 TASK-132 等已有未提交改动）
- 基线提交：67a56a806f87082659617a3d0344c58e24d90355
- 授权来源：human_direct；用户要求“Use new luna xhigh agent groups to execute fixes and refinements. Check the outcome afterward, then personally resolve anything still wrong.”
- 人工负责人：项目所有者
- 执行者：Cano 主会话与全新 gpt-6-luna / xhigh 分组
- 修改预算：下列界面文件最多 12 个；必要行为测试最多 3 个；本 TASK、对应 REPORT、STATE/PROGRESS 与 ARCHITECTURE 登记。临时浏览器脚本、构建、截图和基线存 /tmp，不进入运行依赖。
- 关联ADR：沿用 ADR-0017、0018、0019，不新增科学或持久化决定。

## 目标
实施上一轮全仓只读审计中证据充分的局部改进，以真实调用链、隔离浏览器和独立复核验收。工程精修不晋级研究、教学审定或公开发布状态。

## 背景与已核实事实
前轮审计工件在 `/tmp/flavolab-ui-survey-20261203-yv34qvk3/`，final-audit.json 为最终裁决。手机点击文献题“定位原文”只滚动 PDF 内页，外层阅读框仍在屏外；当前课程标题有两个写入者；文献/记录的折叠位置提示失配；当前底栏仍显示旧品牌；AI 局部提示等待时无法收起；比较页短原理重复。3D 几何拒绝回执为源码支持候选，手机 HUD 分组仅为假设，必须补运行证据，不追认已证实阻断。

## 范围
### 允许项
- `portal/src/components/course/CourseNotebookDialog.vue`、`portal/src/notebook/PaperReader.vue`、必要时 `portal/legacy/student/paper-notebook.css`：仅用户显式定位后的手机外层滚动，保持原内页定位。
- `portal/src/components/shell/SiteControls.vue`、`portal/src/components/course/CourseProgress.vue`、`portal/src/lab/engine.js`、`portal/src/pages/CoursePage.vue`：当前品牌、课程标题唯一归属、辅助页面位置；比较页将完整原理折叠放回对应卡片，删除重复介绍。
- `portal/src/components/course/AiLearningGuide.vue`：等待时收起/展开，避免重复请求，保留旧响应失效机制。
- 条件范围：`platforms/lab3d-source/src/student/immersiveScene.ts`、`app.ts`、`style.css`、`hudLayout.ts`。只有正常交互复现后才实现表现层的一次几何拒绝回执；手机 HUD 先验证独立与 portal overlay 及代表输入步骤，只有证据支持、无目标/字段遮挡时才落地有限分组。证据不足允许空结果并在报告写明。
- 必要行为回归归既有 tests/ 或 portal/tests/，不复制业务真值。

### 禁止项
- 不改化学数值、目录、原件、source_id、存储键、65/35 评分、protocol 3、实验领域事件、样品/体积、碰撞阈值或物理/化学守卫。
- 不实施首页顺序、横排笔记本页签、完成态比较重排、拖动 RAF/弹簧改造、全局导师或服务器取消重构。
- 不覆盖已有脏改动；不暂存、提交、推送、部署、重启服务或写真实学生记录。不修改原件及第三方资产。
- 延续审计的探索约束：禁止 rg/grep/git grep 和脚本化符号/内容搜索；允许文件名清点、全文或连续区间阅读、真实调用链跟踪及行为测试。

### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 课程与共享界面 | 上述 portal 文件 | 沿用现有状态所有者，仅局部呈现与操作反馈 |
| 三维学生界面 | 上述 student 文件 | 条件验证后限定表现层，不改领域与安全算法 |
| 工程守卫 | tests/、portal/tests/ | 必要行为回归，隔离本机状态 |
| 管理事实 | TASK/REPORT/STATE/PROGRESS/ARCHITECTURE | 合同、验证结果及职责登记 |

## 非目标
整站重建、科学真实性复核、教师身份认证、实体移动设备验收和公众教学发布。

## 必须执行的操作
1. 保存当前字节与 Git 状态基线，先读完整文件和调用链，记录覆盖。
2. 新 Luna xhigh 会话按不重叠文件分区实施；另用干净会话质疑结果。CLI 既有登录/网关失败如未解除，不以反复重试冒充扩容。
3. 主会话亲自审阅最终差异、验证真实浏览器行为，亲自修复残留问题。
4. 运行默认工程检查、三维测试和类型检查；门户与三维构建到 /tmp。运行相关隔离浏览器回归，保留截图、失败及修复记录。
5. 对照起始字节列出本轮真实改动，生成 REPORT 并更新当前事实。

## 验收标准
- [x] 手机定位带回阅读框且内页正确；冷/热加载、已有回答/引用及桌面不回归。
- [x] 课程冷进入/切换标题稳定，文献/记录位置正确，八步进度和存档语义保留。
- [x] AI 等待可收起重开且请求不重复；成功/失败及上下文变化不泄漏旧回复。
- [x] 比较空态/一条完成/两条完成在桌面和手机保留原动作、证据与结论，原理不重复。
- [x] 条件 3D 候选逐项给出复现与裁决，不足则不实施；本轮两项均为空实施结果。
- [x] 默认检查、适用浏览器检查、暂存构建通过；失败、环境修正与独立复验保留在 REPORT。
- [x] 既有改动、冻结源与三门状态保留，工件职责匹配。

## 验证
计划执行 `python scripts/dev.py check`、`npm --prefix platforms/lab3d-source test`、三维 `npx tsc --noEmit`，门户/三维外置构建；`FRONTEND_URL` 指向隔离站点的当前课程/页面浏览器回归及本轮专项 Playwright。Browser 插件不可用，使用已安装 Playwright；不调用真实导师推理来测等待。

## 停止条件
必须改变受保护领域/科学/安全协议才能实现；来源哈希冲突；无法分离已有改动；新失败无法修复或以起始源解释；超出允许文件预算。按最窄范围停止并如实报告，不影响独立已授权项继续。

## 报告要求
生成 `docs/reports/REPORT-133-audited-ui-refinements.md`，记录通过分母、失败与修复、完整阅读覆盖、条件候选空结果及实际模型/并发。更新 STATE/PROGRESS，不自动开始新 TASK。
