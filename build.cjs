'use strict'
const path = require('node:path')
const fs = require('node:fs')
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('请在 Windows x64 环境下构建')
const runtime = path.dirname(require('electron'))
const out = path.join(__dirname, 'dist', '昔涟任务栏桌宠')
const dest = path.join(out, 'resources', 'app')
const actions = require('./assets/actions.json')
fs.mkdirSync(dest, {recursive:true})
fs.cpSync(runtime, out, {recursive:true, filter:file=>!['default_app.asar','electron.exe'].includes(path.basename(file))})
fs.copyFileSync(path.join(runtime, 'electron.exe'), path.join(out, 'XilianSeat.exe'))
const files = ['source/昔涟-Q版原图.png','package.json','logic.cjs','main.cjs','preload.cjs',
  'index.html','stage.js','stage.css','assets/actions.json',...actions.map(a=>'assets/'+a.file)]
for (const f of files) {
  fs.mkdirSync(path.dirname(path.join(dest,f)), {recursive:true})
  fs.copyFileSync(path.join(__dirname,f),path.join(dest,f))
}
fs.copyFileSync(path.join(__dirname,'使用说明.txt'),path.join(out,'使用说明.txt'))
console.log(path.join(out,'XilianSeat.exe'))
