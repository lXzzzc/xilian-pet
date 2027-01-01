'use strict'

const seat = 1080 / 1254
function fitWindow(bounds, area) {
  const width = Math.min(bounds.width, area.width)
  const height = Math.min(bounds.height, area.height)
  const clamp = (n, low, high) => Math.min(high, Math.max(low, Math.round(n)))
  return { x: clamp(bounds.x, area.x, area.x + area.width - width),
    y: clamp(bounds.y, area.y, area.y + area.height - height), width, height }
}
function anchoredResize(b, size) {
  return { x: Math.round(b.x + (b.width - size) / 2),
    y: Math.round(b.y + (b.height - size)*seat), width:size, height:size }
}
function seatY(b, display) {
  const area=display.workArea
  return Math.round(area.y+area.height-seat*b.height)
}
function position(b, display, dock) {
  const y = dock ? seatY(b,display) : b.y
  return fitWindow({...b,y}, display.bounds)
}
const actions = require('./assets/actions.json')
const actionList = actions.filter(a=>!a.special)
  .sort((a,b)=>Number(b.width===1080)-Number(a.width===1080))
  .map(({id,label})=>({id,label:id==='pet' ? label+'（经典）' : label}))
const latest = actions.filter(a=>a.batch===2).map(a=>a.id)
const sequence = ['kicks','nuzzle','softblink','watch','startle',...latest,'bigyawn','nodoff','dream','rouse']
function tapAction(current,zone,hd=false) {
  if (['dream','nodoff'].includes(current)) return 'rouse'
  if (['sleep','drift','doze'].includes(current)) return 'wake'
  if (zone==='head') return hd ? 'nuzzle' : 'pet'
  return current==='butterfly' ? 'stretch' : 'butterfly'
}
const bedtime=['flow','doze','drift','sleep']
function activity(random=Math.random) {
  let turns=0, queue=[], bag=[]
  function reset(){ turns=0; queue=[] }
  function demo(){ reset(); queue=bedtime.slice(1); return bedtime[0] }
  function showcase(ids=sequence){
    reset()
    queue=ids.slice(1)
    return ids[0]
  }
  function next(id,auto,hd=false) {
    if(queue.length) return queue.shift()
    if(id==='nodoff'||id==='dream') return 'dream'
    if(hd && !['drift','sleep'].includes(id)){
      if(!auto) return 'softblink'
      if(!['kicks','softblink'].includes(id)) return turns%2 ? 'softblink' : 'kicks'
      turns++
      if(turns===4) return 'watch'
      if(turns===10) return 'startle'
      if(turns>=15){ reset(); queue=['nodoff','dream']; return 'bigyawn' }
      if(!bag.length) bag=latest.slice()
      return bag.splice(Math.floor(random()*bag.length),1)[0]
    }
    if(id==='sleep'||id==='drift') return 'sleep'
    if(!auto || id!=='idle') return 'idle'
    turns++
    if(turns===1) return 'feet'
    if(turns===2) return 'look'
    if(turns===3) return random()<.55 ? 'butterfly' : 'stretch'
    if(turns===4) return 'idle'
    return demo()
  }
  return {next,reset,demo,showcase}
}
module.exports={actionList,seat,fitWindow,anchoredResize,seatY,position,activity,tapAction,sequence,latest}


// Match the seated figure in the wide clip to the ordinary square pet.
// The caller retains the original rectangle even when the screen edge clamps the scene.
// Both end poses are the ordinary idle opener in a 648 px square at (1068,374).
const anchorX=1392/1920, anchorY=(374+648*seat)/1080
function sceneBounds(b,area) {
  const unit=Math.max(1,Math.min(Math.round(b.height/5.4),Math.floor(area.width/16),Math.floor(area.height/9)))
  const width=unit*16,height=unit*9
  return fitWindow({width,height,x:b.x+b.width*.5-width*anchorX,y:b.y+b.height*seat-height*anchorY},area)
}
function sceneShift(b,r) {
  const dx=(b.x+b.width*.5)-(r.x+r.width*anchorX)
  const dy=(b.y+b.height*seat)-(r.y+r.height*anchorY)
  return {dx: Math.abs(dx)<1?0:dx,dy:Math.abs(dy)<1?0:dy}
}
module.exports.sceneShift=sceneShift
function startupItem(api,exe,report) {
  const launch={path:exe,args:[]}
  const name='XilianSeat'
  const canonical=path=>path.replaceAll('/','\\').toLowerCase()
  function read(){
    const state=api.getLoginItemSettings(launch)
    // Windows can report openAtLogin=false for a custom Run value name.
    // Verify the exact per-user entry we own, including Task Manager's enabled flag.
    if(Array.isArray(state.launchItems)) return state.launchItems.some(item=>
      item.scope==='user' && item.name===name && item.enabled===true &&
      typeof item.path==='string' && canonical(item.path)===canonical(exe) &&
      item.args?.length===0)
    return !!state.openAtLogin && state.executableWillLaunchAtLogin!==false
  }
  let active=false
  try { active=read() } catch { return {label:'开机自启动',type:'checkbox',checked:false,enabled:false} }
  return {label:'开机自启动',type:'checkbox',checked:active,click:item=>{
    const on=item.checked
    try {
      api.setLoginItemSettings({...launch,name,openAtLogin:on,enabled:on})
      item.checked=read()
    } catch { item.checked=active; return report() }
    if(item.checked!==on) report()
  }}
}
module.exports.sceneBounds=sceneBounds
module.exports.startupItem=startupItem
