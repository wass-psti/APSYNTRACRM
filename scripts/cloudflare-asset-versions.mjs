/**
 * CP-CRM-CF-ASSET-VERSION-01: stamp a content version on every local stylesheet and
 * script the HTML entry pages reference, at Cloudflare packaging time.
 *
 * Browsers and the Cloudflare edge keep a file by its full address. The hand-written
 * `?v=` tags in index.html only changed when a pull request remembered to edit them, so
 * a merged CSS-only change could stay invisible. Each reference now also carries
 * `h=<first 12 hex of the packaged file's SHA-256>`: the address changes exactly when
 * the file's bytes change, and unchanged files keep their cache. The existing query
 * (including any hand-written `v=` tag) is kept verbatim, because release checks look
 * for those tags in the served page.
 *
 * Only the packaged copy is rewritten; index.html in the repository is unchanged.
 */
import { createHash } from 'node:crypto';

export const ENTRY_PAGES = ['index.html', '404.html', 'paseo/index.html', 'paseo/404.html'];
const STAMPED = /\.(?:css|js|mjs)$/i;

/**
 * Return `html` with local .css/.js/.mjs `src`/`href` references stamped.
 * `entry` is the page's path in the package; `readPackaged(path)` returns the packaged
 * bytes for a path relative to the package root, or null when it is not packaged.
 */
export function stampAssetVersions(html, entry, readPackaged, prefix = 'APSYNTRACRM') {
  return html.replace(/\b(src|href)=(["'])([^"']+)\2/g, (whole, attr, quote, ref) => {
    if (!ref.startsWith('./') && !ref.startsWith('/' + prefix + '/')) return whole;
    const url = new URL(ref, 'https://example.invalid/' + prefix + '/' + entry);
    const path = decodeURIComponent(url.pathname.slice(prefix.length + 2));
    if (!STAMPED.test(path)) return whole;
    const bytes = readPackaged(path);
    if (!bytes) return whole;
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const hashIndex = ref.indexOf('#');
    const fragment = hashIndex >= 0 ? ref.slice(hashIndex) : '';
    const base = hashIndex >= 0 ? ref.slice(0, hashIndex) : ref;
    const [pathPart, query = ''] = base.split('?');
    const params = query.split('&').filter(part => part && !/^h=/.test(part));
    return attr + '=' + quote + pathPart + '?' + [...params, 'h=' + hash].join('&') + fragment + quote;
  });
}
