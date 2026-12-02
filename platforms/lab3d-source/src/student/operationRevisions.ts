/** Shared by the host and bench. A reference result from an earlier operation
 * sequence remains readable, but is not completion credit for newly added work. */
export const operationRevisions:Readonly<Record<string,number>>={'r1-a-map-standard':2}
export const operationRevisionFor=(taskId:string)=>operationRevisions[taskId]??0
