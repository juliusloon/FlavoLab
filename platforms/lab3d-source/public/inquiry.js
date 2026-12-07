const prefix='flavoglycolab.inquiry.v1.'
export function eachPrefixedKey(keyPrefix,visit){for(let i=0;i<localStorage.length;i++){const storedKey=localStorage.key(i);if(storedKey?.startsWith(keyPrefix))visit(storedKey)}}
export const comparisons={
 glycosylation:{title:'从槲皮素制备异槲皮苷',routes:['r1-a','r2'],start:'槲皮素有多个羟基。化学法借助保护与脱保护安排糖基化；双酶法使用糖基转移酶和糖供体再生体系。',choices:['关注目标连接位置与制备步骤','关注反应时间与试剂投入'],question:'两套方案怎样得到并确认目标糖苷？各自需要哪些反应、分离和检测？',limits:'R1-A 的数值是各步分离收率；R2 的数值是反应液中产物浓度。原料规模、终点和处理方法不同，不能直接比较百分数与 mM，或据此计算成本高低。'},
 hydrolysis:{title:'从芦丁选择水解方法',routes:['r1-b','r3'],start:'芦丁已经含有目标所需的葡萄糖基。需要去除鼠李糖基，同时保留异槲皮苷中的葡萄糖苷键。',choices:['关注目标糖苷的保留和进一步水解','关注目标产物形成与等待时间'],question:'酸水解与鼠李糖苷酶水解，能否得到并保留目标糖苷？',limits:'两条路线的起始配方、反应时长和检测安排不同。本次比较的是两套制备方案，不能把全部差异归因于酸或酶这一个因素。'},
}
export function readInquiry(id){try{const x=JSON.parse(localStorage.getItem(prefix+id));return x&&comparisons[x.type]&&x.id===id?x:null}catch{return null}}
export function saveInquiry(x){localStorage.setItem(prefix+x.id,JSON.stringify({...x,updatedAt:new Date().toISOString()}))}
export function attachInquiry(plan){
 const x=readInquiry(plan.context?.inquiryId)
 if(!x||!comparisons[x.type].routes.includes(plan.routeId))return
 x.runs??=[];if(!x.runs.includes(plan.runId)){x.runs.push(plan.runId);saveInquiry(x)}
}
export function renderInquiry({root,params,routes,read,escape,report=false}){
 const x=readInquiry(params.get('inquiry')),definition=x&&comparisons[x.type]
 const routeName=id=>routes.find(route=>route.id===id)?.label||id
 const href=(route)=>'./design.html?route='+route+'&inquiry='+encodeURIComponent(x.id)+'&comparison='+x.type
 if(!x){
   const saved=[];eachPrefixedKey(prefix,storedKey=>{const task=readInquiry(storedKey.slice(prefix.length));if(task)saved.push(task)})
   saved.sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))
   root.innerHTML='<header><p>异槲皮苷智造实验室 · 三维实验</p><h1>选择制备方案，完成实验比较</h1><p>先确认原料与目标结构变化，再选择两套方案。完成制备、检测后，用实验结果说明你的推荐。</p></header>'+Object.entries(comparisons).map(([id,d])=>'<section class="card"><h2>'+escape(d.title)+'</h2><p>'+escape(d.start)+'</p><p>'+d.routes.map(routeName).map(escape).join(' 与 ')+'</p><button class="primary" data-create-inquiry="'+id+'">开始这项比较</button></section>').join('')+(saved.length?'<section class="card"><h2>继续已保存的比较</h2><ul>'+saved.slice(0,8).map(task=>'<li><a href="./design.html?inquiry='+escape(task.id)+'">'+escape(comparisons[task.type].title)+' · '+(task.conclusion?'已保存报告':'继续实验')+'</a></li>').join('')+'</ul></section>':'')+'<details class="card"><summary>直接进入单项实验</summary><p>可先熟悉某一条路线，再返回完成跨路线比较。</p><div class="actions">'+routes.map(route=>'<a class="action-link" href="./design.html?route='+route.id+'">'+escape(route.label)+'</a>').join('')+'</div></details>'
   root.addEventListener('click',event=>{
     const id=event.target.closest('[data-create-inquiry]')?.dataset.createInquiry;if(!comparisons[id])return
     const inquiry={id:crypto.randomUUID(),type:id,runs:[],focus:comparisons[id].choices[0],prediction:''}
     try{saveInquiry(inquiry);location.href='./design.html?inquiry='+inquiry.id}catch{alert('实验任务尚未保存，请检查浏览器存储。')}
   })
   return
 }
 const runs=(x.runs||[]).map(read).filter(record=>record&&record.plan.context?.inquiryId===x.id&&definition.routes.includes(record.plan.routeId))
 const standards=definition.routes.map(route=>runs.filter(record=>record.result&&record.plan.routeId===route&&record.plan.mode==='standard').at(-1))
 const complete=standards.every(Boolean)
 const status=definition.routes.map((route,index)=>{
   const done=standards[index],pending=runs.find(record=>record.plan.routeId===route&&!record.result)
   return '<section class="card"><h2>'+escape(routeName(route))+'</h2><p>'+(done?'已取得检测结果':pending?'样品实验进行中':'尚未开始')+'</p><a class="action-link" href="'+(done?'./results.html?run='+done.plan.runId:pending?'./design.html?run='+pending.plan.runId+'&bench=1':href(route))+'">'+(done?'查看本路线结果':pending?'继续实验':'进入本路线实验')+'</a>'+(done?'<a class="action-link" href="'+href(route)+'&from='+done.plan.runId+'">继续路线内探究</a>':'')+'</section>'
 }).join('')
 const nav='<p><a href="./design.html">选择其他比较任务</a> · <a href="./design.html?inquiry='+escape(x.id)+'">本次比较进度</a></p>'
 if(!report){
   root.innerHTML='<header>'+nav+'<h1>'+escape(definition.title)+'</h1><p>'+escape(definition.start)+'</p></header><form><fieldset><legend>确定比较重点</legend><p>'+escape(definition.question)+'</p><label>我更关注<select name="focus">'+definition.choices.map(c=>'<option '+(x.focus===c?'selected':'')+'>'+escape(c)+'</option>').join('')+'</select></label><label>实验前的判断与理由（选填）<textarea name="prediction" placeholder="根据原料结构和方法原理，写下你的判断。具体产率与选择性留到检测后再判断。">'+escape(x.prediction)+'</textarea></label><button>保存比较重点</button><p role="status"></p></fieldset></form><h2>两条路线可以任选先后</h2>'+status+'<section class="card"><h2>汇总实验结果</h2><p>两套方案的结果保存在同一项任务中；路线内探究也会加入本次比较。</p><a class="action-link" href="./results.html?inquiry='+x.id+'">'+(complete?'比较制备方案':'查看已有证据与待完成实验')+'</a></section>'
   root.querySelector('form').onsubmit=event=>{event.preventDefault();const form=new FormData(event.target);try{saveInquiry({...x,focus:String(form.get('focus')),prediction:String(form.get('prediction'))});root.querySelector('[role=status]').textContent='比较重点已保存。'}catch{root.querySelector('[role=status]').textContent='保存失败，请重试。'}}
   return
 }
 const resultRows=runs.filter(record=>record.result).map(record=>'<section class="card"><h2>'+escape(routeName(record.plan.routeId))+' · '+(record.plan.mode==='standard'?'标准实验':'路线内探究')+'</h2><p><a href="./results.html?run='+record.plan.runId+'">查看条件、操作记录和完整结果</a></p>'+record.result.samples.map(sample=>'<h3>'+escape(sample.label)+'</h3>'+(sample.identity?'<p>鉴定产物：'+escape(sample.identity)+'</p>':'')+'<ul>'+sample.readings.map(r=>'<li>'+escape((r.time?(r.time>=720?r.time/60+' h':r.time+' min')+' · ':'')+r.label+'：'+(r.precision==='read-from-figure'?'约 ':'')+r.value+' '+r.unit)+'</li>').join('')+'</ul>').join('')+'</section>').join('')
 root.innerHTML='<header>'+nav+'<h1>'+escape(definition.title)+' · 方案比较</h1><p>比较重点：'+escape(x.focus)+'</p><p>实验前的判断：'+escape(x.prediction||'未填写')+'</p></header>'+(complete?'':'<section class="card"><h2>尚有方案未完成</h2><p>已有结果可以查看；两套标准实验完成后再提交跨路线推荐。</p></section>'+status)+resultRows+'<section class="card"><h2>如何比较这些证据</h2><p>'+escape(definition.limits)+'</p><ol><li>先确认是否形成目标糖苷，引用本次检测证据。</li><li>逐项说明反应、分离、检测和等待的差别，保留各自单位与适用条件。</li><li>结合你选择的目标推荐方案，也可以说明现有证据不足以推荐。</li></ol></section><form><fieldset '+(!complete?'disabled':'')+'><legend>提出制备建议</legend><label>我推荐<select name="choice"><option value="">请选择</option>'+definition.routes.map(route=>'<option value="'+route+'" '+(x.conclusion?.choice===route?'selected':'')+'>'+escape(routeName(route))+'</option>').join('')+'<option value="conditional" '+(x.conclusion?.choice==='conditional'?'selected':'')+'>按目标分别推荐</option><option value="insufficient" '+(x.conclusion?.choice==='insufficient'?'selected':'')+'>现有证据不足以推荐</option></select></label><label>支持判断的实验记录<select name="evidence" multiple size="'+Math.min(5,Math.max(2,runs.filter(r=>r.result).length))+'">'+runs.filter(r=>r.result).map(record=>'<option value="'+record.plan.runId+'" '+(x.conclusion?.evidence?.includes(record.plan.runId)?'selected':'')+'>'+escape(routeName(record.plan.routeId)+' · '+(record.plan.mode==='standard'?'标准实验':'路线内探究'))+'</option>').join('')+'</select></label><p>在理由中写明引用的读数、单位与条件。可按 Ctrl 选择多份记录。</p><label>推荐的理由及适用条件<textarea name="reason" required placeholder="在……目标下，我推荐……。检测显示……；操作和等待方面……。这些结果仍不能说明……。">'+escape(x.conclusion?.reason)+'</textarea></label><button class="primary">保存比较报告</button></fieldset><p role="status"></p></form>'
 root.querySelector('form').onsubmit=event=>{event.preventDefault();if(!complete)return;const data=new FormData(event.target),choice=String(data.get('choice')||''),evidence=data.getAll('evidence'),reason=String(data.get('reason')||'').trim();const state=root.querySelector('[role=status]');if(!choice||!reason||new Set(evidence.map(id=>read(id)?.plan.routeId)).size<2){state.textContent='请选择推荐方案，引用两条路线的记录，并写明理由。';return}try{saveInquiry({...x,conclusion:{choice,evidence,reason}});state.textContent='跨路线比较报告已保存。'}catch{state.textContent='保存失败，请重试。'}}
}
