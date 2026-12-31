/** Revision 147: the Files column, following the reference boards.
 *
 * Cell: one chip per file (type icon and extension), "+N" when there are
 * more than three, and an add control on hover. Picker: the files in the cell
 * (open or remove each) and the "Add file" menu. "From Computer" uploads to
 * the board's private folder of the existing work-board-files bucket at
 * <board>/<item>/file-<column>-<file id>; the other sources are shown as the
 * reference shows them but need their own connection first.
 *
 * No public URLs, no service keys and no style attributes: files are read back
 * with the signed session, and every size is a class or data attribute.
 */
import {validUuid} from '../../data.js';
import {BoardUpdateAttachmentStorage} from '../collaboration/board-update-attachments.js';
import {mountPopup, guardedSave, errorLine, icon, esc} from './essential-popup.js';

export const FILES_COLUMN_FILE_LIMIT = 20 * 1024 * 1024;
export const FILES_COLUMN_MAX = 50;
const bucket = 'work-board-files';
const validMime = value => typeof value === 'string' && value.length <= 160 &&
  /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(value);
const encode = path => path.split('/').map(encodeURIComponent).join('/');
const badName = name => typeof name !== 'string' || !name.trim() || Array.from(name.trim()).length > 240 ||
  /[\u0000-\u001f\u007f]/.test(name);

/** Where a file of this column lives in the bucket. */
export function filesColumnPath(boardId, itemId, columnId, fileId) {
  if (![boardId, itemId, columnId, fileId].every(validUuid)) throw Error('Invalid file scope.');
  return boardId + '/' + itemId + '/file-' + columnId + '-' + fileId;
}

/** True when a path is a Files-column object of this board. */
export function validFilesColumnPath(path, boardId) {
  if (typeof path !== 'string' || !validUuid(boardId)) return false;
  const parts = path.split('/');
  if (parts.length !== 3 || parts[0] !== boardId || !validUuid(parts[1]) || !parts[2].startsWith('file-')) return false;
  const tail = parts[2].slice(5);
  return tail.length === 73 && tail[36] === '-' && validUuid(tail.slice(0, 36)) && validUuid(tail.slice(37));
}

/** The files a cell holds, keeping only well-formed entries of this board. */
export function filesList(value, boardId) {
  if (!Array.isArray(value)) return [];
  return value.filter(file => file && validUuid(file.id) && validFilesColumnPath(file.path, boardId) &&
    file.path.endsWith('-' + file.id) && !badName(file.name) &&
    Number.isSafeInteger(file.size) && file.size >= 0 && file.size <= FILES_COLUMN_FILE_LIMIT && validMime(file.mime));
}

/** Checks a picked batch before anything is uploaded. */
export function selectColumnFiles(files, existing = 0) {
  const list = Array.from(files || []);
  if (!list.length) return [];
  if (existing + list.length > FILES_COLUMN_MAX) throw Error('A Files cell holds at most ' + FILES_COLUMN_MAX + ' files.');
  return list.map(file => {
    if (!file || badName(file.name) || !Number.isSafeInteger(file.size) || file.size < 0)
      throw Error('Each file needs a name of up to 240 characters.');
    if (file.size > FILES_COLUMN_FILE_LIMIT) throw Error(file.name.trim() + ' is larger than 20 MB.');
    const mime = String(file.type || 'application/octet-stream').toLowerCase();
    return {file, id: crypto.randomUUID(), name: file.name.trim(), size: file.size,
      mime: validMime(mime) ? mime : 'application/octet-stream'};
  });
}

const EXT_KIND = [
  [/^(png|jpe?g|gif|webp|bmp|svg|heic|avif)$/, 'image', '#579bfc'],
  [/^pdf$/, 'pdf', '#e2445c'],
  [/^(docx?|odt|rtf|txt|md)$/, 'doc', '#2b76e5'],
  [/^(xlsx?|ods|csv|tsv)$/, 'sheet', '#00c875'],
  [/^(pptx?|odp|key)$/, 'slides', '#fdab3d'],
  [/^(zip|rar|7z|gz|tar)$/, 'archive', '#a25ddc']
];
export function fileExtension(name) {
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}
function fileKind(file) {
  const ext = fileExtension(file.name);
  if (String(file.mime).startsWith('image/')) return ['image', '#579bfc'];
  for (const [pattern, kind, paint] of EXT_KIND) if (pattern.test(ext)) return [kind, paint];
  return ['file', '#676879'];
}
export function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}
function chip(file) {
  const [kind, paint] = fileKind(file);
  const ext = fileExtension(file.name).slice(0, 4).toUpperCase() || 'FILE';
  return '<span class="mb147-file-chip" data-file-id="' + esc(file.id) + '" data-kind="' + kind + '" data-mb140-paint="' + paint + '" title="' + esc(file.name) + '">' +
    '<span aria-hidden="true">' + esc(ext) + '</span></span>';
}

