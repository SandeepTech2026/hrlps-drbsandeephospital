'use strict';

// HRLPS desktop app.
//
// A thin, locked-down window around the hospital's hosted HRLPS screens. No
// patient or billing data is stored by this app: everything lives on the
// hospital's server, exactly as when the screens are opened in a browser.

const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const { loadConfig } = require('./config');
const {
  decideNavigation,
  decideWindowOpen,
  isSafeExternalUrl,
  isPermissionAllowed,
  makeLocalPageMatcher,
  safeFileName,
} = require('./navigation');

const APP_NAME = 'HRLPS';
const PAGES_DIR = path.join(__dirname, 'pages');
const PAGE = {
  launcher: path.join(PAGES_DIR, 'launcher.html'),
  connecting: path.join(PAGES_DIR, 'connecting.html'),
  offline: path.join(PAGES_DIR, 'offline.html'),
  problem: path.join(PAGES_DIR, 'problem.html'),
};
const isLocalPageUrl = makeLocalPageMatcher(Object.values(PAGE));
const DOCUMENT_DIR_PREFIX = 'hrlps-documents-';

// Test hooks. They are ignored in the installed app so an installed copy
// cannot be pointed at another server or profile through the environment.
const TEST_MODE = !app.isPackaged;
const CONFIG_PATH =
  (TEST_MODE && process.env.HRLPS_CONFIG_PATH) || path.join(__dirname, '..', 'hospital.config.json');
if (TEST_MODE && process.env.HRLPS_USER_DATA_DIR) {
  app.setPath('userData', process.env.HRLPS_USER_DATA_DIR);
}

let config = null;
let configError = null;
let allowedOrigins = new Set();
let mainWindow = null;
let currentDesk = null;
let documentDir = null;
const previewWindows = new Set();

// ---------------------------------------------------------------- settings

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function readSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSettings(next) {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2));
  } catch {
    // Not being able to remember the desk is not worth stopping the app for.
  }
}

function findDesk(id) {
  return config ? config.desks.find((desk) => desk.id === id) || null : null;
}

// ----------------------------------------------------------------- windows

const SECURE_WEB_PREFERENCES = {
  contextIsolation: true,
  nodeIntegration: false,
  nodeIntegrationInSubFrames: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
  webviewTag: false,
  devTools: !app.isPackaged,
  spellcheck: false,
};

function loadLocalPage(file, query) {
  const target = pathToFileURL(file);
  for (const [key, value] of Object.entries(query || {})) target.searchParams.set(key, value);
  return mainWindow.loadURL(target.toString());
}

function setTitle() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const hospital = config ? config.hospitalName : APP_NAME;
  mainWindow.setTitle(currentDesk ? `${hospital} - ${currentDesk.name}` : hospital);
}

function showLauncher() {
  currentDesk = null;
  setTitle();
  buildMenu();
  loadLocalPage(PAGE.launcher).catch(() => {});
}

function showProblem(message) {
  currentDesk = null;
  setTitle();
  buildMenu();
  loadLocalPage(PAGE.problem, { message: String(message).slice(0, 600) }).catch(() => {});
}

function openDesk(desk, { remember = true, splash = false } = {}) {
  currentDesk = desk;
  if (remember) writeSettings({ ...readSettings(), deskId: desk.id });
  setTitle();
  buildMenu();
  const load = () => {
    if (!mainWindow || mainWindow.isDestroyed() || currentDesk !== desk) return;
    mainWindow.loadURL(desk.url).catch(() => {
      // did-fail-load shows the "cannot reach the server" screen.
    });
  };
  // At start-up show "Opening Reception..." straight away; it stays on screen
  // until the server answers, so a slow connection never looks like a dead app.
  if (splash) loadLocalPage(PAGE.connecting, { desk: desk.name }).then(load, load);
  else load();
}

function showOffline(errorCode) {
  if (!currentDesk) return;
  // Chromium reports certificate problems as -200 to -299.
  const reason = errorCode <= -200 && errorCode > -300 ? 'certificate' : 'network';
  loadLocalPage(PAGE.offline, { desk: currentDesk.name, reason, code: String(errorCode) }).catch(
    () => {}
  );
}

function openExternally(url) {
  if (isSafeExternalUrl(url)) shell.openExternal(url).catch(() => {});
}

const guarded = new WeakSet();

