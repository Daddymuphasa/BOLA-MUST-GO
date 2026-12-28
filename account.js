import {api} from './client.js'
const $=id=>document.getElementById(id)
const status=message=>$('status').textContent=message
const cash=n=>'₦'+Number(n).toLocaleString('en-US')
const date=n=>new Date(Number(n)).toLocaleString()
const short=s=>s.length>32?s.slice(0,8)+'…'+s.slice(-6):s
function el(tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
function table(head,rows){
  const t=document.createElement('table')
  const h=t.createTHead().insertRow()
  for(const name of head)h.append(el('th',name))
  const body=t.createTBody()
  for(const row of rows){
    const r=body.insertRow()
    for(const value of row)r.insertCell().append(value)
  }
  $('table').replaceChildren(rows.length?t:el('p','No completed runs yet.'))
}
function runs(rows,admin=false){
  table([...(admin?['Player']:[]),'Recovered','Mode','Hits','Distance','Trips','Time','Finished',...(admin?['Review']:[])],
    rows.map(r=>[...(admin?[short(r.label)]:[]),cash(r.cash),r.mode,r.hits,r.distance+' m',r.bumps,r.seconds+'s',date(r.finished),...(admin?[r.flagged||'—']:[])]))
}
async function login(proof,register,provider){
  if(register){
    await api('register',{proof})
    await loadWallets()
    status('Wallet verified and registered.')
    return
  }
  await api('login',{provider,proof})
  location.replace('/account.html')
}
function error(e){
  status(e.status===409?'That wallet or network is already registered.':e.status===503?'Account storage is temporarily unavailable. You can still play as a guest.':e.status===429?'Too many attempts. Try again in a minute.':e.status===403?'Administrator access required.':
    e.status===401?'Sign-in expired or invalid. Reload to sign in again.':'Could not complete the request. Please try again.')
}
async function wallet(provider,register=false){
  const eth=provider==='ethereum'
  const wallet=eth?window.ethereum:window.phantom?.solana||window.solana
  if(!wallet)return status('Open this page in '+(eth?'MetaMask or another Ethereum wallet.':'Phantom or another Solana wallet.'))
  const buttons=document.querySelectorAll('#signin button,#wallets button')
  buttons.forEach(b=>b.disabled=true)
  try{
    const address=eth?(await wallet.request({method:'eth_requestAccounts'}))[0]:(await wallet.connect()).publicKey.toString()
    const chain=eth?Number(await wallet.request({method:'eth_chainId'})):undefined
    const {payload}=await api(register?'walletChallenge':'challenge',{provider,address,chain})
    status('Check the domain, then sign the message in your wallet.')
    const bytes=new TextEncoder().encode(payload)
    if(eth){
      const hex='0x'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
      await login(await wallet.request({method:'personal_sign',params:[hex,address]}),register,provider)
    }else{
      const {signature}=await wallet.signMessage(bytes,'utf8')
      await login(btoa(String.fromCharCode(...signature)),register,provider)
    }
  }catch(e){if(e.code===4001)status('Sign-in cancelled.');else error(e)}
  finally{buttons.forEach(b=>b.disabled=false)}
}
async function loadWallets(){
  const {wallets}=await api('wallets')
  $('wallets').replaceChildren()
  for(const [network,name] of [['bsc','BNB Smart Chain'],['solana','Solana']]){
    const entry=wallets.find(w=>w.network===network)
    const row=el('div',''),action=el('button',entry?'Remove':'Register')
    row.append(el('strong',name),action)
    if(entry)row.append(el('code',entry.address))
    action.onclick=async()=>{
      if(!entry)return wallet(network==='bsc'?'ethereum':'solana',true)
      if(!confirm('Remove the '+name+' address from future airdrop exports?'))return
      try{await api('removeWallet',{network});await loadWallets();status('Address removed.')}catch(e){error(e)}
    }
    $('wallets').append(row)
  }
}
async function snapshot(){
  try{
    const data=await api('admin',{view:'airdrop'})
    const a=el('a','')
    a.download='private-wallets-'+data.generated.slice(0,10)+'.json'
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }catch(e){error(e)}
}
async function signIn(clientId){
  $('signin').hidden=false
  status('New here? Continue with Google to create your profile and save your scores.')
  for(const provider of ['ethereum','solana'])$(provider).onclick=()=>wallet(provider)
  if(!clientId){$('google').textContent='Google sign-in is awaiting setup.';return}
  const box=$('google')
  let loading
  function ready(){
    clearTimeout(loading)
    box.removeAttribute('aria-busy')
    box.removeEventListener('load',onFrameLoad,true)
  }
  function onFrameLoad(event){
    if(event.target.tagName==='IFRAME')ready()
  }
  const chooser='IdentityCredential' in window&&new URLSearchParams(location.search).get('google')==='chooser'
  $('googleHelp').hidden=false
  if(!chooser){
    $('googleMode').href='/account.html?google=chooser'
    $('googleMode').textContent='Try the browser account chooser'
  }
  $('googleMode').hidden=!('IdentityCredential' in window)
  $('copyAccount').onclick=async()=>{
    const url=location.origin+'/account.html'
    try{
      await navigator.clipboard.writeText(url)
      status('Link copied. Paste it in Chrome, Safari or Edge to open the game there.')
    }catch{status('Open this link in your browser — '+url)}
  }
  function retry(message){
    ready()
    const button=el('button','Retry Google sign-in')
    button.onclick=()=>location.reload()
    box.replaceChildren(el('p',message),button)
  }
  const started=Date.now()
  const library=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    const timer=setTimeout(reject,20000)
    script.src='https://accounts.google.com/gsi/client?hl=en'
    script.onload=()=>{clearTimeout(timer);resolve(window.google?.accounts?.id)}
    script.onerror=()=>{clearTimeout(timer);reject()}
    document.head.append(script)
  })
  try{
    const [id,{payload,expiresIn}]=await Promise.all([library,api('challenge',{provider:'google'})])
    let submitted=false,hint
    const expiry=setTimeout(()=>{
      clearTimeout(hint)
      submitted=true
      status('Your sign-in window expired. Please try again.')
      retry('Start a new Google sign-in.')
    },expiresIn*1000-(Date.now()-started))
    function opening(){
      if(submitted)return
      ready()
      status('Opening Google… Check for an account chooser or a new tab.')
      clearTimeout(hint)
      hint=setTimeout(()=>{
        status(chooser?'Nothing opened? Try the Google popup below or copy the link to your browser.':
          $('googleMode').hidden?'Nothing opened? Allow popups for this site or copy the link to your browser.':
            'Nothing opened? Try the account chooser below or allow popups for this site.')
      },5000)
    }
    id.initialize({client_id:clientId,nonce:payload,use_fedcm_for_button:chooser,callback:async response=>{
      if(submitted)return
      submitted=true
      clearTimeout(expiry)
      clearTimeout(hint)
      status('Checking your Google account…')
      box.textContent='Signing in with Google…'
      $('signin').inert=true
      try{
        if(!response?.credential)throw {reason:'google_verification'}
        await api('login',{provider:'google',proof:response.credential})
        const {user}=await api('me')
        if(user?.provider!=='google')throw {reason:'cookie'}
        history.replaceState(null,'','/account.html')
        showProfile(user).catch(error)
      }catch(e){
        $('signin').inert=false
        if(e.reason==='cookie')status('Your sign-in cookie is missing. Allow cookies for this site and try again.')
        else if(e.reason==='expired')status('This Google request expired or was already used. Please try again.')
        else if(e.reason==='google_unavailable')status('Could not reach Google to check your account. Try again shortly.')
        else if(e.reason==='google_verification')status('Google could not verify this sign-in. Please choose your account again.')
        else error(e)
        retry('Start a fresh Google sign-in to try again.')
      }
    }})
    // GIS can paint a placeholder before its cross-origin frame accepts taps.
    box.replaceChildren()
    box.setAttribute('aria-busy','true')
    box.addEventListener('load',onFrameLoad,true)
    loading=setTimeout(()=>{
      if(box.querySelector('iframe'))ready()
      else retry('Google could not display its sign-in button.')
    },12000)
    id.renderButton(box,{theme:'outline',size:'large',shape:'pill',text:'continue_with',locale:'en',
      width:Math.min(400,box.clientWidth),click_listener:opening})
  }catch(e){
    if(e?.status)error(e)
    retry('Google sign-in could not load. Check your connection or open this page in your browser.')
  }
}
let view='players',page=0,player='',request=0
async function show(next=view,index=page,filter=player){
  const seq=++request
  try{
    const {stats,rows,summary}=await api('admin',{view:next,page:index,player:filter,search:$('query').value})
    if(seq!==request)return
    view=next;page=index;player=filter
    $('records').hidden=false
    $('lookup').hidden=view!=='players'
    status(summary?summary.label+' · Player ID '+summary.id:'All players · updated '+new Date().toLocaleTimeString())
    $('stats').replaceChildren()
    const records=summary||stats
    for(const [name,value] of [summary?['Total hits',summary.total_hits]:['Players',stats.players],['Completed runs',records.games],['High score',cash(records.best)],['Total recovered',cash(records.total_cash)]]){
      const tile=document.createElement('div')
      tile.append(el('small',name),el('strong',value))
      $('stats').append(tile)
    }
    $('prev').disabled=!page
    $('next').disabled=rows.length<=25
    $('page').textContent='Page '+(page+1)
    for(const name of ['players','runs'])$(name).setAttribute('aria-pressed',String(name===view))
    if(view==='runs')runs(rows.slice(0,25),true)
    else table(['Player ↗','Sign-in','Best','Runs','Total recovered','Hits','Distance','Last run','Joined','Last login'],rows.slice(0,25).map(r=>{
      const link=el('button',short(r.label))
      link.title=r.label
      link.onclick=()=>show('runs',0,r.id)
      return [link,r.provider,cash(r.best),r.games,cash(r.total_cash),r.total_hits,r.total_metres+' m',r.last_run?date(r.last_run):'—',date(r.joined),date(r.last_login)]
    }))
    if(view==='players'&&!rows.length)$('table').replaceChildren(el('p','No matching players.'))
  }catch(e){$('records').hidden=true;error(e)}
}
async function init(){
  const {user,google}=await api('me')
  if($('records')){
    if(!user?.admin)return status('Sign in with the authorized Google account under My account.')
    $('players').onclick=()=>show('players',0,'')
    $('export').onclick=snapshot
    $('lookup').onsubmit=e=>{e.preventDefault();show('players',0,'')}
    $('runs').onclick=()=>show('runs',0,'')
    $('refresh').onclick=()=>show()
    $('next').onclick=()=>show(view,page+1)
    $('prev').onclick=()=>show(view,page-1)
    return show()
  }
  if(!user)return signIn(google)
  return showProfile(user)
}
async function showProfile(user){
  $('signin').hidden=true
  $('title').textContent='My runs'
  $('admin').hidden=!user.admin
  status(user.label+' · Last 25 verified runs')
  $('history').hidden=false
  $('logout').onclick=()=>api('logout').then(()=>location.replace('/')).catch(error)
  await Promise.all([api('history').then(data=>runs(data.runs)),loadWallets()])
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
init().catch(error)
