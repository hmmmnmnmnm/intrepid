// The same model record supplies the service directory and the view picker.
// Keep the observer, the panel station and the surveyed hull point distinct.
// The export identifies individual components. Prefix their parent system
// where the directory, hull view and plans would otherwise use different names.
const fittings={'Methane collector':'Fuel scoop','Vector nozzle':'Plasma torch nozzle','Transfer collar':'Orbital docking collar',
 'Citadel optical sight':'Forward optical sight'}
export const fittingName=name=>fittings[name]||name
export const hardwareName=a=>(a.hardwareTitle||a.title).split(' · ').map(fittingName).join(' · ')
export const panelTask=a=>a.id==='svcsight'
 ?'Blank the aperture and uncouple the relay at the head of the sensor rack. The reference fibre carries the return signal from the forward optical sight.'
 :a.task.replace('service flat','service deck')
export function panelName(a){
 const id=a.id.slice(3)
 const pad=/^gear([123])([PS])$/.exec(id)
 if(pad)return pad[2]+pad[1]+' pad controls'
 const mount=/^([BR])\d[PS]$/.exec(id)
 if(mount)return id+(mount[1]==='B'?' beam':' rail')+' controls'
 const name=hardwareName(a).split(' · ')[0]
 return name+(name.endsWith(' panel')?'':' panel')+(id.endsWith('P')?' · Port':id.endsWith('S')?' · Starboard':'')
}
export function panelAddress(a){
 const [passage,station]=a.route.split(' · ')
 const side=a.target[0]<0?'port':'starboard'
 const pad=/^svcgear([123])[PS]$/.exec(a.id)
 const section=pad?['',' forward',' midships',' aft'][Number(pad[1])]:''
 return ['D2',side+section,passage.replace(/^D2 /,'').toLowerCase(),station?.replace(/\.$/,'')].filter(Boolean).join(' · ')
}
