# REPORT-133：审计后界面局部精修与验证

## 对应任务
- TASK文件：`docs/tasks/TASK-133-audited-ui-refinements.md`
- 状态：Completed（2026-12-03，本地实施及验收；两个条件 3D 候选实施结果为空）。
- 基线提交与分支：`main`，`67a56a806f87082659617a3d0344c58e24d90355`。起始工作区已有 TASK-132 等改动，本轮以工作区字节快照对照，未按 HEAD 差异混算。
- 结果提交：pending。
- 授权来源：human_direct，用户要求新 Luna xhigh 分组实施审计候选，随后检查并由主会话修复残留。

## 改动文件与职责
| 文件 | 实际改动 |
| --- | --- |
| `portal/src/components/course/CourseNotebookDialog.vue` | 手机显式定位时将当前文献页签滚回现有 PDF 阅读框，再沿用原页码定位。只增加 8 行；PDF 加载器、CSS、焦点和回答/引用协议未改。 |
| `portal/src/components/shell/SiteControls.vue` | 当前 Vue 底栏可见品牌统一为 FlavoLab。旧存储键和历史来源身份保留。 |
| `portal/src/components/course/CourseProgress.vue` | 折叠摘要在文献/记录页显示其当前位置，八个课程环节及实验地图、保存返回不变。 |
| `portal/src/lab/engine.js`、`portal/src/pages/CoursePage.vue` | CoursePage 独占当前课程标题，在等待目录前按地址设置；引擎保留非课程标题。比较页完整原理折叠并入各自路线卡，删除重复短原理区和对应闲置样式，完成态结果/证据/结论及动作分支保持原语义。 |
| `portal/src/components/course/AiLearningGuide.vue` | 展开与请求分离，等待时可收起，重开复用当前请求/结果；失败重开保留错误，显式重试才重新发送。上下文改变后提供明确的“获取当前建议”动作，保留旧回复失效机制。 |
| `tests/test_ai_learning_guide_browser.mjs` | 新增实际课程入口下的异步行为回归：等待/失败/成功时收起与重开、显式重试、旧上下文回复与双击重复保护；模型响应全为隔离 mock。 |
| 本 TASK、REPORT、`STATE.md`、`PROGRESS.md`、`ARCHITECTURE.md` | 合同、真实验证、当前事实、里程碑和工件归属。 |

本轮共 6 个现有界面源码文件、1 个新增浏览器测试和 5 个管理文档。三维源码没有本轮改动；已有 TASK-132 修改和删除保留。

## 实际操作、覆盖与最终裁决
六个全新 `gpt-6-luna` / `xhigh` 会话分别实施课程、PDF、AI、条件 3D 调查与两组独立质疑，可用时保持 3 工人加主会话并行。额外 CLI 的既有登录/网关限制未解除，未声明扩容成功。两个 3D 会话在交付最终报告前触及 Luna 用量上限；主会话接管保存的脚本、快照和消息完成裁决，没有将它们记为成功交付或新全文覆盖。

修改的 6/6 界面源码已由实施者/主会话全文阅读并跟踪实际调用链。独立质疑对照起始字节差异及调用链，阅读与验证范围见各自工件；不将差异阅读冒充全文阅读。完整覆盖记录在 `/tmp/flavolab-task133-c5z4hgl9/coverage.json`，实现报告为 `implementation-course/pdf/ai.json`。前轮全仓 351 文件的审计是独立历史记录，本轮没有重新宣称完成全仓审计。禁止 rg/grep 和脚本化源码符号搜索的要求继续遵守。

主会话亲自修复两处 AI 收尾问题：上下文更新后的提示与收起按钮行为不匹配；独立质疑复现的“请求在收起期间失败，展开自动重试”。后者保留原始 `skeptic-portal.json`，修复后的独立重放见 `skeptic-portal-recheck.json`。原问题已关闭。

条件候选裁决记录在 `root-3d-verdict.json`：

- 几何拒绝回执：实施为空。普通 portal 操作到达首个 drop 后向冰盒尝试放置，保存结果只有“酶液冰盒”普通悬停标签随后清空，领域状态未变。它没有证明实际触发几何拒绝分支，不能把 `hintOverwritten=true` 当作缺陷复现。前轮源码生命周期候选继续保留，未改安全或反馈算法。
- 手机 HUD：实施为空。正常 390×844 portal 路径拿取 P20、内滚至 198px、输入所要求的 10 并确认，字段/按钮可命中，`adjusted=true` 并推进至 drop；独立宿主 390/1440 也有初步观察。初始下折叠不等于操作不可达，证据不足以支持重新分组。条件、TLC、分析全矩阵未验收，不据此声明 3D 无缺陷。

三维 student 的 50 个现存文件与本轮起始及前轮源码审计 SHA 一致。内部 `R1` 代表双酶路线，当前显示为 R3、公开计划 ID 为 `r2`，不是路线损坏。原件、目录、数值、存储协议、评分、物理/化学守卫均未改。

