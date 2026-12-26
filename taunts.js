// Times are decoded seconds. Optional replyFile and replySeconds pair a
// runner's recording with a specific quote.
export const taunts=[
  {file:'taunt-01.mp3',seconds:7.366542,reply:'Oya, bring the light!',
    captions:[[0,'Whichever way…'],[2.8,'By all means necessary…'],[5.2,'You must have electricity.']]},
  {file:'taunt-02.mp3',seconds:5.015521,reply:'Then why you dey run?',
    captions:[[0,'Yee!'],[1.9,'They want to scare me off?'],[3.85,'It’s a lie!']]},
  {file:'taunt-03.mp3',seconds:8.411438,reply:'We go follow you again!',
    captions:[[0,'I’ve been through this path before.'],[2.25,'And if I have to come back…'],[3.85,'Over and over and over again…'],[6.65,'I’ll do the same thing.']]},
  {file:'taunt-04.mp3',seconds:5.668583,reply:'Na who go pay am?',
    captions:[[0,'If we have to borrow money, we borrow.'],[2.1,'It’s not…'],[3.25,'Borrowing is not a leprosy.']]},
  {file:'taunt-05.mp3',seconds:4.493063,reply:'Give us space to breathe!',
    captions:[[0,'Let the poor breathe.'],[3.15,'Don’t suffocate them.']]}
]
export const replyWindow=4,boostSeconds=10

// Cash doubles immediately. Queue the comeback behind any remaining speech.
export function dialogue(talk,doubleUntil,now){
  const quote=taunts[talk.index]
  if(now<talk.end){
    const offset=now-talk.start
    const line=quote.captions.findLast(([at])=>at<=offset)?.[1]??''
    return {file:quote.file,offset,line}
  }
  const offset=now-Math.max(talk.end,doubleUntil-boostSeconds)
  if(doubleUntil>now&&offset>=0&&offset<(quote.replySeconds??2.5))
    return {file:quote.replyFile,offset,line:quote.reply}
  return {line:''}
}

export function updateTaunt(s){
  if(s.t<s.nextTalk)return
  const last=s.talk?.index
  const roll=()=>((s.talkSeed=Math.imul(s.talkSeed,1664525)+1013904223>>>0)/4294967296)
  let index=Math.floor(roll()*(last===undefined?taunts.length:Math.max(1,taunts.length-1)))
  if(taunts.length>1&&index>=last)index++
  s.talk={index,start:s.t,end:s.t+taunts[index].seconds}
  s.nextTalk=s.talk.end+replyWindow+boostSeconds+3+roll()*9
  for(const p of s.players)p.talkHits=0
}
