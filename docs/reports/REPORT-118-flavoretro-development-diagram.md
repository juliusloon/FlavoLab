# REPORT-118 FlavoRetro 开发架构图

## 对应任务

[TASK-118](../tasks/TASK-118-flavoretro-development-diagram.md) 已完成。授权来源为 `human_direct`，日期为 2026-11-20。基线分支 `codex/vue-integration` 无 HEAD，结果保存在本地工作区。

## 改动文件与职责

| 文件 | 实际改动及用途 |
| --- | --- |
| [SVG 图稿](../design/教学平台-三维实验室-FlavoRetro-开发架构.svg) | 沿用原框图，扩展标题、画布和页脚，加入 FlavoRetro 接入、接口、计算、运行资产与留档、五文献课程交接。新增文字复用附件轮廓，缺字补用 Noto Serif CJK SC 轮廓。 |
| [PNG 预览](../design/教学平台-三维实验室-FlavoRetro-开发架构-预览.png) | 由新 SVG 渲染，2600 × 2510。 |
| [ARCHITECTURE](../../ARCHITECTURE.md)、[STATE](../../STATE.md)、[PROGRESS](../../PROGRESS.md) | 登记图稿归属、当前产物和完成里程碑。 |

## 实际操作与观察

- `CoursePage.vue` 和 `retroCourse.js` 提供课程 iframe。`ops/nginx/flc-proxy.conf` 将课程和独立 `/retro/` 接入 8877，门户及三维服务继续沿用图中的同源通信。
- 只读查阅上游 `web/README.md`、`flavoretro/{web,service,worker,ranking,database,isoquercitrin_course}.py` 和 `web/src/pages/search/lab-handoff.js`。实时请求调用独立计算进程，历史从服务端留档回放，课程端点核对后读取五文献存档。选择候选后由顶层导航携带课程路线编号进入 Vue 实验准备。
- 附件聊天记录用于了解原图风格和历史范围。附件文件保存在原路径，业务与部署文件均无改动。

## 验证

| 执行检查 | 结果 |
| --- | --- |
| Python XML 解析与内部引用检查 | 174 个轮廓标签、2,383 个字形引用、23 条连接。无外部字形引用、嵌入图片或活动脚本。 |
| CairoSVG 渲染及 Pillow `ImageChops.difference` | 新图 2600 × 2510。原模块区 `(61, 149, 2544, 1638)` 逐像素一致。原图 128/131 个标签和 12/12 条连线保留，三处换字为标题、页脚范围和日期。新增分区人工核对可读性及连线。 |
| 8766 同源入口只读 HTTP GET | `/retro/?course=isoquercitrin`、`/retro/api/health`、`/retro/api/teaching/isoquercitrin` 均返回 200。课程接口返回 5/5 个已保存的目标路线，实时搜索链路沿用 REPORT-117 的运行记录。 |
| 附件 SVG 指纹 | SHA-256 为 `08c8a09c4ad439d8913cbfbf926ea683d9cdf25f6a85d471272fd04fd3baf3e8`。 |

## 偏差与遗留事项

首轮结构检查误将新增分区标签总数预写为 41，按 43 个实际标签修正检查后通过。本次验证为图稿及线上只读接口，未启动实时搜索、未执行 CI、未提交或推送。`research_evaluation` 沿用候选计算证据，`teaching_case_review` 沿用历史状态，`public_teaching_release` 无新增验收。
