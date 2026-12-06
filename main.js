// "התהליך הראשי" של Electron: פותח את החלון ומטפל בגישה לקבצים.
// רק כאן יש גישה לקבצים במחשב. החלון מבקש דרך preload.js.
const { app, BrowserWindow, ipcMain, Menu, dialog, shell } = require('electron');
const path = require('path');
const store = require('./src/data/store');
const backup = require('./src/data/backup');
const { readTable } = require('./src/data/import-file');

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'במה לכולן',
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, // החלון לא יכול לגשת ישירות למחשב – רק דרך הגשר
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'src', 'ui', 'index.html'));
}

// עוטף כל פעולה: מחזיר { ok: true, ...תוצאה } או { ok: false, error }
function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, ...(await fn(...args)) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

// ----- נתונים -----
// אם עוד אין קובץ – מתחילים עם נתונים ריקים (הקובץ ייווצר בשמירה הראשונה)
handle('data:load', () => {
  const data = store.load();
  return { file: store.dataFilePath(), data: data || store.emptyData(), isNew: !data };
});
handle('data:save', (data) => { store.save(data); return {}; });

// ----- גיבויים -----
handle('backup:create', (reason) => ({ name: backup.create(reason) }));
handle('backup:list', () => ({ list: backup.list(), dir: backup.backupDir() }));
handle('backup:restore', (name) => { backup.restore(name); return {}; });
handle('backup:openFolder', async () => {
  require('fs').mkdirSync(backup.backupDir(), { recursive: true });
  await shell.openPath(backup.backupDir());
  return {};
});

// ----- ייבוא רשימת בנות -----
handle('import:pickFile', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'בחירת קובץ רשימת בנות',
    filters: [{ name: 'אקסל או CSV', extensions: ['xlsx', 'csv', 'xls'] }],
    properties: ['openFile']
  });
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  const file = res.filePaths[0];
  return { fileName: path.basename(file), rows: await readTable(file) };
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // בלי תפריט "File / Edit" באנגלית
  try { backup.create('פתיחה'); } catch (err) { console.error('גיבוי בפתיחה נכשל:', err.message); }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
