# 第三批 B：触发与表现来源对照
基线628f3ae，290项测试通过，工作区干净。仅 /home/lyw/isoquercitrin-lab。
|触发|表现状态|颜色/体积来源|守卫与边界|
|---|---|---|---|
|轻点枪身（非控件、非拖拽）|选中→既有tip attach；已装不重复装，有pending提示先排/弃|本地装头序号，不产生Store操作|复用tip意图及原阶段/enroll/pending校验|
|attach/replace接受|idle→lift→move→align→snap→attached；replace先unload|纯视觉几何/约.8s|本地tipAttached在意图接受时已更新；动画phase单独记录，不以动画结束作完成依据|
|aspirate成功回执|对位→下浸→吸收→提离；液柱着色/填充|成功回执lotId、volumeUl；示意容量标尺为当前器材预设档位最大值|失败/重放/旧上下文不播放；不修改库存；瓶液面短暂示意下降后复原|
|ledger.add成功回执|枪头排空、短滴/细流、原有涟漪|成功回执颜色/体积；管内fraction仍只由账本volume/capacity派生|不二次加液，不改变高度映射|
|discard成功回执|清空液柱，不扣库存|成功回执、最新pending状态|与既有守卫一致|
|上下文切换/重置/新操作|清理旧Tween、恢复临时位姿、按最新快照显示|当前上下文与本地装头序号/已接受pending|旧动画不能覆盖新状态；拖拽开始中止旧轨迹但不阻断业务|
|颜色|统一role配色、按累计投料作教学混合倾向|单一liquidPalette常量；仅辨识示意|不写账本/分析，不宣称化学颜色真值或浓度|

拟改：interaction/liquidPalette.ts（新增）、inSceneTypes.ts、inSceneSession.ts、inSceneLayer.ts、practicalScene.ts；scene/pipetteFeedback.ts、operationFeedback.ts、liquidMesh.ts；ui/practicalHud.ts（真单击入口/回执元数据）、taskCard.ts/language.ts按需接提示；新增表现/浏览器测试。
liquidTween.ts现有420ms体积动画可复用，不为颜色或吸液再生成第二套体积；vesselGeometry.ts冻结。
src/lab/*、src/teaching/*、src/advisor/*、src/config/*、package.json、package-lock.json全部不改，已保存初始SHA-256；不改A3机位、E3面板结构及原动作守卫；不加依赖/外部模型资源/AI，不碰ljx或8766。
小步：统一配色/液面能力→装头序列→回执轨迹与滴落→轻点/UI同源接线→测试/验收。
