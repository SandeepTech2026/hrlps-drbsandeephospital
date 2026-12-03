'use strict';

// Desk chooser. Talks to the app only through window.hrlps (see preload.js).

const SVG_NS = 'http://www.w3.org/2000/svg';

// Simple line icons, one per known desk. Unknown desks get the generic one.
const ICONS = {
  reception: ['M4 20v-1a5 5 0 0 1 5-5h2', 'M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M17 12v8', 'M13 16h8'],
  doctor: ['M6 3v6a5 5 0 0 0 10 0V3', 'M4 3h4', 'M14 3h4', 'M11 14v2a4 4 0 0 0 8 0v-1', 'M19 15a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  pharmacy: ['M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7z', 'M8.5 8.5l7 7'],
  lab: ['M9 3h6', 'M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3', 'M7.5 15h9'],
  admin: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  generic: ['M4 5h16v11H4z', 'M9 20h6', 'M12 16v4'],
};

function icon(id) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[id] || ICONS.generic) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

function deskButton(desk) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'desk';
  button.dataset.desk = desk.id;

  const badge = document.createElement('span');
  badge.className = 'icon';
  badge.appendChild(icon(desk.id));

  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = desk.name;

  const text = document.createElement('span');
  text.className = 'text';
  text.textContent = desk.description || '';

  button.append(badge, title, text);
  button.addEventListener('click', async () => {
    for (const other of document.querySelectorAll('.desk')) other.disabled = true;
    const opened = await window.hrlps.openDesk(desk.id);
    if (!opened) for (const other of document.querySelectorAll('.desk')) other.disabled = false;
  });
  return button;
}

async function start() {
  const state = await window.hrlps.getState();
  if (!state) return;
  document.getElementById('hospital').textContent = state.hospitalName;
  document.getElementById('version').textContent = `HRLPS desktop ${state.version}`;
  const list = document.getElementById('desks');
  for (const desk of state.desks) list.appendChild(deskButton(desk));
  if (state.desks.some((desk) => desk.local)) {
    document.getElementById('local-note').hidden = false;
  }
  const first = list.querySelector('.desk');
  if (first) first.focus();
}

start();
