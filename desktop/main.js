/* 桌面版主进程：单窗口加载本地 index.html，文档链接交给系统默认程序打开 */
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { fileURLToPath } = require('url');

// 打开随包的 docx / txt 文档时不离开页面，改用系统关联程序
function interceptLocalDocuments(win) {
    win.webContents.on('will-navigate', (event, url) => {
        if (!/^file:\/.+\.(docx|txt)$/i.test(url)) return;
        event.preventDefault();
        shell.openPath(fileURLToPath(url));
    });
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1360,
        height: 900,
        minWidth: 1080,
        minHeight: 720,
        autoHideMenuBar: true,
        backgroundColor: '#f4f6f9',
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });
    Menu.setApplicationMenu(null);
    interceptLocalDocuments(win);
    // 外部链接（关于页里的 GitHub 地址）交给系统浏览器，不在应用内导航
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//i.test(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
