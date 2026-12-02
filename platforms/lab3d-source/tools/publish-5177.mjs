
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const source=path.resolve(import.meta.dirname,'..')
const live='/home/lyw/isoquercitrin-lab/dist-immersive-v2'
const backupDir='/home/lyw/5177-publish-backups'
const timestamp=new Date().toISOString()
const stamp=timestamp.replace(/[:.]/g,'-')
const backup=path.join(backupDir,'5177-'+stamp+'.tgz')
execFileSync('npm',['run','build'],{cwd:source,stdio:'inherit'})
fs.mkdirSync(backupDir,{recursive:true})
execFileSync('tar',['--exclude=course-preview','-czf',backup,'-C',live,'.'],{stdio:'inherit'})
fs.cpSync(path.join(source,'dist'),live,{recursive:true})
// Historical preview bookmarks remain usable but cannot display a second copy.
const redirects=path.join(live,'course-preview')
fs.mkdirSync(redirects,{recursive:true})
for(const page of ['index','design','results']){
 const target=page==='index'?'/index.html':'/'+page+'.html'
 const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>进入实验室</title><script>location.replace('+JSON.stringify(target)+'+location.search+location.hash)</script><p>正在进入最新实验室… <a href="/">进入实验室</a></p></html>\n'
 fs.writeFileSync(path.join(redirects,page+'.html'),html)
}
const release={entry:'http://10.70.160.64:5177/',publishedAt:timestamp,catalogVersion:JSON.parse(fs.readFileSync(path.join(live,'course-catalog.json'),'utf8')).catalogVersion}
fs.writeFileSync(path.join(live,'release.json'),JSON.stringify(release,null,2)+'\n')
console.log('Published current laboratory: '+release.entry)
console.log('Rollback backup: '+backup)
