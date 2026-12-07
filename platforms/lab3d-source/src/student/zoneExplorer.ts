import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { zoneNames, type LabZone, type ZoneEntry } from './zoneInventory.ts'
import { getOverlayInsets } from './hudLayout.ts'
import './zoneExplorer.css'
export type ExplorerSource = ZoneEntry & { object?: THREE.Object3D }
type Hooks = { sources(zone: LabZone): ExplorerSource[]; note?(zone: LabZone): string; normalize(original: THREE.Material, copy: THREE.Material): void; active(value: boolean): void; resume(): void }
/** 只读展示场景：绝不移动真实实验，也不派发任何操作意图。 */
export function createZoneExplorer(canvas: HTMLCanvasElement, hooks: Hooks) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#e1ebe7')
  scene.add(new THREE.HemisphereLight(0xffffff, 0x647c74, 2.4))
  const light = new THREE.DirectionalLight(0xffffff, 3)
  light.position.set(2, 5, 3)
  scene.add(light)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 30)
  const controls = new OrbitControls(camera, canvas)
  controls.enabled = false
  controls.enablePan = false
  controls.minDistance = 2.5
  controls.maxDistance = 5
  controls.minPolarAngle = 0.25
  controls.maxPolarAngle = 1.15
  controls.mouseButtons = { LEFT: null, MIDDLE: null, RIGHT: THREE.MOUSE.ROTATE }
  controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE }
  const group = new THREE.Group()
  scene.add(group)
  const ownedGeometry: THREE.BufferGeometry[] = [], ownedMaterial: THREE.Material[] = [], pageMaterials: THREE.Material[] = []
  const tableGeometry = new THREE.BoxGeometry(2.25, 0.055, 1.9), tableMaterial = new THREE.MeshStandardMaterial({ color: '#d0ddd7', roughness: 0.8 })
  ownedGeometry.push(tableGeometry)
  ownedMaterial.push(tableMaterial)
  const table = new THREE.Mesh(tableGeometry, tableMaterial)
  table.position.y = 0.08
  scene.add(table)
  const overlay = document.createElement('div')
  overlay.id = 'zone-explorer'
  overlay.hidden = true
  overlay.setAttribute('aria-label', '区域器材认识')
  canvas.parentElement!.append(overlay)
  const bar = document.createElement('div')
  bar.className = 'zone-explorer-bar'
  bar.innerHTML = '<strong data-zone-title></strong><span data-zone-count></span><button type="button" data-zone-prev>上一组</button><button type="button" data-zone-next>其余器材</button><button type="button" data-zone-resume>返回当前操作</button>'
  overlay.append(bar)
  const note = document.createElement('p')
  note.className = 'zone-explorer-note'
  note.textContent = '只读模型认识 · 非等比例 · 不表示当前样品状态或仪器读数'
  overlay.append(note)
  const tags = document.createElement('div')
  tags.className = 'zone-explorer-tags'
  overlay.append(tags)
  const info = document.createElement('section')
  info.className = 'zone-explorer-info'
  info.hidden = true
  info.setAttribute('aria-label', '当前器材介绍')
  overlay.append(info)
  let zone: LabZone | null = null, entries: ExplorerSource[] = [], page = 0, selected: string | null = null, spinningUntil = 0, spinStart = 0, pageSize = 4, opener: HTMLElement | null = null
  const displays: Array<{ entry: ExplorerSource; model: THREE.Object3D; label: HTMLButtonElement; bounds: THREE.Box3 }> = []
  let outline: THREE.BoxHelper | null = null
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2()
  const visibleEntries = () => entries.filter(e => !!e.object)
  const fitPageSize = () => innerWidth - (getOverlayInsets()?.left ?? 0) < 650 ? 2 : 4
  function clearPage() {
    if (outline) {
      outline.geometry.dispose()
      ;(outline.material as THREE.Material).dispose()
      outline.removeFromParent()
      outline = null
    }
    group.clear()
    displays.length = 0
    pageMaterials.splice(0).forEach(m => m.dispose())
    tags.replaceChildren()
    info.hidden = true
    selected = null
    spinningUntil = 0
  }
  function layout() {
    if (!zone) return
    clearPage()
    pageSize = fitPageSize()
    const all = visibleEntries(), pages = Math.max(1, Math.ceil(all.length / pageSize))
    page = Math.min(page, pages - 1)
    bar.querySelector('[data-zone-title]')!.textContent = zoneNames[zone] + ' · 器材认识'
    const missing = entries.filter(e => !e.object)
    bar.querySelector('[data-zone-count]')!.textContent = all.length + '件 · 第' + (page + 1) + '/' + pages + '组' + (missing.length ? ' · ' + missing.length + '项见说明' : '')
    ;(bar.querySelector('[data-zone-prev]') as HTMLButtonElement).disabled = page === 0
    ;(bar.querySelector('[data-zone-next]') as HTMLButtonElement).disabled = page === pages - 1
    note.textContent = '只读模型认识 · 非等比例 · 不代表当前样品状态或仪器读数' + (hooks.note?.(zone) || '') + (missing.length ? '。暂无独立模型：' + missing.map(e => e.title).join('、') : '')
    all.slice(page * pageSize, (page + 1) * pageSize).forEach((entry, i) => {
      const copyMaterial = (m: THREE.Material) => {
        const next = m.clone()
        hooks.normalize(m, next)
        next.clippingPlanes = null
        pageMaterials.push(next)
        return next
      }
      // 不复制 userData：真实瓶盖/工具含有归属引用与操作锚点。
      const visualCopy = (source: THREE.Object3D): THREE.Object3D => {
        const next = source instanceof THREE.Mesh ? new THREE.Mesh(source.geometry, Array.isArray(source.material) ? source.material.map(copyMaterial) : copyMaterial(source.material)) : new THREE.Group()
        next.name = source.name
        next.position.copy(source.position)
        next.quaternion.copy(source.quaternion)
        next.scale.copy(source.scale)
        for (const child of source.children) if ((child.visible || child.name) && !child.userData.guidanceOnly && !/liquid|solution|stream|course-number|sample-sticker|meniscus|pour-grain/i.test(child.name)) next.add(visualCopy(child))
        return next
      }
      const model = visualCopy(entry.object!)
      model.position.set(0, 0, 0)
      model.quaternion.identity()
      model.updateMatrixWorld(true)
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3()), scale = 0.55 / Math.max(0.001, size.x, size.y, size.z)
      const holder = new THREE.Group()
      holder.add(model)
      model.scale.multiplyScalar(scale)
      model.updateMatrixWorld(true)
      const scaled = new THREE.Box3().setFromObject(model)
      model.position.sub(scaled.getCenter(new THREE.Vector3()))
      model.position.y += scaled.getSize(new THREE.Vector3()).y / 2
      holder.position.set(pageSize === 2 ? 0 : i % 2 === 0 ? -0.55 : 0.55, 0.13, pageSize === 2 ? -0.48 + i * 0.96 : Math.floor(i / 2) * 0.96 - 0.48)
      group.add(holder)
      holder.updateMatrixWorld(true)
      const label = document.createElement('button')
      label.type = 'button'
      label.className = 'zone-object-label'
      label.dataset.zoneItem = entry.id
      label.textContent = entry.title + (entry.used === false ? ' · 通用认识' : '')
      label.addEventListener('click', () => select(entry.id))
      tags.append(label)
      displays.push({ entry, model: holder, label, bounds: new THREE.Box3().setFromObject(holder) })
    })
    camera.position.set(0, 2.55, 3.05)
    controls.target.set(0, 0.35, 0)
    controls.update()
  }
  function select(id: string) {
    const display = displays.find(d => d.entry.id === id)
    if (!display) return
    if (outline) {
      outline.geometry.dispose()
      ;(outline.material as THREE.Material).dispose()
      outline.removeFromParent()
    }
    for (const d of displays) d.model.rotation.y = 0
    selected = id
    spinningUntil = 0
    outline = new THREE.BoxHelper(display.model, 0x278466)
    scene.add(outline)
    const e = display.entry
    info.replaceChildren()
    info.hidden = false
    const title = document.createElement('h3')
    title.textContent = e.title
    info.append(title)
    for (const [label, text] of [['用途', e.purpose], ['本实验', e.use], ['要点', e.tip]]) {
      const p = document.createElement('p'), b = document.createElement('b')
      b.textContent = label + '：'
      p.append(b, document.createTextNode(text))
      info.append(p)
    }
    const spin = document.createElement('button')
    spin.type = 'button'
    spin.textContent = '转动观察模型'
    spin.addEventListener('click', () => {
      spinStart = performance.now()
      spinningUntil = spinStart + 2400
    })
    info.append(spin)
    const close = document.createElement('button')
    close.type = 'button'
    close.textContent = '收起介绍'
    close.addEventListener('click', () => {
      info.hidden = true
      selected = null
      if (outline) {
        outline.geometry.dispose()
        ;(outline.material as THREE.Material).dispose()
        outline.removeFromParent()
        outline = null
      }
    })
    info.append(close)
    display.label.focus({ preventScroll: true })
  }
  function close(resume = false) {
    if (!zone) return
    zone = null
    overlay.hidden = true
    clearPage()
    controls.enabled = false
    document.body.classList.remove('zone-explorer-active')
    hooks.active(false)
    if (resume) hooks.resume()
    if (opener?.isConnected) opener.focus({ preventScroll: true })
  }
  bar.querySelector('[data-zone-resume]')!.addEventListener('click', () => close(true))
  bar.querySelector('[data-zone-prev]')!.addEventListener('click', () => {
    page--
    layout()
  })
  bar.querySelector('[data-zone-next]')!.addEventListener('click', () => {
    page++
    layout()
  })
  return {
    get active() {
      return zone !== null
    },
    open(value: LabZone) {
      opener = document.activeElement as HTMLElement
      zone = value
      entries = hooks.sources(value)
      page = 0
      overlay.hidden = false
      document.body.classList.add('zone-explorer-active')
      hooks.active(true)
      controls.enabled = true
      layout()
    },
    close,
    pick(x: number, y: number) {
      if (!zone) return
      const r = canvas.getBoundingClientRect()
      mouse.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2)
      ray.setFromCamera(mouse, camera)
      const hit = ray.intersectObjects(displays.map(d => d.model), true).find(h => h.object.visible)
      if (hit) {
        const display = displays.find(d => {
          let o: THREE.Object3D | null = hit.object
          while (o) {
            if (o === d.model) return true
            o = o.parent
          }
          return false
        })
        if (display) select(display.entry.id)
      }
    },
    render(renderer: THREE.WebGLRenderer) {
      if (!zone) return false
      if (fitPageSize() !== pageSize) layout()
      const width = canvas.clientWidth, height = Math.max(1, canvas.clientHeight), insets = getOverlayInsets()
      if (insets) {
        const top = bar.getBoundingClientRect().bottom + 8, bottom = note.getBoundingClientRect().top - 8
        camera.zoom = THREE.MathUtils.clamp((bottom - top) / Math.max(1, height - 90), 0.5, 1)
        camera.setViewOffset(width, height, -insets.left / 2, (height - top - bottom) / 2, width, height)
      } else {
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
      controls.update()
      const r = canvas.getBoundingClientRect(), now = performance.now()
      for (const d of displays) {
        if (d.entry.id === selected && spinningUntil > now) d.model.rotation.y = (now - spinStart) / 2400 * Math.PI * 2
        else if (d.entry.id === selected && spinningUntil) {
          d.model.rotation.y = 0
          spinningUntil = 0
        }
        d.model.updateMatrixWorld(true)
        d.bounds.setFromObject(d.model)
        const anchor = d.bounds.getCenter(new THREE.Vector3())
        anchor.y = d.bounds.max.y + 0.055
        anchor.project(camera)
        d.label.style.left = r.left + (anchor.x + 1) * r.width / 2 + 'px'
        d.label.style.top = r.top + (1 - anchor.y) * r.height / 2 + 'px'
        d.label.hidden = anchor.z > 1 || Math.abs(anchor.x) > 1 || Math.abs(anchor.y) > 1
        d.label.setAttribute('aria-pressed', String(d.entry.id === selected))
      }
      if (outline) outline.update()
      const selectedDisplay = displays.find(d => d.entry.id === selected)
      if (selectedDisplay && !info.hidden) {
        const b = selectedDisplay.label.getBoundingClientRect(), w = Math.min(300, innerWidth - 24)
        const left = insets?.left ?? 12, top = insets ? bar.getBoundingClientRect().bottom + 8 : 110
        const bottom = insets?.bottom ?? 48
        info.style.width = w + 'px'
        info.style.left = THREE.MathUtils.clamp(b.left + b.width / 2 + 20, left, innerWidth - w - 12) + 'px'
        info.style.top = THREE.MathUtils.clamp(b.bottom + 12, top, innerHeight - info.offsetHeight - bottom) + 'px'
      }
      renderer.render(scene, camera)
      return true
    },
    diagnostics() {
      return {
        active: !!zone, zone, page: page + 1, pageSize,
        inventory: entries.map(({ object, ...e }) => ({ ...e, model: !!object })),
        displayed: displays.map(d => ({
          id: d.entry.id,
          screen: (() => {
            const p = d.bounds.getCenter(new THREE.Vector3()).project(camera), r = canvas.getBoundingClientRect()
            return { x: r.left + (p.x + 1) * r.width / 2, y: r.top + (1 - p.y) * r.height / 2 }
          })(),
          bounds: { min: d.bounds.min.toArray(), max: d.bounds.max.toArray() }
        })),
        selected,
        camera: camera.position.toArray(),
        cameraInside: displays.some(d => d.bounds.clone().expandByScalar(0.03).containsPoint(camera.position)),
        overlaps: displays.flatMap((d, i) => displays.slice(i + 1).filter(b => d.bounds.intersectsBox(b.bounds)).map(b => [d.entry.id, b.entry.id]))
      }
    },
    dispose() {
      close()
      controls.dispose()
      clearPage()
      ownedGeometry.forEach(g => g.dispose())
      ownedMaterial.forEach(m => m.dispose())
      overlay.remove()
    }
  }
}
