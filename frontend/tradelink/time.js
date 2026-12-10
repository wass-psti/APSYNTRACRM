export const TRADELINK_TIME_ZONE='Asia/Manila';
export const TRADELINK_TIME_ZONE_LABEL='Philippine Standard Time (Asia/Manila, UTC+08:00)';

const timestampFormatter=new Intl.DateTimeFormat('en-PH',{
 timeZone:TRADELINK_TIME_ZONE,
 month:'short',
 day:'2-digit',
 year:'numeric',
 hour:'numeric',
 minute:'2-digit',
 second:'2-digit'
});
const calendarDateFormatter=new Intl.DateTimeFormat('en-PH',{
 timeZone:TRADELINK_TIME_ZONE,
 dateStyle:'medium'
});
const datePartsFormatter=new Intl.DateTimeFormat('en-CA',{
 timeZone:TRADELINK_TIME_ZONE,
 year:'numeric',
 month:'2-digit',
 day:'2-digit'
});

function validDate(value){
 if(value instanceof Date)return Number.isFinite(value.getTime())?value:null;
 if(typeof value!=='string'||!value.trim())return null;
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date:null;
}

export function formatTradeLinkTimestamp(value){
 const date=validDate(value);
 return date?timestampFormatter.format(date):'—';
}

export function formatTradeLinkCalendarDate(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value??'').trim());
 if(!match)return '—';
 const year=Number(match[1]);
 const month=Number(match[2]);
 const day=Number(match[3]);
 const date=new Date(Date.UTC(year,month-1,day,4));
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return '—';
 return calendarDateFormatter.format(date);
}

export function tradeLinkDateInManila(value=new Date()){
 const date=validDate(value);
 if(!date)return '';
 const parts=datePartsFormatter.formatToParts(date);
 const values={};
 for(const part of parts){
  if(part.type!=='literal')values[part.type]=part.value;
 }
 if(!values.year||!values.month||!values.day)return '';
 return values.year+'-'+values.month+'-'+values.day;
}

function shiftTradeLinkCalendarDate(value,days){
 const date=new Date(value+'T12:00:00Z');
 if(!Number.isFinite(date.getTime()))return '';
 date.setUTCDate(date.getUTCDate()+days);
 return date.toISOString().slice(0,10);
}

export function tradeLinkDateRangePreset(range,now=new Date()){
 if(range==='clear')return {from:'',to:''};
 const today=tradeLinkDateInManila(now);
 if(!today)return null;
 if(range==='today')return {from:today,to:today};
 if(range==='week'){
  const weekday=new Date(today+'T12:00:00Z').getUTCDay();
  return {from:shiftTradeLinkCalendarDate(today,-((weekday+6)%7)),to:today};
 }
 if(range==='month')return {from:today.slice(0,7)+'-01',to:today};
 if(range==='30')return {from:shiftTradeLinkCalendarDate(today,-29),to:today};
 return null;
}
