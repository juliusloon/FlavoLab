<script setup>
import { ROUTES } from '../../services/courseJourney.js'
defineProps({ selectable: { type: Boolean, default: true }, selected: { type: String, default: '' } })
const emit = defineEmits(['select'])
const rows = ROUTES.filter(r => r.id !== 'r2-extension')
const flow = {'r1-a':['选择性保护','糖基化','脱保护'],'r1-b':['酸催化水解','保留目标糖苷'],r2:['AtUGT78D2 糖基转移','GmSUS 供体再生'],r3:['α-L-鼠李糖苷酶','去除末端鼠李糖']}
</script>
<template>
 <section class="route-map" aria-label="异槲皮素制备路线图">
  <div class="route-map-paths">
   <article v-for="r in rows" :key="r.id" class="map-route" :class="[r.id, {selected:selected===r.id}]">
    <button v-if="selectable" class="map-route-title" @click="emit('select',r.id)"><span class="map-code">{{r.code}}</span><span><strong>{{r.name}}</strong><small>{{r.family}}</small></span><span class="map-enter" aria-hidden="true">↗</span></button>
    <div v-else class="map-route-title"><span class="map-code">{{r.code}}</span><span><strong>{{r.name}}</strong><small>{{r.family}}</small></span></div>
    <div class="map-reaction"><figure><img :src="'/lab3d/molecules/'+(r.material==='芦丁'?'rutin':'quercetin')+'.svg'" :alt="r.material" loading="lazy"><figcaption>{{r.material}}</figcaption></figure><div class="map-arrow"><span>{{flow[r.id].join(' · ')}}</span><i aria-hidden="true"></i></div></div>
    <div v-if="r.id==='r2'" class="map-extension"><button v-if="selectable" @click="emit('select','r2-extension')">R3 拓展 · 工程菌全细胞转化 <span aria-hidden="true">↗</span></button><strong v-else>R3 拓展 · 工程菌全细胞转化</strong><small>枯草芽孢杆菌 · 胞内催化与供糖</small></div>
   </article>
  </div>
  <aside class="map-target"><span>共同目标</span><h3>异槲皮素</h3><i>isoquercitrin</i><img :src="'/lab3d/molecules/isoquercitrin.svg'" alt="异槲皮素的分子结构" loading="lazy"><p>槲皮素 3-O-β-D-葡萄糖苷</p><small>制备后用检测证据确认</small></aside>
 </section>
</template>
<style scoped>
.route-map {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 225px;
  gap: 30px;
  margin: 24px 0;
  color: #25463f;
}

.map-route {
  --route-color: #719c81;
  border-top: 1px solid #d8e1db;
  padding: 15px 0;
  position: relative;
}

.map-route.r1-b {
  --route-color: #7b98ba;
}

.map-route.r2 {
  --route-color: #ba944f;
}

.map-route.r3 {
  --route-color: #9a88b5;
}

.map-route-title {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  border: 0;
  padding: 0;
  background: none;
  text-align: left;
  color: inherit;
  font: inherit;
}

button.map-route-title {
  cursor: pointer;
}

.map-route-title strong {
  font-size: 18px;
  font-weight: 600;
}

.map-route-title small {
  display: block;
  color: #71827b;
  font-size: 12px;
  margin-top: 4px;
}

.map-code {
  display: grid;
  place-items: center;
  width: 43px;
  height: 43px;
  border: 1px solid var(--route-color);
  color: var(--route-color);
  border-radius: 9px;
  flex: none;
  font-size: 18px;
}

.map-enter {
  margin-left: auto;
  color: var(--route-color);
  font-size: 22px;
}

.map-route-title:hover strong {
  text-decoration: underline;
  text-underline-offset: 5px;
}

.map-route.selected .map-code {
  background: #eaf1eb;
}

.map-reaction {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 4px 4px 0 57px;
}

.map-reaction figure {
  width: 108px;
  margin: 0;
  flex: none;
  text-align: center;
}

.map-reaction img {
  width: 100%;
  height: 80px;
  object-fit: contain;
  mix-blend-mode: multiply;
}

.map-reaction figcaption {
  font-size: 12px;
  color: #546b62;
}

.map-arrow {
  flex: 1;
  min-width: 0;
  text-align: center;
}

.map-arrow span {
  font-size: 12px;
  line-height: 1.8;
  display: block;
  margin-bottom: 8px;
}

.map-arrow i {
  display: block;
  height: 1px;
  background: var(--route-color);
  position: relative;
}

.map-arrow i:after {
  content: '';
  position: absolute;
  right: 0;
  top: -3px;
  width: 6px;
  height: 6px;
  border-top: 1px solid var(--route-color);
  border-right: 1px solid var(--route-color);
  transform: rotate(45deg);
}

.map-target {
  border-left: 1px solid #d8e1db;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-left: 24px;
  align-items: center;
  text-align: center;
}

.map-target > span {
  font-size: 12px;
  letter-spacing: 0.15em;
  color: #668677;
}

.map-target h3 {
  font-size: 27px !important;
  margin: 12px 0 4px !important;
  font-weight: 500;
}

.map-target > i {
  font-family: Georgia, serif;
  color: #788b81;
}

.map-target img {
  width: 100%;
  max-height: 280px;
  object-fit: contain;
  mix-blend-mode: multiply;
  margin: 20px 0;
}

.map-target p {
  font-size: 12px;
}

.map-target small {
  font-size: 11px;
  color: #788b81;
}

.map-extension {
  margin: 12px 0 0 57px;
  padding: 10px 0 0;
  border-top: 1px dashed #c4ae7d;
}

.map-extension button {
  border: 0;
  padding: 0;
  background: none;
  color: #96702b;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.map-extension small {
  display: block;
  font-size: 11px;
  color: #7e806e;
  margin-top: 5px;
}

.map-extension strong {
  font-size: 13px;
  font-weight: 500;
}

@media (max-width: 700px) {
  .route-map {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .map-target {
    border-left: 0;
    border-top: 1px solid #d8e1db;
    display: grid;
    grid-template-columns: 1fr 110px;
    padding: 18px 0;
    text-align: left;
    align-items: center;
  }

  .map-target img {
    grid-column: 2;
    grid-row: 1/6;
    margin: 0;
    height: 145px;
  }

  .map-target h3 {
    font-size: 22px !important;
  }

  .map-reaction {
    margin-left: 0;
  }

  .map-target p {
    margin: 5px 0;
  }

  .map-extension {
    margin-left: 0;
  }

  .map-route-title strong {
    font-size: 16px;
  }
}
</style>
