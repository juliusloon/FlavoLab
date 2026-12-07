/* ============================================================================
 * FlavoLab 关键词悬浮解释插件 v1.8
 * 功能：自动扫描页面正文中的专业关键词（α-L-鼠李糖苷酶、糖基转移酶、
 *       UGT78D2、蔗糖合酶、UDP-葡萄糖），加虚线下划线；鼠标悬停 / 键盘聚焦 /
 *       触屏点按时弹出解释卡片（含文献反应示意图），卡片内“查看大图”可放大。
 * 用法：本文件是 ES 模块（图片外置后依赖 import.meta.url 解析资产），
 *       由构建器打包引入，例如 Vue 门户 main.js 的
 *       import('@lab/flavo-keyword-tips.js')；不再支持经典 <script src> 直挂。
 *       图片位于 assets/keyword-tips/，构建时指纹化，悬停卡片按需加载。
 * 可选配置（在引入本脚本之前定义）：
 *       window.FLAVO_KW = {
 *         root: 'body',              // 限定扫描范围的 CSS 选择器，默认整页
 *         accent: '#0e7a5f',         // 虚线与链接强调色
 *         enabled: ['rha','gt','ugt','sus','udpg']  // 只启用部分关键词
 *       };
 * 说明：本文件零第三方依赖；三张示意图外置于 assets/keyword-tips/（同源请求，
 *       仅在卡片首次展示对应词条时加载），扫描与卡片行为与 v1.8 冻结版一致。
 * ========================================================================== */
