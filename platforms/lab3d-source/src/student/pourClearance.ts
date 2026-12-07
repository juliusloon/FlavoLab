import * as THREE from 'three'
import { pdPourPivot, pdFlaskMouth, pdPourPose } from './wetCatalystStation.ts'
/** 包络整个角度扫掠，而非仅中心采样。区间任一端
 * 的最近角距离至多为 maxSpeed*dt/2。半径 r 处的点至多移动 r*angle。
 * 包围盒额外含 2 mm 间隙。 */
export function pdPourSweeps(localShape: THREE.Box3, frame: THREE.Matrix4, segments = 96, pivot = pdPourPivot, mouth = pdFlaskMouth): THREE.Box3[] {
  const corners: THREE.Vector3[] = []
  for (const x of [localShape.min.x, localShape.max.x]) for (const y of [localShape.min.y, localShape.max.y]) for (const z of [localShape.min.z, localShape.max.z]) corners.push(new THREE.Vector3(x, y, z))
  const radius = Math.max(...corners.map(p => p.distanceTo(new THREE.Vector3(0, mouth, 0))))
  const speed = 2.1 * Math.PI, scale = Math.max(...new THREE.Vector3().setFromMatrixScale(frame).toArray())
  const expansion = radius * speed / (segments * 2) * scale + 0.002
  const at = (t: number) => {
    const pose = pdPourPose(t, pivot, mouth)
    return corners.map(p => p.clone().applyQuaternion(pose.quaternion).add(pose.position).applyMatrix4(frame))
  }
  return Array.from({ length: segments }, (_, i) => new THREE.Box3().setFromPoints([...at(i / segments), ...at((i + 1) / segments)]).expandByScalar(expansion))
}
