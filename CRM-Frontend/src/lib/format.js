import { hrs, mins } from '../data/seed.js';


const money = n => '$'+Math.round(n).toLocaleString('en-AU');


function relTime(ts) {
  const d = Date.now() - ts;
  if (d < mins(1))  return 'now';
  if (d < hrs(1))   return Math.floor(d/mins(1)) + 'm';
  if (d < hrs(24))  return Math.floor(d/hrs(1)) + 'h';
  if (d < hrs(48))  return 'Yesterday';
  return Math.floor(d/hrs(24)) + 'd';
}

function clockTime(ts) {
  return new Date(ts).toLocaleTimeString('en-AU', { hour:'numeric', minute:'2-digit' });
}

function windowState(expires, channel) {
  if (channel === 'web') return { s:'none' };
  if (!expires) return { s:'closed', left:0 };
  const left = expires - Date.now();
  if (left <= 0)      return { s:'closed', left:0 };
  if (left < hrs(1))  return { s:'urgent', left };
  if (left < hrs(4))  return { s:'closing', left };
  return { s:'open', left };
}

function fmtLeft(ms) {
  const h = Math.floor(ms/hrs(1)), m = Math.floor((ms % hrs(1))/mins(1));
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/* Primitives */

export { money, relTime, clockTime, windowState, fmtLeft };
