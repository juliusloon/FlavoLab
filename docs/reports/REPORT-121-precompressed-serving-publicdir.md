# REPORT-121：预压缩静态供应与门户 publicDir 死重治本

## 对应任务
- TASK文件：docs/tasks/TASK-121-precompressed-serving-publicdir.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration（仓库无提交）
- 结果提交：pending
- 授权来源：human_direct（所有者长程指令：提升流畅度/响应/负载能力，优化架构/代码/仓库精简，不改前端视觉和功能）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 构建工具（新增） | scripts/precompress_assets.py | 对 portal/dist/assets、lab3d dist（assets/models/根）、legacy/student 的 {.js,.css,.json,.svg,.html,.glb} 生成 gzip -9 .gz 兄弟；mtime 跳过、原子替换、幂等；跳过已压缩类型 |
| 本项目服务代码 | scripts/serve_lab.py | accepts_gzip（含 q=0 拒绝）；serve_precompressed（.gz 由已校验目标派生，200 头完备、HEAD 无体、IMS→304、缺失/过期回退 identity）；静态响应统一 Vary: Accept-Encoding（API 不带）；三分派点接入 |
| 构建钩子 | portal/package.json:9、scripts/build_lab3d.py:20-21 | postbuild 与 lab3d 构建末尾调用预压缩脚本 |
| 工程守卫 | tests/test_lab_server.py:583-804 | PrecompressedServingTests 10 项（fixture 树，不依赖真实 dist） |
| 构建配置 | portal/vite.config.js:16-18,49 | publicDir:false（停止复制 7.7M lab3d 旧快照）；dev /lab3d/ 代理→127.0.0.1:8767（照抄 /lab/ 先例）；新基线 SHA 486c8310…05ef |
| 门户产物 | portal/dist | 重建（index.html SHA 与改前一致，src 无并行混入）；删除 portal/dist/lab3d 死重（−7.7M，生产不可达实证后删，源快照 portal/public/lab3d 保留）；198 个 .gz 生成 |
| 边缘缓存 | /var/cache/nginx/flc | 一次性清除旧 identity 变体（可再生），使全部资产走预压缩变体 |
| 验证工件 | temp/task-121/{precompress,publicdir}/ | bench.py/bench_asyncio.py/verify_edge.py、前后截图与 SHA、验证记录 |

## 实际操作与观察
1. 两路 coder 子代理并行实施；预压缩路首次请求超时中断，恢复后盘点磁盘状态续完（脚本/钩子/serve_lab/测试均已落地，补跑验证）。
2. 预压缩供应机制：后端协商直供 .gz，nginx 对已带 Content-Encoding 的响应跳过 gzip 过滤——无需改 nginx 配置即消除每请求压缩 CPU。nginx proxy_cache 实测尊重 Vary，gzip/identity 两变体各自缓存各自 HIT。
3. publicDir 治本：portal/public 仅含 lab3d 旧快照；publicDir:false 后构建不再复制，dev 经代理看到最新 lab3d（较旧快照更新鲜），生产 /lab3d/ 始终从 platforms dist 供应、行为零变化。
4. 实施期间并行会话多次重建门户 dist；.gz 新鲜度靠 mtime，重压前自动回退 identity，正确性不依赖 .gz 存在。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| verify_edge.py（temp/task-121/precompress/） | 66/66：gzip 头完备＋gunzip SHA==原件；identity 字节一致；两变体各自 HIT；HEAD 无体；gzip 304；穿越/点文件拦截、跨源 403、直请 .gz 不触发协商；/api/health 无 Vary；PDF 200/304/HEAD 不变 |
| 64 并发×4096 基准（bench_asyncio.py，keepalive） | 大 JS 资产改前等效 1313 rps/p95 50.5ms → 改后 **22902 rps/p95 3.85ms（17.4×）**，达标 ≥10k rps、p95<20ms；nginx CPU 由 5 worker 100% 降至容器 ~20–26% |
| bench.py（Python 线程客户端） | JS 1750.7→4057.4 rps、p95 39.8→31.0ms；GLB 949.8→1076.3 rps、p95 105→76.7ms（线程客户端自身 GIL 瓶颈，如实记录） |
| 预压缩统计 | 198 个 .gz（portal 80/lab3d 40/legacy 78），二次运行全 skipped（幂等）；GLB 压缩比 0.219 |
| 单元测试 | 新增 10/10；Python 全量 115 项失败集合与 temp/task-113 基线 7 项完全一致；npm test 176/179 基线 |
| publicDir 验证（temp/task-121/publicdir/） | dist −7,922,867B；index.html SHA 不变；生产各入口 200 且字节一致；/lab3d/index.html SHA=platforms dist（非旧快照）；vite dev /lab3d/ 代理 200（测完即停）；浏览器冷/热零报错、首页截图 cmp 字节一致 |
| 浏览器（预压缩路） | 门户冷/热零报错、首页截图 PNG SHA 与改前一致；lab3d 渲染正常、哈希资产全 gzip 200 |
| 主代理收尾 | 清除旧缓存变体后 gzip MISS→HIT 实证；/ /lab/ /lab3d/ /retro 全 200；导师 configured/live；两服务 active |

