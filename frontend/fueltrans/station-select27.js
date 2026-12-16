// CP-FT-STATION-SELECT-27: Create Ticket station picker backed by Station Manager.
//
// Station ID was free text with advisory suggestions drawn from past tickets
// (station-lookup18.js), which is explicitly not an authoritative directory.
// This module projects the administrator-maintained registry
// (public.fueltrans_station_list_v1) into the options for one client network,
// so a station added in Station Manager becomes selectable here.
//
// Pure projection only. The registry read is authorized server-side by
// private.fueltrans_station_role(workspace_id,'read'); roles that cannot read it
// keep the free-text field, and so does a workspace whose registry is empty or
// whose Station Manager migration has not been applied. The submitted form
// fields (stationId, stationName) and validateSourceTicketDraft are unchanged.
import {CLIENTS} from './ticket-domain.js';

/** Registry networks use the same four codes as ticket clients. */
export function stationOptionsFor(registry, client) {
 const code = String(client || '').toUpperCase();
 if (!CLIENTS.includes(code)) return Object.freeze([]);
 const stations = Array.isArray(registry?.stations) ? registry.stations : [];
 const seen = new Set();
 const options = [];
 for (const station of stations) {
  if (station?.network !== code) continue;
  const siteId = String(station?.siteId || '').trim();
  const name = String(station?.name || '').trim();
  // validateSourceTicketDraft requires 3+ characters in both fields; an entry
  // that could not produce a valid ticket is not offered.
  if (siteId.length < 3 || siteId.length > 120 || name.length < 3 || name.length > 160) continue;
  const key = siteId.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);
  options.push(Object.freeze({siteId, name}));
 }
 options.sort((a, b) => a.siteId.localeCompare(b.siteId, 'en', {numeric: true, sensitivity: 'base'}));
 return Object.freeze(options);
}

/** The registry entry for a chosen site ID, or null when it is not listed. */
export function findStationOption(options, siteId) {
 const key = String(siteId || '').trim().toLowerCase();
 if (!key) return null;
 return (Array.isArray(options) ? options : []).find(o => o.siteId.toLowerCase() === key) || null;
}

/**
 * Whether the picker should offer a dropdown for this client.
 * An empty registry keeps free text rather than showing an empty select.
 */
export function stationPickerMode(options) {
 return (Array.isArray(options) ? options : []).length ? 'select' : 'manual';
}

export const STATION_MANUAL_VALUE = '__manual__';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** Options markup for the station select, including the manual-entry escape. */
export function stationSelectOptions(options, selected = '') {
 const list = Array.isArray(options) ? options : [];
 const chosen = String(selected || '');
 return `<option value="" ${chosen ? '' : 'selected'}>Select a station…</option>` +
  list.map(o => `<option value="${esc(o.siteId)}" ${o.siteId === chosen ? 'selected' : ''}>${esc(o.siteId)} — ${esc(o.name)}</option>`).join('') +
  `<option value="${STATION_MANUAL_VALUE}" ${chosen === STATION_MANUAL_VALUE ? 'selected' : ''}>Station not listed — enter manually</option>`;
}

/**
 * A registry read failure must never block ticket creation: the form falls back
 * to free text. Distinguishes the cases only to explain the fallback in the UI.
 */
export function registryFallbackNote(error) {
 const message = String(error?.message || '');
 if (error?.code === 'PGRST202' || /could not find the function|schema cache/i.test(message)) {
  return 'Station Manager is not installed in this workspace, so Station ID is entered manually.';
 }
 if (error?.code === '42501' || Number(error?.status) === 403 || /not permitted|permission/i.test(message)) {
  return 'Your role cannot read the station registry, so Station ID is entered manually.';
 }
 return 'The station registry could not be reached, so Station ID is entered manually.';
}
