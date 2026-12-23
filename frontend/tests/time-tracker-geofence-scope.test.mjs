// CP-TT-GEOFENCE-SCOPE-01 — the Geofence tab must say, without the reader opening a
// migration, which working locations are enforced for everybody and which take effect
// only once an employee is pinned. These tests assert that distinction is rendered,
// that the pinned-employee controls exist, and that the panel is themed by the
// shared TimeTracker shell stylesheet rather than browser defaults.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderTimeTrackerGps,geofenceScopeOfWorkLocation} from '../time-tracker-gps.js';

const ws='00000000-0000-4000-8000-000000000001';
const board='46bf4ee7-368a-4c35-842c-8593ea1f6ac3';
const mervin='10000000-0000-4000-8000-0000000000a1';
const office={id:'s-office',name:'Cebu Office',kind:'office',latitude:10.305414412858022,
 longitude:123.9544408512163,radiusM:400,enabled:true,assignedCount:0};
const makati={id:'s-makati',name:'Makati Office',kind:'office',latitude:14.51073,
 longitude:120.978211,radiusM:400,enabled:true,assignedCount:0};
const shangri={id:'s-field',name:'Cebu Shangri-La Mactan',kind:'field',
 latitude:10.308259396729305,longitude:124.01973505349737,radiusM:400,
 enabled:true,assignedCount:1};
const assignment={userId:mervin,name:'Mervin Premacio',workLocation:'Local Field Works',
 siteId:'s-field',siteName:'Cebu Shangri-La Mactan'};
const geofence=({sites=[office,makati,shangri],assignments=[assignment],
 canManage=true,myAssignments=[]}={})=>({workspaceId:ws,boardId:board,canManage,
  enforced:sites.some(x=>x.enabled),
  workLocations:['Office-Base Duty','Local Field Works'],
  sites,assignments,myAssignments});
const admin=(overrides={},extra={})=>renderTimeTrackerGps({eligible:true,view:'geofence',
 geofence:geofence(overrides),directory:[{id:mervin,display_name:'Mervin Premacio'}],
 ...extra});

test('scope vocabulary maps each working location to how it is enforced',()=>{
 assert.equal(geofenceScopeOfWorkLocation('Office-Base Duty'),'universal');
 assert.equal(geofenceScopeOfWorkLocation('Local Field Works'),'assigned');
 for(const exempt of ['Offsite (Home)','Out of Town Assignment',
  'International Field Assignments']){
  assert.equal(geofenceScopeOfWorkLocation(exempt),'exempt');
 }
});

