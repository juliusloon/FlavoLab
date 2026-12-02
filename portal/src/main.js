import './compat.js'
import { createApp } from 'vue'
import App from './App.vue'

// Original stylesheet set; portal/legacy/student stays the single source of truth.
// Order matches the legacy index.html link list.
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

// Optional glossary loads after the application shell, from the same source as /lab/.
import('@lab/flavo-keyword-tips.js').catch(error=>console.warn('关键词解释暂不可用',error))
