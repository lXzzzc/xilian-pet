'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {seat,anchoredResize,seatY,position,activity,tapAction}=require('./logic.cjs')
const display={bounds:{x:-1920,y:0,width:1920,height:1080},workArea:{x:-1920,y:0,width:1920,height:1032}}
test('任务栏和显示器负坐标',()=>{
  const a=position({x:-60,y:10,width:288,height:288},display,true)
  assert.equal(a.x,-288)
  assert.ok(Math.abs(a.y+288*seat-1032)<1)
  for(const size of [192,240,288,360,432]) {
    const b=position(anchoredResize(a,size),display,true)
    assert.ok(b.y+b.height<=1080)
    assert.ok(b.y<=seatY(b,display))
    assert.ok(b.x+b.width<=0)
  }
})
test('互动、犯困和循环',()=>{
  const a=activity(()=>.2)
  let x='idle'
  const ids=Array.from({length:14},()=>x=a.next(x,true))
  assert.deepEqual(ids,['feet','idle','look','idle','butterfly','idle','idle','flow','doze','drift','sleep','sleep','sleep','sleep'])
  assert.equal(tapAction(x,'head'),'wake')
  a.reset()
  assert.equal(a.next('wake',true),'idle')
  assert.equal(a.next('idle',false),'idle')
  assert.equal(a.demo(),'flow')
  assert.equal(a.next('flow',false),'doze')
  a.reset()
  assert.equal(a.next('pet',true),'idle')
  assert.equal(tapAction('idle','head'),'pet')
  assert.equal(tapAction('idle','body'),'butterfly')
  assert.equal(tapAction('butterfly','body'),'stretch')
})



test('高清动作演示及唤醒',()=>{
  const {sequence}=require('./logic.cjs')
  const a=activity(()=>.15)
  let current=a.showcase()
  for (const id of sequence) {
    assert.equal(current,id)
    current=a.next(id,false,true)
  }
  assert.equal(current,'softblink')
  assert.equal(tapAction('dream','head',true),'rouse')
  assert.equal(tapAction('kicks','head',true),'nuzzle')
  a.reset()
  current='kicks'
  const seen=[]
  for(let j=0;j<34;j++){seen.push(current);current=a.next(current,true,true)}
  for(const id of ['watch','startle','bigyawn','nodoff','dream'])assert.ok(seen.includes(id))
  assert.equal(current,'dream')
  assert.equal(a.next('dream',false,true),'dream')
})

test('两组高清连播和自主轮换',()=>{
  const {latest,sequence}=require('./logic.cjs')
  const hd=require('./assets/actions.json').filter(a=>a.width===1080)
  assert.deepEqual(new Set(sequence),new Set(hd.map(a=>a.id)))
  assert.equal(latest.length,12)
  for(const seed of [.01,.34,.75,.9999]){
    const a=activity(()=>seed)
    let id=a.showcase(latest)
    for (const k of latest){assert.equal(id,k);id=a.next(k,false,true)}
    assert.equal(id,'softblink')
    id='kicks'
    const seen=[]
    for(let i=0;i<34;i++){
      id=a.next(id,true,true)
      if(latest.includes(id)) seen.push(id)
    }
    assert.deepEqual(seen.slice().sort(),latest.slice().sort())
    assert.equal(id,'dream')
  }
})

test('启动选项只在点击时写入，重开菜单读取系统状态',()=>{
  const {startupItem}=require('./logic.cjs')
  let status=false,writes=0
  const api={
    getLoginItemSettings:()=>({openAtLogin:status,executableWillLaunchAtLogin:status}),
    setLoginItemSettings:s=>{writes++;status=s.openAtLogin;assert.equal(s.path,'pet.exe');assert.equal(s.enabled,status)}
  }
  const menu=()=>startupItem(api,'pet.exe',()=>assert.fail())
  assert.equal(menu().checked,false)
  assert.equal(writes,0)
  menu().click({checked:true})
  assert.equal(menu().checked,true)
  menu().click({checked:false})
  assert.equal(menu().checked,false)
  assert.equal(writes,2)
})
test('彩蛋适配各种尺寸和屏幕边缘',()=>{
  const {sceneBounds,sceneShift,seat}=require('./logic.cjs')
  for(const size of [192,240,288,360,432]){
    for(const x of [-1920,-1200,-size]){
      const b={x,y:600,width:size,height:size}
      const r=sceneBounds(b,display.bounds)
      assert.equal(r.width*9,r.height*16)
      assert.ok(r.x>=-1920 && r.x+r.width<=0)
      const {dx,dy}=sceneShift(b,r)
      assert.ok(Math.abs(r.x+r.width*.725+dx-(x+size/2))<1)
      assert.ok(Math.abs(r.y+r.height*(374+648*seat)/1080+dy-(b.y+size*seat))<1)
      assert.ok(Math.abs(r.height*.6-size)<3)
    }
  }
})

test('Windows 自定义启动项以实际用户项为准，勾选和取消都能回读',()=>{
  const {startupItem}=require('./logic.cjs')
  const exe='C:\\Pets\\昔涟\\XilianSeat.exe'
  const entry={name:'XilianSeat',path:'c:/pets/昔涟/xilianseat.exe',scope:'user',args:[],enabled:true}
  let items=[],errors=0
  const api={
    getLoginItemSettings:()=>({openAtLogin:false,executableWillLaunchAtLogin:true,launchItems:items}),
    setLoginItemSettings:s=>{
      assert.deepEqual(s,{name:'XilianSeat',path:exe,args:[],openAtLogin:s.enabled,enabled:s.enabled})
      items=s.enabled?[entry]:[]
    }
  }
  const menu=()=>startupItem(api,exe,()=>errors++)
  const item=menu()
  item.checked=true
  item.click(item)
  assert.equal(item.checked,true)
  assert.equal(menu().checked,true)
  item.checked=false
  item.click(item)
  assert.equal(menu().checked,false)
  assert.equal(errors,0)
  items=[{enabled:false},{scope:'machine'},{path:'C:/other.exe'},{args:['--verify']},{name:'Another'}].map(x=>({...entry,...x}))
  assert.equal(menu().checked,false)
  api.setLoginItemSettings=()=>{}
  menu().click({checked:true})
  assert.equal(errors,1)
  api.setLoginItemSettings=()=>{throw Error('denied')}
  menu().click({checked:true})
  assert.equal(errors,2)
})

test('全部动作收录全部常规动作，彩蛋单列，菜单项不重名',()=>{
  const {actionList}=require('./logic.cjs')
  const clips=require('./assets/actions.json')
  const ids=actionList.map(a=>a.id)
  assert.deepEqual(ids.slice().sort(),clips.filter(a=>!a.special).map(a=>a.id).sort())
  assert.ok(!ids.includes('archer'))
  assert.equal(new Set(actionList.map(a=>a.label)).size,ids.length)
})
