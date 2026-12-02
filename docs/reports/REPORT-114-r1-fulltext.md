# REPORT-114 R1 全文在线阅读

对应 [TASK-114](../tasks/TASK-114-r1-fulltext.md)。2026-11-20，授权 human_direct，用户确认已获授权。结果提交 pending。

在 `portal/src/assets/papers/` 加入四页教学副本并登记来源及指纹。原创导读保留为回退。`portal/src/services/notebookGuides.js` 将 R1 优先绑定到同源教学副本，沿用 `PaperReader` 和原文 PDF 第 2、3 页定位。每页留白增加「仅供教学使用」，服务器归档原件未修改。阅读笔记问答设计仅随回复提交方案。

核验原件 SHA-256 `6ca7cb330c20f24f4d19d5202a019c7e38b91bef4ef4d90d2f1da161ec76fe16`，教学版 SHA-256 `ba2d490759733434609b470bf2ff6fac7fb1b67bccc5be4998506b30ff89957e`，四页正文抽取一致，水印以上的页面像素一致。浏览器隔离及 8766 生产测试通过，覆盖四页加载与同源正文指纹、两个精确定位按钮、R2/R3 回归、390px 移动宽度。生产入口 SHA-256 `d10994b85cbc82d649f7b695950155c8acb7a13927ef82540ef9ce27b9f835d1`，备份 `temp/task-114/before`。本改动未改变科学审定与整站教学发布状态。
