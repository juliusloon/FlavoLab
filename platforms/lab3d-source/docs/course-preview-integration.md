# 5177 课程预览接入说明

预览入口为 /course-preview/design.html。结果页与同目录下的 results.html 配对。嵌入时将整个构建目录放到宿主同一来源的路径，保留 assets、reference-figures 和其他静态资源。旧嵌入入口可继续使用 v2。

宿主创建 runId，按 course-catalog.json 中的课程目录选择路线、任务、组别和代表样。条件 ID 与样品 ID 分开，同一轮每组使用一个样品 ID，实验台按目录检查方法和取样安排。可查 public/course.js 的 bench 函数与 src/student/courseCatalog.ts 的 Plan 类型。

iframe 加载 index.html?embed=1&protocol=3&session=<runId>。双向消息携带 source、version: 3、runId，双方都检查来源窗口和 origin。
- fgl:ready 由实验台发出，带目录版本与路线列表。宿主回复 fgl:load-run，并传入同一 runId 的完整方案。
- fgl:run-loaded 与 fgl:progress 提供当前阶段、当前批次、已完成批次数和保存状态。
- fgl:complete 带 completionId、路线、任务、版本、方法、取样安排、样品读数、批次操作记录和可用参考图。宿主用 completionId 去重，校验样品与条件对应关系，保存后回复 fgl:saved。
- fgl:exit 返回设计页。fgl:error 用于显示方案或版本问题。

预览使用浏览器本地存储。正式宿主可把方案、完成回执和学生结论保存至现有记录服务。历史记录保留原路线语义，并分别映射 R1→R2、R2→R3、R3→R2 拓展。R1-A 与 R1-B 的旧化学记录只在能验证样品、条件、方法及读数时用于新课程报告。接入前检查独立路径与旧入口、同一轮刷新恢复、重复完成回执、学生与教师权限和版本回退。

## 当前部署和验收范围

新版部署在 5177 的独立目录。该目录使用独立的浏览器进度键，服务使用现有端口。结果页支持选读数、保存结论、导出 JSON；比较图来自实际返回的读数。R3 的定量取样点与参考原始色谱各自显示。R1-A 的连接位点由学生先预测，检测后显示产物名称及结构图。


2026-11-14 的独立预览已新增分液漏斗及两相收集动作、分路线保留有机相、逐项脱保护处理、405 nm 空白与比色皿测量、蔗糖合酶比较和 16 h 加料演示。设计页采用任务缘由，R1-A 移除通用指标选择。RDKit 结构源件位于 assets-source/molecules 与 public/molecules，绘图脚本为 tools/draw-structures.py。三套保护起始物保留 MOL 和 SVG，已按结构式计算并核对分子式。原理页使用静态结构图。
本轮通过五档 GmSUS、三种蔗糖合酶、16 h 加料和显色 pH 两组从设计到结果的浏览器检查。分液塞子与轻摇动作通过实际鼠标检查。设备模型仍需继续对完整运动过程逐台验证，R1-A 部分脱保护后处理仍为逐项面板。课程完成后统一开放探究的正式限制留待学生入口验收，开发入口保持各步可检查。
