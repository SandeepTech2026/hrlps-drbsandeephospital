'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  decideNavigation,
  decideWindowOpen,
  isSafeExternalUrl,
  isPermissionAllowed,
  makeLocalPageMatcher,
  safeFileName,
} = require('../src/navigation');

const allowed = new Set(['https://reception.example.in', 'https://doctor.example.in']);
const isLocalPage = (url) => url.startsWith('file:///app/pages/launcher.html');

test('hospital screens load inside the app', () => {
  assert.equal(decideNavigation('https://reception.example.in/dashboard/op', allowed, isLocalPage), 'allow');
  assert.equal(decideNavigation('https://doctor.example.in/login', allowed, isLocalPage), 'allow');
});

test('any other website goes to the normal browser, never the app window', () => {
  assert.equal(decideNavigation('https://example.com/', allowed, isLocalPage), 'external');
  assert.equal(decideNavigation('http://reception.example.in/', allowed, isLocalPage), 'external');
  assert.equal(decideNavigation('https://reception.example.in.evil.example/', allowed, isLocalPage), 'external');
  assert.equal(decideNavigation('https://reception.example.in:8443/', allowed, isLocalPage), 'external');
});

test('files on the computer cannot be opened, except the app\'s own screens', () => {
  assert.equal(decideNavigation('file:///app/pages/launcher.html', allowed, isLocalPage), 'allow');
  assert.equal(decideNavigation('file:///C:/Users/staff/Documents/secret.txt', allowed, isLocalPage), 'deny');
  assert.equal(decideNavigation('file:///C:/Users/staff/Documents/secret.txt', allowed), 'deny');
});

test('script and unknown addresses are ignored', () => {
  assert.equal(decideNavigation('javascript:alert(1)', allowed, isLocalPage), 'deny');
  assert.equal(decideNavigation('data:text/html,<h1>x</h1>', allowed, isLocalPage), 'deny');
  assert.equal(decideNavigation('ms-settings:', allowed, isLocalPage), 'deny');
  assert.equal(decideNavigation('not a url', allowed, isLocalPage), 'deny');
});

test('bill print previews may open from hospital screens only', () => {
  const opener = 'https://reception.example.in/dashboard/pharmacy';
  assert.equal(decideWindowOpen('', opener, allowed), 'allow');
  assert.equal(decideWindowOpen('about:blank', opener, allowed), 'allow');
  assert.equal(decideWindowOpen('blob:https://reception.example.in/1b2c', opener, allowed), 'allow');
  assert.equal(decideWindowOpen('https://reception.example.in/print/discharge/1', opener, allowed), 'allow');
  assert.equal(decideWindowOpen('about:blank', 'about:blank', allowed), 'deny');
  assert.equal(decideWindowOpen('about:blank', 'https://example.com/', allowed), 'deny');
  assert.equal(decideWindowOpen('blob:https://example.com/1b2c', opener, allowed), 'deny');
  assert.equal(decideWindowOpen('file:///C:/Windows/win.ini', opener, allowed), 'deny');
  assert.equal(decideWindowOpen('https://example.com/', opener, allowed), 'external');
  assert.equal(decideWindowOpen('https://wa.me/919999999999', opener, allowed), 'external');
});

test('only web, mail and phone links are handed to Windows', () => {
  assert.equal(isSafeExternalUrl('https://example.com'), true);
  assert.equal(isSafeExternalUrl('mailto:owner@example.in'), true);
  assert.equal(isSafeExternalUrl('tel:+911234567890'), true);
  assert.equal(isSafeExternalUrl('file:///C:/Windows/System32/cmd.exe'), false);
  assert.equal(isSafeExternalUrl('ms-msdt:/id'), false);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
});

test('camera, microphone and location are refused; basic features are allowed for hospital screens', () => {
  const page = 'https://reception.example.in/dashboard';
  assert.equal(isPermissionAllowed('fullscreen', page, allowed), true);
  assert.equal(isPermissionAllowed('clipboard-sanitized-write', page, allowed), true);
  assert.equal(isPermissionAllowed('media', page, allowed), false);
  assert.equal(isPermissionAllowed('geolocation', page, allowed), false);
  assert.equal(isPermissionAllowed('clipboard-read', page, allowed), false);
  assert.equal(isPermissionAllowed('fullscreen', 'https://example.com/', allowed), false);
  assert.equal(isPermissionAllowed('fullscreen', '', allowed), false);
});

test('download names cannot escape the documents folder', () => {
  assert.equal(safeFileName('receipt-OP-20261127-0001.pdf'), 'receipt-OP-20261127-0001.pdf');
  assert.equal(safeFileName('..\\..\\Startup\\run.pdf'), '_.._Startup_run.pdf');
  assert.equal(safeFileName('../../etc/passwd'), '_.._etc_passwd');
  assert.equal(safeFileName(''), 'document.pdf');
  assert.equal(safeFileName('a:b*c?.pdf'), 'a_b_c_.pdf');
});

test('the app\'s own screens are recognised on Windows install paths', () => {
  const base = 'C:\\Users\\Front Desk\\AppData\\Local\\Programs\\HRLPS\\resources\\app.asar\\src\\pages\\';
  const isLocal = makeLocalPageMatcher([base + 'launcher.html', base + 'offline.html'], 'win32');
  const url = 'file:///C:/Users/Front%20Desk/AppData/Local/Programs/HRLPS/resources/app.asar/src/pages/';
  assert.equal(isLocal(url + 'launcher.html'), true);
  assert.equal(isLocal(url + 'offline.html?desk=Reception&reason=network&code=-106'), true);
  assert.equal(isLocal(url.replace('file:///C:', 'file:///c:') + 'launcher.html'), true, 'drive letter case');
  assert.equal(isLocal(url + 'shell.css'), false);
  assert.equal(isLocal(url + '../../../../../../../../Windows/win.ini'), false);
  assert.equal(isLocal('file:///C:/Users/Front%20Desk/Desktop/launcher.html'), false);
  assert.equal(isLocal('file://fileserver/share/launcher.html'), false, 'network shares are refused');
  assert.equal(isLocal('https://example.com/launcher.html'), false);
});

test('the app\'s own screens are recognised when the Windows user name is not English', () => {
  const file = 'C:\\Users\\\u0c30\u0c3e\u0c1c\u0c41\\AppData\\Local\\Programs\\HRLPS\\resources\\app.asar\\src\\pages\\launcher.html';
  const isLocal = makeLocalPageMatcher([file], 'win32');
  const { pathToFileURL } = require('node:url');
  const url = pathToFileURL(file, { windows: true }).toString();
  assert.match(url, /%E0%B0%B0/);
  assert.equal(isLocal(url), true);
  assert.equal(isLocal(url + '?message=x'), true);
});

test('the app\'s own screens are recognised on this computer', () => {
  const path = require('node:path');
  const { pathToFileURL } = require('node:url');
  const file = path.join(__dirname, '..', 'src', 'pages', 'launcher.html');
  const isLocal = makeLocalPageMatcher([file]);
  assert.equal(isLocal(pathToFileURL(file).toString()), true);
  assert.equal(isLocal(pathToFileURL(path.join(__dirname, 'navigation.test.js')).toString()), false);
});
