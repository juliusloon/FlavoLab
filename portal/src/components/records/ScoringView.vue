<script setup>
import { scoreRun, TASK_POINTS } from '@lab/scoring.js'

const props = defineProps({
  run: { type: Object, required: true },
  content: { type: Object, required: true },
})

const names = { choice: '选择题', text: '填空／简答', operation: '实验操作' }
const s = scoreRun(props.run)
const titles = Object.fromEntries((props.content?.learning.steps || []).map(x => [x.id, x.title]))
const allocation = Object.entries(TASK_POINTS).sort(([a], [b]) => a.localeCompare(b))
</script>

<template>
  <section v-if="s.version === 'three-paper-pending-v1' && run.notebook.finalSubmission" class="score-report">
    <h2>实验报告评价</h2>
    <p>当前三篇流程暂无评分规则，尚未计算成绩。</p>
  </section>
  <section v-else-if="s.version === 'notebook-100-v1' && run.notebook.finalSubmission" class="score-report">
    <h2>实验报告评价</h2>
    <p>{{ s.status === 'graded' ? `最终总分：${s.earned} / 100` : '待评分：智能评价或人工终评尚未完成' }}</p>
    <p>本地形成性评价，身份未经认证。</p>
    <a href="#/stage/6">查看当前终稿与终评</a>
  </section>
  <section v-else-if="s.version !== 'three-paper-pending-v1' && s.version !== 'notebook-100-v1'" class="score-report" aria-label="百分制评分明细">
    <h2>实验评分 <strong>{{ s.earned }} / 100</strong></h2>
    <p>{{ s.pending ? `还有 ${s.pending} 分待AI评分；当前显示已得分。` : '按当前有效作答与操作记录计算。' }} 形成性练习分。</p>
    <div class="score-categories">
      <div v-for="x in s.categories" :key="x.kind">
        <span>{{ names[x.kind] }}</span>
        <strong>{{ x.earned }} / {{ x.max }}</strong>
        <small v-if="x.pending">待评 {{ x.pending }} 分</small>
      </div>
    </div>
    <details class="score-rules">
      <summary>100分如何划分与判定</summary>
      <ul>
        <li>选择题20分：12题，正确得该题满分，错误0分。</li>
        <li>填空／简答40分：24项文字回答（含选择题依据）。AI按语义理解，核心意思完整且无实质矛盾即满分；同义词、语序、简洁程度不扣分。要点不足按100%、75%、50%、25%、0%分档，得分保留两位小数。</li>
        <li>实验操作40分：下列8项各5分，按本路线流程完成得分，错误或未完成0分。R2前处理、R3培养后投料按各自流程核对；仅评价操作流程，不评价产率或最优条件。</li>
        <li>可保留本次作答继续（含0分或待评），也允许纠正后重新提交；取当前有效作答，不累计、不额外扣分。AI故障或旧版评价标记待评分，不算答错；修改后需重新提交。通行词无分；导入题、聊天、反复点击不加分。</li>
        <li>修改路线或方案按流程清除受影响记录；重做操作从头计操作分，已保存快照保留。三路线不相加，每次实验最高100分。</li>
      </ul>
    </details>
    <details class="score-details" open>
      <summary>逐项得分与依据</summary>
      <div class="table-scroll">
        <table>
          <thead><tr><th>项目</th><th>得分 / 满分</th><th>评分依据</th></tr></thead>
          <tbody>
            <tr v-for="x in s.items" :key="x.kind + '-' + x.id" :data-score-item="`${x.kind}-${x.id}`">
              <th>{{ x.title || `${x.id} ${titles[x.id] || ''}` }}<small>{{ names[x.kind] }}</small></th>
              <td>{{ x.earned ?? '待评' }} / {{ x.max }}</td>
              <td>{{ x.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
    <details class="score-allocation">
      <summary>24项任务分值清单</summary>
      <ol>
        <li v-for="[id, [choice, text]] in allocation" :key="id">{{ id }} {{ titles[id] || '' }}：{{ choice ? `选择 ${choice} 分＋` : '' }}文字 {{ text }} 分</li>
      </ol>
    </details>
  </section>
</template>
