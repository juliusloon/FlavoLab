import { BENCH_ENGINE as E } from '@lab/bench/engine.js'
const highlights = {
  R1: ['UGT 催化葡萄糖基转移，GmSUS 利用蔗糖和 UDP 再生活化供体。', '结合标准反应和补料反应，比较供体再生与酶量对结果的影响。'],
  R2: ['α-L-鼠李糖苷酶选择性去除芦丁末端的鼠李糖基。', '结合不同时点的 HPLC 图和终点数据，观察转化过程。'],
  R3: ['工程菌将外加槲皮素转化为异槲皮苷，胞内供体供给参与反应。', '结合菌株逐级对照、产量与生物量，理解代谢改造的效果。']
};

export function paperGuideData(routeId, content) {
  const card = content.case_page.route_cards.find(row => row.id === routeId);
  const result = { R1: '补料批次终点 3830 mg/L，摩尔转化率 94.3%，供体再生循环数 RCmax 33。', R2: '20 mM 芦丁在 60 min 转化 91%，240 min 达 99%（19.87 mM，约 9.23 g/L）。', R3: '菌株产量依次为 0.37、0.42、1.64、3.58 g/L；发酵罐 B 报告 35.6 g/L。' };
  const controls = { R1: '比较不同酶组合：GmSUS 组转化率 98.4%，对应对照组 64.8%。', R2: '结合 Fig. 4 的不同时点色谱图与 Fig. 5 的三次重复结果阅读。', R3: '比较逐级改造菌株、产物浓度和生物量；相关结果包含三次生物学重复。' };
  const rt = E.routes[routeId];
  let note;
  if (routeId === 'R1') note = '标准反应与补料反应分别阅读，并核对各自的条件和结果。';
  else if (routeId === 'R2') note = '方法与图注中的 DMSO 为 5%，正文另有 0.5% 的表述；阅读时请对照原文核实。';
  else note = '分别比较摇瓶与发酵罐条件，以及外加槲皮素的转化过程。';
  const methods = {
    R1: [['HPLC 定量', 'C18 柱（250 × 4.6 mm，5 μm）；甲醇/蒸馏水 55:45；运行 15 min，流速 0.8 mL/min，检测波长 368 nm。比较标准品与样品的保留时间，并依据标准曲线定量。'], ['LC/MS 鉴定', 'LTQ Orbitrap XL，负离子模式；喷雾电压 3.5 kV、温度 300 °C。用于辅助确认槲皮素和异槲皮苷的身份。']],
    R2: [['TLC 初步鉴别', '硅胶 G 板，分别点标准品和样品；乙酸乙酯/甲醇/水 30:5:4 展开，喷 10% 硫酸乙醇溶液，再于 110 °C 加热 5 min 显色。'], ['HPLC 定量', 'XTerra C18 柱（250 × 4.6 mm，5 μm），柱温 30 °C，标准品和样品各进样 10 μL；0.1% TFA 水相与乙腈为流动相，流速 0.5 mL/min，350 nm 检测。乙腈 0–20 min 由 20% 升至 40%，20–30 min 保持 40%；文献进行了三次重复分析。']],
    R3: [['HPLC 定量', 'Agilent 1260，Zorbax SB-C18（5 μm）；乙腈与含 0.5% 硼酸的水为流动相，流速 1 mL/min，柱温 30 °C，254 nm 检测。原文柱长出现 240 和 250 mm 两种表述，阅读时请对照原文。'], ['LC-MS 鉴定', 'AB Sciex Q-TOF 5600+，HSS T3 C18 柱（2.1 × 100 mm，1.8 μm），负离子模式。Fig. 2 中槲皮素和异槲皮苷的 [M−H]⁻ 分别为 m/z 301.02 和 463.07，与标准品比较确认。'], ['菌体生长', 'OD600 用于观察菌体生长；结合产物分析一起评价菌株表现。']]
  };
  return { card, result: result[routeId], controls: controls[routeId], rt, note, methods: methods[routeId], highlights: highlights[routeId] }
}
