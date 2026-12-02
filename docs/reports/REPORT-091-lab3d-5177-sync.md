# REPORT-091：同步 5177 三维实验室实现仓库

## 对应任务
[TASK-091](../tasks/TASK-091-lab3d-5177-sync.md)，Completed；human_direct；未提交。

## 实际改动
- 经 `ssh lyw@10.70.160.64`（密码登录）以 tar+base64 完整复制 `/home/lyw/flavo5177-course-20261114`（排除 node_modules 符号链接），覆盖 `platforms/lab3d-source/`。
- 逐文件 SHA-256 核对：本地与远程全树一致；仅 `dist/index.html`、`dist/design.html` 因平台集成返回链接（← FlavoGlycoLab 平台）与远程不同，覆盖后已重新注入该标记。
- 核对发布目录：`platforms/lab3d-dist-reference` 与远程 `/home/lyw/isoquercitrin-lab/dist-immersive-v2` 逐文件一致（0 差异）；其 `index.html`/`course.js`/`course-catalog.json` 与所服务 `platforms/lab3d-source/dist` 同版（仅返回链接与历史资产目录不同，线上目录含多次构建的哈希资产，所服务 dist 为同版干净构建，asset 内容一致）。
- 源码 `src/` 与文档远程比对 0 差异（本次覆盖前后一致）。

## 验证
- `curl`：`/lab3d/`、`course-catalog.json`、`course.js` 均 200。
- Playwright：`/lab3d/` 课程选择页渲染（异槲皮苷智造实验室 · 三维实验、两套方案卡片），返回链接存在，页面错误 0；`?embed=1&route=R1/R2` 进入实验导航与进度保存，错误 0。

## 边界
5177 线上入口（10.70.160.64:5177）为 lyw 侧独立服务，本次不管理；lyw 服务器无改动。三维实验室保持同源子应用架构（`/lab3d/`），由学生端首页链接进入；其内部行为与发布版一致。
