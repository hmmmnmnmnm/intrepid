// A service lead joins two different places. The D2 work is limited to
// the protected test link and its readout. The hull and yard columns are
// maintenance instructions, never additional crew paths through the hull.
import spec from './ship.json' with {type:'json'}
const job={
 beam:['Check the pair of emitter returns with the mount parked.','Pin the trunnions and inspect the stationary slip ring with a mirror.','Lift the emitter pair on a turret cradle.'],
 rail:['Prove the carriage home before tagging the train.','Use the side stop to retain the carriage while gauging both recoil shoes.','Support the rotating head before splitting the rotary union.'],
 fixed:['Pulse the pair of breech contacts and compare the replies.','Blank the breech and draw the contact block sideways onto a tray. Sight along the liner from the stop.','Pull the liner along the bore with the bow clear.'],
 magazine:['Check the indexed row returns with the cover shut.','Pin the lid and secure the rounds. Slide a failed driver onto the rack shelf by its handle.','Unload the bank before lifting a row frame.'],
 em:['Run all eight driver loops against the test bus.','Support one driver at a time on the shielded shelf. Check its cold plate with a straightedge.','Lift the array with the plate bolted to its carrier.'],
 decoy:['Check the six ejector paths with a continuity pulse.','Pin the ejector, clip the cover back and pull the cassette into the handling tray.','Replace the ejection frame under the armour.'],
 tracker:['Check the optical reference and the count of live trackers.','Blank the aperture and catch the detector in a sealed sleeve on the trunk axis.','Align the head in an optical jig.'],
 range:['Compare the four window references.','Lock the shutters. Use the paired slides to bring the optical bench onto a padded rest.','Collimate the complete baseline on a survey bed.'],
 picket:['Prove restraint and charge contacts with the craft home.','Pin the cradle and lift the data shoe clear with an insulated fork.','Transfer the craft to a dolly before removing the cradle.'],
 purge:['Stop the engines and prove all three pilot returns.','Blank the manifold and ease the pilot spool straight into the dry pocket.','Support the vane bank before opening its throat.'],
 fuel:['Compare the two sides of the dry shutoff with both lines capped.','At the coupling, drain the trapped line and lift the seal pack into a clean cup.','Pull the complete port outwards on a flange jig.'],
 rod:['Stop this converter and prove its receiver limit switches.','Check the blanking seal with a mirror at the outside receiver. Keep the cartridge on its transfer guide.','Use the shielded cradle to exchange a damaged receiver.'],
 scoop:['Check the closed collector and the separator reference.','Pin the doors and draw the screen along its slide into a catch pan.','Lift the door pair clear before removing the scoop duct.'],
 gear:['Check stow, brake and downlock indications with the foot unloaded.','Lock the leg. Use a feeler at the brake shoe and restrain the head before lifting its pin.','Hoist the unloaded leg down through its own well.'],
 anchor:['Record the pawl inspection. The tether load stays on the mechanical restraint.','Unload the tether, clip the cap to its keeper and inspect the pawl with a hook gauge.','Support the cradle before withdrawing the hard point.'],
 vent:['Compare the seven vane contacts with the cooler bypassed.','Blank the header. Use the index key at the spindle to gauge each vane.','Remove the cooler chest from the keel side.'],
 thermal:['Check the slat bank against both temperature references.','Bypass the return manifold and catch the actuator pins in a parts bag.','Lift the slat frame as a single supported rack.'],
 hatch:['Compare the two seal interspaces with a test pulse.','Equalize and dog the hatch. Clip the access plate back and check the latch telltale.','Support the pressure door before disturbing a hinge.'],
 transom:['Loop all seven louvre connections through the test bus.','Keep the pressure seal closed. Pull the connector block onto its service shelf.','Rig a hoist for the full louvre bank.'],
 fin:['Read back both trim pickups.','Pin the fin and blank both lines before lifting the drive head into its yoke.','Sling the fin before withdrawing the root shaft.'],
 torch:['Stop the drive. Check inlet, collar and gimbal feedback.','From the cold junction, inspect the collar lead with a mirror and a continuity probe.','Rig the cooled nozzle on a transverse trolley for all hot-side work.'],
 cool:['Prove the five heat-lift branches and keep the opposite loop in service.','Set the bypass and catch the pump cartridge on its slide in a drain tray.','Take the core out on an external frame.'],
 intake:['Stop the drive. Prove the six shutter contacts.','Secure the throat, drain the trap and withdraw the pressure probe into its sleeve.','Remove the full throat and its armour together.'],
 sight:['Loop the reference fibre back from the forward optical sight.','Blank the aperture. Cap the fibre before drawing the relay onto the rack shelf.','Use a collimator to align the complete optical head.'],
 trunk:['Compare the eight returns on the split rack.','Clamp the live loom clear and draw the failed strip into a screened pouch.','Remove the dorsal shield before exchanging the spine.'],
 sled:['Confirm that the capture dogs agree with the drum.','Lock the drum, lash the sled and gauge the alignment shoe at the fixed receiver.','Use the long bed to withdraw the recovery rails.'],
 lift:['Prove both doors closed before checking the car brake.','Prop the empty car and check the brake shoe with a feeler at the apron face.','Lower the supported car onto a transfer dolly.'],
 dock:['Check capture, seal and hatch separately.','With both sides sealed, verify the latch flag through the inspection port.','Cradle the outside collar before breaking the shaft seal.']
}
const index=new Map(spec.hull.map(f=>[f.station,f]))
export function panelWork(a){
 const f=index.get(a.id)
 if(!f)return
 const [panel,fitting,yard]=job[f.kind]
 const delta=f.p.map((v,i)=>v-f.accessPoint[i])
 const separation=Math.hypot(...delta).toFixed(2)+' m direct from socket · '+Math.abs(f.p[2]-a.panelStation).toFixed(2)+' m between stations'
 const handling='At D2, tag with ISO. In Service, withdraw the test link. Its cover parks 70 mm below the gauge. Grip the ends of the 164 mm link and draw it 50 mm to the stop. Reseat it, check the cover, clear the local tag and repeat the check.'
 return {panel,fitting,yard,separation,handling}
}
