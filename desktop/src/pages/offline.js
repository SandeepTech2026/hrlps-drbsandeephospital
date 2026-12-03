'use strict';

// "Cannot connect" screen. Retries on its own so a desk recovers without
// anyone touching it when the internet comes back.

const RETRY_SECONDS = 20;
const params = new URLSearchParams(window.location.search);
const desk = params.get('desk');
const reason = params.get('reason');
const code = params.get('code');

if (desk) {
  document.getElementById('heading').textContent = `Cannot reach HRLPS (${desk})`;
}
if (code) {
  document.getElementById('code').textContent = `Error ${code}`;
}

let remaining = RETRY_SECONDS;
let timer = null;
const countdown = document.getElementById('countdown');

function retry() {
  if (timer) clearInterval(timer);
  countdown.textContent = 'Connecting...';
  document.getElementById('retry').disabled = true;
  window.hrlps.retry();
}

if (reason === 'certificate') {
  // A failed security check must not be retried silently or clicked through.
  document.getElementById('message').textContent =
    'The secure connection to the HRLPS server could not be verified, so the app did not connect.';
  const tips = document.getElementById('tips');
  tips.textContent = '';
  for (const text of [
    "Check that this computer's date and time are correct.",
    'Do not enter any password. Tell the hospital administrator or HRLPS support.',
  ]) {
    const item = document.createElement('li');
    item.textContent = text;
    tips.appendChild(item);
  }
} else {
  const tick = () => {
    countdown.textContent = `Trying again in ${remaining} seconds`;
    if (remaining <= 0) retry();
    remaining -= 1;
  };
  tick();
  timer = setInterval(tick, 1000);
}

document.getElementById('retry').addEventListener('click', retry);

window.hrlps.getState().then((state) => {
  if (state && state.canChangeDesk) {
    const change = document.getElementById('change');
    change.hidden = false;
    change.addEventListener('click', () => {
      if (timer) clearInterval(timer);
      window.hrlps.showLauncher();
    });
  }
});
