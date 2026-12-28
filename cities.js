// Stable order: the city travels with the server-issued seed, including in replays.
// Existing seeds occupy the first range and keep their original Lagos layout.
export const cities=[
  {name:'Lagos',route:'Lagoon Run',tip:'Dodge danfos along the waterfront',signs:['LAGOS','LEKKI','SUYA SPOT','FERRY STOP']},
  {name:'Abuja',route:'Capital Dash',tip:'Cut across the boulevard through paired roadblocks',signs:['ABUJA','CENTRAL AREA','WUSE','ASOKORO']},
  {name:'Port Harcourt',route:'Dockside Rush',tip:'Weave through heavy bus traffic by the cranes',signs:['PORT HARCOURT','THE DOCKS','GRA','TRANS AMADI']},
  {name:'Enugu',route:'Hill Sprint',tip:'Time your jumps over staggered fences',signs:['ENUGU','COAL CITY','NEW HAVEN','UWANI']},
  {name:'Kaduna',route:'Savanna Chase',tip:'Watch for faster rice throws at the city gates',signs:['KADUNA','KAWO','KAKURI','BARNAWA']}
]
export const cityRange=100000000
export const cityGoal=id=>500+id*250
export const validCity=id=>Number.isInteger(id)&&id>=0&&id<cities.length
export function cityOf(seed){
  const index=Math.floor(seed/cityRange)
  return validCity(index)?index:0
}
export function citySeed(id,random){
  if(!validCity(id)||!Number.isInteger(random)||random<0||random>=cityRange)throw RangeError('Bad city or seed')
  return id*cityRange+random
}
