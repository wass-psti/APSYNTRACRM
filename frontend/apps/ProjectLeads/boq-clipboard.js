// Client-side labels only. The server repeats parsing and validation.
export function parseBoqClipboard(text){
 if(typeof text!=="string"||text.length>500000)throw Error("Paste up to 500000 characters.");
 const rows=[];let row=[],cell="",quoted=false,endedQuote=false;
 function pushCell(){row.push(cell);cell="";endedQuote=false;if(row.length>80)throw Error("Paste up to 80 columns.");}
 function pushRow(){if(row.some(x=>x!==""))rows.push(row);row=[];if(rows.length>201)throw Error("Paste up to 200 data rows.");}
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;endedQuote=true;}}else cell+=ch;}
  else if(ch==="\t"||ch==="\n"||ch==="\r"){pushCell();if(ch!=="\t"){if(ch==="\r"&&text[i+1]==="\n")i++;pushRow();}}
  else if(ch==='"'&&cell===""&&!endedQuote)quoted=true;
  else{if(endedQuote||ch==='"')throw Error("Invalid quoted clipboard cell.");cell+=ch;}
 }
 if(quoted)throw Error("Unclosed quoted clipboard cell.");
 pushCell();pushRow();return rows;
}