## 与任务合同的偏差
- 基准达标以 asyncio 客户端为准（22.9k rps）；Python 线程客户端受自身 GIL 限制未达 10k，两组数字均如实记录。
- GLB rps ~1.1k 未达 10k：/lab3d/models/ 不在 nginx 哈希缓存 map（非哈希文件名），每请求穿透后端；预压缩已降传输 4.2×、p95 −27%。边缘缓存需改 nginx 缓存策略（非哈希文件 freshness 权衡），超出本合同，列遗留。
- 旧 identity 缓存变体清除由主代理收尾执行（子代理仅定点清 4 键避免影响并行测量）。
- 边缘 nginx 剥离 304 的 Content-Length（后端直连语义正确）；identity 响应重复 Vary（上游+gzip_vary）无害。
- 未跑全量 npm run build/build_lab3d.py（避免 dist churn）；postbuild 从 portal cwd 实测 OK，build_lab3d 尾调用 py_compile 通过。

## 数据、许可与审核门
- research_evaluation / teaching_case_review / public_teaching_release：均不变。字节级一致性经 SHA/截图实证；守卫/slots/限速/PDF 通道未动。

## 已发现但未改的问题
- /lab3d/models/ GLB 边缘缓存（非哈希名 freshness 策略）与内容 JSON 短 TTL 缓存：需与并行开发 freshness 协调，另立项。
- worker_processes 96→8 收敛：预压缩后 nginx CPU 已 ~25%，不再必要（容器重建风险大于收益）。
- 页面懒加载架构（pageHost 同步契约）、3Dmol viewer 复用（engine.js 并行热区）、keyword-tips 图片外置（冻结字节）、lab3d 透射降分辨率（近似视觉变化）：待并行合入或所有者批准。
- temp/ 冷归档（~950M 可归档）、handoff 冗余副本 147M、旧哈希“发布 7 天后清理”政策：需所有者确认归档位置与政策变更。
- portal/tests/keyword-tips.browser.mjs 过期（等待 1.2 而冻结文件 1.8），基线即失败，待同步。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，无提交，未 push、未运行 CI。
- 并行会话重建门户须用 npm run build（postbuild 自动预压缩）；自定义构建命令需自行调用 scripts/precompress_assets.py，否则新资产暂走 identity＋边缘现 gzip（正确但慢）。
- vite.config.js 新基线 SHA 486c8310…05ef；回滚 publicDir 需同时恢复 dev 代理与重建。
- serve_lab 基线备份 temp/task-121/precompress/；回滚＝恢复备份＋restart（.gz 存在与否均正确）。
- 本机基准不代表公网 WAN；真实课堂体感待用户反馈。

## 建议的下一TASK
- 仅建议：GLB/内容 JSON 边缘缓存策略（含发布 purge 协同）；temp 冷归档与旧资产清理政策（所有者批准）；懒加载架构改造（并行合入后）。不自动实施。
