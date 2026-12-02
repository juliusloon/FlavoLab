# 全流程镜头策略重构与验收

项目：/home/lyw/isoquercitrin-lab
基线：eef2bfa；仅本项目，未修改 :87、:8766 或其他仓库。

## 结果与边界
- 相机请求统一进入 guidedScene 中的 requestCamera / cancelCamera 仲裁。CameraMode 为 overview、step_locked、inspect、free、transfer_follow。
- 复用唯一 createGuidedCamera 与既有 Tween Group；基础 SceneAdapter 的 reset/focus/refit/setViewpoint 在包装层均被接管，不调用基础层的相机写入。
- 不新增 Store、账本或业务操作入口。所有 src/lab/* 的 SHA256 与修改前一致；镜头逻辑没有 Store、dispatch 或实验时钟端口。
- 近景使用原对象坐标；不搬动模型，不创建展示用模型。液面近看复用现有只读诊断边界和可恢复剖视。

## 策略矩阵

| 阶段 | 机位与触发 |
|---|---|
| 进入路线 | 命名注册表定义的路线全景；不自动进入第一支试剂近景 |
| 配制、吸排液 | 第一次实际操作/点击返回操作进入组合机位，来源、移液器、反应容器共同取景 |
| 混匀、装载、条件设置 | 独立设备组合位；只有工作站改变才自动取景一次 |
| 运行、到期提醒 | 保持学生自由视角；提醒、账本刷新不拉镜头；点击去操作/返回操作才取景 |
| 取样 | 反应容器、移液器与样品架组合位 |
| R1终止、R2独立加热 | 样品与对应终止设备；R2为独立加热位 |
| 提取、冻干、复溶 | 前处理工作站与当前样品 |
| 过滤 | 过滤组件与当前样品 |
| HPLC | 独立仪器/进样盘机位，不把公共实验台纳入必须取景对象 |
| 明确器材/液面近看 | inspect；返回操作在工作站未变化时恢复进入前的精确位置、target与缩放 |
| 自动长距离搬运 | transfer_follow 使用单次来源—目标走廊组合取景，保留终点与环境参照，不新增逐帧追踪器 |
| 手动拖拽 | 冻结位置、朝向、target及缩放；无排队飞行；越界提示移回或 Esc 取消 |

### 细节
- 普通模型选择、空白选择、试剂选择只处理选择与高亮，不再调用 focusEntity。
- 主工具栏提供返回操作、全景、器材近看、自由查看和缩放。
- 已进入当前工作站后，选量程、重复 prepareOperation、成功加一次液、Store revision 更新均不重置学生缩放。
- request 的 contextKey 不匹配时忽略；旧动作异步清理不能取消新路线相机飞行。
- pointerdown/wheel、失焦、隐藏页面、路线变化、取消动作、dispose/HMR 均释放相机 Tween。
- 系统 prefers-reduced-motion 首次进入即生效，飞行立即到位；自动搬运不进入动态跟随。
- resize 只在安全画面不足时按新旧取景距离比例向外调整，保留学生相对放大程度、朝向和观察目标；重复同尺寸不重飞。

## 取景实现
- renderedCameraBounds 只计入实际可渲染网格：检查祖先 visible、材质 visible/colorWrite/opacity。
- 排除巨大标签、辅助体、零透明拖拽代理本体；代理节点的真实模型子网格仍参与取景；支持实例网格和跨 Vite 模块的 isMesh 标记。
- 不再使用合成台面 patch 撑大近景。
- 按实际 PerspectiveCamera aspect 和真实包围盒角点拟合；包含非对称 HUD 安全边距，只对实际覆盖 canvas 的记录本/动作坞/顶部栏额外留白。
- 最小距离至少 0.18，并结合模型对角线及近裁剪控制。
- 发酵罐全景使用 reaction/equipment/feed-system 注册项；不遍历全场景合并公共台面。其他公共器材仍可能作为真实背景出现在画面中。

## 文件

新增：
- src/scene/cameraPolicy.ts：请求接口与模式。
- src/scene/cameraBounds.ts：可渲染包围盒、HUD安全区、投影检查。
- tests/camera-policy.test.mjs：14项生命周期/实际Store一致性测试。
- tests/browser-camera-policy.mjs：原生指针、拖拽、滚轮、近景返回与失焦测试。
- tests/browser-camera-webgl.mjs：真实Chrome WebGL截图与现有UI路径验收。
- docs/camera-policy-verification.md：本记录。

修改：
- src/scene/guidedScene.ts、guidedCamera.ts：统一仲裁与唯一飞行实现。
- src/scene/stationCamera.ts、operationFraming.ts、contextCloseup.ts、dragFraming.ts、workstationPlan.ts：全流程机位、真实边界、安全区与拖拽冻结。
- src/interaction/sceneDragging.ts：越界提示、失焦/隐藏/Esc取消。
- src/main.ts：实际容器resize统一提交仲裁。
- src/ui/practicalHud.ts、practicalHud.css、guideController.ts、taskCard.ts：明确视图入口、普通选择不飞、当前主步骤与去操作入口。
- tests/A3-camera.test.mjs、F3-F4.test.mjs、H-interaction.test.mjs、workstation-layout.test.mjs、teaching-steps.test.mjs、browser-A3-camera.mjs、browser-H-interaction.mjs：与新策略一致的断言。

读取但未修改：src/interaction/actionChoreography.ts、src/scene/orbitPolicy.ts。
冻结且未修改：src/lab/*；液体网格、容积积分、Tween、容器容量、样品身份、校准和持久化业务未重写。

## 断言变更（未删除门禁测试）
- 自动进入启动前近景 → 路线先全景、明确操作后进入组合位。
- 操作收回自由视角 → 相同工作站保留学生视角与缩放。
- 拖拽后补飞、边缘角度微调 → 拖拽全程姿态不变、不排队追踪。
- 合成台面patch参与近景 → 仅真实原位渲染对象参与。
- 固定55%占屏 → 包围盒角点位于实际安全区域，仍保留最小距离断言。
- 不可见后代撑大的 Box3 → 只检查可渲染对象角点。
- 旧“定位本步器材”文案 → “前往当前操作位”；键盘、转义和不产生完成命令的断言保留。
- 旧450ms镜头与任意缩小20% → 900ms完整飞行及0.18最小距离钳制。
- 原子性、幂等、enroll/pending/preview_stale、合法对照、样品、时钟、分析资格等原有测试均保留。

## 实际验证
1. npm run build 通过；存在既有大于500kB bundle提示，非编译错误。
2. npm test：409/409通过（原有395项+新增14项），最终日志 /tmp/camera-tests-verified.log。
3. 既有 npm run test:browser 五个脚本通过；新增 camera-policy、更新后的 A3 与 H 三个原生浏览器脚本通过。远程Firefox无WebGL，仅作为业务/DOM/真实OrbitControls与指针事件回归依据；各 probe errors 为0。
4. 实际 Chrome 157 / WebGL2 / ANGLE Intel Iris Xe Direct3D11：11张截图，1366×768及390×844窄屏模拟；不是DOM占位图。图库和结构化报告在用户工作区 artifacts/camera-policy/。
5. 真实生产页面路径：
   - 选试剂不改变镜头；输入量程、两次 accepted 吸液/排液后总量20μL，用户缩放不回弹。
   - 液面近看后返回，位置与target按1e-10数值容差恢复；实验快照保持一致。
   - R2实际样品独立启动100°C/30min教学终止；使用现有120倍计时及继续/暂停/完成按钮，随后记录提取、冻干、甲醇复溶，查看过滤位。
   - 为隔离镜头一致性检查与自然时间推进，确认终止前通过现有按钮明确暂停样品处理计时；不是修改历史时间。
   - HPLC明确近看不生成信号、浓度或结果。
   - 发酵罐路线全景、摇瓶接种位、窄屏安全画面。
   - 未捕获到未处理 JavaScript 异常（Runtime.exceptionThrown=0）。

截图编号：01 R1全景；02 配制组合；03 液面近看；04 R2终止台；05 加热处理；
06 提取前处理；07 过滤；08 HPLC；09 发酵罐全景；10 摇瓶接种；11 窄屏。

数据均为明确教学回归状态，使用已有成功业务命令与恢复校验产生，不代表实测仪器数据。

## 验收范围与余项
- 快速切路线、旧请求、取消与失焦的无残留Tween已由自动化/原生指针测试覆盖。
- 真实硬件截图覆盖上述11个画面；未在真实移动设备、Safari及其他GPU上进行视觉验收。
- 长距离自动搬运采用稳定走廊组合位，没有新增连续追逐式镜头动画；后续若需动态轨迹跟随应继续复用此仲裁入口。
