import {speedText,altitudeText} from './trajectory.js'
import './flight-report.css'

// Keep the normal watch uncluttered. A projected strike or a time-scaled
// flight needs a persistent indication even when Systems is closed.
export function flightReport(s,canvas,on){
 const t=s.track,strip=document.createElement('div')
 strip.className='vf-track';strip.hidden=true
 document.body.append(strip)
 let last,stamp=-Infinity
 function strike(hit){
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
     const mm=Math.min(9,2+hit.loss*.08)
     canvas.animate(['scale(1.035)','scale(1.035) translate('+mm+'px, -3px) rotate(.45deg)',
       'scale(1.02) translate(-3px, 2px)','none'].map(transform=>({transform})),{duration:420,easing:'ease-out'})
     const shock=document.createElement('div')
     shock.className='vf-shock'
     document.body.append(shock)
     const pulse=shock.animate([{opacity:.87},{opacity:0}],{duration:650,easing:'ease-out'})
     pulse.onfinish=()=>shock.remove()
   }
   if(!t.lost)return
   strip.hidden=true
   const dialog=document.createElement('dialog')
   dialog.className='vf-loss'
   dialog.setAttribute('aria-labelledby','vf-title')
   dialog.innerHTML=`<header>Vigilant &nbsp; / &nbsp; Mother</header>
     <h2 id="vf-title">Hull lost</h2><p>Impact with <b></b>. Propulsion shut down. Watch ended.</p>
     <dl><div><dt>Contact</dt><dd></dd></div><div><dt>Relative speed</dt><dd></dd></div>
     <div><dt>Closing speed</dt><dd></dd></div><div><dt>Hull remaining</dt><dd>0%</dd></div></dl>
     <button type="button" autofocus>Start a new watch</button>`
   dialog.querySelector('b').textContent=hit.target
   const cells=dialog.querySelectorAll('dd')
   cells[0].textContent=hit.zone
   cells[1].textContent=speedText(hit.speed)
   cells[2].textContent=speedText(hit.closing)
   on(dialog,'cancel',e=>e.preventDefault())
   on(dialog.querySelector('button'),'click',()=>location.reload())
   document.body.append(dialog)
   dialog.showModal()
 }
 return now=>{
   if(t.impact&&t.impact!==last){last=t.impact;strike(last)}
   if(t.lost||now-stamp<95)return
   stamp=now
   const show=t.slow||t.warning||t.fast&&t.speed>1e5
   if(!show){if(!strip.hidden)strip.hidden=true;return}
   const text=[t.slow?'1/100 TIME':'',t.warning,t.body?'ALT '+altitudeText(t.altitude):'',speedText(t.speed)].filter(Boolean).join('   ·   ')
   if(strip.textContent!==text)strip.textContent=text
   strip.classList.toggle('danger',!!t.warning)
   strip.hidden=false
 }
}
