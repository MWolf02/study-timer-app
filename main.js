const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, globalShortcut, powerMonitor } = require('electron');
const path = require('path');
const { StudyStore } = require('./src/store');

let tray = null;
let mainWindow = null;
let store = null;
let menuUpdateInterval = null;
let isQuitting = false;

let isIdle = false;
let idleDuration = 0;

function formatDuration(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
}

function broadcastState() {
  const state = store.getState();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state:updated', state);
  }
}

function buildTrayMenu() {
  const state = store.getState();
  const activeId = state.activeTimer?.subjectId ?? null;

  const subjectItems = state.subjects.map(subject => {
    const isRunning = activeId === subject.id;
    return {
      label: isRunning ? `■ Stop ${subject.name.substring(0,25)}...` : `▶ Start ${subject.name.substring(0,25)}...`,
      click: () => {
        store.toggleTimer(subject.id, 'Generelt'); 
        broadcastState();
        updateTrayMenu();
        updateTrayTitleLive();
      }
    };
  });

  return Menu.buildFromTemplate([
    { label: '⏱️ Study Tracker', enabled: false },
    { type: 'separator' },
    ...subjectItems,
    { type: 'separator' },
    { label: '📊 Åbn Dashboard', click: () => openMainWindow() },
    { label: '❌ Afslut app', click: () => { isQuitting = true; app.quit(); } }
  ]);
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(buildTrayMenu());
}

function updateTrayTitleLive() {
  if (!tray) return;
  const state = store.getState();
  if (state.activeTimer) {
    const start = new Date(state.activeTimer.startTime);
    const elapsed = Math.floor((new Date() - start) / 1000);
    const timeString = formatDuration(elapsed);
    const activeSubj = state.subjects.find(s => s.id === state.activeTimer.subjectId);
    
    const shortName = activeSubj ? activeSubj.name.substring(0,10) : '';
    tray.setTitle(`⏱️ ${shortName}... ${timeString}`);
  } else {
    tray.setTitle('⏱️');
  }
}

function startMenuUpdater() {
  if (menuUpdateInterval) return;
  menuUpdateInterval = setInterval(() => {
    if (store.getActiveTimer()) {
      updateTrayTitleLive(); 
    }
  }, 1000);
}

function createTray() {
  const transparentPixel = nativeImage.createFromDataURL('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  tray = new Tray(transparentPixel);
  tray.setToolTip('Study Tracker');
  updateTrayMenu();
  updateTrayTitleLive();
  startMenuUpdater();
}

function openMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 800,
    title: 'Study Tracker',
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.on('close', (event) => {
    if (!isQuitting) { event.preventDefault(); mainWindow.hide(); }
  });
}

function registerIpc() {
  ipcMain.handle('timer:toggle', (_event, subjectId, tag) => {
    store.toggleTimer(subjectId, tag || 'Generelt');
    broadcastState();
    updateTrayMenu();
    updateTrayTitleLive();
  });
  ipcMain.handle('timer:getState', () => store.getState());
  ipcMain.handle('stats:getWeekly', () => store.getWeeklyStats());
  ipcMain.handle('stats:getToday', () => store.getTodayStats());
  
  ipcMain.handle('session:update', (_event, id, duration, tag) => {
    store.updateSession(id, duration, tag);
    broadcastState();
    updateTrayMenu();
    updateTrayTitleLive();
  });
  ipcMain.handle('session:delete', (_event, id) => {
    store.deleteSession(id);
    broadcastState();
    updateTrayMenu();
    updateTrayTitleLive();
  });
  ipcMain.handle('timer:deductIdle', (_event, seconds) => {
    store.deductIdleTime(seconds);
    broadcastState();
    updateTrayMenu();
    updateTrayTitleLive();
  });
}

app.whenReady().then(() => {
  store = new StudyStore(app.getPath('userData'));
  registerIpc();
  createTray();
  openMainWindow(); 
  
  const subjects = store.getSubjects();
  if(subjects[0]) globalShortcut.register('CommandOrControl+Option+1', () => { store.toggleTimer(subjects[0].id, 'Generelt'); broadcastState(); updateTrayMenu(); updateTrayTitleLive(); });
  if(subjects[1]) globalShortcut.register('CommandOrControl+Option+2', () => { store.toggleTimer(subjects[1].id, 'Generelt'); broadcastState(); updateTrayMenu(); updateTrayTitleLive(); });
  if(subjects[2]) globalShortcut.register('CommandOrControl+Option+3', () => { store.toggleTimer(subjects[2].id, 'Generelt'); broadcastState(); updateTrayMenu(); updateTrayTitleLive(); });

  // Tjekker inaktivitet hvert sekund - sat til 30 minutter (1800 sekunder)
  setInterval(() => {
    if (!store) return;
    const state = store.getState();
    if (!state.activeTimer) {
      isIdle = false;
      idleDuration = 0;
      return;
    }

    const idleTime = powerMonitor.getSystemIdleTime(); 
    const THRESHOLD = 1800; // 30 minutter

    if (idleTime >= THRESHOLD) {
      isIdle = true;
      idleDuration = idleTime;
    } else {
      if (isIdle) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show(); 
          mainWindow.focus();
          mainWindow.webContents.send('idle:resumed', {
            durationSeconds: idleDuration
          });
        }
        isIdle = false;
        idleDuration = 0;
      }
    }
  }, 1000);

  if (process.platform === 'darwin') { app.dock.hide(); }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (store && store.getActiveTimer()) store.stopActiveTimer();
});