/* 自建矢量透视模型：参考用户提供的实验室构图，不含外部图片或第三方模型。 */
export const LAB_SCENE=(()=>{
  const object=(id,label,body,transform='')=>{
    const areas={
      reactor:[570,270,180,165],
      processing:[730,400,126,100],
      dryer:[713,203,162,137],
      cooler:[613,452,98,47],
      filtration:[912,365,94,131],
      spectro:[752,260,125,77],
      hplc:[889,160,142,181]
    },a=areas[id];
    return `<g class="lab-object" data-object="${id}" ${transform?`transform="${transform}"`:''} role="button" tabindex="0" aria-label="${label}">${a?`<rect x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" fill="transparent"/>`:''}${body}</g>`;
  };
  const halo=(x,y,rx,ry)=>`<ellipse class="halo target-ring" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#45c7ff25" stroke="#64cfff" stroke-width="2.5"/><path class="guide-arrow" d="M${x-7} ${y-ry-19}l7 8 7-8" fill="none" stroke="#24b6ee" stroke-width="3"/>`;
  const label=(x,y,title,sub='')=>`<text class="object-label" x="${x}" y="${y}" text-anchor="middle">${title}</text>${sub?`<text class="object-small" x="${x}" y="${y+20}" text-anchor="middle">${sub}</text>`:''}`;
  function bottle(x,y,name,amber=false,scale=1){return `<g transform="translate(${x} ${y}) scale(${scale})"><ellipse cx="18" cy="85" rx="24" ry="5" fill="#27364725"/><path d="M9 9H27V22Q38 30 38 39V80Q38 85 32 85H4Q-2 85-2 80V39Q-2 30 9 22Z" fill="${amber?'url(#amberGlass)':'url(#glass)'}" stroke="${amber?'#654b3a':'#90a5ae'}"/><path d="M4 49H33V78H4Z" fill="#fbfbf5" stroke="#da6573" stroke-width="1"/><path d="M6 53H31" stroke="#d44c64" stroke-width="3"/><text x="18" y="65" text-anchor="middle" font-size="7" fill="#334653">${name}</text><path d="M10 29V45M10 68V76" stroke="#fff" opacity=".45" stroke-width="3"/><rect class="bottle-cap" x="7" y="0" width="23" height="13" rx="3" fill="url(#cap)"/></g>`;}
  function tube(x,y,cap='#2797c9',s=1){return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 0H7V36L0 47-7 36Z" fill="url(#glass)" stroke="#8faab7"/><rect class="bottle-cap" x="-9" y="-5" width="18" height="7" rx="2" fill="${cap}"/><path d="M-5 25H5V35L0 43-5 35Z" fill="#dcb35d" opacity=".4"/></g>`;}
  // 移动设备时，容器锚点同步变化，避免摇瓶悬空或偏离夹具。
  function positions(route){
    return {
      rack:[340,372,0.7],
      bench:[533,407,0.78],
      reactor:route==='R3'?[575,273,0.62]:[655,288,0.62],
      termination:[655,288,0.62],
      cooling:[662,428,0.45],
      processing:[800,407,0.52],
      dryer:[812,230,0.34],
      filtration:[946,452,0.28],
      samples:[360,401,0.65],
      hplc:[1001,257,0.5]
    };
  }
  function device(route){const title={R1:'恒温孵育模块',R2:'恒温水浴',R3:'恒温摇床'}[route];let top='';
    if(route==='R2')return object('reactor','恒温水浴（参考图外形）',`${halo(657,420,101,22)}<g id="water-bath-body" filter="url(#shadow)">
      <path d="M574 327L625 349V423L574 400Z" fill="#e9e8e2" stroke="#aeb6b9"/>
      <path d="M625 349L742 328V402L625 423Z" fill="url(#bathWhite)" stroke="#b4bbbd"/>
      <path d="M574 327L690 307L742 328L625 349Z" fill="url(#steelRim)" stroke="#909d9f"/>
      <path d="M587 328L688 312L729 328L625 344Z" fill="#68777c" stroke="#d8e0df"/>
      <path d="M587 328L595 336L625 350V344Z" fill="#879699"/><path d="M688 312V322L719 333L729 328Z" fill="#a6b2b4"/>
      <path d="M596 336L688 322L718 333L625 347Z" fill="#9bc4ca" opacity=".68"/>
      <path d="M603 335L686 323M619 340L702 327" stroke="#d7ebed" stroke-width="1" opacity=".8"/>
      <path d="M577 329L625 351L739 330" fill="none" stroke="#f8faf7" stroke-width="2.5"/>
      <path d="M597 352L616 359V372L597 365Z" fill="#202c2e"/><path d="M600 356l12 4" stroke="#596e6e"/>
      <path d="M685 378L728 370V396L685 404Z" fill="#182a2d" stroke="#c7d3cf"/>
      <text id="device-temperature" x="690" y="388" transform="rotate(-10 690 388)" fill="#c8edf2" font-size="8">未设参数</text>
      <circle id="device-led" cx="720" cy="389" r="2.7" fill="#b7c8c8"/>
    </g>${label(657,454,'恒温水浴','参考图：白色箱体 · 不锈钢敞口槽')}`);
    if(route==='R3')return object('reactor','恒温摇床（后侧独立设备位）',`${halo(654,416,100,20)}
      <g id="shaker-body" filter="url(#shadow)"><path d="M570 362H741V409H570Z" fill="url(#housing)" stroke="#8da5b6"/>
      <path d="M741 362l14-14v48l-14 13Z" fill="#a7bbc9"/>
      <path d="M580 350H730L741 366H570Z" fill="#869eae" stroke="#bed5e2"/>
      <path id="device-lid" d="M574 356V261Q650 235 738 267V356Z" fill="#d9f1fa44" stroke="#a8c8da" stroke-width="2"/>
      <path d="M634 253h35v7h-35Z" fill="#4a687b"/>
      <ellipse cx="655" cy="351" rx="29" ry="10" fill="#507b8f" stroke="#b5d9e7" stroke-width="2"/>
      <path d="M626 350l6 12M684 350l-6 12M639 343l-5-6M671 343l5-6" stroke="#a9d2e4" stroke-width="3"/>
      <ellipse cx="600" cy="350" rx="15" ry="5" fill="none" stroke="#b5c8d1" stroke-width="2"/>
      <rect x="586" y="378" width="105" height="21" rx="3" fill="#163e58"/><text id="device-temperature" x="594" y="393" class="lcd-text">未设参数</text><circle id="device-led" cx="714" cy="388" r="5" fill="#bac6ca"/>
      <path d="M582 410v7M727 410v7" stroke="#344c5e" stroke-width="7"/>
      </g>${label(654,449,'恒温摇床','后侧独立设备位 · 摇瓶对准中央夹具')}`,'translate(-80 -20)');
    if(route==='R1')top=`<path d="M601 333L704 333 726 365 584 365Z" fill="#d7dce0" stroke="#9da8b2"/>${[0,1,2].map(row=>[0,1,2,3,4].map(col=>`<ellipse cx="${607+col*20}" cy="${343+row*7}" rx="5" ry="2.5" fill="#526674" stroke="#c0cbd1"/>`).join('')).join('')}`;
    return object('reactor','反应设备',`${halo(655,421,105,26)}<g filter="url(#shadow)"><path d="M576 365H734V411H576Z" fill="url(#housing)" stroke="#9caab5"/><path d="M734 365L746 350V398L734 411Z" fill="#a6b2bd"/>${top}<rect x="591" y="377" width="101" height="24" rx="3" fill="#163e58"/><text id="device-temperature" class="lcd-text" x="600" y="394">未设参数</text><circle id="device-led" cx="712" cy="389" r="5" fill="#bac6ca"/><path d="M588 412V419M723 412V419" stroke="#344552" stroke-width="8"/></g>${label(656,453,title,route==='R2'?'55°C反应 / 100°C终止复用':'放入容器 · 设温 · 启动')}`);
  }
  function render(s,p){return `<defs>
    <linearGradient id="wall" x2="0" y2="1"><stop stop-color="var(--fg-color-canvas)"/><stop offset="1" stop-color="var(--fg-color-border)"/></linearGradient>
    <linearGradient id="desk" x2="0" y2="1"><stop stop-color="#5a5b63"/><stop offset="1" stop-color="#343a43"/></linearGradient>
    <linearGradient id="cabinet" x2=".8" y2="1"><stop stop-color="var(--fg-color-accent)"/><stop offset="1" stop-color="var(--fg-color-accent-hover)"/></linearGradient>
    <linearGradient id="housing" x2="1" y2="1"><stop stop-color="#fbfcfd"/><stop offset=".55" stop-color="#dce2e8"/><stop offset="1" stop-color="#b1becb"/></linearGradient>
    <linearGradient id="bathWhite" x2="1" y2="1"><stop stop-color="#f8f8f2"/><stop offset="1" stop-color="#dadfdc"/></linearGradient>
    <linearGradient id="steelRim" x2="1" y2=".6"><stop stop-color="#e2e7e5"/><stop offset=".25" stop-color="#8b9697"/><stop offset=".55" stop-color="#e6eae6"/><stop offset="1" stop-color="#a3afb0"/></linearGradient>
    <linearGradient id="glass" x2="1" y2="0"><stop stop-color="#eefaff" stop-opacity=".75"/><stop offset=".2" stop-color="#c6e4ef" stop-opacity=".3"/><stop offset=".45" stop-color="#fff" stop-opacity=".6"/><stop offset=".7" stop-color="#bfdae5" stop-opacity=".15"/><stop offset="1" stop-color="#d3e8f1" stop-opacity=".7"/></linearGradient>
    <linearGradient id="amberGlass" x2="1" y2="0"><stop stop-color="#382924"/><stop offset=".27" stop-color="#81533a"/><stop offset=".5" stop-color="#4c3129"/><stop offset=".75" stop-color="#6f4836"/><stop offset="1" stop-color="#2e2424"/></linearGradient>
    <linearGradient id="cap" x2="0" y2="1"><stop stop-color="#43aae1"/><stop offset="1" stop-color="#146392"/></linearGradient>
    <filter id="shadow" x="-30%" y="-25%" width="160%" height="170%"><feDropShadow dx="2" dy="7" stdDeviation="4" flood-color="#101a25" flood-opacity=".25"/></filter>
  </defs>
  <rect width="1120" height="710" fill="url(#wall)"/>
  <path d="M0 0H36V322H0ZM1085 0H1120V322H1085Z" fill="#6ba8c2"/>
  ${[66,419,772].map(x=>`<g><rect x="${x}" y="24" width="282" height="194" fill="#f4f6f7" stroke="#b9c2cb" stroke-width="9"/><rect x="${x+10}" y="34" width="262" height="143" fill="#bfc2cc"/>${[65,97,129,161].map(y=>`<path d="M${x+11} ${y}h260" stroke="#a6abb6" stroke-width="2"/>`).join('')}<path d="M${x+141} 180v35" stroke="#c4cbd2" stroke-width="7"/></g>`).join('')}
  <path d="M0 288H1120L1120 328H0Z" fill="#555965"/><path d="M0 288H1120" stroke="#9298a5" stroke-width="6"/>
  ${[0,1,2,3,4,5,6,7].map(i=>`<rect x="${i*142+3}" y="325" width="135" height="31" fill="url(#cabinet)" stroke="#bbc9d5" stroke-width="3"/>`).join('')}
  <path d="M52 111V342M1063 111V342" stroke="#8c98a7" stroke-width="10"/><path d="M58 110V341M1069 110V341" stroke="#edf2f6" stroke-width="3"/>
  <rect x="47" y="250" width="1027" height="12" fill="#aab5c3"/><path d="M47 250H1074" stroke="#e9edf4" stroke-width="3"/>
  ${bottle(123,180,'缓冲液',false,0.8)}${bottle(174,180,'DMSO',false,0.8)}${bottle(225,180,'蔗糖',false,0.8)}${bottle(276,180,'UDP',false,0.8)}
  ${bottle(405,180,'槲皮素',true,0.8)}${bottle(456,180,'芦丁',true,0.8)}${bottle(507,180,'标准品',true,0.8)}
  ${bottle(648,180,'培养基',false,0.8)}${bottle(699,180,'甲醇',true,0.8)}${bottle(750,180,'纯水',false,0.8)}
  <text x="93" y="285" class="shelf-label">公共试剂架 · 底物 / 缓冲液 / 溶剂</text>
  <path d="M77 346H1040L1120 556H0Z" fill="url(#desk)" stroke="#69717d" stroke-width="2"/>
  <path d="M0 556H1120V577H0Z" fill="#252f3a"/><path d="M0 558H1120" stroke="#a7b6c1" stroke-width="3"/>
  <rect x="0" y="578" width="1120" height="132" fill="#737f8d"/>
  ${[0,1,2,3,4,5,6].map(i=>`<g><rect x="${i*160+4}" y="581" width="151" height="124" fill="url(#cabinet)" stroke="#c5d4df" stroke-width="4"/><rect x="${i*160+13}" y="588" width="132" height="14" rx="4" fill="#d3dce6" stroke="#889cac"/><path d="M${i*160+14} 610h130" stroke="#60b9dc"/></g>`).join('')}
  ${object('outlet','试剂瓶取用区',`<g transform="translate(-115 -5)">${halo(280,438,78,23)}<path d="M202 418H345L356 434H194Z" fill="#c9e4ed" stroke="#6c9bac"/><path d="M194 434H356V441H194Z" fill="#629ab0"/>
  <g id="source-base" class="draggable reagent-source" data-source="base" data-drag="source" role="button" tabindex="0" aria-label="基础试剂瓶组（可拖动）"><rect x="205" y="352" width="120" height="82" fill="transparent"/>${p.base.map((id,i)=>bottle(206+i*23,368,({buffer75:'缓冲液',buffer65:'缓冲液',quercetin:'槲皮素',udp:'UDP',sucrose:'蔗糖',dmso10:'DMSO',dmso5:'DMSO',rutin:'芦丁',medium:'培养基',cells:'菌液'})[id],['quercetin','rutin'].includes(id),0.60)).join('')}<text x="252" y="431" text-anchor="middle" fill="#284e65" font-size="9">基础瓶组</text></g>
  <g id="source-single" class="draggable reagent-source" data-source="single" data-drag="source" role="button" tabindex="0" aria-label="单项试剂瓶（可拖动）">${bottle(328,360,'试剂',true,0.70)}<text id="single-reagent-label" x="340" y="452" text-anchor="middle" class="object-small" font-size="10">当前单项试剂</text></g>
  ${label(280,479,'试剂瓶取用区','拖瓶加入 / 移液器取液')}</g>`)}
  ${object('tools','移液与冷藏工具',`<g transform="translate(-100 -10)">${halo(413,360,64,17)}<path d="M354 320H387V348H354Z" fill="#eaf3f6" stroke="#9faeb9"/><path d="M350 319H391V326H350Z" fill="#3799c1"/>${[0,2].map(i=>`<g transform="translate(${402+i*13} 288) rotate(12)"><rect x="-4" y="0" width="8" height="31" rx="3" fill="#e4eef4" stroke="#849bac"/><rect x="-3" y="-5" width="6" height="6" fill="#2a94c4"/><path d="M-2 31L0 48 2 31" fill="#9cb5c2"/></g>`).join('')}<path d="M396 340H444V347H396Z" fill="#9fb4c3"/><path d="M450 326H488L494 351H447Z" fill="#82d0e2" stroke="#7ca7b7"/><g id="source-catalyst" class="draggable reagent-source" data-source="catalyst" data-drag="source" role="button" tabindex="0" aria-label="催化酶瓶组（可拖动）" display="${p.enzymes.length?'inline':'none'}"><rect x="447" y="300" width="49" height="52" fill="transparent"/>${tube(459,320,'#b07bc9',0.42)}${tube(474,320,'#b07bc9',0.42)}</g><text x="468" y="344" fill="#285a71" font-size="8" text-anchor="middle">酶 · 冰盒</text>${label(421,381,'移液器 / 吸头 / 冰盒')}</g>`)}
  ${object('rack','容器与样品架',`<g transform="translate(-80 0)">${halo(423,468,65,19)}<path d="M366 431H469L484 452H353Z" fill="#7dc9df" stroke="#448ba8"/><path d="M353 452H484V469H353Z" fill="#3e92b2"/><g id="empty-tubes" class="draggable" data-drag="container">${[375,397,419,441,463].map((x,i)=>tube(x,402,i%2?'#d9a657':'#2e98c7',0.7)).join('')}</g><g id="rack-sample" class="draggable" data-drag="sample" visibility="hidden">${tube(440,405,'#e8ad4e',0.9)}<rect x="424" y="424" width="32" height="16" rx="2" fill="#fff"/><text x="440" y="436" text-anchor="middle" font-size="11" fill="#2a536b">S01</text></g>${label(420,501,'容器 / 样品架','取容器 · 样品编号')}</g>`)}
  <ellipse data-drop="bench" id="bench-drop" cx="533" cy="485" rx="57" ry="27" fill="#19344728" stroke="#a6d7ec99" stroke-dasharray="4 4"/><text x="533" y="527" class="object-small" text-anchor="middle">中央加样工作位</text>
  ${device(s.route)}
  ${object('processing','样品前处理托盘',`${halo(797,480,57,17)}<path d="M747 449H839L855 473H733Z" fill="#d3e6ee" stroke="#7f9fae"/><path d="M733 473H855V481H733Z" fill="#8aabbc"/>${bottle(754,407,'S01',false,0.40)}<path d="M822 418v38" stroke="#bdcdd6" stroke-width="4"/>${label(793,516,s.route==='R1'?'甲醇终止 / 样品转移':'前处理托盘',s.route==='R2'?'提取 · 甲醇复溶':'保留样品与方法记录')}`)}
  ${s.route==='R2'?object('cooler','样品冷却位',`${halo(664,486,43,14)}<path d="M626 461H692L709 482H615Z" fill="#a6deea" stroke="#75a8bb"/><path d="M615 482H709V493H615Z" fill="#7ec1d9"/><path d="M631 464l13 5-9 9-10-6 6-8M670 464l13 6-8 8-12-6 7-8" fill="#e5f7fc" stroke="#bde6f3"/>${label(663,530,'冷却位','教学补充 · 条件需查阅实验方法')}`):''}
  ${s.route==='R2'?object('dryer','真空冷冻干燥机',`${halo(812,325,59,17)}<g filter="url(#shadow)"><path d="M763 283H856V329H763Z" fill="url(#housing)" stroke="#8ea6b6"/><path d="M856 283l14-10v46l-14 10Z" fill="#a1b9c8"/><path d="M776 282V230Q810 208 844 230V282Z" fill="#d9f4ff77" stroke="#9bbbcf" stroke-width="2"/><ellipse cx="810" cy="281" rx="35" ry="10" fill="#b6cfdd" stroke="#719bb3"/><path d="M786 263h47M786 243h47" stroke="#8faebf" stroke-width="3"/><path d="M811 213v-10M798 204h25" stroke="#5e7e94" stroke-width="3"/><rect x="775" y="298" width="67" height="19" rx="2" fill="#24475f"/><text id="dryer-lcd" x="779" y="311" fill="#b5eafa" font-size="9">待装样</text><g id="dryer-vacuum-system" data-system="lyophilizer"><path id="vacuum-flow" d="M763 307H749V287H740" stroke="#6fabc0" stroke-width="3" fill="none" stroke-dasharray="4 3"/><g id="dryer-vacuum-pump"><rect x="716" y="274" width="25" height="29" rx="3" fill="#7997aa" stroke="#abc5d1"/><path d="M721 277v23M726 277v23M731 277v23" stroke="#4d6c80"/><rect x="713" y="302" width="32" height="6" rx="2" fill="#47697d"/><path d="M724 274v-5h9v5" fill="none" stroke="#7895a8" stroke-width="3"/><text x="729" y="323" text-anchor="middle" fill="#d9eef7" font-size="9">独立真空泵</text></g></g></g>${label(813,356,'真空冷冻干燥机','预冻 → 升华 → 解吸')}`):''}
  ${s.route==='R2'?object('filtration','0.45 μm针式过滤组件',`${halo(958,474,47,15)}<g id="filter-syringe" transform="translate(944 419)"><rect x="-8" y="-26" width="16" height="42" rx="2" fill="#d9effa" stroke="#7fa4b8"/><path d="M-12-26h24" stroke="#a0bbc8" stroke-width="3"/><g id="filter-plunger"><path d="M0-49v35M-11-49h22M-7-14H7" stroke="#93b1c1" stroke-width="3"/></g><path d="M0 16v7" stroke="#8ca8b8" stroke-width="3"/><ellipse cy="27" rx="15" ry="5" fill="#6ebcda" stroke="#c4e9f5"/><path d="M0 32v6" stroke="#a9d7eb" stroke-width="3"/><text x="23" y="30" fill="#d1ecf7" font-size="9">0.45 μm</text></g><path d="M930 464h29v20q-14 7-29 0Z" fill="url(#glass)" stroke="#b7d7e6"/><path id="filtered-liquid" d="M932 478h25v5q-12 5-25 0Z" fill="#81d0e6" opacity="0"/>${label(958,520,'针式过滤组件','注射器 · 滤器 · 收集瓶')}`):''}
  ${s.route==='R3'?object('spectro','分光光度计（OD600）',`${halo(819,330,57,16)}<path d="M767 278H860L875 299H754Z" fill="url(#housing)" stroke="#9aafbf"/><path d="M754 299H875V330H754Z" fill="#cad6e1" stroke="#96aaba"/><path d="M818 272h35v25h-35Z" fill="#829aaa" stroke="#c4d7e4"/><rect x="768" y="305" width="48" height="15" fill="#24475f"/><text x="773" y="316" font-size="9" fill="#b5eafa">OD600</text><path d="M837 289v-26h9v26" fill="#d6eef7" stroke="#89abbe"/>${label(818,359,'分光光度计','OD600 · 生长观察')}`):''}
  ${object('hplc','HPLC分析设备',`${halo(958,334,81,17)}<g filter="url(#shadow)"><path d="M892 213H1008V320H892Z" fill="url(#housing)" stroke="#8d9dac"/><path d="M1008 213L1028 228V324L1008 320Z" fill="#a6b5c2"/>${[223,253,283].map(y=>`<rect x="901" y="${y}" width="97" height="25" rx="2" fill="#e8eef2" stroke="#b1bfca"/><rect x="910" y="${y+8}" width="33" height="8" rx="2" fill="#267ca5"/><circle cx="986" cy="${y+12}" r="2" fill="#5cb593"/>`).join('')}<g id="hplc-fluid-lines" data-system="hplc"><path d="M917 164V190Q917 200 931 204V229M955 164V188Q955 202 977 208V229" fill="none" stroke="#526e81" stroke-width="2"/></g>${bottle(906,163,'A',false,0.49)}${bottle(944,163,'B',false,0.49)}</g>${label(958,364,'HPLC','独立分析位 · 样品瓶交接')}`,'translate(25 0)')}
  ${object('waste','废弃物暂存区',`${halo(1050,526,40,12)}<path d="M1021 465H1075L1070 516Q1048 527 1027 516Z" fill="#629cab" stroke="#8eb4c2"/><ellipse cx="1048" cy="465" rx="27" ry="9" fill="#a9d4e0" stroke="#6f9da9"/><rect x="1033" y="482" width="30" height="21" fill="#f3f5ef"/><text x="1048" y="496" text-anchor="middle" font-size="9" fill="#3a5464">废弃物</text>${label(1047,548,'分类暂存')}`)}
  <g id="pipette-object" class="lab-object draggable" data-object="pipette" data-drag="pipette" role="button" tabindex="0" aria-label="移液器（可拖动）" transform="translate(314 272)"><rect x="-14" y="-12" width="28" height="78" fill="transparent"/><rect x="-6" width="12" height="40" rx="4" fill="#edf4f9" stroke="#829eb1"/><rect x="-4" y="-8" width="8" height="10" rx="2" fill="#3cadd7"/><rect x="-4" y="13" width="8" height="12" fill="#9cc9de"/><path d="M-3 40H3L1 63H-1Z" fill="#d6edf9" stroke="#a2c3d6"/><path id="pipette-liquid" d="M-1 47H1V61H-1Z" fill="#37b6ec" opacity="0"/></g>
  <g id="reactor-heat" class="heat-waves" pointer-events="none" fill="none" stroke="#f5bd70" stroke-width="3"><path d="M613 327q-9-10 0-20t0-20M653 327q-9-10 0-20t0-20M693 327q-9-10 0-20t0-20"/></g>
  <path class="dispense-flow" d="M322 400Q420 370 532 422" stroke="#75d6fa" stroke-width="5" fill="none"/>
  <g id="vessel-object" class="lab-object vessel-shape draggable" data-drag="vessel" data-object="vessel" role="button" tabindex="0" aria-label="拿起或移动反应容器">${halo(0,92,44,14)}<g id="vessel-drawing"></g><text id="vessel-caption" class="object-small" text-anchor="middle" x="0" y="116">当前反应容器</text></g>`;}
  return {render,positions};
})();
