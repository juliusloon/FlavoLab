import { Easing, Group, Tween } from '@tweenjs/tween.js'
// Private visual tween group. It never advances or writes an experiment clock.
export function createLiquidTween(durationMs=420){
  const group=new Group(),state={fraction:0}
  let time=0,target=0,tween:Tween<{fraction:number}>|null=null,known=false,disposed=false
  function setTarget(value:number|null,snap=false):void{
    if(disposed)return
    const nextKnown=value!==null&&Number.isFinite(value)
    const next=nextKnown?Math.max(0,Math.min(1,value!)):0
    if(!nextKnown){tween?.stop();tween=null;known=false;return}
    if(snap||!known){tween?.stop();tween=null;state.fraction=next;target=next;known=true;return}
    known=true
    if(next===target)return
    target=next;tween?.stop()
    tween=new Tween(state,group).to({fraction:target},durationMs).easing(Easing.Cubic.InOut).start(time)
  }
  return{setTarget,
    update(deltaSeconds:number){if(!disposed&&Number.isFinite(deltaSeconds)&&deltaSeconds>=0){time+=Math.min(deltaSeconds,.1)*1000;group.update(time)}},
    getSnapshot:()=>({fraction:state.fraction,target,known,playing:tween?.isPlaying()??false}),
    dispose(){if(disposed)return;disposed=true;tween?.stop();group.removeAll();tween=null},
  }
}
