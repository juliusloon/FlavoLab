import * as THREE from 'three'
import type { RouteMode } from '../lab/types.ts'
import { hplcPhaseLabels } from './workstationPlan.ts'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createAnalysisEquipment(b:ModelBuilder,parent:THREE.Object3D,sampleRack?:THREE.Group){
  const {assets,group,box,planeLabel,mark}=b
  const root=group('analysis_group',parent);root.position.set(2.5,0,0)
  // HPLC stands on the floor; the adjacent sample/preparation table stays separate.
  root.add(box('analysis_tabletop',1.15,.055,.75,.52,.7475,0,assets.plastic(0x334955)))
  for(const x of[.02,1.02])for(const z of[-.30,.30])root.add(box('analysis_leg',.035,.72,.035,x,.36,z))
  const hplc=group('HPLC_machine',root);hplc.position.set(-.40,0,-.02)
  hplc.add(box('HPLC_plinth',.57,.075,.43,0,.0375,0,assets.plastic(0x263c46)))
  hplc.add(box('HPLC_body',.55,1.07,.40,0,.61,0,assets.metal(0xc2cdd3)))
  for(let i=0;i<4;i++){
    hplc.add(box('HPLC_module_'+i,.518,.218,.009,0,.21+i*.227,.205,assets.plastic(0xc2cdd3)))
    hplc.add(box('HPLC_module_seam_'+i,.47,.003,.002,0,.10+i*.227,.211,assets.plastic(0x536e6b),false))
  }
  hplc.add(box('HPLC_observation_window',.43,.18,.006,0,.89,.214,assets.plastic(0x253d45),false))
  planeLabel(hplc,'HPLC_screen',{title:'HPLC',subtitle:'等待样品数据',footer:'按方法与样品编号核对',dark:true},.34,.115,new THREE.Vector3(0,.89,.219))
  const valve=b.cylinder('HPLC_injection_valve',.028,.015,assets.metal(0x637e84),32);valve.rotation.x=Math.PI/2;valve.position.set(.16,.46,.223);hplc.add(valve)
  hplc.add(box('HPLC_valve_handle',.009,.05,.012,.16,.46,.245,assets.plastic(0x344d53)))
  hplc.add(box('HPLC_door_handle',.012,.15,.018,.23,.65,.225,assets.metal()))
  const tray=group('HPLC_solvent_tray',hplc);tray.position.y=1.15
  tray.add(box('solvent_tray_base',.57,.012,.42,0,.006,0,assets.plastic(0xc6d0cd)))
  for(const x of[-.279,.279])tray.add(box('solvent_tray_side',.012,.038,.42,x,.025,0,assets.plastic(0xc6d0cd)))
  const bottleTitles=['A 甲醇','B 蒸馏水']
  const bottles=bottleTitles.map((title,i)=>{
    const bottle=b.vessel('HPLC_solvent_bottle_'+(i+1),'bottle',.034,.14,title,true,{capColor:0x3b6771})
    bottle.group.position.set(-.10+i*.20,.013,-.03);tray.add(bottle.group)
    const start=new THREE.Vector3(-.10+i*.20,1.15+.013+.14*1.085,-.03),end=new THREE.Vector3(-.23+i*.018,.96-i*.16,.216)
    hplc.add(b.pipe('HPLC_PTFE_line_'+i,new THREE.CubicBezierCurve3(start,new THREE.Vector3(start.x,1.39,.10),new THREE.Vector3(-.29,1.29-i*.09,.25),end),.0007,assets.plastic(0xf1eee2),20))
    bottle.group.userData.businessBinding='method_solvent_unassigned';return bottle.group
  })
  const injectionTray=group('HPLC_injection_tray',hplc);injectionTray.position.set(0,.32,.28)
  injectionTray.add(box('HPLC_injection_tray_base',.22,.012,.12,0,.006,0,assets.plastic(0xb4ccc0)))
  mark(hplc,'HPLC液相色谱仪');hplc.userData.sampleBinding='sample_id_only'
  const vials=sampleRack??group('sample_rack')
  if(!sampleRack){
    vials.add(box('sample_rack_base',.24,.02,.18,0,.01,0,assets.plastic(0xb4c9bf)))
    const plate=b.holePlate('sample_rack_bores',.25,.19,[-.075,0,.075].flatMap(x=>[-.045,.045].map(z=>({x,z,radius:.011}))))
    plate.position.y=.04;vials.add(plate)
  }
  root.add(vials);vials.position.set(.20,.775,.21);mark(vials,'样品架','sample_rack')
  const prep=group('sample_preparation_station',root);prep.position.set(.83,.775,-.18)
  prep.add(box('lyophilizer_base',.26,.10,.26,0,.05,0,assets.metal(0xc2cfd1)))
  const chamber=b.vessel('freeze_dry_chamber','bottle',.080,.14,'冻干腔',true).group;chamber.position.y=.10;prep.add(chamber)
  planeLabel(prep,'pretreatment-label',{title:'样品前处理',subtitle:'提取 · 冻干 · 复溶 · 过滤',footer:'参数按实际资料确认'},.24,.06,new THREE.Vector3(0,.047,.133))
  mark(prep,'样品前处理台','pretreatment')
  const quench=group('methanol_quench_station',root);quench.position.set(.55,.775,.18)
  quench.add(box('methanol_quench_tray',.24,.012,.21,0,.006,0,assets.plastic(0xc6d6cc)))
  const methanol=b.vessel('sample_quench_methanol','bottle',.031,.12,'甲醇：样品终止',true).group
  methanol.position.y=.012;quench.add(methanol);mark(quench,'甲醇终止台','sample_quench')
  quench.userData.businessBinding='sample_quench_protocol'
  function updateMode(mode:RouteMode):void{
    prep.visible=mode==='R2_hydrolysis';quench.visible=mode==='R1_standard'
    hplcPhaseLabels(mode).forEach((title,i)=>{
      const label=bottles[i].getObjectByName(bottles[i].name+'_label') as THREE.Mesh
      label.material=assets.labelMaterial({title,subtitle:'本路线文献方法',footer:'使用前核对实际配制资料'})
      bottles[i].userData.label=title;bottles[i].userData.routeMode=mode
    })
  }
  updateMode('R1_standard')
  return{root,hplc,vials,prep,bottles,quench,updateMode,injectionTray}
}
