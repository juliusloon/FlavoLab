import fs from 'node:fs'
import {labRoutes} from '../src/student/routes.ts'
for(const route of labRoutes){
 const path='/tmp/lab-state-'+route.id+'.json'
 if(!fs.existsSync(path))continue
 const data=JSON.parse(fs.readFileSync(path))
 const session=data.sessions?.[route.id]
 if(!session)continue
 const migrate=s=>{const key=s.physical?.key?.split(':')[0],index=route.steps.findIndex(step=>step.id===key);if(index>=0)s.stepIndex=index}
 migrate(session);for(const c of session.checkpoints??[])migrate(c.state)
 fs.writeFileSync(path,JSON.stringify(data))
}
