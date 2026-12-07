"""版本化课程评分标准。浏览器端只接收题干，绝不接收答案键。"""

VERSION = 'course-28.v1'
WORKFLOW_VERSION = 'course-28.v2'
TOTAL_VERSION = 'course-100.v3'
PORTFOLIO_VERSION = 'course-65.v4'
INQUIRY_ROUTES = {'glycosylation': ('r1-a', 'r2'), 'hydrolysis': ('r1-b', 'r3')}
STEPS = (
    ('核验目标分子结构', 3, 3), ('提出自主逆合成设想', 3, 2), ('设置搜索条件', 2, 1), ('分析逆合成路线树', 4, 2),
    ('核查键变化与选择性', 3, 3), ('追溯原料与反应依据', 3, 3), ('比较并选定执行路线', 2, 1),
    ('提取文献实验条件', 3, 3), ('编排路线操作顺序', 3, 3), ('设计比较与取样计划', 3, 2),
    ('核算用量与物料关系', 3, 3), ('复核 AI 建议并修订方案', 3, 2), ('选择器具并标记样品', 3, 3),
    ('完成起始物料加入', 5, 5), ('加入路线差异组分', 5, 4), ('装配并设置反应设备', 4, 4),
    ('启动反应并记录时间', 4, 4), ('执行路线关键转化', 7, 5), ('按计划取样并终止', 4, 4),
    ('完成前处理与分离', 5, 5), ('选择检测方法与标准', 3, 3),
    ('判读色谱与定量分析', 4, 0), ('建立产物结构证据链', 4, 0), ('计算并核对评价指标', 3, 0),
    ('完成跨路线证据比较', 3, 0), ('辨析 AI 解释并形成判断', 1, 0),
    ('反馈设计并提出改进方案', 4, 0), ('形成报告与独立反思', 6, 0),
)
ROUTES = {
    'r1-a': {
        'task': 'r1-a-map-standard', 'name': 'R1 化学糖基化', 'source': 'Bouktaib2002',
        'location': 'PDF 第 2–3 页 · Scheme 1 与结构判读', 'start': '槲皮素', 'group': 'scheme-2002',
        'direction': '加葡萄糖基', 'catalysis': '保护、糖基化、脱保护', 'amount': None,
        'evidence': '保护与脱保护安排控制反应位点；结构判读区分中间体与终产物，质谱分子离子无法单独确定连接位置。',
    },
    'r1-b': {
        'task': 'r1-b-standard', 'name': 'R2 化学水解', 'source': 'Wang2011',
        'location': 'PDF 第 2–3 页 · Figure 1 与 HPLC 方法', 'start': '芦丁', 'group': 'p25',
        'direction': '去末端鼠李糖', 'catalysis': '酸催化水解', 'amount': None,
        'evidence': '目标是保留葡萄糖基，槲皮素对应进一步脱糖；两种产物各按各自文献检测方法记录。',
    },
    'r2': {
        'task': 'r2-standard', 'name': 'R3 双酶糖基化', 'source': 'Pei2019',
        'location': 'PDF 第 2、4 页 · Fig. 1 与 Synergistic Catalysis', 'start': '槲皮素', 'group': 'dose-120',
        'direction': '加葡萄糖基', 'catalysis': '糖基转移和供体再生', 'amount': ('1.25 mM', '100 μL', 0.125),
        'evidence': 'AtUGT78D2催化糖基转移，GmSUS再生UDP-葡萄糖；标准反应读数与分批补料读数的口径不同。',
    },
    'r3': {
        'task': 'r3-standard', 'name': 'R4 单酶水解', 'source': 'Zhang2015',
        'location': 'PDF 第 6–7 页 · Fig. 4 与 Fig. 6', 'start': '芦丁', 'group': 'rutin-time',
        'direction': '去末端鼠李糖', 'catalysis': 'α-L-鼠李糖苷酶水解', 'amount': ('20 mM', '10 mL', 200.0),
        'evidence': 'α-L-鼠李糖苷酶切去末端鼠李糖，保留葡萄糖基；不同取样时点的目标产物读数可在同一口径下比较。',
    },
}

