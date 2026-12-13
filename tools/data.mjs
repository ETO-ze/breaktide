import { build } from 'esbuild'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Export the same typed catalogue to the manual and to the offline QA fixture.
export async function gameData() {
  await mkdir('.scratch', { recursive: true })
  const outfile = resolve('.scratch/game-data.mjs')
  await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd(),
      contents: `
     export * from './src/game/catalog'
     export {sections, controls, ids, displayCode} from './src/platform/bindings'
     export {belts,tools} from './src/game/field'
     export {fresh,equip,settle} from './src/game/profile'
     export {encodeTransfer,decodeTransfer} from './src/game/transfer'
   `,
    },
    platform: 'node',
    target: 'node20',
    bundle: true,
    format: 'esm',
    outfile,
  })
  return import(pathToFileURL(outfile).href)
}
