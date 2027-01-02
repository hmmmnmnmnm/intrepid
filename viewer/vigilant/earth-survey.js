// NOAA-20 VIIRS on 20 March 2024. These images include measured
// clouds. Their height and contribution to lighting are estimates.
import {mapped,plate,together} from './charts.js'

export async function orbital(place,small){
  const [name,width]=place==='dock'?['nile',3136]:['atlantic',4050]
  const images=await together([plate(name+'-far.jpg',width,small),plate(name+'-near.jpg',4096,small)])
  return images.map(image=>mapped(image,small))
}
