'use strict';

// Runs before every installer build (npm run dist). Stops the build if
// hospital.config.json is wrong, and warns when the installer would only work
// on the computer that also runs the HRLPS servers.

const path = require('path');
const { loadConfig } = require('../src/config');

let config;
try {
  config = loadConfig(path.join(__dirname, '..', 'hospital.config.json'));
} catch (err) {
  console.error('\n  hospital.config.json has a problem:\n  ' + err.message + '\n');
  process.exit(1);
}

console.log(`\n  Hospital: ${config.hospitalName}`);
for (const desk of config.desks) {
  console.log(`  ${desk.name.padEnd(16)} ${desk.url}${desk.local ? '   (this computer only)' : ''}`);
}

const local = config.desks.filter((desk) => desk.local);
if (local.length > 0) {
  console.warn(
    '\n  WARNING: ' +
      (local.length === config.desks.length ? 'all desks point' : 'some desks point') +
      ' to localhost.\n' +
      '  This installer is a TEST build. It only works on a computer that is also\n' +
      '  running the HRLPS servers. Before giving an installer to a hospital, put the\n' +
      '  real https:// addresses in hospital.config.json and build again.\n'
  );
  if (process.argv.includes('--production')) {
    console.error('  Build stopped: --production does not allow localhost addresses.\n');
    process.exit(1);
  }
} else {
  console.log('\n  All desks use secure https:// addresses.\n');
}
