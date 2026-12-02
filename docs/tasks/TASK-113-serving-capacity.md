# TASK-113：多用户并发供应能力扩容（静态缓存、连接 backlog、边缘缓存与常驻托管）

## 合同元数据
- 任务ID：TASK-113
- 状态：Approved（human_direct）
- 基线分支：codex/vue-integration
- 基线提交：无（仓库当前无任何提交，全部文件 untracked；以本任务开始时的文件内容为基线）
- 授权来源：human_direct（所有者 2026-11-20 对话指令：“网站使用的人多了非常卡……提高其供应能力……划分更多的内存、配置……确保稳定、高强度的供应，充分使用服务器”）
- 人工负责人：所有者（ljx）
- 执行者：Kimi Code agent
- 修改预算（逐路径允许清单）：
  - `scripts/serve_lab.py`（连接 backlog、HTTP/1.1 keepalive、静态缓存策略、内容 JSON 内存缓存）
  - `tests/test_lab_server.py`（工程守卫随缓存合同同步：HEAD 静态 no-cache/API no-store；新增哈希资产 immutable、304、keepalive 跨根回归）
  - `/home/ljx/flc-proxy/default.conf`（站点边缘 nginx 配置：upstream keepalive、静态 proxy_cache；改前备份）
  - `ops/systemd/flavoglycolab-portal.service.in`（新增：8767 门户后端常驻单元模板）
  - `~/.config/systemd/user/flavoglycolab-portal.service`（新增：由模板安装）
  - `docs/tasks/TASK-113-*.md`、`docs/reports/REPORT-113-*.md`、`STATE.md`、`docs/operations/lan-site.md`
  - `temp/task-113/`（压测脚本与结果，不入公开 Git 语义之外的私有数据）
- 关联ADR：无（运维参数调整，不改变模块责任归属；如边缘缓存成为长期架构再补 ADR）

## 目标
在 96 核 / 125 GiB 内存服务器上消除多用户并发访问门户（80/8766/8769 → nginx → 127.0.0.1:8767）时的卡顿：
1. 并发突发下 p95 延迟从 ~1.1–1.3 s 降到 < 200 ms（本机 32–128 并发基准）。
2. 重复访问不再全量重下载静态资产（浏览器缓存 + 304 复用）。
3. 门户后端由 systemd 常驻托管，异常退出自动恢复（替换 nohup）。
不改变任何科学内容、证据守卫、导师上游并发边界（slots=2）与许可/审核门。

## 背景与已核实事实
- 现行拓扑（REPORT-108/109）：flc-proxy nginx（Docker host 网络，监听 80/8766/8769）反代 127.0.0.1:8767；8767 为 `scripts/dev.py serve`（加载 `serve_lab.LabServer`），nohup 启动、无常驻托管（REPORT-108 已记录该缺口）。/retro/ 反代 127.0.0.1:8877（FlavoRetro，另一工作区，本任务不触碰）。
- 服务器资源：96 核、125 GiB 内存、load ≈ 0.2–0.5，GPU 空闲；资源远未用满。
- 实测根因（temp/task-113/baseline-*.json）：
  - `ThreadingHTTPServer.request_queue_size = 5`（默认）：32/64/128 并发下 p95 ≈ 1050–1280 ms，与 Linux accept 队列溢出后 SYN 重传 1 s 的特征一致；吞吐 ~1100–2800 rps。
  - `serve_lab.py` 对所有响应发送 `Cache-Control: no-store`：nginx 日志显示同一客户端每次导航全量重下 ~800 KB 哈希资产（全 200，无 304）。
  - `SimpleHTTPRequestHandler.protocol_version = 'HTTP/1.0'`：nginx 每请求新建上游 TCP 连接，无法 keepalive。
  - 每次 chat/evaluate/notebook/analyze 请求都从磁盘读取并解析 demo-content.json（次要）。
- gzip 在边缘已生效（实测 Content-Encoding: gzip），不是瓶颈。
- 导师模型配置 `data/private/runtime/tutor.json` 在本工作区不存在，`/api/health` 返回未配置；AI 上游不是本次卡顿来源。slots=2 是文档化的上游保护边界，本任务不改。

