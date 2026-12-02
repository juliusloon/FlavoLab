import {escapeHTML as e,icon,STAGE_ICONS} from '../ui.js';
import {STAGES,introProgress} from '../lab-state.js';
import {stageAccessible} from '../navigation.js';
import {button,emptyState} from '../components.js';
import {identityDetail,synthesisFigures} from './inquiry.js';

export function overviewPage(run,content,resume,developerMode=false) {
  const notebook=run.scoringVersion==='notebook-100-v1';
  const names=notebook?['路线选择','体系配制','设备设置','操作取样','数据分析','实验报告']:STAGES;
  const filled=notebook?Object.values(run.notebook.sections).filter(s=>s.text.trim()).length:0;
  const intro=introProgress(run);
  const routeSessions=['R1','R2','R3'].map(id=>id===run.route?run:run.journeyRuns?.[id]).filter(Boolean);
  const completedRoutes=routeSessions.filter(session=>session.operation==='sampled'&&session.analysisReviewed===true&&session.notebook?.analysis?.entries?.length>0).length;
  const status=run.notebook?.finalSubmission?'综合实验报告已保存':run.journeyVersion===1?`三篇文献实验已完成 ${completedRoutes} / 3 篇`:run.completed?'当前实验已完成':'可从当前阶段继续实验';
  const stages=names.map((name,i)=>{
    const available=stageAccessible(run,content,i,developerMode);
    const path=i===0?(!intro.complete?`/intro/${Math.min(intro.step,3)}`:notebook?'/notebook':'/stage/1'):`/stage/${i+1}`;
    const inner=`<span class="home-stage-icon">${icon(STAGE_ICONS[i])}<span>${String(i+1).padStart(2,'0')}</span></span><strong>${e(name)}</strong>`;
    return `<li>${available?`<a href="#${e(path)}">${inner}</a>`:`<div aria-disabled="true" title="完成上一步骤后解锁">${inner}<small>完成上一步骤后解锁</small></div>`}</li>`;
  }).join('');
  const identityNames=content.learning.identities.map((item,i)=>`<button type="button" class="identity-tile ${i===0?'active':''}" data-identity="${i}" aria-controls="identity-detail molecule-viewer" aria-pressed="${i===0}">${e(item.name)}</button>`).join('');
  const casePoints=content.intro.case.points;
  const difficulty=content.intro.chemical_limit.points;
  return `<div class="home-page">
    <header class="home-header"><span class="home-brand"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="m18 3 13 7v16l-13 7L5 26V10Z"/><path d="m18 10 7 4v8l-7 4-7-4v-8Z"/></svg>Flavo<b>Glyco</b>Lab</span><a href="#home-journey">实验路径 ↓</a></header>
    <section class="home-hero" aria-labelledby="home-title"><div class="home-hero-copy"><h1 id="home-title">黄酮糖苷智能生物制造<br>虚拟实验室</h1><p>${e(casePoints[0].text)}</p><p>${e(casePoints[1].text)}</p><details class="home-more"><summary>了解异槲皮苷的来源与研究背景</summary>${casePoints.slice(2).map(p=>`<p>${e(p.text)}</p>`).join('')}</details><div class="home-actions"><button class="button primary" type="button" data-action="new">开始新实验 ${icon('arrow')}</button><a class="button secondary" href="#${e(resume)}">继续实验 ${icon('arrow')}</a></div><p class="home-progress">${e(status)}<span data-home-save-status role="status"></span></p></div>
      <div class="home-molecule molecule-stage"><div class="home-model-head"><div><strong>认识目标分子</strong></div><button class="text-button" data-molecule="reset">复位</button></div><div id="molecule-viewer" data-molecule-id="isoquercitrin" aria-label="分子结构查看器"><p class="molecule-loading">正在准备分子结构…</p></div><div class="home-identities" role="group" aria-label="选择分子结构">${identityNames}</div><div id="identity-detail" class="home-identity-detail" aria-live="polite">${identityDetail(content,0)}</div></div>
    </section>
    <section class="home-challenge"><div><span>从结构出发</span><h2>异槲皮苷合成的挑战</h2></div><div>${difficulty.map(p=>`<p>${e(p.text)}</p>`).join('')}</div><details class="home-challenge-figures"><summary>查看三项合成难点与文献图</summary>${synthesisFigures(content.intro.chemical_limit,content)}</details></section>
    <section class="home-flow" id="home-journey" aria-labelledby="home-flow-title"><div class="home-section-heading"><div><h2 id="home-flow-title">实验流程：从分子认识到实验报告</h2><p>理解结构、探索候选路线、核对证据，然后设计并演练实验。</p></div></div><div class="home-journey"><article><b>01</b><strong>认识分子</strong><span>比较糖基与连接位点</span></article><article><b>02</b><strong>逆合成探索</strong><span>搜索得到计算候选</span></article><article><b>03</b><strong>核对与设计</strong><span>按来源审查并确认方案</span></article><article><b>04</b><strong>实验与分析</strong><span>演练、对照并完成报告</span></article></div><p class="home-source-note">逆合成输出是计算候选；文献补充和合并仍在进行，不能自动视为可开展的教学路线。</p></section>
    <div class="home-bottom"><section class="home-features"><h2>继续探索</h2><div class="home-feature-list"><article><div><h3>FlavoRetro 逆合成工作台</h3><p>按异槲皮苷结构搜索并检查候选及其来源。本机服务仅限服务器本机访问。</p>${['127.0.0.1','localhost'].includes(globalThis.location?.hostname)?'<a href="http://127.0.0.1:8877/" target="_blank" rel="noopener noreferrer">在服务器本机打开 ↗</a>':'<span class="home-source-note">请在服务器本机访问 127.0.0.1:8877</span>'}</div></article><article><div><h3>最新版 3D 实验台</h3><p>打开平行平台中的实际投用版本；该平台的记录独立保存。</p><a href="http://10.70.160.64:5177/" target="_blank" rel="noopener noreferrer">打开 3D 实验台 ↗</a></div></article><article><div><h3>当前实验</h3><p>继续本平台的文献、方案、器材演练与实验报告。</p><a href="#${e(resume)}">返回实验 →</a></div></article></div></section><section class="home-utilities"><h2>其他功能</h2><div><a class="home-utility" href="#/records">${icon('history')}<span><strong>实验记录</strong><small>查看和导出记录</small></span></a><button class="home-utility" type="button" data-action="home-settings" aria-haspopup="dialog" aria-controls="settings-dialog">${icon('sliders')}<span><strong>设置</strong><small>调整实验空间</small></span></button></div></section></div>
    <section class="home-flow home-existing"><h2>实验阶段</h2><ol class="home-stages">${stages}</ol></section>
  </div>`;
}
export function unavailablePage(reason,resume,unknown=false) {
  return emptyState({title:unknown?'页面未找到':'这一页尚未解锁',description:reason,tone:'warning',actions:button({label:'继续当前练习',href:`#${resume}`})+button({label:'返回实验总览',href:'#/home',variant:'secondary'})});
}
