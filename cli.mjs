import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve} from './engine.mjs'
import {sparse} from './examples.mjs'

export function verify(report) {
  try {
    return isDeepStrictEqual(report,solve(report.input))
  } catch { return false }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const read = f => JSON.parse(readFileSync(f === '-' ? 0 : f, 'utf8'))
  try {
    const [f,filename] = args
    if (f === '--verify' && args.length === 2) {
      if (!verify(read(filename))) throw Error('INVALID report')
      console.log('Verified')
    } else if (f === '--batch' && args.length === 1) {
      console.log(JSON.stringify(read('-').map(solve)))
    } else if (args.length <= 1 && !f?.startsWith('--')) {
      console.log(JSON.stringify(solve(f ? read(f) : sparse),null,2))
    } else throw Error('Usage: node cli.mjs [spread.json | --verify report.json | --batch]')
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
