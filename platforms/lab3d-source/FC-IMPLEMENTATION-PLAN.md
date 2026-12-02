# F → C 实施对照（基线14bfc5f）
基线工作区干净，build通过，322项测试通过。无项目AGENTS.md。
|范围|现状文件/函数|改法|既有批次边界|
|---|---|---|---|
|F1|guideController.position、practicalHud.css|固定左上气泡与讲解卡，缩短浮层文案；拒绝卡不变|只变定位，不改setTeachingGuide协议|
|F2|guidedCamera/fitStationCamera|记录实际投影占比，按路线复核，仅调padding/距离|A3锁定、正面方向、拖拽边界保留|
|F3|taskCard、controlPresentation、inSceneLayer、practicalHud|共享数字步进模型/组件，现有合法预设吸附、pending锁；同一volume intent|不添加业务意图，D3原编排与演示不改|
|F4|practicalHud液面派生、sampleModels|已接受输入作为配制期未知总体积的只读回退，优先已知当前体积，存在输出不虚构余额|不回写账本，不修改B3液体材质和动力学|
|C移液器/枪头盒|commonAssets|分段握持、枪头套、凹孔托盘与显示窗边框|保留吸嘴轴线及既有动画节点|
|C管瓶/酶管|renderAssets|薄示意刻线、空白标记、盖槽；不加数值|保持B3映射算法；C按长径要求收窄R1外形并同步液体profile，不更改账本体积|
|C设备/三线|modelPrimitives、r2/r3/analysisEquipment|浅冷灰壳体、深色操作点、静态教学屏|根坐标与stationLayout不改；壳/运动件分离|
|C清晰度|renderQuality、liveScreen、main|保留AA、pixelRatio≥1与动态质量；更可读短屏文案和背景层次|不加外部资源，不承诺未测GPU帧率|

器材补充与材料方案：
- 移液器：已有Lathe分段、按压钮、退头环；增低面数握持环、深灰吸嘴套和窄窗衬底。
- 枪头盒：已有实例化枪头与透明盖；增孔阵列托盘和洁净枪头盒标签，盖片避开取头口。
- 微量反应管/酶管：已有锥底、铰链盖；增不带数值的浅刻线与窄标签，复用既有profile工厂；R1仅改造型参数并同步液体映射。
- 试剂瓶：保留平滑肩部、盖槽与中文标签，不重复建瓶；去掉无依据的标签附加成分内容。
- 混匀仪/水浴/终止块/摇床：保留工作区、托盘及动件；增强冷灰外壳与操作面层次。
- R3：保留棉塞摇瓶、发酵罐、控制柜及现有管路，不加密集装饰。
- 样品架/HPLC：补层次，沿用两瓶流动相及标签；不生成色谱。
面数/材质数以代码遍历前后同口径实测，材质参数变更在验收记录逐条列旧→新→理由。

冻结：src/lab/*、src/teaching/*、src/advisor/*、src/config/*、D3三个编排/动作模块、vesselGeometry、package与lock。
不新增依赖/模型/HDR/贴图/字体，不读取8766，不修改ljx，不接AI。
先F1→F2→F3→F4，再C器材→容器→设备→清晰度→统计；所有代码经ssh_write_file，写回后build。
数值/方案缺失不代填：R1固定100+400规则不改；R2复溶未知不增加臆造数字；R3培养与补料仅已有计划量可操作。
