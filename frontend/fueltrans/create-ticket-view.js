import {CLIENTS, PRIORITIES, escapeHTML as h} from './ticket-domain.js';
import {CATEGORIES, SYSTEM_TYPES, IMPACTS, CHANNELS, SOURCE_CREATE_STEPS} from './ticket-create16.js';
import {lucideMarkup} from '../lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const CLIENT_LOGOS = Object.freeze({
 UNIOIL: new URL('./assets/clients/unioil.png', import.meta.url).href,
 ARAMCO: new URL('./assets/clients/aramco.png', import.meta.url).href,
 REPHIL: new URL('./assets/clients/rephil.png', import.meta.url).href,
 PETRON: new URL('./assets/clients/petron.png', import.meta.url).href,
});
const options = (items, prompt) => `<option value="">${h(prompt)}</option>${items.map(value => `<option value="${h(value)}">${h(value)}</option>`).join('')}`;
const choices = (name, label, items) => `<div class="full source-choice-field"><span id="${name}-label">${label} <span class="source-required">*</span></span><select name="${name}" required hidden aria-label="${label}">${options(items, `Select ${label.toLowerCase()}`)}</select><div class="source-choices source-choices-${name}" role="group" aria-labelledby="${name}-label">${items.map(value => `<button type="button" class="source-choice" data-choice-field="${name}" data-choice-value="${h(value)}" aria-pressed="false">${h(value)}</button>`).join('')}</div></div>`;

/**
 * CP-FT-CREATE-33: the Station Location panel shown once a station is chosen,
 * matching the original. Colour comes from the client, via a data attribute, so
 * the palette lives in CSS rather than here.
 */
export function renderStationLocation(location) {
 if (!location) return '';
 return `<div class="ft-station-location-card" data-network="${h(location.network)}">
  <span class="ft-station-location-icon" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${lucideMarkup('building-2')}</svg></span>
  <div class="ft-station-location-body">
   <p class="ft-station-location-eyebrow">Station location</p>
   <strong class="ft-station-location-name">${h(location.name)}</strong>
   <p class="ft-station-location-meta"><span class="ft-station-location-tag">${h(location.siteId)}</span><span class="ft-station-location-network">${h(location.network)} Network</span></p>
  </div>
 </div>`;
}

