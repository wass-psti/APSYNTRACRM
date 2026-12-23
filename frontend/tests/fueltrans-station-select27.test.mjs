import test from 'node:test';
import assert from 'node:assert/strict';
import {
 stationOptionsFor, findStationOption,
 stationSelectOptions, registryFallbackNote, stationLocationFor
} from '../fueltrans/station-select27.js';

const registry = {
 stations: [
  {network: 'UNIOIL', siteId: '1013C', name: 'UNIOIL AIRPORT ROAD'},
  {network: 'UNIOIL', siteId: '1002A', name: 'UNIOIL MALABON'},
  {network: 'ARAMCO', siteId: '1071B', name: 'ARAMCO MARCELO GREEN'},
  {network: 'PETRON', siteId: 'P-900', name: 'PETRON EDSA'}
 ]
};

test('options are scoped to the selected client and sorted by site ID', () => {
 const unioil = stationOptionsFor(registry, 'UNIOIL');
 assert.deepEqual(unioil.map(o => o.siteId), ['1002A', '1013C']);
 assert.equal(unioil[0].name, 'UNIOIL MALABON');
 assert.deepEqual(stationOptionsFor(registry, 'ARAMCO').map(o => o.siteId), ['1071B']);
 assert.ok(Object.isFrozen(unioil));
});

test('a station from another network is never offered', () => {
 const petron = stationOptionsFor(registry, 'PETRON');
 assert.equal(petron.length, 1);
 assert.equal(findStationOption(petron, '1013C'), null);
});

test('an unknown or missing client yields no options', () => {
 assert.deepEqual(stationOptionsFor(registry, 'SHELL'), []);
 assert.deepEqual(stationOptionsFor(registry, ''), []);
 assert.deepEqual(stationOptionsFor(null, 'UNIOIL'), []);
});

test('entries that could not pass ticket validation are dropped', () => {
 const bad = {stations: [
  {network: 'UNIOIL', siteId: 'AB', name: 'Too short an ID'},
  {network: 'UNIOIL', siteId: 'VALID1', name: 'XY'},
  {network: 'UNIOIL', siteId: 'VALID2', name: 'Acceptable Station'}
 ]};
 assert.deepEqual(stationOptionsFor(bad, 'UNIOIL').map(o => o.siteId), ['VALID2']);
});

test('duplicate site IDs collapse case-insensitively, first wins', () => {
 const dupes = {stations: [
  {network: 'UNIOIL', siteId: '1013C', name: 'First Recorded'},
  {network: 'UNIOIL', siteId: '1013c', name: 'Second Recorded'}
 ]};
 const options = stationOptionsFor(dupes, 'UNIOIL');
 assert.equal(options.length, 1);
 assert.equal(options[0].name, 'First Recorded');
});

test('lookup matches a site ID case-insensitively and ignores surrounding space', () => {
 const options = stationOptionsFor(registry, 'UNIOIL');
 assert.equal(findStationOption(options, ' 1013c ').name, 'UNIOIL AIRPORT ROAD');
 assert.equal(findStationOption(options, 'nope'), null);
 assert.equal(findStationOption(options, ''), null);
});

// CP-FT-CREATE-33: a ticket may only name a station Station Manager holds.
test('an empty registry offers no way to invent a station', () => {
 const html = stationSelectOptions([]);
 assert.match(html, /value="" selected/);
 assert.equal((html.match(/<option/g) || []).length, 1);
 assert.doesNotMatch(html, /manually|not listed/i);
});

test('select markup escapes station names and offers registry stations only', () => {
 const html = stationSelectOptions([{siteId: 'X01', name: 'Quote " & <script>'}], 'X01');
 assert.ok(html.includes('&quot; &amp; &lt;script&gt;'));
 assert.ok(!html.includes('<script>'));
 assert.equal((html.match(/<option/g) || []).length, 2);
 assert.doesNotMatch(html, /manually|not listed/i);
 assert.ok(html.includes('<option value="X01" selected>'));
});

test('an unselectable stored value does not pre-select a station', () => {
 const html = stationSelectOptions([{siteId: 'X01', name: 'Station One'}], 'GONE');
 assert.ok(html.includes('<option value="" >') || html.includes('<option value="" selected>'));
 assert.ok(!html.includes('<option value="X01" selected>'));
});

test('fallback wording distinguishes a missing migration, a refusal and a network fault', () => {
 assert.match(registryFallbackNote({code: 'PGRST202'}), /not installed/i);
 assert.match(registryFallbackNote({message: 'Could not find the function in the schema cache'}), /not installed/i);
 assert.match(registryFallbackNote({code: '42501'}), /role cannot read/i);
 assert.match(registryFallbackNote({status: 403, message: 'not permitted'}), /role cannot read/i);
 assert.match(registryFallbackNote({message: 'Failed to fetch'}), /could not be reached/i);
});

test('each blocking message says who can fix it, never how to work around it', () => {
 for (const e of [{code: 'PGRST202'}, {code: '42501'}, {message: 'Failed to fetch'}]) {
  assert.doesNotMatch(registryFallbackNote(e), /manually|not listed/i);
 }
});

test('the location panel describes the chosen station, and nothing when none is chosen', () => {
 const loc = stationLocationFor(registry, 'UNIOIL', '1013C');
 assert.deepEqual({...loc}, {network: 'UNIOIL', siteId: '1013C', name: 'UNIOIL AIRPORT ROAD'});
 assert.ok(Object.isFrozen(loc));
 assert.equal(stationLocationFor(registry, 'UNIOIL', ''), null);
 assert.equal(stationLocationFor(registry, 'UNIOIL', 'GONE'), null);
 // A station belonging to another client is never described under this one.
 assert.equal(stationLocationFor(registry, 'PETRON', '1013C'), null);
 assert.equal(stationLocationFor(null, 'UNIOIL', '1013C'), null);
});
