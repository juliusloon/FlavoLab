import {BENCH_ENGINE as E} from './engine.js';
import {LAB_TEACHING} from './teaching.js';
import {escapeHTML as esc} from '../ui.js';

// 设备页只读视图。增删设备视图改下方注册表；动作在 bench.js，状态规则在 engine.js。
export function createInstrumentPanels(state, {targetName,plannedAmounts=()=>({}),plannedDevice=()=>null}) {
  const p=()=>E.routes[state.route];
  function objectIntro(type,name,copy){return `<div class="object-type">${type}</div><h2>${esc(name)}</h2><p class="object-description">${esc(copy)}</p>`;}
  const button=(command,text,primary=false,disabled=false)=>`<button type="button" data-bench-action="${command}" class="button full-btn ${primary?'primary':'secondary'}" ${disabled?'disabled':''}>${text}</button>`;
  function ingredientList(){const ids=[...p().base,...p().enzymes,...(state.route==='R3'&&state.grown?['qfeed']:[])];return `<ul class="ingredient-list">${ids.map(id=>`<li class="${state.added[id]?'done':''}"><span class="dot">${state.added[id]?'✓':''}</span><span>${esc(E.reagents[id].name)}${state.added[id]?` · ${esc(quantity(id,state.added[id].amount))}`:''}</span></li>`).join('')}</ul>`;}
  function singleOutletPanel(){
    const id=state.selectedReagent,mat=E.reagents[id]||E.reagents[p().menu[0]];
    return `<div class="object-visual"><span class="mini-icon"></span><span>${state.ready?(state.route==='R2'&&state.dried?'接收：样品复溶瓶':'接收：'+p().vessel):'先从容器架取用容器'}</span></div><label class="field"><span>选择试剂</span><select id="reagent-select">${p().menu.map(x=>`<option value="${x}" ${x===id?'selected':''}>${esc(E.reagents[x].name)}</option>`).join('')}</select></label><label class="field"><span>${['methanol','resolvent'].includes(id)?'拟加入量':mat.unit.includes('教学素材')?'取用份数':'目标终浓度 / 活力'}</span><div class="unit-input"><input id="reagent-amount" type="number" step="any" min="0" value="${mat.ref===null?'':esc(plannedAmounts()[id]??mat.ref)}" placeholder="${mat.ref===null?'可留空，标记文献未说明':'输入数值'}"><span>${esc(mat.unit)}</span></div></label><div class="field-hint">${esc(mat.role)}${mat.ref===null?'；缺少复溶体积时不回算浓度。':''}</div><p id="single-quantity" class="hint-box">${esc(quantity(id,plannedAmounts()[id]??mat.ref))}</p>${button('dose','核对用量并加入 ↓',true)}<p class="cap-note">瓶中取用动作为示意。终浓度／酶活不等于移液体积；母液参数未齐全时，不自动补出定量配液方案。</p><hr class="divider"><h3>本组已加入</h3>${ingredientList()}`;
  }
  const quantity=(id,value=E.reagents[id].ref)=>LAB_TEACHING.quantity(state.route,id,value);
  function batchItems(ids){return `<ul class="batch-items">${ids.map(id=>`<li><span>${esc(E.reagents[id].name)}</span><strong>${esc(E.reagents[id].ref)} <small>${esc(E.reagents[id].unit)}</small><small class="quantity-note">${esc(quantity(id))}</small></strong></li>`).join('')}</ul>`;}
  function outletPanel(){
    const next=E.batches(state).find(b=>b.remaining.length),stageAllowed=next?.id!=='feed'||state.grown;
    const active=next&&!state.finished?`<div class="batch-card"><div class="batch-heading"><span>本次加入</span><b>${next.remaining.length} 项</b></div><h3>${esc(next.name)}</h3>${batchItems(next.remaining)}${button('batch-'+next.id,'一次加入'+next.name+'（'+next.remaining.length+'项）',true,!state.ready||!stageAllowed||state.location!=='bench'||state.running||Boolean(state.pipette))}${!stageAllowed?'<p class="batch-note">先完成培养，再将摇瓶取回工作位加入外源槲皮素。</p>':''}</div>`:'';
    const receipt=state.lastBatch?`<div class="batch-receipt"><strong>✓ 上次共加入 ${state.lastBatch.items.length} 项</strong><p>${state.lastBatch.items.map(x=>esc(E.reagents[x.id].name)+' '+esc(x.amount)+' '+esc(x.unit)+'（'+esc(quantity(x.id,x.amount))+'）').join('；')}。</p><span>已写入本组操作记录</span></div>`:'';
    const post=state.sourceFocus==='single'||state.finished||['methanol','resolvent'].includes(state.selectedReagent);
    return objectIntro('取用与加样','试剂瓶取用区','将瓶组拖到反应容器，或点击一次加入并观看取液动画。也可把移液器拖到瓶组先取液，再拖到容器排液。')
      +(state.pipette?'<div class="hint-box">移液器已取液，尚未加入容器。请将移液器拖到容器，或点击移液器排液。</div>':'')
      +active+receipt
      +(!next&&!state.finished?'<div class="hint-box">反应组分已加入，可将容器放入反应设备。</div>':'')
      +`<p class="cap-note">${state.route==='R3'?esc(LAB_TEACHING.medium):'各组分按终体积'+(state.route==='R1'?'100 μL':'10 mL')+'换算。缓冲液与水应在计入底物、酶液和溶剂体积后补足终体积；不可把终浓度当作母液浓度。'}</p><details class="single-dose" ${post?'open':''}><summary>${post?'样品处理加样':'单项取用 / 自定义数值'}</summary>${singleOutletPanel()}</details>`;
  }
  function instrumentGuide(why,steps,note=''){
    return `<details class="instrument-guide" open><summary>用途与操作说明</summary><p>${why}</p><ol>${steps.map(x=>`<li>${x}</li>`).join('')}</ol>${note?`<p class="guide-note">${note}</p>`:''}</details>`;
  }
  function pipettePanel(){
    const groups=E.batches(state).filter(b=>b.remaining.length);
    return objectIntro('取液与排液','移液器','拖到基础试剂瓶组、酶液瓶组或单项瓶取液，再拖到当前容器加入。按钮提供同等操作。')+(state.pipette?`<div class="batch-receipt"><strong>已取液 · 尚未加入</strong><p>${state.pipette.names.map(esc).join('、')}</p></div>${button('dispense-loaded','向当前容器排液（动画）',true)}${button('pipette-clear','清空移液器 / 弃液')}`:`<label class="field"><span>取液来源</span><select id="pipette-source">${groups.map(b=>`<option value="${b.id}">${esc(b.name)}（${b.remaining.length}项）</option>`).join('')}<option value="single">单项瓶：${esc(E.reagents[state.selectedReagent].name)}</option></select></label>${button('aspirate','从选定试剂瓶取液（动画）',true)}`)+`<div class="hint-box">取液不等于加入；排液通过检查后才完成加样。一次瓶组取液合并演示多项操作，母液参数不足时不显示虚构移液体积。每次加样前核对试剂名称、用量与单位。</div>`;
  }
  function rackPanel(){
    return objectIntro('容器与样品','容器 / 样品架',!state.ready?'先取一个本路线适用的容器，在中央工作位开始实验。':'反应后的样品在这里编号，再交接给分析设备。')
      +`<div class="object-visual"><span class="mini-icon"></span><span>${esc(p().vessel)}</span></div><div class="state-line"><span>体系规格</span><strong>${esc(p().volume)}</strong></div><div class="state-line"><span>样品</span><strong>${state.racked?'S01 · '+(state.submitted?'已交接':'在样品架'):'尚未放架'}</strong></div>${!state.ready?button('take','取用容器 → 中央工作位',true):state.processed&&!state.racked?button('rack','将处理后的样品放入架中',true):state.racked&&!state.submitted?button('send','将S01交接给HPLC →',true):`<div class="hint-box">${state.submitted?'S01已交接，点击HPLC检查分析数据。':'容器已取用。按实验步骤操作，处理后再放回样品架。'}</div>`}<p class="cap-note">样品编号关联本路线和操作记录；没有检测资料时，编号不代表已经获得观测。</p>`;
  }
  function vesselPanel(){
    let buttons='';
    if(!state.ready)buttons=button('take','从架中取用容器',true);
    else if(state.location==='bench'&&state.route==='R2'&&state.finished&&!state.terminated)buttons=button('processing-place','放回水浴 → 加热终止',true);
    else if(state.location==='bench'&&!state.finished)buttons=button('move','将容器放入'+esc(p().device),true);
    else if(state.location==='reactor')buttons=button('take',state.finished?'取出容器 / 建立样品':'取出容器 → 中央工作位',true,state.running);
    else if(['termination','cooling','dryer','processing'].includes(state.location))buttons=button('return-bench','取回中央工作位',true,state.heating||state.cooling||state.drying||state.location==='dryer'&&!state.dried);
    else if(state.processed&&!state.racked)buttons=button('rack','将样品放入样品架',true);
    return objectIntro('当前对象',p().vessel,'点击按钮拿起、放入设备，或把场景中的容器拖到反应设备。')
      +`<div class="state-line"><span>位置</span><strong>${esc(targetName())}</strong></div><div class="state-line"><span>规格</span><strong>${esc(p().volume)}</strong></div><div class="state-line"><span>状态</span><strong>${state.running?'流程运行中':state.finished?'反应计划已演练':state.grown?'培养步骤已演练':'待操作'}</strong></div>${buttons}${state.finished&&!state.processed?`<div class="hint-box">${state.route==='R1'?'取出后，通过试剂瓶取用区加入甲醇终止。':'取出样品后，点击样品处理区继续。'}</div>`:''}<hr class="divider"><h3>已加入的组分</h3>${ingredientList()}`;
  }
  function reactorPanel(){
    if(state.route==='R2'&&state.finished)return terminationPanel();
    const culture=state.route==='R3'&&!state.grown,refDuration=culture?12:p().duration,temp=state.settings.temp,duration=state.settings.duration;
    return objectIntro('反应设备',p().device,state.route==='R3'?'摇床固定在后侧独立设备位，摇瓶放入中央夹具后运行。培养与底物加入后的转化分开设定。':state.route==='R2'?'把反应容器放入水浴，先以55°C进行水解，反应结束后以100°C加热30 min终止。':'设置反应条件，放入容器并启动。设备参数与取样计划随操作保留。')
      +instrumentGuide(state.route==='R3'?'控温并摇动培养摇瓶，维持培养与转化环境。':'使反应在设定温度下进行，温度设置与启动是两次独立操作。',['装好并放入对应反应容器。','保存温度与计划时长，再启动设备。','到计划时点停止，取出样品并编号。'],state.route==='R1'?'R1标准方法未明确混匀转速，不自动加上摇动条件。':state.route==='R3'?'37°C培养12 h后加底物。文献以48 h比较结果；不能直接将其解释为加料后再培养48 h。':'反应与终止的温度不同，请分别设置并计时。')
      +`<div class="object-visual"><strong>${state.settings.configured?`${esc(temp)} °C · ${esc(duration)} ${p().unit}`:'设备尚未设置'}</strong></div><div class="inline-pair"><label class="field"><span>温度 <small>°C</small></span><input id="device-temp" type="number" step="any" value="${esc(temp)}" placeholder="${p().temp}"></label><label class="field"><span>${culture?'培养时长':'计划时长'} <small>${p().unit}</small></span><input id="device-duration" type="number" step="any" value="${esc(duration)}" placeholder="${refDuration}"></label></div><div class="field-hint">文献参照：${p().temp} °C、${refDuration} ${p().unit}。${state.route==='R3'&&state.grown?'48 h比较时点与培养12 h分别记录，不擅自确定总历时。':''}</div><button class="subtle" id="fill-device-reference">${plannedDevice()?'带入已确认计划':'填入参考设置'}</button>${button('configure','保存设备设置',false,state.running)}${state.location==='bench'&&!state.finished?button('move','放入当前反应容器'):''}${state.running?button('finish',culture?'快进完成培养步骤 ⏩':'快进到计划取样时点 ⏩',true):!state.finished?button('start',culture?'启动培养':'启动反应',true):button('take',state.sampleTaken?'查看当前容器':'取出样品 → 中央工作位',true,state.location!=='reactor')}<div class="hint-box">时间快进只推进操作演练，不生成反应速率、OD或产物浓度。${state.route==='R3'?'先培养、再外加槲皮素，胞内供糖。':''}</div>`;
  }
  function terminationPanel(){
    let content='';
    if(!state.terminated)content=`${state.location!=='termination'?button('processing-place','将样品放回水浴（终止位）',true):'<div class="status-pill">样品已放入终止工作位</div>'}<div class="inline-pair"><label class="field"><span>终止温度（°C）</span><input id="heat-temp" type="number" placeholder="100" value="${state.heating?'100':''}" ${state.heating?'disabled':''}></label><label class="field"><span>加热时长（min）</span><input id="heat-duration" type="number" placeholder="30" value="${state.heating?'30':''}" ${state.heating?'disabled':''}></label></div>${state.heating?button('heat-finish','快进完成终止加热',true):button('heat-start','启动100°C终止加热',true,state.location!=='termination')}`;
    else content='<div class="status-pill">加热终止已完成</div>'+(!state.cooled?button('cool-start','移到冷却位',true):button('select-processing','查看前处理托盘',true));
    return objectIntro('R2 · 终止阶段','恒温水浴：加热终止','将水浴设为100°C，加热30 min使酶失活，随后冷却样品。')+instrumentGuide('通过加热使酶失活，固定取样时点。',['先完成水解并取出/编号样品。','把样品放回终止工作位，设100°C、30 min并启动。','完成后移至冷却位，再进行提取。'],'分时复用水浴属于本网页教学配置；论文未写具体仪器型号。')+content;
  }
  function coolingPanel(){return objectIntro('R2 · 教学补充','冷却位','加热终止后冷却再转移，避免把热样品直接放入后续处理。')+instrumentGuide('用冷却容器表示样品降温过程。',['移入加热终止后的样品。','完成冷却流程示意。','转移到前处理托盘。'],'论文未指定此处冷却温度、方式或时间；本位为教学衔接，不给虚构参数。')+(!state.cooled?(state.cooling?button('cool-finish','完成冷却示意',true):button('cool-start','放入终止后的样品',true)):button('prep-place','将样品移到前处理托盘',true));}
  function processingPanel(){
    let content='';
    if(state.route==='R1')content=`<div class="hint-box">标准100 μL反应液加入400 μL甲醇终止。通过试剂瓶和移液器完成；此处复用样品转移托盘。</div>${button('select-methanol','选择终止用甲醇',true)}${state.terminated&&!state.racked?button('rack','终止后的样品放架',true):''}`;
    if(state.route==='R2'){
      if(!state.terminated)content=button('select-reactor','先回水浴完成加热终止',true);
      else if(!state.cooled)content=button('select-cooler','先冷却加热后的样品',true);
      else if(!state.extracted)content=`${state.location!=='processing'?button('prep-place','移到前处理托盘',true):''}${button('extract','提取反应产物（示意）',true,state.location!=='processing')}<div class="hint-box amber">提取反应产物，为真空冷冻干燥做准备。文献未说明提取溶剂、方式和体积；本环节学习操作顺序，实际实验按教师提供的方法进行。</div>`;
      else if(!state.dried)content=button('select-dryer','转到真空冷冻干燥机',true);
      else if(!state.redissolved)content=`${state.location==='dryer'?button('prep-place','从设备取出 → 前处理托盘',true):''}<div class="hint-box">干燥后的样品用甲醇重新溶解，便于后续过滤与分析。复溶体积文献未说明，不自动回算浓度。</div>${button('select-resolvent','选择甲醇复溶',true,state.location==='dryer')}`;
      else if(!state.filtered)content=button('select-filtration','进入0.45 μm针式过滤组件',true);
      else content=!state.racked?button('rack','将收集样品放入样品架',true):'<div class="status-pill">样品已放架</div>';
    }
    if(state.route==='R3')content=`<div class="hint-box amber">取转化后的培养样品，编号S01，准备测定槲皮素和异槲皮苷。文献未详细说明黄酮样品提取操作，本环节学习取样与送检顺序。不要使用胞内UDP-Glc或酶活测定的提取配方替代。</div>${!state.processed?button('prepare','准备S01分析样品（示意）',true):!state.racked?button('rack','将S01放入样品架',true):'<div class="status-pill">样品已放架</div>'}`;
    return objectIntro('样品转移与准备','前处理托盘','在托盘上放置样品，依次完成本路线的样品准备步骤。')+content;
  }
  function dryerPanel(){
    const labels={idle:'待装样',loaded:'已装样',prefreeze:'预冻',primary:'一次干燥：升华',secondary:'二次干燥：解吸',complete:'流程已演练'},stage=state.dryStage;
    return objectIntro('独立样品处理设备','真空冷冻干燥机','真空冷冻干燥（Lyophilization / Freeze-drying）：先冻结含水样品，再在真空条件下让冰升华并进一步除去残留水分。')+instrumentGuide('获得便于后续复溶的干燥样品。此过程不等于分离纯化异槲皮苷。',['预冻：让样品中的水冻结。','一次干燥：真空下供给适当热量，使冰直接升华成水蒸气，由冷阱捕集。','二次干燥：进一步除去残留/结合水，再取出干燥物。'],'预冻可在外部低温设备完成；此处合并演练不表示机型自带预冻。三个阶段是一般原理说明。论文只写freeze-dried，未给温度、真空度、时长和设备型号。提取溶剂/设备兼容性需查阅实验方法，本页仅演练。真空管仅连接本机的真空机组；处理后的样品通过编号瓶交接给HPLC。')
      +`<div class="dry-phases">${[['prefreeze','预冻'],['primary','一次干燥'],['secondary','二次干燥']].map(([id,title])=>`<span class="${stage===id?'active':stage==='complete'?'done':''}">${title}</span>`).join('')}</div><div class="state-line"><span>当前状态</span><strong>${labels[stage]||'待装样'} · 示意</strong></div>`
      +(stage==='idle'?button('dry-load','转移样品并装入设备',true):stage==='complete'?(state.location==='dryer'?button('prep-place','取出 → 前处理托盘',true):'<div class="status-pill">该阶段已完成，样品已转出</div>'):button('dry-next',({loaded:'开始预冻示意',prefreeze:'完成预冻 → 一次干燥',primary:'完成一次干燥 → 二次干燥',secondary:'完成真空冷冻干燥示意'})[stage],true))
      +`<p class="cap-note">按钮推进的是教学阶段，动画不代表真实工艺或干燥终点检测。</p>`;
  }
  function filtrationPanel(){return objectIntro('R2 · 复溶后处理','0.45 μm针式过滤组件','注射器、针式滤器与收集瓶作为同一组件。将复溶样品推过滤膜，收集滤液。')+instrumentGuide('去除颗粒，准备进入分析仪器；不能据此判定产物纯度。',['样品须先完成甲醇复溶。','将样品转入装有0.45 μm滤器的注射器。','缓慢推注，滤液收集到编号样品瓶，再放架送检。'],'0.45 μm来自Zhang 2015第1259页。膜材及甲醇兼容性未给全，具体耗材须核定。')+(!state.filtered?button('filter','推注过滤并收集（动作示意）',true):!state.racked?button('rack','将滤液样品放入样品架',true):'<div class="status-pill">已收集并放架</div>');}
  function spectroPanel(){return objectIntro('R3 · 可选生长观察','分光光度计（OD600）','在600 nm读取吸光度，用作菌体生长的参考；不能用它测定异槲皮苷浓度。')+instrumentGuide('比较培养状态，需要实际导入的空白和样品吸光度数据。',['选择与样品一致的培养基空白。','准备比色皿与对应样品。','核对是否有实际OD600数据，缺数据时不产生读数。'],'当前只有器材和检查流程示意；未接入真实读数。')+button('od-blank','选择培养基空白',!state.odBlank)+button('od-inspect','检查本组OD600数据',true,!state.odBlank||!state.sampleTaken)+(state.odChecked?'<div class="result-missing">缺本组实际吸光度数据，不能生成OD600或菌体浓度。</div>':'');}
  function hplcPanel(){
    const c=p().cases[state.caseIndex]||p().cases[0];
    return objectIntro('分析设备','高效液相色谱仪（HPLC）','利用色谱柱分离样品成分，由检测器记录信号；峰身份与定量各需相应证据。')+instrumentGuide('确认异槲皮苷并在数据齐全时进行定量。',['处理后样品编号、放架并交接。','选择本路线分析方法、标准品和样品。','有原始色谱、标准曲线及稀释记录才计算浓度。'],'当前无本组实测数据；只展示独立的文献案例。')
      +`<section class="analysis-method"><h3>${LAB_TEACHING.methods[state.route].title}</h3>${LAB_TEACHING.methods[state.route].body}</section>`
      +(state.route==='R2'?button('tlc-info','学习薄层色谱（TLC）操作'): '')
      +`<div class="state-line"><span>本组样品</span><strong>${state.submitted?'S01已交接':'尚未交接'}</strong></div><div class="state-line"><span>本组检测结果</span><strong>尚未提供检测数据</strong></div>${state.racked&&!state.submitted?button('send','从样品架交接S01',true):''}${button('inspect','读取本组样品结果',state.submitted&&!state.checked)}${state.checked?'<div class="result-missing">本组尚无原始色谱、标准曲线与样品稀释记录，不能计算浓度、产率或纯度。没有数据不等于零。</div>':''}<hr class="divider"><h3>独立文献案例 <span class="badge-source">原文报告</span></h3><label class="field"><span class="visually-hidden">选择文献案例</span><select id="case-select">${p().cases.map((x,i)=>`<option value="${i}" ${i===state.caseIndex?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><div class="metric">${esc(c.value)}<small>${esc(c.unit)}</small></div><p class="source-note">${esc(c.note)}<br>来源：${esc(c.source)}</p><div class="hint-box">这是已发表案例，没有绑定为本组样品的观测。改变条件后，不自动生成新的预测产量。</div>${state.checked?'<div class="completion-note"><strong>本组流程记录已完成</strong><p>完成主线任务后继续结果分析。</p></div>':''}`;
  }
  function instrumentOverview(){
    return `<details class="instrument-overview"><summary>仪器说明</summary><p>真空冷冻干燥（常简称“冻干”）= 预冻 + 真空升华的一次干燥 + 解吸残留水分的二次干燥。</p><table><thead><tr><th>仪器</th><th>在实验中做什么</th></tr></thead><tbody><tr><td>恒温孵育设备 · R1</td><td>35°C、30 min标准反应；之后用甲醇终止，无需加热终止设备。</td></tr><tr><td>恒温水浴 · R2</td><td>55°C水解；虚拟配置分时复用同一模型，100°C、30 min加热终止。</td></tr><tr><td>冷却位与前处理托盘 · R2</td><td>冷却为教学补充；提取/复溶使用托盘承接，提取细节文献未说明。</td></tr><tr><td>真空冷冻干燥机 · R2</td><td>独立设备，包含腔体、样品托架、冷阱/真空泵示意；工艺参数需查阅实验方法。</td></tr><tr><td>0.45 μm针式过滤组件 · R2</td><td>甲醇复溶后去除颗粒，再把滤液交接分析。</td></tr><tr><td>恒温摇床 · R3</td><td>控温培养及转化；培养12 h后外加槲皮素，48 h比较时点另记。</td></tr><tr><td>分光光度计 · R3</td><td>OD600作为可选生长观察；不能代替产物检测。</td></tr><tr><td>高效液相色谱仪（HPLC） · 共用</td><td>分离检测样品；切换路线的方法和标准品。TLC用二维组件解释。</td></tr></tbody></table><p>实验前核对试剂、容器和仪器。R1以HPLC和LC/MS分析产物；R2以TLC和HPLC分析；R3以HPLC和LC-MS分析。点击分析设备可学习具体方法。</p></details>`;
  }

  const views={
    outlet:outletPanel,
    pipette:pipettePanel,
    tools:pipettePanel,
    rack:rackPanel,
    vessel:vesselPanel,
    reactor:reactorPanel,
    cooler:coolingPanel,
    processing:processingPanel,
    dryer:dryerPanel,
    filtration:filtrationPanel,
    spectro:spectroPanel,
    hplc:hplcPanel,
    waste:()=>objectIntro('废物处理','废弃物暂存区','示意有机废液与其他废弃物分别收集。具体分类随试剂和实验操作确定，不要求每一步重复点击。')+'<div class="hint-box">将含甲醇等有机溶剂的废液收集到指定容器，使用过的耗材按实验室要求分类放置。</div>'
  };
  return {
    quantity,
    render:(selected)=>instrumentOverview()+(views[selected]||views.waste)()
  };
}
