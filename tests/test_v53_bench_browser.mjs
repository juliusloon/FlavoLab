// TASK-069: keep the real three-route instrument driver, connected to confirmed notebook plans.
process.env.QA_ROUTES??='R1,R2,R3';
process.env.QA_WIDTHS??='[[1280,720],[390,844]]';
await import('./test_notebook_browser.mjs');
