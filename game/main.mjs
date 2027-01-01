import {start} from './runtime.mjs'
const app=start(document)
window.addEventListener('pagehide',event=>{
  app.save()
  if(!event.persisted)app.dispose()
})
