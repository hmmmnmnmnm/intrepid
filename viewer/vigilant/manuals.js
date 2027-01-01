import {icon} from '../interface/markup.js'

const books=new Map([
 ['scs','SCS operating manual'],
 ['design.html','Vigilant Design Brief'],
 ['index.html','Mission briefing & field guide'],
 ['duty.html','Duty orders'],
 ['watchbook.html','Watchbook'],
 ['weapons.html','Weapon systems'],
 ['service.html','Service index'],
 ['gallery.html','Ship gallery'],
 ['Vigilant-refit.pdf','A3 refit guide · PDF']
])

const chapters={
 watch:['Watch','Taking the watch',[
   'Press <b>K</b> or choose <b>Systems</b>. The first tab matches your station. Choose another tab to operate equipment elsewhere on the ship.',
   'Use <b>V</b> for views, <b>J</b> for access routes and <b>O</b> for doors. In Walk mode, drag to look, move with WASD and click a control to operate it.',
   '<b>Mother</b> supervises power, cooling and safety interlocks. Read her message above the controls when an order fails. Correct the fault and acknowledge the trip with <b>Ack</b>. Give a fresh order to restart a burn.',
   'Amber corners mark the doorway that <b>I</b> will operate. A gauge opens a readout. Use the marked isolator to trip a fitting.',
   'The Bridge and Relief bridge report delivered values. Mission endurance and exercise plots show scenarios. Reading a manual leaves the ship running. Reloading the viewer starts a new watch.'
 ]],
 bridge:['Bridge','Consoles and armrests',[
   'Sit at any of the six main desks. Press a visible key or choose <b>Controls</b> (<b>C</b>) to see the hardware up close. The top row selects a view. <b>Back to seat</b> or Escape returns to the desk.',
   'Click the <b>left half</b> of a knob to turn left one step or the <b>right half</b> to turn right. The cursor shows which way it will turn. In close-up, tap either arrow or drag left or down to decrease, right or up to increase. Shift-click also turns left. Each arm rocker turns the dial on its side.',
   '<b>Command thrust</b> — Use the left armrest beside Voice. Choose <b>Thrust</b> or press <b>T</b> for a close-up. Press <b>−</b> or <b>+</b> to step through coast, 0.25, 1, 5 and 10 g. The large number shows delivered acceleration. <b>LIMIT</b> means the governor is delivering less than requested.',
   'From the captain’s seat with menus closed, use <b>comma</b> to reduce thrust and <b>period</b> to increase it. <b>Coast</b> (<b>0</b>) keeps the helm available. <b>Stop</b> shuts down the engines and <b>Start</b> restarts at idle. <b>Shift+T</b> operates that switch. Command holds priority after taking thrust. Coast to hand it back. Any station may reduce demand or stop.',
   'The <b>3D model</b> download in Guide includes the armrest and its four keys. The exported display shows 0.00 g at coast. In the viewer the same keys move and the display follows the engines.',
   '<b>Command</b> — Select a simulated intercom channel on the Voice arm. <b>Voice</b> sets receive level and <b>Comms</b> sets key feedback. <b>Orders</b> sends the current order to the selected channel. <b>Net</b> on the desk reads the latest report.',
   'On the Tactical arm, use <b>Link</b> to switch the track feed, <b>Ack</b> to record a contact, <b>Log</b> to review reports and <b>Map</b> to centre the selector on the common plot. Turn the dial for pickets, battery, bow, cells and power.',
   '<b>Wing</b> moves both pickets. <b>Escort</b> changes station. <b>Conn</b> changes the watch officer. <b>Hold</b> inhibits long-range release. <b>Release</b> restores standby only with a full command watch. It cannot fire a weapon.',
   '<b>Helm</b> — Use the left throttle to step through coast, 0.25, 1, 5 or 10 g. Tap the thumb pad to select an axis, then move the stick. Drag sideways to turn. Trim sets the step and Gain sets response. The trigger or Brake commands coast and stops rotation. Release Hold and enable RCS to steer.',
   '<b>Navigation</b> — Select a proposed route. Adjust Scale and Time to compare separation and mean speed. Mark records burn progress and Fix saves heading and time. The plan leaves the actual escort order unchanged.',
   '<b>Engineering</b> — Select a converter or heat loop with Power. The right <b>Bus</b> key switches that supply. The centre Bus key reads margin. Flow selects a bed pair. Ack clears a latched trip after correction.',
   '<b>Sensors</b> — Scale, Gain and Filter set the scope range and tracker bank. Scan records a sample. Use Lock with a drill contact in range. <b>Defence</b> — Select range and arc, check Track and Cells, or move the pickets and battery. <b>Test</b> and Mission share one drill. Open the required covers and wait for full travel. Require a full main watch, no hold, four exposed rounds and room within the 96-round exercise limit. Acceptance spends four accessible rounds once. Refusal spends none.'
 ]],
 relief:['Relief','Transfer control to 01-P07',[
   'Check <b>01-P06</b> before sending Park and Adeyemi. Isolation of this landing cuts off both approaches. If they are already aboard Relief they may stay at their desks.',
   'In <b>Mission → Command</b> record separate acknowledgements for Park at 07 and Adeyemi at 08, or use the two local desks. Only then select <b>Take conn</b>.',
   'At 07 use local heading, course, fix and thrust controls. At 08 check the track and train or park the battery. Report to the selected channel. The Relief watch has local defence only. Long-range release stays inhibited.'
 ]],
 shop:['Workshop','One replacement crawler',[
   'Choose <b>Systems → Crew</b>. Shut both doors and the lathe guard. Machine the pins. At <b>01 Chassis</b> square the frame and recover a track. Fit the spare track and both pins at <b>02 Drive</b>. Use the single optics and control kit at <b>03 Link</b>.',
   'Run the roller test through the loaded reverse. Correct the slipping port track and run the whole test again. Record <b>D8-07</b> only after a pass. Charge it before dispatch.',
   'Clear the starboard well for the hoist. Lower the case, clear and stow the gear and wait for the plugs to reseal. Visit the D1 workshop and receive the replacement at the bench. The printer’s impeller is a separate order.'
 ]],
 sound:['Sound','Listening to the ship',[
   'Interact with the viewer to unlock browser audio. Use the speaker or <b>N</b> to mute or enable ship ambience. You can adjust the overall level in the viewer.',
   'At <b>Drive lock</b>, compare a burn, Coast and Shut down engines. Coasting leaves an idle vibration. Shutdown removes the drive and its feed pumps while powered ventilation, cooling and converters remain audible.',
   'Move close to a hatch, tap or microwave. Listen while it operates, then stop it. During EVA the airlock sound fades as pressure drops. Outside, only the suit blower remains.',
   'To send an emergency hold to Relief, choose <b>AUX</b> on the captain’s Voice arm and press <b>Hold</b>. Compare the latest message on <b>Net</b>, the relay in Signals and the navigation glass at 07. <b>All</b> copies a message to every channel.',
   'The Bridge intercom models a local receive signal and key feedback. The two audio dials reach mute at the lowest setting. Channel messages stay in this watch. No microphone or external radio is connected.'
 ]],
 drive:['Drive','Helm and engine shutdown',[
   'Before a burn, account for everyone on ladders and inside tubes, even after changing views. On a warning, bring the worker out. For an emergency only, arm and confirm the crew override within 15 seconds in <b>Drive</b>. Docking and EVA restrictions still apply.',
   'Select Earth orbit. In <b>Drive</b>, order <b>1 g</b>. Check acceleration, thrust and mass flow. The governor limits thrust to the available power and open feeds.',
   'Choose <b>Helm</b>. Use W/S to pitch, A/D to turn and Q/E to bank. <b>Coast</b> ends the burn and leaves the helm available.',
   'At Command, choose <b>Thrust</b> on the left armrest or press <b>T</b>. Use <b>−</b> and <b>+</b> to change the order or <b>Stop</b> to shut down. See the Bridge chapter for shortcuts.',
   'For a local stop, visit <b>Drive lock</b>, close Systems and press the stop pad beside the ladder. In Engineering you can also choose <b>Drive → Shut down engines</b>.',
   'Check for zero thrust and flow, dark torches and an offline helm. Choose <b>Start engines</b> to return to standby. Select a new acceleration when ready.'
 ]],
 power:['Plant','Power, feeds and cooling',[
   'Use <b>Plant</b> to check each bed. Shutting a feed leaves its contents aboard. If the last connected bed runs dry, the drive trips. Open a stocked feed, acknowledge the trip and issue a fresh order. Keep the propellant and diamond reserves intact unless you explicitly release them.',
   'Open <b>Plant</b>. Lit controls are online. Each converter supplies up to 450 GW. A bed switch moves the water and carbon valves together.',
   'To test the governor in Earth orbit with full beds and parked mounts, order <b>10 g</b>. Switch off <b>FP</b> and <b>FS</b>. Drive power falls to 860 GW and initial acceleration to about 7.17 g. Restore both units and coast.',
   'Watch the heat store during combined demand. Keep at least 900 m² of radiator area available. At 95% heat, Mother stops the burn and parks the mounts. Restore cooling and allow heat to fall before restarting.'
 ]],
 water:['Crew','Water, sanitation and galley',[
   'Choose <b>Crew → Port head</b>. Click the toilet lid or <b>Flush</b>. A three-second flush draws 0.30 L. Check the cassette level and exchange it between cycles.',
   'Choose Cold, Mix or Warm to start a 15-second flow. Select another temperature to change the mix. Click the tap body to stop early. Check potable and grey tank levels. <b>Water</b> controls the supply. <b>Reclaim</b> recovers grey water.',
   'Visit <b>Galley</b> for one microwave or <b>Mess</b> for two. Choose <b>Heat 30 s</b>, then <b>Hold</b>, <b>Resume</b> or <b>Stop</b> on the same unit. On a mess oven, Set loads a paused cycle. Release starts or resumes it. Release on an empty timer is refused.',
   'The two drinking tanks hold 300 L each. Check the branch, sample clearance and grey headroom. The 48-hour outage is a projection from present contents. Use six litres per person-day in the outage. For the A3 filter test, stop Return air or Reclaim, draw the cartridge 440 mm and seat it before restarting. Plan a water and waste stop on day 45.',
   'Use <b>Meal drill</b> in the galley. Carry five sealed boxes through both ladder stages to the mess and serve in batches of three and two. Repeat for a second sitting. In <b>Berth feed drill</b>, close the shutters and check the four emergency and call exceptions.',
   'In the mess, choose 150 or 250 ml before pouring tea. If a wet cycle stops, check the water supply and available tank capacity.'
 ]],
 eva:['EVA','Suit up and leave the ship',[
   'Choose <b>EVA → Suit rack</b>. Click a suit or choose <b>Put on suit</b>. Check the suit number. If offered, select <b>Use airlock in Earth orbit</b>.',
   'Choose <b>Go to airlock</b>. Select <b>Coast</b> and <b>Park mounts</b> if shown. Choose <b>Seal &amp; depressurize</b>. Both inner doors must seal.',
   'At <b>0 kPa</b>, choose <b>Open outer hatch</b>. Wait for the floor plugs to clear and select <b>Jump out</b>. Drag to look, move with WASD and use Q/E to descend or rise. The tether reaches 28 m.',
   'Choose <b>Return to lock</b>, then <b>K → Close outer hatch</b>. Wait for the seal, then <b>Repressurize</b>. At <b>101 kPa</b> go back to the assigned rack and select <b>Stow suit</b>.'
 ]],
 service:['Service','Isolation and replenishment',[
   'In <b>Service</b>, select a fitting. Read the work scope. A panel may be metres from the part it controls. Stow its actuator before isolation. Stop engines before isolating intakes or torches.',
   'Choose <b>Inspect</b>. Read the gauge and use the marked switch to isolate. Verify the tag number and effect. Withdraw the test link under tag and reseat it before release. A remote request leaves the tag in place. Only the worker at this panel can clear it. Prove the circuit before putting it back in service.',
   'At <b>Caldera 09</b>, keep all cartridge doors shut. Open both couplings to 100%. Select <b>Top up beds and service water tanks</b>. Verify 1,200 t and 600 L. Close both connections and wait for Sealed on each.',
   'Stop the selected converter in <b>Plant</b>. Open its cartridge door fully. Replace its cartridge, close the door and prove it shut before restarting the unit. Verify all six covers shut before departure.'
 ]]
}

