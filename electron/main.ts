import { app, BrowserWindow, ipcMain, shell, dialog } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';

// Prevent unhandled crashes from closing the application
process.on('uncaughtException', (error) => {
  console.error('[Electron Main Process Uncaught Exception]:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Electron Main Process Unhandled Rejection]:', reason);
});

// Single Instance Lock: Prevent multiple copies of POS from running simultaneously
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  console.warn('Another instance is already running. Quitting secondary process.');
  app.quit();
}

// Chromium Hardware & Stability Optimizations for POS counters
app.commandLine.appendSwitch('disable-http-cache');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

// On Windows: Force classic print dialog to prevent Windows 11 "This app doesn't support print preview" glitch
if (process.platform === 'win32') {
  try {
    const { exec } = require('child_process');
    exec('reg add "HKCU\\Software\\Microsoft\\Print\\UnifiedPrintDialog" /v PreferLegacyPrintDialog /t REG_DWORD /d 1 /f', () => {});
  } catch {}
}

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 600,
    title: 'Ahesh Phones - POS & Repair Management',
    frame: false, // Custom clean modern header
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
    backgroundColor: '#0f172a',
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Auto-recover renderer crashes so the app never shows a blank white/frozen screen
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('Renderer process gone:', details);
    if (mainWindow && details.reason !== 'clean-exit') {
      mainWindow.reload();
    }
  });

  mainWindow.webContents.on('unresponsive', () => {
    console.warn('Window temporarily unresponsive. Waiting for recovery...');
  });

  // Load from Vite dev server in dev mode; built dist otherwise
  const isDevServer = process.env.NODE_ENV === 'development' && process.env.VITE_DEV_SERVER === '1';

  if (isDevServer) {
    mainWindow.loadURL('http://localhost:5173');
    // DevTools is closed by default for clean shop experience. Press F12 to inspect if needed.
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Optional F12 shortcut for developers/debugging
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow?.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // Handle external links safely
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });
}

// Window control IPC
ipcMain.on('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.handle('window:is-maximized', () => {
  return mainWindow?.isMaximized() ?? false;
});

ipcMain.on('window:close', () => {
  mainWindow?.close();
});

// Printing IPC
ipcMain.handle('print:receipt', async (_event, options) => {
  if (!mainWindow) return false;
  try {
    const printOptions: any = {
      silent: options?.silent ?? false,
      printBackground: true,
    };
    if (options?.deviceName && typeof options.deviceName === 'string' && options.deviceName.trim()) {
      printOptions.deviceName = options.deviceName.trim();
    }
    if (options?.pageSize) {
      printOptions.pageSize = options.pageSize;
    }
    return new Promise((resolve) => {
      mainWindow?.webContents.print(
        printOptions,
        (success, failureReason) => {
          if (!success) {
            console.error('Print failed:', failureReason);
          }
          resolve(success);
        }
      );
    });
  } catch (err) {
    console.error('Print error:', err);
    return false;
  }
});

