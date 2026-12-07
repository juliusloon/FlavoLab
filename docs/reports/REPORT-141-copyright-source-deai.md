# REPORT-141：软著源代码去AI化规范化与源程序DOCX生成修复

- 任务：[TASK-141](../tasks/TASK-141-copyright-source-deai.md)
- 日期：2026-12-04
- 状态：**Completed（执行闭合）**。源码去AI化、Tier 1 生成工具修复、快照重建、三份材料重导出与实际渲染核验全部完成；四道真实门全绿；冻结/承重/红线零改动。
- 授权来源：human_direct（用户对话命令："Use new agent groups to perform all tiers. Check the outcome afterward, then personally resolve anything still wrong."）
- 基线：HEAD=67a56a8（TASK-131）；安全基线 `refs/safety/deai-baseline`=8f1174b0ae657e44931862e09db964f4f8bcf677（`git stash create` 非破坏性捕获既有未提交用户改动）
- 三门状态：**科学证据门、教学门、公众发布门均不变**。本轮不触碰化学测量、评分证据、部署字节或线上服务；未 commit、未 push、未执行任何破坏性 git 命令。

## 1. 导师四条意见的处置

| 意见 | 核实结论 | 处置 |
| --- | --- | --- |
| (a) 每页页首"黑框符号" | 是 Word **段前分页**（`page_break_before`）的非打印编辑标记，不是字符、不会打印/导出到 PDF | 改为**同段落内 run 级显式分页符**（`WD_BREAK.PAGE`），标记消失且分页位置逐字不变；不新增段落，满足 validate 的"段落数==分页行数"精确比对 |
| (b) 中文异常换行 | 旧算法按 **86 显示列逐字符硬折行**，无词元/CJK 感知，中文与标识符一律拦腰截断 | 改为 **90 显示列词元边界折行**：标识符与字符串字面量整体不拆，中文按字可断，续行缩进两空格，无续行标记 |
| (c) 函数/变量名中间换行 | 同 (b) 根因 | 同 (b)：`_ATOM` 词元正则把引号串与 `[A-Za-z0-9_$]+` 作为不可分原子，仅在其边界断行 |
| (d) 删除 `//` 注释行（AI 查重） | 一刀切删除会丢失约束/安全/科学边界语义 | **注释三路政策**：纯叙事复述→删除；非显然 WHY/约束/单位/安全/科学边界→译简短中文保留；来源引文/许可→周边译中文、保留文献名+URL/DOI。产品源码注释去内部 TASK-xxx/REPORT-xxx/M1/P0-B 编号（D-11），docs/合同/工具保留编号 |

90 列的依据：9pt DejaVu Sans Mono 的 ASCII 前进宽≈5.42pt，180mm 正文块≈94 ASCII 列，90×5.42=488pt≈172mm<180mm；validate 的溢出判据 `bbox[0]≥35 且 bbox[2]≤页宽−35` 全部通过。每页非空程序行目标 50、总显示行硬帽 62（页容量≈63.8）。

## 2. Tier 1：生成与核验工具（快照外，R 区）

`docs/copyright/tools/build_task136.py`（504 行）：

- 源码清单闭包改由 **02 表正则**提取（`^\| \d+ \| \`path\` \| [\d,]+ \|$`），断言非空、无重复、数量==370；zip 只作字节来源，zip 缺失时回落活动树。
- 新增中文模块 docstring；`_ATOM` 词元正则 + `display_width`（East Asian Width 'WF'→2）+ `wrap_line(line, columns=90, indent='  ')`（词元边界断行，超长原子逐字回落，续行两空格）。
- R-12 run 级分页符替代 `page_break_before`；R-9 启用 `WD_BREAK`；R-15 `selected=pages[:30]+pages[-30:]` 并断言每页总显示行≤62、非空程序行≥50；R-14 末页断言读**真实末文件活动树结尾**；R-4 normalize lambda→def；R-6/7/8 docstring 与 WHY 注释译中文。
- manifest 增 `wrap_columns:90` 与中文折行方法说明；出处更新为 `keywords='FlavoLab;V1.0;2026-12-04'`、`generated='2026-12-04'`、`generated_by='TASK-141 human_direct'`。
- 申请表源程序量单元格直接读新 manifest 的 `total_lines`。
- **未改动**：外部输入路径 `/home/ljx/.codex/attachments/8d6a81ae-…`（仓库外，属契约问题，另批）；`manual_document()` 本轮**不调用**（说明书保留）。

