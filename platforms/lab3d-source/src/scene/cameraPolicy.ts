export type CameraMode='overview'|'step_locked'|'inspect'|'free'|'transfer_follow'
export interface CameraRequest {
 reason:'step-enter'|'inspect'|'user-return'|'transport'|'resize'
 mode:CameraMode
 entityIds:string[]
 contextKey:string
}
