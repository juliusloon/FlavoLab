<script setup>
import { computed } from 'vue'
import { journeyRoute, journeyRouteComplete } from '@lab/lab-state.js'
import GuidedBlock from './GuidedBlock.vue'
const props = defineProps({ run: { type: Object, required: true }, content: { type: Object, required: true }, updateField: { type: Function, required: true }, onExportReport: { type: Function, default: null }, onPrint: { type: Function, default: null }, onSubmit: { type: Function, default: null }, onToFinal: { type: Function, default: null }, onOpenTab: { type: Function, default: null } })
function anchor(id, event) {
  event.preventDefault()
  const target = document.querySelector(`#notebook-page-report .nb-report-paper #nb-${id}`)
  if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'start', inline: 'nearest' }) }
}
const run = computed(() => props.run), c = props.content
const complete = computed(() => c.routes.filter(r => journeyRouteComplete(run.value, r.id)).length)
const source = r => c.sources.find(s => s.source_id === r.source_id)
const refs = c.sources.map((s, i) => `[${i + 1}] ${s.label.replace(' · ', '. ')}. ${s.source_path.split('/').at(-1).replace(/\.pdf$/i, '')}. DOI: ${s.doi}.`)
const entries = computed(() => c.routes.map(r => {
  const values = journeyRoute(run.value, r.id)?.notebook.analysis.entries.filter(x => x.sourceId === r.source_id) || []
  return values.find(x => x.calculationReceipt) || values.at(-1)
}))
const calc = x => `公式：${x.expression}\n代入：${x.substituted}\n结果：${x.result === null ? '无法计算' : x.result + ' ' + x.unit}。${x.note || ''}`
const links = [['purpose','实验目的与内容'],['principle','1 实验原理'],['scheme','2 实验方案'],['results','3 实验结果与处理分析'],['final','4 三篇实验比较与结论'],['references','参考文献']]
</script>
<template>
  <article class="experiment-notebook notebook-paper"><div class="nb-report-reader" data-nb-scroll="report" role="region" aria-label="实验报告正文" tabindex="0"><div class="nb-report-paper"><header class="report-title"><div class="report-running-head"><span>黄酮糖苷虚拟仿真实验</span><span>实验报告</span></div><h1>异槲皮苷的酶法合成与生物制造</h1><div class="report-author"><label v-for="[key, label] in [['name','姓名'],['studentId','学号'],['date','实验日期']]" :key="key"><span>{{ label }}</span><input :aria-label="label" :data-nb="`reportInfo.${key}`" :value="run.notebook.reportInfo[key] || ''" maxlength="120" @input.stop="updateField"></label></div></header>
    <section class="nb-section" id="nb-purpose"><h2>实验目的与内容</h2><p>理解黄酮糖苷制备中的反应方向、催化体系与产物鉴定方法；比较酶促糖基化、选择性水解和工程菌转化三种路线，完成实验设计、器材操作及数据分析。</p></section>
    <section v-for="([kind, title], i) in [['principle','实验原理'],['scheme','实验方案'],['results','实验结果与处理分析']]" :id="`nb-${kind}`" :key="kind"><h2>{{ i + 1 }} {{ title }}</h2><GuidedBlock v-for="(route, index) in c.routes" :key="route.id" :run="run" :content="c" :route="route" :index="index" :kind="kind" /></section>
    <section id="nb-final"><h2>4 三篇实验比较与结论</h2><template v-if="complete === 3"><p class="report-source-note">以下比较依据当前已登记内容整理，请核对原文证据与适用范围。</p><p>三项研究分别采用{{ c.routes.map(r => r.name).join('、') }}制备异槲皮苷。各路线的底物、催化体系与条件不同；比较时应分别核对实验组、测量口径和证据局限。文献报告值不代表本次演练样品的实测结果。</p><table class="report-table guided-comparison-table"><caption>文献结果比较（非本次样品测量）</caption><thead><tr><th scope="col">路线与证据</th><th scope="col">文献数据及计算</th><th scope="col">适用范围与局限</th></tr></thead><tbody><tr v-for="(route, index) in c.routes" :key="route.id"><th scope="row">{{ route.name }}<br><small>{{ entries[index]?.evidenceId || '未选择证据' }}</small></th><td>{{ entries[index]?.extraction || '尚无可比较的文献记录' }}<p v-if="entries[index]?.calculationReceipt">{{ calc(entries[index].calculationReceipt) }}</p></td><td>{{ entries[index]?.interpretation || '请补充适用范围与证据局限' }}</td></tr></tbody></table></template><p v-else>完成三篇的操作与文献数据分析后，可在此比较结果与证据边界。</p></section>
    <section id="nb-references"><h2>参考文献</h2><ol><li v-for="item in refs" :key="item">{{ item }}</li></ol></section></div></div>
    <aside class="notebook-writing nb-report-sidebar" data-nb-scroll="tools" aria-label="实验报告工具"><nav class="nb-report-toc" aria-label="实验报告目录"><div class="nb-toc-header"><h2>报告目录</h2><div class="nb-toc-tools"><button class="text-button" data-action="nb-export-report" @click.stop="onExportReport && onExportReport()">导出报告</button><button class="text-button" data-action="nb-print" @click.stop="onPrint && onPrint()">打印 / 另存 PDF</button></div></div><a v-for="[id, label] in links" :key="id" :href="`#nb-${id}`" :data-nb-anchor="id" @click.stop="anchor(id, $event)">{{ label }}</a></nav><div class="guided-progress"><span class="eyebrow">文献探索</span><h2>三篇文献，三次实验</h2><p>先比较三条路线，再选择任意一篇。每篇依次阅读原理、核对方案、操作并分析结果。</p><button class="button secondary" data-notebook="compare" @click.stop="onOpenTab && onOpenTab('compare')">查看三篇横向对比</button><p class="guided-progress-count">已完成 {{ complete }} / 3 篇</p><div v-for="route in c.routes" :key="route.id" class="guided-route-row"><div><strong>{{ source(route).label }}</strong><span>{{ route.name }} · {{ journeyRouteComplete(run, route.id) ? '已完成' : run.route === route.id ? '进行中' : journeyRoute(run, route.id) ? '已保存' : '待开始' }}</span></div><button class="text-button" :data-notebook="route.source_id" @click.stop="onOpenTab && onOpenTab(route.source_id)">{{ journeyRoute(run, route.id) ? '继续阅读' : '开始阅读' }} →</button></div></div><div v-if="complete === 3" class="nb-confirm"><h2>报告已具备比较条件</h2><p>请核对三篇的证据和适用范围，再提交报告。</p><p v-if="run.notebook.finalSubmission">报告已保存；评分信息可在后续查看。</p><button v-else class="button primary" data-action="nb-submit" @click.stop="onSubmit && onSubmit()">提交实验报告</button></div></aside>
  </article>
</template>
