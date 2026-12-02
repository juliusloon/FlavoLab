# 5177 固定浏览和发布入口

唯一对外浏览入口：http://10.70.160.64:5177/

## 页面用途

- / 与 /index.html：进入当前实验设计。
- /design.html：实际实验设计页面；任务和本轮记录使用查询参数。
- /index.html?embed=1&protocol=3&session=...：设计页打开的实际实验台，不单独收藏。
- /results.html?run=...：本次实验结果。
- /index.html?inspect=1：开发检查，保留任一步骤检查能力。
- /index.html?practice=1：退出独立练习入口，转入正式实验设计。
- /course-preview/ 下三个 HTML：只跳转正式对应页面，不再发布另一份可操作页面。

## 今后更新

在 /home/lyw/flavo5177-course-20261114 运行 npm run publish:5177。
此命令构建并备份当前正式目录，再更新同一个 5177 发布位置。
不得再复制整套 dist 到 course-preview；只保留历史网址的跳转兼容。
release.json 记录正式入口和本次发布时间，不在网址里另开版本。
8768 和其他项目不在此命令范围内。
