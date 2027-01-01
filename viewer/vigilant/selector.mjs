// Add the shared menu to the hosted scout without importing either ship's app.
// The deferred script runs after the original viewer has created its controls.
import {build} from 'esbuild'

await build({
  stdin: {
    contents: `import {fleet} from './fleet.js'
      const remove = fleet(document.getElementById('ui'), 0, location.protocol==='file:'?'vigilant/index.html':'vigilant/')
      window.addEventListener('pagehide', e => { if (!e.persisted) remove() })`,
    resolveDir: 'viewer/vigilant'
  },
  outfile: 'docs/viewer/vigilant/ships.js',
  bundle:true, format:'iife', platform:'browser', minify:true, target:'es2022',
  charset:'utf8', legalComments:'none', loader:{'.jpg':'binary','.webp':'dataurl'}
})
