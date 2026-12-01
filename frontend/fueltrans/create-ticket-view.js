import {CLIENTS, PRIORITIES, escapeHTML as h} from './ticket-domain.js';
import {CATEGORIES, SYSTEM_TYPES, IMPACTS, CHANNELS, SOURCE_CREATE_STEPS} from './ticket-create16.js';

export const CLIENT_LOGOS = Object.freeze({
 UNIOIL: new URL('./assets/clients/unioil.png', import.meta.url).href,
 ARAMCO: new URL('./assets/clients/aramco.png', import.meta.url).href,
 REPHIL: new URL('./assets/clients/rephil.png', import.meta.url).href,
 PETRON: new URL('./assets/clients/petron.png', import.meta.url).href,
});
const options = (items, prompt) => `<option value="">${h(prompt)}</option>${items.map(value => `<option value="${h(value)}">${h(value)}</option>`).join('')}`;
const choices = (name, label, items) => `<div class="full source-choice-field"><span id="${name}-label">${label} <span class="source-required">*</span></span><select name="${name}" required hidden aria-label="${label}">${options(items, `Select ${label.toLowerCase()}`)}</select><div class="source-choices source-choices-${name}" role="group" aria-labelledby="${name}-label">${items.map(value => `<button type="button" class="source-choice" data-choice-field="${name}" data-choice-value="${h(value)}" aria-pressed="false">${h(value)}</button>`).join('')}</div></div>`;

