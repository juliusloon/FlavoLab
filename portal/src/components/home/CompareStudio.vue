<script setup>
// TASK-088 创新优化（依据设计方案四/五/七）：推荐比较 → 确定比较重点 →
// 记录初步判断（我的判断—判断理由—准备查看的证据）。草稿只保存在本机浏览器。
import { ref, watch } from 'vue'

const DRAFT_KEY = 'flavoglycolab.homeCompare.v1'

const props = defineProps({
  paths: { type: Array, default: () => [] },
})

const PRESETS = [
  { id: 'chem-vs-enzyme', title: '从槲皮素制备：化学法与酶法如何选择', pair: ['R1-A', 'R2'],
    purpose: '比较目标结构的获得与确认、操作过程及产物形成情况' },
  { id: 'acid-vs-enzyme', title: '从芦丁制备：酸水解与酶水解如何选择', pair: ['R1-B', 'R3'],
    purpose: '比较目标糖苷的保留、进一步水解及反应时间' },
  { id: 'enzyme-vs-cell', title: '从槲皮素制备：双酶体系与工程菌如何选择', pair: ['R2', 'R2E'],
    purpose: '比较催化体系、投料、产物浓度和时间' },
]

const pair = ref([])
const focus = ref('structure')
const judgment = ref('参考判断：先比较转化方向、选择性控制与操作步骤，再依据各自文献条件判断产物。')
const reason = ref('参考理由：化学保护、酶识别与供体再生作用不同；需同时核对产物身份和指标口径。')
const evidence = ref('参考证据：结构鉴定、同组产物指标及样品处理记录；不同文献条件分别保留。')
const saved = ref(false)

try {
  const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
  if (draft) {
    pair.value = Array.isArray(draft.pair) ? draft.pair : []
    focus.value = draft.focus === 'input' ? 'input' : 'structure'
    judgment.value = draft.judgment ?? judgment.value
    reason.value = draft.reason ?? reason.value
    evidence.value = draft.evidence ?? evidence.value
  }
} catch { /* 草稿损坏时从空白开始 */ }

watch(() => props.paths, list => {
  if (Array.isArray(list) && list.length === 2) pair.value = list.map(p => p.id)
})

watch([pair, focus, judgment, reason, evidence], () => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      pair: pair.value, focus: focus.value,
      judgment: judgment.value, reason: reason.value, evidence: evidence.value,
    }))
    saved.value = true
  } catch { saved.value = false }
}, { deep: true })

function adopt(preset) {
  pair.value = [...preset.pair]
  document.getElementById('compare-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const pathName = id => ({ 'R1-A': 'R1 化学糖基化', 'R1-B': 'R2 化学水解', R2: 'R3 双酶糖基化', R2E: 'R3 拓展 工程菌转化', R3: 'R4 单酶水解' }[id] || id)
const pathMeta = id => ({ 'R1-A': '槲皮素 · 化学法', 'R1-B': '芦丁 · 化学法', R2: '槲皮素 · 酶催化法', R2E: '槲皮素 · 全细胞生物催化', R3: '芦丁 · 酶催化法' }[id] || '')
</script>

<template>
  <section class="compare-studio" aria-labelledby="compare-title">
    <h2 id="compare-title">把化学法与酶催化法的比较作为主线</h2>
    <p class="compare-studio-lead">可以采用推荐比较，也可以从上方路径卡片自选两条。比较先明确范围，不提前给出“哪条更好”的结论。</p>
    <div class="compare-presets">
      <button v-for="preset in PRESETS" :key="preset.id" class="compare-preset" type="button" @click="adopt(preset)">
        <strong>{{ preset.title }}</strong>
        <small>{{ preset.pair.map(pathName).join(' ↔ ') }}</small>
        <small>比较目的：{{ preset.purpose }}</small>
      </button>
    </div>
    <div id="compare-workspace" class="compare-workspace">
      <div class="compare-pair">
        <div class="compare-slot" :class="{ filled: pair[0] }">
          <template v-if="pair[0]"><strong>{{ pathName(pair[0]) }}</strong><small>{{ pathMeta(pair[0]) }}</small></template>
          <template v-else>从上方选择第一条路径</template>
        </div>
        <span class="compare-vs">比较</span>
        <div class="compare-slot" :class="{ filled: pair[1] }">
          <template v-if="pair[1]"><strong>{{ pathName(pair[1]) }}</strong><small>{{ pathMeta(pair[1]) }}</small></template>
          <template v-else>再选一条路径</template>
        </div>
      </div>
      <template v-if="pair.length === 2">
        <p><strong>本次主要关注点</strong>（两方面结果都会保留，选择只决定结果页优先引导的内容，不改变实验数据）：</p>
        <div class="focus-choices" role="radiogroup" aria-label="比较重点">
          <label><input v-model="focus" type="radio" value="structure">目标结构怎样得到并确认</label>
          <label><input v-model="focus" type="radio" value="input">获得目标产物需要哪些操作与投入</label>
        </div>
        <form class="judge-form" @submit.prevent>
          <label class="field"><span>我的初步判断<small>例如：我认为酶催化可能更容易获得目标连接方式，但需要检测结果支持。</small></span>
            <textarea v-model="judgment" rows="2" maxlength="500" placeholder="写下你的预测或倾向，可以保留不同观点，后续用实验结果检验。"></textarea></label>
          <label class="field"><span>判断理由<small>至少写一句可讨论的根据。</small></span>
            <textarea v-model="reason" rows="2" maxlength="500" placeholder="依据是什么？文献、结构特点还是操作复杂度？"></textarea></label>
          <label class="field"><span>准备查看的证据<small>用实验结果检验你的判断。</small></span>
            <input v-model="evidence" maxlength="200" placeholder="例如：产物鉴定谱图、产物形成量、操作与分离步骤记录"></label>
          <p class="judge-saved" role="status">{{ saved ? '草稿已保存在本机浏览器，可稍后回到这里继续。' : '草稿暂时无法写入本机存储。' }}</p>
        </form>
      </template>
      <p v-else class="compare-studio-lead">选择两条路径后，这里会保留它们的并列视图，并引导你记录初步判断。</p>
    </div>
  </section>
</template>