# 针对文献样品没有给出的定量前提，仅提供适用的数值练习。
def choices(route):
    source = route['source']
    current = route['direction']
    other = '去末端鼠李糖' if current == '加葡萄糖基' else '加葡萄糖基'
    rows = [
        ('identity', 1, 2, '哪项准确描述目标异槲皮苷？', ['不含糖基', '含一个葡萄糖基', '含芸香糖基'], 1),
        ('site', 1, 1, '目标糖苷的连接位置在哪里？', ['7-O', '3-O', '4′-O'], 1),
        ('retro', 2, 2, '哪一对是合理的逆合成出发点？', ['槲皮素加糖，芦丁去末端糖', '芦丁加糖，槲皮素直接去糖', '两种原料都直接氧化'], 0),
        ('search', 3, 1, '为找目标路线，搜索设定应优先保留什么？', ['仅按分子量匹配', '同时允许糖基成键和选择性脱糖', '仅查一个催化剂名称'], 1),
        ('tree', 4, 2, '阅读路线树时该怎样追踪一条候选？', ['沿目标、反应、前体逐层核对', '只记得分最高的节点', '把不同分支的原料混用'], 0),
        ('bond', 5, 2, '本路线的目标键变化是哪一种？', [other, current, '移除整个黄酮骨架'], 1),
        ('selectivity', 5, 1, '下列哪项需要核验？', ['只核验原料颜色', '连接位置或脱糖选择性', '只核验文献发布时间'], 1),
        ('source', 6, 2, '下列哪篇是当前主路线的文献依据？', ['Bouktaib2002', 'Wang2011', 'Pei2019', 'Zhang2015'], list(ROUTES_SOURCE).index(source)),
        ('candidate', 6, 1, '算法给出候选后，怎样确认实验方案？', ['核对原文方法和适用条件', '直接当作已验证条件', '只按算法排名实施'], 0),
        ('conditions', 8, 2, '以下哪项属于本路线的反应方法？', [route['catalysis'], '混合不同文献的条件', '用读数反推任意配方'], 0),
        ('schedule', 9, 2, '选择本轮通用的操作顺序。', ['取样 → 加入底物 → 启动', '配制 → 反应 → 处理样品 → 检测', '先读取检测值，再选样品'], 1),
        ('safety', 9, 1, '遇到实验台提示条件不匹配，应怎样操作？', ['直接跳步', '先核查器材和条件再继续', '删除提示记录'], 1),
        ('control', 10, 1, '若要观察某组分是否影响结果，怎样比较？', ['同时更换底物和方法', '对照只改变该组分，保持其余条件', '只比较不同论文的最终数值'], 1),
        ('sampling', 10, 1, '如何让样品可以回到取样记录？', ['记录组别、时点和样品编号', '按读数大小命名', '混合后统一贴一个标签'], 0),
        ('review', 12, 2, '导师或预设核查题提示单位与原文不一致，应怎样修订？', ['接受 AI 直接给出的数值', '回看当前实验组的原文，检查换算后修订', '沿用其他路线的单位'], 1),
    ]
    if route['amount']:
        concentration, volume, answer = route['amount']
        rows.append(('amount', 11, 3, f'按底物浓度 {concentration}、反应体积 {volume}，核算投料量（μmol）。', [], answer))
    return rows

ROUTES_SOURCE = ['Bouktaib2002', 'Wang2011', 'Pei2019', 'Zhang2015']

# 学生可从既有笔记本附上的文献引用定位。
WORKFLOW_CITATIONS = {
    'r1-a': {'route': (2, 'Scheme 1 反应路线'), 'structure': (3, '核磁表征与化合物 3')},
    'r1-b': {'products': (2, 'Figure 1 水解产物结构'), 'methods': (2, '材料与方法 · HPLC 检测')},
    'r2': {'enzyme-roles': (2, 'Fig. 1 与双酶协同讨论'), 'reaction-group': (4, 'Experimental · Synergistic Catalysis')},
    'r3': {'pathway': (7, 'Fig. 6 芦丁转化路线'), 'detection': (6, 'Fig. 4 水解产物色谱分析')},
}
FOCUS_ANSWERS = {'r1-a': 1, 'r1-b': 2, 'r2': 0, 'r3': 1}

WRITTEN = (
    (7, '路线选择依据', 5, '能说明路线、目标结构变化及所引用文献如何支持选择。'),
    (18, '关键操作依据', 5, '能把一项本轮关键操作与文献依据或该操作的作用联系起来。'),
    (22, '读数引用', 5, '明确且准确引用所选读数。结合样品、指标、单位和已有时点给分。'),
    (23, '解释与证据', 5, '根据所选读数说明其科学含义，区分参照读数与实测，并避免超出证据推断。'),
    (25, '比较与适用条件', 5, '比较已有、可比的记录，或说明单路线结论在哪个条件或时点成立。'),
    (28, '归纳结论', 6, '概括能由本轮证据支持的结论，清楚说明证据和结论之间的联系。'),
    (27, '验证下一步', 4, '提出具体可执行的调整，说明准备用什么证据判定该调整是否有效。'),
)