## 验证
证据根目录：`/tmp/flavolab-task133-c5z4hgl9/`。Browser 插件不可用，使用现有 Playwright Chromium。最终暂存站点为 `http://127.0.0.1:8795/`；构建、缓存和评分数据库均在本轮临时目录，实际评分后台及模型服务未调用。

| 命令/检查 | 结果与分母 |
| --- | --- |
| `python scripts/dev.py check` | Python 115 项中 112 通过、3 项按 public 配置跳过；根 Node 177/177。日志 `public-check.log`。 |
| 3D `npm test`、`node node_modules/typescript/bin/tsc --noEmit` | 545/545、类型检查通过；`3d-test.log`、`3d-tsc.log`。三维源码本轮未变。 |
| 门户和 3D Vite 外置生产构建 | 195 / 82 模块通过；全部输出在 `/tmp`，三维暂存 HTML 按现有构建脚本加入返回导航。没有运行会覆盖正式 dist 的发布式脚本，也没有重写目录。三维保留既有大块体积提示。 |
| `FRONTEND_URL=… npm run test:browser` | 桌面1440、手机390通过；当前课程、3D方案、刷新续接、五旧入口及同源PDF。 |
| `FRONTEND_URL=… npm run test:pages-browser` | 1440、900、375通过；门禁、前进/后退/刷新、未知地址、资料/记录及旧笔记可读。 |
| `check-course.mjs`、`check-title-cold.mjs`、`check-compare-actions.mjs` | 暂存生产构建分别98、15、16项通过。覆盖空/一完成/两完成比较、准备/采用旧实验、证据选择与结论保存、冷/热标题及离开课程；夹具仅复用登记文献参照，不是实际实验完成证明。实验记录字节保持。独立质疑另持有目录请求后离开课程，确认旧异步请求不改首页标题。 |
| PDF 专项 | 冷/热R1、已有回答和正确 run 作用域引用、桌面滚动9/9；390下200%字级与第二篇Wang PDF额外4/4。主会话对最终生产构建重放9/9。阅读框从 y=-451 回到 y=12，内页对齐；页面错误0。 |
| AI 专项与新增持久测试 | 实际课程8项、组件props失效5项、主会话4项（含80ms测试时钟的真实 AbortSignal 超时）通过。最终新增测试在1440/390通过，独立原失败路径重放确认展开后请求仍1次、显式重试才第2次。未声称收起会取消服务端生成。 |
| `check-bench-return.mjs` | 两视口正常界面八步、地图、保存返回、继续同一实验通过，页面错误0；只对临时浏览器与临时评分库操作。 |
| 页面健康与视觉 | 受测页面标题/正文正确，无空白或框架错误层；正式专项无页面异常。人工查看比较页、手机PDF和portal 3D截图。AI模拟503是预期失败场景。 |
| 保护与差异 | 起始1194路径按SHA复核；最终清单见 `workspace-verification.json`。既有24个缺失路径保持，除允许清单外无变化；`git diff --check`通过。 |

关键影像：`pdf-mobile-cold-before.png`、`pdf-mobile-cold-ready.png`、`compare-2-390.png`、`bench-return-390.png`、`skeptic-hud-input-visible.png`。脚本和原始失败日志保留，暂存服务结束后静态工件仍可读。

## 偏差、失败与修正
- 临时 Vite 5190 数次退出；5189 的3D源代理还会把绝对 `/src/bootstrap.ts` 请求落到门户。后续统一使用稳定的同源生产暂存8795，不把源代理失败当产品缺陷。
- 首轮暂存 Python 根目录隔离使公开PDF解析到临时根，跨页/当前课程回归报503。主会话固定已核验PDF映射后重新运行，两套回归通过；原失败日志保留为 `*-first-qa-root-error.log`。
- AI/PDF脚本初期存在折叠区/隐藏对话框定位器及引用夹具键错误，已按真实调用链修正后重验；不修改产品协议来迁就测试。新增持久AI测试首次指向失效源预览，随后在最终生产暂存通过。
- 三维 `modelRequests` 探针正则误将含 `completion=score` 的iframe URL记为模型请求；实际POST只有临时库的 `/api/course-grade` 注册，未请求导师推理。
- 两个3D会话的最终报告因用量上限未交付；保留已有运行证据和根裁决，不追称新会话的全文覆盖，也不自动改用其他模型。

## 数据、许可与审核门
`research_evaluation` 保持历史候选；`teaching_case_review` 保持登记的22项待审、0项批准，教师审核不作使用流程门槛；`public_teaching_release` 保持 `not_started`。工程检查不提升三个状态。真实学生、原件、科学数值与第三方资产均无本轮改动。

## 已发现但未改、仓库与CI
几何拒绝实际复现及3D条件/TLC/分析全矩阵仍未完成；保留为后续可选调查，不据此宣称问题不存在。实际Safari、实体手机、真实导师推理、独立FlavoRetro及公开发布未验收。TASK-132报告中的历史基线限制保持。

结果保存在现有 `main` 工作区，未暂存、提交、推送、部署或运行远端CI。主会话仅停止本轮临时预览和QA服务，线上服务未操作。

## 建议的下一TASK
无自动后续任务。
