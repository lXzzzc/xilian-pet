'use strict'
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('pet', {
  send: (name, value) => {
    if (['down','move','up','through','menu','current','next','warm','report','qaPause'].includes(name)) ipcRenderer.send(name,value)
  },
  listen: (name, fn) => {
    if (name === 'play' || name === 'pause' || name === 'prepare' || name === 'sceneShift' || name === 'startupChecked') ipcRenderer.on(name, (_, value) => fn(value))
  }
})

