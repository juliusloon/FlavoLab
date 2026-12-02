<script setup>
const props = defineProps({
  routeId: { type: String, required: true },
})

const labels = {
  R1: ['槲皮素', '异槲皮苷'],
  R2: ['芦丁', '异槲皮苷'],
  R3: ['外加槲皮素', '异槲皮苷'],
}[props.routeId]
</script>

<template>
  <svg :class="'route-diagram ' + routeId" viewBox="0 0 320 130" role="img" :aria-label="`${labels[0]}转化为${labels[1]}；字母块图为机制类别示意，非原子结构`"><path class="route-arrow" d="M117 55h69m-8-6 8 6-8 6" /><g transform="translate(42 55)"><circle r="23" class="scaffold" /><text y="5" text-anchor="middle" class="scaffold-label">Q</text><template v-if="routeId === 'R2'"><path d="M23 0h12" class="bond" /><circle cx="43" cy="0" r="10" class="sugar" /><text x="43" y="4" class="unit-label" text-anchor="middle">G</text><path d="m48-9 10-12" class="bond" /><circle cx="64" cy="-26" r="9" class="terminal" /><text x="64" y="-23" class="unit-label" text-anchor="middle">R</text></template></g><template v-if="routeId === 'R1'"><circle cx="150" cy="27" r="10" class="sugar" /><text x="150" y="31" text-anchor="middle" class="unit-label">G</text><path d="m150 38v10" class="bond" /></template><template v-else-if="routeId === 'R2'"><circle cx="150" cy="27" r="9" class="terminal" /><text x="150" y="31" text-anchor="middle" class="unit-label">R</text><path d="m150 46v-9" class="bond" /></template><template v-else-if="routeId === 'R3'"><ellipse cx="151" cy="27" rx="24" ry="13" class="cell" /><text x="151" y="30" text-anchor="middle" class="unit-label">细胞</text></template><g transform="translate(229 55)"><circle r="23" class="scaffold" /><text y="5" text-anchor="middle" class="scaffold-label">Q</text><path d="M23 0h12" class="bond" /><circle cx="43" cy="0" r="10" class="sugar" /><text x="43" y="4" class="unit-label" text-anchor="middle">G</text></g><text x="50" y="102" text-anchor="middle">{{ labels[0] }}</text><text x="251" y="102" text-anchor="middle">{{ labels[1] }}</text><text x="160" y="125" text-anchor="middle" class="diagram-note">Q 苷元 · G 葡萄糖 · R 鼠李糖</text></svg>
</template>
