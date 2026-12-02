import fs from 'node:fs/promises'
import path from 'node:path'
export function stageBrowser(browser){
 const original=browser.newPage.bind(browser),base=path.resolve('dist')
 browser.newPage=async options=>{
  const page=await original(options)
  await page.route('http://127.0.0.1:5177/**',async route=>{
   const pathname=decodeURIComponent(new URL(route.request().url()).pathname)
   const target=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname))
   if(!target.startsWith(base+path.sep))return route.fulfill({status:403,body:'Outside staged build'})
   try{const body=await fs.readFile(target),ext=path.extname(target)
    const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary'}
    await route.fulfill({status:200,body,contentType:mime[ext]||'application/octet-stream'})
   }catch{await route.fulfill({status:404,body:'Staged file not found'})}
  })
  return page
 }
}