`docs/copyright/tools/validate_task136.py`（约 155 行）：

- R-11 **自证循环消除**：期望文件数/行数取自人工批准并同步进 02 表的常量（370 / 45,311），**不读 build 自产 manifest** 作为期望值。
- `stamp_pages` 增加**幂等早退守卫**：`if element is None or element.text==str(count):return`。原因：`ZipFile.writestr(str_name,…)` 会用 `time.localtime()` 刷新条目时间戳，重写 zip 即使内容相同也会改变 sha256——这会破坏"说明书字节保留"。守卫附中文 WHY 注释。
- 渲染器**逐文档如实记录**：`RENDERER={'源程序':'LibreOffice 25.8.7.3','使用说明书':'LibreOffice 24.2.7.2','软件著作权登记申请表-填写稿':'LibreOffice 25.8.7.3'}`，并写入 `renderer_note` 说明混合渲染器原因。

## 3. Tier 2/3：源码改动分母（字节级核实）

**清单闭包 370 文件 = 原 364 + 6 个本轮新建中性叶子**（去重共享模块，全部纳入 02 表与快照）：

| 新叶子 | 行数 | 承载裁决 |
| --- | --- | --- |
| `platforms/lab3d-source/src/lab/guards.ts` | 17 | I-19 `isEditingPhase`、G-20 `isPlainRecord`、G-21 `contextMatches` |
| `platforms/lab3d-source/src/student/instruction.ts` | 4 | M-14 七份 step 工厂（`import type` 零运行时依赖） |
| `portal/legacy/student/journey-state.js` | 13 | E 区 journey 去重 |
| `portal/src/notebook/calcText.js` | 4 | D 区计算文案去重 |
| `portal/src/notebook/reviewMatch.js` | 4 | D 区审阅匹配去重 |
| `portal/src/services/paperPdfProbe.js` | 7 | D 区 PDF 探测去重 |

改动分母（对 Dec-3 快照 zip **逐字节**比对 + 对安全基线 `git diff` 双向核实）：

- 原 364 文件中：**282 个字节变更**（281 个内容变更 + 1 个仅行尾变更）、**82 个字节完全一致**、0 个缺失。
- 加 6 个新叶子 = **288 个源码文件被触碰**，与代理组 `total_files_changed=288` 精确吻合。
- **5 个测试文件**同步改动（断言字节不变/空白容忍，未削弱）：`tests/H-interaction.test.mjs`、`tests/batch1-front.test.mjs`、`tests/guided-presentation.test.mjs`（编排者 API 同步 11 处调用点）、`tests/p0-regressions.test.mjs`、`tests/teaching-steps.test.mjs`（N 区空白容忍正则）。
- 本轮触碰文件合计 **293**（288 源码 + 5 测试）。`git diff --shortstat 8f1174b0 -- portal platforms scripts src` = **286 files changed, 17422 insertions(+), 9019 deletions(-)**（286 = 281 闭包内 + 5 测试；新叶子未跟踪故不计入 diff）。
- **范围溢出 0**：286 个跟踪变更全部落在 portal/platforms/scripts/src 内，无一例外；`docs/copyright` 外无其他改动。
- 唯一仅行尾变更文件：`platforms/lab3d-source/tools/export-course-catalog.mjs`（CRLF→LF，内容不变，在 370 闭包内）。因 `.gitattributes '* text=auto eol=lf'` 归一化，**git diff 看不见此变更**，只能字节级发现——如实记录为良性偏差。
- `platforms/lab3d-source/tests/browserEvidence.mjs` 是**用户既有未跟踪文件**（mtime 2026-12-02 21:28），非本轮产物，未改未删，不计入分母。

