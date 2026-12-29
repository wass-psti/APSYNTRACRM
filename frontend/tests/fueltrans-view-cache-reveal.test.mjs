import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderStationManager} from '../fueltrans/station-manager01.js';

const app=readFileSync(new URL('../fueltrans/app.js',import.meta.url),'utf8');
const renderedCache=app.slice(app.indexOf('const viewCache01=new Map();'),app.indexOf('// CP-FT-STATIONS-01: Station Manager controller.'));
const fixture=()=>({
 state:{user:{id:'synthetic-user'},active:{workspace_id:'synthetic-workspace',role:'admin',client_code:null},route:'station-history'},
 stationUi01:{view:'list',network:'all',search:'',revealed:null},
 registry:{canEdit:true,canRevealSecrets:true,variables:[],stations:[{id:'synthetic-station',network:'UNIOIL',siteId:'fixture',name:'Synthetic Fixture',anydeskPos:'',anydeskBos:'',hasPassword:true,deployment:{},documents:[]}]}
});
const render=(f)=>renderStationManager(f.registry,f.stationUi01,{h:String});
function cache(f){
 return new Function('state','stationUi01',renderedCache+'return {rememberViewMarkup01,current:()=>viewCache01.get(viewCacheKey01()),size:()=>viewCache01.size};')(f.state,f.stationUi01);
}
test('station reveal is direct presentation only; prior masked inert markup survives return',()=>{
 const f=fixture(),c=cache(f);
 const masked=render(f);
 assert.doesNotMatch(masked,/SYNTHETIC_REVEAL_PLACEHOLDER/);
 c.rememberViewMarkup01(masked);
 f.stationUi01.revealed={id:'synthetic-station',password:'SYNTHETIC_REVEAL_PLACEHOLDER'};
 const shown=render(f);
 assert.match(shown,/SYNTHETIC_REVEAL_PLACEHOLDER/);
 c.rememberViewMarkup01(shown);
 assert.equal(c.current(),masked);
 f.state.route='tickets';
 c.rememberViewMarkup01('<p>Other cached view</p>');
 assert.equal(c.current(),'<p>Other cached view</p>');
 f.state.route='station-history';
 assert.equal(c.current(),masked);
 assert.doesNotMatch(c.current(),/SYNTHETIC_REVEAL_PLACEHOLDER/);
 assert.equal(c.size(),2);
 const fresh=cache(f);
 fresh.rememberViewMarkup01(shown);
 assert.equal(fresh.current(),undefined,'revealed-only markup must never create a cache entry');
});

test('cached markup is scoped by actor, workspace, role, client and route; retains bounded ordinary view cache',()=>{
 for(const change of [f=>f.state.user.id='other',f=>f.state.active.workspace_id='other',f=>f.state.active.role='viewer',f=>f.state.active.client_code='UNIOIL',f=>f.state.route='tickets']){
  const f=fixture(),c=cache(f); c.rememberViewMarkup01(render(f)); change(f);
  assert.equal(c.current(),undefined);
 }
 const f=fixture(),c=cache(f);
 for(let i=0;i<30;i++){f.state.route='synthetic-view-'+i;c.rememberViewMarkup01('content '+i);}
 assert.equal(c.size(),24);
 f.state.route='ticket/synthetic';c.rememberViewMarkup01('ticket detail');
 assert.equal(c.current(),undefined);
});

test('mounted shell uses cache helper and clears transient reveal on navigation, role update and disposal',()=>{
 assert.match(app,/function layout\(content\)\{[\s\S]*?rememberViewMarkup01\(content\)/);
 assert.match(app,/function skeleton\(\)\{[\s\S]*?viewCache01\.get\(viewCacheKey01\(\)\)/);
 assert.match(app,/previousRoute==='station-history'&&route!==previousRoute\)clearStationReveal01\(\)/);
 assert.match(app,/clearStationReveal01\(\);viewCache01\.clear\(\);state\.active=/);
 assert.match(app,/const dispose=\(\)=>\{[^\n]*clearStationReveal01\(\)/);
 assert.match(app,/if\(disposed\|\|run!==stationRevealRun01\|\|revision!==viewRevision\|\|scope!==viewCacheKey01\(\)\)return;/);
 const code=app.slice(app.indexOf('function clearStationReveal01()'),app.indexOf('function resetStationUi01()'));
 const f=fixture(),cleared=[];
 f.stationUi01.revealed={id:'synthetic-station',password:'SYNTHETIC_REVEAL_PLACEHOLDER'};
 const clear=new Function('stationUi01','clearTimeout','let stationRevealRun01=1,revealTimer01=7;'+code+'clearStationReveal01();return {stationRevealRun01,revealTimer01};');
 assert.deepEqual(clear(f.stationUi01,n=>cleared.push(n)),{stationRevealRun01:2,revealTimer01:null});
 assert.equal(f.stationUi01.revealed,null);
 assert.deepEqual(cleared,[7]);
});
