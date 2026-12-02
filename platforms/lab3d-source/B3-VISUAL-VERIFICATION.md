# 第三批 B：装头与液体可视化验证
项目 /home/lyw/isoquercitrin-lab，基线628f3ae。只增强教学表现与接线，不新增业务规则。
先行触发意图—表现状态—颜色/体积来源—守卫对照：B3-VISUAL-PLAN.md（编码前提交50c516d）。

## 提交与文件
- 50c516d：先行对照与冻结边界。
- 06e75a2：统一教学配色、液面目标色过渡与可见弯月面高光。
- 4188716：分步装头/换头、成功回执吸排轨迹、滴落与本地视觉元数据接线。
- 7f9a4c8：活塞与液柱联动、复位/点击边界测试、原生指针探针与A3入口一致性。
- 最后test(B3)提交：真实场景与Store体积/颜色一致性。
- 本验收记录独立提交。

新增：
- src/interaction/liquidPalette.ts
- tests/B3-visual.test.mjs
- tests/browser-B3-liquid.mjs
- B3-VISUAL-PLAN.md、B3-VISUAL-VERIFICATION.md
修改：
- src/interaction/controlPresentation.ts：仅真实枪身轻点的意图映射；不把所有选择/拖拽当作点击。
- src/interaction/inSceneSession.ts、inSceneTypes.ts：本地装头序号/复位标识、已接受pending的视觉信息，tip仍走既有准入与pending校验。
- src/interaction/inSceneLayer.ts：分步表现的sync/play接线、源液面引用、拖动开始取消旧轨迹、清理监听器。
- src/interaction/practicalScene.ts：统一瓶色、路线初始色、运行时混合倾向色、读取既有体积Tween，不另计体积。
- src/scene/pipetteFeedback.ts：装配/换头/吸液/排液表现状态，成功回执去重、上下文/复位清理、减少动态处理。
- src/scene/operationFeedback.ts：成功回执附加纯视觉批次/颜色/体积信息。
- src/scene/liquidMesh.ts：目标颜色过渡与薄高光轮廓；不改体积—高度算法。
- src/ui/practicalHud.ts：枪身真单击入口、统一配色与回执元数据、教学示意口径，文字入口继续复用perform并收回自由查看。
- tests/batch1-front.test.mjs：旧固定液柱断言更新为体积比例。