### 分区执行与独立核验（17 区，互斥文件所有权，同工作树）

| 区 | 范围 | 改动文件 | 独立怀疑者结论 |
| --- | --- | --- | --- |
| A | portal 根/页面/store | 14 | pass，冻结零改动，红线 intact |
| B | course/shell 组件+服务 | 11 | pass |
| C | portal components | 22 | pass（模板 GATE 项正确跳过） |
| D | notebook/composables/services | 20 | pass |
| E | legacy student js | 20 | pass |
| F | legacy css/html/bench/views | 21 | pass |
| G | lab3d src/lab | 15 | pass |
| H | lab3d src/lab（另一半） | 13 | pass |
| I | lab3d src/interaction | 26 | pass（跨区叶子交编排者） |
| J | lab3d src/scene | 35 | pass |
| K | lab3d student 沉浸 | 5 | pass |
| L | lab3d student 流程 | 10 | pass |
| M | lab3d student 化学/课程 | 34 | pass（M-14 交编排者） |
| N | advisor/teaching/ui | 25 | pass |
| O | lab3d 入口/public/tools | 6 | pass |
| P | scripts 后端 | 4 | pass |
| Q | scripts 构建+flavolab | 7 | pass |

**17/17 verdict=pass，violations=0，frozen_untouched=true，red_lines_respected=true，failed_regions=[]。** 每区均为"干净会话编辑员 → 独立干净会话怀疑者"，怀疑者全文 Read 改动文件 + 全 diff 审查 + 真实调用方→被调用方追踪，禁 rg/grep 脚本化符号搜索源码。

### 注释政策实测分母（编排者按 git diff 行级统计，权威）

- 新增**含中文的注释行 552 行**，分布于 **185 个文件**。
- 删除注释行 **587 行**（含纯叙事删除与格式化搬移造成的成对增删）。
- 新增不含中文的注释行 4 行（保留的文献名/URL 引文周边）。
- 净注释行变化 **−35 行**。
- 口径说明：此统计按"整行以注释标记起始"判定（`.py`→`#`，`.vue/.html`→`<!--`/`//`/`/*`/`*`，`.css`→`/*`/`*`，其余→`//`/`/*`/`*`），**包含格式化搬移**，因此不等于"纯翻译条数"。各区代理自报口径不一（有的按注释行、有的按注释块），例如 A 自报译 29 行/删 3 行、E 译 38/删 0、G 译 33 块/删 0、H 译 18 块/删 0、I 译 35/删 0、K 译 55 行/删 4 行、L 译 10/删 4、M 译 48 条/删 0、N 译 42 条/删 0、O 译 4/删 1；B/C/D/F/J/P/Q 未给出结构化计数。**本报告不把这些自报数相加冒充总数**，以上述行级实测为唯一权威分母。

## 4. 编排者亲做的跨区共享叶子与兜底

