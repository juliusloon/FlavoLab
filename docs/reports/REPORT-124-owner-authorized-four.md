# REPORT-124：所有者最高授权四项（证据冷归档、词典图片外置、3D 画质自适应、门户懒加载与 3Dmol 复用）

## 对应任务
- TASK文件：docs/tasks/TASK-124-owner-authorized-four.md
- 状态：Completed
- 基线提交与分支：codex/vue-integration（仓库无提交）
- 结果提交：pending
- 授权来源：human_direct 最高授权（所有者 2026-11-21 对 REPORT-121 遗留四项批示：“你调研后直接解决。你具有最高权限”）

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 冻结 legacy（已批准） | portal/legacy/student/flavo-keyword-tips.js、assets/keyword-tips/{gt.jpg,sus.jpg,udpg.png} | 3 张 base64 图片（261,820B）外置为指纹化资产；文件转 ESM（import.meta.url 解析）；扫描/卡片/事件委托/version 1.8 行为未动 |
| Vue 门户 | portal/src/lab/pageHost.js、engine.js、App.vue；components（注释同步） | Home/Course 保留 eager，12 页改 lazy glob＋preload；sync() 就绪同步语义保留、未就绪走 version 门控不闪空白；对话框 defineAsyncComponent 分包＋nextTick 门控；引擎求值即 preload |
| 冻结 legacy | portal/legacy/student/molecule-viewer.js | 同 moleculeId viewer 缓存（上限 2，脱离 DOM＋2s 最短保留后 idle 销毁）；reattach 恢复视图/样式/观察器；不同分子正常重建 |
| 三维台 | platforms/lab3d-source/src/student/immersiveScene.ts、src/scene/renderQuality.ts | transmissionResolutionScale=.5（防御性，见偏差）；共享自适应 pixelRatio 工厂（120 帧窗、>20ms 降 .2 地板 .75、<14ms 连续 4 窗升 .1）接入 immersive 循环；旧台委托同工厂语义等价 |
| 工程守卫 | portal/tests/keyword-tips.browser.mjs | 过期守卫（等待 1.2/经典供给）同步至 v1.8＋模块供给 |
| 证据归档（仓库外） | /home/ljx/FlavoGlycoLab-archive/temp-cold-20261121/（21 个 tar.zst，689M）＋manifests/logs＋temp/ARCHIVED.md＋11+10 份指针 README | 冷归档库；文件级 SHA256 manifest、tar 列表核对、抽样解包、随机完整解包复验（删除前＋删除后）；符号链接单独登记；task-096 留存证据特别标注 |
| 门户产物 | portal/dist | 重建（旧哈希保留、postbuild 预压缩） |
| 缓存清理 | portal/node_modules/.vite | 可再生缓存删除 |

