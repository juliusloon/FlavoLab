import type { CalibrationPoint, CalibrationPolicy, CalibrationFitResult, CalibrationRecord, ValidationIssue } from './types.ts'

// 以下阈值为软件演示用审核配置，并非任何论文提出的要求。
export function createCalibrationPolicy(overrides: Partial<CalibrationPolicy> = {}): CalibrationPolicy {
  return { id: 'prototype-review-policy', version: 1, minPoints: 3, minDistinctLevels: 3,
    minRSquared: 0.99, minSlope: 1e-12, minNormalizedXVariance: 1e-24, ...overrides }
}
export function validateCalibrationPolicy(policy: CalibrationPolicy): ValidationIssue[] {
  if (!policy || typeof policy.id !== 'string' || !policy.id.trim() ||
      !Number.isSafeInteger(policy.version) || policy.version < 1 ||
      !Number.isSafeInteger(policy.minPoints) || policy.minPoints < 2 ||
      !Number.isSafeInteger(policy.minDistinctLevels) || policy.minDistinctLevels < 2 ||
      !Number.isFinite(policy.minRSquared) || policy.minRSquared < 0 || policy.minRSquared > 1 ||
      !Number.isFinite(policy.minSlope) || policy.minSlope < 0 ||
      !Number.isFinite(policy.minNormalizedXVariance) || policy.minNormalizedXVariance <= 0) {
    return [{ ruleId: 'calibration.invalid_policy', severity: 'block', message: '标曲审核配置无效；阈值必须明确且为有限数值。', suggestedActionId: 'calibration.configure' }]
  }
  return []
}
export function fitLinearCalibration(points: readonly CalibrationPoint[], policy: CalibrationPolicy): CalibrationFitResult {
  const issues = validateCalibrationPolicy(policy)
  const fail = (ruleId: string, message: string): void => {
    issues.push({ ruleId, severity: 'block', message, suggestedActionId: 'calibration.configure' })
  }
  const result = (slope: number | null = null, intercept: number | null = null,
    rSquared: number | null = null, validRangeMm: [number, number] | null = null): CalibrationFitResult =>
    ({ valid: issues.length === 0, slope, intercept, rSquared, validRangeMm, issues,
      policy: structuredClone(policy) })
  if (issues.length) return result()
  if (!Array.isArray(points) || points.some(p => !p || typeof p !== 'object' ||
      typeof p.concentrationMm !== 'number' || !Number.isFinite(p.concentrationMm) || p.concentrationMm < 0 ||
      typeof p.peakArea !== 'number' || !Number.isFinite(p.peakArea) || p.peakArea < 0)) {
    fail('calibration.invalid_point', '浓度点必须为有限非负mM数值，峰面积必须为有限非负数；字符串、null和异常值不能静默忽略。')
    return result()
  }
  if (points.length < policy.minPoints) fail('calibration.too_few_points', `至少需要${policy.minPoints}个标曲点（当前软件审核配置）。`)
  if (new Set(points.map(p => p.concentrationMm)).size < policy.minDistinctLevels) {
    fail('calibration.too_few_levels', `至少需要${policy.minDistinctLevels}个不同浓度水平。`)
  }
  if (issues.length) return result()
  const xmin = Math.min(...points.map(p => p.concentrationMm))
  const xmax = Math.max(...points.map(p => p.concentrationMm))
  const xscale = xmax
  const yscale = Math.max(...points.map(p => p.peakArea))
  if (xscale <= 0 || yscale <= 0) {
    fail('calibration.degenerate', '浓度或响应范围退化，不能拟合。')
    return result()
  }
  const normalized = points.map(p => ({ x: p.concentrationMm / xscale, y: p.peakArea / yscale }))
  const mx = normalized.reduce((sum, p) => sum + p.x, 0) / points.length
  const my = normalized.reduce((sum, p) => sum + p.y, 0) / points.length
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (const p of normalized) {
    sxx += (p.x - mx) ** 2
    sxy += (p.x - mx) * (p.y - my)
    syy += (p.y - my) ** 2
  }
  if (sxx <= policy.minNormalizedXVariance || syy <= 0) {
    fail('calibration.degenerate', '浓度差异过小或响应没有变化，拟合退化。')
    return result()
  }
  const normalizedSlope = sxy / sxx
  const slope = normalizedSlope * (yscale / xscale)
  const intercept = yscale * (my - normalizedSlope * mx)
  const sse = normalized.reduce((sum, p) => sum + (p.y - (normalizedSlope * (p.x - mx) + my)) ** 2, 0)
  const rSquared = 1 - sse / syy
  if (![slope, intercept, rSquared].every(Number.isFinite)) {
    fail('calibration.numeric_overflow', '拟合超出有限数值范围。')
    return result()
  }
  if (slope <= policy.minSlope) fail('calibration.invalid_slope', '斜率必须为正且超过配置的最小斜率。')
  if (rSquared < policy.minRSquared) fail('calibration.r_squared_below_policy', 'R²未达到当前软件配置阈值；此阈值不是文献要求。')
  return result(slope, intercept, rSquared, [xmin, xmax])
}
export function validateCalibrationForQuantification(calibration: CalibrationRecord | null): ValidationIssue[] {
  const block = (ruleId: string, message: string): ValidationIssue[] =>
    [{ ruleId, severity: 'block', message, suggestedActionId: 'calibration.configure' }]
  if (!calibration) return block('calibration.missing', '缺少标准曲线；浓度必须保持null。')
  if (calibration.approvalStatus !== 'approved') return block('calibration.not_approved', '标准曲线尚未审核通过。')
  const fit = fitLinearCalibration(calibration.points, calibration.policy ?? createCalibrationPolicy())
  if (!fit.valid) return fit.issues
  const { slope, intercept, rSquared, validRangeMm: range } = calibration
  if (slope === null || slope <= 0 || intercept === null || rSquared === null ||
      ![slope, intercept, rSquared].every(Number.isFinite) || !range ||
      !range.every(Number.isFinite) || range[0] < 0 || range[1] <= range[0] ||
      range[0] < fit.validRangeMm![0] || range[1] > fit.validRangeMm![1]) {
    return block('calibration.invalid_coefficients', '标曲系数或适用范围无效，禁止外推或使用伪造系数。')
  }
  // 系数一致性容差 1e-10，相对基准取 max(1, |a|, |b|)；与 sop.ts 的加入量容差（1e-8、基准 max(1, |b|)）语义不同，刻意不合并。
  const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-10 * Math.max(1, Math.abs(a), Math.abs(b))
  if (!close(slope, fit.slope!) || !close(intercept, fit.intercept!) || !close(rSquared, fit.rSquared!)) {
    return block('calibration.coefficients_mismatch', '保存的系数与原始标曲点拟合结果不一致。')
  }
  return []
}
