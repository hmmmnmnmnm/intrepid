// Use the release actually merged into this fork, never a moving remote tip.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'

export const upstream='f54c6524f38c73ca80f82e580f6835848f962403'
export const git=(...args)=>execFileSync('git',args,{maxBuffer:128*1024*1024})
export const original=path=>git('show',upstream+':'+path).toString()
export const stamp=data=>createHash('sha256').update(data).digest('hex').slice(0,12)

export function scoutPages(read){
  const base=original('docs/viewer/index.html')
  assert.equal(base.split('</head>').length,2,'Review the new upstream viewer')
  const menu=['<link rel="stylesheet" href="vigilant/ships.css?v='+stamp(read('docs/viewer/vigilant/ships.css'))+'">',
              '<script defer src="vigilant/ships.js?v='+stamp(read('docs/viewer/vigilant/ships.js'))+'"></script>']
  const viewer=base.replace('</head>',menu.join('\n')+'\n</head>')
  const before=stamp(base), after=stamp(viewer)
  const withViewer=html=>html.replaceAll('viewer/?v='+before,'viewer/?v='+after)
  const drawing=original('docs/plans.html')
  const plans=withViewer(drawing)
  const withLinks=html=>withViewer(html).replaceAll('plans.html?v='+stamp(drawing),'plans.html?v='+stamp(plans))
  return {viewer,plans,withLinks}
}
