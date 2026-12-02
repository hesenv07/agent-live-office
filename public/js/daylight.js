// Day/night tied to the office time zone (office.config.json → timezone, location): approximate sun elevation.
import { OFFICE } from './office-config.js';

const TZ = OFFICE.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

export function localNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t)?.value);
  const hour = get('hour') % 24 + get('minute') / 60;
  const start = Date.UTC(get('year'), 0, 1);
  const doy = Math.floor((Date.UTC(get('year'), get('month') - 1, get('day')) - start) / 864e5) + 1;
  const offset = (Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute')) - Math.floor(date.getTime() / 60e3) * 60e3) / 36e5;
  return { hour, doy, offset };
}

// k: 0 = night, 1 = full daylight (morning/evening twilight in between)
export function daylight(date = new Date(), override = null) {
  const { hour, doy, offset } = localNow(date);
  const h = override ?? hour;
  const lat = (OFFICE.lat ?? 40) * Math.PI / 180;
  const lon = OFFICE.lon ?? offset * 15; // no location → centre of the time zone
  const B = (2 * Math.PI * (doy - 81)) / 365;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // minutes
  const noon = 12 + offset - lon / 15 - eot / 60;
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + doy)) / 365) * Math.PI / 180;
  const ha = (h - noon) * 15 * Math.PI / 180;
  const elev = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha)) * 180 / Math.PI;
  const k = Math.max(0, Math.min(1, (elev + 6) / 22));
  return { k, elev, hour: h };
}
