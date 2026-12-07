/* 流程状态与规则：不计算化学动力学，不生成样品观测。 */
export const BENCH_ENGINE=(()=>{
  const reagent=(name,ref,unit,role)=>({name,ref,unit,role});
  const R={
    buffer75:reagent('磷酸缓冲液 pH 7.5',50,'mM','反应缓冲体系'),
    quercetin:reagent('槲皮素',1.25,'mM','R1底物'),
    udp:reagent('UDP',0.25,'mM','供体再生组分'),
    sucrose:reagent('蔗糖',200,'mM','供体再生底物'),
    dmso10:reagent('DMSO',10,'% v/v','总溶剂比例，含母液带入量'),
    ugt:reagent('AtUGT78D2',70,'mU/mL','糖基转移酶，最后加酶'),
    sus:reagent('GmSUS',120,'mU/mL','蔗糖合酶，最后加酶'),
    buffer65:reagent('磷酸钠缓冲液 pH 6.5',50,'mM','水解反应缓冲体系'),
    rutin:reagent('芦丁',20,'mM','R2底物'),
    dmso5:reagent('DMSO',5,'% v/v','方法与图注采用5%'),
    rham:reagent('α-L-鼠李糖苷酶',1.2,'U/mL','最后加酶，注意U与mU'),
    medium:reagent('预制摇瓶培养基',1,'份（教学素材）','按所列配方预制，装液体积由教师确定'),
    cells:reagent('预制BS400G工程菌',1,'份（教学素材）','细胞数量和接种体积未定量'),
    qfeed:reagent('外加槲皮素',10,'g/L','先培养，再加入底物'),
    methanol:reagent('甲醇',400,'μL','R1标准反应终止'),
    resolvent:reagent('甲醇（样品复溶）',null,'μL（拟用）','复溶体积文献未说明，可留空'),
    udpglc:reagent('UDP-葡萄糖',1.25,'mM','另一供体方案，不直接加入本示意主线')
  };
  const routes={
    R1:{title:'双酶协同糖基化',short:'槲皮素 · AtUGT78D2＋GmSUS',vessel:'微量反应管',volume:'100 μL标准体系',device:'恒温孵育设备',temp:35,duration:30,unit:'min',base:['buffer75','quercetin','udp','sucrose','dmso10'],enzymes:['ugt','sus'],menu:['buffer75','quercetin','udp','sucrose','dmso10','ugt','sus','methanol','rutin','udpglc'],paper:'Pei 等，2019',doi:'10.1007/s10600-019-02712-9',source:'期刊页454—457；Table 2及Experimental',principle:'用双酶体系给槲皮素加糖，并以蔗糖＋UDP实现UDP-Glc再生。',cases:[{name:'30 min · GmSUS 120 mU/mL',value:'0.45',unit:'mM',note:'AtUGT78D2为70 mU/mL、GmSUS为120 mU/mL；标准体系30 min。',source:'Pei 2019，Table 2'},{name:'30 min · GmSUS 60 mU/mL',value:'0.23',unit:'mM',note:'固定AtUGT78D2为70 mU/mL，改变GmSUS；不是本组实测值。',source:'Pei 2019，Table 2'},{name:'30 min · GmSUS 240 mU/mL',value:'0.53',unit:'mM',note:'离散文献点，不拟合或预测任意酶量下的产物。',source:'Pei 2019，Table 2'}]},
    R2:{title:'芦丁选择性水解',short:'芦丁 · α-L-鼠李糖苷酶',vessel:'约10 mL反应容器',volume:'10 mL反应终体积',device:'恒温水浴',temp:55,duration:90,unit:'min',base:['buffer65','rutin','dmso5'],enzymes:['rham'],menu:['buffer65','rutin','dmso5','rham','resolvent','quercetin','udpglc'],paper:'Zhang 等，2015',doi:'10.1007/s10529-015-1792-6',source:'期刊页1259、1262；方法及Fig. 4／5',principle:'选择性去掉芦丁的末端鼠李糖，保留葡萄糖；不添加糖基化供体。',cases:[{name:'60 min · 正文报告',value:'18.25',unit:'mM',note:'20 mM芦丁；55 °C；1.2 U/mL；报告摩尔转化率91%。',source:'Zhang 2015，期刊页1262'},{name:'240 min · 正文报告',value:'19.87',unit:'mM',note:'报告摩尔转化率99%。Fig. 5仅至90 min，240 min来自正文，不补绘连续曲线。',source:'Zhang 2015，期刊页1262'}]},
    R3:{title:'工程菌全细胞转化',short:'外加槲皮素 · BS400G工程菌',vessel:'培养摇瓶',volume:'装液量由教师确定',device:'恒温摇床',temp:37,duration:48,unit:'h',base:['medium','cells'],enzymes:[],menu:['medium','cells','qfeed','rutin','udpglc','rham'],paper:'Niu 等，2024',doi:'10.1186/s12934-024-02390-5',source:'PDF页4—5、9；培养方法及Fig. 4／5',principle:'先培养工程菌，再加入外源槲皮素，利用胞内UDP-Glc完成转化。',cases:[{name:'10 g/L投料 · 48 h',value:'10.60',unit:'g/L',note:'BS400G摇瓶案例；对槲皮素得率72%为原文报告。',source:'Niu 2024，Fig. 5'},{name:'4 g/L制备基线',value:'5.83',unit:'g/L',note:'原文报告得率97%。4 g/L也有制备基线，不能仅当作降解实验。',source:'Niu 2024，PDF页9，Fig. 4相关实验'},{name:'12 g/L投料 · 48 h',value:'10.66',unit:'g/L',note:'原文报告得率60%。与84 h发酵罐结果分开。',source:'Niu 2024，Fig. 5'}]}
  };
  function fresh(route='R1'){if(!routes[route])throw Error('未知路线');return {schema:2,id:'BENCH-'+Date.now().toString(36).toUpperCase(),route,selected:'outlet',selectedReagent:routes[route].menu[0],ready:false,added:{},location:'rack',placed:false,settings:{temp:'',duration:'',configured:false},started:false,conversionStarted:false,running:false,runPhase:null,grown:false,finished:false,sampleTaken:false,heating:false,cooling:false,cooled:false,drying:false,dryStage:'idle',terminated:false,extracted:false,dried:false,redissolved:false,filtered:false,processed:false,racked:false,submitted:false,checked:false,clock:'尚未启动',caseIndex:0,observations:[],quantitativeResult:null,logs:[],notes:''};}
  const ensure=(condition,message)=>{if(!condition)throw Error(message);};
  const allAdded=(s,ids)=>ids.every(id=>Object.hasOwn(s.added,id));
  function hasMixture(s){const p=routes[s.route];return allAdded(s,[...p.base,...p.enzymes])&&(s.route!=='R3'||!s.grown||Object.hasOwn(s.added,'qfeed'));}
  function log(s,action,detail='',kind='operation'){s.logs.push({at:new Date().toISOString(),action,detail,kind});s.logs=s.logs.slice(-300);}
  function batches(s){const p=routes[s.route];return [
    {id:'base',name:s.route==='R3'?'培养材料':'基础反应组分',ids:p.base},
    ...(p.enzymes.length?[{id:'catalyst',name:s.route==='R1'?'双酶催化剂':'水解催化酶',ids:p.enzymes}]:[]),
    ...(s.route==='R3'?[{id:'feed',name:'外加底物',ids:['qfeed']}]:[])
  ].map(b=>({...b,remaining:b.ids.filter(id=>!Object.hasOwn(s.added,id))}));}
  function act(s,type,a={}){const p=routes[s.route];
    if(type==='aspirate'){
      ensure(!s.pipette,'移液器中已有材料，请先排液或清空。');
      const kind=a.kind==='batch'?'batch':'dose',draft=JSON.parse(JSON.stringify(s));
      ensure(!(kind==='batch'&&a.id==='feed')&&!(kind==='dose'&&a.id==='qfeed'),'槲皮素投料形态需查阅实验方法，请使用试剂瓶投料示意，不预设移液方式。');
      act(draft,kind,{id:a.id,amount:a.amount,amounts:a.amounts});
      s.pipette={kind,id:a.id,amount:a.amount??null,amounts:a.amounts,names:kind==='batch'?draft.lastBatch.items.map(x=>R[x.id].name):[R[a.id].name]};
      log(s,'移液器取液示意',s.pipette.names.join('、')+'；尚未加入反应容器，移液体积需查阅实验方法');return;
    }
    if(type==='dispense-loaded'){
      ensure(s.pipette,'移液器尚未取液，请先拖到试剂瓶。');
      const loaded=s.pipette,draft=JSON.parse(JSON.stringify(s));draft.pipette=null;
      act(draft,loaded.kind,{id:loaded.id,amount:loaded.amount,amounts:loaded.amounts});
      draft.logs[draft.logs.length-1].action+='（移液器排液）';Object.assign(s,draft);return;
    }
    if(type==='pipette-clear'){ensure(s.pipette,'移液器当前为空。');ensure(!s.running&&!s.heating&&!s.cooling&&!s.drying,'设备运行中请先完成当前过程。');s.pipette=null;log(s,'清空移液器','未将暂存材料计入反应容器；弃液归入对应废物');return;}
    if(type==='processing-place'){
      ensure(s.route==='R2'&&s.finished&&s.sampleTaken,'先完成R2水解并取出样品，再放回水浴做加热终止。');
      ensure(!s.heating&&!s.terminated&&s.location==='bench','请把未终止的样品取回中央工作位后放入。');
      s.location='termination';log(s,'放入水浴终止工作位','复用同一水浴模型；只放置，另设100 °C、30 min再启动');return;
    }
    if(type==='return-bench'){
      ensure(s.ready&&!s.running&&!s.heating&&!s.cooling&&!s.drying,'设备过程运行中，不能取出容器。');
      if(s.location==='reactor'){act(s,'take');return;}
      ensure(['termination','cooling','processing','dryer'].includes(s.location),'当前样品不在可取出的工作位。');
      ensure(s.location!=='dryer'||s.dried,'真空冷冻干燥流程尚未结束，请先完成各阶段。');
      s.location='bench';log(s,'取回中央工作位','保留样品编号、处理状态与条件');return;
    }
    if(type==='cool-start'){
      ensure(s.route==='R2'&&s.terminated&&!s.cooled&&!s.cooling,'先完成加热终止，再进行冷却。');
      ensure(['termination','bench'].includes(s.location),'请先取回终止后的样品。');
      s.cooling=true;s.location='cooling';log(s,'移入冷却位','教学补充的转移环节；不预设冷却温度或时间');return;
    }
    if(type==='cool-finish'){ensure(s.cooling,'请先把加热后的样品放入冷却位。');s.cooling=false;s.cooled=true;log(s,'完成冷却流程示意','不代表已测得具体样品温度；后续方法仍需核定');return;}
    if(type==='prep-place'){
      ensure(s.ready&&!s.running&&!s.heating&&!s.cooling&&!s.drying,'请先结束当前设备过程。');
      ensure(s.route!=='R2'||s.cooled,'R2先加热终止并冷却，再移至前处理托盘。');
      ensure(s.sampleTaken,'请先完成反应并取样。');
      ensure(['bench','cooling','dryer','processing'].includes(s.location),'先将样品取回工作位。');
      ensure(s.location!=='dryer'||s.dried,'请先完成真空冷冻干燥。');
      s.location='processing';log(s,'移到前处理托盘','不同处理共用转移容器；不代表都在同一仪器中完成');return;
    }
    if(type==='dry-load'){
      ensure(s.route==='R2'&&s.extracted&&!s.dried,'先完成样品提取，再转入真空冷冻干燥容器。');
      ensure(['processing','bench'].includes(s.location)&&(!s.dryStage||s.dryStage==='idle'),'样品已装载或不在可转移位置。');
      s.location='dryer';s.dryStage='loaded';log(s,'装入真空冷冻干燥样品容器','将提取后的样品装入专用容器，学习预冻、升华与解吸的顺序');return;
    }
    if(type==='dry-next'){
      ensure(s.route==='R2'&&s.location==='dryer','先将提取后的样品装入真空冷冻干燥工作位。');
      const stages=['loaded','prefreeze','primary','secondary','complete'],i=stages.indexOf(s.dryStage);
      ensure(i>=0&&i<4,'本次真空冷冻干燥已完成，或尚未装载样品。');
      s.dryStage=stages[i+1];s.drying=i<3;
      if(s.dryStage==='complete'){s.dried=true;log(s,'完成真空冷冻干燥演练','预冻→一次干燥（升华）→二次干燥（解吸）；温度、压力和时长按教师提供的设备方法设置');}
      else log(s,{'prefreeze':'开始预冻示意','primary':'进入一次干燥：真空升华','secondary':'进入二次干燥：去除残留水分'}[s.dryStage],'基础原理教学；不代表论文报告了具体设备、工艺参数或样品状态观测');
      return;
    }
    if(type==='od-blank'){ensure(s.route==='R3','OD600用于R3的培养观察。');s.odBlank=true;log(s,'选择培养基空白','分光光度计OD600步骤演练；无真实空白吸光度数据');return;}
    if(type==='od-inspect'){ensure(s.route==='R3'&&s.odBlank&&s.sampleTaken,'先设置培养基空白，并建立转化后样品。');s.odChecked=true;log(s,'检查OD600数据','无本次吸光度原始数据，仅保存检查；不生成菌体浓度','check');return;}
    if(type==='batch'){
      ensure(!s.pipette,'移液器中已有材料，请先排液或清空，避免重复加样。');
      const b=batches(s).find(x=>x.id===a.id);ensure(b,'请选择本路线的加样组。');
      ensure(b.remaining.length,'本组材料已全部加入，请勿重复加样。');
      // 全部通过规则后才提交，失败时不留下半包材料或部分记录。
      const draft=JSON.parse(JSON.stringify(s)),items=b.remaining.map(id=>({id,amount:a.amounts?.[id]??R[id].ref,unit:R[id].unit}));
      for(const item of items)act(draft,'dose',item);
      s.added=draft.added;s.lastBatch={id:b.id,name:b.name,items,at:new Date().toISOString()};
      log(s,'一次加入'+b.name+'（'+items.length+'项）',items.map(x=>R[x.id].name+' '+x.amount+' '+x.unit).join('；')+'。按组分依次加入的合并演示；浓度／活力不代表移液体积。');return;
    }
    if(type==='take'){ensure(!s.running&&!s.heating&&!s.cooling&&!s.drying,'设备正在运行，请先完成当前过程。');if(!s.ready){s.ready=true;s.location='bench';log(s,'取用反应容器',p.vessel+'，'+p.volume);}else{ensure(s.location==='reactor','当前容器没有放在反应设备中。');s.location='bench';if(s.finished)s.sampleTaken=true;log(s,s.finished?'取出并建立计划样品':'取出反应容器',s.finished?'S01；对应计划时点，样品量未定量':'移回中央工作位');}return;}
    if(type==='move'){ensure(s.ready,'请先从容器架取用反应容器。');ensure(!s.running&&!s.heating&&!s.cooling&&!s.drying,'设备运行中，不能移动容器。');ensure(s.location==='bench','先把容器移回中央工作位。');ensure(!s.finished,'反应已经完成，请取样和处理，不再重复孵育。');s.location='reactor';s.placed=true;log(s,'将容器放入'+p.device,p.vessel);return;}
    if(type==='dose'){
      ensure(!s.pipette,'移液器中已有材料，请先排液或清空。');
      ensure(s.ready,'请先取用一个反应容器，再取用试剂。');
      ensure(!s.running&&!s.heating&&!s.cooling&&!s.drying,'请先停止或完成当前设备过程。');
      const id=a.id;
      ensure(p.menu.includes(id)&&R[id],'请选择材料菜单中的试剂。');
      const amount=a.amount===''||a.amount===null?null:Number(a.amount);
      if(id!=='resolvent')ensure(amount!==null&&Number.isFinite(amount)&&amount>0,'请填写有效的正数，并核对显示单位。');
      else ensure(amount===null||(Number.isFinite(amount)&&amount>0),'复溶量可留空标记文献未说明；填写时需要正数。');
      if(id==='methanol'){
        ensure(s.route==='R1'&&s.finished&&s.sampleTaken&&s.location==='bench','甲醇在标准反应完成、取出样品后用于终止。');
        ensure(!s.terminated,'该样品已完成甲醇终止。');
        ensure(amount===400,'本示意的100 μL标准体系，参考加入400 μL甲醇。');
        s.terminated=true;
        s.processed=true;
        s.added.methanol={amount,unit:'μL',kind:'termination_plan'};
        log(s,'取用甲醇，终止样品','400 μL；100 μL标准反应的文献参考');
        return;
      }
      if(id==='resolvent'){
        ensure(s.route==='R2'&&s.terminated&&s.extracted&&s.dried,'先完成加热终止、提取和真空冷冻干燥，再用甲醇复溶。');
        ensure(s.location==='processing'||s.location==='bench','先从真空冷冻干燥机取出样品，移到前处理托盘后复溶。');
        ensure(!s.redissolved,'该样品已完成复溶。');
        s.redissolved=true;
        s.added.resolvent={amount,unit:'μL',kind:'student_plan_or_missing'};
        log(s,'甲醇复溶',amount===null?'复溶体积文献未说明，不能回算样品浓度':amount+' μL为学生拟用值，未作为原文规定');
        return;
      }
      ensure(s.location==='bench','请把容器取到中央工作位后加样。');
      ensure(!s.finished,'反应已结束，请执行样品处理。');
      const expected=[...p.base,...p.enzymes,...(s.route==='R3'?['qfeed']:[])];
      ensure(expected.includes(id),id==='udpglc'&&s.route==='R2'?'该路线是水解，不需要糖基化供体。':'该试剂不适用于当前路线，请核对底物和催化体系。');
      ensure(!Object.hasOwn(s.added,id),'该组分已加入；如需重配，请重做本组，不能从反应液中单独移除。');
      if(p.enzymes.includes(id))ensure(allAdded(s,p.base),'先加入底物、缓冲液等组分，最后加入催化酶。');
      if(id==='qfeed')ensure(s.grown,'先完成培养步骤，再加入外源槲皮素。');
      s.added[id]={amount,unit:R[id].unit,kind:['medium','cells'].includes(id)?'symbolic_preset':'target_concentration_or_activity'};
      log(s,'取用并加入'+R[id].name,amount+' '+R[id].unit+'；组分加样示意，不是母液体积');
      return;
    }
    if(type==='configure'){
      ensure(!s.running,'运行中不能改写设备条件，请先结束当前过程。');
      ensure(!s.finished,'本组反应已经完成，不能改写原样品条件；需要重新配一组。');
      const temp=Number(a.temp),duration=Number(a.duration);
      ensure(String(a.temp).trim()!==''&&Number.isFinite(temp)&&temp>=-20&&temp<=150,'请设置有效温度（−20至150 °C）。');
      ensure(String(a.duration).trim()!==''&&Number.isFinite(duration)&&duration>0&&duration<=10000,'请设置有效的正数时长。');
      s.settings={temp,duration,configured:true};
      log(s,'设置'+p.device,temp+' °C，'+duration+' '+p.unit+'；计划参数，非实测读数');
      return;
    }
    if(type==='start'){
      ensure(s.location==='reactor','请先将反应容器放入设备。');
      ensure(s.settings.configured,'先设置并保存设备的温度与时长。');
      ensure(!s.running&&!s.finished,'本组正在运行或已经完成，不重复启动。');
      ensure(hasMixture(s),'反应组分尚不完整，请移回中央工作位补齐。');
      s.running=true;
      s.started=true;
      s.runPhase=s.route==='R3'&&!s.grown?'culture':'reaction';
      if(s.route==='R3'&&s.grown)s.conversionStarted=true;
      s.clock=(s.runPhase==='culture'?'培养':'反应')+'计时已启动';
      log(s,'启动'+(s.runPhase==='culture'?'培养步骤':'反应步骤'),s.settings.temp+' °C；计划'+s.settings.duration+' '+p.unit);
      return;
    }
    if(type==='finish'){
      ensure(s.running,'设备尚未运行，请先启动。');
      s.running=false;
      if(s.runPhase==='culture'){
        s.grown=true;
        s.clock='培养计划 '+s.settings.duration+' h 已演练';
        s.settings.configured=false;
        log(s,'快进完成培养步骤','仅演练流程，不生成OD或细胞生长观测；原方法培养12 h后加底物');
      }else{
        s.finished=true;
        s.clock=(s.route==='R3'?'转化计划时点 ':'反应计划 ')+s.settings.duration+' '+p.unit;
        log(s,'快进到计划取样时点','不模拟真实反应速率，不生成产物浓度');
      }
      return;
    }
    if(type==='heat-start'){
      ensure(s.route==='R2'&&s.finished&&s.sampleTaken,'先完成水解并取出样品，再加热终止。');
      ensure(!s.terminated&&!s.heating&&s.location==='termination','先将样品放入水浴的终止工作位；不要重复加热。');
      ensure(Number(a.temp)===100&&Number(a.duration)===30,'R2原文终止条件为100 °C、30 min；不要与55 °C反应混淆。');
      s.heating=true;log(s,'开始水浴加热终止','100 °C，30 min；同一水浴分时复用为虚拟教学配置，论文未指定设备型号');return;
    }
    if(type==='heat-finish'){ensure(s.heating,'先放置样品并启动终止加热。');s.heating=false;s.terminated=true;log(s,'快进完成加热终止','下一步冷却；终止计时与反应计时分开');return;}
    if(type==='extract'){
      ensure(s.route==='R2'&&s.terminated&&s.cooled&&!s.extracted&&s.location==='processing','先加热终止、冷却，并把样品移到前处理托盘。');
      s.extracted=true;log(s,'提取反应产物（示意）','Zhang 2015期刊页1259明确提及提取；溶剂、方式、体积未给全，只演练处理顺序');return;
    }
    if(type==='dry'){throw Error('请在真空冷冻干燥机依次演练装样、预冻、一次干燥、二次干燥。');}
    if(type==='filter'){
      ensure(s.route==='R2'&&s.redissolved&&!s.filtered&&['processing','bench'].includes(s.location),'先在前处理托盘用甲醇复溶，再进行0.45 μm针式过滤。');
      s.filtered=true;s.processed=true;s.location='filtration';log(s,'0.45 μm针式过滤并收集','推注与收集为动作示意；去除颗粒不等于分离纯化异槲皮苷，更不等于得到定量数据');return;
    }

    if(type==='prepare'){ensure(s.route==='R3'&&s.finished&&s.sampleTaken,'先完成转化并取出样品。');ensure(!s.processed,'该样品已完成前处理状态。');s.processed=true;log(s,'准备黄酮分析样品','培养样品编号S01；黄酮提取细节由教师提供后进行，本次为送检顺序学习');return;}
    if(type==='rack'){ensure(s.processed&&!s.running&&!s.heating&&!s.cooling&&!s.drying,'先完成对应的样品处理；R2需要复溶、过滤。');ensure(!s.racked,'样品已在样品架或已交接分析。');s.racked=true;s.location='samples';log(s,'将样品放入样品架','S01；关联本路线的反应条件与取样记录');return;}
    if(type==='send'){ensure(s.racked&&s.location==='samples','先将处理后的样品放入样品架。');s.submitted=true;s.location='hplc';log(s,'交接S01至分析设备','只有交接记录，未提供本次样品的真实分析数据');return;}
    if(type==='inspect'){ensure(s.submitted,'先从样品架交接样品，再检查分析数据。');s.checked=true;log(s,'学习产物分析方法','本组缺原始色谱、标准曲线和样品稀释记录，不能计算本组浓度、产率或纯度。','check');return;}
    throw Error('未知操作');
  }
  function tasks(s){const p=routes[s.route];if(s.route==='R1')return [
    ['取用反应管','先在容器架取一个反应管。','rack',s.ready],['分组加入反应材料','基础组分一次加入，再一次加入双酶。','outlet',allAdded(s,[...p.base,...p.enzymes])],['放入恒温设备','拿起或拖动反应管，放到设备中。','vessel',s.placed],['设置条件并启动','参考35 °C、30 min；设置与启动分开操作。','reactor',s.started],['取出反应样品','快进到取样时点，再取出反应管。','vessel',s.finished&&s.sampleTaken],['甲醇终止','从试剂瓶选择甲醇，参考400 μL。','outlet',s.terminated],['放入样品架','终止后建立S01样品。','rack',s.racked],['样品交接分析','从样品架送入HPLC。','rack',s.submitted],['HPLC与LC/MS分析','学习HPLC检测条件和LC/MS鉴定方法，比较标准品与样品。','hplc',s.checked]
  ].map((a,i)=>task(a,i));if(s.route==='R2')return [
    ['取用反应容器','采用能容纳约10 mL体系的容器。','rack',s.ready],['分组加入水解材料','芦丁、缓冲液、DMSO一次加入，随后加酶。','outlet',allAdded(s,[...p.base,...p.enzymes])],['恒温水解','设置55 °C及计划时长，放入水浴启动。','reactor',s.finished],['取出样品','完成水解后，将样品移到工作位。','vessel',s.sampleTaken],['水浴加热终止','同一水浴分时复用，设100 °C、30 min。','reactor',s.terminated],['冷却并转移样品','待终止加热后的样品冷却，再移到前处理托盘。','cooler',s.cooled],['提取反应产物','提取反应产物，再进入真空冷冻干燥。','processing',s.extracted],['真空冷冻干燥','在独立设备演练预冻、升华、二次干燥。','dryer',s.dried],['甲醇复溶','选择甲醇，使干燥样品重新溶解；文献未说明复溶体积。','outlet',s.redissolved],['针式过滤并放架','0.45 μm针式过滤、收集、样品放架。','filtration',s.filtered&&s.racked],['TLC与HPLC分析','先学习TLC点样、展开与显色，再学习HPLC分析。','hplc',s.submitted&&s.checked]
  ].map((a,i)=>task(a,i));return [
    ['取用培养摇瓶','从容器架取用培养摇瓶。','rack',s.ready],['加入培养基与工程菌','点击一次加入两项预制材料，核对材料清单。','outlet',allAdded(s,p.base)],['完成培养步骤','放入摇床，原方法先培养12 h。','reactor',s.grown],['外加槲皮素','取出摇瓶，加入外源槲皮素。','outlet',Object.hasOwn(s.added,'qfeed')],['启动转化计时','放回摇床，单独设置转化计划。','reactor',s.conversionStarted],['到时取样','48 h为文献比较时点，时间起点另核。','vessel',s.finished&&s.sampleTaken],['准备分析样品','将培养样品编号S01，放入样品架准备分析。','processing',s.processed&&s.racked],['HPLC与LC-MS分析','学习HPLC定量与LC-MS鉴定，参考文献结果比较底物投料。','hplc',s.submitted&&s.checked]
  ].map((a,i)=>task(a,i));}
  function task(a,i){return {number:i+1,title:a[0],copy:a[1],object:a[2],done:Boolean(a[3])};}
  function current(s){return tasks(s).find(t=>!t.done)||{number:'✓',title:'本组流程演练已完成',copy:'完成主线思考后，继续查看样品与分析结果。',object:'hplc',done:true};}
  return {reagents:R,routes,fresh,act,tasks,current,hasMixture,log,batches};
})();
