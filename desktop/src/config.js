'use strict';

// Reads and validates hospital.config.json.
//
// The file is packed inside the installer on purpose: staff (or anything
// running on a desk computer) cannot redirect the app to a different server by
// editing a file. Pointing the app at a new server means building a new
// installer.

const fs = require('fs');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const MAX_DESKS = 12;

function isLocalHost(hostname) {
  return LOCAL_HOSTS.has(String(hostname).toLowerCase());
}

/**
 * Validates one desk address. Returns { url, origin, local } or throws an
 * Error with a message a non-developer can act on.
 */
function parseDeskUrl(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label}: the address is missing.`);
  }
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error(`${label}: "${value}" is not a valid web address.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${label}: the address must start with https://`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label}: the address must not contain a user name or password.`);
  }
  const local = isLocalHost(parsed.hostname);
  if (parsed.protocol === 'http:' && !local) {
    throw new Error(
      `${label}: "${value}" is not secure. Patient data must travel over https://. ` +
        'Plain http:// is accepted only for localhost while testing.'
    );
  }
  parsed.hash = '';
  return { url: parsed.toString(), origin: parsed.origin, local };
}

/**
 * Validates the whole configuration object.
 * Returns { hospitalName, desks: [{ id, name, description, url, origin, local }] }.
 */
function validateConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('hospital.config.json must contain one object.');
  }
  const hospitalName =
    typeof raw.hospitalName === 'string' && raw.hospitalName.trim() !== ''
      ? raw.hospitalName.trim().slice(0, 80)
      : 'HRLPS';

  if (!Array.isArray(raw.desks) || raw.desks.length === 0) {
    throw new Error('hospital.config.json must list at least one desk.');
  }
  if (raw.desks.length > MAX_DESKS) {
    throw new Error(`hospital.config.json lists more than ${MAX_DESKS} desks.`);
  }

  const seenIds = new Set();
  const desks = raw.desks.map((desk, index) => {
    const position = `Desk ${index + 1}`;
    if (!desk || typeof desk !== 'object') {
      throw new Error(`${position}: must be an object with id, name and url.`);
    }
    if (typeof desk.id !== 'string' || !ID_PATTERN.test(desk.id)) {
      throw new Error(
        `${position}: "id" must be lowercase letters, digits or hyphens, starting with a letter.`
      );
    }
    if (seenIds.has(desk.id)) {
      throw new Error(`${position}: the id "${desk.id}" is used twice.`);
    }
    seenIds.add(desk.id);
    if (typeof desk.name !== 'string' || desk.name.trim() === '') {
      throw new Error(`${position} (${desk.id}): "name" is missing.`);
    }
    const address = parseDeskUrl(desk.url, `${position} (${desk.id})`);
    return {
      id: desk.id,
      name: desk.name.trim().slice(0, 40),
      description:
        typeof desk.description === 'string' ? desk.description.trim().slice(0, 120) : '',
      url: address.url,
      origin: address.origin,
      local: address.local,
    };
  });

  return { hospitalName, desks };
}

function loadConfig(filePath) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw new Error('hospital.config.json was not found inside the app.');
  }
  let raw;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch (err) {
    throw new Error(`hospital.config.json is not valid JSON (${err.message}).`);
  }
  return validateConfig(raw);
}

module.exports = { loadConfig, validateConfig, parseDeskUrl, isLocalHost };
