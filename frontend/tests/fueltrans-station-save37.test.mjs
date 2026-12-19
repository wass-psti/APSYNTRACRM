import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeStationIntoRegistry} from '../fueltrans/station-manager01.js';

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const row = (id, network, siteId, name, revision = 1) => ({id, workspaceId: WS, network, siteId, name,
 anydeskPos: '', anydeskBos: '', hasPassword: false, deployment: {}, hasPtu: false, revision, updatedAt: null, documents: []});
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
const registry = () => ({canEdit: true, stations: [row(A, 'UNIOIL', '1010B', 'FB HARRISON')]});

test('a new station is inserted in the server order (network, then site id)', () => {
 const next = mergeStationIntoRegistry(registry(), row(B, 'UNIOIL', '1013C', 'AIRPORT ROAD'), WS);
 assert.deepEqual(next.stations.map(s => s.siteId), ['1010B', '1013C']);
 const again = mergeStationIntoRegistry(next, row(C, 'ARAMCO', 'A-2086', 'NLEX'), WS);
 assert.deepEqual(again.stations.map(s => s.network + ':' + s.siteId), ['ARAMCO:A-2086', 'UNIOIL:1010B', 'UNIOIL:1013C']);
});

test('an edited station replaces its old record by id, never duplicating it', () => {
 const next = mergeStationIntoRegistry(registry(), row(A, 'UNIOIL', '1010B', 'FB HARRISON EAST', 2), WS);
 assert.equal(next.stations.length, 1);
 assert.equal(next.stations[0].name, 'FB HARRISON EAST');
 assert.equal(next.stations[0].revision, 2);
});

test('the registry passed in is not mutated, and other fields survive', () => {
 const before = registry();
 const next = mergeStationIntoRegistry(before, row(B, 'UNIOIL', '1013C', 'AIRPORT ROAD'), WS);
 assert.equal(before.stations.length, 1);
 assert.equal(next.canEdit, true);
});

test('a malformed or foreign record is refused, so the caller falls back to a reload', () => {
 assert.throws(() => mergeStationIntoRegistry(registry(), {id: 'nope'}, WS));
 assert.throws(() => mergeStationIntoRegistry(registry(), {...row(B, 'UNIOIL', '1013C', 'X'), workspaceId: C}, WS));
 assert.throws(() => mergeStationIntoRegistry(null, row(B, 'UNIOIL', '1013C', 'X'), WS));
});

test('every station save applies the returned record; a failed apply still reloads', () => {
 const app = readFileSync('frontend/fueltrans/app.js', 'utf8');
 const saves = app.match(/stationMutate01\(\(\)=>saveStation01\([^\n]*/g) || [];
 assert.equal(saves.length, 5);
 for (const line of saves) assert.match(line, /apply:applySavedStation01/);
 assert.match(app, /if\(!applied\)await loadStations01\(\);/);
 // Authorization is untouched: writes still go through callStationRpc.
 assert.match(app, /return callStationRpc\('fueltrans_station_save_v1'/);
});