- **I-17 `nextDueEvent`**（`lab/timeline.ts`，225 行）：统一 7 处到期事件选择器（inSceneSession×3、operationTemplates、practicalHud 等）。`filter` 返回新数组保行为；比较器用 `dueAtMs || sameTimeOrder` 两键，**刻意不复用**该文件三键局部 `order`。`DeepReadonly<T>` 是同态映射类型，`ReadonlyArray.filter()` 产出新可变数组，故 `.sort()[0]` 不会污染快照。
- **I-19 `isEditingPhase` / G-21 `contextMatches` / G-20 `isPlainRecord`**（新叶子 `lab/guards.ts`）：编辑期守卫 13 处（含裁决补漏 inSceneLayer 同形、presets 取反形）；`contextMatches(kind, run: RunState|undefined)` 接受可选 run（undefined 按非教学），覆盖 persistence:137 补漏与 store/timelineStore 取反形（`!contextMatches`）。含 'ready' 的三相集**未混同**。`entityRegistry` 的场景对象名映射（fermenter→R3_fermenter_group）语义不同，**未盲目合并**。
- **M-14 `instruction.ts`**：七份 step 工厂去重（六个步骤模块 + `direct.ts` 的局部 `const action`）。**必须新建叶子 + `import type`**：`direct.ts` 顶部已导入六工厂模块，把工厂放进 direct.ts 会成环并触发 TDZ ReferenceError；`import type` 运行时完全擦除，故新叶子零运行时依赖。10 处接线，**调用点零 churn**。
- **N F28**：`advisor/context.ts` 导出 `eventTypeLabels`，`ui/timelinePanel.ts` 改为 `import { routeFocusTarget, eventTypeLabels as labels }`，删本地副本。利用既有 ui→advisor 边；**不放 ui/language.ts**（裁决禁止 advisor→ui 反向依赖）。
- **I-18 `deviceIdForRoute`** 三元×2 去重至中性叶子 `entityRegistry.ts`。

## 5. 亲自发现并修复的失败（不掩盖）

1. **3 个 lab3d 测试回归**（J 区删除未用参数/空操作 beforeUpdate 后测试调用点未同步）：`contextCloseup resolve is not a function`、`batch1 ring.scale.x<=.22`、`guided-presentation target() 引用相等`。处置：**同步 11 处测试调用点**（断言字节不变），不回滚源码、不削弱断言 → 545/545。
2. **lab3d build EXIT=1，TS2322 at `sop.ts(70,23)`**：把内联 `return {...}` 抽成未标注 `const` 丢失上下文类型，三元字符串字面量被加宽为 `string`。处置：`const steps: SopProgress['steps'] = …` → build EXIT=0。**教训：`node --experimental-strip-types` 只剥离类型不做类型检查，绿色单测可掩盖 TS 回归，`npm run build`(tsc) 是独立必需门。**
3. **`stamp_pages` 幂等性判断错误**：原以为重写 zip 不改哈希，实测会刷新条目时间戳。处置：早退守卫；两次 validate 后说明书 sha 仍 `36e3ba99…`、mtime 仍 Dec 3 16:30。
4. **build 出处陈旧**（keywords/generated/generated_by 仍写 2026-12-03 / TASK-136）：修正后**重跑整条 build→渲染→validate 链**，数字一致。
5. **P 区 `allow_multiple` 子串误匹配**曾致 `handle_evaluate` return 缩进错误（12 空格模式匹配到 16 空格行的子串，`py_compile` 不报语义错）：已修复并经基线 diff 复核。教训：除非所有出现同缩进，避免 `allow_multiple`，优先唯一整行模式。
6. **.vue 模板核验自查出假阴性**：首版提取器要求 `</template>` 位于行首，5 个文件被静默计为"无模板"。改用 `re.search(r'^<template', re.M)` + `rfind('</template>')` 重跑 → **100 个 .vue 全部可提取、0 违规**。教训：报告"无可检查项"的核验是**失败**而非通过。
7. **测试命令与基线记录陈旧**：`portal/package.json` **没有 test 脚本**，真实 13 文件套件在**仓库根** `package.json`；根套件真基线 **177/177**（非 176/179），lab3d 真基线 **545/545**（非 547/547，静态 `test(` 计数 520，运行时含约 25 个子测试）。已用非破坏性基线 worktree（`git worktree add --detach /tmp/flavolab-baseline-wt 8f1174b0` + 符号链接 node_modules）实测确认，用后清理。
8. **LibreOffice 渲染器分页漂移**：便携 25.8.7.3 把**未改动**的说明书渲染为 20 页，而 Dec-3 的 24.2.7.2 为 21 页，与烘焙的 `manual-page-map.json` 冲突。处置：**保留 Dec-3 说明书 docx 与其 21 页 PDF**，仅用 25.8.7.3 重渲染源程序与申请表，逐文档如实记录渲染器版本。
9. **workflow 与 git 路径口径不一致**造成的假对账：`files_changed` 是绝对路径，git 是相对路径，首次比对报出约 262/266 条假差异。归一化后集合精确吻合（workflow 独有 = 2 个 N 区测试 + export-course-catalog.mjs；git 独有 = presets.ts + instruction.ts，均编排者亲写）。
10. **`git diff` 无法核验版权工件**：`.gitignore:39 /docs/copyright/` → 工具、三份 docx、manifest、快照 zip、validation、02/03 markdown、README **全部在 git 跟踪之外**。处置：改用 **sha256/字节比对**核验，并如实写明核验方法。

