import test from 'node:test'
import assert from 'node:assert/strict'
import { loadContent } from '../portal/src/services/content.js'

const ok = data => ({ ok: true, json: async () => data })

test('loads both catalogs in order and returns their original data', async () => {
  const urls = []
  const content = { routes: [{ id: 'R1' }, { id: 'R2' }, { id: 'R3' }] }
  const catalog = { entries: [] }
  const result = await loadContent(async url => {
    urls.push(url)
    return ok(url.includes('demo-content') ? content : catalog)
  })
  assert.deepEqual(urls, ['./content/demo-content.json', './content/literature-analysis.json'])
  assert.equal(result.content, content)
  assert.equal(result.literatureCatalog, catalog)
})

test('does not start with unavailable, malformed, or incomplete catalogs', async () => {
  await assert.rejects(loadContent(async () => ({ ok: false })))
  await assert.rejects(loadContent(async url => url.includes('demo-content') ? ok({ routes: [{}, {}, {}] }) : { ok: false }))
  await assert.rejects(loadContent(async () => ok({ routes: [] })))
  await assert.rejects(loadContent(async () => ({ ok: true, json: async () => { throw new SyntaxError('bad JSON') } })))
})
