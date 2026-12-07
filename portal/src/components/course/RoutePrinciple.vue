<script setup>
import { computed } from 'vue'
const props = defineProps({ routeId: { type: String, required: true } })
const info = computed(() => ({
  'r1-a': {
    title: '用保护与脱保护安排糖基化',
    start: 'quercetin',
    material: '槲皮素',
    change: '保护 → 糖基化 → 脱保护',
    text: '先安排羟基保护，再引入葡萄糖基，最后获得游离糖苷。是否得到目标连接位置，要结合中间体和终产物的结构证据判断。',
    question: '保护处理后还有哪些羟基？哪些核磁相关信号能够支持糖连接在 3 位？',
    source: '指定路线图；Bouktaib 等 2002，Scheme 1 与正文。',
    doi: '10.1016/S0040-4039(02)01264-9'
  },
  'r1-b': {
    title: '去掉一个糖，同时保留目标糖苷',
    start: 'rutin',
    material: '芦丁',
    change: '酸催化水解',
    text: '本实验希望去除芦丁的末端鼠李糖基，同时保留槲皮素与葡萄糖之间的连接。反应也可能继续水解，因此需要同时关注异槲皮素和槲皮素。',
    question: '酸条件变化时，目标产物与进一步水解产物分别怎样变化？',
    source: 'Wang 等 2011，实验方法与图 2。',
    doi: '10.5897/AJB10.2077'
  },
  r2: {
    title: '两种酶怎样配合供糖',
    start: 'quercetin',
    material: '槲皮素',
    change: 'AtUGT78D2 · UDP-Glc',
    text: 'AtUGT78D2 将 UDP-葡萄糖中的葡萄糖基转移给槲皮素，释放 UDP；GmSUS 利用蔗糖和 UDP 再生 UDP-葡萄糖，并产生果糖。两步组成供体循环。',
    question: '增加再生酶投入后，同一时间的产物增加了多少？是否仍有必要继续增加用量？',
    source: 'Pei 等 2019，双酶体系及对应条件系列。',
    doi: '10.1007/s10600-019-02712-9'
  },
  'r2-extension': {
    title: '把催化与供体供应放进细胞',
    start: 'quercetin',
    material: '槲皮素',
    change: '枯草芽孢杆菌全细胞转化',
    text: '使用研究中构建的枯草芽孢杆菌体系，将外加槲皮素转化为异槲皮素。学生操作从领取规定状态的菌液开始，不把菌株构建表现为加样后立即发生的过程。',
    question: '提高投料后，产物和剩余底物分别怎样变化？结论适用于哪一种菌株和培养条件？',
    source: 'Niu 等 2024，BS400G 与投料实验。',
    doi: '10.1186/s12934-024-02390-5'
  },
  r3: {
    title: '用酶去除末端鼠李糖',
    start: 'rutin',
    material: '芦丁',
    change: 'α-L-鼠李糖苷酶 + 水',
    text: 'α-L-鼠李糖苷酶催化去除芦丁糖链中的末端鼠李糖基，保留目标葡萄糖苷结构。是否形成目标产物、反应进行到什么程度，仍需检测确认。',
    question: '从 60 min 延长至 240 min，得到的产物增量是否符合你的任务目的？',
    source: 'Zhang 等 2015，芦丁水解及时间序列。',
    doi: '10.1007/s10529-015-1792-6'
  }
}[props.routeId]))
</script>
<template>
 <section v-if="info" class="route-principle">
  <h3>{{info.title}}</h3>
  <div class="principle-reaction"><figure><img :src="'/lab3d/molecules/'+info.start+'.svg'" :alt="info.material"><figcaption>{{info.material}}</figcaption></figure><div><span>{{info.change}}</span><b aria-hidden="true">⟶</b><small>目标结构变化示意</small></div><figure><img :src="'/lab3d/molecules/isoquercitrin.svg'" alt="目标异槲皮素结构"><figcaption>目标：异槲皮素</figcaption></figure></div>
  <p>{{info.text}}</p><p v-if="routeId==='r2'" class="principle-cycle">蔗糖 + UDP ⇌ UDP-Glc + 果糖<br><span>GmSUS 催化供体再生，与糖基转移步骤耦合</span></p>
  <p class="principle-question">观察与判断：{{info.question}}</p><small class="principle-source">{{info.source}} <a v-if="info.doi" :href="'https://doi.org/'+info.doi" target="_blank" rel="noopener">查看来源 ↗</a></small>
 </section>
</template>
<style scoped>
.route-principle {
  color: #2c4c41;
}

.route-principle h3 {
  font-size: 18px;
  font-weight: 600;
  margin: 12px 0;
}

.principle-reaction {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px minmax(0, 1fr);
  gap: 15px;
  align-items: center;
  border-bottom: 1px solid #dbe4dd;
  padding: 12px 0 18px;
}

.principle-reaction figure {
  margin: 0;
  text-align: center;
}

.principle-reaction img {
  width: 100%;
  height: 170px;
  object-fit: contain;
  mix-blend-mode: multiply;
}

.principle-reaction figcaption {
  font-size: 12px;
}

.principle-reaction > div {
  text-align: center;
  font-size: 12px;
  line-height: 1.8;
}

.principle-reaction b {
  display: block;
  font-size: 38px;
  font-weight: 400;
  color: #79968b;
}

.principle-reaction small {
  font-size: 10px;
  color: #7a8c82;
}

.route-principle p {
  line-height: 1.9;
  font-size: 14px;
}

.principle-question {
  border-left: 2px solid #739c83;
  padding-left: 12px;
}

.principle-source {
  display: block;
  font-size: 11px;
  color: #718579;
  line-height: 1.8;
}

.principle-source a {
  color: #32765b;
}

.principle-cycle {
  background: #eef3ed;
  padding: 12px 16px;
  text-align: center;
}

.principle-cycle span {
  font-size: 12px;
  color: #708273;
}

@media (max-width: 650px) {
  .principle-reaction {
    grid-template-columns: 1fr 85px 1fr;
    gap: 5px;
  }

  .principle-reaction img {
    height: 120px;
  }

  .principle-reaction > div {
    font-size: 10px;
  }
}
</style>