## 6. 四道真实门（全部 EXIT=0）

| 门 | 命令 | 结果 |
| --- | --- | --- |
| 仓库根套件 | `npm test`（根目录，13 个 .mjs） | **177/177 pass，0 fail，EXIT=0** |
| lab3d 单测 | `cd platforms/lab3d-source && npm test` | **545/545 pass，0 fail，EXIT=0** |
| lab3d 构建（tsc 类型门） | `npm run build`（tsc + export-course-catalog + vite） | **EXIT=0，✓ built in 417ms** |
| portal 构建 | `cd portal && npm run build` | **EXIT=0**（precompress total compressed=54 skipped=328） |

shell 口径修正：`npm test 2>&1 | tail -N` 返回的是 **tail** 的退出码（0），会掩盖失败 → 全部改为重定向到日志文件后直接取 `$?`。`git status` 里大量测试文件显示 `M` 是用户既有 CRLF 状态，`git diff 8f1174b0 -- tests/` 只有 5 处真实改动。

## 7. 冻结/承重/红线核验（字节级，非仅 git diff）

- **冻结三件套**：`portal/src/lab/engine.js`（1219 行，TASK-086:11 字节冻结、SEAM-only）、`portal/vite.config.js`、`platforms/lab3d-source/vite.config.ts` —— **git diff 为零，且与 Dec-3 快照逐字节一致**。
- **`.vue <template>` 完全未触碰**：`vite.config.js:13 whitespace:'preserve'` 使标签间空白显著，模板重排需渲染 DOM parity 门。编排者亲自对 **100 个 .vue 文件**逐一提取模板段并与基线比对，**0 违规**；本轮只改 `<script>`/`<style>`/注释/区内去重。
- 红线 KEEP 全数 intact（各区怀疑者逐条核验）：`type(x) is int` 反 bool、两套 digest `ensure_ascii` 变体不合并、`importlib python -I` 懒加载、提示词真实换行逐字节、`flavoglycolab.*` 存储键与 displaySampleId 归档映射、`main.ts declare global`、randomUUID 兜底、确定性 gzip、Python 3.10 底线（禁 `file_digest`）、catalog.py 异常文本测试正则、ledger `__proto__` defineProperty 守卫、persistenceSchema 手写校验器（禁 zod/valibot）、FNV-1a64 BigInt 哈希契约、courseGrade randomHex 256-bit、courseJourney uuid() 兜底、TutorPanel escape-first XSS mini-Markdown、execCommand copy、ASI `;(` 防御、`'icon '` 尾随空格 class、导出字节保持、CSP 括号隐式拼接。
- 语义陷阱已按裁决规避：`replaceAll` 用函数形式避免 `$&`/`$$` 解释；Set 按引用去重故"末次出现序"用 reverse+Set+reverse；`AbortSignal.timeout/any` **不能**替代 `Promise.race`（测试注入忽略 signal 的 fetchImpl）；`matchMedia` 提升为工厂内局部常量；`THREE.MathUtils.clamp` 对 NaN/±Inf 全输入等价，单边界不是 clamp；`smoothstep(x,0,1)` 仅在已钳制 [0,1] 上等价。

## 8. 重导出工件与最终哈希（2026-12-04 19:24 链）

链路顺序：重建快照 zip(19:18) → build source(19:24:05) → build application(19:24:07) → 便携 LO 渲染(19:24:14) → validate(19:24:15)，全部 EXIT=0。

