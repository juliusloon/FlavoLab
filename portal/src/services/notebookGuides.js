import wangPdf from '../assets/papers/Wang2011.pdf?url'
import r1TeachingGuide from '../assets/papers/R1-teaching-guide.pdf?url'
const r1FullText = import.meta.glob('../assets/papers/Bouktaib2002-teaching.pdf', {
  eager: true,
  import: 'default',
  query: '?url',
})['../assets/papers/Bouktaib2002-teaching.pdf']

export const PAPER_GUIDES = {
  'r1-a': {
    sourceId: 'Bouktaib2002', url: r1FullText, guideUrl: r1TeachingGuide,
    originalUrl: 'https://www.sciencedirect.com/science/article/abs/pii/S0040403902012649',
    questions: [
      {
        id: 'route', title: '沿路线找成键步骤',
        hint: '先沿箭头找槲皮素和中间体 5、6。比较相邻两个结构，留意羟基和糖基各发生了什么变化。',
        terms: 'glycosylation（糖基化）、protection（保护）',
        anchor: { page: 2, location: 'Scheme 1 反应路线', guidePage: 1 },
      },
      {
        id: 'structure', title: '从检测证据判断结构',
        hint: '先核对核磁段落写的是哪个化合物，再看作者怎样解释相关信号或偶合常数。回答时可以写出对应化合物编号。',
        terms: 'HMBC（远程碳氢相关）、coupling constant（偶合常数）',
        anchor: { page: 3, location: '核磁表征与化合物 3', guidePage: 2 },
      },
    ],
  },
  'r1-b': {
    sourceId: 'Wang2011', url: wangPdf,
    originalUrl: 'https://academicjournals.org/journal/AJB/article-abstract/A85320B27141',
    license: 'CC BY 4.0',
    questions: [
      {
        id: 'products', title: '看图辨认水解产物',
        hint: '先找三个结构中相同的黄酮骨架，再沿糖链从末端往里看。回答时指出你对照的是哪两个结构。',
        terms: 'rutin（芦丁）、rhamnose（鼠李糖）、quercetin（槲皮素）',
        anchor: { page: 2, location: 'Figure 1 水解产物结构' },
      },
      {
        id: 'methods', title: '读方法，解释两套检测',
        hint: '在 HPLC 方法段查找两个化合物英文名称。比较各自的检测设置，想一想如何用结果判断目标产物生成和进一步水解。',
        terms: 'isoquercitrin（异槲皮苷）、quercetin（槲皮素）、HPLC（高效液相色谱）',
        anchor: { page: 2, location: '材料与方法 · HPLC 检测' },
      },
    ],
  },
  r2: {
    questions: [
      {
        id: 'enzyme-roles', title: '从原文理解两种酶的分工',
        hint: '先在图 1 附近找两种酶的名称。顺着文中描述读出哪一步使用糖供体，哪一步补充糖供体。',
        terms: 'glycosyltransferase（糖基转移酶）、sucrose synthase（蔗糖合酶）、regeneration（再生）',
        anchor: { page: 2, location: 'Fig. 1 与双酶协同讨论' },
      },
      {
        id: 'reaction-group', title: '按文献核对本轮实验组',
        hint: '从 Experimental 找 Synergistic Catalysis，读标准反应组的描述。可从配液、反应或取样终止中选一项，写清它所属的实验组。',
        terms: 'standard reaction mixtures（标准反应体系）、reaction was stopped（终止反应）',
        anchor: { page: 4, location: 'Experimental · Synergistic Catalysis' },
      },
    ],
  },
  r3: {
    questions: [
      {
        id: 'pathway', title: '用反应图说明酶的作用',
        hint: '把箭头两侧的糖链放在一起看，并对照图注里的酶名。回答时说清切掉和保留的是哪部分。',
        terms: 'α-L-rhamnosidase（α-L-鼠李糖苷酶）、biotransformation（生物转化）',
        anchor: { page: 7, location: 'Fig. 6 芦丁转化路线' },
      },
      {
        id: 'detection', title: '用色谱图核对产物判读',
        hint: '对照图注和色谱的样品标记，读清曲线对应的样品。把你的判断和原图中的具体标记联系起来。',
        terms: 'HPLC（高效液相色谱）、standard（标准品）',
        anchor: { page: 6, location: 'Fig. 4 水解产物色谱分析' },
      },
    ],
  },
  'r2-extension': {
    questions: [
      {
        id: 'donor-pathway', title: '在示意图里找糖供体',
        hint: '先用图例确认底物、糖供体和产物的缩写，再沿一条箭头阅读。可以先只解释你选的这一个连接。',
        terms: 'UDP-Glc（UDP-葡萄糖）、Q-3-Glc（槲皮素 3-O-葡萄糖苷）',
        anchor: { page: 3, location: 'Fig. 1 转化示意与图例' },
      },
      {
        id: 'plot', title: '从图中读出产物变化',
        hint: '在图 5 对照图例、纵轴和取样时点。先认出目标产物，再选两组对照。',
        terms: 'cell growth（菌体生长）、production（产物生成）',
        anchor: { page: 9, location: 'Fig. 5 不同投料组的目标产物' },
      },
    ],
  },
}
