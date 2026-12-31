// The first screen is HTML, including the real links, title and headphone
// poster. Use the same components for the static page and hydration.
import { build } from 'vite'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { readFile, writeFile, readdir } from 'node:fs/promises'

await build({
  build: { ssr: 'src/Home.tsx', outDir: 'dist-ssr' },
  logLevel: 'warn',
})
const { default: Home } = await import('./dist-ssr/Home.js')
const files = await readdir('dist/assets')
const bundle = (name, ext) => {
  const match = files.filter(f => f.startsWith(name+'-') && f.endsWith('.'+ext))
  if (match.length !== 1) throw Error('Expected one '+name+' '+ext+' bundle')
  return './assets/'+match[0]
}
const html = await readFile('dist/index.html','utf8')
const empty = '<div id="root"></div>'
if (!html.includes(empty)) throw Error('Missing mount point')
const head = ['roccia','Home'].map(name =>
  '<link rel="stylesheet" data-home href="'+bundle(name,'css')+'">\n'+
  '<link rel="modulepreload" href="'+bundle(name,'js')+'">'
).join('\n')
// Vite resolves SSR URLs at the origin. Restore the relative client base.
const page = renderToString(createElement(Home)).replace(/(src|href)="\/(?!\/)/g, '$1="./')
await writeFile('dist/index.html',html
  .replace('</head>', head+'\n</head>')
  .replace(empty, () => '<div id="root">'+page+'</div>'))
