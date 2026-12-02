// 一键发布 3D 实验台：构建 dist-immersive-v2，写入 manifest，打包到 /tmp/lab3d-publish/
// Vue 侧的日常构建从本项目根目录执行 python scripts/build_lab3d.py。
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'dist-immersive-v2')
const now = new Date()
const pad = n => String(n).padStart(2, '0')
const version = `v${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`

execFileSync('npx', ['tsc'], { cwd: root, stdio: 'inherit' })
execFileSync('npx', ['vite', 'build', '--outDir', 'dist-immersive-v2'], { cwd: root, stdio: 'inherit' })

const manifest = { version, builtAt: now.toISOString(), messageVersion: 2, routes: ['R1', 'R2', 'R3'], entry: 'index.html' }
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2))

const publishDir = '/tmp/lab3d-publish'
fs.mkdirSync(publishDir, { recursive: true })
const tarball = path.join(publishDir, `lab3d-${version}.tar.gz`)
fs.rmSync(tarball, { force: true })
execFileSync('tar', ['-czf', tarball, '-C', outDir, '.'], { stdio: 'inherit' })
fs.chmodSync(tarball, 0o644)
const latest = path.join(publishDir, 'latest.json')
fs.writeFileSync(latest, JSON.stringify({ version, tarball }, null, 2))
fs.chmodSync(latest, 0o644)
console.log(`published ${version} -> ${tarball}`)