/** Cell markup for a Files value. */
export function filesCellMarkup(value, {boardId} = {}) {
  const files = filesList(value, boardId);
  if (!files.length) {
    return '<span class="mb147-files-cell is-empty" aria-label="No files">' +
      '<span class="mb147-files-add" aria-hidden="true">' + icon('file-plus', 16) + '</span></span>';
  }
  const shown = files.slice(0, 3);
  return '<span class="mb147-files-cell" aria-label="' + esc(files.length + ' file' + (files.length === 1 ? '' : 's') + ': ' +
    files.map(f => f.name).join(', ')) + '">' + shown.map(chip).join('') +
    (files.length > 3 ? '<span class="mb147-file-more" aria-hidden="true">+' + (files.length - 3) + '</span>' : '') +
    '<span class="mb147-files-add" aria-hidden="true">' + icon('plus', 14) + '</span></span>';
}

/** Signed storage for one item's Files cells. */
export class BoardFilesColumnStorage extends BoardUpdateAttachmentStorage {
  constructor(auth, boardId, itemId, options = {}) {
    super(auth, boardId, itemId, options);
  }
  /** Uploads picked files; returns the cell entries in the same order. */
  async upload(columnId, selected, onProgress = () => {}) {
    if (!validUuid(columnId)) throw Error('Invalid Files column.');
    const entries = [];
    for (const pick of selected) {
      this.check();
      const path = filesColumnPath(this.boardId, this.itemId, columnId, pick.id);
      await this.request('object/' + bucket + '/' + encode(path), {
        method: 'POST', headers: {'Content-Type': pick.mime, 'x-upsert': 'false'}, body: pick.file
      });
      entries.push({id: pick.id, path, name: pick.name, size: pick.size, mime: pick.mime,
        uploaded_at: new Date().toISOString(), uploaded_by: this.actor});
      onProgress(entries.length, selected.length);
    }
    return entries;
  }
  /** Best-effort removal of objects this board no longer references. */
  async remove(paths) {
    const list = paths.filter(path => validFilesColumnPath(path, this.boardId));
    if (list.length) {
      await this.request('object/' + bucket, {method: 'DELETE', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prefixes: list})});
    }
  }
  /** Reads a file back with the signed session. */
  async read(file) {
    if (!validFilesColumnPath(file?.path, this.boardId) || !Number.isSafeInteger(file.size)) throw Error('Invalid file.');
    const bytes = await this.request('object/authenticated/' + bucket + '/' + encode(file.path),
      {method: 'GET', expectedBytes: file.size});
    this.check();
    return new Blob([bytes], {type: validMime(file.mime) ? file.mime : 'application/octet-stream'});
  }
}

/** Sources offered by the Add file menu, in the reference order. */
export const FILE_SOURCES = Object.freeze([
  {id: 'computer', label: 'From Computer', icon: 'monitor', ready: true},
  {id: 'doc', label: 'Doc', icon: 'file-text'},
  {id: 'link', label: 'From Link', icon: 'link', divider: true},
  {id: 'gdrive', label: 'From Google Drive', icon: 'hard-drive', provider: 'Google Drive'},
  {id: 'dropbox', label: 'From Dropbox', icon: 'box', provider: 'Dropbox'},
  {id: 'box', label: 'From Box', icon: 'box', provider: 'Box'},
  {id: 'onedrive', label: 'From OneDrive & SharePoint', icon: 'cloud', provider: 'OneDrive & SharePoint'}
]);

function sourceMenu() {
  return '<ul class="mb147-file-sources" role="menu" aria-label="Add file">' + FILE_SOURCES.map(source =>
    (source.divider ? '<li class="mb147-divider" role="separator"></li>' : '') +
    '<li role="none"><button type="button" role="menuitem" data-source="' + source.id + '">' +
      icon(source.icon, 16) + '<span>' + esc(source.label) + '</span></button></li>').join('') + '</ul>';
}

function sourcePanel(id) {
  const source = FILE_SOURCES.find(entry => entry.id === id);
  if (!source) return '';
  const back = '<button type="button" class="mb144-text-action mb147-back" data-back>' + icon('chevron-left', 14) + 'Back</button>';
  if (id === 'link') {
    return back + '<h4 class="mb147-panel-title">Upload file from link</h4>' +
      '<label class="mb147-field"><span>Paste any type of link</span>' +
        '<input type="url" placeholder="e.g. pdf, adobe, mov, figma" disabled></label>' +
      '<label class="mb147-field"><span>Text to display</span><input type="text" placeholder="e.g. Google me" disabled></label>' +
      '<p class="mb147-note">Linked files are coming in a later step.</p>' +
      '<div class="mb147-actions"><button type="button" class="mb144-primary" disabled>Add</button></div>';
  }
  if (source.provider) {
    return back + '<div class="mb147-connect">' + icon(source.icon, 28) +
      '<h4 class="mb147-panel-title">Please sign in to ' + esc(source.provider) + ' to continue</h4>' +
      '<p class="mb147-note">' + esc(source.provider) + ' needs to be connected by an administrator before files can be picked from it.</p>' +
      '<button type="button" class="mb144-primary" disabled>Sign in</button></div>';
  }
  return back + '<div class="mb147-connect">' + icon(source.icon, 28) +
    '<h4 class="mb147-panel-title">' + esc(source.label) + '</h4>' +
    '<p class="mb147-note">' + esc(source.label) + ' is coming in a later step. Use From Computer to add files now.</p></div>';
}

