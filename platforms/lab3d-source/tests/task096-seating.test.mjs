import test from 'node:test'
import assert from 'node:assert/strict'
import {microRack,largeRack} from '../src/student/rackSeating.ts'
import {vesselProfile,radiusAtHeight} from '../src/scene/vesselGeometry.ts'
for(const [name,rack]of [['micro',microRack],['large',largeRack]])test(name+' shell, including rim and wall, clears the full plate thickness',()=>{
 const profile=vesselProfile('tube',rack.tubeRadius,rack.tubeHeight),wall=Math.max(.00015,rack.tubeRadius*.045)
 for(let i=0;i<=100;i++){
  const y=rack.plateY+i/100*rack.plateThickness-rack.bottomY
  assert(radiusAtHeight(profile,y+wall*.5)+wall<rack.holeRadius,name+' shell intersects plate at '+y)
 }
})
test('the former active sample radius fails and the matched active/passive shell clears both plates',()=>{
 for(const radius of [.011,.009]){
  const profile=vesselProfile('tube',radius,.055),wall=radius*.045
  const fits=[.020,.040].every(plate=>Array.from({length:51},(_,i)=>plate+.008*i/50-.009).every(y=>radiusAtHeight(profile,y+wall*.5)+wall<.010))
  assert.equal(fits,radius===.009)
 }
})
