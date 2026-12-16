import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const script = readFileSync(
  new URL('../../scripts/cp-ft-ui06-gotrue-postgrest.sh', import.meta.url),
  'utf8',
);

test('CP-FT-UI06 disposable PostgREST fixture applies the existing Station Manager migration', () => {
  const migration = script.indexOf(
    '20261205093000_cp_ft_stations_01_station_manager.sql',
  );
  const copy = script.lastIndexOf('docker cp ', migration);
  const copyEnd = script.indexOf('\n', copy);
  const apply = script.indexOf('-f /tmp/fueltrans-stations.sql', copyEnd);
  const postgrest = script.indexOf(
    'docker run -d --network "$NETWORK" --name "$REST"',
  );

  assert.ok(migration >= 0, 'existing Station Manager migration is included');
  assert.ok(copy >= 0 && copy < migration && migration < copyEnd,
    'migration filename occurs on the docker cp command');
  assert.match(script.slice(copy, copyEnd), /\$DB:\/tmp\/fueltrans-stations\.sql"$/);
  assert.ok(apply > copyEnd, 'migration is applied after it is copied');
  assert.ok(postgrest > apply, 'PostgREST starts after the RPC exists');
  assert.match(script, /FUELTRANS_STATION_MANAGER_MIGRATION PASS/);
});

test('CP-FT-UI06 remains isolated and cleans up its disposable services', () => {
  assert.match(script, /docker network create "\$NETWORK"/);
  assert.match(script, /docker run -d --rm --network "\$NETWORK" --name "\$DB"/);
  assert.match(script, /trap cleanup EXIT HUP INT TERM/);
});
