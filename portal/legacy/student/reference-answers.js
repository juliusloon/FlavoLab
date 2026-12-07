// 可修改的教学示例；绝不自动提交、评分或替换已保存文本。
export const REFERENCE_LABEL = '参考作答（可修改；文献参照，非本次实测或独立作答）'
const plans = {
 'r1-a': {choice: '按保护—3-O 糖基化—脱保护路线制备，并分别鉴定中间体和最终产物。', reason: '中间体 H-1″/C-3 的 HMBC 相关支持 3-O 连接。最终产物在氘代甲醇中 δ 5.23、J = 7.7 Hz，结合该葡萄糖苷结构背景支持 β 构型；ESI-MS m/z 465 [M+H]⁺支持目标质量。三类证据作用不同。', limit: '单独 m/z 不能区分连接位置或 α/β。中间体结构证据不等于最终产物的完整独立结构证明，单步分离收率不等于全路线总收率。'},
 'r1-b': {choice: '在同一文献体系内比较酸条件，同时关注目标糖苷积累与进一步水解。', reason: '目标是去掉芦丁末端鼠李糖，保留 3-O 葡萄糖；必须同时观察异槲皮苷和槲皮素，不能只看芦丁减少。', limit: '反应液中有目标物不代表获得纯品；不同酸度、时间和规模的条件不可直接外推，也不能与其他文献的酶法百分数直接排名。'},
 r2: {choice: '采用 AtUGT78D2 糖基转移与 GmSUS 供体再生体系；比较酶用量时保持其他条件一致。', reason: 'AtUGT78D2 负责加糖，GmSUS 配合蔗糖与 UDP 再生 UDP-Glc。需对照所选组的目标产物浓度和必要对照。', limit: '浓度比不是分离收率；产物增加不能单独证明成本最低、酶效率最高或无副产物。标准组与加料组的配方、体积和时点不能混用。'},
 r3: {choice: '比较同组 60 min 与 240 min 的产物积累，同时权衡反应占用时间。', reason: 'α-L-鼠李糖苷酶切除末端鼠李糖。相同时点的底物和产物浓度支持判断生成情况；取样时间与取样后的终止处理时间分别记录。', limit: '文献未登记副产物定量值不等于实测为零。浓度比例不是分离收率，少数时点不能推出完整动力学或唯一限速原因。'},
 'r2-extension': {choice: '按枯草芽孢杆菌 BS400G 体系比较投料，同时查看产物浓度、残余底物及文献 yield。', reason: '不同投料下产物增加并非等比例变化。需保留培养、投料、样品处理和文献时间口径，再解释残余底物。', limit: '产物结果不是胞内 UDP-Glc 的直接测量；不同菌株、体外酶体系和不同时间不能混算。原文未明确的计时起点与方法参数仍需核对。'},
}
export function routeReference(id, result) {
 const plan = plans[id] || plans.r2
 const reported = (result?.samples || []).flatMap(s => (s.readings || []).map(r => `${s.sampleId} / ${s.conditionId}：${r.metric} ${r.value==null?'未报告':r.value+' '+r.unit}${r.timeMinutes==null?'':'，'+r.timeMinutes+' min'}`))
 return {purpose: 'structure', ...plan, reason: plan.reason + (reported.length ? '\n所选文献组登记值（非本次实测）：\n' + reported.join('\n'): ''), evidence: [], referenceExample: true}
}
export function comparisonReference(kind) {
 const hydro = kind === 'hydrolysis', cell = kind === 'biocatalysis'
 return {prediction: hydro ? '目标是去除末端鼠李糖并保留 3-O 葡萄糖。我准备比较酸条件与酶选择性，以及进一步水解的证据。': cell ? '我准备比较体外供体再生与工程菌胞内供糖，分别记录投料、时间、产物和剩余底物。': '两条路线都从槲皮素形成 3-O 葡萄糖苷。我准备比较连接位置如何控制、是否需要保护与脱保护，以及产物身份依据。', conclusion: hydro ? '在保留目标葡萄糖苷的目的下，优先考察具有相应选择性证据的酶法；酸法还需核对进一步水解。两文献条件不同，不能直接按百分数排名，未测副产物不能写成零。': cell ? '体外双酶与全细胞的供体来源、投料和处理边界不同，应分别比较各自体系内的变化；没有同条件数据，不能据产物浓度直接判定成本和效率优劣。': '若目标是减少保护与脱保护操作，可优先进一步考察双酶法；化学法与酶法各自的产物身份、条件和分离过程仍须核实。不同文献的浓度比与分离收率不可直接排名。', focus: 'structure', evidence: [], referenceExample: true}
}
export function evidenceReference(evidence, kind) {
 if (kind === 'extraction') return `参考整理：${evidence?.evidence_id||''}；定位：${evidence?.locator||'按当前文献方法与图表核对'}。本项回答：${evidence?.analysis_task||'核对来源、组别、条件、时点与指标原单位'}。只提取该组已报告值，未披露的重复数据与实测图谱保持未知。`
 return `参考解释：${evidence?.supports||'根据当前图表判断产物身份或同体系内的生成情况'}。不能据此证明：${evidence?.cannot_support||'未测副产物为零、完整立体结构或跨文献同条件优劣'}。这里是文献参照；没有本次实测积分或标曲时，不计算实测浓度或分离收率。`
}

