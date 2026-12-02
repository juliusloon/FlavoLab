# TASK-121：预压缩静态供应（消除边缘现 gzip CPU 瓶颈）与门户 publicDir 死重治本

## 合同元数据
- 任务ID：TASK-121
- 状态：Approved（human_direct）
- 基线分支：codex/vue-integration（仓库无提交）
- 基线提交：无
- 授权来源：human_direct（所有者 2026-11-20 长程指令：提升流畅度/响应/负载能力，优化架构/代码/仓库精简，不改前端视觉和功能）
- 人工负责人：所有者（ljx）
- 执行者：Kimi Code agent（含并行实施子代理）
- 修改预算（逐路径允许清单）：
  - `scripts/serve_lab.py`（静态路径 gzip 协商供应新鲜 .gz 兄弟文件；Vary/Content-Length/HEAD/304 语义完备）
  - `scripts/precompress_assets.py`（新增：构建后生成 .gz，mtime 跳过，幂等）
  - `portal/package.json`（postbuild 钩子）
  - `scripts/build_lab3d.py`（构建末尾调用预压缩）
  - `tests/test_lab_server.py`（编码协商回归）
  - `portal/vite.config.js`（publicDir:false＋dev /lab3d/ 代理；其余不动）
  - `portal/dist/lab3d`（删除：生产不可达的死重输出，可再生，非证据）
  - `portal/dist`（重建）、`platforms/lab3d-source/dist`（仅追加 .gz，不改原字节）
  - `docs/tasks/TASK-121-*.md`、`docs/reports/REPORT-121-*.md`、`STATE.md`、`docs/operations/lan-site.md`、`temp/task-121/`
- 关联ADR：无

## 目标
1. 大资产吞吐解除边缘现 gzip CPU 封顶（调研实测：337KB 资产 ~1.1k rps、5 个 nginx worker 100% CPU；小资产 HIT 21–32k rps 为锚点）：构建期预压缩＋后端协商直供 .gz，边缘不再每请求压缩。目标大资产 ≥10k rps、p95 <20ms（64 并发本机基准）。
2. 门户构建/快照不再携带 7.7M 生产死重 lab3d 副本（publicDir 治本），生产行为零变化。
3. 前端视觉与功能严格不变（字节级一致）。

## 背景与已核实事实
- nginx gzip_types 含 js/css/json/svg/html/gltf-binary；上游已带 Content-Encoding 时 nginx gzip 过滤跳过；proxy_cache 尊重 Vary。
- portal 位置透传客户端 Accept-Encoding 至后端；8767 仅回环。
- portal/public 仅含 lab3d 旧快照（7.7M）；vite dev 5173 经 publicDir 供 /lab3d/，生产 serve_lab 从 platforms/lab3d-source/dist 供 /lab3d/（do_GET 门户分支仅 / 与 /assets/）。portal/dist/lab3d 生产不可达（TASK-120 审计实证）。
- vite.config.js 已有 /lab/、/api、/content 的 dev proxy 先例；emptyOutDir:false 已设（TASK-120）。
- 静态安全校验（穿越/点文件/扩展名白名单）在 do_GET 分派前完成；.gz 兄弟路径由服务端从已校验目标派生。
- 并行会话在 portal/src 活跃；vite.config.js/package.json 为共享面，编辑前后核对基线。

## 范围
### 允许项
- 上述清单内最小改动；门户后端 restart；nginx 不改（本方案无需边缘变更）；只读基准与浏览器回归。
### 禁止项
- 不改任何原资产字节；不动 API/守卫/slots/限速/PDF 通道语义（PDF 仍走 serve_paper）；不删证据与冻结资产（portal/public/lab3d 源快照保留，仅停止复制）；不动其它工作区；不做容器重建/worker 收敛（预压缩后复测再议）；不做内容 JSON 短 TTL 缓存。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 本项目服务代码 | scripts/serve_lab.py | 静态 gzip 协商直供 |
| 构建工具 | scripts/precompress_assets.py、build_lab3d.py、portal/package.json | 预压缩流水线 |
| 构建配置 | portal/vite.config.js | publicDir 治本＋dev 代理 |
| 工程守卫 | tests/test_lab_server.py | 编码回归 |

## 非目标
- worker 拓扑收敛、brotli、懒加载架构、temp 归档（需所有者确认）。

## 必须执行的操作
1. 两路并行实施（预压缩供应／publicDir 治本），各自验证。
2. 基准前后对比（64 并发大资产 rps/p95）、字节一致性、304/HEAD/安全面回归、npm test 与 Python 基线。
3. REPORT-121 与 STATE/lan-site 更新。

## 验收标准
- [ ] 带 Accept-Encoding: gzip 请求静态资产 → Content-Encoding: gzip＋Vary，gunzip 字节与原件 SHA 一致；不带则 identity。
- [ ] .gz 缺失/过期自动回退 identity（nginx 现 gzip 兜底），正确性不依赖 .gz 存在。
- [ ] HEAD/IMS→304 语义正确；安全面（穿越/点文件/扩展名/跨源）不变；API 不受影响。
- [ ] 64 并发大资产 ≥10k rps、p95 <20ms（或如实记录实测与差距）。
- [ ] publicDir:false 后生产各入口行为零变化；vite dev /lab3d/ 经代理可达；portal/dist/lab3d 不再再生。
- [ ] npm test 176/179；Python 失败集合不高于基线；lab3d 547/547（如重建）。
- [ ] 三门状态不变。

## 验证
    python3 scripts/precompress_assets.py
    python3 temp/task-121/bench.py（64 并发大资产，前后对比）
    npm test；FLAVOGLYCOLAB_TEST_RESEARCH=0 python3 -m unittest discover -s tests

## 停止条件
- 字节不一致/安全面放宽/304 语义错误：回滚 serve_lab 改动。
- vite.config 被并行会话改动：停止该文件，报告协调。
- 基准未达标：如实记录，不推断。

## 报告要求
生成 docs/reports/REPORT-121-precompressed-serving-publicdir.md，更新 STATE.md 与 lan-site.md。不自动执行下一 TASK。
