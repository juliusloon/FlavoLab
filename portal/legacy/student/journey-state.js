// 多路线旅程状态的共享判定：路线会话定位与完成条件。
export function journeyRoute(run, id) {
  return run.route === id ? run : run.journeyRuns?.[id] || null;
}

export function journeyRouteComplete(run, id) {
  const session = journeyRoute(run, id);
  return !!session && session.operation === 'sampled' && session.analysisReviewed === true && session.notebook.analysis.entries.length > 0;
}

export function journeyComplete(run) {
  return ['R1', 'R2', 'R3'].every(id => journeyRouteComplete(run, id));
}
