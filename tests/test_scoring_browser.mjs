// TASK-069: final-only 66/12/22 scoring, 100-point ceilings and manual pending.
process.env.QA_ROUTES??='R1,R2,R3';
process.env.QA_WIDTHS??='[[1536,960]]';
await import('./test_notebook_browser.mjs');
