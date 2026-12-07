import * as THREE from 'three'
import {segmentClear,safeCameraPath} from './cameraSafety.ts'

export type Approach = 'above' | 'below' | 'front' | 'surface'
export type Solid = {box: THREE.Box3; object?: THREE.Object3D}
/** 整体外壳的扫掠平移，带显式的垂直退出/进入段。
 * 容纳夹具仅在各自的垂直落座段豁免碰撞。
 * 自由移动段绝不忽略源仪器或接收仪器。
 */
export function transportPath(
  from: THREE.Vector3,
  to: THREE.Vector3,
  shape: THREE.Box3,
  solids: Solid[],
  report?: (reason: string, blocked: Solid[]) => void,
  entryDirection: Approach = 'above',
  ports: THREE.Vector3[] = [],
  exitDirection: Approach = 'above'
): THREE.Vector3[] | null {
  const min = shape.min.clone().sub(from), max = shape.max.clone().sub(from), margin = 0.002
  const boxes = solids.map(({box}) => new THREE.Box3(box.min.clone().sub(max).addScalar(-margin), box.max.clone().sub(min).addScalar(margin)))
  const atStart = boxes.filter(box => box.containsPoint(from)), atEnd = boxes.filter(box => box.containsPoint(to))
  const approach = (point: THREE.Vector3, containing: THREE.Box3[], direction: Approach) => {
    if (direction === 'front') {
      return new THREE.Vector3(point.x, point.y, Math.max(point.z, ...containing.map(box => box.max.z + 0.004)))
    }
    if (direction === 'below') {
      return new THREE.Vector3(point.x, Math.min(point.y, ...containing.map(box => box.min.y - 0.004)), point.z)
    }
    const lift = direction === 'surface' ? 0.0001 : 0.004
    return new THREE.Vector3(point.x, Math.max(point.y, ...containing.map(box => box.max.y + lift)), point.z)
  }
  const exit = approach(from, atStart, exitDirection), entry = approach(to, atEnd, entryDirection)
  if (!segmentClear(from, exit, boxes.filter(box => !atStart.includes(box)))) {
    report?.(
      'exit-from-' + exit.toArray().join(',') + '-containing-' +
        solids.filter((_, i) => atStart.includes(boxes[i])).map(s => s.object?.name + ':' + s.box.max.y).join(','),
      solids.filter((_, i) => !atStart.includes(boxes[i]) && !segmentClear(from, exit, [boxes[i]]))
    )
    return null
  }
  if (!segmentClear(entry, to, boxes.filter(box => !atEnd.includes(box)))) {
    report?.(
      'entry-from-' + entry.toArray().join(',') + '-containing-' +
        solids.filter((_, i) => atEnd.includes(boxes[i])).map(s => s.object?.name).join(','),
      solids.filter((_, i) => !atEnd.includes(boxes[i]) && !segmentClear(entry, to, [boxes[i]]))
    )
    return null
  }
  const hints = ports.flatMap(p => [...(p.y > 0 ? [p.clone()] : []), new THREE.Vector3(p.x, entry.y, p.z), new THREE.Vector3(p.x, exit.y, p.z)])
  hints.push(new THREE.Vector3(exit.x, Math.max(exit.y, entry.y), exit.z))
  const middle = safeCameraPath(exit, entry, boxes, hints)
  if (!middle) {
    report?.('transit', solids.filter((_, i) => !segmentClear(exit, entry, [boxes[i]])))
    return null
  }
  return [from.clone(), ...middle, to.clone()].filter((point, i, all) => i === 0 || point.distanceToSquared(all[i - 1]) > 1e-12)
}

export function pointOnPath(path: THREE.Vector3[], progress: number): THREE.Vector3 {
  if (progress <= 0) return path[0].clone()
  if (progress >= 1) return path.at(-1)!.clone()
  const lengths = path.slice(1).map((p, i) => p.distanceTo(path[i])), total = lengths.reduce((a, b) => a + b, 0)
  let remaining = THREE.MathUtils.clamp(progress, 0, 1) * total
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i]) return path[i].clone().lerp(path[i + 1], lengths[i] ? remaining / lengths[i] : 1)
    remaining -= lengths[i]
  }
  return path.at(-1)!.clone()
}
