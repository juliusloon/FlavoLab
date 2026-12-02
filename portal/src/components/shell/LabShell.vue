<script setup>
import { dock } from '../../stores/dock.js'
import QuestPanel from '../dock/QuestPanel.vue'
import WorkflowPanel from '../dock/WorkflowPanel.vue'
import CourseProgress from '../course/CourseProgress.vue'
import EvidenceDialog from './EvidenceDialog.vue'
defineProps({ loadError: Boolean })
function reload() { window.location.reload() }
</script>

<template>
<a class="skip-link" href="#main-content">跳至实验操作</a>
    <div class="workspace">
        <div class="left-dock">
            <CourseProgress v-if="dock.courseShell" />
            <div v-else class="sidebar-sections">
                <QuestPanel />
                <WorkflowPanel />
            </div>
            <div id="bench-steps" v-html="dock.benchHtml"></div>
        </div>
        <main id="main-content" tabindex="-1">
            <div v-if="loadError" class="load-error"><h1>实验内容暂时无法加载</h1><p>检查网络连接后重试，本机记录不会被清空。</p><button class="button primary" @click="reload">重新加载</button></div>
            <p v-else class="loading">正在准备实验空间…</p>
        </main>
    </div>
    
    
    <div id="feedback" role="status" aria-live="polite" hidden></div>
    
    
    <EvidenceDialog />
    
    <dialog id="route-change-dialog" aria-labelledby="route-change-title">
        <form method="dialog">
            <h2 id="route-change-title">切换实验路线？</h2>
            <p>更换路线将清空当前路线的全部主线进度、方案与操作记录，并从头开始。</p>
            <div class="actions"><button class="button secondary" value="cancel">继续比较</button><button
                    class="button primary" value="confirm">切换并重新探究</button></div>
        </form>
    </dialog>
    <dialog id="confirm-dialog">
        <form method="dialog">
            <h2>开始新实验？</h2>
            <p id="new-description">当前草稿将被清空；已保存的练习记录仍保留。</p>
            <div class="actions"><button class="button secondary" value="cancel">继续当前实验</button><button
                    class="button primary" value="confirm">开始新实验</button></div>
        </form>
    </dialog>
    <dialog id="open-warning-dialog" aria-labelledby="open-warning-title">
        <form method="dialog">
            <h2 id="open-warning-title">条件与文献参照不同</h2>
            <div class="warning-list" role="alert"></div>
            <p class="fine-print">条件差异由系统核对，实际影响尚待实验验证。</p>
            <div class="actions"><button class="button secondary" value="abandon"
                    data-open-decision="abandon">放弃本次修改</button><button class="button secondary" value="redo"
                    data-open-decision="redo">重来本阶段</button><button class="button primary" value="continue"
                    data-open-decision="continue">警告后继续</button></div>
        </form>
    </dialog>
    <dialog id="redo-dialog" aria-labelledby="redo-title">
        <form method="dialog">
            <h2 id="redo-title">重来本阶段？</h2>
            <p>当前方案将保存为快照。本阶段输入与完成记录保留，下游结果和旧 AI 回复失效。确认重来？</p>
            <div class="actions"><button class="button secondary" value="cancel">取消</button><button
                    class="button primary" value="confirm">重来本阶段</button></div>
        </form>
    </dialog>
    <dialog id="retro-import-dialog" aria-labelledby="retro-import-title">
        <header class="dialog-heading">
            <h2 id="retro-import-title">导入逆合成来源</h2><button class="close-button" data-retro-close
                aria-label="关闭交接">×</button>
        </header><label class="retro-file-label">导入交接文件<input type="file" accept=".json,application/json"></label>
        <div class="retro-import-body"></div>
        <p role="status" aria-live="polite"></p><button class="button primary" data-retro-accept hidden>附到当前练习</button>
    </dialog><noscript>请启用 JavaScript 使用实验空间。</noscript>
</template>
