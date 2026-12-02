// TASK-086: reuse the legacy single-source renderers without forking their
// markup. Those renderers return a full HTML string with exactly one outermost
// element; strip that element so the SFC template can own the wrapper and keep
// its attribute order byte-identical to the legacy innerHTML assignment, while
// the inner markup is parsed by the same HTML parser as the legacy string.
export function innerOf(html) {
  const start = html.indexOf('>')
  return html.slice(start + 1, html.lastIndexOf('</'))
}
