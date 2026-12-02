# TASK-088：lyw 平台原生移植 + 教学方案创新优化

## 合同元数据
- 状态：Completed；授权来源：human_direct，2026-11-15。
- 基线：TASK-086 完成后的组件化 Vue 仓库。
- 执行者：Cano；预算：`platforms/`（移植的 3D 实验室与 FlavoRetro 运行副本/链接）、serve_lab 路由、创新优化页面与文档；不得改动 lyw 与 FlavoRetro 源仓库字节，不得把凭据写入本仓库。

## 目标与范围
1. 将 lyw@10.70.160.64 的 `/home/lyw/flavo5177-course-20261114`（5177 三维实验室最新源码）与发布目录 `dist-immersive-v2` 复制移植进本仓库，实现**原生完整、UI 渲染风格一致**的页面（非 iframe；沿用本仓库设计令牌）。
2. FlavoRetro（/home/ljx/FlavoRetro）启动服务器服务并 host；本仓库内写链接跳转（替换现有外链式入口）。
3. 依据附件《逆向分子设计平台教学流程与异槲皮素案例设计方案.docx》对页面内容、交互、排版做创新性优化（该阶段允许改变 UI，受教师审核门槛规则豁免——human_direct）。

## 验收与停止条件
- 3D 实验室在本仓库原生路由可达、主要操作冒烟通过、视觉与本仓库设计令牌一致；lyw 源目录只读复制，来源与 SHA 记录入 metadata。
- FlavoRetro 服务可达且本仓库链接指向它；操作记录按 FlavoRetro 的 AGENTS.md 经 scripts/operate.py 留痕。
- 创新优化阶段：每处改动在 REPORT 中列明依据（附件哪一条）与验证；总体 parity 套件允许按新 UI 更新基线（旧 /lab/ 镜像保持冻结作历史对照）。
- 若 lyw 目录访问失败或 FlavoRetro 服务无法启动，重试至多 3 次后如实报告，不伪造。
