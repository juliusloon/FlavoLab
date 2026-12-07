/* 文献方法与按终体积换算的组分量；不假设未报告的母液浓度。 */
export const LAB_TEACHING=(()=>{
  const n=x=>Number(Number(x).toPrecision(6));
  function measure(route,id,value){
    if(value===null||value==='')return null;
    const x=Number(value);
    let v=null;
    if(route==='R1')v=0.1;
    else if(route==='R2')v=10;
    if(['methanol','resolvent'].includes(id))return {value:x,unit:'μL',label:id==='resolvent'?'自定练习体积':'移取体积'};
    if(id==='rham'&&x===1.2)return {value:200,unit:'μL',label:'移取酶制剂'};
    if(['medium','cells'].includes(id))return {value:x,unit:'份',label:'预制材料'};
    if(id==='qfeed')return {value:x,unit:'g/L',label:'目标投料浓度'};
    if(id.startsWith('dmso'))return {value:n(v*x*10),unit:'μL',label:'体系中DMSO总量（含母液带入）'};
    if(['ugt','sus','rham'].includes(id))return {value:n(v*x),unit:id==='rham'?'U':'mU',label:'加入的总酶活'};
    return {value:n(v*x),unit:'μmol',label:'体系中组分总量'};
  }
  function quantity(route,id,value){
    if(value===null||value==='')return '文献未说明体积；本次学习复溶顺序';
    const x=Number(value);
    let v=null;
    if(route==='R1')v=0.1;
    else if(route==='R2')v=10;
    if(['methanol','resolvent'].includes(id))return `${n(x)} μL${id==='resolvent'?'（自定练习量）':'（文献加入量）'}`;
    if(id==='medium')return '预制发酵培养基 1份；组成见下方配方';
    if(id==='cells')return 'BS400G菌种 1份；文献未说明摇瓶接种体积';
    if(id==='qfeed')return `${n(x)} g/L，即每mL培养体系投料 ${n(x)} mg；实际总量随装液体积确定`;
    if(id.startsWith('dmso'))return `体系中DMSO总量 ${n(v*x*10)} μL（含母液带入量）`;
    if(['ugt','sus','rham'].includes(id))return `总酶活 ${n(v*x)} ${id==='rham'?'U':'mU'}${id==='rham'&&x===1.2?'；移取酶制剂 200 μL（Fig. 5）':'；移液体积需依据酶液活力浓度换算'}`;
    return `体系中 ${n(v*x)} μmol（按终体积换算；非母液体积）${id==='rutin'?'；文献先用甲醇溶解芦丁':''}`;
  }
  const methods={
    R1:{title:'HPLC定量与LC/MS鉴定',body:'<h3>高效液相色谱（HPLC）</h3><p>C18柱（250 × 4.6 mm，5 μm）；甲醇/蒸馏水 = 55:45，运行15 min；流速0.8 mL/min；检测波长368 nm。比较标准品与样品的保留时间，并依据标准曲线定量。</p><h3>液相色谱-质谱（LC/MS）</h3><p>文献采用LTQ Orbitrap XL，负离子模式；喷雾电压3.5 kV、温度300°C。用于辅助确认槲皮素和异槲皮苷的身份。此处为文献方法学习，质谱仪未建模。</p><p>来源：Pei 2019，期刊页456–457。SDS-PAGE用于重组酶检查，属于酶制备环节，不作为反应产物的鉴定方法。</p>'},
    R2:{title:'TLC初步鉴别与HPLC定量',body:'<h3>薄层色谱（TLC）</h3><p>硅胶G板；分别点标准品和样品。乙酸乙酯/甲醇/水 = 30:5:4展开，喷10%硫酸乙醇溶液，再于110°C加热5 min显色，比对斑点。</p><h3>高效液相色谱（HPLC）</h3><p>XTerra C18柱（250 × 4.6 mm，5 μm），柱温30°C；标准品和样品进样量均为10 μL。水相为0.1% TFA（pH 2.5），有机相为乙腈；乙腈比例0–20 min由20%升至40%，20–30 min保持40%；流速0.5 mL/min；350 nm检测。文献进行了三次重复分析。</p><p>来源：Zhang 2015，期刊页1259。SDS-PAGE与405 nm酶活测定针对催化酶，不作为异槲皮苷的产物检测。</p>'},
    R3:{title:'HPLC定量与LC-MS鉴定',body:'<h3>高效液相色谱（HPLC）</h3><p>Agilent 1260，Zorbax SB-C18（5 μm）；乙腈与含0.5%硼酸的水为流动相；流速1 mL/min，柱温30°C，254 nm检测。10 μL进样量的原句紧随葡萄糖/果糖检测方法，不能直接归入黄酮检测；黄酮进样量需另核。原文柱长同时出现240与250 mm，应在实际操作前核对所用色谱柱；黄酮洗脱梯度未说明。</p><h3>液相色谱-质谱（LC-MS）</h3><p>AB Sciex Q-TOF 5600+，HSS T3 C18柱（2.1 × 100 mm，1.8 μm）；负离子模式。Fig. 2中槲皮素和异槲皮苷的[M−H]⁻分别为m/z 301.02和463.07，与标准品比较确认。此处为文献方法学习，质谱仪未建模。</p><p>OD600用于观察菌体生长，不代替产物分析。胞内UDP-Glc提取及酶活测定属于机理研究，其前处理不能直接套用于黄酮产物样品。</p><p>来源：Niu 2024，PDF页4–6，Fig. 2。</p>'}
  };
  const medium='每升发酵培养基：胰蛋白胨6 g、酵母提取物12 g、硫酸铵6 g、K₂HPO₄·3H₂O 12.5 g、KH₂PO₄ 2.5 g、MgSO₄·7H₂O 1 g、葡萄糖60 g。此配方为摇瓶发酵培养基，不是LB种子培养基。';
  return {quantity,measure,methods,medium};
})();