// Only presentation is consolidated. Field names and payload validation stay unchanged.
export function renderCreateTicketForm({forced, localInfo}) {
 return `<ol class="source-step-progress" id="source-step-progress" aria-label="Ticket creation steps">${SOURCE_CREATE_STEPS.map((name, i) => `<li data-stage-label="${i}"><button type="button" data-go-step="${i}" aria-controls="create-stage-${i}"><span class="source-step-number" aria-hidden="true">${i + 1}</span><span>${h(name)}</span></button></li>`).join('')}</ol>
 <form id="ticket-form" novalidate>
 <section id="create-stage-0" data-create-stage="0" class="source-create-stage" aria-labelledby="create-heading-0"><h2 id="create-heading-0" tabindex="-1" class="source-visually-hidden">Client &amp; Location</h2>
 <p class="source-field-label">Client Organization <span class="source-required">*</span></p>
 <div class="source-client-cards" role="group" aria-label="Choose client organization">${(forced ? [forced] : CLIENTS).map(client => `<button type="button" class="source-client-card" data-client-choice="${h(client)}" aria-label="${h(client)}" aria-pressed="${forced === client}" ${forced ? 'disabled' : ''}><span class="source-client-logo"><img src="${h(CLIENT_LOGOS[client])}" alt="${h(client)} logo" width="160" height="60"></span><strong>${h(client)}</strong></button>`).join('')}</div>
 <label class="source-visually-hidden">Client *<select name="client" ${forced ? 'disabled' : ''} required tabindex="-1">${forced ? `<option value="${h(forced)}">${h(forced)}</option>` : options(CLIENTS, 'Select client')}</select></label>
 <div class="form-grid">
 <label>Ticket ID<input value="Auto-generated" readonly aria-describedby="create-ticket-id-help"><small id="create-ticket-id-help" class="muted">Assigned automatically when the ticket is submitted.</small></label>
 <label>Station ID *<input name="stationId" minlength="3" maxlength="120" required autocomplete="off" placeholder="Enter station ID"></label>
 <label class="full">Station Name *<input name="stationName" minlength="3" maxlength="160" required placeholder="Enter station name"></label>
 <details class="full source-station-history"><summary>Find a previously reported station</summary><button type="button" class="secondary" id="find-station-history">Find previous station entries</button><p class="muted" id="station-history-status" role="status">Historical names are suggestions. Confirm the station ID and name before submitting.</p><div id="station-history-suggestions" class="source-station-suggestions"></div></details>
 </div>
 <details class="source-batch-stations" aria-label="Additional batch stations"><summary>Additional stations (optional)</summary><p class="muted">Create one ticket per station, up to 10 total. Each station is submitted separately. Any incomplete submissions are clearly reported.</p><div id="batch-station-list"></div><button type="button" class="secondary" id="batch-add-station">+ Add Another Station</button><p class="muted" id="batch-station-feedback" role="status">1 station selected.</p></details>
 </section>
 <section id="create-stage-1" data-create-stage="1" class="source-create-stage" aria-labelledby="create-heading-1" hidden><h2 id="create-heading-1" tabindex="-1" class="source-visually-hidden">Classification</h2><div class="form-grid">
 ${choices('category', 'Category', CATEGORIES)}
 ${choices('systemType', 'System Type', SYSTEM_TYPES)}
 ${choices('priority', 'Priority Level', PRIORITIES)}
 <label class="full">Operational Impact *<select name="impactLevel" required>${options(IMPACTS, 'Select impact level…')}</select></label>
 <label>Estimated Downtime (minutes) <small class="muted">Optional</small><input type="number" name="downtimeMinutes" min="0" max="525600" step="any" placeholder="e.g., 45"></label>
 <label>Affected Terminals / Lanes <small class="muted">Optional</small><input type="number" name="affectedTerminals" min="0" max="10000" step="1"></label>
 <div class="full" id="critical-create-fields" hidden><div class="source-critical"><h3>Critical priority — additional information required</h3><label>Escalation Justification *<textarea name="escalationJustification" maxlength="500" minlength="10" rows="3"></textarea></label><label>Estimated Affected Transactions *<input name="affectedTransactions" type="number" min="1" max="100000000" step="1"></label></div></div>
 </div></section>
 <section id="create-stage-2" data-create-stage="2" class="source-create-stage" aria-labelledby="create-heading-2" hidden><h2 id="create-heading-2" tabindex="-1" class="source-visually-hidden">Issue Details</h2><div class="form-grid">
 <label class="full">Issue Title *<input name="title" minlength="5" maxlength="160" required placeholder="Brief summary of the issue"></label>
 <label class="full">Issue Description *<textarea name="description" minlength="20" maxlength="10000" rows="7" required placeholder="Detailed description of the issue, steps taken, and current status…" aria-describedby="create-description-help"></textarea><small class="muted" id="create-description-help">Minimum 20 characters <span id="create-description-count">0 characters</span></small></label>
 <label class="full">Reporting Channel *<select name="reportingChannel" required>${options(CHANNELS, 'Select channel…')}</select></label>
 <label class="full source-evidence-picker">Attachments (optional — up to 5 files)<input id="create-evidence-files" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,text/plain" aria-describedby="create-evidence-help create-evidence-status"></label><p id="create-evidence-help" class="muted full">JPEG, PNG, WebP, PDF or text — max 10 MB each, 25 MB total. Files upload after ticket creation and are not saved in drafts.</p><p id="create-evidence-status" role="status" class="muted full">No attachments selected.</p>
 </div>
 <details class="source-contact-details"><summary>Contact &amp; additional details (optional)</summary><div class="form-grid"><label>Reporter Contact Name<input name="contactName" maxlength="120"></label><label>Reporter Phone<input name="contactPhone" maxlength="50" autocomplete="off"></label><label class="full">Error Code / Reference<input name="errorCode" maxlength="50"></label></div></details>
 <label class="source-checkbox">Flag for shift handover <input type="checkbox" name="handoverFlag" ${localInfo.nearBoundary ? 'checked' : ''}></label>
 <p class="muted source-operational-info">${h(localInfo.shift)} · ${h(new Date(localInfo.operationalDate).toLocaleDateString())} (device local time). Handover is suggested near shift changes; you control the flag.</p>
 <details class="source-review-details"><summary>Review ticket details</summary><div id="source-create-review" class="source-create-review"></div></details>
 <div id="create-duplicate-warning" class="source-duplicate-warning" role="status"></div>
 <div class="source-submit-guidance"><p id="create-submit-status" role="status">Complete all required fields to enable submission.</p><div class="source-step-shortcuts">${SOURCE_CREATE_STEPS.map((name, i) => `<button type="button" class="secondary" data-go-step="${i}">Step ${i + 1}: ${h(name)}</button>`).join('')}</div></div>
 </section>
 <div class="source-create-nav"><button type="button" class="secondary" id="create-back">Back</button><span id="source-create-step-count" aria-live="polite">Step 1 of 3</span><button type="button" id="create-next">Continue</button><button type="submit" id="create-submit" disabled hidden aria-describedby="create-submit-status">Submit</button></div>
 </form>
 <details class="source-draft-actions" aria-label="Private ticket draft"><summary>Private ticket draft &amp; recovery</summary><p class="muted" id="create-draft-status" role="status">Checking saved draft…</p><div class="button-row"><button id="create-save-draft" type="button" class="secondary">Save draft</button><button id="create-restore-draft" type="button" class="secondary" disabled>Restore saved draft</button><button id="create-discard-draft" type="button" class="secondary" disabled>Discard saved draft</button></div></details>`;
}
