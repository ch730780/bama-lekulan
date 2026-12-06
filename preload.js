// "הגשר": מגדיר בדיוק מה החלון מורשה לבקש מהתהליך הראשי.
// בחלון זה זמין בתור window.bama
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bama', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  backupCreate: (reason) => ipcRenderer.invoke('backup:create', reason),
  backupList: () => ipcRenderer.invoke('backup:list'),
  backupRestore: (name) => ipcRenderer.invoke('backup:restore', name),
  backupOpenFolder: () => ipcRenderer.invoke('backup:openFolder'),
  importPickFile: () => ipcRenderer.invoke('import:pickFile')
});
