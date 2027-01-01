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
test('素材、菜单与文件只包含两批原片和流光一箭',()=>{
  const fs=require('node:fs')
  const clips=require('./assets/actions.json')
  const expected='archer softblink watch bigyawn nodoff dream wave pat wink breeze ribbon shy invite hum shake sneeze chilly cheer'.split(' ')
  assert.deepEqual(clips.map(c=>c.id),expected)
  assert.deepEqual(clips.filter(c=>c.special).map(c=>c.id),['archer'])
  assert.deepEqual(clips.map(c=>c.file),expected.map(id=>id+'.webm'))
  assert.deepEqual(fs.readdirSync(__dirname+'/assets').filter(f=>f.endsWith('.webm')).sort(),clips.map(c=>c.file).sort())
})
test('每个动作的点击、唤醒、关闭自主活动和播放结束都只使用现有原片',()=>{
  const ids=require('./assets/actions.json').map(c=>c.id)
  for (const id of ids){
    for(const zone of ['head','body']) assert.ok(ids.includes(tapAction(id,zone)))
    for(const auto of [true,false]) assert.ok(ids.includes(activity().next(id,auto)))
  }
  assert.equal(tapAction('dream','head'),'softblink')
  assert.equal(tapAction('nodoff','body'),'softblink')
  assert.equal(tapAction('softblink','head'),'shy')
  assert.equal(tapAction('shy','head'),'wink')
  assert.equal(tapAction('softblink','body'),'wave')
  assert.equal(tapAction('wave','body'),'cheer')
  assert.equal(activity().next('archer',true),'softblink')
  assert.equal(activity().next('softblink',false),'softblink')
})
test('两批视频自主轮换和入睡',()=>{
  const {latest}=require('./logic.cjs')
  assert.equal(latest.length,12)
  for(const seed of [.01,.34,.75,.9999]){
    const a=activity(()=>seed)
    let id=a.showcase(latest)
    for (const k of latest){assert.equal(id,k);id=a.next(k,false)}
    assert.equal(id,'softblink')
    const seen=[]
    for(let i=0;i<34;i++){
      id=a.next(id,true)
      seen.push(id)
    }
    assert.deepEqual(seen.filter(k=>latest.includes(k)).sort(),latest.slice().sort())
    assert.deepEqual(seen.slice(28,32),['bigyawn','nodoff','dream','dream'])
    assert.ok(seen.includes('watch'))
    a.reset()
    assert.equal(a.next('dream',false),'dream')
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
