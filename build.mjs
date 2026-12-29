import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

const output = resolve(process.argv[2] || 'dist')
mkdirSync(output, { recursive: true })

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const escapeScript = (s) => s.replace(/<\/script/gi, '<\\/script')

const template = read('./src/index.template.html')
const css = read('./src/style.css')
const body = read('./src/body.html')
const three = escapeScript(read('./vendor/three.min.js'))
const world = escapeScript(read('./src/world.js'))
const game = escapeScript(read('./src/game.js'))

const html = template
  .replace('/*__CSS__*/', () => css)
  .replace('/*__BODY__*/', () => body)
  .replace('/*__THREE__*/', () => three)
  .replace('/*__WORLD__*/', () => world)
  .replace('/*__GAME__*/', () => game)

writeFileSync(join(output, 'index.html'), html)
console.log(`Built LAST DROP 3D (${(html.length / 1024).toFixed(0)} KB) to ${output}`)
