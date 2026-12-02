# 第三批 E：信息归属对照与改动边界
基线 5742f84，工作区干净，277项测试通过；远程 /home/lyw/isoquercitrin-lab。
|现有信息块|重复来源/实际状态|重构归属|
|---|---|---|
|任务卡反馈+旧dock-heading反馈|两个 data-feedback 节点，旧heading在引导模式隐藏|合并为单一稳定 aria-live 节点，模式切换复用|
|组名、完成数、当前机位|任务卡+独立heading+视口机位名|任务卡顶部状态条；机位只读，复位仍在左工具栏|
|标题、instruction|已来自GuideState|保留一句指令，完成判定与intent不变|
|主按钮、弃液、定位|主操作区有其他折叠穿插|主区只保留主按钮和最多两个次按钮；预留空模式切换挂载点|
|试剂/量程大chips、剂量四段|任务卡常显；旧data-dose仅自由复习；3D是同源另一个操作表面|任务卡收敛紧凑状态行与小chips；自由复习控件放折叠；不删任何意图|
|设备状态、装头提示|独立段落占高|状态徽标、小字提示，不新设门禁|
|front-checklist|全部明细直接显示|仅多试剂时渲染默认折叠摘要，单试剂无重复清单|
|guide-basis+guide-missing|两个折叠|合并“详情与依据”，缺项提示圆点、逐条定位保留|
|guide-equivalent-controls|已有默认收起，部分剂量已去重|保留“文字操作（兜底）”，同源enabled/原因/intent，更新后保持展开状态与键盘焦点|
|日志/时钟|右侧记录本和右下小入口|保留原入口，不在主按钮区重复|
|布局覆盖|多段历史CSS限制106px内部滚动|整理任务卡样式，桌面顺序清晰、窄屏主按钮易点、仅展开区内部滚动|

执行小步：信息架构合并 → 单反馈/控件去重 → 折叠状态与焦点 → 样式精简 → 窄屏/文字全流程回归。
仅改 src/ui/taskCard.ts、practicalHud.ts、practicalHud.css，必要文案复用language.ts；测试和本文档按需新增/更新。
src/lab/*、src/interaction/*、src/scene/*、src/teaching/*、src/advisor/*、main/app、文献规则与package文件全部冻结并已保存SHA-256；不改业务守卫、intent、enabled来源或回执判定。
不新增依赖、框架、模式功能或后端；不接AI、不触碰ljx/8766。第三批D模式仅预留空挂载点，不实现。

基线浏览器测量（1440×900，R1）：choose/range/pending任务卡按钮总数13/10/10；details总数3/3/2，均默认关闭；反馈节点2。可见按钮另按关闭折叠祖先排除后统计；不能把隐藏旧dock当作同时显示。