## 范围
### 允许项
- 上述允许清单内的运维/服务代码改动；nginx 配置热重载（docker exec nginx -s reload，不重建容器）；以 systemd --user 单元替换 nohup 进程（秒级切换窗口）。
- 只读 GET 并发基准测试（temp/task-113/loadbench.py），规模不超过 128 并发。
### 禁止项
- 不改 FlavoRetro（8877/8878）、FlavoGlycoLab-final（8768）等其它工作区。
- 不改科学内容、demo-content、证据守卫、导师提示词、slots=2 上游并发、每 IP 限速。
- 不改 nginx 的 /retro/ 反代与 sub_filter 逻辑；不重建 flc-proxy 容器；不动学校网关。
- 不把 data/raw、data/private 暴露给静态服务；PDF 仍只经 /api/paper/ 哈希校验通道。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 本项目服务代码 | scripts/serve_lab.py | backlog 5→128；HTTP/1.1+Content-Length 完备；静态分级缓存；内容 JSON mtime 缓存 |
| 站点边缘（TASK-108  established） | /home/ljx/flc-proxy/default.conf | upstream keepalive 64；哈希资产 proxy_cache；改前备份 default.conf.bak-task113 |
| 常驻托管模板 | ops/systemd/flavoglycolab-portal.service.in | 新增，Restart=always，回环 8767 |
| 运维文档 | docs/operations/lan-site.md | 追加 TASK-113 拓扑与缓存说明 |

## 非目标
- 导师模型上游扩容、AI 并发提升、HTTPS、公网网关变更、FlavoRetro 性能。
- 前端代码/构建改动（portal/dist 不重建）。

## 必须执行的操作
1. 备份 nginx 配置；修改并 `nginx -t` 校验后热重载。
2. 修改 serve_lab.py（backlog、HTTP/1.1、缓存策略、内容缓存），保持安全拒绝面不变。
3. 安装 flavoglycolab-portal.service（systemd --user，enable --now），停止 nohup 进程。
4. 安全面回归（路径穿越、点文件、扩展名白名单、跨源拒绝、CSP）+ 缓存行为验证（immutable/304/X-Cache-Status）+ 前后并发基准对比 + 项目既有测试。
5. 写 REPORT-113，更新 STATE.md 与 lan-site.md。

## 验收标准
- [ ] 32/64/128 并发基准 p95 < 200 ms、0 错误（同脚本同路径对比基线）。
- [ ] 哈希资产响应 `Cache-Control: public, max-age=31536000, immutable`；非哈希静态 `no-cache` 且条件请求返回 304；API 仍 `no-store`。
- [ ] nginx 对哈希资产出现 HIT（X-Cache-Status），index.html 与 /api/ 不被缓存。
- [ ] 安全拒绝面与改动前一致（穿越/点文件/越界扩展名/跨源 POST 全部拒绝）。
- [ ] `systemctl --user status flavoglycolab-portal` active，kill 后 3 s 级自动恢复。
- [ ] 项目既有测试不低于既有基线（npm test 176/179 基线；Python unittest 通过）。
- [ ] 三门（research/teaching/public）状态不因本任务改变。

## 验证
    python3 temp/task-113/loadbench.py --users 32 --rounds 8
    python3 temp/task-113/loadbench.py --users 64 --rounds 8
    python3 temp/task-113/loadbench.py --users 128 --rounds 4
    curl -sD - -o /dev/null http://127.0.0.1:8766/assets/<hashed>.js   # immutable + X-Cache-Status
    curl -sD - -o /dev/null -H 'If-Modified-Since: <date>' http://127.0.0.1:8766/content/demo-content.json  # 304
    # 安全面：/lab/../、点文件、.py 扩展名、跨源 POST /api/tutor
    systemctl --user status flavoglycolab-portal.service
    cd portal && npm test

## 停止条件
- nginx -t 失败或重载后任一入口 5xx：立即回滚备份配置。
- 安全拒绝面出现任何放宽：回滚 serve_lab.py 改动。
- 压测出现错误或 p95 未改善：停止后续步骤，报告事实，不推断。
- 触及 /retro/、其它工作区或科学内容：中止。

## 报告要求
生成 docs/reports/REPORT-113-serving-capacity.md，更新 STATE.md 与 docs/operations/lan-site.md。不自动执行下一 TASK。
