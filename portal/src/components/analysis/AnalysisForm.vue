<script setup>
import { evidenceReference, REFERENCE_LABEL } from '../../services/referenceAnswers.js'
defineProps({
  n: { type: Object, required: true },
  selected: { type: Object, required: true },
  calculations: { type: Array, required: true },
  result: { type: Object, default: null },
})
</script>

<template>
  <label class="field"><span>关联报告的主要鉴定证据</span><select data-nb="checks.identificationEvidence"><option value="">从已分析证据中选择</option><option v-for="x in n.analysis.entries" :key="x.evidenceId" :value="x.evidenceId" :selected="n.checks.identificationEvidence === x.evidenceId">{{ x.evidenceId }}</option></select></label>
  <p>{{REFERENCE_LABEL}}</p><form id="nb-analysis" :data-evidence="selected.evidence_id">
    <label class="field"><span>1 · 来源与实验组核对、图谱标注和数据提取</span><textarea data-nb="analysis.extraction" rows="4" maxlength="8000" placeholder="写明曲线/峰号/表格行、变量与对照、指标/原单位、时点。读图请注明近似精度，不补出逐重复数据。" :value="n.analysisDraft.extraction || evidenceReference(selected,'extraction')"></textarea></label>
    <label class="field"><span>2 · 公式、前提和单位</span><select data-nb="analysis.calculationId"><option value="">本项无登记定量公式 / 在解释中说明不可计算</option><option v-for="x in calculations" :key="x.id" :value="x.id" :selected="n.analysisDraft.calculationId === x.id">{{ x.title }}</option></select></label>
    <div id="nb-calculation-result"><div v-if="result" class="analysis-result">{{ result.expression }}<br>{{ result.result === null ? '不可计算：缺少必要前提' : `${result.result} ${result.unit}` }}<p>{{ result.note }}</p><small>文献派生计算，非本次观测。</small></div></div>
    <label class="field"><span>3 · 解释、替代解释、比较与证据边界</span><textarea data-nb="analysis.interpretation" rows="4" maxlength="8000" placeholder="用以上图/表回答本项问题，指出可支持的结论和无法回答的部分。" :value="n.analysisDraft.interpretation || evidenceReference(selected,'interpretation')"></textarea></label>
    <button class="button primary" type="submit">将本条证据分析写入同一份报告</button>
  </form>
  <p class="fine-print">原件SHA：{{ selected.source_sha256 }}。{{ selected.rights_verified === false ? '出版方权利与教学内容待审。' : '' }}</p>
</template>
