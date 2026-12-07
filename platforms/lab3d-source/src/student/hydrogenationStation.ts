import * as THREE from 'three'
import type { Physical } from './direct.ts'
/** 教学气路歧管；几何遵循双口气球装置。
 * 来源：https://rtong.people.ust.hk/Hydrogenation.pdf pp.1–2。
 * 不表示耐压容器、实测流量或实验计时。 */
export function createHydrogenationStation() {
  const group = new THREE.Group()
  group.name = 'hydrogenation-teaching-manifold'
  const steel = new THREE.MeshStandardMaterial({ color: 0x8baca4, metalness: 0.45, roughness: 0.4 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x294e49 })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xd5eeea, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
  const blue = new THREE.MeshStandardMaterial({ color: 0x5b91b8 })
  const green = new THREE.MeshStandardMaterial({ color: 0x79a98e })
  const slurry = new THREE.MeshStandardMaterial({ color: 0x354641 })
  const textures: THREE.Texture[] = [], labelMaterials: THREE.Material[] = []
  const geometries: THREE.BufferGeometry[] = [], parts: Array<{ id: string; object: THREE.Object3D; label: string }> = []
  const mesh = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, at: number[], owner: THREE.Object3D = group) => {
    geometries.push(geo)
    const o = new THREE.Mesh(geo, mat)
    o.name = name
    o.position.fromArray(at)
    owner.add(o)
    return o
  }
  const valve = (id: string, label: string, at: number[], mat: THREE.Material) => {
    const o = mesh('hydrogenation-' + id, new THREE.BoxGeometry(0.025, 0.014, 0.016), mat, at)
    parts.push({ id: 'chem:h2:' + id, object: o, label })
    return o
  }
  const line = (name: string, points: number[][], mat = glass) => mesh(name, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a => new THREE.Vector3(...a))), 32, 0.0022, 8, false), mat, [0, 0, 0])
  function label(text: string, at: number[], width = 0.065) {
    const cv = document.createElement('canvas')
    cv.width = 384
    cv.height = 96
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#f0f1df'
    ctx.fillRect(0, 0, 384, 96)
    ctx.fillStyle = '#244f43'
    ctx.font = 'bold 38px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, 192, 61, 370)
    const texture = new THREE.CanvasTexture(cv)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.push(texture)
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    labelMaterials.push(material)
    const obj = mesh('label-' + text, new THREE.PlaneGeometry(width, 0.017), material, at)
    obj.userData.guidanceOnly = true
    return obj
  }
  // 歧管保持在工作瓶口上方（x=-0.22，z=-0.04，y=0.2315）。
  mesh('gas-manifold-stand', new THREE.BoxGeometry(0.12, 0.008, 0.08), steel, [-0.41, 0.055, -0.10])
  mesh('gas-manifold-support', new THREE.CylinderGeometry(0.003, 0.003, 0.34, 20), steel, [-0.44, 0.225, -0.10])
  const adapter = new THREE.Group()
  group.add(adapter)
  adapter.position.set(-0.22, 0.2355, -0.04)
  mesh('two-opening-adapter', new THREE.CylinderGeometry(0.010, 0.008, 0.012, 32, 1, true), glass, [0, 0, 0], adapter)
  for (const x of [-0.006, 0.006]) mesh('gas-inlet-neck', new THREE.CylinderGeometry(0.0025, 0.0025, 0.032, 20, 1, true), glass, [x, 0.0205, 0], adapter)
  const seal = valve('seal', '双口气路适配器夹紧杆', [-0.305, 0.260, -0.04], steel)
  const carriage = mesh('gas-adapter-carriage', new THREE.BoxGeometry(0.086, 0.007, 0.014), steel, [-0.265, 0.251, -0.04])
  mesh('gas-carriage-guide', new THREE.CylinderGeometry(0.003, 0.003, 0.22, 20), steel, [-0.31, 0.257, -0.04])
  const clip = mesh('adapter-neck-clamp', new THREE.TorusGeometry(0.011, 0.0018, 10, 32), green, [0, -0.002, 0], adapter)
  clip.rotation.x = Math.PI / 2
  const balloon = mesh('isolatable-hydrogen-balloon', new THREE.SphereGeometry(0.045, 32, 20), blue, [-0.39, 0.39, -0.06])
  balloon.scale.y = 1.22
  const hydrogen = valve('hydrogen', '氢气气球隔离阀', [-0.39, 0.29, -0.015], blue)
  const inert = valve('inert', '惰性气体支路阀', [-0.10, 0.29, -0.015], green)
  line('balloon-to-isolation-valve', [[-0.39, 0.334, -0.06], [-0.39, 0.31, -0.04], [-0.39, 0.29, -0.015]])
  const hLine = line('closed-hydrogen-manifold', [[-0.39, 0.29, -0.015], [-0.31, 0.30, -0.07], [-0.226, 0.362, -0.04]])
  const nLine = line('inert-supply-manifold', [[-0.10, 0.29, -0.015], [-0.15, 0.31, 0], [-0.214, 0.362, -0.04]])
  mesh('inert-line-source', new THREE.CylinderGeometry(0.016, 0.016, 0.060, 24), green, [-0.10, 0.36, -0.06])
  line('inert-source-to-valve', [[-0.10, 0.33, -0.06], [-0.10, 0.31, -0.04], [-0.10, 0.29, -0.015]])
  const purge = valve('purge', '真空／气源三通切换阀', [-0.02, 0.235, 0.025], steel)
  line('purge-branch', [[-0.31, 0.30, -0.07], [-0.28, 0.30, 0.01], [-0.02, 0.235, 0.025]])
  line('purge-utility-line', [[-0.02, 0.235, 0.025], [0.04, 0.23, -0.08], [0.04, 0.28, -0.27]])
  mesh('shared-vacuum-port', new THREE.CylinderGeometry(0.009, 0.009, 0.012, 20), steel, [0.04, 0.28, -0.27])
  mesh('wet-catalyst-reservoir', new THREE.CylinderGeometry(0.014, 0.014, 0.06, 32, 1, true), glass, [0.12, 0.09, -0.04])
  valve('catalyst', '预润湿催化剂浆料加入器', [0.12, 0.13, 0.01], slurry)
  const wetSolid = mesh('wet-catalyst-slurry', new THREE.CylinderGeometry(0.012, 0.012, 0.024, 32), slurry, [0.12, 0.073, -0.04])
  const catalystLine = line('wet-catalyst-addition-line', [[0.12, 0.08, -0.04], [0.08, 0.30, -0.04], [-0.214, 0.272, -0.04]], glass)
  const addition = mesh('slurry-flow', new THREE.SphereGeometry(0.0025, 12, 8), slurry, [0, 0, 0])
  addition.visible = false
  const motor = valve('stir', '氢解搅拌启停键', [-0.28, 0.085, 0.077], dark)
  label('H₂ 隔离阀', [-0.39, 0.315, 0.015])
  label('N₂ / Ar', [-0.10, 0.315, 0.015])
  label('真空／气源', [-0.02, 0.259, 0.047])
  label('湿 Pd(OH)₂/C', [0.12, 0.11, -0.024], 0.077)
  mesh('gas-manifold-crossbar', new THREE.BoxGeometry(0.35, 0.005, 0.008), steel, [-0.265, 0.289, -0.029])
  for (const x of [-0.39, -0.10]) mesh('valve-support-bracket', new THREE.BoxGeometry(0.008, 0.016, 0.014), steel, [x, 0.288, -0.025])
  let lift = 0.09, fromLift = 0.09, toLift = 0.09, liftStart = 0, lastSealed = false, lastTubeHeight = -1
  function update(p: Physical, visible: boolean) {
    group.visible = visible
    if (!visible) return
    const f = p.fields, pending = p.pending?.source, phase = 1 - THREE.MathUtils.clamp((p.busyUntil - Date.now()) / 2500, 0, 1)
    const sealed = !!f['h2:sealed']
    if (sealed !== lastSealed) {
      fromLift = lift
      toLift = sealed ? 0 : 0.09
      liftStart = performance.now()
      lastSealed = sealed
    }
    const t = Math.min(1, (performance.now() - liftStart) / 400)
    lift = fromLift + (toLift - fromLift) * (t * t * (3 - 2 * t))
    adapter.position.y = 0.2355 + lift
    adapter.visible = true
    carriage.position.y = 0.251 + lift
    seal.position.y = 0.260 + lift
    seal.rotation.z = sealed ? 0 : Math.PI / 2
    const tubeHeight = Math.round(lift * 10000)
    if (tubeHeight !== lastTubeHeight) {
      lastTubeHeight = tubeHeight
      for (const [tube, points] of [[hLine, [[-0.39, 0.29, -0.015], [-0.31, 0.30, -0.07], [-0.226, 0.272 + lift, -0.04]]], [nLine, [[-0.10, 0.29, -0.015], [-0.15, 0.31, 0], [-0.214, 0.272 + lift, -0.04]]]] as Array<[THREE.Mesh, number[][]]>) {
        tube.geometry.dispose()
        const stale = geometries.indexOf(tube.geometry)
        if (stale >= 0) geometries.splice(stale, 1)
        tube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a => new THREE.Vector3(...a))), 32, 0.0022, 8, false)
        geometries.push(tube.geometry)
      }
    }
    const evacuating = pending === 'chem:h2:purge' && phase < 0.5
    hydrogen.rotation.z = (f['h2:hydrogen-on'] || f['h2:hydrogen-connected'] && pending === 'chem:h2:purge' && phase >= 0.5) && !evacuating ? Math.PI / 2 : 0
    inert.rotation.z = f['h2:inert-on'] && !evacuating ? Math.PI / 2 : 0
    purge.rotation.z = pending === 'chem:h2:purge' ? (evacuating ? -Math.PI / 2 : Math.PI / 2) : 0
    wetSolid.scale.y = p.processed['h2:wet-catalyst'] ? 0.1 : pending === 'chem:h2:catalyst' ? 1 - phase : 1
    addition.visible = pending === 'chem:h2:catalyst'
    if (addition.visible) {
      const curve = new THREE.CatmullRomCurve3([[0.12, 0.08, -0.04], [0.08, 0.30, -0.04], [-0.214, 0.272, -0.04]].map(a => new THREE.Vector3(...a)))
      addition.position.copy(curve.getPoint(phase))
    }
    catalystLine.visible = pending === 'chem:h2:catalyst'
    motor.rotation.z = f['h2:stirring'] ? Math.PI / 2 : 0
  }
  return {
    group, parts, update,
    dispose() {
      geometries.forEach(g => g.dispose())
      textures.forEach(t => t.dispose())
      labelMaterials.forEach(m => m.dispose())
      ;[steel, dark, glass, blue, green, slurry].forEach(m => m.dispose())
    }
  }
}
