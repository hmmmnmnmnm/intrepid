import { fleet } from './vigilant/fleet.js'
import { viewer } from './app.js'
const app=viewer({canvas:document.getElementById('scene'),root:document.getElementById('ui')})
const removeFleet=fleet(document.getElementById('ui'))
window.addEventListener('pagehide',e=>{if(!e.persisted){removeFleet();app.dispose()}})

