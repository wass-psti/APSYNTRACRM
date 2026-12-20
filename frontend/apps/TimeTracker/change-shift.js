/**
 * Change Shift dialog (CP-TT-CHANGE-SHIFT-03): TimeTracker-styled, no browser time picker.
 * Location acquisition starts on the initiating click. Nothing is persisted on cancellation.
 * `save(time, geo)` receives the chosen Philippine time as "HH:MM" (24-hour).
 */
import { lucideMarkup } from '../../lucide-icons.js';

const PHT = 'Asia/Manila';
const icon = (name, extra = '') =>
 '<svg class="tt-shift-icon' + extra + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + lucideMarkup(name) + '</svg>';

/** Minutes since midnight in Philippine time. */
export function manilaMinuteOfDay(now = new Date()) {
 const parts = new Intl.DateTimeFormat('en-US', { timeZone: PHT, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .formatToParts(now);
 const get = type => Number(parts.find(part => part.type === type)?.value);
 return get('hour') * 60 + get('minute');
}

/** "2:00 PM" for a minute of the day (wraps past midnight). */
export function formatShiftMinute(minute) {
 const m = ((minute % 1440) + 1440) % 1440, h = Math.floor(m / 60);
 return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
}

/** Why `minute` cannot be saved now, or '' when it can. Must be a later minute today. */
export function shiftTimeProblem(minute, nowMinute) {
 if (!Number.isInteger(minute) || minute < 0 || minute > 1439) return 'Choose a start time.';
 if (minute <= nowMinute) return 'Choose a time later than now (' + formatShiftMinute(nowMinute) + ').';
 return '';
}

/** The next half hour after now, capped at 11:30 PM (the default suggestion). */
export function defaultShiftMinute(nowMinute) {
 return Math.min(1410, (Math.floor(nowMinute / 30) + 1) * 30);
}

export function changeShiftDialog(capture, save, { now = () => new Date() } = {}) {
 const dialog = document.createElement('dialog');
 dialog.className = 'tt-shift-dialog';
 dialog.setAttribute('aria-labelledby', 'tt-shift-title');
 dialog.setAttribute('aria-describedby', 'tt-shift-intro');
 dialog.innerHTML = `<form class="tt-shift-form" novalidate>
  <header class="tt-shift-head">
   <span class="tt-shift-badge">${icon('clock')}</span>
   <div>
    <h2 id="tt-shift-title">Change Shift</h2>
    <p id="tt-shift-intro">Move today's start time. Your 9-hour shift moves with it.</p>
   </div>
   <button type="button" class="tt-shift-close" data-shift="cancel" aria-label="Close">${icon('x')}</button>
  </header>
  <fieldset class="tt-shift-time">
   <legend>Expected clock-in <span>Philippine time</span></legend>
   <div class="tt-shift-picker">
    <div class="tt-shift-segment">
     <button type="button" class="tt-shift-step" data-step="hour" data-by="1" aria-label="Later hour">${icon('chevron-down', ' is-up')}</button>
     <input class="tt-shift-value" data-part="hour" inputmode="numeric" maxlength="2" autocomplete="off" role="spinbutton" aria-label="Hour" aria-valuemin="1" aria-valuemax="12">
     <button type="button" class="tt-shift-step" data-step="hour" data-by="-1" aria-label="Earlier hour">${icon('chevron-down')}</button>
    </div>
    <span class="tt-shift-colon" aria-hidden="true">:</span>
    <div class="tt-shift-segment">
     <button type="button" class="tt-shift-step" data-step="minute" data-by="5" aria-label="5 minutes later">${icon('chevron-down', ' is-up')}</button>
     <input class="tt-shift-value" data-part="minute" inputmode="numeric" maxlength="2" autocomplete="off" role="spinbutton" aria-label="Minute" aria-valuemin="0" aria-valuemax="59">
     <button type="button" class="tt-shift-step" data-step="minute" data-by="-5" aria-label="5 minutes earlier">${icon('chevron-down')}</button>
    </div>
    <div class="tt-shift-period" role="radiogroup" aria-label="AM or PM">
     <button type="button" role="radio" data-period="AM">AM</button>
     <button type="button" role="radio" data-period="PM">PM</button>
    </div>
   </div>
   <div class="tt-shift-quick" aria-label="Quick picks">
    <button type="button" data-quick="30">In 30 min</button>
    <button type="button" data-quick="60">In 1 hour</button>
    <button type="button" data-quick="120">In 2 hours</button>
   </div>
  </fieldset>
  <p class="tt-shift-summary" aria-live="polite"></p>
  <p class="tt-shift-error" role="alert" hidden></p>
  <div class="tt-shift-location is-pending" role="status" aria-live="polite">
   ${icon('map-pin')}<span>Finding your location…</span>
  </div>
  <footer class="tt-shift-actions">
   <button type="button" class="tt-shift-cancel" data-shift="cancel">Cancel</button>
   <button type="submit" class="tt-shift-save" disabled>Save shift</button>
  </footer>
 </form>`;
 document.body.append(dialog);
 const form = dialog.querySelector('form');
 const hourInput = form.querySelector('[data-part="hour"]');
 const minuteInput = form.querySelector('[data-part="minute"]');
 const periods = [...form.querySelectorAll('[data-period]')];
 const summary = form.querySelector('.tt-shift-summary');
 const error = form.querySelector('.tt-shift-error');
 const location = form.querySelector('.tt-shift-location');
 const locationText = location.querySelector('span');
 const submit = form.querySelector('.tt-shift-save');
 const controls = () => form.querySelectorAll('button, input');
 let geo, saving = false, touched = false, opened = false;
 let minute = defaultShiftMinute(manilaMinuteOfDay(now()));

 const render = () => {
  const h = Math.floor(minute / 60);
  if (document.activeElement !== hourInput) hourInput.value = String(h % 12 || 12);
  if (document.activeElement !== minuteInput) minuteInput.value = String(minute % 60).padStart(2, '0');
  hourInput.setAttribute('aria-valuenow', String(h % 12 || 12));
  minuteInput.setAttribute('aria-valuenow', String(minute % 60));
  hourInput.setAttribute('aria-valuetext', formatShiftMinute(minute));
  minuteInput.setAttribute('aria-valuetext', formatShiftMinute(minute));
  for (const button of periods) {
   const on = (button.dataset.period === 'PM') === (h >= 12);
   button.setAttribute('aria-checked', String(on));
   button.classList.toggle('is-selected', on);
  }
  const problem = shiftTimeProblem(minute, manilaMinuteOfDay(now()));
  summary.innerHTML = problem ? '' : 'Late after <strong>' + formatShiftMinute(minute) +
   '</strong>. Shift ends around <strong>' + formatShiftMinute(minute + 600) + '</strong> (9 paid hours + 1‑hour break).';
  error.hidden = !(problem && touched);
  error.textContent = problem;
  submit.disabled = saving || !geo || Boolean(problem);
 };
 const setMinute = value => { minute = ((value % 1440) + 1440) % 1440; touched = true; render(); };
 const setHour12 = (hour12, pm) => setMinute(((hour12 % 12) + (pm ? 12 : 0)) * 60 + minute % 60);

 form.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target || saving) return;
  if (target.dataset.shift === 'cancel') dialog.close();
  else if (target.dataset.step === 'hour') setMinute(minute + Number(target.dataset.by) * 60);
  else if (target.dataset.step === 'minute') {
   const by = Number(target.dataset.by), m = minute % 60;
   // Snap to the 5-minute grid first, then step.
   const snapped = by > 0 ? Math.floor(m / 5) * 5 + 5 : Math.ceil(m / 5) * 5 - 5;
   setMinute(minute - m + snapped);
  } else if (target.dataset.period) setHour12(Math.floor(minute / 60) % 12, target.dataset.period === 'PM');
  else if (target.dataset.quick) {
   const ahead = manilaMinuteOfDay(now()) + Number(target.dataset.quick);
   setMinute(Math.min(1439, Math.ceil(ahead / 5) * 5));
  }
 });
 for (const input of [hourInput, minuteInput]) {
  input.addEventListener('keydown', event => {
   const by = { ArrowUp: 1, ArrowDown: -1, PageUp: 1, PageDown: -1 }[event.key];
   if (!by) return;
   event.preventDefault();
   setMinute(minute + by * (input === hourInput ? 60 : event.key.startsWith('Page') ? 10 : 1));
  });
  input.addEventListener('input', () => {
   input.value = input.value.replace(/\D/g, '').slice(0, 2);
   const n = Number(input.value);
   if (input.value === '') return;
   if (input === hourInput && n >= 1 && n <= 12) setHour12(n, minute >= 720);
   if (input === minuteInput && n <= 59) setMinute(minute - minute % 60 + n);
  });
  input.addEventListener('blur', render);
  // Select on pointer/keyboard focus so typing replaces the value (not on the initial open).
  input.addEventListener('focus', () => { if (opened) input.select(); });
 }
 for (const radio of periods) radio.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  setHour12(Math.floor(minute / 60) % 12, minute < 720);
  periods.find(button => button.classList.contains('is-selected'))?.focus();
 });

 render();
 dialog.showModal();
 hourInput.focus();
 opened = true;
 return new Promise(resolve => {
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue === 'saved'); });
  // A click on the dimmed backdrop (outside the panel) closes the dialog.
  dialog.addEventListener('click', event => { if (event.target === dialog && !saving) dialog.close(); });
  capture().then(position => {
   if (!dialog.open) return;
   geo = position;
   location.className = 'tt-shift-location is-ready';
   locationText.textContent = 'Location captured (±' + Math.ceil(geo.accuracy) + ' m)';
   render();
  }).catch(() => {
   location.className = 'tt-shift-location is-error';
   locationText.textContent = 'Location unavailable. Allow location access, then reopen Change Shift.';
  });
  form.addEventListener('submit', async event => {
   event.preventDefault();
   touched = true;
   render();
   if (!geo || saving || shiftTimeProblem(minute, manilaMinuteOfDay(now()))) return;
   saving = true;
   for (const control of controls()) control.disabled = true;
   submit.textContent = 'Saving…';
   try {
    await save(String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0'), geo);
    dialog.close('saved');
   } catch (failure) {
    saving = false;
    for (const control of controls()) control.disabled = false;
    submit.textContent = 'Save shift';
    error.hidden = false;
    error.textContent = failure?.message || 'Unable to confirm the shift. Refresh attendance.';
    render();
    error.hidden = false;
    error.textContent = failure?.message || 'Unable to confirm the shift. Refresh attendance.';
   }
  });
 });
}
