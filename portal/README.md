# FlavoGlycoLab Vue 学生端

`src/pages/` 和 `src/components/` 是 Vue 页面与组件，`src/lab/engine.js` 编排运行状态和交互。`@lab` 指向同目录下 `legacy/student/`，供 Vue 复用内容和历史模块。旧 `/lab/` 网页入口跳转到当前课程。

按[项目 README](../README.md#本机运行)在项目根目录安装并构建门户和 3D。Python 后端在 `/` 提供 `portal/dist/`，在同源 `/lab3d/` 提供三维构建结果。Vite 开发预览把 `/lab/`、`/lab3d/`、`/api`、`/content` 代理到一个后端，默认端口 8767。使用其他端口时设置 `FLAVOGLYCOLAB_BACKEND_URL`。
