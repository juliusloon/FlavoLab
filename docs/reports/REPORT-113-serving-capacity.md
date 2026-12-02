# REPORT-113：多用户并发供应能力扩容

## 对应任务
- TASK文件：docs/tasks/TASK-113-serving-capacity.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration；仓库无提交（全部文件 untracked），基线为任务开始时文件内容
- 结果提交：pending（仓库无提交流程，未执行 git commit）
- 授权来源：human_direct（所有者 2026-11-20 对话指令：提高供应能力、充分使用服务器）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 本项目服务代码 | scripts/serve_lab.py | ① LabServer.request_queue_size 5→128；② LabHandler.protocol_version HTTP/1.0→HTTP/1.1，两处 308 补 Content-Length:0；③ 静态分级缓存：带内容哈希的构建资产 `public, max-age=31536000, immutable`，其余静态 `no-cache`（Last-Modified/304 复用），API 与错误仍 `no-store`；④ do_GET 逐请求复位 directory/_portal_entry/_cache_control（修复 keepalive 跨静态根污染）；⑤ read_json_cached 按 mtime/size 缓存 demo-content.json 与 literature-analysis.json |
| 工程守卫 | tests/test_lab_server.py | test_head_no_body 随新缓存合同更新（静态 no-cache、API no-store）；新增 test_task113_cache_policy_and_keepalive_roots（哈希资产 immutable、条件请求 304、单连接跨根回归） |
| 常驻托管模板 | ops/systemd/flavoglycolab-portal.service.in | 新增：8767 门户后端 systemd --user 单元模板，Restart=always/RestartSec=3 |
| 站点边缘（TASK-108 拓扑） | /home/ljx/flc-proxy/default.conf（仓库外，改前备份 default.conf.bak-task113） | upstream portal_backend keepalive 64；map $connection_upgrade 空值改 ''（启用上游 keepalive）；proxy_cache_path flc_static（64m keys/2g/7d inactive）；map $flc_static_zone 仅对 `/assets/`、`/lab3d/assets/` 带 8 位哈希文件启用边缘缓存，其余 URI 透传（保留条件请求 304）；proxy_cache_lock/use_stale/background_update；X-Cache-Status 响应头。/retro/ 段未动 |
| 用户级 systemd | ~/.config/systemd/user/flavoglycolab-portal.service | 由模板安装（WorkingDirectory=本仓库，解释器 /home/ljx/miniforge3/bin/python3.13），enable --now；原 nohup 进程（pid 4141709）已停止 |
| 运维文档 | docs/operations/lan-site.md | 追加 TASK-113 拓扑、缓存与常驻托管说明 |
| 压测工件 | temp/task-113/loadbench.py、baseline-*.json、after-*.json、browser-smoke.mjs、serve_lab.new.py、baseline-unittest-failures.txt | 只读 GET 基准与浏览器冒烟；原始代码对照副本 |

