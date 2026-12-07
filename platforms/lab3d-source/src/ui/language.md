# 实验手册文案与文献参考条件

本页记录旧表单工作台的文案实现背景；TASK-132 已退役 workbench.ts 和其专属面板。language.ts 仍供当前 practicalHud 使用，文献条件配置与来源检查仍由 literatureReference.ts 独立维护并由 literature-reference.test.mjs 覆盖。

当前入口仍由src/app.ts组合现有Store、调度、样品、分析、导师和保存服务。本次仅调整呈现层与文献参考卡，不新增实验状态或物料账本。

- language.ts：将阶段、样品状态、数据来源、缺失原因及核验提示转换为实验用语。原始枚举、校验编号及结构化导入/导出内容保持原有格式，显示转换不回写业务记录。
- literatureReference.ts：直接读取src/config/literature_rules.json，按五种RouteMode选择对应配置；在右侧记录本上方显示文献反应条件、来源和未明确事项。
- workbench.ts、timelinePanel.ts、samplePanel.ts、analysisPanel.ts、advisorPanel.ts、sessionPanel.ts：按钮、操作说明和核验提示使用实验手册表述；错误仍保留文字提示和补充入口。

参考条件的范围：R1标准与补料配置分别显示，35°C为文献操作温度，40°C为优化试验峰值；R2保留5%/0.5% DMSO原文冲突；R3摇瓶pH不继承发酵罐pH 7.0。参考卡只读，不将文献数值写成学生测定结果，也不把未明确条件设为零。

本次验证：npm run build通过；npm test共154项通过；npm run test:browser两个远程Firefox脚本通过。浏览器检查覆盖五种模式切换、参考卡与记录本的顺序、未知值、只读性、展开面板的文案、错误导入提示，以及原有R1/R2取样分析与保存恢复流程。原始数据编辑区与导出文件中的结构化字段不属于提示文案扫描范围。

无头Firefox环境不支持WebGL2，本次未验证GPU场景视觉效果。
