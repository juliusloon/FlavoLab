// 复用旧版单一来源渲染器的输出而不另叉其标记：渲染器返回恰含一个最外层
// 元素的完整 HTML 字符串；剥掉该外层元素，让 SFC 模板自持包装标签，属性顺序
// 与旧版 innerHTML 赋值保持字节一致，内部标记仍由同一 HTML 解析器解析。
// 前置条件：html 只有一个根标签，且标签属性中不含 '>'；
// 切片按首个 '>' 与末个 '</' 定位。
export function innerOf(html) {
  const start = html.indexOf('>')
  return html.slice(start + 1, html.lastIndexOf('</'))
}
