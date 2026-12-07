const raw = location.hash.slice(1)
const [path, query] = raw.split('?')
const targets = {
  '/notebook': '#/experiments?view=tasks&notebook=1',
  '/papers': '#/experiments?view=literature',
  '/records': '#/experiments?view=history',
}
const documentTargets = {
  'case.html': '#/experiments?view=literature',
  'data.html': '#/experiments?view=literature',
  'components.html': '#/experiments',
}
const current = path === '/experiments' || /^\/intro\/[1-3]$/.test(path)
const filename = location.pathname.split('/').at(-1)
let destination = documentTargets[filename] || targets[path]
if (!destination) {
  if (current) {
    destination = `#${path}${query ? '?' + query : ''}`
  } else {
    destination = '#/experiments'
  }
}
location.replace('/' + destination)