## 冻结核验
src/lab/* 全部未改动，包括Store、账本、样品、分析、时间轴、SOP、状态机、交互协议、共享业务类型与适配器。
src/scene/vesselGeometry.ts 未改动且SHA-256通过；src/scene/liquidTween.ts 未改动，沿用420ms体积过渡。
src/teaching/*、src/advisor/*、src/config/*、package.json、package-lock.json哈希全部通过。
第三批A的guidedCamera/guidedScene/orbitPolicy/stationCamera/dragFraming/workstationPlan没有改动；main.ts也未改动。未改E3面板结构/动作资格。
无新增依赖、外部glTF/图片/HDR、模型服务、密钥或第二套Store。ljx与8766未触碰。

## 单一配色表
|角色|颜色|
|---|---|
|buffer|#9fd8e8|
|water|#eef6f8|
|quercetin|#e8c87a|
|sucrose|#d7ece9|
|udp|#c8b6ec|
|ugt/sus/rhamnosidase|#9fd3c7|
|methanol|#f2f6f7|
|dmso|#d9e6f2|
|medium|#e6d2a6|
|rutin（兼容现有R2）|#e0cb8b|
|无法识别的来源|#b6ccd4|
均为教学示意色，不来自文献显色或学生实测。全局及相关器材悬停口径为“教学示意配色，非实测浓度与颜色”。

## 装头迁移与边界
- 真实枪身轻点：未装头且当前原位练习可操作时，经同一个tip attach意图；控件点击、拖拽选择与普通文本选择不冒充枪身轻点。
- 已装头的普通轻点不重复装；pending时请求装/换头仍由既有Session拒绝并给大白话提示，未增加Store字段。
- attach：idle→lift→move→align→snap→attached，约.8–.9s。先从盒内指定孔位升起，再移动/下降插接、下沉回弹；临时孔位光圈完成后移除。
- replace：先unload约.12s，再上述序列；本地视觉序号确保已装头时也能播放更换。
- 严格区分：tipAttached仍在既有tip意图接受时更新；装配phase记录视觉进度。没有用“动画播完”更新实验步骤或业务完成凭据。动画结束只进入视觉attached态。
- 换路线/组、同一run重置、中途新回执或拖动会取消旧轨迹、恢复源液面/临时位姿。卸下/装上不扣库存、不计为加样。

## 吸排液与fraction
- 只处理accepted=true、当前contextKey、未重放的回执。UI观察器从成功操作记录取lotId与volumeUl；拒绝/旧上下文/重放不生成新装填。
- 枪头示意填充fraction=volumeUl/scaleUl，限制到[0,1]；scaleUl为既有器材预设档位列表的最大值，仅作视觉标尺，不宣称实物枪头容量/校准结果。例如R1 10μL/50μL=.2。缺失或非有限依据返回null，不再使用无依据的固定65%。
- 轨迹为对位→下浸→吸收→提离；主要竖直移动，填充阶段活塞随液柱上升；总节奏随填充分数轻微变化。源瓶液面仅短暂下降.015示意fraction后恢复，既不表示库存定量，也不扣库存。
- 滴落为accepted addition后的约.4s对位/排空/短滴落，复用既有涟漪；枪头排空。discard仅清空，不改变原有库存规则。
- 反应管fraction依旧仅由账本nominalVolumeUl/capacityUl驱动既有liquidTween；液滴、涟漪、颜色不再增加体积。
- 反应管颜色按累计成功投料体积对统一教学色作温和加权，仅为混合倾向色；不预测实际化学显色、不写回账本/分析。颜色过渡约450ms。
- 锥底反应管的fraction→height仍调用原createVolumeTable/heightForVolumeFraction/radiusAtHeight；没有修改映射。
- 无色液体保留半透明高光与薄弯月面轮廓；未知液量仍隐藏并保留null。
- 减少动态时直接就位、直接设置最新液柱/颜色，跳过位移和滴落。不会等待动画推进时钟或解除守卫。
- 快速连续业务操作以最新成功状态为准，取消已过时视觉轨迹，不排队播放错误的旧填充。

## 实际验证
- npm run build：tsc+Vite通过，保留原有大包提示。
- npm test：302/302通过；基线290，新增12项，无删除门禁断言。
- 新增单测覆盖：配色/角色映射，fraction边界/未知值，装头与换头各phase，上下文和同run复位，接受/拒绝/重放/旧回执，吸液完整轨迹、源液面恢复、排液滴落不二次加体积，减少动态，颜色不污染另一容器，非线性高度映射不变，枪身意图门禁、本地装头不记账、pending信息来源。
- 真实场景+Store集成测试：缓冲液/槲皮素成功输入后反应管fraction等于账本比例、颜色等于相同投料的教学混合色；播放25帧后业务快照不变；没有分析结果。
- browser-B3-liquid：真实Firefox DOM与原生指针/射线，枪身轻点装头，控件/拖拽不误装，装头各阶段、彩色液柱.2、对位/下浸/吸收/提离、排液滴落、pending禁止更换；真实页面文字装/换头不改业务快照，文字入口自动收回自由查看，实际加样只记一次；0脚本错误。
- browser-A3-camera：正面机位、锁定、触屏缩放不平移、中央拖动稳定、自由查看/回位、右键不误平移通过。
- browser-E3-panel：单一反馈、折叠/焦点、键盘、窄屏、文字兜底与计时入口通过。
- browser-batch1-front：R1完整组与无酶对照两组100μL，51次主动作至running，装头不记账、无虚构分析记录。
- browser-p0-regression：吸排/弃液原子性、动作区/模式切换、窄屏通过。
- browser-in-scene-probe：原生射线、连续吸排拖拽、上下文取消、滑杆通过。
- browser-p1-controls、browser-batch1-drag、browser-p1-native-probe通过。
九项浏览器探针最终均0新增脚本错误。git diff --check及冻结哈希全部通过。

## 旧断言变化与排查
仅tests/batch1-front.test.mjs的视觉数据断言：
- 旧：成功aspirate不提供体积依据，液柱固定.65。
- 新：显式教学回执volumeUl=10、scaleUl=50，液柱=.2。
- 理由：本批要求按体积比例显示，不能继续无依据地固定65%。原拒绝、旧上下文、去重、弃液、清理检查全部保留；新增缺元数据必须null的测试。
类型检查发现角色表缺rutin分支，以及视觉元数据类型声明写入顺序问题，均补齐明确类型后构建通过，未使用any/ts-ignore。
首次新模块导入时Vite开发依赖缓存短暂报过期动态模块错误；刷新后恢复，最终全部浏览器探针通过，没有把该失败当成验收通过。
复位时未装头但仍有吸液轨迹的情况，增加只读本地visualResetKey清理，未新增业务字段。

## 人工GPU点验
远程Firefox无WebGL2，自动验证真实DOM/指针及CPU几何状态，不宣称真实GPU透明度、遮挡、标签可读性或动画像素验收通过。
1. 进入R1，选当前试剂，在固定正面机位轻点枪身；看盒孔高亮、取头→对位→插入→卡扣，检查任务卡提示/反馈。
2. 用文字按钮更换枪头，看卸下再装；检查业务JSON无新加样/扣库存。
3. 选5/10/20等合法量程吸液，查看蓝/浅黄/紫/青绿液柱、下浸和提离；确认已吸量与任务卡一致。
4. 拖到反应管排液，观察短滴落、涟漪、液面按实际账本增量升高，颜色平滑过渡。
5. 试非法顺序、未取酶、重复吸液、旧预览；确认无新的填充/加液，出现三行提示；已有合法反馈不作为新操作凭据。
6. pending时轻点枪身/尝试更换应拒绝；弃液清空且不扣库存。
7. 检查水/甲醇高光轮廓、低画质可见性；颜色均为教学示意。
8. 切组/路线、同组重置、动画中拖动或快速连续操作，旧动画不覆盖新上下文；减少动态直接就位。
9. 确认A3镜头不随枪身动画晃动，E3主按钮/折叠不回退。

不实现：真实化学显色/浓度真值、枪头实物容量校准、外部模型/贴图、自动编排新模式、定量结果或AI/8766集成。后续任务若自动编排，继续复用既有perform→accepted回执→同一play轨迹，不另建记账路径。完成后停止，等待验收。
