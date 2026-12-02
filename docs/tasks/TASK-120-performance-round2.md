# TASK-120：流畅度与负载能力第二轮修复（客户端自激循环、限速键、启动瀑布、3D 空转、GLB 压缩）

## 合同元数据
- 任务ID：TASK-120
- 状态：Approved（human_direct）
- 基线分支：codex/vue-integration（仓库无提交）
- 基线提交：无（以任务开始时文件内容为基线）
- 授权来源：human_direct（所有者 2026-11-20：“网站还是很卡……尽力提升网页流畅度和响应、负载能力……优化网站架构、代码设计、整个仓库的精简化……但不能改变前端视觉和功能”）
- 人工负责人：所有者（ljx）
- 执行者：Kimi Code agent（含并行实施子代理）
- 修改预算（逐路径允许清单）：
  - `portal/legacy/student/flavo-keyword-tips.js`（仅 MutationObserver 自激修复；图片字节/扫描标记/悬浮卡逻辑不动）
  - `portal/src/App.vue`、`portal/src/services/content.js`（启动链并行化，渲染时序与错误路径不变）
  - `portal/vite.config.js`（manualChunks 拆 Vue vendor；其余配置不动）
  - `portal/dist`（重建产物）
  - `scripts/serve_lab.py`（限速键 X-Real-IP、PDF no-cache/304、read_config mtime 缓存、根路径预解析）
  - `tests/test_lab_server.py`（守卫同步与新增回归）
  - `platforms/lab3d-source/src/**/immersiveScene.ts`（仅隐藏可见性暂停）、`platforms/lab3d-source/vite.config.ts`（manualChunks three）、`platforms/lab3d-source/dist`（重建）
  - `/home/ljx/flc-proxy/default.conf`（仅 gzip_types 追加 model/gltf-binary；改前备份；保留 TASK-117 既有内容）
  - `docs/tasks/TASK-120-*.md`、`docs/reports/REPORT-120-*.md`、`STATE.md`、`docs/operations/lan-site.md`、`temp/task-120/`
- 关联ADR：无（若限速键信任模型成为长期架构再补）

## 目标
消除六路只读调研（2026-11-20，playwright/CDP/并发实测）定位的剩余卡顿根因，前端视觉与功能严格不变：
1. keyword-tips MutationObserver 自激反馈循环（mutation 批每 250ms 翻倍至 157 万条/批、长任务指数增长至 4.4s，正文页 30–60s 后标签页趋于冻结）。
2. 反代后限速键恒为 127.0.0.1，全校师生共享 chat 12/min、evaluate 6/min、全局单评价在途 → 课堂大量 429。
3. 启动 4 级串行瀑布（index→JSON1→JSON2→engine）在高 RTT 网络放大为秒级。
4. lab3d 隐藏 iframe 仍 60fps 满帧空转（BenchPage v-show 路径实测）。
5. GLB 模型 874KB 未压缩传输。
6. PDF 原件 no-store 每次全量重流（最大 4.6MB）。

## 背景与已核实事实
- TASK-113 静态供应链路 p95≈45ms；TASK-115 导师已启用（Strata，slots=2）。
- 调研实锤：拦截 keyword-tips chunk 后路由切换长任务消失；放行后批记录指数增长（A/B 对照）。
- serve_lab 五处限速用 self.client_address[0]；nginx 已设 X-Real-IP=$remote_addr（覆盖客户端伪造头）；8767 仅回环监听。
- /lab/ 壳页仅加载 course-entry.js 跳回 Vue；flavo-keyword-tips.js 经 Vue main.js 引入，/lab/ 遗留页面不加载它。
- lab3d dist 由 scripts/build_lab3d.py 构建；course-catalog.json 被门户消费且多项测试断言指纹一致。
- 并行会话（TASK-116/117 及后续）在 portal/src 功能热区活跃；本任务只碰上述低冲突文件。

