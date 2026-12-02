# TASK-115：启用本机 Strata 服务的 AI 导师

## 合同元数据
- 任务ID：TASK-115
- 状态：Approved（human_direct）
- 基线分支：codex/vue-integration（仓库无提交）
- 基线提交：无（以任务开始时文件内容为基线）
- 授权来源：human_direct（所有者 2026-11-20 对话指令：“启用ai导师（在本机的strata服务）”）
- 人工负责人：所有者（ljx）
- 执行者：Kimi Code agent
- 修改预算（逐路径允许清单）：
  - `data/private/runtime/tutor.json`（新建，0600，Git 忽略；base_url/model/api_key 指向本机 Strata）
  - `~/.config/systemd/user/strata-iq3s.service`（新建：以所有者既有 run-iq3_s.sh 常驻 Strata；不修改 Strata 源码与配置）
  - `docs/tasks/TASK-115-*.md`、`docs/reports/REPORT-115-*.md`、`STATE.md`、`docs/operations/lan-site.md`
  - `temp/task-115/`（验证脚本与结果）
- 关联ADR：无

## 目标
门户（80/8766/8769）AI 导师恢复可用：`/api/health` 显示 configured/live，`POST /api/tutor` 经本机 Strata（Qwen3.8-Flash-Next IQ3_S，127.0.0.1:8080，OpenAI 兼容 /v1）真实应答；证据守卫、角色白名单、限速与 slots=2 上游边界不变。

## 背景与已核实事实
- Strata 位于 /home/ljx/Strata（独立工作区，其 AGENTS.md 已读）：C++/CUDA 引擎＋Python OpenAI/Anthropic 兼容服务；既有配置 strata-iq3_s.json：model_name=qwen3.8-flash-next-iq3_s、port 8080、host 0.0.0.0、含 api_key（/v1/* 需 Bearer）。
- 既有启动脚本 run-iq3_s.sh（原 systemd 单元即用此脚本）；历史系统单元 strata*.service 现为 transient 残留（loaded failed，无单元文件），服务未运行，8080 未监听。
- 日志 strata-iq3_s.log 显示 2026-11-14 前正常推理（~150 tok/s，batch 4，GPU RTX PRO 6000 97 GB 当前空闲）；引擎、pack、GGUF、venv 文件均在。
- 服务端文档：请求在 FIFO 后单序列执行；与 serve_lab slots=2 兼容，不改并发边界。
- 本工作区 tutor.json 缺失（TASK-113 已记录），导师显示未配置。serve_lab 逐请求读取配置，写入后无需重启门户。
- 无 sudo：以 systemd --user 单元常驻（与 flavoglycolab-portal 同方式）。

## 范围
### 允许项
- 以既有 run-iq3_s.sh 的同等参数启动 Strata（保持所有者既定 host/api_key 配置，不另改绑定）；新建用户级常驻单元。硬件适配：配置内 gpu=1 为双卡时期旧值，本机现仅 GPU 0（nvidia-smi -L 实测），首次启动因此报 “no CUDA-capable device is detected” 并超时失败；以命令行 `--gpu 0` 覆盖（server.py 支持的运行时参数，不改 Strata 任何文件），并省略对常驻服务无意义的 `--open`。
- 从 Strata 配置程序化读取 api_key 写入本项目私有 tutor.json（0600），不在文档/报告/日志中复制密钥。
- 只读 GET 与限定 POST 的导师端到端验证（含守卫拒绝与 429 边界）。
### 禁止项
- 不修改 Strata 源码、引擎配置、模型文件；不动其它工作区服务。
- 不改 serve_lab.py 守卫、提示词、slots、限速；不把密钥写入 Git 跟踪文件。
- 不声称教师审定或科学验证晋级。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 本项目私有运行配置 | data/private/runtime/tutor.json | 缺失→新建（0600，Git 忽略） |
| 用户级常驻托管 | ~/.config/systemd/user/strata-iq3s.service | 新建，Restart=always |
| 运维文档 | docs/operations/lan-site.md | 追加 TASK-115 导师启用说明 |

## 非目标
- Strata 引擎调优、并发扩容、HTTPS、公网暴露变更、模型更换。

## 必须执行的操作
1. 新建并启用 strata-iq3s.service，等待 /health 就绪。
2. 验证鉴权（无 key 拒绝）与 /v1/models 模型名。
3. 写入 tutor.json（0600），验证 /api/health configured/live。
4. 端到端：真实 chat 应答、定量问题证据守卫拒绝、跨源拒绝、并发 slots 边界 429。
5. REPORT-115 与 STATE/lan-site 更新。

## 验收标准
- [ ] strata-iq3s.service active；kill 后自动恢复；8080 /health 就绪。
- [ ] 无 Bearer 请求 /v1/models 被拒；带 key 返回 qwen3.8-flash-next-iq3_s。
- [ ] tutor.json 权限 0600 且被 Git 忽略；边缘 /api/health configured=true、mode=live。
- [ ] 边缘 POST /api/tutor 真实问题返回 mode=model 非空应答；定量索要返回 evidence_guard；跨源 403。
- [ ] 3 并发 chat 至少 1 个 429（slots=2 边界生效）。
- [ ] 密钥未出现在任何 Git 跟踪文件、报告或日志输出中。

## 验证
    systemctl --user status strata-iq3s.service
    curl -s http://127.0.0.1:8080/health
    curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/v1/models   # 期望 401
    stat -c '%a' data/private/runtime/tutor.json
    curl -s http://127.0.0.1:8766/api/health
    # temp/task-115/tutor-e2e.py：chat/guard/cross-origin/并发边界

## 停止条件
- Strata 启动失败且日志指向模型/引擎损坏：停止，报告，不改动 Strata 文件。
- 显存/内存不足（OOM）：停止并报告资源事实。
- 守卫或边界行为变化：回滚 tutor.json（移走即恢复未配置态）。

## 报告要求
生成 docs/reports/REPORT-115-enable-local-strata-tutor.md，更新 STATE.md 与 lan-site.md。不自动执行下一 TASK。