# 每个正向操作事件只计入一个分组。
SCORE_OPERATIONS = {
    'r1-a': (
        ('chem-a-isolate', 'chem-a-setup'),
        ('chem-a-protect', 'chem-a-stir'),
        ('chem-a-wait', 'chem-a-6', 'chem-a-9'),
        ('chem-a-sample', 'chem-a-nmr-solid', 'chem-a-nmr-mix'),
        ('chem-a-nmr', 'chem-a-identify'),
    ),
    'r1-b': (
        ('chem-b-rutin', 'chem-b-prime'),
        ('chem-b-load', 'chem-b-start'),
        ('chem-b-prepare', 'chem-b-wait'),
        ('chem-b-sample', 'chem-b-spin', 'chem-b-filter'),
        ('chem-b-lc-glycosides', 'chem-b-lc-quercetin'),
    ),
    'r2': (
        ('r1-buffer', 'r1-quercetin', 'r1-sucrose', 'r1-udp', 'r1-water'),
        ('r1-place', 'r1-conditions', 'r1-run'),
        ('r1-ugt', 'r1-sus', 'r1-mix'),
        ('r1-sample', 'r1-quench', 'r1-filter'),
        ('r1-hplc', 'r1-lcms'),
    ),
    'r3': (
        ('r2-buffer', 'r2-rutin', 'r2-dmso', 'r2-water'),
        ('r2-conditions', 'r2-prewarm', 'r2-run'),
        ('r2-enzyme', 'r2-mix', 'r2-wait240'),
        ('r2-sample0', 'r2-heat0', 'r2-sample60', 'r2-heat60', 'r2-sample240', 'r2-heat240', 'r2-reconstitute', 'r2-filter'),
        ('r2-hplc',),
    ),
}

OPEN_ITEMS = {
    2: '说明两种逆向设想的前体与应保留的结构。', 3: '说明搜索范围与目标反应的关系。',
    4: '指出所追踪的关键分支，并解释未连通分支的原因。', 7: '以文献或操作差异解释你的主路线选择。',
    10: '提出一个能由本次对照与取样检验的问题。', 12: '用原文解释你接受或拒绝的修订建议。',
    15: '说明你在本路线加入的差异组分以及各自作用。', 18: '联系关键动作和文献解释怎样控制选择性。',
}

REPORT_ITEMS = {
    22: '结合可用检测证据解释目标产物的判断。', 23: '用已选结构证据支持对应的连接或构型判断。',
    24: '核查已用指标的计算、单位和适用条件。', 25: '用配对路线的证据解释操作或选择性差异。',
    26: '指出导师或预设解释中你核对过的内容和自己的判断。',
}

# 列表内动作须全部由 3D 状态机记录才计该步。
OPERATION = {
    'r1-a': {
        14: ['chem-a-protect'], 15: ['chem-a-6', 'chem-a-7'],
        16: ['chem-a-protect', 'chem-a-stir'], 17: ['chem-a-stir', 'chem-a-wait'],
        18: ['chem-a-protect', 'chem-a-6', 'chem-a-9'], 19: ['chem-a-sample', 'chem-a-stop'],
        20: ['chem-a-isolate', 'chem-a-nmr'], 21: ['chem-a-identify', 'chem-a-nmr'],
    },
    'r1-b': {
        14: ['chem-b-rutin', 'chem-b-prepare'], 15: ['chem-b-prepare'],
        16: ['chem-b-load', 'chem-b-prime'], 17: ['chem-b-start', 'chem-b-wait'],
        18: ['chem-b-start', 'chem-b-wait'], 19: ['chem-b-sample'],
        20: ['chem-b-spin', 'chem-b-filter'],
        21: ['chem-b-lc-glycosides', 'chem-b-lc-quercetin'],
    },
    'r2': {
        14: ['r1-quercetin'], 15: ['r1-ugt', 'r1-sus'],
        16: ['r1-place', 'r1-conditions'], 17: ['r1-run'],
        18: ['r1-run', 'r1-mix'], 19: ['r1-sample', 'r1-quench'],
        20: ['r1-filter'], 21: ['r1-hplc'],
    },
    'r3': {
        14: ['r2-rutin'], 15: ['r2-enzyme'],
        16: ['r2-conditions'], 17: ['r2-run'],
        18: ['r2-run', 'r2-mix'],
        19: ['r2-sample60', 'r2-heat60', 'r2-sample240', 'r2-heat240'],
        20: ['r2-reconstitute', 'r2-filter'], 21: ['r2-hplc'],
    },
}
