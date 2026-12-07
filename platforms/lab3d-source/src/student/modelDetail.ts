import * as THREE from 'three'
import type { ModelBuilder } from '../scene/modelPrimitives.ts'

/** 加工细节贴合功能几何；绝不额外生成第二层交互外壳。 */
export function refineBenchModels(b: ModelBuilder, m: Record<string, any>) {
  const a = b.assets
  const metal = a.metal(0xaab6bf), white = a.plastic(0xe1e6e9), blue = a.plastic(0x486c90), rubber = b.rubber()
  const box = (p: THREE.Object3D, n: string, w: number, h: number, d: number, x: number, y: number, z: number, mat = metal) => {
    const o = b.box(n, w, h, d, x, y, z, mat)
    p.add(o)
    return o
  }
  const ring = (p: THREE.Object3D, n: string, r: number, t: number, y: number, mat = metal) => {
    const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 48), mat)
    o.name = n
    o.rotation.x = Math.PI / 2
    o.position.y = y
    p.add(o)
    return o
  }
  const cylinder = (p: THREE.Object3D, n: string, r: number, h: number, x: number, y: number, z: number, mat = metal) => {
    const o = b.cylinder(n, r, h, mat, 48)
    o.position.set(x, y, z)
    p.add(o)
    return o
  }
  // 机加工金属块：带底部的深孔，置于中空壳体内。
  const mixer = m.r1
  mixer.shell.getObjectByName('R1_incubator_case')?.removeFromParent()
  box(mixer.shell, 'mixer-left', 0.018, 0.115, 0.24, -0.146, 0.0575, 0, white)
  box(mixer.shell, 'mixer-right', 0.018, 0.115, 0.24, 0.146, 0.0575, 0, white)
  box(mixer.shell, 'mixer-front', 0.275, 0.115, 0.018, 0, 0.0575, 0.111, white)
  box(mixer.shell, 'mixer-back', 0.275, 0.115, 0.018, 0, 0.0575, -0.111, white)
  mixer.tray.getObjectByName('R1_incubator_bored_plate')?.removeFromParent()
  mixer.tray.getObjectByName('R1_incubator_well_bases')?.removeFromParent()
  const holes = [-0.075, 0, 0.075].flatMap(x => [-0.044, 0.044].map(z => ({x, z, radius: 0.008})))
  holes.push({x: 0, z: 0, radius: 0.008})
  const block = b.holePlate('precision-thermal-block', 0.275, 0.195, holes)
  block.scale.z = 4.125
  block.position.y = -0.025
  mixer.tray.add(block)
  box(mixer.tray, 'thermal-well-bottom', 0.275, 0.003, 0.195, 0, -0.029, 0, metal)
  for (const [i, h] of holes.entries()) {
    const rim = ring(mixer.tray, 'chamfered-bore-' + i, 0.0083, 0.0005, 0.0084)
    rim.position.x = h.x
    rim.position.z = h.z
    const number = b.planeLabel(mixer.tray, 'thermal-number-' + i, {title: String(i + 1)}, 0.013, 0.009, new THREE.Vector3(h.x, 0.009, h.z + 0.018))
    number.rotation.x = -Math.PI / 2
  }
  for (const x of [-0.125, 0.125]) {
    for (const z of [-0.085, 0.085]) cylinder(mixer.shell, 'rubber-foot', 0.012, 0.008, x, 0.002, z, rubber)
  }
  box(mixer.shell, 'block-release-lever', 0.038, 0.013, 0.018, 0, 0.11, 0.13, blue)
  // 实体针筒与鲁尔接头，附带活塞密封。
  const filter = m.filter
  const syringe = m.syringe as THREE.Mesh
  syringe.geometry = new THREE.CylinderGeometry(0.009, 0.009, 0.12, 48, 1, true)
  ring(syringe, 'barrel-mouth', 0.009, 0.0007, 0.06, a.readableShell('polypropylene'))
  box(filter, 'finger-flange', 0.040, 0.003, 0.017, 0, 0.210, 0, white)
  for (let i = 0; i < 11; i++) {
    box(filter, 'syringe-graduation-' + i, i % 5 === 0 ? 0.010 : 0.006, 0.0006, 0.0007, 0.001, 0.105 + i * 0.009, 0.009, blue)
  }
  const nozzle = cylinder(filter, 'luer-barrel-nozzle', 0.0038, 0.012, 0, 0.092, 0, white)
  nozzle.geometry = new THREE.CylinderGeometry(0.0038, 0.0038, 0.012, 32, 1, true)
  // 出液口随每个一次性滤器移动，安装时不会撞到固定出口。
  ring(m.filterDisk, 'filter-weld-seam', 0.0132, 0.0007, 0, white)
  const seal = cylinder(m.piston, 'piston-rubber-seal', 0.0078, 0.006, 0, -0.14, 0, rubber)
  seal.userData.guidanceOnly = true
  box(m.piston, 'piston-cross-rib', 0.009, 0.13, 0.002, 0, -0.07, 0, white)
  box(m.piston, 'piston-thumb-rest', 0.031, 0.003, 0.019, 0, 0.004, 0, white)
  const collar = ring(filter, 'syringe-clamp', 0.0105, 0.002, 0.19, blue)
  box(filter, 'clamp-screw', 0.012, 0.009, 0.012, -0.027, 0.19, 0.012, blue)
  collar.userData.guidanceOnly = true
  // 在用固定仪器的控件、把手、密封与检修缝。
  for (const [name, obj] of [['waterbath', m.r2], ['shaker', m.shaker.root], ['hplc', m.hplc], ['quench', m.quench]] as const) {
    for (const x of [-0.12, 0.12]) {
      for (const z of [-0.09, 0.09]) cylinder(obj, name + '-level-foot', 0.012, 0.008, x, 0.004, z, rubber)
    }
  }
  for (const x of [-0.145, 0.145]) box(m.r2, 'bath-lifting-handle', 0.009, 0.035, 0.055, x, 0.15, 0, blue)
  for (const x of [-0.207, 0.207]) box(m.shaker.shell, 'door-gasket', 0.005, 0.28, 0.006, x, 0.22, 0.205, rubber)
  box(m.shaker.shell, 'door-top-gasket', 0.42, 0.005, 0.006, 0, 0.36, 0.205, rubber)
  for (let i = 0; i < 2; i++) {
    box(m.hplc, 'module-seam', 0.35, 0.002, 0.003, 0, 0.195 + i * 0.12, 0.162, rubber)
    box(m.hplc, 'module-door', 0.20, 0.068, 0.003, 0.045, 0.245 + i * 0.12, 0.163, white)
    box(m.hplc, 'module-handle', 0.027, 0.006, 0.010, 0.115, 0.245 + i * 0.12, 0.17, blue)
    for (let j = 0; j < 9; j++) box(m.hplc, 'vent-slot', 0.013, 0.002, 0.002, -0.13 + j * 0.033, 0.282 + i * 0.12, 0.163, rubber)
  }
  box(m.hplc, 'drawer-rail-left', 0.006, 0.006, 0.29, -0.15, 0.025, 0.01, metal)
  box(m.hplc, 'drawer-rail-right', 0.006, 0.006, 0.29, 0.15, 0.025, 0.01, metal)
  for (const x of [-0.027, 0.027]) box(m.vortex, 'vortex-foot', 0.025, 0.008, 0.025, x, 0.002, 0.04, rubber)
  // 中空保温冰盒让插入的管体处于真实腔体内。
  m.common.ice.getObjectByName('ice_box_body')?.removeFromParent()
  box(m.common.ice, 'ice-box-bottom', 0.30, 0.008, 0.22, 0, 0.004, 0, white)
  for (const x of [-0.143, 0.143]) box(m.common.ice, 'ice-insulated-wall', 0.014, 0.055, 0.22, x, 0.0275, 0, blue)
  for (const z of [-0.103, 0.103]) box(m.common.ice, 'ice-insulated-end', 0.272, 0.055, 0.014, 0, 0.0275, z, blue)
  // 枪头盒是真实开孔，而非实心板上的印刷圆环。
  m.common.tips.getObjectByName('tip_box_socket_tray')?.removeFromParent()
  const tipHoles = Array.from({length: 24}, (_, i) => ({x: -0.09 + (i % 6) * 0.036, z: -0.05 + Math.floor(i / 6) * 0.033, radius: 0.0052}))
  const tipPlate = b.holePlate('tip-tray-real-bores', 0.24, 0.16, tipHoles)
  tipPlate.position.y = 0.055
  m.common.tips.add(tipPlate)
}