## 范围
### 允许项
- 上述允许清单内的最小修复与重建；nginx 热重载（不重建容器）；门户后端 systemd restart。
- playwright/CDP 只读测量与既有测试回归。
### 禁止项
- 任何视觉/功能改变：不动图片字节与 base64、不改扫描标记/悬浮卡行为、不改词典加载时机、不做 transmissionResolutionScale/降帧/按需渲染（近似视觉变化，另批）、不动 zoneExplorer.ts（另授权）。
- 不改 slots=2、证据守卫、提示词、preset；不删 temp/ 证据与冻结资产；不动 FlavoRetro/Strata/其它工作区。
- 不做容器重建、worker 收敛、预压缩直供、内容 JSON 短 TTL 缓存（freshness 与并行测试冲突，列下一轮）。
- 不清理旧哈希资产（REPORT-096 留存政策）。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 冻结 legacy 共享模块（Vue 引入） | portal/legacy/student/flavo-keyword-tips.js | observer 自激修复（最小 diff） |
| Vue 壳层/内容服务/构建配置 | App.vue、services/content.js、vite.config.js | 并行启动＋vendor 分包 |
| 本项目服务代码 | scripts/serve_lab.py | 限速键/PDF 304/配置缓存/预解析 |
| 三维台（TASK-096 登记资产） | immersiveScene.ts、vite.config.ts | 隐藏暂停＋three 分包 |
| 站点边缘 | /home/ljx/flc-proxy/default.conf | gzip_types 一行 |

## 非目标
- 仓库精简执行（审计已完成：temp 归档/旧资产清理/publicDir 治本需所有者确认与并行协调，仅报告建议）。
- 页面级懒加载架构改造（pageHost 同步契约阻碍，且为并行热区）。
- 公网/WAN 真实客户端复测（无校外观察点）。

## 必须执行的操作
1. 四路并行实施（门户前端／后端服务／lab3d／边缘），各自验证后汇总。
2. 安全面与既有测试回归（npm test 176/179 基线；Python 失败集合不高于基线；lab3d 测试与目录指纹）。
3. REPORT-120 与 STATE/lan-site 更新；仓库精简建议分级列入报告。

## 验收标准
- [ ] keyword-tips：正文页停留 12s mutation 批记录不指数增长、长任务 <150ms；关键词下划线与悬浮卡功能回归通过。
- [ ] 限速：经回环带不同 X-Real-IP 的请求各自独立计数；非回环 peer 不信任该头；边缘跨源/守卫面不变。
- [ ] PDF：重复打开 IMS→304，字节与 SHA 门不变。
- [ ] 启动：engine 下载与两个 JSON 重叠（resource timing 实证）；门户各路由渲染与截图一致。
- [ ] lab3d：隐藏 iframe 渲染停止、可见时渲染不变（截图对比）；course-catalog.json SHA 前后一致；lab3d 测试通过。
- [ ] GLB 经边缘 Content-Encoding: gzip，解压字节与原件一致。
- [ ] npm test 176/179；Python 测试无新增失败；三门状态不变。

## 验证
    # 各实施子代理自带测量脚本（temp/task-120/），汇总后主代理复跑关键项
    npm test
    FLAVOGLYCOLAB_TEST_RESEARCH=0 python3 -m unittest discover -s tests
    python3 scripts/build_lab3d.py 前后 sha256sum platforms/lab3d-source/dist/course-catalog.json

## 停止条件
- 任何视觉/功能回归（截图差异、测试新增失败、悬浮卡失效）：回滚对应改动。
- course-catalog 指纹变化：停止 lab3d 发布，报告。
- 并行会话冲突（同文件被改）：停止该文件改动，报告协调。
- 安全面放宽：立即回滚。

## 报告要求
生成 docs/reports/REPORT-120-performance-round2.md，更新 STATE.md 与 lan-site.md。不自动执行下一 TASK。