| 工件 | 大小 | sha256 |
| --- | --- | --- |
| `archive/task-136-source-snapshot.zip` | 1,115,495 B | `025961d1610aa350e81946b451ce46f3e642916b4254de24dff3e07d4a3761fa` |
| `源程序.docx`（60 页） | 114,739 B | `fe73c62af53e0ddfe23b3f90a08b2ecc1b161b99aef2d21c80ad91bbab86fe40` |
| `软件著作权登记申请表-填写稿.docx`（4 页） | 43,005 B | `498b0c656ddf78db24a33ad4e6be024877096c1aebaf0774fda4574f5c1c9f7b` |
| `使用说明书.docx`（21 页，**刻意保留**） | 3,219,045 B | `36e3ba993c95644a3f7cb101f4567d4aa5d89355c0afc231eb692ee73ee51be3`（mtime 仍 2026-12-03 16:30） |
| `source-manifest.json` | — | `05450a90994a46e08db8d03252c4027555609e1af77b15f0366eb7d24ae607d0` |

快照 zip：370 条目按展示序、ZIP_DEFLATED、确定性 `date_time=(2026,12,4,0,0,0)`、`external_attr=0o644<<16`；**每条目字节等于活动树**。

分页与选取页模型（`source-manifest.json` / `source-pagination.json`）：

- 370 文件 / **45,311 物理行**；每文件前加一行路径标题 → 45,681 逻辑行；90 列词元折行展开 → **61,059 显示行**；按每页≥50 非空程序显示行均分 → **1,188 逻辑页**；前 30 + 后 30 = **60 选取页**，对应全量第 **1—30** 与 **1159—1188** 页。
- 选取页总显示行 3,198 / 非空 3,010；**最大 62 行、最小非空 50 行**；两段各 30 页连续；`selected[0].start_row==0`、`selected[-1].end_row==full_rows`；末页为 `serve_lab.py:1307→1355` 真实文件结尾（`genuine_end=true`）。
- 字体 DejaVu Sans Mono + Noto Sans CJK SC，9pt，行距 11.5pt，左右边距 15mm，A4。
- 前 30 页混合 portal 与 platforms（p2 吸收 lab3d main.ts、p10 吸收 courseSelection.ts、p22 吸收 lab3d index.html）；后 30 页以 serve_lab.py 为主（p31 起于 course_grading.py:582）。

`validation/task-136/validation.json` 最终输出 **`status: "passed"`**，关键核验：

- source：pages 60、continuous_sections [30,30]、full_ranges [[1,30],[1159,1188]]、min_nonempty_source_rows 50、matched_rendered_pages 60、genuine_end true。
- source_manifest：files 370、lines 45311、**hashes_matched 370**；`active_workspace_changes_after_snapshot: []`。
- manual：full_document_pages 21、普通正文页 3/5/6/21 各 43/38/39/31 行且 images=0、screenshots_embedded 17、architecture_images 1、toc_entries 30 / toc_matched 30。
- application：all_nine_functions true、original_people_preserved true、general_deposit "30+30"、source_lines 45311、undetermined_registration_fields "待填写"；`35页`/`70页`/`暂不自动同步`/`FlavoGlycoLab` 均不出现。
- preservation：attachments 3（三份原附件 sha256 全匹配）、archived_previous_artifacts 5、source_snapshot_hashes 370。

## 9. 文档同步

