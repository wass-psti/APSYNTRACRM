import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTradeLinkHistoricalStatus} from '../tradelink-draft-workspace.js';

test('historical Approved is explicitly identified as historical',()=>{
 assert.match(renderTradeLinkHistoricalStatus('Approved'),/Historical: Approved/);
});
test('historical For Approval retains source classification',()=>{
 assert.match(renderTradeLinkHistoricalStatus('For Approval'),/Historical: For Approval/);
});
test('ordinary and unsupported statuses have no historical indicator',()=>{
 for(const value of [undefined,null,'','approved','Rejected','<script>']) assert.equal(renderTradeLinkHistoricalStatus(value),'');
});
