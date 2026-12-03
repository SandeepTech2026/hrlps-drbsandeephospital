'use strict';

// Decides what the window may load. Kept free of Electron so the rules can be
// tested with plain Node.
//
// The rule is simple: the app window shows the hospital's own HRLPS screens and
// nothing else. Any other website is handed to the computer's normal browser.

const nodePath = require('path');
const { fileURLToPath } = require('url');

const EXTERNAL_SCHEMES = new Set(['https:', 'http:', 'mailto:', 'tel:']);

function safeParse(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** Origin of a blob: URL ("blob:https://host/uuid" -> "https://host"). */
function blobOrigin(url) {
  if (typeof url !== 'string' || !url.startsWith('blob:')) return null;
  const inner = safeParse(url.slice(5));
  return inner ? inner.origin : null;
}

/**
 * Builds the check "is this URL one of the app's own screens?".
 * pageFiles: absolute paths of the app's local HTML screens.
 * platform: process.platform (passed in so Windows paths can be tested anywhere).
 *
 * Windows paths are compared without regard to upper/lower case, and the
 * query string (?desk=...) is ignored.
 */
function makeLocalPageMatcher(pageFiles, platform = process.platform) {
  const windows = platform === 'win32';
  const pathApi = windows ? nodePath.win32 : nodePath.posix;
  const comparable = (file) => {
    const normal = pathApi.normalize(file);
    return windows ? normal.toLowerCase() : normal;
  };
  const known = new Set(pageFiles.map(comparable));
  return (url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'file:') return false;
      if (parsed.host !== '') return false; // no network shares
      parsed.search = '';
      parsed.hash = '';
      return known.has(comparable(fileURLToPath(parsed, { windows })));
    } catch {
      return false;
    }
  };
}

/**
 * Where should a navigation of the main window go?
 *   'allow'    - load it in the app window
 *   'external' - open it in the computer's default browser / mail app
 *   'deny'     - ignore it
 *
 * allowedOrigins: Set of desk origins from the configuration.
 * isLocalPage: function(url) -> true for the app's own screens (desk chooser
 *   etc). No other file on the computer may be opened.
 */
function decideNavigation(url, allowedOrigins, isLocalPage) {
  const parsed = safeParse(url);
  if (!parsed) return 'deny';

  if (parsed.protocol === 'file:') {
    return typeof isLocalPage === 'function' && isLocalPage(url) ? 'allow' : 'deny';
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return allowedOrigins.has(parsed.origin) ? 'allow' : 'external';
  }
  if (EXTERNAL_SCHEMES.has(parsed.protocol)) return 'external';
  return 'deny';
}

/**
 * What should happen when a page calls window.open / target="_blank"?
 *   'allow'    - open as a child window of the app (bill print previews)
 *   'external' - open in the default browser
 *   'deny'
 *
 * openerUrl is the page asking. Only the hospital's own screens may open
 * child windows.
 */
function decideWindowOpen(url, openerUrl, allowedOrigins) {
  const opener = safeParse(openerUrl);
  const openerAllowed = !!opener && allowedOrigins.has(opener.origin);

  // window.open('') is how the bill print preview starts.
  if (url === '' || url === 'about:blank') return openerAllowed ? 'allow' : 'deny';

  const fromBlob = blobOrigin(url);
  if (fromBlob) return openerAllowed && allowedOrigins.has(fromBlob) ? 'allow' : 'deny';

  const parsed = safeParse(url);
  if (!parsed) return 'deny';
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    if (allowedOrigins.has(parsed.origin)) return openerAllowed ? 'allow' : 'deny';
    return 'external';
  }
  if (parsed.protocol === 'mailto:' || parsed.protocol === 'tel:') return 'external';
  return 'deny';
}

/** Only these may be handed to the operating system to open. */
function isSafeExternalUrl(url) {
  const parsed = safeParse(url);
  return !!parsed && EXTERNAL_SCHEMES.has(parsed.protocol);
}

// Browser features a hospital screen may use. Everything else (camera,
// microphone, location, screen capture, USB ...) is refused.
const ALLOWED_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write', 'notifications']);

function isPermissionAllowed(permission, requestingUrl, allowedOrigins) {
  if (!ALLOWED_PERMISSIONS.has(permission)) return false;
  const parsed = safeParse(requestingUrl);
  return !!parsed && allowedOrigins.has(parsed.origin);
}

/** Turns a suggested download name into a safe file name. */
function safeFileName(name, fallback = 'document.pdf') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

module.exports = {
  makeLocalPageMatcher,
  decideNavigation,
  decideWindowOpen,
  isSafeExternalUrl,
  isPermissionAllowed,
  safeFileName,
  blobOrigin,
};
