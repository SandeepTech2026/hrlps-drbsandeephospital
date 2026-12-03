'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { validateConfig, loadConfig, parseDeskUrl } = require('../src/config');

const desk = (extra = {}) => ({ id: 'reception', name: 'Reception', url: 'https://reception.example.in', ...extra });

test('the shipped hospital.config.json is valid', () => {
  const config = loadConfig(path.join(__dirname, '..', 'hospital.config.json'));
  assert.ok(config.desks.length >= 1);
  for (const item of config.desks) assert.ok(item.origin.startsWith('http'));
});

test('accepts https addresses and records the origin', () => {
  const config = validateConfig({ hospitalName: ' City Hospital ', desks: [desk({ url: 'https://hms.example.in/login' })] });
  assert.equal(config.hospitalName, 'City Hospital');
  assert.equal(config.desks[0].origin, 'https://hms.example.in');
  assert.equal(config.desks[0].local, false);
});

test('accepts plain http only for localhost', () => {
  assert.equal(parseDeskUrl('http://localhost:3012', 'Desk').local, true);
  assert.equal(parseDeskUrl('http://127.0.0.1:3012', 'Desk').local, true);
  assert.throws(() => parseDeskUrl('http://192.168.1.10:3012', 'Desk'), /not secure/);
  assert.throws(() => parseDeskUrl('http://hms.example.in', 'Desk'), /not secure/);
  assert.throws(() => parseDeskUrl('http://localhost.evil.example', 'Desk'), /not secure/);
});

test('rejects addresses that are not web addresses', () => {
  assert.throws(() => parseDeskUrl('', 'Desk'), /missing/);
  assert.throws(() => parseDeskUrl('hms.example.in', 'Desk'), /not a valid web address/);
  assert.throws(() => parseDeskUrl('file:///C:/Windows/system.ini', 'Desk'), /must start with https/);
  assert.throws(() => parseDeskUrl('javascript:alert(1)', 'Desk'), /must start with https/);
  assert.throws(() => parseDeskUrl('https://user:pass@hms.example.in', 'Desk'), /user name or password/);
});

test('rejects a configuration without usable desks', () => {
  assert.throws(() => validateConfig(null), /one object/);
  assert.throws(() => validateConfig({ desks: [] }), /at least one desk/);
  assert.throws(() => validateConfig({ desks: [desk({ id: 'Reception Desk' })] }), /"id" must be/);
  assert.throws(() => validateConfig({ desks: [desk({ name: '' })] }), /"name" is missing/);
  assert.throws(() => validateConfig({ desks: [desk(), desk()] }), /used twice/);
});

test('one desk is a valid configuration (the future single unified app)', () => {
  const config = validateConfig({ desks: [{ id: 'hms', name: 'HRLPS', url: 'https://app.example.in' }] });
  assert.equal(config.desks.length, 1);
  assert.equal(config.hospitalName, 'HRLPS');
});
