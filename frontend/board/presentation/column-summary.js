/** Revision 147: the Status column summary chooser, as in the reference boards.
 * Clicking the summary battery offers "All Labels" or "What's Done". */
import {mountPopup} from './essential-popup.js';

const OPTIONS = [['all', 'All Labels'], ['done', "What's Done"]];

export function openStatusSummaryPopup(trigger, {mode = 'all', onChoose} = {}) {
  const shell = mountPopup(trigger, {className: 'mb147-summary-popup', label: 'Status summary'});
  if (!shell) return;
  shell.paint('<div role="radiogroup" aria-label="Show in summary" class="mb147-summary-options">' +
    OPTIONS.map(([value, label]) =>
      '<label class="mb147-radio"><input type="radio" name="mb147-summary" value="' + value + '"' +
        (value === mode ? ' checked' : '') + '><span>' + label + '</span></label>').join('') +
    '</div>');
  const current = shell.popup.querySelector('input:checked');
  current?.focus({preventScroll: true});
  shell.popup.addEventListener('change', event => {
    const value = event.target?.value;
    if (!OPTIONS.some(([v]) => v === value)) return;
    shell.close();
    onChoose?.(value);
  });
}
