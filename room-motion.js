import {act} from './sim.js'

// Keep the simulation and score on the host. A client only previews its
// own controls until the host reports which inputs it has already applied.
export function motion(id){
  let pending=[],seq=0,clock,stamp
  function preview(state,key){
    if(key==='reply')return
    const player=state.players.find(p=>p.id===id)
    if(player){
      player.fatigue??=0
      act(state,player,key)
    }
  }
  return {
    input(state,key){
      const m={kind:'act',key,seq:++seq}
      if(pending.length<32){
        pending.push(m)
        preview(state,key)
      }
      return m
    },
    accept(state,now){
      stamp=now
      const own=state.players.find(p=>p.id===id)
      if(!own||state.end||own.fallen)pending=[]
      else if(pending.length){
        pending=pending.filter(m=>m.seq>(own.ack??0))
        for(const m of pending)preview(state,m.key)
      }
    },
    time(state,now,elapsed){
      const age=Math.max(0,(now-stamp)/1000)
      const target=state.t+Math.min(.15,age)
      if(clock===undefined||state.end||Math.abs(clock-target)>.28)clock=target
      else{
        // Ease over arrival jitter. Freeze after a brief gap rather than
        // projecting through an obstacle while the network is stalled.
        const step=clock+elapsed
        clock=Math.max(clock,state.t,Math.min(state.t+.15,step+(target-step)*Math.min(1,elapsed*6)))
      }
      return clock
    }
  }
}
