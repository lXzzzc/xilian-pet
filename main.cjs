'use strict'
const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { position, anchoredResize, activity, tapAction, seatY, latest, actionList, sceneBounds, sceneShift, startupItem } = require('./logic.cjs')
const actions = require('./assets/actions.json')
const qa = process.argv.includes('--verify')
const base = path.join(app.getPath('appData'), qa ? 'Xilian-Sitting-QA' : 'Xilian-Sitting')
app.setPath('userData', base)
const settingsFile = path.join(base, 'window.json')
const original = path.join(__dirname, 'source', '昔涟-Q版原图.png')
let win, tray, drag, ignore = false, current = 'idle', paused = false
const routine=activity()
let reserved=null
let normal=null
const verification={}
// Keep logical bounds to avoid accumulating display scale rounding on every restore.
let logical
function square(){return normal || logical || win.getBounds()}
function applyRect(next){
  const now=win.getBounds()
  const resize=now.width!==next.width || now.height!==next.height
  if(resize) win.setResizable(true)
  win.setBounds(next)
  if(resize) win.setResizable(false)
}
function layout(id){
  if(id==='archer' && !normal){
    normal=square()
    if(qa) verification.before=win.getBounds()
    applyRect(sceneBounds(normal,screen.getDisplayMatching(normal).bounds))
    win.webContents.send('sceneShift',sceneShift(normal,win.getBounds()))
    if(qa) verification.scene=win.getBounds()
  }else if(id!=='archer' && normal){
    const restore=normal
    normal=null
    applyRect(restore)
    if(qa) verification.restored=win.getBounds()
  }
}
let cfg = { hd:true, dock:true, size: 192, pinned: true, random: true }
const sizes = [192, 240, 288, 360, 432]
try {
  const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'))
  if (sizes.includes(saved.size)) cfg.size = saved.size
  for (const key of ['pinned', 'random','dock']) if (typeof saved[key] === 'boolean') cfg[key] = saved[key]
  if (Number.isInteger(saved.x) && Number.isInteger(saved.y)) Object.assign(cfg, { x: saved.x, y: saved.y })
} catch {}
function save() {
  if (qa || !win || win.isDestroyed()) return
  const { x, y } = square()
  fs.writeFileSync(settingsFile, JSON.stringify({ ...cfg, x, y }))
}
function enterBounds(bounds) {
  const next = position(bounds,screen.getDisplayMatching(bounds),cfg.dock && !drag)
  logical=next
  if(normal){
    normal=next
    applyRect(sceneBounds(next,screen.getDisplayMatching(next).bounds))
    win.webContents.send('sceneShift',sceneShift(next,win.getBounds()))
  }else applyRect(next)
}
function home() {
  const area = screen.getPrimaryDisplay().workArea
  cfg.dock = true
  enterBounds({ x: area.x + area.width - cfg.size - 210, y: area.y + area.height - cfg.size - 12,
    width: cfg.size, height: cfg.size })
}
function through(value) {
  if (ignore === value) return
  ignore = value
  win.setIgnoreMouseEvents(value, value ? { forward: true } : {})
}
function show() {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.showInactive()
  win.webContents.send('pause', paused)
}
function play(id) {
  if (!actions.some(item => item.id === id)) return
  reserved=null
  if (paused) win.webContents.send('pause', false)
  paused = false
  win.webContents.send('play', id)
}
function menu() {
  return Menu.buildFromTemplate([
    { label: '昔涟   ·   ' + actions.find(a => a.id === current).label, enabled: false },
    { type: 'separator' },
    { label:'特别彩蛋 · 流光一箭', click:()=>{routine.reset(); if(!qa) show(); play('archer')} },
    { label:'全部动作', submenu: actionList.map(({id,label})=>({
      id, label, type:'checkbox', checked:current===id,
      click:()=>{routine.reset(); if(!qa) show(); play(id)}
    })) },
    { label: '自主活动', type: 'checkbox', checked: cfg.random, click: item => { cfg.random = item.checked; reserved=null; routine.reset(); save() } },
    { label: paused ? '继续播放' : '暂停播放', click: () => { paused = !paused; win.webContents.send('pause', paused) } },
    { label: '显示大小', submenu: sizes.map(size => ({ label: size + ' px', type: 'radio', checked: size === cfg.size,
      click: () => { cfg.size = size; enterBounds(anchoredResize(square(), size)); save() } })) },
    startupItem(app,process.execPath,()=>setImmediate(()=>{
      // A synchronous dialog from a native popup can block the next clip indefinitely.
      if(tray && !tray.isDestroyed()) tray.displayBalloon({
        title:'昔涟 · 未能确认开机自启动设置', iconType:'warning', noSound:true,
        content:'请在 Windows 设置 → 应用 → 启动中检查昔涟的启动状态。'
      })
    })),
    { label: '始终置顶', type: 'checkbox', checked: cfg.pinned,
      click: item => { cfg.pinned = item.checked; win.setAlwaysOnTop(cfg.pinned,'screen-saver'); save() } },
    { label: '坐回任务栏', click: () => { home(); show(); save() } },
    { label: win.isVisible() ? '暂时隐藏' : '显示桌宠', click: toggle },
    { type: 'separator' },
    { label: '退出昔涟', click: () => app.quit() }
  ])
}
function toggle() {
  if (!win.isVisible()) return show()
  win.webContents.send('pause', true)
  win.hide()
}
function bind() {
  const event = (name, handler) => ipcMain.on(name, (e, ...args) => {
    if (e.sender === win.webContents) handler(...args)
  })
  event('through', v => { if (!drag) through(!!v) })
  event('menu', () => { drag = null; through(false); menu().popup({ window: win }) })
  event('down', () => { through(false); drag = { start: screen.getCursorScreenPoint(), bounds: square() } })
  event('move', () => {
    if (!drag) return
    const p = screen.getCursorScreenPoint(), {start,bounds} = drag
    enterBounds({ ...bounds, x: bounds.x + p.x - start.x, y: bounds.y + p.y - start.y })
  })
  event('up', tap => {
    if (!drag) return
    drag = null
    if (!tap) {
      const b=square()
      cfg.dock=Math.abs(b.y-seatY(b,screen.getDisplayMatching(b)))<=32
      enterBounds(b)
      save()
    } else {
      routine.reset()
      play(tapAction(current,tap,cfg.hd))
    }
  })
  event('current', id => { if (actions.some(a => a.id === id)){layout(id); current=id} })
  event('warm', id => {
    if (id!==current || reserved || paused) return
    reserved={from:id, next:routine.next(id,cfg.random,cfg.hd)}
    win.webContents.send('prepare',reserved)
  })
  event('next', id => {
    if (id === current && !paused) play(reserved?.from===id ? reserved.next : routine.next(current,cfg.random,cfg.hd))
  })
}
function create() {
  win = new BrowserWindow({ width: cfg.size, height: cfg.size, frame: false, transparent: true,
    hasShadow: false, alwaysOnTop: cfg.pinned, show: false, skipTaskbar: true, resizable: false,
    maximizable: false, fullscreenable: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      nodeIntegration: false, contextIsolation: true, backgroundThrottling: false } })
  win.setMenu(null)
  win.setAlwaysOnTop(cfg.pinned,'screen-saver')
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  if (cfg.x !== undefined) enterBounds({ x: cfg.x, y: cfg.y, width: cfg.size, height: cfg.size })
  else home()
  bind()
  screen.on('display-removed', () => enterBounds(square()))
  screen.on('display-metrics-changed', () => enterBounds(square()))
  win.on('close', save)
  if (!qa) {
    tray = new Tray(nativeImage.createFromPath(original).resize({width:32,height:32}))
    tray.setToolTip('昔涟任务栏版  ·  单击显示或隐藏，右键选择动作')
    tray.on('click', toggle)
    tray.on('right-click', () => tray.popUpContextMenu(menu()))
    win.once('ready-to-show', show)
  }
  win.loadFile(path.join(__dirname, 'index.html'), {query: {special:process.argv.includes('--archer')?'1':'0',verify: qa ? '1' : '0', hd: cfg.hd?'1':'0'}})
  if (qa) {
    ipcMain.on('qaPause', (_,v) => {
      if(v==='startup'){
        const entry=menu().items.find(i=>i.label==='开机自启动')
        if(!entry?.enabled) throw Error('无法读取开机自启动设置')
        verification.startupAtPlay=entry.checked
        win.webContents.send('startupChecked',entry.checked)
        return
      }
      if(v==='archer'){
        menu().items.find(i=>i.label==='特别彩蛋 · 流光一箭').click()
        return
      }
      if(v==='latest'){
        play(routine.showcase(latest))
        return
      }
      if(typeof v==='string' && v.startsWith('action:')){
        const submenu=menu().items.find(i=>i.label==='全部动作').submenu
        submenu.getMenuItemById(v.slice(7)).click()
        return
      }
      paused = !!v
      win.webContents.send('pause',paused)
    })
    const report = path.join(base,'qa.json')
    const finish = (result,code) => { fs.writeFileSync(report,JSON.stringify(result,null,2)); app.exit(code) }
    ipcMain.once('report', (_,result) => {
      const bounds=win.getBounds()
      const options=menu().items
      verification.startup=options.find(i=>i.label==='开机自启动')?.checked
      verification.special=options.some(i=>i.label==='特别彩蛋 · 流光一箭')
      verification.labels=options.filter(i=>i.label).map(i=>i.label)
      verification.actions=options.find(i=>i.label==='全部动作').submenu.items.map(i=>i.id)
      result.verification=verification
      options.find(o => o.label === '显示大小').submenu.items[3].click()
      const after = win.getBounds()
      const resized = Math.abs(after.width - 360) <= 1
      enterBounds(bounds)
      const expected=position(bounds,screen.getDisplayMatching(bounds),true)
      const aligned=Math.abs(bounds.y-expected.y)<=1
      const v=verification
      const sceneOK=v.special && typeof v.startup==='boolean' && v.scene?.width>v.scene?.height*1.7 && ['x','y','width','height'].every(key=>Math.abs(v.restored?.[key]-v.before?.[key])<=2)
      finish({result,bounds,after,resized,expected,aligned,sceneOK,top:win.isAlwaysOnTop()},result.error || !sceneOK || !aligned || !resized ? 1 : 0)
    })
    setTimeout(() => finish({error:'timeout'},1),72000)
  }
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', show)
  app.whenReady().then(create)
  app.on('window-all-closed', () => app.quit())
}