/**
 * Opens the Files picker on a cell.
 *  - onUpload(fileList) uploads and saves; returns a promise.
 *  - onRemove(file) unlinks a file; onOpen(file) downloads it; onView(file) shows it.
 */
export function openFilesPicker(trigger, {value, boardId, canEdit = false, onUpload, onRemove, onOpen, onView} = {}) {
  const shell = mountPopup(trigger, {className: 'mb147-files-popup', label: 'Files'});
  if (!shell) return;
  let files = filesList(value, boardId);
  let view = files.length ? 'list' : 'menu';
  let progress = '';
  const input = shell.doc.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.hidden = true;
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;

  function draw() {
    let body = '';
    if (view === 'list') {
      body = '<div class="mb147-files-head"><h4>Files</h4>' +
        (canEdit ? '<button type="button" class="mb144-primary mb147-add" data-add>' + icon('plus', 14) + 'Add file</button>' : '') +
        '</div><ul class="mb147-files-list">' + files.map(file =>
          '<li><button type="button" class="mb147-file-view" data-view="' + esc(file.id) + '" title="' + esc('Open ' + file.name) + '">' + chip(file) +
            '<span class="mb147-file-name"><strong>' + esc(file.name) + '</strong><small>' + formatFileSize(file.size) + '</small></span></button>' +
            '<button type="button" class="mb147-icon-button" data-open="' + esc(file.id) + '" aria-label="Download ' + esc(file.name) +
              '" title="Download">' + icon('download', 16) + '</button>' +
            (canEdit ? '<button type="button" class="mb147-icon-button" data-remove="' + esc(file.id) + '" aria-label="Remove ' +
              esc(file.name) + '" title="Remove">' + icon('trash-2', 16) + '</button>' : '') +
          '</li>').join('') + '</ul>';
    } else if (view === 'menu') {
      body = (files.length ? '<button type="button" class="mb144-text-action mb147-back" data-back>' + icon('chevron-left', 14) +
        'Back</button>' : '') + sourceMenu();
    } else {
      body = sourcePanel(view);
    }
    shell.paint(body + (progress ? '<p class="mb147-progress" role="status">' + esc(progress) + '</p>' : '') +
      errorLine(shell.state.error));
    if (!input.isConnected) shell.popup.append(input);
  }

  input.addEventListener('change', async () => {
    const picked = input.files;
    if (!picked?.length) return;
    shell.state.error = '';
    progress = 'Uploading ' + picked.length + ' file' + (picked.length === 1 ? '' : 's') + '…';
    draw();
    await guardedSave(shell, draw, async () => {
      const next = await onUpload(picked, (done, total) => {
        progress = 'Uploaded ' + done + ' of ' + total + '…';
        const line = shell.popup.querySelector('.mb147-progress');
        if (line) line.textContent = progress;
      });
      if (Array.isArray(next)) files = next;
    }, {keepOpen: true});
    input.value = '';
    progress = '';
    view = files.length ? 'list' : 'menu';
    draw();
    shell.popup.querySelector('[data-add],[data-source="computer"]')?.focus({preventScroll: true});
  });

  shell.popup.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || shell.state.busy) return;
    event.stopPropagation();
    shell.state.error = '';
    const data = button.dataset;
    if ('add' in data) { view = 'menu'; draw(); shell.popup.querySelector('[data-source]')?.focus(); return; }
    if ('back' in data) { view = view === 'menu' ? 'list' : 'menu'; draw(); shell.popup.querySelector('[data-source],[data-add]')?.focus(); return; }
    if (data.source) {
      if (data.source === 'computer') {
        if (!canEdit) return;
        input.click();
        return;
      }
      view = data.source;
      draw();
      shell.popup.querySelector('[data-back]')?.focus();
      return;
    }
    if (data.view) {
      const file = files.find(f => f.id === data.view);
      if (file) onView?.(file);
      return;
    }
    if (data.open) {
      const file = files.find(f => f.id === data.open);
      if (file) await guardedSave(shell, draw, () => onOpen(file), {keepOpen: true});
      return;
    }
    if (data.remove) {
      const file = files.find(f => f.id === data.remove);
      if (!file) return;
      await guardedSave(shell, draw, async () => {
        const next = await onRemove(file);
        if (Array.isArray(next)) files = next;
      }, {keepOpen: true});
      if (!files.length) view = 'menu';
      draw();
    }
  });

  shell.popup.addEventListener('keydown', event => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const items = [...shell.popup.querySelectorAll('[role="menuitem"]')];
    const at = items.indexOf(shell.doc.activeElement);
    if (at < 0) return;
    event.preventDefault();
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  });

  draw();
  shell.popup.querySelector(view === 'menu' ? '[data-source]' : '[data-add],[data-open]')?.focus({preventScroll: true});
}
