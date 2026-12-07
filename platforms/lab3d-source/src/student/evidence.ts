import type { RouteId, LegacyRouteId } from './types.ts'
import { escapeHtml as esc } from './charts.ts'

type Evidence = { title: string; source: string; conditions: string; metrics: Array<[string, string]>; image?: string; note: string }
const data: Record<LegacyRouteId, Evidence[]> = {
 R1:[
  {title:'标准双酶体系',source:'Pei 2019 · Table 2',conditions:'100 μL 标准反应；AtUGT78D2/GmSUS = 70/120 mU/mL；30 min。',metrics:[['定量','0.45 mM'],['摩尔产物比例（计算）','36%']],note:'Table 2（70/120 mU/mL 行）报告 0.45 mM；36% 为 0.45 ÷ 1.25 计算值，非分离收率。残余槲皮素 0.80 mM 按 1∶1 化学计量推算。'},
  {title:'供体策略比较',source:'Pei 2019 · Table 1',conditions:'目标 1.2 mM 异槲皮苷；各行供体形式不同，保留原表口径。',metrics:[['仅 UDP-Glc','转化 64.8% · 初速 4.1 mM/h'],['UDP-Glc + GmSUS','转化 98.4% · 初速 4.8 mM/h'],['UDP + GmSUS','转化 96.8% · 初速 1.9 mM/h']],note:'本教学体系对应第三行（UDP 0.25 mM＋蔗糖再生）；Table 1 为终转化与初速，与 Table 2 的 30 min 产量口径不同，不直接互算。'},
  {title:'补料工艺案例',source:'Pei 2019 · Fig.3',conditions:'16 h、起始1 mL、35°C、150 rpm；按规定时点补底物和补酶。',metrics:[['异槲皮苷','3830 mg/L'],['摩尔转化','94.3%'],['RCmax','33']],image:import.meta.env.BASE_URL+'reference-figures/r1-pei-fig3-fed-batch.png',note:'不能作为100 μL、30 min标准反应的结果。'},
 ],
 R2:[
  {title:'选择性水解时间结果',source:'Zhang 2015 · 正文',conditions:'20 mM芦丁、pH6.5、55°C、1.2 U/mL。',metrics:[['60 min','18.25 mM · 约91%'],['240 min','19.87 mM · 约99%']],note:'240 min为正文延伸结果；不补画90—240 min曲线。'},
  {title:'补充阅读 · 双相酶水解',source:'Wang 2015 · Fig. 2–3',conditions:'独立的粗酶双相体系。',metrics:[['1 h','芦丁转化率 96.9% · 异槲皮苷得率 75.6%'],['3.5 h','芦丁转化率 99.5% · 异槲皮苷得率 83.1%']],note:'用于比较底物转化率与目标物得率。原文 DOI 10.1038/srep08682。'},
  {title:'标准品与时间色谱',source:'Zhang 2015 · Fig.4',conditions:'标准品及0、30、90 min反应样品。',metrics:[['用途','峰归属与趋势比较']],image:import.meta.env.BASE_URL+'reference-figures/r2-zhang-fig4-hplc.png',note:'无原始积分和校准时，不从图片读取精确峰面积。'},
  {title:'90 min时间进程',source:'Zhang 2015 · Fig.5',conditions:'10 mL、5%DMSO；三次实验均值±SD。',metrics:[['观察','芦丁下降，异槲皮苷增加']],image:import.meta.env.BASE_URL+'reference-figures/r2-zhang-fig5-timecourse.png',note:'未测点不补数值；转化率不是分离收率。'},
 ],
 R3:[
  {title:'BS400G摇瓶投料对照',source:'Niu 2024 · Fig.5',conditions:'48 h摇瓶；槲皮素投料8 g/L。',metrics:[['异槲皮苷','10.01 g/L'],['原文yield','85%']],image:import.meta.env.BASE_URL+'reference-figures/r3-niu-fig5-feed.png',note:'保留原文yield口径；不与其他路线转化率或纯度混用。'},
  {title:'拓展阅读 · 工程菌比较',source:'Niu 2024 · 菌株比较',conditions:'以 BS221G 为亲本，比较不同菌株。',metrics:[['BS221G 亲本','1.64 g/L'],['BS300G','2.21 g/L'],['BS301G','1.96 g/L'],['BS302G','1.87 g/L'],['BS306G','3.58 g/L']],note:'同一菌株比较实验中的产物浓度。台面上的投料练习使用 BS400G，属于另一组实验。'},
  {title:'补充阅读 · 菌株生长量',source:'Niu 等 2024 · Supplementary Fig. S4 · CC BY 4.0 · 原图',conditions:'比较不同菌株的生长量。',metrics:[['BS306G','OD600 27.5'],['BS400G','OD600 16.4']],image:import.meta.env.BASE_URL+'reference-figures/r3-niu-fig-s4-growth.png',note:'数值来自图中标注。用于讨论产物积累与菌体生长，按独立菌株案例阅读。'},
  {title:'HPLC与LC-MS身份证据',source:'Niu 2024 · Fig.2',conditions:'标准品与菌株样品；负离子模式。',metrics:[['槲皮素','[M-H]− ≈ 301.02'],['异槲皮苷','[M-H]− ≈ 463.07']],image:import.meta.env.BASE_URL+'reference-figures/r3-niu-fig2-lcms.png',note:'相近保留时间需与标准品和质谱共同支持；未知峰单独记录。'},
  {title:'工艺结果不可混算',source:'Niu 2024 · Fig.4/Fig.6',conditions:'菌株比较48 h；补料发酵84 h。',metrics:[['BS400G菌株比较','5.83 g/L'],['84 h葡萄糖+果糖','35.6 g/L · yield 77.2%']],note:'不同规模、时间和工艺不用于同一份样品的物料衡算。'},
 ],
}
const reflections: Record<LegacyRouteId, string> = {
 R1:'选择一个酶量或温度比较作为下一实验，固定其余条件，写出对照、测量与失败判据。转换率不能写成产品纯度。',
 R2:'选择延长时间或改变酶量之一，区分已有报告终点与待测条件；说明还需要的校准、杂质和回收证据。',
 R3:'记录目标物、残余底物、未知信号和生长；提出能推翻“供体增加必然提高产物”的观察。',
}
export function renderEvidence(route: LegacyRouteId, reflection = false): string {
  if (reflection) return '<section class=evidence-section><h2>结论与反思</h2><p>'+esc(reflections[route])+'</p><div class=method-note>跨路线不得仅按百分数排名。精确定量需要真实标曲、原始峰面积、稀释回收和重复原值；未见UV峰不排除糖、盐等非发色杂质。</div></section>'
  return '<section class=evidence-section><h2>文献对照结果</h2>'+data[route].map(item=>'<article class=evidence-card><h3>'+esc(item.title)+'</h3><p class=evidence-source>'+esc(item.source)+' · 文献报告</p><p>'+esc(item.conditions)+'</p><dl>'+item.metrics.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+(item.image?'<img src="'+esc(item.image)+'" alt="'+esc(item.title)+'原文图">':'')+'<p class=method-note>'+esc(item.note)+'</p></article>').join('')+'</section>'
}
const groups: Record<LegacyRouteId, Array<{ title: string; ids: string[] }>> = {
 R1:[{title:'体系配制',ids:['r1-buffer','r1-quercetin','r1-dmso-variation','r1-sucrose','r1-udp','r1-ugt','r1-sus','r1-water']},{title:'混匀与装载',ids:['r1-mix','r1-place']},{title:'条件与反应',ids:['r1-conditions','r1-run']},{title:'取样与终止',ids:['r1-sample','r1-quench','r1-donor-early-sample','r1-donor-early-quench','r1-donor-final','r1-donor-final-sample','r1-donor-final-quench']},{title:'过滤与检测',ids:['r1-filter','r1-hplc','r1-lcms']},{title:'结果与反思',ids:['r1-report']}],
 R2:[{title:'体系配制',ids:['r2-buffer','r2-rutin','r2-dmso','r2-enzyme','r2-water']},{title:'反应与时间取样',ids:['r2-mix','r2-prewarm','r2-conditions','r2-run','r2-sample0','r2-sample30','r2-wait60','r2-sample60','r2-wait90','r2-sample90','r2-heat90','r2-wait240','r2-sample240','r2-heat0','r2-heat30','r2-heat60','r2-heat240']},{title:'萃取与冻干',ids:['r2-preparation-review']},{title:'复溶与检测',ids:['r2-reconstitute','r2-filter','r2-tlc','r2-hplc']},{title:'结果与反思',ids:['r2-report']}],
 R3:[{title:'培养基与接种',ids:['r3-medium','r3-medium-topup','r3-inoculum']},{title:'装载与预培养',ids:['r3-place','r3-conditions','r3-culture']},{title:'12 h对照与投料',ids:['r3-sample12','r3-stabilize12','r3-od12','r3-feed']},{title:'48 h转化与取样',ids:['r3-convert','r3-sample48','r3-stabilize48','r3-od48']},{title:'前处理与检测',ids:['r3-prepare','r3-hplc','r3-lcms']},{title:'结果与反思',ids:['r3-report']}],
}
export function stageProgress(route: RouteId, stepId: string) {
 if(stepId.startsWith('study:')){const phases=['prepare','run','review'],index=phases.indexOf(stepId.slice(6));return {title:['确认分组','实验操作','登记读数'][index],index:index+1,total:3}}
 if(route==='chem-synthesis'||route==='chem-acid'){
  const phase = stepId.endsWith('report')?'结果与记录':stepId.endsWith('sample')?'取样与归架':stepId.endsWith('setup')||stepId.endsWith('load')?'准备器材':'反应与处理'
  const phases = ['准备器材','反应与处理','取样与归架','结果与记录']
  return { title: phase, index: phases.indexOf(phase) + 1, total: phases.length }
 }
  const list = groups[route], index = list.findIndex(g => g.ids.includes(stepId)), current = list[index < 0 ? 0 : index]
  return { title: current.title, index: (index < 0 ? 0 : index) + 1, total: list.length }
}
