'use strict';

const desk = new URLSearchParams(window.location.search).get('desk');
if (desk) document.getElementById('status').textContent = `Opening ${desk}...`;
