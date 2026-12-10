// Present the authoritative comparison projection without recalculating prices or ranks.
const states={READY:"Comparable",INCOMPLETE:"Incomplete quotation",STALE_SOURCE:"Stale BOQ source",INACTIVE_CURRENCY:"Inactive currency",MISSING_FX:"Missing FX rate"};
export function comparisonMatrix(result,rfqIds){
 const quotations=rfqIds.map(id=>result.quotations.find(row=>row.rfqId===id));
 const byQuote=quotations.map(quote=>new Map(quote.lines.map(line=>[line.boqLineId,line])));
 const completeWinners=quotations.filter(quote=>quote.lowestComplete).length;
 return {
  quotations:quotations.map(quote=>({...quote,rank:quote.lowestComplete?(completeWinners>1?"Lowest complete total (tie)":"Lowest complete total"):""})),
  rows:result.lineIds.map(id=>{
   const offers=byQuote.map(lines=>lines.get(id));
   const winners=offers.filter(line=>line.lowest).length;
   return {id,description:offers[0].description,quantity:offers[0].quantity,offers:offers.map(line=>({...line,
    stateLabel:states[line.state],rank:line.lowest?(winners>1?"Lowest unit price (tie)":"Lowest unit price"):""}))};
  })
 };
}

// Extract the authoritative identity/revision tuple, never a client price.
export function offerSelection(quote,line){
 if(line.state!=="READY")return null;
 return {rfqId:quote.rfqId,rfqVersion:quote.rfqVersion,quotationLineId:line.quotationLineId,
  quotationLineVersion:line.quotationLineVersion,boqLineId:line.boqLineId,boqVersion:line.boqVersion};
}
export function selectOffer(selection,offer,checked){
 if(!offer)return selection;
 const previous=selection.find(row=>row.boqLineId===offer.boqLineId);
 if(!checked&&previous?.quotationLineId!==offer.quotationLineId)return selection;
 const rest=selection.filter(row=>row.boqLineId!==offer.boqLineId);
 return checked?[...rest,offer]:rest;
}
