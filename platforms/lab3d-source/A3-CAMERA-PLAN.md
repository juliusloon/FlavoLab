# 第三批 A：步骤机位与冻结边界
基线 ca05585，282项测试通过，工作区干净。用户补充：机位最好正面。
只读核对：仪器屏幕与按钮在模型+Z前面；旧fly固定(1,.65,1.3)斜侧；旧拖动每帧同时平移相机与target，最高.025m/帧。
|步骤/操作|机位对象集合|取景与锁定|
|---|---|---|
|缓冲液/底物辅酶/补液|当前候选试剂、reaction、pipette、tip-box|世界+Z正面，轻俯角(0,.42,1)，逐角点fit；最小距离max(.18,包围盒对角线×1.6)|
|取酶/酶液加样|当前酶管、reaction、pipette、tip-box、ice-box|取酶正面组合位，避免只看冰盒或瓶底|
|混匀/入设备/条件/审核/启动|reaction、equipment（含面板）|混匀与设备正面位；Tween约.75s，减少动态直接定位|
|自由查看|暂时解锁rotate/pan，zoom保留|操作或步骤切换收回；拖拽期间不飞行，松手后必要时回本步组合位|
|回到本步机位/窄屏/工具折叠|复用相同组合包围盒|不回全台；按新aspect重新fit|
|拖动中|不移动camera；普通画面内target不变|仅边缘小幅target补偿，单帧与整次手势有界，松手即停|
启动后的已有样品/分析视角保持原流程，本批不新增取样链路。
预设上下界以fit距离派生，最小不低于.18；默认引导rotate=false、pan=false、zoom=true；自由模式统一柔和灵敏度，右键不绑PAN，平移用中键/Shift+左键/双指自由查看。
参数拟用：damping=.10、rotate=.55、zoom=.6、pan=.5、polar=.35..1.48。
新增/修改：scene/workstationPlan.ts、guidedCamera.ts、guidedScene.ts、orbitPolicy.ts(新增)、dragFraming.ts(新增)，interaction/sceneDragging.ts，main.ts，ui/practicalHud.ts、guideController.ts、practicalHud.css；相关测试与本文档。
src/lab/*、src/teaching/*、src/advisor/*、src/config/*、package文件全部冻结，已保存初始SHA-256；不改dispatch、意图内容、守卫或完成判定。不新建Store、不加依赖、不接AI、不碰ljx/8766。
提交按组合机位→锁定解锁→拖动补偿→灵敏度/布局→测试记录；每写回构建，测试不回退。改变旧镜头行为断言逐项记录，不删除门禁测试。
