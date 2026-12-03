'use strict';

const message = new URLSearchParams(window.location.search).get('message');
document.getElementById('detail').textContent = message || 'No details available.';
