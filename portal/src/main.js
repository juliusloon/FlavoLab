import './compat.js'
import { createApp } from 'vue'
import App from './App.vue'

// 样式集仍以 portal/legacy/student 为唯一真源；
// 引入顺序与旧版 index.html 的 link 列表一致。
import '@lab/styles.css'
import '@lab/homepage.css'
import '@lab/inquiry-tools.css'
import '@lab/components.css'
import '@lab/paper-notebook.css'
import '@lab/experiment-notebook.css'
import '@lab/bench-workspace.css'
import '@lab/bench/bench.css'
import './home-innovation.css'
import './course-shell.css'

createApp(App).mount('#app')

// 可选的关键词解释在应用壳之后加载，与 /lab/ 使用同一来源。
import('@lab/flavo-keyword-tips.js').catch(error => console.warn('关键词解释暂不可用', error))
