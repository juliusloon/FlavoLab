# REPORT-115：启用本机 Strata 服务的 AI 导师

## 对应任务
- TASK文件：docs/tasks/TASK-115-enable-local-strata-tutor.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration（仓库无提交）
- 结果提交：pending（未执行 git commit）
- 授权来源：human_direct（所有者 2026-11-20：“启用ai导师（在本机的strata服务）”）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 本项目私有运行配置（Git 忽略） | data/private/runtime/tutor.json | 新建，0600：base_url=http://127.0.0.1:8080/v1、model=qwen3.8-flash-next-iq3_s、api_key 程序化取自 Strata 配置（本报告与所有 Git 跟踪文件不含密钥） |
| 用户级常驻托管 | ~/.config/systemd/user/strata-iq3s.service | 新建并 enable --now：与 run-iq3_s.sh 同等参数＋`--gpu 0`（覆盖配置内双卡时期旧值 gpu=1）＋`Environment=STRATA_ENGINE_READY_S=1800`（冷启动超时余量）；省略 --open；Restart=always/RestartSec=5 |
| 运维文档 | docs/operations/lan-site.md | 追加 TASK-115 导师启用与 Strata 常驻说明 |
| 验证工件 | temp/task-115/tutor-e2e.py、e2e-result.json、evaluate-analyze.json | 端到端脚本与结果（不含密钥） |
| 状态 | STATE.md | 新增 TASK-115 条目 |

未修改：Strata 任何源码/配置/模型文件（gpu 与超时均用其支持的运行时参数/环境变量覆盖）；serve_lab.py（守卫、提示词、slots=2、限速原样）；flc-proxy nginx；其它工作区。

## 实际操作与观察
1. 定位：Strata 在 /home/ljx/Strata（其 AGENTS.md 已读），OpenAI/Anthropic 兼容 API；历史系统单元 strata*.service 为 transient 残留（loaded failed、无单元文件），8080 未监听。引擎/pack/GGUF/venv 文件齐全，日志显示 2026-11-14 前正常推理（~150 tok/s）。
2. 首次以 run-iq3_s.sh 原样启动失败：`ggml_cuda_init: no CUDA-capable device is detected`，视觉编码器 300 s 无输出超时。根因：配置 gpu=1（双卡时期旧值），本机现仅一张卡（nvidia-smi -L 只有 GPU 0），CUDA_VISIBLE_DEVICES=1 无设备。
3. 改用命令行 `--gpu 0` 重启（server.py 原生参数，不改 Strata 文件）。第二次启动在加载约 55 GB 专家权重入 RAM 阶段超过服务端默认 900 s READY 超时退出（status=1）；systemd 自动重启（restart counter=1），第三次因页缓存已热约 2 分钟就绪。已在单元加 STRATA_ENGINE_READY_S=1800 防冷启动再超时（下次重启生效）。
4. 写入 tutor.json（0600，git check-ignore 确认忽略）；serve_lab 逐请求读配置，门户无需重启，/api/health 即转 configured/live。
5. 资源观察：Strata 常驻约占 84 GB RAM＋~12 GB VRAM（97 GB 卡）；与门户服务共存无压力（125 GB RAM）。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| systemctl --user status strata-iq3s.service | active (running)；失败→自动重启→就绪全程实测（restart counter=1 后 ready） |
| curl http://127.0.0.1:8080/health | {"status":"ok","model":"qwen3.8-flash-next-iq3_s","loaded":true,"api_key":true,"max_context":262144} |
| 无 Bearer GET /v1/models | 401；带 key（程序化读取，不回显）200，models=[qwen3.8-flash-next-iq3_s] |
| stat tutor.json / git check-ignore | 0600；被 Git 忽略 |
| 边缘 GET /api/health | configured=true、mode=live、model 正确、observations=[] |
| temp/task-115/tutor-e2e.py（两轮） | chat 200 mode=model 真实应答（207–252 字）；定量索要 200 mode=evidence_guard；跨源 POST 403；3 并发 [200,200,429]（边界生效） |
| 4 并发定向复测 | [200,200,429,429]，429 文案“导师正在处理其他请求”＝slots=2 语义正确 |
| kind=evaluate / kind=analyze | 均 200 mode=model；evaluate 返回 grading；analyze 四分区齐全、observations=[]（temp/task-115/evaluate-analyze.json） |
| 密钥泄漏检查 | 报告、TASK、STATE、temp 结果文件均不含密钥；tutor.json 仅私有目录 0600 |

## 与任务合同的偏差
- 启动方式由“run-iq3_s.sh 原样”改为同等参数＋--gpu 0＋STRATA_ENGINE_READY_S=1800（硬件变化与冷启动超时的必要适配，均用 Strata 支持的运行时开关，未改其文件）；已在 TASK 合同登记。
- 首次 e2e 并发段出现一次 400（空响应体），随后两轮完整 e2e 与 4 并发定向复测均未复现；如实记录为未复现的瞬态观察，未据此改代码。
- 自动恢复验收以“失败→systemd 自动重启→就绪”实测代替人工 kill（效果等价，避免再次冷启动等待）。

## 数据、许可与审核门
- research_evaluation：不变。导师输出仍为机器辅助，不构成实验观测或独立化学验证。
- teaching_case_review：不变。提示词、证据守卫、角色白名单、preset 校验原样；模型回答仍需核对。
- public_teaching_release：不变。Strata 按所有者既有配置监听 0.0.0.0:8080 且强制 api_key（/v1/* 无 key 401 实测）；门户经回环调用。公网发布门不因此晋级。

## 已发现但未改的问题
- Strata 配置 gpu=1 与本机单卡现状不符（以运行时 --gpu 0 覆盖，未改其配置文件；建议所有者日后自行更新）。
- Strata 冷启动（页缓存冷时）可超过 15 分钟；已用 STRATA_ENGINE_READY_S=1800 覆盖，若仍不足需再评估。
- Strata 服务文档自述请求在 FIFO 后单序列执行（引擎 batch 4 槽）；与门户 slots=2 兼容，未做上游并发扩容。
- 历史系统单元 strata*.service 残留（failed、无文件），未清理（需 root，且非本任务范围）。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，无提交，未 push、未运行 CI。
- 回滚：移走 data/private/runtime/tutor.json 即恢复“未配置”态（实验台不受影响）；停用 Strata＝systemctl --user disable --now strata-iq3s.service。
- Strata 占用约 84 GB RAM；若本机再运行其它大内存任务需统筹（当前 available 充足）。
- 导师真实应答质量未做教学验收；守卫不是完整科学真实性证明（沿用既有边界）。

## 建议的下一TASK
- 仅建议：导师课堂并发容量评估（slots 与上游 FIFO 的匹配）、Strata 配置文件 gpu 字段更新；不自动实施。
