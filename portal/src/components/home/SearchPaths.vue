<script setup>
// TASK-088 创新优化（依据《逆向分子设计平台教学流程与异槲皮素案例设计方案》二/四）：
// 目标搜索直接展示五条制备路径；路径卡片只回答“用什么原料、怎样操作、需要确认什么”，
// 详情按需展开；按钮统一为 查看反应过程 / 加入比较 / 进入实验。
import { ref } from 'vue'

const emit = defineEmits(['compare'])

const query = ref('异槲皮素')
const searched = ref(true)
const expanded = ref(new Set())
const selected = ref(new Set())

const SYNONYMS = ['异槲皮素', 'isoquercitrin', '异槲皮苷']

const PATHS = [
  { id: 'R1-A', route: 'r1-a', name: 'R1 化学糖基化', start: '槲皮素', method: '化学法', methodClass: 'chem',
    operation: '保护 → 糖基化 → 分离 → 脱保护 → 产物鉴定',
    confirm: '中间体与最终产物的结构，以及各步产物回收情况',
    detail: '试剂显示实际化学名称与用量：槲皮素、受保护的葡萄糖供体、保护与脱保护试剂。酸水解类路线需检验异槲皮素的保留情况；设计结构 ≠ 已鉴定产物。' },
  { id: 'R1-B', route: 'r1-b', name: 'R2 化学水解', start: '芦丁', method: '化学法', methodClass: 'chem',
    operation: '配制反应体系 → 加酸 → 水浴反应 → 取样处理 → 检测',
    confirm: '异槲皮素生成情况及进一步水解（槲皮素）情况',
    detail: '化学水解可能继续生成槲皮素，结果页同时呈现两种产物；不以分离收率推断糖基保留率。' },
  { id: 'R2', route: 'r2', name: 'R3 双酶糖基化', start: '槲皮素', method: '酶催化法', methodClass: '',
    operation: '配液 → 加糖基转移酶与再生酶 → 恒温反应 → 取样终止 → 检测',
    confirm: '产物形成量与酶、供体使用情况',
    detail: '试剂为实际名称：槲皮素、UDP-葡萄糖/蔗糖供体、AtUGT78D2、GmSUS、缓冲液。关键处可展开供体参与及再生原理示意。' },
  { id: 'R2E', route: 'r2-extension', name: 'R3 拓展 工程菌转化', start: '槲皮素', method: '全细胞生物催化', methodClass: '',
    operation: '培养 → 投料 → 转化 → 取样 → 分析',
    confirm: '产物浓度、剩余底物及所需时间',
    detail: '全细胞催化由工程菌胞内体系完成；培养、投料、转化按案例配方组织。' },
  { id: 'R3', route: 'r3', name: 'R4 单酶水解', start: '芦丁', method: '酶催化法', methodClass: '',
    operation: '酶促水解 → 取样 → 样品处理 → 检测',
    confirm: '目标产物形成情况及反应时间的影响',
    detail: '使用 α-L-鼠李糖苷酶，不混入来源不一致的粗酶比较；深入探究优先比较已有取样时间。' },
]

const known = ref(true)
function search() {
  const q = query.value.trim().toLowerCase()
  known.value = !q || SYNONYMS.some(s => s.toLowerCase().includes(q) || q.includes(s.toLowerCase()))
  searched.value = true
}
function toggleDetail(id) {
  expanded.value = new Set(expanded.value.has(id) ? [...expanded.value].filter(x => x !== id) : [...expanded.value, id])
}
function toggleCompare(path) {
  const next = new Set(selected.value)
  if (next.has(path.id)) next.delete(path.id)
  else {
    if (next.size >= 2) next.clear()
    next.add(path.id)
  }
  selected.value = next
  emit('compare', PATHS.filter(p => next.has(p.id)))
}
const startsDiffer = () => {
  const list = PATHS.filter(p => selected.value.has(p.id))
  return list.length === 2 && list[0].start !== list[1].start
}
const labUrl = route => `./lab3d/design.html?route=${encodeURIComponent(route)}`
</script>

<template>
  <section class="search-hero" aria-labelledby="search-title">
    <span class="search-hero-kicker">逆向分子设计 · 目标搜索</span>
    <h2 id="search-title">输入目标分子，直接看到候选制备路径</h2>
    <p class="search-hero-lead">平台面向不同目标分子开放。搜索“异槲皮素”可查看五条已登记路径；路径的可靠性、收率与推荐顺序由实验结果判断。</p>
    <div class="search-bar" role="search">
      <input v-model="query" aria-label="目标分子" placeholder="输入目标分子，如：异槲皮素" @keydown.enter.prevent="search">
      <button class="button primary" type="button" @click="search">搜索路径</button>
    </div>
    <div v-if="searched && !known" class="search-empty" role="status">
      <h3>数据库暂无「{{ query.trim() }}」的已登记路径</h3>
      <p>搜索入口保持开放，但候选路径与虚拟实验需要数据支持。你可以回到异槲皮素案例，练习同样的判断方法；也可以使用 FlavoRetro 逆合成工作台探索计算候选。</p>
    </div>
    <div v-else class="path-grid" role="list">
      <article v-for="path in PATHS" :key="path.id" class="path-card" :class="{ selected: selected.has(path.id) }" role="listitem">
        <div class="path-card-head"><strong>{{ path.name }}</strong><span class="method-badge" :class="path.methodClass">{{ path.method }}</span></div>
        <p class="path-start">起始原料：{{ path.start }}</p>
        <p>怎样操作：{{ path.operation }}</p>
        <dl class="path-confirm"><dt>需要确认什么</dt><dd>{{ path.confirm }}</dd></dl>
        <div v-if="expanded.has(path.id)" class="path-detail">{{ path.detail }}</div>
        <div class="path-actions">
          <button class="button secondary" type="button" @click="toggleDetail(path.id)">{{ expanded.has(path.id) ? '收起过程' : '查看反应过程' }}</button>
          <button class="button secondary" type="button" :aria-pressed="selected.has(path.id)" @click="toggleCompare(path)">{{ selected.has(path.id) ? '移出比较' : '加入比较' }}</button>
          <a class="button primary" :href="labUrl(path.route)">进入实验</a>
        </div>
      </article>
    </div>
    <p v-if="startsDiffer()" class="compare-hint" role="note">这两条路径的起始物不同。你可以比较操作过程和目标产物获得情况；判断哪条更高效时，还需要说明原料和评价范围。</p>
  </section>
</template>
