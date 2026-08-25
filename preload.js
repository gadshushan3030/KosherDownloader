const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  search: (query) => ipcRenderer.invoke('search', query),
  download: (item) => ipcRenderer.invoke('download', item),
  cancelDownload: (id) => ipcRenderer.invoke('cancel-download', id),
  getDownloadHistory: () => ipcRenderer.invoke('get-download-history'),
  clearDownloadHistory: () => ipcRenderer.invoke('clear-download-history'),
  getDownloadDir: () => ipcRenderer.invoke('get-download-dir'),
  chooseDownloadDir: () => ipcRenderer.invoke('choose-download-dir'),
  openDownloadDir: () => ipcRenderer.invoke('open-download-dir'),
  openPath: (targetPath) => ipcRenderer.invoke('open-path', targetPath),
  openDownloadedFile: (filePath) => ipcRenderer.invoke('open-downloaded-file', filePath),
  setLanguage: (lang) => ipcRenderer.invoke('set-language', lang),
  onDownloadState: (callback) => {
    ipcRenderer.on('download-state', (_event, data) => callback(data));
  },
  onEngineState: (callback) => {
    ipcRenderer.on('engine-state', (_event, data) => callback(data));
  },
});
