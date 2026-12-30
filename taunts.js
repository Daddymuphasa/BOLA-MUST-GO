export const reactions=['reaction.wav','reaction-low.wav','reaction-high.wav']
// Times are decoded seconds. Optional replyFile and replySeconds pair a
// runner's recording with a specific quote.
export const taunts=[
  {file:'taunt-01.mp3',seconds:7.366542,reply:'Oga, na torchlight I take watch you o!',replyFile:'counter-01.mp3',replySeconds:2.76,
    captions:[[0,'Whichever way…'],[2.8,'By all means necessary…'],[5.2,'You must have electricity.']]},
  {file:'taunt-02.mp3',seconds:5.015521,reply:'You dey whine me ni?',replyFile:'counter-02.mp3',replySeconds:1.22,
    alternate:{reply:'Stop running! Na show we want to show you something. Nothing serious!',replyFile:'reply-06.mp3',replySeconds:4.27},
    captions:[[0,'Yee!'],[1.9,'They want to scare me off?'],[3.85,'It’s a lie!']]},
  {file:'taunt-03.mp3',seconds:8.411438,reply:'No worry o! Nothing serious!',replyFile:'reply-08.mp3',replySeconds:1.963,
    captions:[[0,'I’ve been through this path before.'],[2.25,'And if I have to come back…'],[3.85,'Over and over and over again…'],[6.65,'I’ll do the same thing.']]},
  {file:'taunt-04.mp3',seconds:5.668583,reply:'Even my debt don borrow money!',replyFile:'counter-04.mp3',replySeconds:2.44,
    alternate:{reply:'Your papa! Your papa!',replyFile:'reply-10.mp3',replySeconds:2.81},
    captions:[[0,'If we have to borrow money, we borrow.'],[2.1,'It’s not…'],[3.25,'Borrowing is not a leprosy.']]},
  {file:'taunt-05.mp3',seconds:4.493063,reply:'I wan breathe, you don tax air!',replyFile:'counter-05.mp3',replySeconds:2.6,
    captions:[[0,'Let the poor breathe.'],[3.15,'Don’t suffocate them.']]},
  {file:'taunt-06.mp3',seconds:8.216,reply:'Na only me be sacrifice?',replyFile:'counter-06.mp3',replySeconds:1.8,
    captions:[[0,'I have asked you,'],[1.9,'my compatriots,'],[3.5,'to sacrifice a little more'],[5.9,'for the survival of our country.']]},
  {file:'taunt-07.mp3',seconds:5.539,reply:'Baby steps? See as you dey run!',replyFile:'counter-07.mp3',replySeconds:2.73,
    alternate:{reply:'No worry o! Make I catch you first!',replyFile:'reply-03.mp3',replySeconds:2.72},
    captions:[[0,'Baby steps of pain.'],[2.55,'Me too, I’m taking baby steps.']]},
  {file:'taunt-08.mp3',seconds:6.375,reply:'Na grammar we go chop?',replyFile:'counter-08.mp3',replySeconds:1.58,
    alternate:{reply:'No worry… Thunder fire you there!',replyFile:'reply-09.mp3',replySeconds:2.72},
    captions:[[0,'You remove hunger'],[2.9,'from poverty,'],[4.65,'you have defeated poverty.']]},
  {file:'taunt-09.mp3',seconds:5.241,reply:'Oya, manage am with us now!',replyFile:'counter-09.mp3',replySeconds:2.47,
    alternate:{reply:'Stop running! Make I catch you first!',replyFile:'reply-07.mp3',replySeconds:2.67},
    captions:[[0,'We may be hungry,'],[2.75,'but we can manage our hunger.']]},
  {file:'taunt-10.mp3',seconds:10.82,reply:'E don touch everybody!',replyFile:'counter-10.mp3',replySeconds:1.35,
    captions:[[0,'So many did not vote for me,'],[3.35,'and you are disappointed'],[6.1,'that your candidate is not where'],[9.15,'I stand now.']]},
  {file:'taunt-11.mp3',seconds:9.45,reply:'Second term? Abeg, first rest!',replyFile:'counter-11.mp3',replySeconds:2.64,
    alternate:{reply:'Stop running! Nothing serious!',replyFile:'reply-11.mp3',replySeconds:2.18},
    captions:[[0,'I’m a very stubborn politician.'],[3.91,'I just refuse to go.'],[7.06,'And I will campaign for my second term.']]}
]
export const replyWindow=4,boostSeconds=10
// The bonus starts immediately. Let the hit reaction finish before the comeback.
export const replyDelay=.5

// Cut the quote on a successful counter. Never resume it after the reply.
export function dialogue(talk,doubleUntil,now){
  const quote=taunts[talk.index]
  if(doubleUntil>now){
    const offset=now-(doubleUntil-boostSeconds+replyDelay)
    if(offset<0)return {line:'Yé!'}
    const response=talk.alternate&&quote.alternate||quote
    return offset<response.replySeconds?{file:response.replyFile,offset,line:response.reply}:{line:''}
  }
  if(now<talk.end){
    const offset=now-talk.start
    const line=quote.captions.findLast(([at])=>at<=offset)?.[1]??''
    return {file:quote.file,offset,line}
  }
  return {line:''}
}

export function updateTaunt(s){
  if(s.t<s.nextTalk)return
  const last=s.talk?.index
  const roll=()=>((s.talkSeed=Math.imul(s.talkSeed,1664525)+1013904223>>>0)/4294967296)
  // Seeded draws without replacement keep verified replays in sync.
  if(!s.talkPool?.length)s.talkPool=taunts.map((_,i)=>i)
  const choices=s.talkPool.filter(i=>i!==last)
  const index=choices[Math.floor(roll()*choices.length)]??s.talkPool[0]
  s.talkPool.splice(s.talkPool.indexOf(index),1)
  s.talk={index,start:s.t,end:s.t+taunts[index].seconds}
  if(taunts[index].alternate)s.talk.alternate=(s.talkSeed&0x6000)===0x6000
  s.nextTalk=s.talk.end+replyWindow+boostSeconds+3+roll()*9
  for(const p of s.players)p.talkHits=0
}
