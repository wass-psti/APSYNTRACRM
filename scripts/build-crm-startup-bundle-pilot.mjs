import {buildStartupBundle} from './lib/crm-startup-bundle.mjs';
const {manifest}=await buildStartupBundle({root:process.cwd()});
console.log('CRM_VITE_BUNDLE '+JSON.stringify(manifest));
