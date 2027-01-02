import {icon} from '../interface/markup.js'
import {logbook,places} from './locations.js'
import {legs} from './patrol.js'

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

// The five stops and the reason for being in each place. An order is part of
// the scenario. Only the Ship line in the viewer reports a measured state.
const patrolLog='<h4>Stops</h4><div class="r-stops">'+
 legs.map(({title,log},i)=>'<button type="button" data-stop="'+(i+1)+'"><b>'+(i+1)+' · '+title+'</b><small>'+log+'</small></button>').join('')+
 '</div><h4>Watch log · scenario</h4><ul class="r-logbook">'+
 places.map(({id,title})=>{
   const {shot,order,look,scene}=logbook[id]
   return '<li><button type="button" data-long="'+id+'"><small>'+title+'</small>'+shot+'</button>'+
     '<p><b>'+order+'</b> '+look+' <i>'+scene+'</i></p></li>'
 }).join('')+'</ul>'

const chapters={
 watch:['Watch','Taking the watch',[
   'Press <b>K</b> or choose <b>Systems</b>. The first tab matches your station. Choose another tab to operate equipment elsewhere on the ship.',
   'Use <b>V</b> for views, <b>J</b> for access routes and <b>O</b> for doors. In Walk mode, drag to look, move with WASD and click a control to operate it.',
   '<b>Mother</b> supervises power, cooling and safety interlocks. Read her message above the controls when an order fails. Correct the fault and acknowledge the trip with <b>Ack</b>. Give a fresh order to restart a burn.',
   'Amber corners mark the doorway that <b>I</b> will operate. Tap a visible leaf to reopen it, including during closure. Step clear before closing. A gauge opens a readout. Use the marked isolator to trip a fitting.',
   'On the boarding platform, face the forward or aft door about a metre away. Use <b>L</b> for the lift. Both thresholds must clear before the platform can move. On the apron, keep clear of the lift entrances. Walking under a deck doorway leaves that doorway free. To cancel a pending cycle, select its row again in <b>O</b>.',
   'The working party keeps its tube exit open. Walk out or choose <b>Access → Safety → Call on voice → Retrieve party</b>. During a climb press the same direction to hold or resume and the opposite direction to reverse.',
   'The Bridge and Relief bridge report delivered values. Mission endurance and exercise plots show scenarios. Reading a manual leaves the ship running. Reloading the viewer starts a new watch.',
   '<b>Location</b> gives her order for each place. Below the list, <b>Scene</b> names what is drawn for the view and <b>Ship</b> repeats her own readings. Open a <b>Long shot</b> to see her in the place, or follow the patrol through one working watch.'
 ]],
 patrol:['Patrol','One watch in five stops',[
   'Start below or choose <b>Location → Follow the patrol</b>. The strip gives a task, something to look for and the ship’s readings. You make each cut and work each control. Leave at any stop. Tags, stores and orders stay as you left them.',
   '<b>Check your track.</b> Systems → Drive shows speed and altitude in orbit. Each location starts its own flight. Changing views within it preserves motion. Hull damage, stores and accumulated burn Δv stay with the watch. Port operations and warp are separate scenarios.',
   '<b>1 · Under S3.</b> At Caldera 09, follow both sleeves down to their shared foot. In <b>Systems → Service</b>, wait for <b>6 / 6 sealed</b> under Apron servicing. On the berth board, <b>OPEN</b> means full travel and <b>SHUT</b> confirms a sealed connection. Both lamps dim while a request is pending or the fitting moves. Departure stays locked until all six seals are home.',
   '<b>Viewer R18 · Hull R15.</b> The Atlantic and Nile passes use NOAA-20 VIIRS imagery from 20 March 2024, provided by NASA Global Imagery Browse Services. The lighting, cloud height and weather are estimates. Lunar elevations come from NASA LRO and JAXA Kaguya. The Exuma coast contains modified Copernicus Sentinel data 2024.',
   'The fuel scoop draws on NASA/JPL Voyager imagery. The ringed world uses Hubble OPAL data and Cassini observations. Deep space includes Hubble’s Cosmic Reef, NASA, ESA and STScI. Both Hubble images are adapted under CC BY 4.0. Rocky ground uses HiRISE, NASA/JPL/University of Arizona. Asteroid detail comes from Aerial Rocks 02 by Rob Tuytel, CC0.',
   '<b>2 · R1P at D2.</b> Work the safe repair cycle at the panel. Read supply and return on the local display, choose <b>Isolate circuit</b> and check the tag number against the display. <b>Withdraw test link</b> and wait for its stop. <b>Reseat test link</b> and wait for the cover to shut. Choose <b>Restore circuit</b>, then run <b>Test</b>.',
   'Release is refused while the link is out or moving. A request from elsewhere leaves the tag in place. While it is held, the Defence desk on the Bridge and 08 on Relief repeat its number. Leave the tube before any burn.',
   '<b>3 · Command.</b> Open <b>Thrust</b> (<b>T</b>) and press <b>+</b> at the berth. Mother refuses and gives the reason. Read the refusal as a working interlock. The large figure is delivered acceleration and the line below it is the order.',
   '<b>4 · Cloud crossing.</b> Clear any crew warning in <b>Access / Safety</b>. In <b>Systems → Drive</b>, order <b>0.25 g</b>. Compare the order with what is delivered and watch the torches. <b>Coast</b> before you go on. The cloud and the lift that carries her through it are a visual study.',
   '<b>5 · At the collar.</b> Press <b>I</b> to raise the transfer head. It makes a long rise, then a slow last 65 mm onto the seat. Check capture, lock pressure and hatch permission separately. Open <b>Transfer lock</b> in <b>Doors</b> after full capture. The tube ends at a closed station bulkhead.',
   'If a cut is refused, read the message and correct the cause. An open ground seal, a burn, an EVA or an occupied route can each hold one.'
 ],patrolLog],
 bridge:['Bridge','Consoles and armrests',[
   'Sit at any of the six main desks. Press a visible key or choose <b>Controls</b> (<b>C</b>) to see the hardware up close. The top row selects a view. <b>Back to seat</b> or Escape returns to the desk.',
   'Aim at the moving cap or dial. The stationary rim, mounting screws and the ribs between controls do nothing. Check the delivered state on the instrument after a press. A response from Mother may mean that the order was refused.',
   'Click the <b>left half</b> of a knob to turn left one step or the <b>right half</b> to turn right. The cursor shows which way it will turn. In close-up, tap either arrow or drag left or down to decrease, right or up to increase. Shift-click also turns left. Each arm rocker turns the dial on its side.',
   '<b>Command thrust</b> — Use the left armrest beside Voice. Choose <b>Thrust</b> or press <b>T</b> for a close-up. Press <b>−</b> or <b>+</b> to step through coast, 0.25, 1, 5 and 10 g. The large number shows delivered acceleration. <b>LIMIT</b> means the governor is delivering less than requested.',
   'From the captain’s seat with menus closed, use <b>comma</b> to reduce thrust and <b>period</b> to increase it. <b>Coast</b> (<b>0</b>) keeps the helm available. <b>Stop</b> shuts down the engines and <b>Start</b> restarts at idle. <b>Shift+T</b> operates that switch. Command holds priority after taking thrust. Coast to hand it back. Any station may reduce demand or stop.',
   'The <b>3D model</b> download in Guide includes the armrest and its four keys. The exported display shows 0.00 g at coast. In the viewer the same keys move and the display follows the engines.',
   '<b>Command</b> — Select a simulated intercom channel on the Voice arm. <b>Voice</b> sets receive level and <b>Comms</b> sets key feedback. <b>Orders</b> sends the current order to the selected channel. <b>Net</b> on the desk reads the latest report.',
   'On the Tactical arm, use <b>Link</b> to switch the track feed, <b>Ack</b> to record a contact, <b>Log</b> to review reports and <b>Map</b> to centre the selector on the common plot. Turn the dial for pickets, battery, bow, cells and power.',
   '<b>Wing</b> moves both pickets. <b>Escort</b> changes station. <b>Conn</b> changes the watch officer. <b>Hold</b> inhibits long-range release. <b>Release</b> restores standby only with a full command watch. It cannot fire a weapon.',
   '<b>Helm</b> — Move the left throttle along the twin slots. Its five detents select coast, 0.25, 1, 5 or 10 g. Tap the thumb switch to select an axis, then move the stick. Drag sideways to turn. Trim sets the step and Gain sets response. The trigger or Brake commands coast and stops rotation. Release Hold and enable RCS to steer.',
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
   'The center strip responds to touch. The keys beside it move in their wells. The lamps for Hold, RCS, Lock and the pickets stay on while those functions remain active. The Bridge intercom models a local receive signal and key feedback. The two audio dials reach mute at the lowest setting. Channel messages stay in this watch. No microphone or external radio is connected.'
 ]],
 drive:['Drive','Helm and engine shutdown',[
   'Before a burn, account for everyone on ladders and inside tubes, even after changing views. On a warning, bring the worker out. For an emergency only, arm and confirm the crew override within 15 seconds in <b>Drive</b>. Docking and EVA restrictions still apply.',
   'Select Earth orbit. In <b>Drive</b>, order <b>1 g</b>. Check acceleration, thrust and mass flow. The governor limits thrust to the available power and open feeds.',
   'Choose <b>Helm</b>. Use W/S to pitch, A/D to turn and Q/E to bank. <b>Coast</b> ends the burn and leaves the helm available.',
   'A burn accelerates along the bow. Turning on <b>Coast</b> changes where you look while momentum carries you on. Radial speed below zero means you are approaching the body. The circular speed and period are references for your present altitude.',
   'Open <b>Systems → Drive → Flight trials</b> while coasting. Compare low and high orbits. For a close pass, point the bow at the limb from Helm, then select <b>1/100 time</b> and <b>0.25c · along bow</b>. This sets the velocity once, without using stores. The time switch slows the whole watch. Select it again to resume.',
   '<b>Impact run</b> aims at the planet. Mother projects contact along your current velocity. In the belt, try <b>Intercept rock 351</b> with the original heading. A strike stops the engines and parks the battery. Check the contact and remaining hull in Drive. Acknowledge the alarm and start the engines to resume at reduced power. A lost hull ends the watch. Choose <b>Start a new watch</b> to reload.',
   'At Command, choose <b>Thrust</b> on the left armrest or press <b>T</b>. Use <b>−</b> and <b>+</b> to change the order or <b>Stop</b> to shut down. See the Bridge chapter for shortcuts.',
   'For a local stop, visit <b>Drive lock</b>, close Systems and press the red stop cap beside the ladder. The guard and lamps stay fixed. SAFE means the drive is off. RUN includes standby. The JUMP and FIELD lights repeat drive status. The TORCHES gauge shows delivered thrust in MN. In Engineering you can also choose <b>Drive → Shut down engines</b>.',
   'Check for zero thrust and flow, dark torches and an offline helm. Choose <b>Start engines</b> to return to standby. Select a new acceleration when ready.'
 ]],
 power:['Plant','Power, feeds and cooling',[
   'Use <b>Plant</b> to check each bed. Shutting a feed leaves its contents aboard. If the last connected bed runs dry, the drive trips. Open a stocked feed, acknowledge the trip and issue a fresh order. Keep the propellant and diamond reserves intact unless you explicitly release them.',
   'At a converter or heat desk, select the guarded <b>ISOLATE</b> button to switch a running unit off. Read the indicator and check available power or cooling in Plant. The dial also switches the unit. Use <b>RESET</b> to bring it back when permitted. <b>ACK</b> acknowledges a corrected trip. The other three positions open the readings.',
   'Open <b>Plant</b>. Lit controls are online. Each converter supplies up to 450 GW. One feed order moves the water and graphite valves together. In the feed gallery, turn either grip to move the pair. The handles point along the pipes when open and hang down when shut. Click the screen to inspect the bed. At each D2 water jacket, the IN and RT window repeats the same order. OPEN shows a continuous line. SHUT shows a crossbar. Both B5 panels on a side follow that side’s B5 feed.',
   'Read the plate below the screen first. B1S controls the starboard side of bed 1. The screen shows both sides looking forward. Use the P and S labels to match the drawing to your station. The left grip always works graphite and the right works water. The bar couples both. Open valves can show zero flow while the ship coasts.',
   'To test the governor in Earth orbit with full beds and parked mounts, order <b>10 g</b>. Switch off <b>FP</b> and <b>FS</b>. Drive power falls to 860 GW and initial acceleration to about 7.17 g. Restore both units and coast.',
   'Watch the heat store during combined demand. Keep at least 900 m² of radiator area available. At 95% heat, Mother stops the burn and parks the mounts. Restore cooling and allow heat to fall before restarting.'
 ]],
 water:['Crew','Water, sanitation and galley',[
   'Choose <b>Crew → Port head</b>. Click the toilet lid or <b>Flush</b>. Use the switch itself when working at a panel. The indicator beside it reports the result. A three-second flush draws 0.30 L. Check the cassette level and exchange it between cycles.',
   'Choose Cold, Mix or Warm to start a 15-second flow. Select another temperature to change the mix. Click the tap body to stop early. Check potable and grey tank levels. <b>Water</b> controls the supply. <b>Reclaim</b> recovers grey water.',
   'Visit <b>Galley</b> for one microwave or <b>Mess</b> for two. Choose <b>Heat 30 s</b>, then <b>Hold</b>, <b>Resume</b> or <b>Stop</b> on the same unit. On each mess oven, <b>Set</b> loads 30 seconds and leaves the heater off. <b>Hold</b> keeps the remaining time. <b>Release</b> starts or resumes a loaded timer. The lit key shows the current state.',
   'The two drinking tanks hold 300 L each. Check the branch, sample clearance and grey headroom. The 48-hour outage is a projection from present contents. Use six litres per person-day in the outage. For the A3 filter test, stop Return air or Reclaim, draw the cartridge 440 mm and seat it before restarting. Plan a water and waste stop on day 45.',
   'Use <b>Meal drill</b> in the galley. Carry five sealed boxes through both ladder stages to the mess and serve in batches of three and two. Repeat for a second sitting. In <b>Berth feed drill</b>, close the shutters and check the four emergency and call exceptions. The <b>Privacy shutters</b> view selects berth 05. Operating a numbered shutter in the cabin or in Doors selects that berth in Crew. Check the selected number before opening a shutter or acknowledging a call.',
   'Press CALL at a bunk to contact its sleeper. ACK or Acknowledge in Systems clears only the selected berth. The roll-call board’s FIRE, PRESS and MEDIC keys alert all three assigned bunks on that side.',
   'In the mess, press the small or large cup key beneath the tray to choose 150 or 250 mL, then press the drop to pour. If a wet cycle stops, check the water supply and available tank capacity.'
 ]],
 eva:['EVA','Suit up and leave the ship',[
   'Choose <b>EVA → Suit rack</b>. Click a suit or choose <b>Put on suit</b>. Check the suit number. If offered, select <b>Use airlock in Earth orbit</b>.',
   'Choose <b>Go to airlock</b>. Select <b>Coast</b> and <b>Park mounts</b> if shown. Choose <b>Seal &amp; depressurize</b>. Both inner doors must seal.',
   'At <b>0 kPa</b>, choose <b>Open outer hatch</b>. Wait for the floor plugs to clear and select <b>Jump out</b>. Drag to look, move with WASD and use Q/E to descend or rise. The tether reaches 28 m.',
   'Choose <b>Return to lock</b>, then <b>K → Close outer hatch</b>. Wait for the seal, then <b>Repressurize</b>. At <b>101 kPa</b> go back to the assigned rack and select <b>Stow suit</b>.'
 ]],
 service:['Service','Isolation and replenishment',[
   'In <b>Service</b>, select a fitting. Read the work scope. A panel may be metres from the part it controls. Stow its actuator before isolation. Stop engines before isolating intakes or torches.',
   'Choose <b>Inspect</b>. Read the local display and turn the marked switch to isolate. Verify the tag number and effect. Withdraw the test link under tag and reseat it before release. A remote request leaves the tag in place. Only the worker at this panel can clear it. Prove the circuit before putting it back in service.',
   '<b>Local display.</b> The address plate identifies both the panel and the hull fitting. The screen repeats the circuit status and tag from Systems. The shutter drops 70 mm before the test link can travel 50 mm toward you. During reseating the link returns first. Both readings must be zero before you can release the tag. On a fin panel, check both sight glasses. Isolation blanks both columns and restoring the circuit brings both back.',
   '<b>Safe repair cycle.</b> Stow, isolate, read the tag, withdraw the link, reseat it, wait for the cover, clear the tag at the same panel, then test. Confirm the group count in Service before you rely on the fitting. The <b>Patrol</b> chapter works through this cycle on R1P.',
   'At <b>Caldera 09</b>, keep all cartridge doors shut. Open both couplings to 100%. Select <b>Top up beds and service water tanks</b>. Verify 1,200 t and 600 L. Close both connections and wait for Sealed on each.',
   'Stop the selected converter in <b>Plant</b>. Open its cartridge door fully. Replace its cartridge, close the door and prove it shut before restarting the unit. Verify all six covers shut before departure.'
 ]]
}

export function createManuals(root,on,act=()=>{}){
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
   const [,title,steps,extra='']=chapters[key]
   for(const button of scs.querySelectorAll('[data-chapter]'))button.setAttribute('aria-pressed',button.dataset.chapter===key)
   article.innerHTML='<small>Vigilant · Shipboard Control System</small><h3>'+title+'</h3><ol>'+steps.map(step=>'<li>'+step+'</li>').join('')+'</ol>'+extra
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
 on(scs,'click',event=>{
   const {chapter,stop,long}=event.target.closest('button')?.dataset||{}
   if(chapter)return read(chapter)
   if(!stop&&!long)return
   // Leave the reader first. The cut still has to pass every interlock.
   dialog.close()
   if(stop)act('patrol',Number(stop))
   else act('longShot',long)
 })
 on(dialog.querySelector('header button'),'click',()=>dialog.close())
 on(dialog,'close',unload)
 return dialog
}