/** Navigation rules for every window: main window, bill print previews, PDFs. */
function guardWebContents(contents) {
  if (guarded.has(contents)) return;
  guarded.add(contents);

  contents.setWindowOpenHandler(({ url }) => {
    const decision = decideWindowOpen(url, contents.getURL(), allowedOrigins);
    if (decision === 'external') openExternally(url);
    if (decision !== 'allow') return { action: 'deny' };
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 900,
        height: 760,
        parent: mainWindow || undefined,
        autoHideMenuBar: true,
        title: APP_NAME,
        webPreferences: { ...SECURE_WEB_PREFERENCES },
      },
    };
  });

  const onNavigate = (event, url) => {
    const decision = decideNavigation(url, allowedOrigins, isLocalPageUrl);
    if (decision === 'allow') return;
    event.preventDefault();
    if (decision === 'external') openExternally(url);
  };
  contents.on('will-navigate', onNavigate);
  contents.on('will-redirect', onNavigate);
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#020617',
    title: config ? config.hospitalName : APP_NAME,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const contents = mainWindow.webContents;
  guardWebContents(contents);

  // Keep our own window title instead of each web page's title.
  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
    setTitle();
  });

  contents.on('did-fail-load', (_event, errorCode, _description, validatedUrl, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode === -3) return; // navigation replaced by another one
    if (isLocalPageUrl(validatedUrl)) return;
    showOffline(errorCode);
  });

  contents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    if (currentDesk) openDesk(currentDesk, { remember: false });
    else showLauncher();
  });

  // Shown at once (dark background, no white flash) rather than waiting for
  // the first page, which could take a while on a slow connection.
  mainWindow.maximize();
  mainWindow.show();

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const preview of previewWindows) {
      if (!preview.isDestroyed()) preview.close();
    }
  });
}

// --------------------------------------------------------------- downloads
//
// Receipts and prescriptions arrive as PDF downloads. Instead of asking the
// cashier where to save every receipt, the PDF opens in a preview window with
// Print and Save buttons. The copy on disk is temporary and is deleted when
// the app closes, so receipts with patient names do not pile up on a shared
// desk computer.

function ensureDocumentDir() {
  if (!documentDir) {
    documentDir = fs.mkdtempSync(path.join(os.tmpdir(), DOCUMENT_DIR_PREFIX));
  }
  return documentDir;
}

function removeDocumentDirs({ includeCurrent }) {
  try {
    for (const entry of fs.readdirSync(os.tmpdir())) {
      if (!entry.startsWith(DOCUMENT_DIR_PREFIX)) continue;
      const full = path.join(os.tmpdir(), entry);
      if (!includeCurrent && full === documentDir) continue;
      fs.rmSync(full, { recursive: true, force: true });
    }
  } catch {
    // Best effort.
  }
}

function openPdfPreview(filePath, displayName) {
  const preview = new BrowserWindow({
    width: 900,
    height: 820,
    parent: mainWindow || undefined,
    autoHideMenuBar: true,
    title: displayName,
    backgroundColor: '#525659',
    webPreferences: { ...SECURE_WEB_PREFERENCES, plugins: true },
  });
  previewWindows.add(preview);
  preview.on('closed', () => previewWindows.delete(preview));
  preview.on('page-title-updated', (event) => event.preventDefault());
  preview.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const fileUrl = pathToFileURL(filePath).toString();
  preview.webContents.on('will-navigate', (event, url) => {
    if (url !== fileUrl) event.preventDefault();
  });
  preview.loadURL(fileUrl);
  return preview;
}

function isPreviewContents(contents) {
  for (const preview of previewWindows) {
    if (!preview.isDestroyed() && preview.webContents === contents) return true;
  }
  return false;
}

function handleDownloads() {
  session.defaultSession.on('will-download', (_event, item, contents) => {
    // "Save" pressed inside a preview window: let Windows ask where to save.
    if (contents && isPreviewContents(contents)) return;

    const name = safeFileName(item.getFilename());
    const isPdf = item.getMimeType() === 'application/pdf' || /\.pdf$/i.test(name);
    if (!isPdf) return; // other files: normal "Save as" dialog

    const target = path.join(ensureDocumentDir(), `${Date.now()}-${name}`);
    item.setSavePath(target);
    item.once('done', (_doneEvent, state) => {
      if (state === 'completed') {
        openPdfPreview(target, name);
      } else if (state !== 'cancelled' && mainWindow && !mainWindow.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: APP_NAME,
          message: 'The document could not be downloaded.',
          detail: 'Please check the internet connection and try again.',
        });
      }
    });
  });
}

