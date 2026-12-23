// Read only the version actively serving all traffic. A versions list also
// contains uploaded or historical versions and cannot identify a rollback target.
import { readFileSync } from 'node:fs';

const { versions } = JSON.parse(readFileSync(0, 'utf8'));
const active = Array.isArray(versions) && versions.length === 1 ? versions[0] : null;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
if (active?.percentage !== 100 || typeof active.version_id !== 'string' || !uuid.test(active.version_id)) {
  console.error('Cannot capture a single known-good Worker version serving 100% of traffic.');
  process.exit(1);
}
process.stdout.write(active.version_id);
