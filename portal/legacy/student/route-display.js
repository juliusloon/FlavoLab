// 仅用于展示的归档三篇编号映射；存储 ID 保持不变。
export const legacyRouteCode = id => ({R1: 'R3', R2: 'R4', R3: 'R3 拓展'}[id] || id)
export const legacyRouteText = text => String(text ?? '').replace(/\bR[123]\b/g, id => legacyRouteCode(id))
