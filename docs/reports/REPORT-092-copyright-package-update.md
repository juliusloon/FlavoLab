# REPORT-092：软著登记材料更新

## 对应任务
[TASK-092](../tasks/TASK-092-copyright-package-update.md)，Completed；human_direct；未提交。

## 实际改动（docs/copyright/）
- `source-manifest.json`：158 文件 / 11398 行（portal/legacy/student 49 + portal/src 104 含全部 Vue SFC + vite.config.js + scripts 3）；排除规则沿用 TASK-087 并排除 platforms/lab3d-source 与测试 harness。
- `源程序.docx`：全量 238 页，取前 30 + 后 30（页码 1–30、209–238，两节连续编号），样式与旧件一致；合规扫描 12 处命中均为误报。
- `screenshots/`：12 张全部按 1440×900 重拍（当前界面：新首页路径搜索区、当前器材台、笔记本、导师面板、3D 实验室等）。
- `使用说明书.docx`：原位替换 12 图并更新 3 处正文（底部操作条、实验总览结构、论文页解读区）。
- `软件著作权登记申请表-填写稿.docx`：开发完成日期改为 2026-11-16；主要功能叙述全称统一带 V1.0；结构与浙大模板一致；占位保持原样。
- 界面缺陷修复：记录页未选路线时显示 "null" → 显示「未选择路线」（RecordsPage.vue）。
- `README.md` 同步更新。

## 验证
- 三个 docx 均经 python-docx 重新打开验证；说明书嵌入图与磁盘截图 SHA-256 逐一一致；申请表 19 项断言通过；构建与记录页回归（6/6）通过。

## 遗留
- 著作权人/申请人/开发人员等占位待所有者填写（见 README 清单）。
- 导师面板阶段标签同会话响应式滞后（刷新恢复），建议后续在 stores/tutor.js 渲染周期触发 revision。
- 本机无 LibreOffice，docx 渲染页数以 Word/WPS 打开为准（页码逻辑经 OOXML 核验）。
