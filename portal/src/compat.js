// 旧内核 webview 兼容垫片：仅在本机缺失时定义，现代浏览器零行为变化。
// 背景见 docs/reports/REPORT-109-old-webview-compat.md（钉钉 UWS 内核缺 Chrome 93/97 运行时 API）。
const def = (target, name, value) => {
  if (name in target) return;
  Object.defineProperty(target, name, { value, writable: true, configurable: true });
};

def(Object, 'hasOwn', (object, key) => Object.prototype.hasOwnProperty.call(object, key));

def(Array.prototype, 'findLast', function (predicate, thisArg) {
  for (let i = this.length - 1; i >= 0; i--) if (predicate.call(thisArg, this[i], i, this)) return this[i];
  return undefined;
});
def(Array.prototype, 'findLastIndex', function (predicate, thisArg) {
  for (let i = this.length - 1; i >= 0; i--) if (predicate.call(thisArg, this[i], i, this)) return i;
  return -1;
});

const at = function (index) {
  const length = this.length >>> 0;
  let i = Math.trunc(index) || 0;
  if (i < 0) i += length;
  return i < 0 || i >= length ? undefined : this[i];
};
def(Array.prototype, 'at', at);
def(String.prototype, 'at', function (index) {
  const length = this.length;
  let i = Math.trunc(index) || 0;
  if (i < 0) i += length;
  if (i < 0 || i >= length) return undefined;
  const code = this.codePointAt(i);
  return String.fromCodePoint(code);
});

// JSON 回退仅覆盖本项目状态对象（纯数据）；Date/Map 等不在回退范围。
def(globalThis, 'structuredClone', value => JSON.parse(JSON.stringify(value)));

if (typeof AbortSignal !== 'undefined') def(AbortSignal, 'timeout', milliseconds => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException('signal timed out', 'TimeoutError')), milliseconds);
  return controller.signal;
});

def(Promise, 'withResolvers', () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
});