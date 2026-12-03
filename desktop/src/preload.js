'use strict';

// Runs before every page in the main window. It gives the app's own screens
// (desk chooser, "cannot connect") a tiny, fixed set of actions. Hospital web
// pages get nothing: the bridge is only created for the app's local files, and
// the main process checks the sender again before acting.

const { contextBridge, ipcRenderer } = require('electron');

if (window.location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('hrlps', {
    getState: () => ipcRenderer.invoke('hrlps:get-state'),
    openDesk: (deskId) => ipcRenderer.invoke('hrlps:open-desk', String(deskId)),
    retry: () => ipcRenderer.invoke('hrlps:retry'),
    showLauncher: () => ipcRenderer.invoke('hrlps:show-launcher'),
  });
}
