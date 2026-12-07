import * as THREE from 'three'
/** 结构教学参考：BUCHI R-300（驱动、开放浴、蒸气导管、
 * 冷凝器、接收瓶）。这不是经过尺寸认证的数字孪生。 */
export function createWorkupEquipment() {
  const group = new THREE.Group()
  group.name = 'chemical-workup-bench'
  group.position.set(1.16, 0.05, 0.02)
  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = []
  const metal = new THREE.MeshStandardMaterial({ color: 0xa8beb8, metalness: 0.5, roughness: 0.35 })
  const body = new THREE.MeshStandardMaterial({ color: 0xe0e8e3, roughness: 0.5 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x315c54, roughness: 0.45 })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xc4e6e3, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide })
  const liquid = new THREE.MeshStandardMaterial({ color: 0xd5be70, transparent: true, opacity: 0.7 })
  mats.push(metal, body, dark, glass, liquid)
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent = group) => {
    geos.push(geo)
    const mesh = new THREE.Mesh(geo, mat)
    parent.add(mesh)
    return mesh
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat = body) => {
    const mesh = add(new THREE.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, y, z)
    return mesh
  }
  const cylinder = (r: number, h: number, x: number, y: number, z: number, mat = metal, open = false, parent = group) => {
    const mesh = add(new THREE.CylinderGeometry(r, r, h, 48, 1, open), mat, parent)
    mesh.position.set(x, y, z)
    return mesh
  }
  box(1.02, 0.04, 0.58, 0, -0.02, 0, metal)
  for (const x of [-0.46, 0.46]) for (const z of [-0.23, 0.23]) box(0.03, 0.54, 0.03, x, -0.29, z, metal)
  box(0.18, 0.032, 0.22, 0.20, 0.016, -0.05, body)
  box(0.026, 0.48, 0.04, 0.22, 0.26, -0.10, metal)
  const bath = cylinder(0.105, 0.09, -0.05, 0.045, 0.10, metal, true)
  const water = cylinder(0.097, 0.004, -0.05, 0.060, 0.10, new THREE.MeshStandardMaterial({ color: 0x82b5b9, transparent: true, opacity: 0.5 }))
  mats.push(water.material)
  cylinder(0.105, 0.006, -0.05, 0.003, 0.10, metal)
  const drive = new THREE.Group()
  drive.position.set(0.12, 0.29, 0.10)
  group.add(drive)
  const axis = new THREE.Group()
  axis.rotation.z = -Math.PI / 3
  drive.add(axis)
  const motor = add(new THREE.CylinderGeometry(0.038, 0.038, 0.10, 40), body, axis)
  motor.position.y = 0.025
  const vapor = add(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 24, 1, true), glass, axis)
  vapor.position.y = -0.095
  const evaporator = new THREE.Group()
  evaporator.position.y = -0.20
  axis.add(evaporator)
  add(new THREE.SphereGeometry(0.052, 48, 24), glass, evaporator)
  const neck = add(new THREE.CylinderGeometry(0.010, 0.010, 0.045, 24, 1, true), glass, evaporator)
  neck.position.y = 0.060
  const flaskFill = add(new THREE.SphereGeometry(0.047, 40, 18, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), liquid, evaporator)
  const joint = add(new THREE.TorusGeometry(0.012, 0.002, 8, 24), dark, axis)
  joint.rotation.x = Math.PI / 2
  joint.position.y = -0.145
  // 竖直冷凝器连接蒸气导管，不是孤立的玻璃圆筒。
  cylinder(0.025, 0.20, 0.22, 0.44, 0.10, glass, true)
  cylinder(0.009, 0.20, 0.22, 0.44, 0.10, glass, true)
  const join = add(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 24, 1, true), glass)
  join.rotation.z = Math.PI / 2
  join.position.set(0.17, 0.35, 0.10)
  for (let i = 0; i < 8; i++) {
    const coil = add(new THREE.TorusGeometry(0.018, 0.002, 8, 32), glass)
    coil.rotation.x = Math.PI / 2
    coil.position.set(0.22, 0.365 + i * 0.021, 0.10)
  }
  const outlet = cylinder(0.006, 0.07, 0.22, 0.30, 0.10, glass, true)
  const receiver = add(new THREE.SphereGeometry(0.052, 40, 24), glass)
  receiver.position.set(0.22, 0.215, 0.10)
  const receiverFill = add(new THREE.SphereGeometry(0.046, 32, 16, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), liquid)
  receiverFill.position.copy(receiver.position)
  const receivingClip = add(new THREE.TorusGeometry(0.011, 0.002, 8, 24), dark)
  receivingClip.rotation.x = Math.PI / 2
  receivingClip.position.set(0.22, 0.267, 0.10)
  group.updateMatrixWorld(true)
  for (const mesh of [...group.children].filter(node => node === receiver || node === receiverFill || node === receivingClip || node === outlet || node === join || (node instanceof THREE.Mesh && node.material === glass && node !== bath))) {
    drive.attach(mesh)
  }
  box(0.08, 0.045, 0.065, -0.05, 0.033, 0.235, dark)
  // 重力过滤：开放漏斗，滤茎位于接收瓶口上方。
  const filter = new THREE.Group()
  filter.position.set(-0.33, 0, -0.03)
  group.add(filter)
  const filterFlask = add(new THREE.CylinderGeometry(0.017, 0.045, 0.10, 48, 1, true), glass, filter)
  filterFlask.position.y = 0.052
  const paper = add(new THREE.ConeGeometry(0.032, 0.05, 48, 1, true), body, filter)
  paper.rotation.z = Math.PI
  paper.position.y = 0.157
  const funnel = add(new THREE.ConeGeometry(0.036, 0.055, 48, 1, true), glass, filter)
  funnel.rotation.z = Math.PI
  funnel.position.y = 0.155
  const stem = add(new THREE.CylinderGeometry(0.003, 0.003, 0.049, 20, 1, true), glass, filter)
  stem.position.y = 0.111
  const filtrate = cylinder(0.030, 0.025, 0, 0.021, 0, liquid, false, filter)
  const stream = cylinder(0.0008, 0.045, 0, 0.066, 0, liquid, false, filter)
  stream.visible = false
  let animation: { kind: string; start: number } | null = null, lastEvent = ''
  function update(source: string, eventKey: string, mode?: 'filter' | 'evap') {
    const isFilter = mode === 'filter' || /resin-filter|celite|layers/.test(source), isEvap = mode === 'evap' || /evaporate|concentrate|layers|protect-dry/.test(source)
    group.visible = isFilter || isEvap
    filter.visible = isFilter
    stream.visible = false
    receiverFill.visible = isEvap
    flaskFill.visible = isEvap
    if (group.visible && eventKey !== lastEvent) {
      animation = { kind: isFilter ? 'filter' : 'evap', start: performance.now() }
      lastEvent = eventKey
    }
    if (!animation) return
    const t = Math.min(1, (performance.now() - animation.start) / (mode ? 2500 : 2800))
    if (animation.kind === 'filter') {
      stream.visible = t > 0.15 && t < 0.8
      filtrate.scale.y = Math.max(0.001, t)
      filtrate.position.y = 0.008 + 0.0125 * t
    } else {
      // 过程压缩示意：旋转/下降进行蒸发，随后提升并停机。
      const low = t < 0.15 ? t / 0.15 : t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.15)
      drive.position.y = 0.29 - low * 0.09
      evaporator.rotation.y = t < 0.90 ? t * 12 : 10.8
      flaskFill.scale.setScalar(Math.max(0.12, 1 - t * 0.85))
      receiverFill.scale.setScalar(Math.max(0.1, t))
    }
    if (t === 1) animation = null
  }
  return {
    group, drive, bath, filter, update,
    dispose() {
      geos.forEach(geo => geo.dispose())
      mats.forEach(mat => mat.dispose())
    },
    diagnostics() {
      return { visible: group.visible, filterVisible: filter.visible, running: animation?.kind ?? null, flaskRaised: drive.position.y >= 0.289, source: lastEvent }
    }
  }
}
