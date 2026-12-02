import './student/style.css'
import { mountStudentLab } from './student/app.ts'

const query=new URLSearchParams(location.search)
if(!query.has('embed')&&!query.has('inspect')){
  query.delete('practice')
  const search=query.toString()
  location.replace('./design.html'+(search?'?'+search:''))
}else{
  const application=mountStudentLab()
  if(import.meta.hot)import.meta.hot.dispose(()=>application.dispose())
}

declare global {
  interface Window { labDebug?: unknown }
}
