'use strict'
const videos = [...document.querySelectorAll('video')]
const poster = document.querySelector('#fallback')
const { send, listen } = window.pet
const params=new URLSearchParams(location.search)
const test = params.get('verify')==='1'
const probe = document.createElement('canvas')
probe.width = probe.height = 96
const ctx = probe.getContext('2d', {willReadFrequently: true})
let active = null, held = null, paused = false, generation = 0, cancel
let warmed=null, warming=false, switching=false, hits=0, testEnds=false, finishedAt=0
const timings=[]
let current = '', library = [], pixels, over = null, point
function prepare(v, file) {
  return new Promise((resolve,reject) => {
    const clear = () => { clearTimeout(timer); v.onloadeddata = v.onerror = null; cancel = null }
    const fail = () => { clear(); reject(Error('解码失败 ' + file)) }
    const timer = setTimeout(fail, 8000)
    cancel = () => { clear(); resolve() }
    v.onloadeddata = () => { clear(); resolve() }
    v.onerror = fail
    v.muted = true
    v.src = 'assets/' + file
    v.load()
  })
}
async function switchTo(id) {
  switching=true
  const request = ++generation
  cancel?.()
  const next = videos[active === videos[0] ? 1 : 0]
  try {
    const clip = library.find(a => a.id === id)
    if (!clip || !/^[a-z]+\.webm$/.test(clip.file)) throw Error('未知动作')
    const ready=warmed
    warmed=null
    if (ready?.video===next && ready.id===id && next.readyState>=2) hits++
    else await prepare(next,clip.file)
    if (request !== generation) return
    if (!paused) await next.play()
    if (request !== generation) return
    active?.pause()
    active?.classList.remove('active')
    next.classList.add('active')
    active = next
    next.style.transform=''
    shiftX=shiftY=0
    if(testEnds && finishedAt){timings.push(Math.round(performance.now()-finishedAt)); finishedAt=0}
    warming=false
    current = id
    poster.hidden = true
    send('current', id)
    readMask()
  } catch (e) {
    if (request !== generation) return
    if (test) throw e
    if (id !== 'idle') return switchTo('idle')
    active?.classList.remove('active')
    active = null
    poster.hidden = false
  } finally { if (request===generation) switching=false }
}
// If the window was clamped to a display edge, ease from the original
// seat to the scene position before the opponent enters. Reverse on return.
let shiftX=0,shiftY=0,shiftJob=0
listen('sceneShift',({dx,dy})=>{
  cancelAnimationFrame(shiftJob)
  const v=active
  function update(){
    if(!v || active!==v || current!=='archer')return
    const part=Math.max(0,Math.min(1,v.currentTime/.75,(v.duration-v.currentTime)/.63))
    const weight=1-part*part*(3-2*part)
    shiftX=dx*weight
    shiftY=dy*weight
    v.style.transform=weight && (dx||dy) ? 'translate('+shiftX+'px,'+shiftY+'px)' : ''
    if(!v.ended && (dx||dy))shiftJob=requestAnimationFrame(update)
  }
  update()
})
function readMask() {
  if (!active || active.readyState < 2) return
  ctx.clearRect(0,0,96,96)
  ctx.drawImage(active,0,0,96,96)
  const mask = ctx.getImageData(0,0,96,96).data
  if (!mask[(48*96+(current==="archer"?69:48))*4+3]) return
  pixels = mask
  if (point && !held) hit(point)
}
function hit(e) {
  const x = Math.floor((e.clientX-shiftX) * 96 / innerWidth)
  const y = Math.floor((e.clientY-shiftY) * 96 / innerHeight)
  const inside = x>=0 && x<96 && y>=0 && y<96 && (!pixels || pixels[(y*96+x)*4+3]>42)
  if (inside !== over) { over = inside; send('through', !inside) }
  return inside
}
window.addEventListener('mousemove', e => {
  point = e
  if (!held) return hit(e)
  if (Math.hypot(e.screenX-held.x,e.screenY-held.y)>4) held.moved = true
  if (held.moved) send('move')
})
window.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !hit(e)) return
  document.body.setPointerCapture(e.pointerId)
  held = {x:e.screenX,y:e.screenY, zone: e.clientY/innerHeight < .56 ? 'head' : 'body'}
  send('down')
})
function release(cancelled) {
  if (!held) return
  send('up', cancelled || held.moved ? null : held.zone)
  held = null
  point = null
}
window.addEventListener('pointerup', () => release(false))
window.addEventListener('pointercancel', () => release(true))
window.addEventListener('blur', () => release(true))
document.addEventListener('contextmenu', e => { e.preventDefault(); send('menu') })
// Decode the next opener on the hidden video while the current clip settles.
listen('prepare', ({from,next:id})=>{
  if(switching || current!==from || !active || active.ended) return
  const video=videos.find(v=>v!==active)
  const clip=library.find(a=>a.id===id)
  if(!clip || !/^[a-z]+\.webm$/.test(clip.file)) return
  const token=generation
  video.muted=true
  video.onloadeddata=()=>{
    video.onloadeddata=null
    if(token===generation && video!==active) warmed={id,video}
  }
  video.src='assets/'+clip.file
  video.load()
})
for(const v of videos) v.ontimeupdate=()=>{
  if((!test || testEnds) && v===active && !paused && !switching && !warming && !v.ended &&
      v.duration-v.currentTime<.72) {
    warming=true
    send('warm',current)
  }
}
for (const v of videos) v.onended=() => {
  if(testEnds && v===active) finishedAt=performance.now()
  if (v === active && (!test || testEnds) && !paused && !switching) send('next',current)
}
listen('play', id => { void switchTo(id) })
listen('pause', value => {
  paused = value
  if (!active) return
  if (value) active.pause()
  else if (active.ended) send('next',current)
  else if (active.paused) active.play().catch(() => {})
})
setInterval(() => { if (!document.hidden && !paused && !held) readMask() },110)
async function verify() {
  const waitFor = async check => {
    for(let i=0;i<60;i++) {
      if (check()) return
      await new Promise(r=>setTimeout(r,35))
    }
    throw Error('点击或暂停检查失败 ' + current)
  }
  const results=[]
  for (const clip of library) {
    await switchTo(clip.id)
    await waitFor(()=>active.currentTime>.12)
    readMask()
    if (active.videoWidth !== (clip.width||640) || active.videoHeight !== (clip.height||clip.width||640) || active.currentTime <= 0 || pixels[3] !== 0 ||
        pixels[(48*96+(clip.special?69:48))*4+3]<100 || videos.filter(v=>!v.paused).length !== 1) throw Error('渲染检查失败 '+clip.id+' '+JSON.stringify([clip.width,active.videoWidth,active.videoHeight,active.currentTime,pixels[3],pixels[(48*96+(clip.special?69:48))*4+3],videos.filter(v=>!v.paused).length]))
    results.push({id:clip.id, width:active.videoWidth, time:active.currentTime, corner:pixels[3], center:pixels[(48*96+(clip.special?69:48))*4+3]})
  }
  await Promise.all(library.map(item => switchTo(item.id)))
  if (current !== library.at(-1).id) throw Error('切换顺序错误')
  await waitFor(()=>active.currentTime>.08)
  readMask()
  if (hit({clientX:1,clientY:1}) || !hit({clientX:innerWidth/2,clientY:innerHeight/2})) throw Error('命中检测失败 '+[innerWidth,innerHeight,pixels[3],pixels[(48*96+48)*4+3]])
  await switchTo('dream')
  send('down'); send('up','head')
  await waitFor(()=>current==='rouse')
  await switchTo('sleep')
  for (const [zone,expected] of [['head','wake'],['head',params.get('hd')==='1'?'nuzzle':'pet'],['body','butterfly'],['body','stretch']]) {
    send('down')
    send('up',zone)
    await waitFor(()=>current===expected)
  }
  send('down')
  send('move')
  send('up',null)
  const beforeSettings=active.currentTime
  let checked
  listen('startupChecked',value=>{checked=value})
  send('qaPause','startup')
  await waitFor(()=>typeof checked==='boolean' && active.currentTime>beforeSettings+.25)
  send('qaPause',true)
  await waitFor(()=>active.paused)
  send('qaPause',false)
  await waitFor(()=>!active.paused)
  send('next',current)
  await waitFor(()=>current===(params.get('hd')==='1'?'kicks':'idle'))
  const batch=library.filter(c=>c.batch===2).map(c=>c.id)
  const demoIds=library.filter(c=>!c.special).map(c=>c.id)
  for (const id of demoIds){
    send('qaPause','action:'+id)
    await waitFor(()=>current===id && active.currentTime>.05)
  }
  testEnds=true
  send('qaPause','latest')
  for(const [i,id] of batch.entries()) {
    await waitFor(()=>current===id && active.currentTime>.05)
    if(i+1<batch.length){
      active.currentTime=active.duration-.8
      await waitFor(()=>current===batch[i+1])
    }
  }
  if(hits<batch.length-1 || timings.length!==batch.length-1) throw Error('预加载切换失败')
  send('qaPause','archer')
  await waitFor(()=>current==='archer' && active.currentTime>.08 && innerWidth>1.65*innerHeight)
  readMask()
  if(!hit({clientX:innerWidth*.725+shiftX,clientY:innerHeight*.55+shiftY})){throw Error('彩蛋命中检查失败')}
  const clip=active,wall=performance.now(),begin=clip.currentTime
  const stats={duration:clip.duration,rate:clip.playbackRate}
  while(current==='archer' && clip.currentTime<clip.duration-.2){
    if(performance.now()-wall>24000)throw Error('彩蛋播放超时')
    await new Promise(r=>setTimeout(r,75))
  }
  stats.elapsed=(performance.now()-wall)/1000
  stats.media=clip.currentTime-begin
  const quality=clip.getVideoPlaybackQuality()
  stats.decoded=quality.totalVideoFrames
  stats.dropped=quality.droppedVideoFrames
  if(stats.rate!==1 || Math.abs(stats.duration-15.2)>.04 || Math.abs(stats.elapsed-stats.media)>2)throw Error('播放速率异常 '+JSON.stringify(stats))
  await waitFor(()=>current===(params.get('hd')==='1'?'kicks':'idle') && Math.abs(innerWidth-innerHeight)<3)
  send('report',{stats,clips:results,menu:demoIds,batch,hits,timings,taps:true,mask:true,pause:true,returnToIdle:true})
}
async function init() {
  library = await (await fetch('assets/actions.json')).json()
  if (test) return verify()
  await switchTo(params.get('special')==='1'?'archer':params.get('hd')==='1'?'kicks':'flow')
}
init().catch(error => { if (test) send('report',{error:String(error)}) })



