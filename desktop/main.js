/* 桌面版主进程：关闭硬件加速、写启动日志，避免无窗口静默退出 */
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { fileURLToPath } = require('url');

const logFile = path.join(path.dirname(process.execPath), 'startup.log');
function log(msg) { try { fs.appendFileSync(logFile, new Date().toISOString() + ' ' + msg + '\n'); } catch (e) { /* 忽略 */ } }

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('no-sandbox');
log('boot');

process.on('uncaughtException', (err) => { log('uncaught ' + (err && err.stack)); try { dialog.showErrorBox('启动失败', String(err)); } catch (e) {} });

function createWindow() {
    const win = new BrowserWindow({
        width: 1360, height: 900, minWidth: 1080, minHeight: 720,
        autoHideMenuBar: true, backgroundColor: '#f4f6f9', show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false }
    });
    Menu.setApplicationMenu(null);
    win.once('ready-to-show', () => { win.show(); log('shown'); });
    win.webContents.on('render-process-gone', (e, details) => log('render-gone ' + JSON.stringify(details)));
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (event, url) => {
        if (/^file:\/.+\.(docx|txt)$/i.test(url)) { event.preventDefault(); shell.openPath(fileURLToPath(url)); }
    });
    win.loadFile(path.join(__dirname, 'app', 'index.html'))
        .then(() => log('loaded'))
        .catch((err) => { log('load-fail ' + err); dialog.showErrorBox('加载失败', String(err)); });
    win.on('closed', () => log('closed'));
}

app.whenReady().then(() => { log('ready'); createWindow(); })
    .catch((err) => { log('ready-fail ' + err); dialog.showErrorBox('启动失败', String(err)); });
app.on('window-all-closed', () => { log('all-closed'); if (process.platform !== 'darwin') app.quit(); });