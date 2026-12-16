// CP-FT-STATION-SELECT-27: Create Ticket station picker backed by Station Manager.
//
// Station ID was free text with advisory suggestions drawn from past tickets
// (station-lookup18.js), which is explicitly not an authoritative directory.
// This module projects the administrator-maintained registry
// (public.fueltrans_station_list_v1) into the options for one client network,
// so a station added in Station Manager becomes selectable here.
//
// Pure projection only. The registry read is authorized server-side by
// private.fueltrans_station_role(workspace_id,'read'). The submitted fields are
// unchanged.
//
// CP-FT-CREATE-33 removed the free-text fallback. A ticket may no longer name a
// station Station Manager does not hold, so the station on a ticket always
// resolves to a real record and the two cannot drift apart through a typo. A
// role or workspace that cannot read the registry is now blocked from raising a
// ticket and told why, rather than quietly inventing a station.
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

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** Options markup for the station select. Registry stations only. */
export function stationSelectOptions(options, selected = '') {
 const list = Array.isArray(options) ? options : [];
 const chosen = String(selected || '');
 return `<option value="" ${chosen ? '' : 'selected'}>Select a station…</option>` +
  list.map(o => `<option value="${esc(o.siteId)}" ${o.siteId === chosen ? 'selected' : ''}>${esc(o.siteId)} — ${esc(o.name)}</option>`).join('');
}

/**
 * Why the list is empty. With no manual fallback these are blocking conditions,
 * so each one says who can fix it rather than offering a way around it.
 */
export function registryFallbackNote(error) {
 const message = String(error?.message || '');
 if (error?.code === 'PGRST202' || /could not find the function|schema cache/i.test(message)) {
  return 'Station Manager is not installed in this workspace, so no station can be chosen. Ask an administrator to install it.';
 }
 if (error?.code === '42501' || Number(error?.status) === 403 || /not permitted|permission/i.test(message)) {
  return 'Your role cannot read the station registry, so no station can be chosen. Ask an administrator for access.';
 }
 return 'The station registry could not be reached, so no station can be chosen. Check your connection and reopen this page.';
}

/**
 * CP-FT-CREATE-33: what the Station Location panel shows for a chosen station.
 * Returns null when nothing is selected, so the panel simply does not render.
 */
export function stationLocationFor(registry, client, siteId) {
 const option = findStationOption(stationOptionsFor(registry, client), siteId);
 if (!option) return null;
 const network = String(client || '').toUpperCase();
 return Object.freeze({network, siteId: option.siteId, name: option.name});
}

/** Ticket entry receives only the reporter's own network, site ID and name. */
export function parseReporterStationRegistry(result, workspaceId, expectedClient) {
 if(!CLIENTS.includes(expectedClient)||result?.contract!=='fueltrans-ticket-stations-v1'||
    result.workspaceId!==workspaceId||result.clientCode!==expectedClient||!Array.isArray(result.stations))
  throw new Error('Invalid signed ticket station list.');
 return Object.freeze({stations:Object.freeze(result.stations.map(station=>{
  if(!station||typeof station.siteId!=='string'||typeof station.name!=='string'||
     !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(station.siteId)||
     !station.name.trim()||station.name.length>160)
   throw new Error('Invalid station in the signed ticket station list.');
  return Object.freeze({network:expectedClient,siteId:station.siteId,name:station.name});
 }))});
}
