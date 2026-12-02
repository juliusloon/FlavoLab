/** Layout changes resize projection only. Refit once at startup and on an actual window resize.
 * Keeping this policy independent of DOM makes notebook/tool reflow unable to reset a student's zoom.
 */
export function createViewportRefitPolicy() {
  let previousWidth:number|null=null,previousHeight:number|null=null
  return (windowWidth:number,windowHeight:number):boolean=>{
    const changed=previousWidth!==windowWidth||previousHeight!==windowHeight
    previousWidth=windowWidth;previousHeight=windowHeight
    return changed
  }
}
