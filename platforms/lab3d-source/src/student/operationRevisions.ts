/** 宿主与实验台共用。较早操作序列的参考结果仍可查看，
 * 但不计为新增工作的完成度。 */
export const operationRevisions: Readonly<Record<string, number>> = { 'r1-a-map-standard': 2 }
export const operationRevisionFor = (taskId: string) => operationRevisions[taskId] ?? 0
