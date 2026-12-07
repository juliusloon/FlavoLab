// 学生自查驱动的导航，不是科学验证或评分。
// 内容顺序为权威；进度不单独存储，全部由已存作答推导。
import {isAdminPass, isCommonTask} from './learning-state.js';

export function stageTasks(content, stage) {
  if (!Number.isInteger(stage) || stage < 0 || stage > 5) return [];
  return (content?.learning?.steps ?? []).filter(task => task.stage === stage);
}

// AI 反馈只作辅助信息，不改变已记录作答的进度。选择题仍由本地自查结果锚定；
// 开放题以非空已记录回答为准，显式保留作答仍覆盖选择题错误。
function entryPassedForRoute(run, task, routeId) {
  const entry = run?.learning?.entries?.[task.id];
  if (entry?.status !== 'recorded' || typeof entry.note !== 'string') return false;
  if (!isCommonTask(task.id) && (!['R1', 'R2', 'R3'].includes(routeId) || entry.route !== routeId)) return false;
  if (isAdminPass(entry.note)) return true;
  if (!entry.note.trim()) return false;
  if (entry.scoreAccepted === true) return true; // 显式保留该已记录作答，包括零分或待评。
  if (!task.choices?.length) return true; // degraded/无评价：保持已记录语义。
  const expected = task.route_answers?.[routeId] ?? task.answer;
  return entry.matches === true && typeof expected === 'string' &&
    entry.choice === expected && task.choices.some(choice => choice.id === entry.choice);
}

export function taskPassed(run, task) {
  if (!task?.id) return false;
  return entryPassedForRoute(run, task, run?.route);
}

// 01—03为共通学习，04绑定显式选择；更换路线后重判04。
// 缺内容或未选择时不放行，进度全部从已存答案推导。
export function routeLearningGate(run, content, routeId = run?.route) {
  const tasks = stageTasks(content, 0);
  const completed = tasks.filter(task => entryPassedForRoute(run, task, routeId)).length;
  return {
    route: routeId,
    completed,
    total: tasks.length,
    complete: ['R1', 'R2', 'R3'].includes(routeId) && tasks.length > 0 && completed === tasks.length,
  };
}

export function taskStatus(run, task) {
  if (taskPassed(run, task)) return task.choices?.length ? 'passed' : 'submitted';
  const entry = run?.learning?.entries?.[task?.id];
  if (!entry) return 'pending';
  if (entry.status === 'recorded') return isCommonTask(task.id) || entry.route === run?.route ? 'retry' : 'stale';
  return 'draft';
}

export function questProgress(run, content, stage = run?.stage) {
  const tasks = stageTasks(content, stage);
  const firstIncomplete = tasks.findIndex(task => !taskPassed(run, task));
  return {
    tasks,
    completed: tasks.filter(task => taskPassed(run, task)).length,
    total: tasks.length,
    currentId: firstIncomplete < 0 ? null : tasks[firstIncomplete].id,
    nextIds: firstIncomplete < 0 ? [] : tasks.slice(firstIncomplete + 1, firstIncomplete + 3).map(task => task.id),
    // 教学内容缺失或未知时绝不放行阶段门槛。
    allComplete: tasks.length > 0 && firstIncomplete < 0,
  };
}

export function canOpenTask(run, content, id, stage = run?.stage) {
  const tasks = stageTasks(content, stage);
  const index = tasks.findIndex(task => task.id === id);
  if (index < 0) return false;
  // 列表中靠后的旧存档作答不能绕过未完成的前置任务。
  return tasks.slice(0, index).every(task => taskPassed(run, task));
}

export function nextTaskId(run, content, id, stage = run?.stage) {
  const tasks = stageTasks(content, stage);
  const index = tasks.findIndex(task => task.id === id);
  if (index < 0 || !canOpenTask(run, content, id, stage) || !taskPassed(run, tasks[index])) return null;
  return tasks[index + 1]?.id ?? null;
}