test('the legend states universal, assignment-required and never-checked locations',()=>{
 const html=admin();
 assert.match(html,/How each working location is enforced/);
 assert.match(html,/tt-gps-fence-badge is-universal">Universal/);
 assert.match(html,/tt-gps-fence-badge is-assigned">Assignment required/);
 assert.match(html,/tt-gps-fence-badge is-exempt">Never checked/);
 // The warning the report was really about: "Enforced" alone does not mean universal.
 assert.match(html,/does not mean everybody is checked against it/);
 assert.match(html,/An employee with no pin can clock in from anywhere/);
 for(const exempt of ['Offsite (Home)','Out of Town Assignment',
  'International Field Assignments'])assert.ok(html.includes(exempt),exempt);
});

test('the legend counts enforced office sites and pinned field employees',()=>{
 assert.match(admin(),/2 office sites enforced/);
 assert.match(admin(),/1 employee pinned · everyone else is not checked/);
 const none=admin({assignments:[],sites:[office,makati,{...shangri,assignedCount:0}]});
 assert.match(none,/No employee pinned yet — not in effect for anyone/);
 const noOffice=admin({sites:[shangri]});
 assert.match(noOffice,/No enforced office site — Office-Base Duty is not checked for anyone/);
});

test('each site row carries its scope, and an unpinned field site reads as not in effect',()=>{
 const html=admin();
 assert.match(html,/Applies to<\/span>/);
 assert.match(html,/is-universal">Universal · all employees/);
 assert.match(html,/is-assigned">Assignment required · pinned only/);
 assert.doesNotMatch(html,/Nobody pinned — not in effect/);
 const idle=admin({assignments:[],sites:[office,{...shangri,assignedCount:0}]});
 assert.match(idle,/class="tt-gps-fence-row is-idle"/);
 assert.match(idle,/Nobody pinned — not in effect/);
});

test('the pin form explains the scope of the location being pinned',()=>{
 const officeDraft=admin({},{geofenceAssignDraft:{workLocation:'Office-Base Duty'}});
 assert.match(officeDraft,/tt-gps-fence-scope-hint is-universal/);
 assert.match(officeDraft,/No pin — any enforced office site is accepted/);
 const fieldDraft=admin({},{geofenceAssignDraft:{workLocation:'Local Field Works'}});
 assert.match(fieldDraft,/tt-gps-fence-scope-hint is-assigned/);
 assert.match(fieldDraft,/No pin — this employee is not checked at all/);
 assert.match(fieldDraft,/Applies only to employees pinned to this site/);
 // Site options carry their radius so the chooser need not cross-read the table.
 assert.match(fieldDraft,/Cebu Shangri-La Mactan — within 400 m/);
 // Re-pinning an employee who already has one says so rather than silently replacing.
 const existing=admin({},{geofenceAssignDraft:{userId:mervin,
  workLocation:'Local Field Works'}});
 assert.match(existing,/Currently pinned to <strong>Cebu Shangri-La Mactan<\/strong>/);
});

test('pinned employees can be changed or removed from the list itself',()=>{
 const html=admin();
 assert.match(html,/Pinned employees/);
 assert.ok(html.includes('data-action="tt-fence-assign-edit" data-user="'+mervin+'"'),
  'the Change button must carry the pinned user id');
 assert.match(html,/data-action="tt-fence-assign-clear"/);
 assert.match(html,/data-location="Local Field Works"/);
 assert.match(html,/aria-label="Remove the pin for Mervin Premacio"/);
 const empty=admin({assignments:[]});
 assert.match(empty,/Local Field Works is not checked for anyone until an employee is pinned/);
 assert.doesNotMatch(empty,/tt-fence-assign-clear/);
});

test('a non-manager sees the scope rules but none of the configuration controls',()=>{
 const html=admin({canManage:false,myAssignments:[{workLocation:'Local Field Works',
  siteName:'Cebu Shangri-La Mactan',radiusM:400,latitude:10.3082594,longitude:124.019735}]});
 assert.match(html,/How each working location is enforced/);
 assert.match(html,/Your assigned sites/);
 assert.doesNotMatch(html,/tt-fence-site-form|tt-fence-assign-form|tt-fence-assign-clear/);
 assert.doesNotMatch(html,/data-action="tt-fence-delete"/);
});

test('the panel is themed by the shell stylesheet and wired to the handlers',()=>{
 const shell=readFileSync('frontend/time-tracker-gps-command.css','utf8');
 for(const token of ['.tt-gps-fence-badge','.tt-gps-fence-scope','.tt-gps-fence-scopes',
  '.tt-gps-fence-section','.tt-gps-fence-btn','.tt-gps-fence-state',
  '.tt-gps-fence-scope-hint','.tt-gps-fence-assignment-main']){
  assert.ok(shell.includes(token),'unstyled geofence element: '+token);
 }
 // Brand tokens, not ad hoc colour, and dark mode inherits them.
 assert.match(shell,/\.tt-gps-fence-badge\.is-universal\{[^}]*var\(--gps-accent\)/);
 assert.match(shell,/\.tt-gps-fence-badge\.is-assigned\{[^}]*var\(--gps-fair\)/);
 // Literal colour is allowed only in the shared prefers-contrast border override.
 const added=shell.split('CP-TT-GEOFENCE-SCOPE-01')[1].split('*/').slice(1).join('*/')
  .replace(/@media\(prefers-contrast:more\)\{[\s\S]*$/,'')
  .replace(/\/\*[\s\S]*?\*\//g,'');
 assert.doesNotMatch(added,/#[0-9a-f]{3,8}\b/i);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/case 'tt-fence-assign-edit'/);
 assert.match(app,/case 'tt-fence-assign-clear'/);
 assert.match(app,/geofenceAssign\(state\.boardId,userId,workLocation,null\)/);
 // Switching the site type must not discard a half-typed site.
 assert.match(app,/tt-fence-kind[\s\S]{0,700}latitude:field\('latitude'\)\?\.value/);
});
