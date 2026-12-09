const {contextBridge,ipcRenderer}=require('electron')
// The inert test page exposes exactly its ordinary, read-only history call.
contextBridge.exposeInMainWorld('a017History',{read:(scope)=>ipcRenderer.invoke('botWorks.launchHistory',scope)})