export function reportReference(path, legacyRoute) {
 const route = {R1: 'r2', R2: 'r3', R3: 'r2-extension'}[legacyRoute] || legacyRoute
 const current = routeReference(route)
 const examples = {
  'sections.purpose': '以异槲皮苷为目标，核对反应方向、完成操作演练与样品交接，并根据文献判断产物身份和生成情况。操作记录与文献结果分别保存。',
  'sections.principle': current.reason,
  'sections.comparison': '加糖路线需要形成 3-O 葡萄糖苷连接，去糖路线保留该连接并去掉末端鼠李糖。化学保护、酶识别与胞内供体供给的作用不同；各文献的配方、时间及定量口径分别保留。',
  'sections.reactionSystem': '根据当前所选实验组核对反应容器、移液工具、恒温装置和分析平台。底物提供反应骨架，催化体系执行转化；加糖任务还需核对供体来源。试剂与酶的用量只引用同组方法，未披露量保持未知。',
  'sections.questions': '在同一文献体系内改变一个因素，保持其他配方、体积、温度、时间和对照一致；观察目标产物指标是否改变。若差异不足或存在其他变量，不能认为初始假设已获支持。',
  'sections.conditions': '逐项核对所选文献组的方法定位、数值与原单位。教学母液、取样量和器材演练设置单独标注；未知条件不用 0 替代，不把其他文献条件移入本组。',
  'sections.procedure': '核对原料和样品编号；按计划配制体系、装载并设置设备；以明确起点反应或培养；按各自时点取样并终止；分别进行样品处理、送检与文献证据分析。尚未实现或未实际完成的环节单列说明。',
  'calculation.gap': '按当前组已知量使用 n = c × V 并统一单位。缺少浓度、体积、物质形态或摩尔质量时无法计算；不以文献产物浓度代替本次实测值，不将浓度比称为分离收率。',
  'plan.hypothesis': '仅改变当前探究指定的因素；同批设置必要阴性或空白对照，并分别保留起始与终点样品。用一致指标和时点比较，不能把酶后 0 min 样品当成未加酶空白。',
  'inquiryResponse.text': '根据同组文献参照回应初始问题，先说明变化方向与证据，再判断假设是否得到支持。现有材料没有本次样品实测数据，不能宣称本次操作已测得文献数值。',
  'final.comparison': '分别比较转化方向、选择性控制、供体需求、前处理及鉴定依据。不同文献的浓度、转化比例和分离收率不能直接排序；同条件成本与放大数据不足时保持开放结论。',
  'final.mechanism': current.reason + ' ' + current.limit,
  'final.improvement': '针对当前体系选择一个因素，保持其他配方、取样时点和对照一致；重复测量目标产物并同时检查底物和副产物。用预先定义的增益指标判断是否值得继续改进。',
  'final.conclusion': current.choice + ' ' + current.limit,
  'final.reflection': '本次学习需要把样品编号、真实完成的动作、文献参照和未知证据逐项对应。后续优先补齐缺失方法参数与本次实测数据，再讨论效率、误差和放大表现。',
 }
 return examples[path] ? '参考作答（可修改）：' + examples[path] : ''
}

