import {escapeHTML as e} from './ui.js';
import {STAGES, RECIPES, confirmAssembly, log, copy, sampleTimes, freshAnalysis} from './lab-state.js';
import {benchTemplate} from './bench/template.js';
import {BENCH_ENGINE as E} from './bench/engine.js';
import {assemblyReady} from './bench/state.js';
import {mountBench} from './bench/bench.js';

export const hasBenchStage = run => run.stage >= 1 && run.stage <= 3;
export const benchState = run => run.benchV53 || E.fresh(run.route);

export function benchSidebar(run) {
  const tasks = E.tasks(benchState(run)), current = E.current(benchState(run));
  return `<nav id="bench-step-menu" class="bench-step-rail" aria-label="实验步骤">${tasks.map(t=>`<button type="button" class="bench-step bench-step-trigger ${t.done?'done':''} ${t.number===current.number?'current':''}" data-bench-step-trigger data-bench-locate="${e(t.object)}" aria-expanded="false" aria-label="${e(t.title)}${t.done?'，已完成':''}" ${t.number===current.number?'aria-current="step"':''}><span>${String(t.number).padStart(2,'0')}</span><span class="bench-step-label">${e(t.title)}</span></button>`).join('')}</nav>`;
}

// 就地展开实际步骤栏；每一步仍是同一个可操作节点。
export function mountBenchSteps(host) {
  let timer, touchOpens = false, suppressFocus = false;
  const close=()=>{
    clearTimeout(timer);
    host.classList.remove('is-expanded');
    host.querySelectorAll('[data-bench-step-trigger]').forEach(el => el.setAttribute('aria-expanded', 'false'));
  };
  const open=()=>{
    clearTimeout(timer);
    if(host.hidden) return;
    host.classList.add('is-expanded');
    host.querySelectorAll('[data-bench-step-trigger]').forEach(button => button.setAttribute('aria-expanded', 'true'));
  };
  const deferClose = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if(!host.matches(':hover') && !host.contains(document.activeElement)) close();
    }, 180);
  };
  host.addEventListener('pointerover', event => {if(event.pointerType !== 'touch' && event.target.closest('[data-bench-step-trigger]')) open();});
  host.addEventListener('pointerleave',deferClose);
  host.addEventListener('focusin', event => {if(event.target.closest('[data-bench-step-trigger]') && !suppressFocus) open();});
  host.addEventListener('focusout', () => {
    suppressFocus = false;
    deferClose();
  });
  host.addEventListener('pointerdown', event => {touchOpens = event.pointerType === 'touch' && !host.classList.contains('is-expanded');});
  host.addEventListener('click', event => {
    if(!event.target.closest('[data-bench-step-trigger]')) return;
    if(touchOpens) {
      touchOpens = false;
      event.preventDefault();
      event.stopPropagation();
      open();
      return;
    }
    close();
  });
  host.addEventListener('keydown', event => {
    if(event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      suppressFocus = true;
      close();
    }
    else if(event.target.matches('[data-bench-step-trigger]') && ['ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      open();
      const items = [...host.querySelectorAll('[data-bench-step-trigger]')], index = items.indexOf(event.target);
      if(event.key === 'ArrowRight') return;
      items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  document.addEventListener('pointerdown', event => {if(!host.contains(event.target)) close();});
  window.addEventListener('resize', () => close());
  return {close};
}

export function benchWorkspace(run, c, {lesson, plan}) {
  const route = E.routes[run.route];
  const heading = `<header class="integrated-bench-heading"><div><h1>${e(STAGES[run.stage])}</h1><p><strong class="bench-route-label">${e(run.route)} · ${e(route.title)}</strong></p></div>${run.stage===1?'':'<div class="bench-heading-actions"><button class="text-button" data-action="compare">论文对照</button></div>'}</header>`;
  const learning = lesson.replaceAll('点击“检查方案”','在器材面板检查方案').replaceAll('点击“混合体系”','通过试剂瓶和移液器完成加样').replaceAll('点击“启动演练”','在反应设备面板启动并快进').replaceAll('点击“按计划取样”','取出样品并完成前处理');
  const planning = run.scoringVersion === 'notebook-100-v1' ? plan : `<p class="bench-plan-tip">设备设置与实验方案分别记录。可带入当前已核对的投料和设备条件，再补充对照、取样与假设。</p>${run.stage===2?'<button type="button" class="button secondary" data-action="bench-plan-values">带入操作台条件</button>'+plan:run.stage===1?'<p>完成配置后，进入第3部分填写实验方案。</p>':'<p>方案已保存。返回第3部分可以修改，修改后需重新演练。</p><button class="button secondary" data-stage="2">返回设定实验方案</button>'}`;
  const actions = `<button type="button" class="button primary" data-action="bench-continue">${run.stage===1?'完成配置，设定方案':run.stage===2?'填写方案，开始操作':'完成操作，查看分析'} →</button>`;
  const rendered = benchTemplate({heading, lesson: learning, plan: planning, actions});
  return `<section class="integrated-bench"><div id="bench-host" class="bench-shell">${run.scoringVersion==='notebook-100-v1'?rendered.replace('<button type="button" data-panel="learning" aria-pressed="false">任务思考</button>',''):rendered}</div></section>`;
}

export function mountBenchWorkspace(host, run, options) {
  return mountBench(host, {...options, snapshot: run.benchV53, route: run.route, stage: run.stage});
}

export function advanceBench(run) {
  const s = run.benchV53;
  if(run.stage === 1) {
    if(!assemblyReady(s)) throw Error('先取用容器，加入本路线基础组分与催化体系，再完成配置。');
    run.materials = Object.fromEntries(['substrate', 'catalyst', 'donor'].map(k => [k, RECIPES[run.route][k]]));
    confirmAssembly(run);
    return;
  }
  if(run.stage === 3) {
    if(!run.planConfirmed || !s?.checked || !s.submitted) throw Error('请在操作台完成反应、取样、前处理、样品交接，并在 HPLC 面板读取数据状态。');
    if(!sampleTimes(run.plan).includes(Number(run.plan.duration))) throw Error('实际结束时长不在已确认取样时点中，请回笔记本修正计划并记录偏差。');
    run.operation = 'sampled';
    run.samples = [{id: 'S01', group: '实验组', plannedTime: Number(run.plan.duration), observation: null, quantitative_result: null, status: 'awaiting_evidence'}];
    run.stage = 4;
    log(run, '完成操作台流程', 'S01已交接；仅建立实际演练的一个样品记录。计划对照/其他时点未被当作已执行，检测数据为空。');
  }
}

export function benchPlanValues(run) {
  const s = run.benchV53;
  if(!s) return {};
  const p = {};
  if(s.settings.configured) {
    p.temperature = String(s.settings.temp);
    if(run.route !== 'R3') p.duration = String(s.settings.duration);
  }
  if(run.route === 'R1') {
    p.volume = '0.1';
    p.ph = '7.5';
    if(s.added.quercetin) p.concentration = String(s.added.quercetin.amount);
    if(s.added.ugt) p.ugtActivity = String(s.added.ugt.amount);
    if(s.added.sus) p.susActivity = String(s.added.sus.amount);
  }
  if(run.route === 'R2') {
    p.volume = '10';
    p.ph = '6.5';
    if(s.added.rutin) p.concentration = String(s.added.rutin.amount);
    if(s.added.rham) p.enzymeActivity = String(s.added.rham.amount * 1000);
  }
  return p;
}

export function restartBench(state) {
  const run = state.current;
  state.records = [{...copy(run), id: `${run.id}-bench-${Date.now().toString(36)}`, runId: run.id, savedAt: new Date().toISOString(), quantitative_result: null, teacher_approved: false}, ...state.records].slice(0, 12);
  run.benchV53 = E.fresh(run.route);
  run.stage = 1;
  run.materials = {};
  run.assemblyConfirmed = false;
  run.planConfirmed = false;
  run.operation = 'idle';
  run.samples = [];
  run.analysisReviewed = false;
  run.analysis = freshAnalysis();
  run.completed = false;
  run.reflection = {conclusion: '', limitation: '', next: ''};
  run.contextRevision++;
  log(run, '重做操作台', '旧操作台保存在练习快照；保留学习回答，重新完成装配、方案和操作。');
}
