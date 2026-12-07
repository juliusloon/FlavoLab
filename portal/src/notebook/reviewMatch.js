// 判断已保存的摘录核对记录是否仍与当前草稿一致：证据原文与逐条片段都须包含在草稿中。
export function reviewMatchesDraft(review, draft) {
  return draft.includes(review.evidence) && (review.steps || []).every(step => draft.includes(step))
}