## 实际操作与观察
1. 根因取证（改动前）：96 核/125 GiB，load≈0.2；8767 为 nohup 单 Python 进程。基线压测（temp/task-113/baseline-*.json）：32/64/128 并发 p95≈1275/1075/1052 ms，吞吐 1167–2843 rps，0 错误。~1 s 尾部停顿与 backlog=5 accept 队列溢出后 SYN 重传特征一致。nginx 日志证实同一客户端每次导航全量重下哈希资产（no-store，全 200 无 304）。gzip 边缘已生效，排除。
2. serve_lab.py 修改后先在 127.0.0.1:8799 临时实例冒烟（缓存头/304/308/安全面/keepalive 全通过），再切换生产。
3. nginx 第一次热重载后发现两个问题并修复：① map 正则 `{8}` 未加引号导致 nginx -t 失败（该次重载未生效，旧配置继续服务）；② 全量 proxy_cache 会剥离客户端条件头使 no-cache 资源失去 304——改为按 URI 哈希 map 仅缓存 immutable 资产后，304 恢复。
4. HTTP/1.1 切换后压测出现少量 404（/content/demo-content.json），nginx 日志显示真实用户（10.197.28.60 等）同时命中。根因：keepalive 下同一 handler 连续服务多请求，上一请求设置的 self.directory（portal/dist 或 lab3d）污染下一请求的静态根。修复为 do_GET 逐请求复位 directory 与相关标志；修复后 0 错误。该缺陷在 HTTP/1.0 时代因每请求新建 handler 而被掩盖。
5. systemd 切换：kill 旧 nohup 进程并启动单元，窗口约 6 s（含 doctor 启动校验）；窗口内观察到一次边缘 HEAD /api/paper/Pei2019 501（12:48:42），恢复后连续 3 次 200。
6. 未重建 flc-proxy 容器、未动 /retro/ 反代、未动其它工作区、未重建 portal/dist。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| python3 temp/task-113/loadbench.py --users 32/64/128（改后，temp/task-113/after-*.json） | 1536/3072/6144 请求，0 错误；p95 47.1/43.1/47.4 ms（基线 1275/1075/1052 ms）；p50≈20 ms；吞吐 13.5k–66.6k rps。验收 p95<200 ms 达成 |
| 缓存头实测（curl 边缘 8766） | 哈希资产 immutable 且第二次 X-Cache-Status: HIT（门户与 lab3d 各验证）；index.html no-cache 不缓存；/api/health no-store 不缓存；/content/demo-content.json 与 /lab/index.html 条件请求 304 |
| 浏览器缓存实证（HeadlessChrome + nginx 日志对照） | 首次加载全量 200；reload 仅 `GET /` 304，全部哈希资产 0 网络请求（浏览器缓存命中） |
| 安全面回归（边缘，--path-as-is） | /lab/../AGENTS.md、/.git/config、/scripts/serve_lab.py、/lab3d/../AGENTS.md、/lab/.hidden、/data/private/runtime/tutor.json 全 404；/assets/../../AGENTS.md 被 nginx 400 拒绝；跨源 POST /api/tutor 403；CSP：门户入口含 frame-src retro 白名单、资产无、lab3d 保留 unsafe-inline style 与 frame-ancestors self |
| keepalive 跨根序列（单连接 /→content→lab→lab3d→asset→content） | 6/6 200，num_connects=0，内容身份正确 |
| 入口矩阵 | 80/8766/8769 ×（/ 与 /retro/api/status）6/6 200；/api/paper/Pei2019 HEAD/GET 200（153626 字节） |
| systemctl --user kill -9 恢复 | old=56689→new=56986，8 s 内 active，边缘 200；最终重启后 active |
| node temp/task-113/browser-smoke.mjs | 门户 h1「智能算法驱动的药物逆合成路线设计与虚拟仿真合成实验」、旧实验台、/retro/ 全渲染，0 页面报错/0 请求失败。lab3d 首屏为课程目录（canvas 0，无 JS 报错） |
| npm test（根目录） | 179 项，176 通过/3 失败，与既有基线逐字一致（过时 case.html 断言） |
| FLAVOGLYCOLAB_TEST_RESEARCH=0 python3 -m unittest discover -s tests | 改后 100 项 7 失败；用原始 serve_lab.py 对照（temp/task-113/baseline-unittest-failures.txt）同模块 7 失败，集合一致：3 治理（ADR 顺序、restricted-data-git、TASK/REPORT 配对）+4 既有服务端断言。新增守卫测试通过；test_head_no_body 更新后通过。TASK-113/REPORT-113 配对完整；配对测试剩余失败项为并行会话的 TASK-114-r1-fulltext.md 尚无报告（非本任务产生，不越权处理） |

## 与任务合同的偏差
- 合同允许清单追加 tests/test_lab_server.py（缓存合同变更必须同步工程守卫），已在 TASK 文件登记。
- nginx 配置经历一次语法失败（未生效即修复）与一次缓存策略修正（全量缓存→仅哈希资产），均为实施内迭代，最终配置通过 nginx -t 并热重载。
- 发现并修复合同外的潜在缺陷：keepalive 跨静态根污染（HTTP/1.1 暴露）。属本次改动的直接后果，未超出服务代码范围。
- 重启窗口一次 501 如实记录；未做无损切换（合同已声明秒级窗口）。

## 数据、许可与审核门
- research_evaluation：不变。未触碰研究资产与来源字节。
- teaching_case_review：不变。未改科学内容、提示词、证据守卫、导师 slots=2 与每 IP 限速。
- public_teaching_release：不变。本任务为局域网/校园网供应能力运维，不构成公开发布验收；PDF 仍仅经 /api/paper/ 哈希校验通道。

## 已发现但未改的问题
- 真实用户请求 /api/paper/Bouktaib2002 得 404（该来源不在 intro.papers 登记内）——既有行为，未越权处理。
- portal/dist/assets 存在多份历史构建产物（33 文件），未清理。
- 仓库无 Git 提交，test_restricted_data_not_in_git 与 ADR 顺序治理测试失败为既有状态。
- 并行会话新增 TASK-112/TASK-114；TASK-114-r1-fulltext.md 尚无对应报告，治理配对测试因此仍有一项失败，不属本任务范围。
- 导师模型配置缺失（tutor.json 不存在），AI 导师显示未配置；上游扩容不在本任务范围。
- lab3d 旧内核 PDF worker 降级问题沿用 TASK-109 记录，未变。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，无 HEAD 提交，working tree 全部 untracked；未 push、未运行 CI。
- 边缘缓存存于容器内 /var/cache/nginx/flc；容器重建会丢缓存（可再生，无正确性风险）。配置备份：/home/ljx/flc-proxy/default.conf.bak-task113；回滚＝恢复备份并 docker exec flc-proxy nginx -s reload。
- 后端回滚＝停止 flavoglycolab-portal.service 并以原 nohup 方式启动旧代码（原始副本 temp/task-113/serve_lab.new.py 为改后代码；改前代码可由本报告改动清单逆向还原）。
- 哈希资产 immutable 依赖构建文件名含内容哈希（Vite 默认）；若未来构建关闭哈希，需同步调整缓存策略。
- 本机压测不代表跨设备/公网容量；公网路径仍待所有者校外实测（沿用 TASK-106/108 边界）。

## 建议的下一TASK
- 仅建议：为 portal/dist 历史产物清理与导师上游容量评估（若启用 AI 导师）分别立项；不自动实施。