// Dedicated HTML Printing IPC (Offscreen window for clean silent printing or Browser with full preview)
ipcMain.handle('print:html', async (_event, { html, silent, deviceName, pageSize, openInBrowser, defaultName }) => {
  const safeBase = (defaultName || `ahesh_invoice_${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, '_');
  const tempFile = path.join(app.getPath('temp'), `${safeBase}_${Math.random().toString(36).substring(7)}.html`);

  // Option A: Open directly in user's default browser (Chrome / Edge) with full rich print preview
  if (openInBrowser || (silent === false && !deviceName)) {
    try {
      const toolbarSnippet = `
        <div class="no-print-toolbar" style="position:fixed;top:0;left:0;right:0;background:#0f172a;color:#f8fafc;padding:10px 24px;display:flex;justify-content:space-between;align-items:center;z-index:999999;box-shadow:0 4px 14px rgba(0,0,0,0.4);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <div style="font-weight:700;font-size:14px;display:flex;align-items:center;gap:8px;">
            <span style="font-size:16px;">🧾</span>
            <span>Ahesh Mobile - Invoice Live Print Preview</span>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <button onclick="window.print()" style="background:#059669;color:#ffffff;border:none;padding:7px 18px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 6px rgba(5,150,105,0.4);">
              <span>🖨️ Print Now</span>
            </button>
            <button onclick="window.close()" style="background:#334155;color:#f1f5f9;border:1px solid #475569;padding:7px 14px;border-radius:8px;font-weight:600;font-size:13px;cursor:pointer;">
              <span>✕ Close</span>
            </button>
          </div>
        </div>
        <style>
          @media print {
            .no-print-toolbar { display: none !important; }
            body { padding-top: 0 !important; }
          }
          @media screen {
            body { padding-top: 60px !important; background: #e2e8f0 !important; }
          }
        </style>
        <script>
          window.addEventListener('load', function() {
            setTimeout(function() {
              window.print();
            }, 400);
          });
        </script>
      `;

      const injectedHtml = html.includes('</body>')
        ? html.replace('</body>', `${toolbarSnippet}</body>`)
        : `${html}${toolbarSnippet}`;

      fs.writeFileSync(tempFile, injectedHtml, 'utf8');

      // On Windows: Launch in Microsoft Edge or Google Chrome standalone app mode for 100% full visual print preview
      if (process.platform === 'win32') {
        const edgeCandidates = [
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          process.env['LOCALAPPDATA'] ? path.join(process.env['LOCALAPPDATA'], 'Microsoft\\Edge\\Application\\msedge.exe') : '',
        ].filter(Boolean);

        const chromeCandidates = [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          process.env['LOCALAPPDATA'] ? path.join(process.env['LOCALAPPDATA'], 'Google\\Chrome\\Application\\chrome.exe') : '',
        ].filter(Boolean);

        const browserExe = edgeCandidates.find((p) => p && fs.existsSync(p)) || chromeCandidates.find((p) => p && fs.existsSync(p));
        if (browserExe) {
          const { exec } = require('child_process');
          const fileUri = `file:///${tempFile.replace(/\\/g, '/')}`;
          exec(`"${browserExe}" --app="${fileUri}"`);
          return true;
        }
      }

      // Fallback: Use shell.openPath to open with system handler
      await shell.openPath(tempFile);
      return true;
    } catch (err) {
      console.error('print:html openInBrowser error:', err);
      return false;
    }
  }

  const isSilent = silent === true;
  // Always keep offscreen hidden (show: false) so raw helper windows never get stuck on user's screen
  let printWin: BrowserWindow | null = new BrowserWindow({
    width: 880,
    height: 980,
    show: false,
    parent: mainWindow || undefined,
    modal: false,
    title: 'Ahesh Mobile - Print Invoice',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  try {
    fs.writeFileSync(tempFile, html, 'utf8');
    await printWin.loadFile(tempFile);
    // Wait for images and stylesheets to fully render
    await new Promise((r) => setTimeout(r, 350));

    const printOptions: any = {
      silent: isSilent,
      printBackground: true,
    };
    if (deviceName && typeof deviceName === 'string' && deviceName.trim()) {
      printOptions.deviceName = deviceName.trim();
    }
    if (pageSize && typeof pageSize === 'object') {
      printOptions.pageSize = pageSize;
    }

    return await new Promise<boolean>((resolve) => {
      let resolved = false;
      const cleanup = (success: boolean) => {
        if (resolved) return;
        resolved = true;
        try { fs.unlinkSync(tempFile); } catch {}
        if (printWin && !printWin.isDestroyed()) {
          try { printWin.close(); } catch {}
        }
        printWin = null;
        resolve(success);
      };

      printWin?.on('closed', () => cleanup(false));
      const timeout = setTimeout(() => cleanup(false), 120000);

      printWin?.webContents.print(printOptions, (success, failureReason) => {
        clearTimeout(timeout);
        if (!success) {
          console.warn('print:html completed or dismissed:', failureReason);
        }
        cleanup(success);
      });
    });
  } catch (err) {
    console.error('print:html error:', err);
    try { fs.unlinkSync(tempFile); } catch {}
    if (printWin && !printWin.isDestroyed()) {
      try { printWin.close(); } catch {}
      printWin = null;
    }
    return false;
  }
});

// Dedicated Native PDF Generation & Save Dialog with Customer Name and Date
ipcMain.handle('invoice:save-pdf', async (_event, { html, defaultName }) => {
  if (!mainWindow) return { success: false, error: 'Main application window is not active' };

  let pdfWin: BrowserWindow | null = new BrowserWindow({
    width: 794,
    height: 1123,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const tempFile = path.join(app.getPath('temp'), `ahesh_pdf_${Date.now()}_${Math.random().toString(36).substring(7)}.html`);

  try {
    fs.writeFileSync(tempFile, html, 'utf8');
    await pdfWin.loadFile(tempFile);
    await new Promise((r) => setTimeout(r, 400));

    const pdfBuffer = await pdfWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      preferCSSPageSize: true,
      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },
    });

    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Invoice as PDF (Ahesh Mobile)',
      defaultPath: defaultName || `Invoice_${Date.now()}.pdf`,
      filters: [{ name: 'PDF Documents (*.pdf)', extensions: ['pdf'] }],
    });

    if (canceled || !filePath) {
      return { success: false, error: 'Save cancelled by user' };
    }

    await fs.promises.writeFile(filePath, pdfBuffer);

    // Reveal saved file in Windows Explorer for user convenience
    try {
      shell.showItemInFolder(filePath);
    } catch {}

    return { success: true, path: filePath };
  } catch (err: any) {
    console.error('invoice:save-pdf error:', err);
    return { success: false, error: err.message || 'Failed to generate PDF' };
  } finally {
    try { fs.unlinkSync(tempFile); } catch {}
    if (pdfWin && !pdfWin.isDestroyed()) {
      try { pdfWin.close(); } catch {}
      pdfWin = null;
    }
  }
});