(function () {
  'use strict';

  var CFG = window.FLAVO_KW || {};
  var ACCENT = CFG.accent || '#0e7a5f';
  var ROOT_SEL = CFG.root || 'body';

  var GLOSSARY = [
    {"id": "rha", "display": "α-L-鼠李糖苷酶", "aliases": ["α-L-鼠李糖苷酶", "α-l-鼠李糖苷酶", "鼠李糖苷酶", "α-L-rhamnosidase", "alpha-L-rhamnosidase", "α-L-rhamnosidases"], "meta": "糖苷水解酶 GH78 家族 · EC 3.2.1.40 · 短双歧杆菌 B. breve 重组表达", "source": "Zhang R. 等，Biotechnology Letters, 2015 · DOI 10.1007/s10529-015-1792-6", "sections": [{"h": "选择性从哪里来", "p": "该酶特异性识别并水解 α-1,6的 L-鼠李糖苷键，但没有 α-D-葡萄糖苷酶副活性，因此不会把产物异槲皮苷继续水解回槲皮素——Zhang 原文即强调其“完全无 α-D-glucosidase 活性”，这也是它优于部分真菌鼠李糖苷酶（常伴 β-葡萄糖苷酶副活性）的关键。"}, {"h": "催化机理", "p": "活性中心的一个谷氨酸作为广义酸，向糖苷键的桥氧提供质子，弱化 C–O 键；另一个谷氨酸作为广义碱活化水分子，水分子亲核进攻鼠李糖的异头碳，糖苷键水解断裂，释放游离 L-鼠李糖。黄酮母核的所有羟基与苯环骨架均不发生变化。"}, {"h": "为什么不用酸水解", "p": "芦丁在温和酸水解下很容易连葡萄糖一起脱掉、直接得到槲皮素，中间体异槲皮苷难以截留；酶法水解条件温和、键选择性严格，才能“只剪鼠李糖、不动葡萄糖”。"}]},
    {"id": "gt", "display": "糖基转移酶", "aliases": ["AtUGT78D2", "糖基转移酶", "glycosyltransferase", "glycosyltransferases"], "meta": "以 UDP-糖为供体的转移酶 · 本项目为 GT1 家族植物 UGT", "img": "gt.jpg", "imgCaption": "糖基转移酶结构图", "source": "Pei J.-J. 等，Chemistry of Natural Compounds, 2019 · DOI 10.1007/s10600-019-02712-9", "sections": [{"h": "是什么", "blocks": [{"t": "p", "x": "AtUGT78D2 是拟南芥（Arabidopsis thaliana）来源的 UDP-糖基转移酶（UGT），属于糖基转移酶 GT1 家族，天然功能是把 UDP-Glc 上的葡萄糖转移到黄酮醇（如槲皮素、山柰酚）和花色苷的 3 位羟基上，即黄酮（醇）3-O-葡萄糖基转移酶。Pei 文献用它做体外催化剂，Niu 文献把同一个酶表达在工程枯草芽孢杆菌里。"}]}, {"h": "催化机理", "blocks": [{"t": "p", "x": "槲皮素分子上有 5 个酚羟基（3、5、7、3′、4′ 位），但 AtUGT78D2 具有严格的区域选择性，只识别 C 环上的 3-OH。反应分三步："}, {"t": "li", "x": "去质子：酶活性中心的保守组氨酸作为广义碱，脱去槲皮素 3-OH 的质子，生成酚氧负离子（亲核基团）。"}, {"t": "li", "x": "亲核进攻：酚氧负离子进攻 UDP-Glc 葡萄糖部分的异头碳 C1（类 SN2 置换），UDP 作为离去基团脱离。"}, {"t": "li", "x": "构型翻转：供体中葡萄糖原为 α 构型，产物中翻转为 β 构型，形成 3-O-β-D-葡萄糖苷键——产物即异槲皮苷。"}, {"t": "eq", "x": "UDP-Glc ＋ 槲皮素-3-OH —(AtUGT78D2)→ 异槲皮苷 ＋ UDP"}]}]},
    {"id": "ugt", "display": "UGT78D2", "aliases": ["UGT78D2"], "meta": "拟南芥 UDP-糖基转移酶 · GT1 家族 · UniProt Q9LFJ8", "source": "Pei 2019 · Niu T. 等，Microbial Cell Factories, 2024 · DOI 10.1186/s12934-024-02390-5", "sections": [{"blocks": [{"t": "p", "x": "Niu 等把 Pei 体系里的同一个酶——拟南芥 UGT78D2表达在枯草芽孢杆菌 168体内，让活细胞代替纯酶反应器完成反应。"}, {"t": "p", "x": "同一个 UGT78D2 搬进细胞后，催化的化学反应完全不变，但糖供体不再外加，而是由细胞自己的代谢供给。工程改造围绕“供给—消耗—损失”三个环节展开："}, {"t": "li", "x": "强化供体：过表达 pgcA（葡萄糖磷酸变位酶）与 gtaB（葡萄糖-1-磷酸尿苷转移酶），并敲除 pgi（葡萄糖-6-磷酸异构酶）把碳流从糖酵解重定向到 UDP-Glc 合成，胞内 UDP-Glc 最高提升 7.44 倍。"}, {"t": "li", "x": "堵住底物降解：逐级敲除 1 个槲皮素双加氧酶（yxaG）、3 个开环双加氧酶与 7 个氧化还原酶基因，阻止宿主把槲皮素当有毒物质分解。"}, {"t": "li", "x": "保护产物：敲除 3 个 β-葡萄糖苷酶（bglA、bglH、bglC），防止产物异槲皮苷被细胞重新水解回槲皮素。"}]}]},
    {"id": "sus", "display": "蔗糖合酶", "aliases": ["蔗糖合酶", "GmSUS", "SuSy", "sucrose synthase"], "meta": "EC 2.4.1.13 · GT4 家族 · 大豆 Glycine max（GmSUS）", "img": "sus.jpg", "imgCaption": "蔗糖合酶结构图", "source": "Pei J.-J. 等，Chemistry of Natural Compounds, 2019 · DOI 10.1007/s10600-019-02712-9", "sections": [{"h": "是什么", "blocks": [{"t": "p", "x": "蔗糖合酶（sucrose synthase，SuSy/SUS，EC 2.4.1.13）是植物中催化蔗糖可逆裂解的酶：蔗糖 ＋ UDP ⇌ UDP-Glc ＋ 果糖。GmSUS 特指大豆（Glycine max）来源的蔗糖合酶。它本身是 GT4 家族的糖基转移酶，但在 Pei 体系里不干“转移给黄酮”的活，只负责后勤——供体再生。"}]}, {"h": "为什么需要它", "blocks": [{"t": "li", "x": "解除产物抑制：Pei 的对比实验显示，有无 GmSUS 时初始速率几乎相同，但最终转化率分别为 64.8% 与 98.4%——说明积累的 UDP 会抑制 AtUGT78D2，必须被原位消耗掉。"}, {"t": "li", "x": "降低成本：有了再生循环，只需加催化量的 UDP（0.25 mM）而不必加化学计量的昂贵 UDP-Glc；该论文的最大再生循环数 RCmax＝33，即每分子 UDP 平均循环使用了 33 次。"}]}, {"h": "催化机理", "blocks": [{"t": "li", "x": "UDP 的 β-磷酸氧作为亲核基团，进攻蔗糖葡萄糖单元的异头碳 C1；"}, {"t": "li", "x": "蔗糖的葡萄糖异头碳 C1 与糖苷氧之间的 C–O 键断裂（糖苷氧随果糖离去），葡萄糖被转移给 UDP，重新生成 UDP-Glc，同时释放游离果糖。"}, {"t": "eq", "x": "UDP ＋ 蔗糖 —(GmSUS)→ UDP-Glc ＋ 果糖"}, {"t": "p", "x": "再生出的 UDP-Glc 重新回到 AtUGT78D2 一侧参与糖基化，构成一个闭合的供体循环。"}]}]},
    {"id": "udpg", "display": "UDP-葡萄糖", "aliases": ["UDP-葡萄糖", "尿苷二磷酸葡萄糖", "UDP-glucose", "UDP-Glc", "UDPG"], "meta": "活化的糖基供体 · 高能焦磷酸键", "text": "尿苷二磷酸葡萄糖（UDP-glucose, UDP-Glc）：葡萄糖异头碳 C1 以 α 构型连在 UDP 的 β-磷酸上，是“活化”的葡萄糖——C1–O–P 键能量高、UDP 是极好的离去基团，糖基转移酶只认这种“包装好”的糖。它价格昂贵、不能化学计量投料；转移后释放的 UDP 又会反过来抑制糖基转移酶（产物抑制）——这正是 Pei 2019 引入蔗糖合酶做原位再生的直接动机。在 Niu 2024 的工程细胞里，它改由胞内代谢（pgcA/gtaB 过表达、pgi 敲除）供给。", "img": "udpg.png", "imgCaption": "UDP-Glc 结构：左侧尿苷-二磷酸、右侧 α-D-葡萄糖，红色为高能桥接区", "source": "Pei 2019 · Niu 2024"}
  ];

  /* 图片外置资产：构建器按 import.meta.url 指纹化；键名与 GLOSSARY.img 对应。 */
  var KEYWORD_TIP_IMAGES = {
    'gt.jpg': new URL('./assets/keyword-tips/gt.jpg', import.meta.url).href,
    'sus.jpg': new URL('./assets/keyword-tips/sus.jpg', import.meta.url).href,
    'udpg.png': new URL('./assets/keyword-tips/udpg.png', import.meta.url).href
  };
  GLOSSARY.forEach(function (g) { if (g.img && KEYWORD_TIP_IMAGES[g.img]) g.img = KEYWORD_TIP_IMAGES[g.img]; });

  if (Array.isArray(CFG.enabled)) {
    GLOSSARY = GLOSSARY.filter(function (g) { return CFG.enabled.indexOf(g.id) !== -1; });
  }

  /* ---------- 构建匹配正则 ---------- */
  var aliasToId = {};
  var aliasList = [];
  GLOSSARY.forEach(function (g) {
    g.aliases.forEach(function (a) {
      aliasToId[a.toLowerCase()] = g.id;
      aliasList.push(a);
    });
  });
  aliasList.sort(function (x, y) { return y.length - x.length; });
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var RE = new RegExp(aliasList.map(esc).join('|'), 'giu');
  var ASCII_ONLY = /^[\x20-\x7e]+$/;
  function boundaryOK(text, start, end) {
    // 仅对纯拉丁别名做边界检查，避免切进更长的英文单词
    var before = start > 0 ? text[start - 1] : '';
    var after = end < text.length ? text[end] : '';
    var word = /[A-Za-z0-9]/;
    return !(word.test(before) || word.test(after));
  }

  var SKIP_SEL = 'script,style,noscript,template,textarea,input,select,option,code,pre,svg,canvas,' +
                 'a,button,[contenteditable],[data-fkw-skip],.fkw-term,.fkw-pop,.fkw-lb';

  /* ---------- 样式（内联方式：兼容 style-src 'self' 的严格 CSP 环境） ---------- */
  function sty(el, obj) { for (var k in obj) el.style[k] = obj[k]; return el; }
  function popVisible(p, on) {
    p.style.opacity = on ? '1' : '0';
    p.style.transform = on ? 'translateY(0) scale(1)' : 'translateY(4px) scale(.98)';
    p.style.pointerEvents = on ? 'auto' : 'none';
  }
  function termMark(term, on) {
    term.style.backgroundColor = on ? 'rgba(14,122,95,.10)' : '';
    term.style.borderBottomStyle = on ? 'solid' : 'dashed';
  }

  /* ---------- 扫描并标记关键词 ---------- */
  function scan(root) {
    var scope = root || document.querySelector(ROOT_SEL) || document.body;
    if (!scope || scope.nodeType !== 1) return;
    var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !RE.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        RE.lastIndex = 0;
        var p = node.parentElement;
        if (p && p.closest(SKIP_SEL)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var text = node.nodeValue;
      RE.lastIndex = 0;
      var frag = document.createDocumentFragment();
      var last = 0, m, matched = false;
      while ((m = RE.exec(text)) !== null) {
        var id = aliasToId[m[0].toLowerCase()];
        if (!id) continue;
        if (ASCII_ONLY.test(m[0]) && !boundaryOK(text, m.index, m.index + m[0].length)) continue;
        matched = true;
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        var span = document.createElement('span');
        span.className = 'fkw-term';
        span.setAttribute('data-fkw', id);
        span.setAttribute('tabindex', '0');
        span.setAttribute('role', 'button');
        span.setAttribute('aria-label', m[0] + '：查看名词解释');
        span.textContent = m[0];
        sty(span, { borderBottom: '2px dashed ' + ACCENT, cursor: 'help',
                    paddingBottom: '1px', borderRadius: '2px', transition: 'background-color .18s ease' });
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (!matched) return;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  /* ---------- 悬浮卡片 ---------- */
  var pop = null, popFor = null, hideTimer = null, showTimer = null, pinned = false;

  /* 页面若开着原生 <dialog> 模态框，它位于浏览器 top layer，
   * 外部元素（哪怕 popover）都会被压在它下面且不可交互。
   * 解决办法：把卡片挂进这个 dialog 内部，再借 Popover API 浮到最顶。 */
  function topHost() {
    var d = null;
    try { d = document.querySelector('dialog:modal'); } catch (e) {}
    if (!d) {
      var ds = document.querySelectorAll('dialog[open]');
      if (ds.length) d = ds[ds.length - 1];
    }
    return d || document.body;
  }
  function park(el) {   // 弹窗关闭后把卡片收回 body，避免被 display:none 的 dialog 藏起来
    if (el && el.parentNode && el.parentNode !== document.body &&
        el.parentNode.tagName === 'DIALOG' && !el.parentNode.open) {
      document.body.appendChild(el);
    }
  }

  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'fkw-pop';
    sty(pop, { position: 'fixed', zIndex: '2147483647', width: 'min(420px,92vw)',
      background: '#fff', color: '#24302a', border: '2px solid #24302a',
      boxShadow: '6px 6px 0 rgba(36,48,42,.14)',
      font: '14px/1.75 "Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei",sans-serif',
      maxHeight: '82vh', display: 'flex', flexDirection: 'column',
      inset: 'auto', margin: '0', padding: '0', overflow: 'visible' });
    popVisible(pop, false);
    pop.style.transition = 'opacity .18s ease,transform .18s ease';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '名词解释');
    try { pop.setAttribute('popover', 'manual'); } catch (e) {}   // 进入浏览器 top layer，压过任何 z-index/原生弹窗
    pop.addEventListener('mouseenter', function () { clearTimeout(hideTimer); });
    pop.addEventListener('mouseleave', function () { scheduleHide(); });
    document.body.appendChild(pop);
    return pop;
  }

  function fillPop(g) {
    var p = ensurePop();
    var bodyInner = g.sections
      ? g.sections.map(function () { return '<div class="fkw-pop-sec"></div>'; }).join('')
      : '<p class="fkw-pop-text"></p>';
    p.innerHTML =
      '<div class="fkw-pop-hd"><div class="fkw-pop-title"></div><div class="fkw-pop-meta"></div></div>' +
      '<div class="fkw-pop-bd">' + bodyInner +
      (g.img ? '<figure class="fkw-pop-fig"><img alt=""><figcaption class="fkw-pop-cap"></figcaption></figure>' : '') +
      '</div>' +
      '<div class="fkw-pop-ft"><span class="fkw-pop-src"></span>' +
      (g.img ? '<button type="button" class="fkw-zoom">查看大图 ↗</button>' : '') + '</div>';
    p.querySelector('.fkw-pop-title').textContent = g.display;
    p.querySelector('.fkw-pop-meta').textContent = g.meta;
    p.querySelector('.fkw-pop-src').textContent = '来源：' + g.source;
    sty(p.querySelector('.fkw-pop-hd'), { padding: '12px 16px 8px', borderBottom: '1px dashed #c9d4cc', flexShrink: '0' });
    sty(p.querySelector('.fkw-pop-title'), { fontWeight: '700', fontSize: '16px', lineHeight: '1.4' });
    sty(p.querySelector('.fkw-pop-meta'), { marginTop: '4px', fontSize: '11px', letterSpacing: '.06em', color: ACCENT, fontWeight: '600' });
    sty(p.querySelector('.fkw-pop-bd'), { padding: '12px 16px 14px', flex: '1 1 auto', overflowY: 'auto', minHeight: '0' });
    if (g.sections) {
      var secs = p.querySelectorAll('.fkw-pop-sec');
      g.sections.forEach(function (s, i) {
        var sec = secs[i];
        if (s.h) {
          var h = document.createElement('h3');
          h.textContent = s.h;
          sty(h, { margin: (i === 0 ? '2px' : '14px') + ' 0 6px', fontSize: '15px',
                   fontWeight: '700', color: '#1d5cb8', lineHeight: '1.5' });
          sec.appendChild(h);
        }
        var blocks = s.blocks || (s.p ? [{ t: 'p', x: s.p }] : []);
        blocks.forEach(function (b) {
          var el = document.createElement('p');
          el.textContent = b.t === 'li' ? '• ' + b.x : b.x;
          if (b.t === 'li') sty(el, { margin: '0 0 6px', fontSize: '13.5px', paddingLeft: '15px', textIndent: '-15px' });
          else if (b.t === 'eq') sty(el, { margin: '8px 0 10px', fontSize: '13.5px', fontWeight: '600', color: ACCENT });
          else sty(el, { margin: '0 0 10px', fontSize: '13.5px' });
          sec.appendChild(el);
        });
      });
    } else {
      var tp = p.querySelector('.fkw-pop-text');
      tp.textContent = g.text;
      sty(tp, { margin: '0 0 10px', fontSize: '13.5px' });
    }
    sty(p.querySelector('.fkw-pop-ft'), { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '0 16px 12px', fontSize: '11px', color: '#8a978e', flexShrink: '0' });
    sty(p.querySelector('.fkw-pop-src'), { lineHeight: '1.5' });
    if (g.img) {
      var img = p.querySelector('img');
      img.src = g.img;
      img.alt = g.imgCaption;
      p.querySelector('.fkw-pop-cap').textContent = g.imgCaption;
      sty(p.querySelector('.fkw-pop-fig'), { margin: '0 0 10px', border: '1px solid #dfe7e0', background: '#fff' });
      sty(img, { display: 'block', width: '100%', height: 'auto', cursor: 'zoom-in' });
      sty(p.querySelector('.fkw-pop-cap'), { padding: '6px 8px', fontSize: '11.5px', color: '#6a7a70', borderTop: '1px solid #eef2ee', lineHeight: '1.5' });
      sty(p.querySelector('.fkw-zoom'), { border: 'none', background: 'none', color: ACCENT, font: 'inherit', fontWeight: '600', cursor: 'pointer', padding: '4px 0', whiteSpace: 'nowrap' });
      img.addEventListener('click', openLightbox.bind(null, g));
      p.querySelector('.fkw-zoom').addEventListener('click', openLightbox.bind(null, g));
    }
  }

  function placePop(term) {
    var p = ensurePop();
    var r = term.getBoundingClientRect();
    p.style.visibility = 'hidden';
    popVisible(p, true);
    var pw = p.offsetWidth, ph = p.offsetHeight;
    var x = r.left + r.width / 2 - pw / 2;
    x = Math.max(10, Math.min(x, window.innerWidth - pw - 10));
    var y = r.bottom + 10;
    if (y + ph > window.innerHeight - 10 && r.top - ph - 10 > 10) y = r.top - ph - 10;
    if (y + ph > window.innerHeight - 10) y = Math.max(10, window.innerHeight - ph - 10);
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.visibility = '';
  }

  function show(term, pin) {
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    showTimer = setTimeout(function () {
      var id = term.getAttribute('data-fkw');
      var g = GLOSSARY.find(function (x) { return x.id === id; });
      if (!g) return;
      if (popFor && popFor !== term) { popFor.classList.remove('fkw-open'); termMark(popFor, false); }
      var pp = ensurePop();
      var host = topHost();
      if (pp.parentNode !== host) host.appendChild(pp);
      fillPop(g);
      placePop(term);
      try { if (pop.showPopover && !pop.matches(':popover-open')) pop.showPopover(); } catch (e) {}
      popFor = term;
      pinned = !!pin;
      term.classList.add('fkw-open');
      termMark(term, true);
    }, 90);
  }
  function scheduleHide() {
    clearTimeout(showTimer);
    if (pinned) return;                      // 触屏点按固定的卡片不被合成事件误关
    hideTimer = setTimeout(function () { if (!pinned) hide(); }, 220);
  }
  function hide() {
    if (pop) {
      try { if (pop.hidePopover && pop.matches(':popover-open')) pop.hidePopover(); } catch (e) {}
      popVisible(pop, false);
      park(pop);
    }
    if (popFor) { popFor.classList.remove('fkw-open'); termMark(popFor, false); popFor = null; }
    pinned = false;
  }

  /* ---------- 大图 Lightbox ---------- */
  var lb = null, lbOpener = null;
  function openLightbox(g) {
    lbOpener = document.activeElement;
    if (!lb) {
      lb = document.createElement('div');
      lb.className = 'fkw-lb';
      sty(lb, { position: 'fixed', top: '0', right: '0', bottom: '0', left: '0',
        zIndex: '2147483647', background: 'rgba(20,28,24,.82)', display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '4vmin', opacity: '0', pointerEvents: 'none', transition: 'opacity .2s ease',
        margin: '0', overflow: 'hidden' });
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      try { lb.setAttribute('popover', 'manual'); } catch (e) {}
      lb.innerHTML = '<button type="button" class="fkw-lb-x" aria-label="关闭大图">×</button>' +
                     '<img alt=""><div class="fkw-lb-cap"></div>';
      sty(lb.querySelector('.fkw-lb-x'), { position: 'absolute', top: '18px', right: '22px',
        width: '44px', height: '44px', border: '2px solid #e8efe9', background: 'transparent',
        color: '#e8efe9', fontSize: '20px', cursor: 'pointer', lineHeight: '1' });
      sty(lb.querySelector('img'), { maxWidth: '94vw', maxHeight: '80vh', background: '#fff',
        border: '2px solid #24302a', boxShadow: '8px 8px 0 rgba(0,0,0,.35)' });
      sty(lb.querySelector('.fkw-lb-cap'), { marginTop: '12px', color: '#e8efe9', fontSize: '13px',
        textAlign: 'center', maxWidth: '80vw', lineHeight: '1.6' });
      lb.addEventListener('click', function (e) {
        if (e.target === lb || e.target.classList.contains('fkw-lb-x')) closeLightbox();
      });
      document.body.appendChild(lb);
    }
    lb.querySelector('img').src = g.img;
    lb.querySelector('img').alt = g.imgCaption;
    lb.querySelector('.fkw-lb-cap').textContent = g.imgCaption;
    var host = topHost();
    if (lb.parentNode !== host) host.appendChild(lb);
    lb.style.opacity = '1';
    lb.style.pointerEvents = 'auto';
    try { if (lb.showPopover && !lb.matches(':popover-open')) lb.showPopover(); } catch (e) {}
    lb.querySelector('.fkw-lb-x').focus();
  }
  function closeLightbox() {
    if (lb) {
      try { if (lb.hidePopover && lb.matches(':popover-open')) lb.hidePopover(); } catch (e) {}
      lb.style.opacity = '0';
      lb.style.pointerEvents = 'none';
      park(lb);
    }
    if (lbOpener && lbOpener.focus) lbOpener.focus();
    lbOpener = null;
  }

  /* ---------- 事件委托 ---------- */
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest && e.target.closest('.fkw-term');
    if (t) show(t);
  });
  document.addEventListener('mouseout', function (e) {
    var t = e.target.closest && e.target.closest('.fkw-term');
    if (t) scheduleHide();
  });
  document.addEventListener('focusin', function (e) {
    var t = e.target.closest && e.target.closest('.fkw-term');
    if (t) show(t);
  });
  document.addEventListener('focusout', function (e) {
    var t = e.target.closest && e.target.closest('.fkw-term');
    if (t) scheduleHide();
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.fkw-term');
    if (t) {
      if (pinned && popFor === t) { hide(); return; }   // 再次点按同一词：收起
      show(t, true);                                    // 点按：固定展开（触屏/鼠标均可）
      return;
    }
    if (pop && !pop.contains(e.target)) hide();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeLightbox();
      hide();
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList &&
        e.target.classList.contains('fkw-term')) {
      e.preventDefault();
      show(e.target);
    }
  });
  window.addEventListener('scroll', function () { if (popFor) placePop(popFor); }, { passive: true });
  window.addEventListener('resize', function () { if (popFor) placePop(popFor); });

  /* ---------- SPA 内容变化自动重扫 ---------- */
  var moTimer = null;
  var mo = new MutationObserver(function (muts) {
    clearTimeout(moTimer);
    moTimer = setTimeout(function () {
      // 先收取 debounce 窗口内排队的真实记录，再暂停观察，避免批处理自身的
      // DOM 改动（包裹/扫描/拆包）作为新记录回灌造成自激翻倍。
      var batch = muts.concat(mo.takeRecords());
      mo.disconnect();
      batch.forEach(function (mu) {
        if (mu.type === 'characterData' && mu.target.parentElement &&
            !mu.target.parentElement.closest(SKIP_SEL)) {
          var p = mu.target.parentElement;
          if (!RE.test(p.textContent)) return;
          RE.lastIndex = 0;
        }
        mu.addedNodes && mu.addedNodes.forEach(function (n) {
          if (n.nodeType === 1 && !n.closest(SKIP_SEL)) scan(n);
          else if (n.nodeType === 3 && n.parentElement && !n.parentElement.closest(SKIP_SEL)) {
            var w = document.createElement('span');
            n.parentElement.insertBefore(w, n);
            w.appendChild(n);
            scan(w);
            while (w.firstChild) w.parentNode.insertBefore(w.firstChild, w);
            w.remove();
          }
        });
      });
      mo.takeRecords();
      mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    }, 250);
  });

  function boot() {
    scan();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 调试/手动接口 */
  window.FlavoKeywordTips = {
    rescan: scan,
    version: '1.8-toplayer',
    diag: function () {                       // 控制台输入 FlavoKeywordTips.diag() 自检
      if (!pop) return '还没有生成悬浮卡片，请先悬停一个关键词再调用';
      var r = pop.getBoundingClientRect();
      var el = document.elementFromPoint(r.left + r.width / 2, Math.min(window.innerHeight - 8, Math.max(8, r.top + 24)));
      return {
        version: '1.8-toplayer',
        inTopLayer: !!(pop.matches && pop.matches(':popover-open')),
        host: pop.parentNode ? pop.parentNode.tagName : 'none',
        zIndex: getComputedStyle(pop).zIndex,
        cover: el ? ((el === pop || pop.contains(el)) ? 'OK：卡片在最上层' :
            '被 ' + el.tagName + (el.className ? '.' + String(el.className).split(' ').join('.') : '') +
            ' 遮挡 (z-index=' + getComputedStyle(el).zIndex + ')') : '探测点超出屏幕'
      };
    }
  };
})();
