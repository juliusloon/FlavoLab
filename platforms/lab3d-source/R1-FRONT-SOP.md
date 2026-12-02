# R1 前段步骤—操作—intent—守卫对照表
基线 7c3b84a。仅配制至启动；逐项移液顺序为课程安排，不冒称文献规定顺序。
数值从既有 SOP、母液、账本派生；母液与移液体积属教学计划，文献反应条件另行标注。
|步骤|学生操作|意图 / 提交|前置 / 拒绝原因|
|---|---|---|---|
|开始练习|创建独立教学实验|sop.enroll → assembling → interaction.enroll|不得升级历史已投料实验；提示新建练习|
|缓冲液|选批次、调档、吸液、排液|volume（本地）→ interaction.aspirate → ledger.add|本批次量程、顺序、库存、容器；无吸液凭据不能排液|
|底物辅酶|依次槲皮素、蔗糖、UDP|同上|当前子项、目标量、DMSO预算；未知参数不作零|
|双酶|从冰盒取用两种酶，分别吸排|interaction.retrieve → aspirate → ledger.add|完整组取酶在先；无酶组合法跳过，不提示漏酶|
|补足体积|按剩余量选择纯水档位|volume → aspirate → ledger.add|按当前目标余量；旧批次/旧账本须重选|
|混匀|操作反应管|ledger.mix|成功回执才呈现轻摇，不以动画判完成|
|入设备|拖动或文字放置|interaction.place|试剂、体积、混匀齐备；否则指引缺项|
|条件确认|调温/文献设定、确认|本地 temperature/ph/rpm → sop.conditions|已放置；温度/pH/转速须既有校验通过；拟设定不算保存|
|另一组|切至合法对照重复前段|独立 group 上述意图|不得串账；保留已准备组|
|审核|核对各组启动条件|audit → configuring → ready|validateStart/validateSopStart/各组账本/计划版本；拒绝不部分更新|
|启动|设备或文字 Start|run.transition running|审核通过；仅到此结束本批探针|
枪头安装/量程/聚焦为可丢弃表现状态，无新业务字段；装头提示不得替代或绕过现有守卫。
所有拒绝均为现状/原因/下一步三行提示；最终裁决只认 accepted dispatch。