export function createManuals(root,on){
 const find=q=>root.querySelector(q)
 const trigger='<button type="button" class="r-read" aria-haspopup="dialog" aria-controls="r-manuals">Manuals</button>'
 find('.r-guide-topics').insertAdjacentHTML('beforeend',trigger)
 find('#r-scs .iv-close').insertAdjacentHTML('beforebegin',trigger)
 find('.iv').insertAdjacentHTML('beforeend',`
   <dialog id="r-manuals" aria-labelledby="r-manual-title">
     <header><h2 id="r-manual-title">Manuals</h2>
       <select aria-label="Manual">${[...books].map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('')}</select>
       <a target="_blank" rel="noopener" title="Open in a new tab" aria-label="Open in a new tab">${icon('link')}</a>
       <button aria-label="Close manuals">${icon('close')}</button>
     </header>
     <section><nav aria-label="Operating procedures">${Object.entries(chapters).map(([key,[name]])=>'<button data-chapter="'+key+'">'+name+'</button>').join('')}</nav>
       <article tabindex="0" aria-live="polite"></article>
     </section>
   </dialog>`)
 const dialog=find('#r-manuals'),select=dialog.querySelector('select'),link=dialog.querySelector('a')
 const scs=dialog.querySelector('section'),article=scs.querySelector('article')
 let chapter='watch'
 function read(key){
   chapter=key=Object.hasOwn(chapters,key)?key:'watch'
   const [,title,steps]=chapters[key]
   for(const button of scs.querySelectorAll('button'))button.setAttribute('aria-pressed',button.dataset.chapter===key)
   article.innerHTML='<small>Vigilant · Shipboard Control System</small><h3>'+title+'</h3><ol>'+steps.map(step=>'<li>'+step+'</li>').join('')+'</ol>'
   article.scrollTop=0
 }
 function unload(){dialog.querySelector('iframe')?.remove()}
 function open(ref){
   const book=ref.split('#')[0]
   unload()
   select.value=book
   scs.hidden=book!=='scs'
   link.hidden=!scs.hidden
   if(!scs.hidden)read(chapter)
   else{
     link.href='guide/'+ref
     const frame=root.ownerDocument.createElement('iframe')
     frame.title=books.get(book)
     frame.src=link.href
     frame.addEventListener('load',()=>{
       // Keep ship links from starting a second simulation inside the reader.
       // file: and native PDF viewers may have an opaque origin.
       const doc=frame.contentDocument
       if(!doc?.location)return
       const name=doc.location.pathname.split('/').pop()
       if(books.has(name)){
         select.value=name;link.href=doc.location.href;frame.title=books.get(name)
         for(const a of doc.querySelectorAll('a[href^="../"]')){a.target='_blank';a.rel='noopener'}
         doc.addEventListener('keydown',event=>{if(event.key==='Escape')dialog.close()})
       }
     })
     dialog.append(frame)
   }
   if(!dialog.open)dialog.showModal()
 }
 for(const button of root.querySelectorAll('.r-read'))on(button,'click',()=>{
   chapter=button.closest('#r-scs')?find('#r-scs [data-scs-tab][aria-pressed="true"]').dataset.scsTab:'watch'
   open('scs')
 })
 on(root,'click',event=>{
   const a=event.target.closest('a[href^="guide/"]:not([download]):not([target])')
   if(!a||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
   const ref=a.getAttribute('href').slice(6)
   if(!books.has(ref.split('#')[0]))return
   event.preventDefault()
   open(ref)
 })
 on(select,'change',()=>open(select.value))
 on(scs,'click',event=>{if(event.target.dataset.chapter)read(event.target.dataset.chapter)})
 on(dialog.querySelector('header button'),'click',()=>dialog.close())
 on(dialog,'close',unload)
 return dialog
}