- `updates-2026-12-03/02-源程序-更新说明.md`：模块行数表全量重算（Vue门户 130/8,601、共享教学与兼容模块 46/6,991、三维实验室 173/26,442、三维准备与结果页面 5/391、后端业务服务 4/2,195、证据读取包 3/158、构建与开发入口 9/533，合计 **370 / 45,311**）；6 个新叶子按字典序插入正确位置；:88 折行/分页方法段重写为 90 列词元边界 + 两空格续行 + 1,188 页 + 62 行帽。
- `03-软件著作权登记申请表-更新稿.md:67`：`| 源程序量 | 45,311行，370个文件，按当前FlavoLab主仓约定范围的物理文本行统计 |`。
- `docs/copyright/README.md`：:3 更新日期与 TASK-141（说明书沿用 TASK-136 版本）、:12 冻结版 370/45,311、:15 混合渲染器说明、:19 zip 重建与 02 表同步、:25 追加本报告链接。
- **历史文档不改写**：`STATE.md`/`PROGRESS.md` 中 TASK-136/135 旧段、`docs/reports/REPORT-135/136`、`docs/presentations/20261203/inputs/{STATE,ARCHITECTURE}.md` 仍引用 364/36,834，属历史事实与冻结快照，**刻意保留**。活动文档中已无陈旧 364/36,834 数字。

## 10. 偏差与合同执行期修订

| 合同原文 | 实测/修订 | 原因 |
| --- | --- | --- |
| 修改预算"source-manifest.json 所列 **364** 文件" | **370**（+6 中性叶子） | 跨区去重必须新建共享叶子；已纳入 02 表、快照与 manifest，闭包自洽 |
| "portal npm test 基线 176/179（3 已知失败）"、验证 `cd portal && npm test` | 根目录 `npm test`，**177/177** | portal 无 test 脚本；真实 13 文件套件在仓库根 package.json |
| "lab3d test 基线 547/547" | **545/545** | 547 系陈旧误记；基线 worktree 实测 545，静态 `test(` 520 + 约 25 子测试 |
| 重导出工件含三份 DOCX | **说明书 docx 不重导出**，保留 Dec-3 字节与 21 页 PDF | 25.8.7.3 对未改动说明书产生 20 页漂移，与烘焙页图冲突；混合渲染器已逐文档如实记录 |
| build 出处 2026-12-03 / TASK-136 | 2026-12-04 / **TASK-141 human_direct** | 本轮重导出，出处须真实 |
| 冻结核验方式 `git diff --stat` | 追加**字节级**比对 Dec-3 快照 | `docs/copyright/` 被 gitignore；`text=auto eol=lf` 使 EOL-only 变更在 git diff 中不可见 |
| — | `export-course-catalog.mjs` CRLF→LF（内容不变） | 良性行尾归一化，如实记录；整文件 EOL 卫生另批 |

其他如实声明：便携 LibreOffice 25.8.7.3（`30742500f2d3eb4366ac312fa33d3dcabdb3eba5`）由 42 个 .deb 经 `dpkg-deb -x` 提取至 `/tmp/lo-portable`，**未安装/未修改系统软件**；渲染时的 "Entity: line 1: parser error" 与 "Could not find platform independent libraries" 为无害警告，EXIT=0。外部输入路径 `/home/ljx/.codex/attachments/…` 在仓库外，属契约问题，本轮未改、另批处理。

## 11. 另批登记（本轮明确不做）

**行为变更/真实缺陷**

- D-12 `PaperWork.vue:14` 把 `@click.stop` 当可见文本写出 —— 真实 BUG。
- A-16 / F-16 / O#18 randomUUID 兜底 shim（经 `compat.js`；`crypto.randomUUID` 仅安全上下文可用）。
- M#11/#12 对中文显示名用 `Number.parseFloat`（`chemistry.ts` acidRoute）＋以中文文本为键的状态机；`direct.ts:536/538` 中文文本物理判定。
- `wsm:17 ??99999` 与 `direct:564/785 ??100000` 哨兵值不一致。
- J 漏报健壮性：deliveryFeedback completed 512 上限、teachingHighlight 不可见代理过滤、workstationPlan 'quench' 条件化。
- `charts.ts:96 groups[0]` 无守卫；`StudyMatrix:19` 无守卫 `.find(...)[r.id]`；TaskRail 5 处链式三元常量（**未经终裁**）。
- I-21 `pipetteBodyPickIntent` 恒 null 空占位、I-10 `advanceLiquidLevel` 遗留标量导出 —— 删除以核实无引用为前提，属行为面改动。
- D-15 `controller.js` 不可达方向键导航删除；F-21 bench 'dry' 分支；N F29 `src/app.ts` 可能孤儿。

