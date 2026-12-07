import {mkdir, mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

export async function createBrowserEvidenceDirectory(namespace) {
  const args = process.argv.slice(2)
  let outputRoot

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--output-root' || !args[index + 1] || args[index + 1].startsWith('--')) {
      throw new Error('Usage: node <browser-script.mjs> [--output-root NEW_DIRECTORY]')
    }
    if (outputRoot) throw new Error('--output-root may be specified only once')
    outputRoot = resolve(args[index + 1])
    index += 1
  }

  if (outputRoot) {
    await mkdir(outputRoot)
  } else {
    outputRoot = await mkdtemp(join(tmpdir(), 'flavolab-browser-evidence-'))
  }

  const evidenceDirectory = join(outputRoot, namespace)
  await mkdir(evidenceDirectory)
  console.log(`BROWSER_EVIDENCE_DIR=${evidenceDirectory}`)
  return evidenceDirectory
}
