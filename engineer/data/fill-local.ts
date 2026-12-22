import { execFileSync } from 'node:child_process'
import { globSync } from 'node:fs'

/** Puts the files the pipeline prepared into this computer's copy of the storage: npm run files */
const folder = 'pipeline/out'
const files = globSync(`${folder}/**/*.json`)
if (files.length === 0) throw new Error(`Nothing in ${folder}. Run the pipeline first`)
for (const file of files) {
  const name = file.slice(folder.length + 1)
  execFileSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', `racepace/${name}`, '--file', `../${file}`, '--local'],
    { cwd: 'engineer', stdio: ['ignore', 'ignore', 'inherit'] },
  )
  console.log(name)
}
