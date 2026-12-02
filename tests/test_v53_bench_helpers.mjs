import fs from 'node:fs';
import {freshRun as currentRun,freshState as currentState} from '../portal/legacy/student/lab-state.js';
const historical=JSON.parse(fs.readFileSync(new URL('./fixtures/task-068-learning.json',import.meta.url),'utf8'));
export function legacyContent(active){return {...active,learning:{...active.learning,steps:historical.steps},intro:{...active.intro,case:{...active.intro.case,...historical.intro.case},chemical_limit:{...active.intro.chemical_limit,...historical.intro.chemical_limit}}};}
export function freshLegacyRun(){const r=currentRun();r.scoringVersion='practice-100-v1';delete r.notebook;return r;}
export function freshLegacyState(){const s=currentState();s.current=freshLegacyRun();return s;}
// Shared UI driver for the integrated instrument surface (no state injection).
export const instrument=page=>page.locator('#bench-host');
export async function selectInstrument(page,id){await instrument(page).locator(`#lab-scene [data-object="${id}"]`).first().click();}
export async function instrumentAction(page,name){await instrument(page).locator(`#inspector-content [data-bench-action="${name}"]`).click();}
export async function doseInstrument(page,name,volume=null){await instrumentAction(page,name);const root=instrument(page);await root.locator('.dose-dialog').waitFor();if(volume!==null)await root.locator('#transfer-volume').fill(String(volume));await root.locator('[data-dose-confirm]').click();await page.waitForFunction(()=>!document.querySelector('#bench-host #lab-scene').hasAttribute('aria-busy'));}
export async function assembleInstrument(page,route){await instrument(page).locator('#locate-next').click();await instrumentAction(page,'take');await doseInstrument(page,'batch-base');if(route!=='R3')await doseInstrument(page,'batch-catalyst',route==='R2'?200:null);}
export async function configureInstrument(page){await selectInstrument(page,'reactor');await instrument(page).locator('#fill-device-reference').click();await instrumentAction(page,'configure');}
export async function completeInstrument(page,route){
 await selectInstrument(page,'reactor');await instrumentAction(page,'move');await instrumentAction(page,'start');await instrumentAction(page,'finish');await instrumentAction(page,'take');
 if(route==='R1'){await doseInstrument(page,'dose',400);await selectInstrument(page,'rack');await instrumentAction(page,'rack');await instrumentAction(page,'send');}
 else if(route==='R2'){
  await instrumentAction(page,'select-reactor');await instrumentAction(page,'processing-place');await instrument(page).locator('#heat-temp').fill('100');await instrument(page).locator('#heat-duration').fill('30');
  for(const a of ['heat-start','heat-finish','cool-start','cool-finish','prep-place','extract','select-dryer','dry-load','dry-next','dry-next','dry-next','dry-next','prep-place','select-resolvent'])await instrumentAction(page,a);
  await doseInstrument(page,'dose');await selectInstrument(page,'filtration');await instrumentAction(page,'filter');await page.waitForFunction(()=>!document.querySelector('#bench-host #lab-scene').hasAttribute('aria-busy'));await instrumentAction(page,'rack');await instrumentAction(page,'send');
 }else{
  await doseInstrument(page,'batch-feed');await selectInstrument(page,'reactor');await instrumentAction(page,'move');await configureInstrument(page);for(const a of ['start','finish','take','prepare','rack','send'])await instrumentAction(page,a);
 }
 await instrumentAction(page,'inspect');
}
export async function openBenchPlan(page){await instrument(page).locator('[data-panel=plan]').click();}
