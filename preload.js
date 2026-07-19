const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studyTracker', {
  toggleTimer: (subjectId, tag) => ipcRenderer.invoke('timer:toggle', subjectId, tag),
  getState: () => ipcRenderer.invoke('timer:getState'),
  getWeeklyStats: () => ipcRenderer.invoke('stats:getWeekly'),
  getTodayStats: () => ipcRenderer.invoke('stats:getToday'),
  
  updateSession: (id, durationSeconds, tag) => ipcRenderer.invoke('session:update', id, durationSeconds, tag),
  deleteSession: (id) => ipcRenderer.invoke('session:delete', id),
  deductIdleTime: (seconds) => ipcRenderer.invoke('timer:deductIdle', seconds),

  onStateUpdated: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('state:updated', listener);
    return () => ipcRenderer.removeListener('state:updated', listener);
  },

  onIdleDetected: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('idle:resumed', listener);
    return () => ipcRenderer.removeListener('idle:resumed', listener);
  }
});