// External link IPC (e.g. WhatsApp wa.me)
ipcMain.handle('open:external', async (_event, url: string) => {
  if (url && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('mailto:'))) {
    await shell.openExternal(url);
  }
});

// Backup file save dialog
ipcMain.handle('backup:save', async (_event, { data, defaultName }) => {
  if (!mainWindow) return { success: false, error: 'No active window' };
  try {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Database Backup',
      defaultPath: defaultName || `ahesh_phones_backup_${Date.now()}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });

    if (canceled || !filePath) {
      return { success: false, error: 'Cancelled by user' };
    }

    fs.writeFileSync(filePath, data, 'utf-8');
    return { success: true, path: filePath };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

// Robust Local Disk Database Persistence (Zero Quota Limits with Seamless Migration)
const getDbPath = () => {
  const newPath = path.join(app.getPath('userData'), 'ahesh_pos_database.json');
  const oldPath = path.join(app.getPath('userData'), 'ayesh_pos_database.json');
  if (!fs.existsSync(newPath) && fs.existsSync(oldPath)) {
    try {
      fs.copyFileSync(oldPath, newPath);
    } catch {}
  }
  return newPath;
};
const getBackupsDir = () => path.join(app.getPath('userData'), 'backups');

ipcMain.handle('db:save-snapshot', async (_event, data: string) => {
  try {
    const dbPath = getDbPath();
    const tempPath = `${dbPath}.tmp`;
    
    // Atomic write to prevent file corruption in case of sudden power loss
    await fs.promises.writeFile(tempPath, data, 'utf-8');
    await fs.promises.rename(tempPath, dbPath);

    // Daily backup: "_start" keeps the first save of the day, the main file always has the latest
    try {
      const backupsDir = getBackupsDir();
      await fs.promises.mkdir(backupsDir, { recursive: true });
      const now = new Date();
      const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
      const latest = path.join(backupsDir, `ahesh_backup_${day}.json`);
      const start = path.join(backupsDir, `ahesh_backup_${day}_start.json`);
      if (!fs.existsSync(start)) await fs.promises.writeFile(start, data, 'utf-8');
      await fs.promises.writeFile(`${latest}.tmp`, data, 'utf-8');
      await fs.promises.rename(`${latest}.tmp`, latest);
    } catch (err) {
      console.error('Auto backup error:', err);
    }

    return { success: true };
  } catch (err: any) {
    console.error('db:save-snapshot error:', err);
    return { success: false, error: err.message };
  }
});

// Reads a snapshot file, or null if it is missing or damaged
const readSnapshot = (file: string): string | null => {
  try {
    const data = fs.readFileSync(file, 'utf-8');
    JSON.parse(data);
    return data;
  } catch {
    return null;
  }
};

ipcMain.handle('db:load-snapshot', async () => {
  try {
    const dbPath = getDbPath();
    let data = readSnapshot(dbPath);
    if (data === null) {
      // Keep the damaged file for inspection, then fall back to the newest good backup
      if (fs.existsSync(dbPath)) fs.copyFileSync(dbPath, `${dbPath}.damaged-${Date.now()}`);
      const dir = getBackupsDir();
      const files = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f))
        : [];
      files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      for (const file of files) {
        data = readSnapshot(file);
        if (data !== null) break;
      }
    }
    if (data !== null) return { success: true, data };
    return { success: false, error: 'No database file found on disk' };
  } catch (err: any) {
    console.error('db:load-snapshot error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('db:get-status', async () => {
  try {
    const dbPath = getDbPath();
    const backupsDir = getBackupsDir();
    let sizeBytes = 0;
    let lastModified: string | undefined = undefined;
    let exists = false;

    if (fs.existsSync(dbPath)) {
      exists = true;
      const stat = fs.statSync(dbPath);
      sizeBytes = stat.size;
      lastModified = stat.mtime.toISOString();
    }

    let backupCount = 0;
    if (fs.existsSync(backupsDir)) {
      backupCount = fs.readdirSync(backupsDir).filter(f => f.endsWith('.json')).length;
    }

    return {
      exists,
      sizeBytes,
      lastModified,
      backupCount,
      dbPath,
    };
  } catch {
    return {
      exists: false,
      sizeBytes: 0,
      backupCount: 0,
      dbPath: '',
    };
  }
});

function getLocalIp(): string {
  try {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name] || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
  } catch (e) {
    console.error('Error getting local IP:', e);
  }
  return 'localhost';
}

let latestPortalSnapshot: any = null;
const portalSnapshotFile = path.join(app.getPath('userData'), 'portal_snapshot.json');

function getStoredPortalSnapshot(): any {
  if (latestPortalSnapshot) return latestPortalSnapshot;
  try {
    if (fs.existsSync(portalSnapshotFile)) {
      const data = fs.readFileSync(portalSnapshotFile, 'utf-8');
      latestPortalSnapshot = JSON.parse(data);
      return latestPortalSnapshot;
    }
  } catch (err) {
    console.error('Error reading portal_snapshot.json:', err);
  }
  return {};
}

function saveStoredPortalSnapshot(snapshot: any) {
  try {
    latestPortalSnapshot = snapshot;
    fs.writeFileSync(portalSnapshotFile, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving portal_snapshot.json:', err);
  }
}

ipcMain.on('sync:broadcast-snapshot', (_event, snapshot) => {
  saveStoredPortalSnapshot(snapshot);
});

const SYNC_PORT = 5182;
let syncServer: http.Server | null = null;
const mobileExpensesFile = path.join(app.getPath('userData'), 'mobile_portal_expenses.json');

function getStoredMobileExpenses(): any[] {
  try {
    if (fs.existsSync(mobileExpensesFile)) {
      const data = fs.readFileSync(mobileExpensesFile, 'utf-8');
      return JSON.parse(data) || [];
    }
  } catch (err) {
    console.error('Error reading mobile_portal_expenses.json:', err);
  }
  return [];
}

function saveStoredMobileExpense(exp: any) {
  try {
    const list = getStoredMobileExpenses();
    const exists = list.some((e: any) => e.id === exp.id);
    if (!exists) {
      list.unshift(exp);
      fs.writeFileSync(mobileExpensesFile, JSON.stringify(list, null, 2), 'utf-8');
    }
  } catch (err) {
    console.error('Error saving mobile expense to disk:', err);
  }
}

function startSyncServer() {
  try {
    syncServer = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
      }

      if (req.url === '/api/portal-data' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(getStoredPortalSnapshot() || {}));
        return;
      }

      if (req.url === '/api/save-snapshot' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          try {
            const snap = JSON.parse(body);
            saveStoredPortalSnapshot(snap);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          } catch (e: any) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: e?.message }));
          }
        });
        return;
      }

      if (req.url === '/api/pending-expenses' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(getStoredMobileExpenses()));
        return;
      }

      if (req.url === '/api/add-expense' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          try {
            const exp = JSON.parse(body);
            saveStoredMobileExpense(exp);
            if (mainWindow) {
              mainWindow.webContents.send('sync:remote-expense', exp);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, id: exp?.id }));
          } catch (e: any) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: e?.message }));
          }
        });
        return;
      }

      if (req.url === '/api/sync-ping') {
        if (mainWindow) {
          mainWindow.webContents.send('sync:remote-refresh');
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, timestamp: Date.now() }));
        return;
      }

      // The phone portal page itself: serve the built app (read-only, inside dist only)
      if (req.method === 'GET') {
        const root = path.join(__dirname, '../dist');
        const pathname = (req.url || '/').split('?')[0];
        const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
        const types: Record<string, string> = {
          '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
          '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
        };
        const type = types[path.extname(file).toLowerCase()];
        if (file.startsWith(root + path.sep) && type && fs.existsSync(file)) {
          res.writeHead(200, { 'Content-Type': type });
          res.end(fs.readFileSync(file));
          return;
        }
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    syncServer.listen(SYNC_PORT, '0.0.0.0', () => {
      console.log(`[Mobile Sync Server] Listening at http://${getLocalIp()}:${SYNC_PORT}`);
    });
  } catch (err) {
    console.error('Failed to start sync server:', err);
  }
}

ipcMain.handle('sync:get-pending-expenses', async () => {
  return getStoredMobileExpenses();
});

ipcMain.handle('get:local-server-info', async () => {
  const ip = getLocalIp();
  return {
    ip,
    port: SYNC_PORT,
    url: `http://${ip}:${SYNC_PORT}`,
  };
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createWindow();
  startSyncServer();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

