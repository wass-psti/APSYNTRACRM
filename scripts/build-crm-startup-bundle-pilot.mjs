import {buildStartupBundle} from './lib/crm-startup-bundle.mjs';
import {criticalPathCandidate} from './lib/crm-startup-critical-path-pilot.mjs';
const {manifest}=await buildStartupBundle({root:process.cwd(),probeSource:criticalPathCandidate});
console.log('CRM_VITE_BUNDLE '+JSON.stringify(manifest));
