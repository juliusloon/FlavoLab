/** Read the two public catalogs before starting the student workspace. */
export async function loadContent(fetcher = fetch) {
  const [response, catalogResponse] = await Promise.all([
    fetcher('./content/demo-content.json'),
    fetcher('./content/literature-analysis.json'),
  ])
  if (!response.ok) throw new Error('实验内容不可用')
  const content = await response.json()
  if (!catalogResponse.ok) throw new Error('文献目录不可用')
  const literatureCatalog = await catalogResponse.json()
  if (!Array.isArray(content.routes) || content.routes.length !== 3) {
    throw new Error('实验路线目录无效')
  }
  return { content, literatureCatalog }
}