**安全**

- `embed.ts:44-55` `event.source`/`origin` 校验；embed/app 监听器 dispose（另立 TASK）。
- `practicalHud:65` 陈旧内网 URL `http://10.70.160.64:87/#/66`（与 lan-site.md 的 8766//retro/ 不符）—— 仅记录，随退役 TASK 处理。

**需渲染 DOM parity 门（.vue 模板 GATE 批）**

- C-19 剩余部分：`ExperimentPlan` 的 `content` prop ↔ `IntroPage:53` 绑定同步删除（死常量已删）。
- C-23：`IntroRail` 8 个未用 props ↔ `IntroPage:63` 同步删除。
- C-1 / C-2 / C-3 模板侧展开（C-3 的 `:class="'icon '"` 本轮 KEEP，legacy 字节对齐）。
- 4 处 ske-C 超长行展开：`PaperDigest.vue:8`≈1100 字符、`PaperView.vue:14`≈950、`HomeStages.vue:8`≈450、`NotebookPlanSummary.vue:5`≈430（中文文本段不折）。
- A 区模板长行：`PracticePage:6`≈330、`StagePage:22`≈290、`AnalysisPage:43`≈210。
- F-22/23/24、M-20、N-F26 CSS 合并；N-F27 隐藏标记清理。

**其他另批**

- L parseFloat 数值浓度字段改革（MODIFY-WIDER，5 处 GATE，需逐例数值等价＋移液测试）；`s()`/`r()` 合并 DEFER。
- C-21（intro/RouteDiagram ≈ papers/RouteDiagram 合并，parity 门）、C-22（三套入口文案副本合并，churn 大）、C-25（PATHS/pathName/pathMeta/ROUTES 仅派生一致 code/material 字段，可见文案不得变）。
- 六孤儿 home 组件（SearchPaths/CompareStudio/HomeBottom/HomeHeader/HomeChallenge/HomeStages）零调用方，**本轮仍不删除**。
- P#39 `do_GET` 拆分；G-21 剩余取反形（`entityRegistry:50`、inSceneSession 两处）仅记录。
- 整文件 CRLF/EOL 卫生批（O 区）；外部附件输入路径契约问题。
- 明确 REJECT 不改：C-16（MoleculeStage 命令式 DOM 有意设计）、C-18（ExperimentPlan「实验<br>笔记本」装饰性书脊排版）、B-15 execCommand、B-16/B-17 合同性重复、D-16/D-19、F-25/F20/F27、R-10、K-19/K-23、G-16 zod、G-17 defineProperty、P#35 file_digest、digest ensure_ascii 合并、O#13 跨界 escape 合并（`course.js:32 String(value??'')` null→'' 与 `charts.ts:6 String(value)` null→'null' 语义不同）。

## 12. 覆盖与遗留

- 审计覆盖台账：regions.json 权威分配 A25+B30+C47+D27+E19+F26+G14+H13+I30+J38+K5+L10+M35+N23+O11+P4+Q7 = **364**，恰等于选取页模型 ordered_files(364)，**无未分配、无多余**；drift=[HomeHero.vue] 实归 C 区（已全读）。R 区 3 个工具在快照外，刻意不计入 364。
- 执行后闭包 370，全部纳入 02 表/快照/manifest，370 哈希全匹配，`active_workspace_changes_after_snapshot=[]`。
- 用户既有未提交改动（含大量 ` D` 退役项与 CRLF 状态）**未被触碰**；`STATE.md`/`PROGRESS.md` 的既有 ` M` 为用户改动，本轮仅按要求前置新段。
- **未 commit、未 push、未自动执行下一 TASK。** 回滚路径：`git checkout 8f1174b0 -- <file>`（仅按需、需用户确认）；Dec-3 版权工件备份在 `/tmp/flavolab-audit/dec3-artifacts/`。
