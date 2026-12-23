import assert from 'node:assert/strict';
import test from 'node:test';
import {preserveSourceModuleUrl,replaceStartupEntries} from './crm-startup-bundle.mjs';

test('startup rewrite preserves relative asset and dynamic host URLs, including query versions',()=>{
 const input='// import.meta.url stays a comment\nconst example="import.meta.url";\nconst target=new URL("./generated/host.js?v=original",import.meta.url).href;';
 const result=preserveSourceModuleUrl(input,'/repo/frontend/apps/TradeLink/host.js?v=source','/repo/frontend');
 assert.ok(result.includes('// import.meta.url stays a comment'));
 assert.ok(result.includes('const example="import.meta.url"'));
 assert.ok(result.includes('new globalThis.URL("../apps/TradeLink/host.js?v=source",import.meta.url).href'));
 const value=new Function('base',result.replaceAll('import.meta.url','base')+'\nreturn target;')('https://example.invalid/APSYNTRACRM/frontend/crm-startup-generated/entry-Ab12.js');
 assert.equal(value,'https://example.invalid/APSYNTRACRM/frontend/apps/TradeLink/generated/host.js?v=original');
});

test('replacement changes only the three module script addresses; CSP and ordering are unchanged',()=>{
 const html='<meta http-equiv="Content-Security-Policy" content="script-src \'self\'"><script src="./frontend/startup-guard.js" defer></script><script type="module" src="./frontend/app.js?v=a"></script><script type="module" src="./frontend/monday-inspired-ui.js?v=b"></script><script type="module" src="./frontend/mobile-home.js?v=c"></script>';
 const entries={app:'app-Ab12.js','monday-inspired-ui':'monday-inspired-ui-Ab12.js','mobile-home':'mobile-home-Ab12.js'};
 const output=replaceStartupEntries(html,entries);
 assert.equal(output,html.replace('./frontend/app.js?v=a','./frontend/crm-startup-generated/app-Ab12.js').replace('./frontend/monday-inspired-ui.js?v=b','./frontend/crm-startup-generated/monday-inspired-ui-Ab12.js').replace('./frontend/mobile-home.js?v=c','./frontend/crm-startup-generated/mobile-home-Ab12.js'));
 assert.throws(()=>replaceStartupEntries(html,{...entries,app:'../../bad.js'}));
 assert.throws(()=>replaceStartupEntries(html.replace('./frontend/app.js?v=a','./frontend/unknown.js'),entries));
});