## 实际操作与观察
1. 三路 coder 子代理实施，期间两次因连接错误中断，盘点磁盘状态后恢复续完。
2. 词典外置：chunk gz 200,143→7,862B（−96.1%）；base64 往返 SHA 3/3 一致；卡片截图像素级一致（harness 3/3、live 4/4）；冷加载不再下载图片（悬停才加载）。
3. 懒加载：阻塞 JS 合计 −44,091B（同源对比 −17.1%，live −15.7%）；12 页 chunk ~34KB 移至首渲染后非阻塞预加载（255–287ms）；DCL 无回归。
4. 3Dmol 复用：home↔intro 切换六腿阻塞合计 1,524→153ms（−90%），单任务峰值 380→112ms；分子截图两组像素级一致。
5. **3D 透射前提被实测证伪**：132 个额外 draw 实为 2048² 阴影贴图通道（sun.shadow.mapSize），immersive 全部器皿 clarity 无透射；transmissionResolutionScale=.5 按合同保留为防御性设置。自适应 pixelRatio 真实有效：端到端（dpr2＋12× 节流）1.6→1.2 降档、近景 25→43fps；空闲总览截图改前后 0/1,296,000 差异。
6. 归档：一期 11 目录（648M）＋二期 10 目录（主代理执行，修正 sed 吞斜杠与符号链接登记两个脚本缺陷后全部通过）；temp 1.2G→122M；7932 文件级 SHA；随机完整解包（task-096 6313/6313、task-102 86/86）删除前后均通过。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| 门户子代理全量回归 | npm test 176/179（#12/17/18 既有）；Python 115 项 7 失败（均在既有基线类：3 治理＋4 既有服务端断言）；live 冒烟 19/19；评分流程 6/6；全路由＋分子＋卡片截图像素级一致 |
| lab3d | npm test 547/547；根 176/179；course-catalog SHA 一致；隐藏暂停保持（draws 0→恢复 281）；自适应模拟 8/8＋浏览器实证；空闲截图 0 差异；零页面报错 |
| 归档验证 | 21/21 tar 列表==manifest；抽样解包全过；随机完整解包全量 SHA 通过；归档 SHA 11/11 复验（一期）＋二期 manifest 全留档；活跃目录 mtime 未变 |
| 主代理收尾 | 两服务 active；导师 configured/live；/ /lab/ /lab3d/ /retro 全 200；最新 index gzip 供应；temp 122M、归档 689M |

## 与任务合同的偏差
- 3D 透射收益为零（调研归因被 WebGL 插桩证伪）——如实更正；.5 设置保留无副作用。
- 懒加载阻塞 gz −15.7%（live）而非模拟 −24%：对话框保关键路径＋CoursePage eager（合同允许的安全选项）；更激进可后续做。
- 词典文件转 ESM-only：经典直挂不再支持（/lab/ 壳页不加载该文件，已实证；守卫已同步）。
- CourseNotebookDialog.vue 有并行改动（SHA 1011f8…）→ 按停止条件冻结该文件，对话框分包在 App.vue 侧实现。
- lab3d 测量期间机器 load≈133（其他用户 CPU 任务），近景帧率数字受外部污染；空闲总览在平稳窗口测得。
- Python 7 项失败含治理配对类（并行会话文档在途所致可能），与改动文件无关。
- 归档库与仓库同盘（合同指定），无异地副本。

## 数据、许可与审核门
- research_evaluation：不变（归档可恢复，证据完整；机器解析与导师边界未变）。
- teaching_case_review：不变（视觉/功能经像素级/字节级验证；懒加载与 viewer 复用语义保留）。
- public_teaching_release：不变。

## 已发现但未改的问题
- /lab3d/models/ GLB 边缘缓存（非哈希 freshness 策略）与内容 JSON 缓存：仍需与并行开发协调发布 purge。
- 弱 GPU 客户端的真实课堂帧率：自适应降档已就绪，但需真机确认；阴影贴图 2048² 是 draw 大户，如需进一步降负载可评估阴影分辨率（视觉影响需批准）。
- 更激进懒加载（CoursePage/dialogs 全 lazy）可再省 ~50KB gz，风险递增。
- 归档库单盘故障域：建议所有者择期异地副本。
- 旧浏览器 QA（test_notebook/scoring/navigation_chrome/task082_homepage）在改前 live 基线即失败（intro 流程已改 retro 交接），非本次回归。

## 遗留风险、仓库与CI
- 分支 codex/vue-integration，无提交，未 push、未运行 CI。
- 并行会话重建门户务必 npm run build（自动预压缩＋保留旧哈希）；vite.config.js 新基线（含 publicDir:false）为共享面。
- 恢复归档：temp/ARCHIVED.md 有通用命令；单目录指针 README 自包含。
- 词典图片为新增资产，若回滚 JS 需同步移除图片引用。

## 建议的下一TASK
- 仅建议：GLB/内容 JSON 边缘缓存＋发布 purge 协同；阴影贴图分辨率评估（需视觉批准）；归档异地副本。不自动实施。
