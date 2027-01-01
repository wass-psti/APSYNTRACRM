// Bounded result streaming keeps JSON parsing and reconstruction off a single
// long main-thread task. The exact original result becomes visible only after
// every correlated part has been received and verified.
const MAX_ITEMS=128,MAX_TEXT=64*1024;
export const MAX_PART_BYTES=2*1024*1024;
const RAW_FIELDS=['entries','formulaWarnings'];
const TABLE_FIELDS=['headers','rows','rowNumbers','omittedRows','structuralWarnings','formulaWarnings'];
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const size=value=>JSON.stringify(value).length;

function* batches(values){
  let pending=[],offset=0,chars=0;
  for(const value of values){
    const length=size(value);
    if(pending.length&&(pending.length>=MAX_ITEMS||chars+length>MAX_TEXT)){
      yield {offset,values:pending};offset+=pending.length;pending=[];chars=0;
    }
    pending.push(value);chars+=length;
  }
  if(pending.length)yield {offset,values:pending};
}

/** Called only inside the extraction Worker. Chunk row arrays further if an
 * unusually wide/long row cannot fit the normal row batch budget. */
export function* resultParts(sheets){
  for(let sheetIndex=0;sheetIndex<sheets.length;sheetIndex++){
    const sheet=sheets[sheetIndex],metadata={},fields=[];
    for(const [name,value] of Object.entries(sheet)){
      if(Array.isArray(value))fields.push({name,length:value.length});
      else metadata[name]=value;
    }
    yield {kind:'sheet',sheetIndex,metadata,fields};
    for(const {name} of fields){
      const items=sheet[name];
      let pending=[],offset=0,chars=0;
      for(let i=0;i<items.length;i++){
        const item=items[i],length=size(item);
        const row=Array.isArray(item)?item:item&&Array.isArray(item.values)?item.values:null;
        if(row&&length>MAX_TEXT&&(name==='rows'||name==='entries')){
          if(pending.length){yield {kind:'append',sheetIndex,name,offset,values:pending};offset+=pending.length;pending=[];chars=0}
          yield {kind:'row',sheetIndex,name,offset,length:row.length,...(name==='entries'?{number:item.number}:{})};
          for(const part of batches(row))yield {kind:'cells',sheetIndex,name,rowOffset:offset,...part};
          offset++;
        }else{
          if(pending.length&&(pending.length>=MAX_ITEMS||chars+length>MAX_TEXT)){
            yield {kind:'append',sheetIndex,name,offset,values:pending};offset+=pending.length;pending=[];chars=0;
          }
          pending.push(item);chars+=length;
        }
      }
      if(pending.length)yield {kind:'append',sheetIndex,name,offset,values:pending};
    }
  }
}

export class SheetResultAssembler{
  constructor(name,sheetCount,rawRows){
    if(typeof name!=='string'||!integer(sheetCount)||sheetCount===0)throw Error('Invalid spreadsheet result header.');
    this.result={name,type:'xlsx',sheets:[]};
    this.sheetCount=sheetCount;
    this.rawRows=rawRows;
    this.expected=[];
    this.row=null;
    this.count=0;
  }
  append(part){
    if(!part||typeof part!=='object'||!integer(part.sheetIndex)||part.sheetIndex>=this.sheetCount)
      throw Error('Invalid spreadsheet result part.');
    if(part.kind==='sheet'){
      if(this.row||part.sheetIndex!==this.result.sheets.length||!Array.isArray(part.fields)||
         typeof part.metadata?.name!=='string'||typeof part.metadata.worksheet!=='string')
        throw Error('Invalid spreadsheet result sheet.');
      const names=this.rawRows?RAW_FIELDS:TABLE_FIELDS;
      if(part.fields.length!==names.length||new Set(part.fields.map(f=>f.name)).size!==names.length||
         part.fields.some(f=>!names.includes(f.name)||!integer(f.length)))
        throw Error('Invalid spreadsheet result fields.');
      // Existing parser emits only these scalar sheet fields.
      if(Object.keys(part.metadata).some(key=>!['name','worksheet','headerRow'].includes(key))||
        (!this.rawRows&&!integer(part.metadata.headerRow)))throw Error('Invalid spreadsheet result metadata.');
      const sheet={...part.metadata};
      const lengths=new Map();
      for(const field of part.fields){sheet[field.name]=[];lengths.set(field.name,field.length)}
      this.result.sheets.push(sheet);this.expected.push(lengths);
    }else{
      const sheet=this.result.sheets[part.sheetIndex],length=this.expected[part.sheetIndex]?.get(part.name),array=sheet?.[part.name];
      if(!Array.isArray(array)||!integer(length))throw Error('Invalid spreadsheet result array.');
      if(part.kind==='append'){
        if(this.row||!Array.isArray(part.values)||!part.values.length||part.offset!==array.length||array.length+part.values.length>length)
          throw Error('Invalid spreadsheet result range.');
        for(const value of part.values)array.push(value);
      }else if(part.kind==='row'){
        if(this.row||!['rows','entries'].includes(part.name)||part.offset!==array.length||array.length>=length||!integer(part.length)||
          (part.name==='entries'&&!integer(part.number)))throw Error('Invalid spreadsheet result row.');
        const cells=[];array.push(part.name==='entries'?{number:part.number,values:cells}:cells);
        if(part.length)this.row={sheetIndex:part.sheetIndex,name:part.name,offset:part.offset,cells,length:part.length};
      }else if(part.kind==='cells'){
        const row=this.row;
        if(!row||row.sheetIndex!==part.sheetIndex||row.name!==part.name||row.offset!==part.rowOffset||
          !Array.isArray(part.values)||!part.values.length||part.offset!==row.cells.length||row.cells.length+part.values.length>row.length)
          throw Error('Invalid spreadsheet result cells.');
        for(const value of part.values)row.cells.push(value);
        if(row.cells.length===row.length)this.row=null;
      }else throw Error('Unsupported spreadsheet result part.');
    }
    this.count++;
  }
  finish(partCount){
    if(this.row||partCount!==this.count||this.result.sheets.length!==this.sheetCount||
      this.result.sheets.some((sheet,i)=>[...this.expected[i]].some(([name,length])=>sheet[name].length!==length)))
      throw Error('Incomplete spreadsheet result.');
    return this.result;
  }
}