// Only presentation is consolidated. Field names and payload validation stay unchanged.
export function renderCreateTicketForm({forced}) {
 return `<ol class="source-step-progress" id="source-step-progress" aria-label="Ticket creation steps">${SOURCE_CREATE_STEPS.map((name, i) => `<li data-stage-label="${i}"><button type="button" data-go-step="${i}" aria-controls="create-stage-${i}"><span class="source-step-number" aria-hidden="true"><span class="source-step-digit">${i + 1}</span><svg class="source-step-check" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" focusable="false">${lucideMarkup('check')}</svg></span><span>${h(name)}</span></button></li>`).join('')}</ol>
 <form id="ticket-form" novalidate>
 <section id="create-stage-0" data-create-stage="0" class="source-create-stage" aria-labelledby="create-heading-0"><h2 id="create-heading-0" tabindex="-1" class="source-visually-hidden">Client &amp; Location</h2>
 <p class="source-field-label">Client Organization <span class="source-required">*</span></p>
 <div class="source-client-cards" role="group" aria-label="Choose client organization">${(forced ? [forced] : CLIENTS).map(client => `<button type="button" class="source-client-card" data-client-choice="${h(client)}" aria-label="${h(client)}" aria-pressed="${forced === client}" ${forced ? 'disabled' : ''}><span class="source-client-check" aria-hidden="true"></span><span class="source-client-logo"><img src="${h(CLIENT_LOGOS[client])}" alt="${h(client)} logo" width="160" height="60"></span><strong>${h(client)}</strong></button>`).join('')}</div>
 <label class="source-visually-hidden">Client *<select name="client" ${forced ? 'disabled' : ''} required tabindex="-1">${forced ? `<option value="${h(forced)}">${h(forced)}</option>` : options(CLIENTS, 'Select client')}</select></label>
 <div class="ft-station-location" data-station-location hidden aria-live="polite"></div>
 <div class="form-grid">
 <label>Ticket ID<input id="create-ticket-id" data-ticket-id-preview value="Auto-generated" readonly aria-describedby="create-ticket-id-help"><small id="create-ticket-id-help" class="muted" data-ticket-id-help>Will auto-generate when client is selected.</small></label>
 <label>Station ID *<select name="stationId" id="create-station-select" data-station-select required aria-label="Station ID" aria-describedby="create-station-note"></select><input name="stationId" id="create-station-manual" data-station-manual hidden disabled minlength="3" maxlength="120" autocomplete="off" placeholder="Enter station ID" aria-label="Station ID"><small class="muted" id="create-station-note" data-station-note hidden></small></label>
 <label class="full" data-station-name-field hidden>Station Name *<input name="stationName" data-station-name minlength="3" maxlength="160" required readonly placeholder="Enter station name"></label>
 </div>
 </section>
 <section id="create-stage-1" data-create-stage="1" class="source-create-stage" aria-labelledby="create-heading-1" hidden><h2 id="create-heading-1" tabindex="-1" class="source-visually-hidden">Classification</h2><div class="form-grid">
  <label class="full">Category *<select name="category" required>${options(CATEGORIES, 'Select category…')}</select></label>
 ${choices('systemType', 'System Type', SYSTEM_TYPES)}
 ${choices('priority', 'Priority Level', PRIORITIES)}
 <label class="full">Operational Impact *<select name="impactLevel" required>${options(IMPACTS, 'Select impact level…')}</select></label>
 <label class="full">Estimated Downtime (minutes) <small class="muted">Optional</small><input type="number" name="downtimeMinutes" min="0" max="525600" step="any" placeholder="e.g., 45"></label>
 <div class="full" id="critical-create-fields" hidden><div class="source-critical"><h3>Critical priority — additional information required</h3><label>Escalation Justification *<textarea name="escalationJustification" maxlength="500" minlength="10" rows="3"></textarea></label><label>Estimated Affected Transactions *<input name="affectedTransactions" type="number" min="1" max="100000000" step="1"></label></div></div>
 </div></section>
 <section id="create-stage-2" data-create-stage="2" class="source-create-stage" aria-labelledby="create-heading-2" hidden><h2 id="create-heading-2" tabindex="-1" class="source-visually-hidden">Issue Details</h2><div class="form-grid">
 <label class="full">Issue Title *<input name="title" minlength="5" maxlength="160" required placeholder="Brief summary of the issue"></label>
 <label class="full">Issue Description *<textarea name="description" minlength="20" maxlength="10000" rows="7" required placeholder="Detailed description of the issue, steps taken, and current status…" aria-describedby="create-description-help"></textarea><small class="muted" id="create-description-help">Minimum 20 characters <span id="create-description-count">0 characters</span></small></label>
 <label class="full">Reporting Channel *<select name="reportingChannel" required>${options(CHANNELS, 'Select channel…')}</select></label>
 <label class="full source-evidence-picker">Attachments (optional — up to 5 files)<input id="create-evidence-files" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,text/plain" aria-describedby="create-evidence-help create-evidence-status"></label><p id="create-evidence-help" class="muted full">JPEG, PNG, WebP, PDF or text — max 10 MB each, 25 MB total. Files upload after ticket creation.</p><p id="create-evidence-status" role="status" class="muted full">No attachments selected.</p>
 </div>
 <p id="create-submit-status" class="ft-submit-hint" role="status">Complete all steps to enable submission.</p>
 </section>
 <div class="source-create-nav"><button type="button" class="secondary" id="create-back">Back</button><span id="source-create-step-count" aria-live="polite">Step 1 of 3</span><button type="button" id="create-next">Continue</button><button type="submit" id="create-submit" disabled hidden aria-describedby="create-submit-status">Submit</button></div>
 </form>`;
}