// 仅预填草稿文本：绝不预填姓名、学号、来源引文、数值测量、
// 所选证据、任务状态、提交或评分字段。
export function seedReportReferences(notebook, legacyRoute) {
 if (!notebook || notebook.finalSubmission) return
 const fields = []
 for (const [id, section] of Object.entries(notebook.sections || {})) if (section.text === '' && !(notebook.referenceDraftFields || []).includes('sections.' + id)) {
  const text = reportReference('sections.' + id, legacyRoute);
  if (text) {
   section.text = text;
   fields.push('sections.' + id)
  }
 }
 for (const [object, key, path] of [
  [notebook.plan, 'hypothesis', 'plan.hypothesis'],
  [notebook.calculation, 'gap', 'calculation.gap'],
  [notebook, 'inquiryResponse', 'inquiryResponse.text'],
  ...Object.keys(notebook.final || {}).map(key => [notebook.final, key, 'final.' + key]),
 ]) if (object?.[key] === '' && !(notebook.referenceDraftFields || []).includes(path)) {
  const text = reportReference(path, legacyRoute);
  if (text) {
   object[key] = text;
   fields.push(path)
  }
 }
 if (fields.length) notebook.referenceDraftFields = [...new Set([...(notebook.referenceDraftFields || []), ...fields])]
}

