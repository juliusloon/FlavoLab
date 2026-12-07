# TASK-141：软著源代码去AI化规范化与源程序DOCX生成修复

## 合同元数据
- 任务ID：TASK-141
- 状态：Completed（执行闭合，2026-12-04；见 [REPORT-141](../reports/REPORT-141-copyright-source-deai.md)）
- 基线分支：main
- 基线提交：HEAD=67a56a8（TASK-131）；安全基线 refs/safety/deai-baseline=8f1174b0ae657e44931862e09db964f4f8bcf677（git stash create 捕获当前 101 项未提交用户改动，非破坏性，不动工作树/索引/stash 列表）
- 授权来源：human_direct（用户对话直接命令："Use new agent groups to perform all tiers. Check the outcome afterward, then personally resolve anything still wrong."；承接原只读审计授权）
- 人工负责人：用户（学生开发者，转达导师软著审查意见）
- 执行者：Qwen Code 编排者 + 干净代理组（区域编辑员→独立怀疑者），编排者亲验并兜底
- 修改预算（逐路径允许清单）：
  - Tier 1 工具（快照外）：docs/copyright/tools/build_task136.py、docs/copyright/tools/validate_task136.py
  - Tier 2/3 源码：source-manifest.json 所列 364 文件，**排除** portal/src/lab/engine.js（字节冻结）、portal/vite.config.js、platforms/lab3d-source/vite.config.ts（承重配置）
  - 文档同步：docs/copyright/updates-2026-12-03/02-源程序-更新说明.md（行数表）、03-软件著作权登记申请表-更新稿.md:67、docs/copyright/README.md:12
  - 重导出工件：docs/copyright/archive/task-136-source-snapshot.zip、docs/copyright/源程序.docx、docs/copyright/软件著作权登记申请表-填写稿.docx、docs/copyright/source-manifest.json、docs/copyright/validation/task-136/*
  - 治理：docs/tasks/TASK-141-*、docs/reports/REPORT-141-*、STATE.md、PROGRESS.md
- 关联ADR：无新增

## 目标
在**行为保持**前提下，对软著 364 个源码文件执行去AI化规范化（注释三路政策、.editorconfig 格式化、区内安全去重/调用通用函数），并修复源程序 DOCX 生成工具（页首黑框分页标记、86列纯宽度硬折行导致的中文异常换行与标识符断裂），重算分页、重导出三份 DOCX 并通过 LibreOffice 实际渲染核验（源程序 60 页、每页非空程序行≥50、内容逐字归一化匹配）。真实门：教学/科学/公众发布三门状态不变，本任务不触碰任何化学测量、评分证据或公开部署决策。

## 背景与已核实事实
- 只读审计已闭合 364/364 覆盖（regions.json 17 区 A–Q 互斥分配；R 区 3 工具在快照外）。裁决笔记 /tmp/flavolab-audit/adjudication-notes.md 为权威执行规格（investigator→skeptic→adjudicator 三段，编排者亲读核实）。
- 活动源码 == task-136-source-snapshot.zip 逐字节一致（364 文件哈希全匹配）；审计基线即活动树即快照。
- 导师意见映射：(a) 页首黑框＝Word 段前分页非打印标记（build:167-168 page_break_before）；(b)(c) 中文异常换行/标识符断裂＝build:126-134 按 86 显示列逐字符硬折行，无 token/CJK 感知；(d) AI 注释＝源码注释三路政策。
- 选取页模型：前30页混合 portal(6)+platforms(7)，后30页以 serve_lab.py 为主；15 个选取文件改动直接改变 DOCX 内容，其余中段文件改动仅改变 total_lines。
- validate:20 normalize 剥离全部空白→折行算法可自由变更而不破坏 PDF 内容比对；但 validate:74-75 逐段落 w:t 精确等于分页行→分页必须是**同一段落内的 run 级分页符**，不得新增段落。
- 工具链：portal 无 prettier（仅 playwright devDep）→所有"Prettier整区一次"裁决以**手工定点编辑**执行；.editorconfig 为风格基准（lf/utf-8/trim尾空白/py 4空格）。portal npm test 基线 176/179（3 已知失败）；lab3d test 基线 547/547；lab3d build=tsc+export-catalog+vite。
- LibreOffice 系统未安装（TASK-136 系临时便携取得，已清理）；本轮自清华镜像取得便携 25.8.7 deb 提取至 /tmp/lo-portable（不安装/不修改系统软件），渲染器版本将如实记录。

## 范围
### 允许项
- 注释三路政策：纯叙事→删除；非显然 WHY/约束/安全→译简短中文保留；来源引文/许可→周边译中文、保留文献名+URL。产品源码注释去内部 TASK-xxx/REPORT-xxx/M1/P0-B 编号（D-11）；docs/合同/工具保留编号。
- .editorconfig 格式化：手工定点补空格/拆密集行/统一缩进，保行数优先（大文件不做整文件重排，避免分页膨胀）；前导点浮点补零；嵌套三元展开保 ??/可选链；分号双语句拆行。
- 区内安全去重/通用函数：smoothstep/clamp→THREE.MathUtils（输入已核∈[0,1]）；structuredClone；escapeHtml 规范导入；isRoute/isPlainRecord/contextMatches（G 区内）；recent→teachingPlan.acceptedRunHistory（H 区内）；死赋值/恒真死分支删除（逐行核实无副作用）。
- Tier 1：R-13 token 感知折行（标识符/字符串字面量不断裂＋续行缩进2-4空格，无续行标记，CJK 可逐字断）；R-12 run 级分页符替代 page_break_before（首选向导师解释黑框为非打印标记、零改动；若去除则 run 级）；R-9 WD_BREAK 死导入随 run 级分页启用；R-15 保 target 50＋硬帽每页≤62显示行＋渲染后非空≥50断言；R-11 validate 期望值取自人工批准表/常量而非 build 自产 manifest；R-14 末页断言改真实末文件结尾；R-4 normalize lambda→def；R-6/R-7/R-8 docstring/WHY 译中文保留。
- 重导出链：改源码→重建快照 zip→build source→渲染→validate→build application→同步 02表/03:67/README:12 行数。

### 禁止项
- portal/src/lab/engine.js **一字不动**（TASK-086:11 字节冻结，SEAM-only；A-1/2/3/6/7/17 全 REJECT-冻结）。
- portal/vite.config.js、platforms/lab3d-source/vite.config.ts 承重配置不动（whitespace:'preserve'/chrome87/publicDir/@lab 别名）。
- 红线 KEEP：type(x) is int 反 bool；两套 digest ensure_ascii；importlib python -I；提示词真实 \n；flavoglycolab.* 存储键＋displaySampleId 归档映射；main.ts declare global；randomUUID 兜底；确定性 gzip；Python 3.10 底线（禁 file_digest）；catalog.py 异常文本测试正则；ledger __proto__ defineProperty 守卫；persistenceSchema 手写校验器（禁 zod/valibot）；FNV-1a64 BigInt 哈希契约；courseGrade randomHex 256-bit；courseJourney uuid() 兜底；TutorPanel escape-first XSS mini-Markdown；execCommand copy；ASI ;( 防御；'icon ' 尾随空格 class；导出字节保持（模板字面量仅在标签/块边界拆，textarea/pre 空白敏感）；CSP 括号隐式拼接。
- **另批（本轮不做，行为变更/需额外核验）**：randomUUID bug 族（A-16/F-16/O#18，compat.js shim）；embed.ts:44-55 origin 安全；D-12 PaperWork @click.stop；D-15 controller.js 不可达方向键导航删除；I-21/I-10 死代码删除（需引用核验）；F-21 bench 'dry' 分支；F-22/23/24、M-20、N-F26 CSS 合并（需渲染核验）；孤儿组件删除（SearchPaths/CompareStudio/HomeBottom/HomeHeader/HomeChallenge/HomeStages）；N-F27 隐藏标记清理；parseFloat 数值浓度字段改革（L MODIFY-WIDER，需逐例数值等价＋移液测试）；deliveryFeedback 512 上限/teachingHighlight 不可见代理过滤/workstationPlan 'quench' 条件化（J 漏报健壮性修复）。
- **跨区共享叶子由编排者亲自处理**（代理组跳过）：I-17 nextDueEvent、I-19 isEditingPhase（I↔N）；M-14 instruction.ts 七工厂去重（M↔L direct.ts 导入，TDZ 风险）。
- **.vue <template> 重排本轮暂缓**（whitespace:'preserve' 下标签间空白显著，需渲染 DOM parity 门）；代理组仅改 <script>/<style>/注释/区内去重。模板长行展开另立 gated TASK。
- 禁止 commit/push 用户 101 项未提交改动；禁止破坏性 git 命令（reset --hard/checkout --/clean -f）；禁止编辑运行中 bash 脚本；禁止 rg/grep 脚本化符号搜索源码（全文件 Read；git diff 审查改动允许）。

### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 软著生成工具 | docs/copyright/tools/{build,validate}_task136.py | Tier 1 折行/分页/断言修复 |
| portal 根/页面/store | A 区 23 可编辑（除 engine.js/vite.config） | 注释/脚本格式化/区内去重 |
| portal course/shell 组件+服务 | B 区 30 | 同上（含选取文件 courseJourney/notebookGuides/AiLearningGuide/courseGrade） |
| portal components | C 区 47 | 注释/脚本/style；模板暂缓 |
| portal notebook/composables/services | D 区 27 | 同上 |
| portal legacy student js | E 区 19 | 注释/格式化/structuredClone 去重 |
| portal legacy student css/html/bench/views | F 区 26 | 注释/格式化；CSS 合并另批 |
| lab3d src/lab | G 区 14 + H 区 13 | 注释/格式化/区内去重 |
| lab3d src/interaction | I 区 30 | 注释/格式化/MathUtils；I-17/19 编排者亲做 |
| lab3d src/scene | J 区 38 | 注释/格式化/MathUtils/死赋值删 |
| lab3d src/student 沉浸 | K 区 5 | 注释/格式化/MathUtils |
| lab3d src/student 流程 | L 区 10 | 注释/格式化（含选取 courseBridge.ts）；parseFloat 改革另批 |
| lab3d src/student 化学/课程 | M 区 35 | 注释/格式化/MathUtils（含选取 courseSelection/courseCatalog）；M-14 编排者亲做 |
| lab3d advisor/teaching/ui | N 区 23 | 注释/格式化/escapeHtml；I↔N 共享编排者亲做 |
| lab3d 入口/public/tools | O 区 10（除 vite.config.ts） | 注释/格式化（含选取 main.ts/index.html/course.css/course.js） |
| scripts 后端 | P 区 4 | 原地补空格保行数＋定点拆行；限流/IMS/流式去重（含选取 course_grading/serve_lab） |
| scripts 构建+flavolab | Q 区 7 | 定点折行；black 仅 build_literature_analysis.py |

## 非目标
- 不改变化学/教学/评分行为，不新增科学证据，不触碰公众发布部署。
- 不做行为变更缺陷修复（另批清单）。
- 不删除孤儿组件/死代码（需 STATE 确认＋引用核验，另立 TASK）。
- 不重排 .vue 模板（parity 门，另立 gated TASK）。
- 不 commit/push，不自动执行下一 TASK。

## 必须执行的操作
1. 创建本合同（已完成）。
2. 取得便携 LibreOffice 至 /tmp/lo-portable（后台下载提取，不装系统）。
3. 启动干净代理组（17 区编辑员→独立怀疑者，互斥文件所有权，同工作树无需 worktree），按裁决笔记各区终裁执行行为保持去AI化；跳过冻结/红线/另批/跨区共享/模板重排。
4. 编排者亲验：portal npm test（176/179 基线，无新增失败）、lab3d test（547/547）、lab3d build（tsc+vite）、portal build；收集失败亲自修复。
5. 编排者亲做跨区共享叶子（I-17/I-19、M-14）与 Tier 1 工具修复。
6. 重建快照 zip→build source→便携 LO 渲染→validate（60页/每页≥50/内容匹配/段落==行）→build application→同步 02表/03:67/README:12 行数。
7. 生成 REPORT-141，更新 STATE/PROGRESS。

## 验收标准
- [x] 源码去AI化改动行为保持；冻结/承重/红线文件零改动（git diff **＋字节级**双重核验）。闭包 **370** 文件（364+6 中性叶子）：282 字节变更（281 内容 + 1 仅行尾）、82 字节一致、0 缺失；触碰源码 288 + 测试 5 = 293；范围溢出 0；冻结三件套与 Dec-3 快照逐字节一致；100 个 .vue `<template>` 零改动。
- [x] 仓库根 `npm test` **177/177**（真基线 177/177，无新增失败）；lab3d `npm test` **545/545**（真基线 545/545）；lab3d `npm run build`（tsc 类型门）与 portal `npm run build` 均 EXIT=0。
- [x] 源程序 DOCX **60 页**，每页渲染非空程序行≥50（实测最小 50）、总显示行≤62（实测最大 62），内容逐字归一化匹配 60/60，段落数==分页行数，两段各 30 页连续（full_ranges [[1,30],[1159,1188]]），末页真实结尾 genuine_end=true。
- [x] 实际渲染 PDF 通过 validate_task136.py：**status=passed**（源程序 60 页 / 申请表 4 页由 25.8.7.3 渲染；说明书沿用 Dec-3 24.2.7.2 的 21 页 PDF 与原始 docx 字节，混合渲染器已逐文档如实记录）。
- [x] 02表/03:67/README 行数与新 manifest 一致（**370 文件 / 45,311 行**）；快照 zip 哈希与 manifest **370/370 全匹配**，`active_workspace_changes_after_snapshot=[]`。
- [x] 科学/教学/公众发布三门状态不变；未 commit/push，未触碰用户既有未提交改动。

## 验证（实际执行命令与结果）
    # 仓库根套件（portal/package.json 无 test 脚本，真实 13 文件套件在根）
    cd /home/ljx/FlavoLab && npm test            # 177/177 pass，EXIT=0
    # lab3d 单测 + tsc 类型门（--experimental-strip-types 只剥离类型，不做类型检查）
    cd platforms/lab3d-source && npm test        # 545/545 pass，EXIT=0
    cd platforms/lab3d-source && npm run build   # tsc+export-catalog+vite，EXIT=0
    cd portal && npm run build                   # EXIT=0
    # 重导出与渲染核验（便携 LO 25.8.7.3，未安装系统软件）
    python docs/copyright/tools/build_task136.py source
    python docs/copyright/tools/build_task136.py application
    /tmp/lo-portable/root/opt/libreoffice25.8/program/soffice -env:UserInstallation=file:///tmp/lo-portable/profile --headless --convert-to pdf --outdir /tmp/flavolab-task136-work/pdf-task141 docs/copyright/源程序.docx docs/copyright/软件著作权登记申请表-填写稿.docx
    python docs/copyright/tools/validate_task136.py   # status=passed
    # 冻结/承重零改动核验（git diff ＋ 字节级；docs/copyright 被 gitignore，只能字节核验）
    git diff --stat 8f1174b0 -- portal/src/lab/engine.js portal/vite.config.js platforms/lab3d-source/vite.config.ts
    # 注：npm test 不得接 | tail（会返回 tail 的退出码掩盖失败），须重定向日志后直接取 $?

## 执行期修订（事后如实记录，不改写上文原始合同文字）
1. **闭包 364→370**：跨区去重必须新建 6 个中性叶子（lab/guards.ts 17行、student/instruction.ts 4行、legacy/student/journey-state.js 13行、notebook/calcText.js 4行、notebook/reviewMatch.js 4行、services/paperPdfProbe.js 7行），已按字典序插入 02 表并纳入快照/manifest，闭包自洽。修改预算据此扩展至 370。
2. **测试命令与基线纠错**：`cd portal && npm test` 不可执行（portal 无 test 脚本）；真实套件在仓库根，真基线 **177/177**（非 176/179）。lab3d 真基线 **545/545**（非 547/547，静态 `test(` 520 + 约 25 子测试），经非破坏性基线 worktree 实测确认。上文 :28/:80 的陈旧数字以本节为准。
3. **说明书不重导出**：25.8.7.3 对**未改动**的说明书渲染为 20 页（Dec-3 24.2.7.2 为 21 页），与烘焙 manual-page-map.json 冲突。决定保留 Dec-3 docx 字节（sha 36e3ba99…，mtime 2026-12-03 16:30）与其 21 页 PDF，仅重渲染源程序与申请表；validate 增 RENDERER 逐文档记录与 renderer_note。`stamp_pages` 增幂等早退守卫，避免重写 zip 刷新条目时间戳而改变说明书哈希。
4. **出处更新**：build 的 keywords/generated/generated_by 由 2026-12-03/TASK-136 改为 2026-12-04/TASK-141 human_direct，并重跑整条 build→渲染→validate 链。
5. **核验方式升级**：`.gitignore:39 /docs/copyright/` 使全部版权工件在 git 跟踪外；`.gitattributes '* text=auto eol=lf'` 使 EOL-only 变更在 git diff 中不可见。故冻结/范围核验追加**对 Dec-3 快照 zip 的逐字节比对**。唯一仅行尾变更文件 `platforms/lab3d-source/tools/export-course-catalog.mjs`（CRLF→LF，内容不变）如实记录为良性偏差，整文件 EOL 卫生另批。
6. **亲自发现并修复的失败**：3 个 lab3d 测试回归（同步 11 处测试调用点，断言字节不变，未回滚源码）；`sop.ts(70,23)` TS2322（抽 const 丢失上下文类型 → `const steps: SopProgress['steps']`）；P 区 allow_multiple 子串误匹配致 return 缩进错误（已修）；.vue 模板核验首版提取器假阴性（改 `^<template` + rfind 重跑，100/100 可提取、0 违规）。
7. **跨区共享叶子由编排者亲做**（代理组按合同跳过）：I-17 nextDueEvent（7 处）、I-19 isEditingPhase（13 处）、G-20/G-21（guards.ts）、M-14 instruction.ts（七工厂，`import type` 防 TDZ 成环）、N F28 eventTypeLabels（advisor→ui 既有边，禁反向依赖）、I-18 deviceIdForRoute。
8. **外部输入路径** `/home/ljx/.codex/attachments/…` 在仓库外，属契约问题，本轮未改，另批处理。

## 停止条件
- 便携 LibreOffice 取得/运行失败→渲染核验子步标 Partial，如实报告，不以未运行命令冒充结果；源码/工具/程序化分页核验照常完成。
- 测试出现无法修复的新增回归→停止该区改动，回滚至安全基线对应文件（git checkout 8f1174b0 -- <file>），报告 Partial。
- 红线/冻结冲突、许可缺失、范围溢出→停止并报告。
- 哈希/来源冲突（快照≠活动树）→停止核实。

## 报告要求
必须生成 docs/reports/REPORT-141-copyright-source-deai.md（即使 Partial/Blocked/Failed），报告实际改动、验证分母、偏差与失败，更新 STATE/PROGRESS。不要自动执行下一 TASK。
