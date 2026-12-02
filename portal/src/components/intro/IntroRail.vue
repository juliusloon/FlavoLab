<script setup>
import ArrowIcon from './ArrowIcon.vue'

const props = defineProps({
  onIntroEnter: { type: Function, default: null },
  onIntroNext: { type: Function, default: null },
  onIntroAdvance: { type: Function, default: null },
  onBeginQuest: { type: Function, default: null },
  run: { type: Object, required: true },
  content: { type: Object, required: true },
  act: { type: Number, required: true },
  block: { type: Object, default: null },
  progress: { type: Object, required: true },
  retry: { type: Object, default: () => ({}) },
})

const guides = {
  1: { eyebrow: '引导 01 / 03', title: '认识实验的主角', text: '先认识目标分子异槲皮苷，观察它的结构与组成。接下来，我们会看看制备它的难点。', next: '了解合成难点' },
  2: { eyebrow: '引导 02 / 03', title: '用逆合成寻找候选路线', text: '从目标分子往回推，可以找到哪些起始原料和关键转化？在 FlavoRetro 中比较候选，再看哪些路线有文献实验可供参考。', next: '进入 FlavoRetro 逆合成' },
  3: { eyebrow: '引导 03 / 03', title: '选择路线，比较证据', text: '可以沿一条路线走完制备与检测，也可以围绕同一个问题选择两种方法，对照它们的操作和结果。' },
}
const guide = guides[props.act]
</script>

<template>
  <aside class="task-rail intro-rail">
    <span class="intro-guide-step">{{ guide.eyebrow }}</span>
    <h3>{{ guide.title }}</h3>
    <p>{{ guide.text }}</p>
    <template v-if="act === 3">
      <ol class="intro-plan-steps">
        <li>选择要比较的制备方法</li>
        <li>确认方案与样品</li>
        <li>进入 3D 实验台制备与检测</li>
        <li>比较结果，再按兴趣深入</li>
      </ol>
      <p class="intro-unlock-status" role="status" data-intro-status>右下角可以打开实验记录本和 AI 导师。</p>
      <a class="button primary intro-advance" href="#/experiments">选择本次实验任务 <ArrowIcon /></a>
    </template>
    <button v-else class="button primary intro-advance" data-action="intro-next" @click.stop="onIntroNext && onIntroNext()">{{ guide.next }} <ArrowIcon /></button>
  </aside>
</template>
