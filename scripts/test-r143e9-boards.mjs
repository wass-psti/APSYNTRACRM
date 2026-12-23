import {spawnSync} from 'node:child_process';
const result=spawnSync(process.execPath,['--experimental-strip-types','--test',
 'frontend/tests/board-r143e9-activity.test.mjs','frontend/tests/board-window.test.mjs',
 'frontend/tests/board-group-counts.test.mjs','frontend/tests/board-r143e7-item-id.test.mjs',
 'frontend/tests/board-background-update.test.mjs'],{stdio:'inherit'});
process.exitCode=result.status??1;
