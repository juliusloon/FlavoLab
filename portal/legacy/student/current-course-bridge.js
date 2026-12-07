// 仅做导航跳转：不读取、不迁移、不完成、不评分任何学习记录。
export function currentCourseBridge({compact = false} = {}) {
 return `<aside class="historical-course-bridge${compact?' historical-course-bridge-compact':''}" aria-label="历史学习资料与当前实验"><strong>历史学习资料与笔记</strong><p>这里保留原三篇文献的阅读、摘录和旧实验记录。历史编号沿用原记录；当前实验按所选任务开展，无需完成三篇旧练习。 <a href="/#/experiments?view=tasks">进入当前实验任务 →</a></p></aside>`;
}
