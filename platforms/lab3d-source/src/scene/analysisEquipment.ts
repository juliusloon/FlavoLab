import * as THREE from 'three'
import type { RouteMode } from '../lab/types.ts'
import { hplcPhaseLabels } from './workstationPlan.ts'
import type { ModelBuilder } from './modelPrimitives.ts'

export function createAnalysisEquipment(b:ModelBuilder,parent:THREE.Object3D,sampleRack?:THREE.Group){
  const {assets,group,box,planeLabel,mark}=b
  const root=group('analysis_group',parent);root.position.set(2.5,0,0)
  // HPLC 落地放置；旁边的样品/前处理台保持独立。
  root.add(box('analysis_tabletop',1.15,0.055,0.75,0.52,0.7475,0,assets.plastic(0x334955)))
  for(const x of[0.02,1.02])for(const z of[-0.30,0.30])root.add(box('analysis_leg',0.035,0.72,0.035,x,0.36,z))
  const hplc=group('HPLC_machine',root);hplc.position.set(-0.40,0,-0.02)
  hplc.add(box('HPLC_plinth',0.57,0.075,0.43,0,0.0375,0,assets.plastic(0x263c46)))
  hplc.add(box('HPLC_body',0.55,1.07,0.40,0,0.61,0,assets.metal(0xc2cdd3)))
  for(let i=0;i<4;i++){
    hplc.add(box('HPLC_module_'+i,0.518,0.218,0.009,0,0.21+i*0.227,0.205,assets.plastic(0xc2cdd3)))
    hplc.add(box('HPLC_module_seam_'+i,0.47,0.003,0.002,0,0.10+i*0.227,0.211,assets.plastic(0x536e6b),false))
  }
  hplc.add(box('HPLC_observation_window',0.43,0.18,0.006,0,0.89,0.214,assets.plastic(0x253d45),false))
  planeLabel(hplc,'HPLC_screen',{title:'HPLC',subtitle:'等待样品数据',footer:'按方法与样品编号核对',dark:true},0.34,0.115,new THREE.Vector3(0,0.89,0.219))
  const valve=b.cylinder('HPLC_injection_valve',0.028,0.015,assets.metal(0x637e84),32);valve.rotation.x=Math.PI/2;valve.position.set(0.16,0.46,0.223);hplc.add(valve)
  hplc.add(box('HPLC_valve_handle',0.009,0.05,0.012,0.16,0.46,0.245,assets.plastic(0x344d53)))
  hplc.add(box('HPLC_door_handle',0.012,0.15,0.018,0.23,0.65,0.225,assets.metal()))
  const tray=group('HPLC_solvent_tray',hplc);tray.position.y=1.15
  tray.add(box('solvent_tray_base',0.57,0.012,0.42,0,0.006,0,assets.plastic(0xc6d0cd)))
  for(const x of[-0.279,0.279])tray.add(box('solvent_tray_side',0.012,0.038,0.42,x,0.025,0,assets.plastic(0xc6d0cd)))
  const bottleTitles=['A 甲醇','B 蒸馏水']
  const bottles=bottleTitles.map((title,i)=>{
    const bottle=b.vessel('HPLC_solvent_bottle_'+(i+1),'bottle',0.034,0.14,title,true,{capColor:0x3b6771})
    bottle.group.position.set(-0.10+i*0.20,0.013,-0.03);tray.add(bottle.group)
    const start=new THREE.Vector3(-0.10+i*0.20,1.15+0.013+0.14*1.085,-0.03),end=new THREE.Vector3(-0.23+i*0.018,0.96-i*0.16,0.216)
    hplc.add(b.pipe('HPLC_PTFE_line_'+i,new THREE.CubicBezierCurve3(start,new THREE.Vector3(start.x,1.39,0.10),new THREE.Vector3(-0.29,1.29-i*0.09,0.25),end),0.0007,assets.plastic(0xf1eee2),20))
    bottle.group.userData.businessBinding='method_solvent_unassigned';return bottle.group
  })
  const injectionTray=group('HPLC_injection_tray',hplc);injectionTray.position.set(0,0.32,0.28)
  injectionTray.add(box('HPLC_injection_tray_base',0.22,0.012,0.12,0,0.006,0,assets.plastic(0xb4ccc0)))
  mark(hplc,'HPLC液相色谱仪');hplc.userData.sampleBinding='sample_id_only'
  const vials=sampleRack??group('sample_rack')
  if(!sampleRack){
    vials.add(box('sample_rack_base',0.24,0.02,0.18,0,0.01,0,assets.plastic(0xb4c9bf)))
    const plate=b.holePlate('sample_rack_bores',0.25,0.19,[-0.075,0,0.075].flatMap(x=>[-0.045,0.045].map(z=>({x,z,radius:0.011}))))
    plate.position.y=0.04;vials.add(plate)
  }
  root.add(vials);vials.position.set(0.20,0.775,0.21);mark(vials,'样品架','sample_rack')
  const prep=group('sample_preparation_station',root);prep.position.set(0.83,0.775,-0.18)
  prep.add(box('lyophilizer_base',0.26,0.10,0.26,0,0.05,0,assets.metal(0xc2cfd1)))
  const chamber=b.vessel('freeze_dry_chamber','bottle',0.080,0.14,'冻干腔',true).group;chamber.position.y=0.10;prep.add(chamber)
  planeLabel(prep,'pretreatment-label',{title:'样品前处理',subtitle:'提取 · 冻干 · 复溶 · 过滤',footer:'参数按实际资料确认'},0.24,0.06,new THREE.Vector3(0,0.047,0.133))
  mark(prep,'样品前处理台','pretreatment')
  const quench=group('methanol_quench_station',root);quench.position.set(0.55,0.775,0.18)
  quench.add(box('methanol_quench_tray',0.24,0.012,0.21,0,0.006,0,assets.plastic(0xc6d6cc)))
  const methanol=b.vessel('sample_quench_methanol','bottle',0.031,0.12,'甲醇：样品终止',true).group
  methanol.position.y=0.012;quench.add(methanol);mark(quench,'甲醇终止台','sample_quench')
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
