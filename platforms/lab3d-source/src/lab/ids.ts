// Unique across refreshes, tabs and HMR; operation receipts survive those boundaries.
export function createOperationId(prefix:string):string{
  const crypto=globalThis.crypto
  if(typeof crypto?.randomUUID==='function')return prefix+'-'+crypto.randomUUID()
  if(crypto?.getRandomValues)return prefix+'-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte=>byte.toString(16).padStart(2,'0')).join('')
  throw new TypeError('当前环境缺少安全的操作编号生成器')
}
