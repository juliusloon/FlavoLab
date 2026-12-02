import { studentInvestigations } from '../src/student/courseSelection.ts'
import { writeFileSync } from 'node:fs'
import { teachingFor } from '../src/student/courseTeaching.ts'
import { catalogVersion, compatibleCatalogVersions, courseRoutes, nextTask, tasks } from '../src/student/courseCatalog.ts'
writeFileSync(new URL('../public/course-catalog.json',import.meta.url),JSON.stringify({catalogVersion,compatibleCatalogVersions,studentInvestigations,routes:courseRoutes,
  tasks:tasks.map(task=>({...task,teaching:task.mode==='explore'?teachingFor(task.id):null,groups:task.groups.map(({plan,readings,...group})=>({...group,
    nextTask:nextTask(task.id,group.id),readings:readings.map(({metric,label,unit,time})=>({metric,label,unit,time}))}))}))},null,2)+'\n')

writeFileSync(new URL('../public/course-supplement.json',import.meta.url),JSON.stringify(tasks.filter(task=>task.mode==='explore').map(task=>({id:task.id,route:task.route,title:task.title,common:task.common,methodId:task.methodId,samplingPlanId:task.samplingPlanId,groups:task.groups})),null,2)+'\n')
