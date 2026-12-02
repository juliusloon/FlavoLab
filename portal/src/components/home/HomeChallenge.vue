<script setup>
defineProps({
  difficulty: { type: Array, required: true },
  challengeDetailsInner: { type: String, required: true },
})
</script>

<template>
  <section class="home-challenge">
    <div>
      <h2>异槲皮苷合成的挑战</h2>
    </div>
    <div>
      <p v-for="(point, i) in difficulty" :key="i">{{ point.text }}</p>
    </div>
    <details class="home-challenge-figures" v-html="challengeDetailsInner"></details>
  </section>
</template>