// -------------------------------------------------------------------- menu

function buildMenu() {
  const hasChoice = !!config && config.desks.length > 1;
  const template = [
    {
      label: APP_NAME,
      submenu: [
        ...(hasChoice
          ? [
              {
                label: 'Change desk...',
                accelerator: 'Ctrl+Shift+D',
                enabled: !!currentDesk,
                click: () => mainWindow && showLauncher(),
              },
              { type: 'separator' },
            ]
          : []),
        {
          label: 'Reload',
          accelerator: 'F5',
          click: () => {
            if (!mainWindow) return;
            if (currentDesk) openDesk(currentDesk, { remember: false });
            else mainWindow.webContents.reload();
          },
        },
        { type: 'separator' },
        { label: 'Exit', role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'zoomIn', accelerator: 'Ctrl+=' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'toggleDevTools' }]),
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: `About ${APP_NAME}`,
          click: () => {
            if (!mainWindow) return;
            const lines = [`Version ${app.getVersion()}`];
            if (config) lines.push(`Hospital: ${config.hospitalName}`);
            if (currentDesk) {
              lines.push(`Desk: ${currentDesk.name}`);
              lines.push(`Server: ${new URL(currentDesk.url).host}`);
            }
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: `About ${APP_NAME}`,
              message: APP_NAME,
              detail: lines.join('\n'),
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// --------------------------------------------- messages from local screens
//
// Only the app's own screens (desk chooser, "cannot connect") may call these.
// The hospital web pages never get access to them.

function fromLocalPage(event) {
  const frame = event.senderFrame;
  return (
    !!mainWindow &&
    !mainWindow.isDestroyed() &&
    event.sender === mainWindow.webContents &&
    !!frame &&
    frame === mainWindow.webContents.mainFrame &&
    isLocalPageUrl(frame.url)
  );
}

function registerIpc() {
  ipcMain.handle('hrlps:get-state', (event) => {
    if (!fromLocalPage(event)) return null;
    return {
      hospitalName: config ? config.hospitalName : APP_NAME,
      version: app.getVersion(),
      desks: config
        ? config.desks.map(({ id, name, description, local }) => ({ id, name, description, local }))
        : [],
      canChangeDesk: !!config && config.desks.length > 1,
    };
  });

  ipcMain.handle('hrlps:open-desk', (event, deskId) => {
    if (!fromLocalPage(event)) return false;
    const desk = typeof deskId === 'string' ? findDesk(deskId) : null;
    if (!desk) return false;
    openDesk(desk);
    return true;
  });

  ipcMain.handle('hrlps:retry', (event) => {
    if (!fromLocalPage(event)) return false;
    if (currentDesk) openDesk(currentDesk, { remember: false });
    else showLauncher();
    return true;
  });

  ipcMain.handle('hrlps:show-launcher', (event) => {
    if (!fromLocalPage(event) || !config) return false;
    showLauncher();
    return true;
  });
}

// ------------------------------------------------------------------- start

function start() {
  try {
    config = loadConfig(CONFIG_PATH);
    allowedOrigins = new Set(config.desks.map((desk) => desk.origin));
  } catch (err) {
    configError = err.message;
  }

  // Refuse every browser permission except the short allow-list, and only for
  // the hospital's own screens.
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const url = (details && details.requestingUrl) || (contents ? contents.getURL() : '');
    callback(isPermissionAllowed(permission, url, allowedOrigins));
  });
  session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    isPermissionAllowed(permission, requestingOrigin, allowedOrigins)
  );

  removeDocumentDirs({ includeCurrent: true }); // leftovers from a crash
  handleDownloads();
  registerIpc();
  createMainWindow();

  if (configError) {
    showProblem(configError);
    return;
  }

  const remembered = findDesk(readSettings().deskId);
  if (config.desks.length === 1) openDesk(config.desks[0], { remember: false, splash: true });
  else if (remembered) openDesk(remembered, { remember: false, splash: true });
  else showLauncher();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.hrlps.desktop');

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  // Any window or embedded view created by a page gets the same rules.
  app.on('web-contents-created', (_event, contents) => guardWebContents(contents));

  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => removeDocumentDirs({ includeCurrent: true }));

  app.whenReady().then(start);
}
