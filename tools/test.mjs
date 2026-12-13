import { build } from 'esbuild'
import { mkdir } from 'node:fs/promises'
await mkdir('.scratch', { recursive: true })
for (const name of ['balance', 'crew', 'patrol'].includes(process.argv[2])
  ? [process.argv[2]]
  : ['check', 'arena', 'motion', 'pc', 'touch']) {
  await build({
    entryPoints: ['tests/' + name + '.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    outfile: '.scratch/' + name + '.mjs',
  })
  await import('../.scratch/' + name + '.mjs')
}
