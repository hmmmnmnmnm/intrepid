import spec from './ship.json' with {type:'json'}

// The mixer handles the exterior and lift before consulting the deck map.
export function compartment(x,y,z) {
  if(y<spec.deck+1.61 && Math.abs(x)<1.7 && Math.abs(z-68.61)<1.7)return 'Transfer lock'
  if(y>=spec.levels.service.deck && y<spec.levels.upper.deck)return 'Service plant'
  if(z<35.2)return 'Bridge'
  if(z<40)return x<0?'Crew cabin':'Med bay'
  if(z<62.3)return Math.abs(x)>6?'Service plant':'Main passage'
  if(z<66.2)return x>1?'Workshop':'EVA store'
  return 'Drive lock'
}
