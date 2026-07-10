const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  search: (query) => ipcRenderer.invoke('search', query),
  download: (item) => ipcRenderer.invoke('download', item),
  cancelDownload: (id) => ipcRenderer.invoke('cancel-download', id),
  getDownloadDir: () => ipcRenderer.invoke('get-download-dir'),
  chooseDownloadDir: () => ipcRenderer.invoke('choose-download-dir'),
  openDownloadDir: () => ipcRenderer.invoke('open-download-dir'),
  onDownloadProgress: (callback) => {
    ipcRenderer.on('download-progress', (_event, data) => callback(data));
  },
});