export const TASK_REFERENCES = {
 "01": "以异槲皮苷为目标，完成路线选择、制备操作演练、样品交接和文献证据分析。记录组别、条件、取样时间、鉴定依据和指标口径，据此判断任务是否完成。",
 "02": "槲皮素不带糖；异槲皮苷带 3-O-β-D-葡萄糖；芦丁还多一个与葡萄糖连接的末端鼠李糖。加糖路线形成目标连接，去糖路线保留目标连接并去掉末端糖。",
 "03": "R1 与 R3 都从槲皮素加糖，但前者靠化学保护与反应条件，后者靠酶与供体再生。R2 与 R4 从芦丁去鼠李糖，分别使用酸条件和选择性水解酶；全细胞是生物催化拓展。",
 "04": "示例选择 R3：现有原料为槲皮素，希望了解糖基转移与供体再生。需核对 UGT、GmSUS、蔗糖和 UDP 的作用及同组实验条件，再判断目标物身份与生成情况。",
 "05": "R1/R3 使用槲皮素，需在 3-O 位形成葡萄糖苷连接；R2/R4 使用芦丁，需切断末端鼠李糖连接并保留原有 3-O 葡萄糖苷。全细胞拓展按登记投料选择槲皮素。",
 "06": "R3 的 UGT 负责加糖，GmSUS 负责供体再生；R4 的鼠李糖苷酶负责去末端糖；全细胞由工程菌体系转化。不同体系的活性、剂量和适用条件不能混用。",
 "07": "R1 使用化学活化糖供体，R3 使用 UDP-Glc 并进行再生，R2/R4 利用芦丁已有的葡萄糖而不再外加糖供体，全细胞依靠胞内供糖。",
 "08": "示例：槲皮素在 AtUGT78D2 催化下接受 UDP-Glc 的葡萄糖，形成 3-O 葡萄糖苷；GmSUS 配合蔗糖与 UDP 再生供体。去糖任务则应说明末端鼠李糖连接被切断。",
 "09": "改变 GmSUS 用量，保持底物、UGT、蔗糖、UDP、体积、温度和时间一致；观察同一时点的目标物浓度；若增加用量未提高产物，则当前“加再生酶能继续提高产出”的假设不获支持。",
 "10": "示例：1.25 mmol/L × 1 mL = 1.25 μmol。这里得到的是计划投料物质的量，不是已经反应的量或产物量；仅在所选方案确为此浓度和体积时使用该算式。",
 "11": "温度、pH、时长应来自当前选定文献实验组与定位，逐项核对。R4 的条件不能移用于 R3；R1 图未给出的详细条件保持待核，不填写虚构时间。",
 "12": "阴性对照用于检验无活性催化体系时是否产生目标物，空白用于排查背景；起始样品与终点样品分别保留组别和时点。加入酶后的 0 min 样品不等于未加酶对照。",
 "13": "已发现需要区分文献报告条件与教学母液/取样设置；若混用会导致加样体积错误或错误比较。对原文内部冲突应记录位置并待核，不能自动裁定。",
 "14": "底物提供反应骨架，催化剂决定所执行的转化，糖供体或供体再生体系提供糖基。GmSUS 不是直接给槲皮素接糖的酶；水解路线也不需补上同样供体。",
 "15": "生物催化任务以加入活性催化体系并完成启动混合作为定义明确的反应起点；取样按相对该起点的时间标注。R1 多步反应必须分别计时，不能合并一个未经依据的总时长。",
 "16": "示例为 R4 同组 60 min 样品：按计划取样、立即使用该方案的终止方法处理，独立编号，随后进入规定的样品处理与检测支路；0、60、240 min 不能混瓶。",
 "17": "核对组别、样品号和时点。论文图表是文献实验的报告，当前器材演练没有生成相应实测图谱，因此只能作为参照证据，不能写成我测得的结果。",
 "18": "标准品对照和相应 MS 信息可支持身份判断，但单个未知峰或单独 m/z 不足以确定完整结构。R1 还需结合 NMR 和 HMBC，分别判断连接位置与端基构型。",
 "19": "示例：R3 标准组 30 min 的 0.45 mM 是产物浓度；由其与起始浓度计算的比例不是分离收率。跨路线需保留不同时间、投料、检测和纯化口径，不能直接排名。",
 "20": "R4 文献登记的 60 与 240 min 目标物浓度不同，支持该体系随反应推进有进一步积累；不能仅据两个点推得完整动力学、唯一限速原因或所有副产物都不存在。",
 "21": "分别记录加糖与去糖方向、催化体系、供体需求、文献条件、产物指标与身份依据；纯度、实际操作收率、同条件成本和放大数据如未给出，列为待补。",
 "22": "加糖路线形成目标连接，去糖路线保留已有目标连接；化学活化供体、UDP-Glc 再生与胞内供糖不同；化学、游离酶和全细胞的体系边界也不同。不能仅凭这些差异推出某路线必然最优。",
 "23": "示例仅改变 GmSUS 用量，保留同样 UGT、底物、供体再生原料、反应时间和必要对照；若目标浓度未提高或增益不足，则不支持继续增加该酶作为优先改进。",
 "24": "文献报告：注明来源、实验组、身份依据和定量口径。本次演练：记录实际完成的操作与样品交接。仍未知：未实现的 R1 实体操作、缺失方法参数和未获得的实测图谱，不把它们写成已完成。"
}

export const PAPER_NOTE_REFERENCE = '参考笔记（可修改）：先核对转化方向、底物与产物结构，再说明催化体系和供体来源。记录当前文献的图表定位、组别、时间、指标和原单位；文献参照与本次操作记录分别描述。缺失参数、实测图谱和分离回收量保持未知。'
/** 渲染参照绝不覆盖已被明确清空的草稿。 */
export function analysisReferenceValue(notebook, evidence, field) {
 const id = evidence?.evidence_id ?? '', draft = notebook.analysisDraft || {}
 const same = !draft.evidenceId || draft.evidenceId === id
 const saved = same ? draft : notebook.analysisDrafts?.[id]
 if (saved?.[field]) return saved[field]
 if ((notebook.referenceDraftFields || []).includes('analysis.' + id + '.' + field)) return ''
 return evidenceReference(evidence, field)
}
