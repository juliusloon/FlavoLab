// Keep module-loading/startup failures visible instead of leaving a blank canvas.
const loading = document.querySelector<HTMLElement>('#app')
if (loading) loading.textContent = '正在加载实验工作台…'

void import('./main.ts').catch((error: unknown) => {
  console.error('实验工作台启动失败', error)
  const host = document.createElement('section')
  host.id = 'startup-error'
  host.setAttribute('role', 'alert')
  host.style.cssText = 'position:fixed;z-index:1000;inset:24px auto auto 50%;transform:translateX(-50%);width:min(640px,calc(100vw - 48px));box-sizing:border-box;max-height:calc(100vh - 48px);overflow:auto;background:#fff;padding:24px;border:2px solid #b45309;border-radius:12px;color:#172b41;font:16px/1.6 system-ui,sans-serif'
  const title = document.createElement('h1')
  title.textContent = '实验页面启动失败'
  const message = document.createElement('p')
  message.textContent = '请重新加载页面；如仍无法打开，请记录发生时间并联系教师或管理员。'
  const reload = document.createElement('button')
  reload.type = 'button'
  reload.textContent = '重新加载页面'
  reload.style.cssText = 'padding:10px 16px;font:inherit;cursor:pointer'
  reload.addEventListener('click', () => window.location.reload())
  host.append(title, message, reload)
  loading?.remove()
  document.body.appendChild(host)
})
