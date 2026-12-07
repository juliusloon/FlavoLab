// 文献派生计算回执的统一文本格式：报告与分块共用，输出须逐字一致。
export function calcText(x) {
  return `公式：${x.expression}\n代入：${x.substituted}\n结果：${x.result === null ? '无法计算' : x.result + ' ' + x.unit}。${x.note || ''}`
}
