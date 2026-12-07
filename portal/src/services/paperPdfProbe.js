// 纯探测：仅判断论文 PDF 是否可在线读取（HEAD 响应 ok 且 Content-Type 含 application/pdf）。
// 超时、提示文案、abort 与清理由各调用方自行处理，不在此统一。
export async function probePaperPdf(url, signal) {
  const response = await fetch(url, { method: 'HEAD', signal })
  const available = response.ok && (response.headers.get('Content-Type') || '').includes('application/pdf')
  return { response, available }
}
