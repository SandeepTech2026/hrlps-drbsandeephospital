'use strict';

// Adds the Linux builds of two native packages after "npm ci".
//
// package-lock.json was created on Windows and lists only the Windows builds
// of these packages, so on a Linux server "npm ci" leaves them out and the web
// apps cannot be built ("Cannot find module lightningcss.linux-...node").
// This script fetches exactly the version each parent package asks for and
// unpacks it into node_modules. Nothing else in node_modules is touched.

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PARENTS = ['lightningcss', '@tailwindcss/oxide'];
const root = path.resolve(__dirname, '..');
const modules = path.join(root, 'node_modules');

if (process.platform !== 'linux') {
  console.log('install-native: not Linux, nothing to do.');
  process.exit(0);
}

const glibc = process.report.getReport().header.glibcVersionRuntime;
const libc = glibc ? 'gnu' : 'musl';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hrlps-native-'));

for (const parent of PARENTS) {
  const parentDir = path.join(modules, parent);
  if (!fs.existsSync(parentDir)) {
    console.log(`install-native: ${parent} is not installed, skipped.`);
    continue;
  }
  const optional = require(path.join(parentDir, 'package.json')).optionalDependencies || {};
  const name = `${parent}-linux-${process.arch}-${libc}`;
  const version = optional[name];
  if (!version) {
    throw new Error(`install-native: ${parent} has no build named ${name}.`);
  }
  const target = path.join(modules, name);
  if (fs.existsSync(path.join(target, 'package.json'))) {
    console.log(`install-native: ${name} already present.`);
    continue;
  }
  const packed = execFileSync('npm', ['pack', `${name}@${version}`, '--pack-destination', tmp, '--silent'], {
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .pop();
  fs.mkdirSync(target, { recursive: true });
  execFileSync('tar', ['-xzf', path.join(tmp, packed), '-C', target, '--strip-components=1']);
  console.log(`install-native: added ${name}@${version}`);
}

fs.rmSync(tmp, { recursive: true, force: true });
