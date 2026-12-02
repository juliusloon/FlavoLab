# M1：引导框架与动作对齐

本里程碑仅修改 /home/lyw/isoquercitrin-lab。基线提交9d2fc3e。
新增步骤声明、路线预选卡、引导/自由复习开关、左侧步骤条、底部任务卡，并修复沉浸WebGL模式下主动作坞被裁剪隐藏的问题。
相机飞行、唯一目标呼吸光圈、跟随气泡、拖拽路径和动画增强留待M2及后续验收，不在本次实现。

## 唯一事实来源
- steps.ts纯读取现有SOP、snapshot和成功operationHistory；没有dispatch或新Store。
- 只接受result.accepted的凭据，并按实验、实验组、容器/样品和最后一次reset隔离。加样凭据还必须匹配当前SOP的试剂角色。
- doneWhen声明只涉及已有业务动作；阶段完成同时要求现有SOP/样品事实与相应成功凭据。启动只认nextPhase=running的成功操作。
- 选择器材、选择量程、文献设定预选的doneWhen为null，不会打勾。它们只影响当前指令，不写Store/账本。
- 路线卡的预选、引导/复习开关也只存在HUD临时状态。确认“进入模拟操作”后，沿用现有startPractice创建独立练习。
- 对照豁免显示为“本对照无需操作”，不伪造加酶/接种凭据。
- 样品交接与分析资格检查分开；记录证据缺口不表示获得测量或浓度。
- 不自行增加冷却、冻干细分、培养完成、补料时点等业务完成事实。

## 粗动作与原位命令
GUIDE_ACTION_MAP保留getAvailableActions的现有动作ID，不修改其接口或守卫。

| 粗动作 | 原位/界面意图 | 完成凭据 |
| --- | --- | --- |
| reagent.choose | 选中本步试剂 | 无，临时准备 |
| reaction.add | 选量程 | 无，临时准备 |
| reaction.add | retrieve / aspirate / dispense | interaction.retrieve / interaction.aspirate / ledger.add |
| reaction.mix | mix | ledger.mix |
| reaction.place | place / inoculate | interaction.place / sop.inoculation |
| conditions.open | 设备拟设定、commit | 拟设定无；确认认sop.conditions |
| conditions.enter / reaction.review | review / audit | 成功run.transition；按当前阶段选择粗动作 |
| reaction.start | start | 成功run.transition至running |
| samples.open | 取样、独立终止和前处理入口 | sample.collect或quickCollect；处理阶段认sample.handoff |
| hplc.injection | 分析资格入口 | analysis.calculate或关联样品的analysis.gap |
| timeline.open | 当前到期任务 | timeline.execute；查看提醒不完成 |

底部任务卡按每次点击的最新snapshot重新解析动作。业务意图进入原HUD command或inSceneSession；不创建另一套执行流程。原位动作绑定包含实验、组别与revision，旧绑定不能直接复用。
步骤条点击仅定位已有器材；已完成步骤回看不再次提交。现有store.subscribe统一驱动HUD和新组件，沿用原dispose清理。

## 变更文件
- src/teaching/steps.ts：声明、动作映射、纯计算getGuideState。
- src/ui/stepTimeline.ts、taskCard.ts：步骤条和任务卡纯渲染。
- src/ui/language.ts：扩展既有学生文案层。
- src/ui/practicalHud.ts、practicalHud.css：挂载、等价按钮、路线预选与模式开关、动作坞可见性。
- tests/teaching-steps.test.mjs：新增15项逻辑测试；原测试与五组浏览器探针不改。
- 本说明文件。

## 验证
基线npm run build通过，原222项测试通过。
M1最终npm run build通过，npm test共237项通过（新增15项）。
新增测试覆盖五模式映射、临时准备不记完成、成功凭据与试剂角色、拒绝/旧revision/幂等、组别/重置隔离、合法对照、启动与实际取样、文案转义、动作坞裁剪移除。
未更改src/lab、src/advisor、main/app、依赖或脚本；没有操作ljx仓库。
本轮按用户要求未运行浏览器探针或验证GPU渲染/动画，页面视觉与交互由用户本地验收。Vite大包提示仍存在。
