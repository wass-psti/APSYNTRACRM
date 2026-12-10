import test from 'node:test';
import assert from 'node:assert/strict';
import {
 TRADELINK_TIME_ZONE,
 TRADELINK_TIME_ZONE_LABEL,
 formatTradeLinkCalendarDate,
 formatTradeLinkTimestamp,
 tradeLinkDateInManila,
 tradeLinkDateRangePreset
} from '../tradelink/time.js';

test('TradeLink timestamps use Asia/Manila and identify the time zone explicitly',()=>{
 assert.equal(TRADELINK_TIME_ZONE,'Asia/Manila');
 assert.match(TRADELINK_TIME_ZONE_LABEL,/UTC\+08:00/);
 const shown=formatTradeLinkTimestamp('2026-12-09T16:00:00.000Z');
 assert.match(shown,/Dec 10, 2026/);
 assert.match(shown,/12:00:00/);
 assert.equal(formatTradeLinkTimestamp('not-a-timestamp'),'—');
});

test('TradeLink calendar dates are formatted without shifting date-only values',()=>{
 assert.match(formatTradeLinkCalendarDate('2026-12-10'),/Dec 10, 2026/);
 assert.equal(formatTradeLinkCalendarDate('2026-02-30'),'—');
 assert.equal(formatTradeLinkCalendarDate('2026-12-10T00:00:00Z'),'—');
});

test('TradeLink date presets use the Philippine calendar day and Monday week start',()=>{
 const now=new Date('2026-12-09T16:30:00.000Z');
 assert.equal(tradeLinkDateInManila(now),'2026-12-10');
 assert.deepEqual(tradeLinkDateRangePreset('today',now),{
  from:'2026-12-10',to:'2026-12-10'
 });
 assert.deepEqual(tradeLinkDateRangePreset('week',now),{
  from:'2026-12-07',to:'2026-12-10'
 });
 assert.deepEqual(tradeLinkDateRangePreset('month',now),{
  from:'2026-12-01',to:'2026-12-10'
 });
 assert.deepEqual(tradeLinkDateRangePreset('30',now),{
  from:'2026-11-11',to:'2026-12-10'
 });
 assert.deepEqual(tradeLinkDateRangePreset('clear',now),{from:'',to:''});
 assert.equal(tradeLinkDateRangePreset('unknown',now),null);
});
