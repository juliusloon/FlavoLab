# FlavoGlycoLab Vue

黄酮糖苷智能生物制造虚拟实验室。课程覆盖目标分子结构、四条主路线和一项工程菌拓展、三维操作演练、文献阅读、两组主探究与课程评阅。Vue 门户在 `/`，三维实验台通过同源 `/lab3d/` 提供。

## 本机运行

在项目根目录执行，需要 Python 3.10+、Node.js 22.12+ 和 npm。

```bash
npm ci
npm --prefix platforms/lab3d-source ci
python scripts/build_lab3d.py
npm --prefix portal ci
npm --prefix portal run build
python scripts/dev.py
```

打开 <http://127.0.0.1:8767/>。若端口已占用，添加 `--port 18767`。旧地址 `/lab/` 跳转到当前课程。三维源码在 `platforms/lab3d-source/`，门户在 `portal/`。两者的 `dist/` 由构建生成。

要进行 Vite 开发，在本机后端运行期间使用 `npm --prefix portal run dev`。默认代理到 `8767`，可用环境变量 `FLAVOGLYCOLAB_BACKEND_URL` 指定其他后端。线上 `/retro/` 由代理接入独立 FlavoRetro 服务。实时 AI 导师使用单独的模型配置。

## 项目与数据

- [协作、Git 与研究包](docs/operations/collaboration.md)
- [线上运行与排障](docs/operations/lan-site.md)
- [历史证据冷归档](docs/operations/historical-archives.md)
- [数据治理](docs/data-governance.md)与[当前状态](STATE.md)

虚拟操作属于教学演练。原文数值、学生输入与实验观测分开记录，三类审核状态见当前治理文件。
