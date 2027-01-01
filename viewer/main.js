import { viewer } from './app.js'
const app=viewer({canvas:document.getElementById('scene'),root:document.getElementById('ui')})
window.addEventListener('pagehide',e=>{if(!e.persisted)app.dispose()})

