// Experimental lossless SpreadsheetML reader. No formula evaluation, no database I/O.
use chrono::{Datelike, Days, NaiveDate};
use regex::Regex;
use roxmltree::{Document, Node};
use serde_json::{json, Value};
mod zip_validation;
mod worksheet_partition;
use zip_validation::Directory;
use std::{collections::{HashMap, HashSet}, io::{Cursor, Read}, sync::LazyLock};
use zip::ZipArchive;

type Result<T> = std::result::Result<T, String>;
const MAX_XML: u64 = 24 * 1024 * 1024;
const MAX_CELL: usize = 131_072;
const REL_NS: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
#[derive(Clone, Copy)]
struct Format { date: bool, time: bool }

fn trim(s: &str) -> &str {
    s.trim_matches(|c: char| matches!(c, '\u{0009}'..='\u{000D}'|'\u{0020}'|'\u{00A0}'|'\u{1680}'|'\u{2000}'..='\u{200A}'|'\u{2028}'|'\u{2029}'|'\u{202F}'|'\u{205F}'|'\u{3000}'|'\u{FEFF}'))
}
fn number(s: &str) -> f64 {
    let s=trim(s);
    if s.is_empty() {return 0.0}
    for (prefix, radix) in [("0x",16),("0b",2),("0o",8)] {
        if s.get(..2).is_some_and(|head| head.eq_ignore_ascii_case(prefix)) {
            return u64::from_str_radix(&s[2..],radix).map(|n|n as f64).unwrap_or(f64::NAN);
        }
    }
    s.parse().unwrap_or(f64::NAN)
}
fn safe_integer(n: f64) -> bool {n.is_finite() && n.fract()==0.0 && n.abs()<=9_007_199_254_740_991.0}
fn is_tag(n: Node<'_, '_>, name:&str)->bool { n.is_element() && n.tag_name().name()==name }
fn first<'a,'i>(n:Node<'a,'i>,name:&str)->Option<Node<'a,'i>> {n.descendants().skip(1).find(|x|is_tag(*x,name))}
fn text(n:Node<'_, '_>)->String {n.descendants().filter(|x|x.is_text()).filter_map(|x|x.text()).collect()}
fn rich(n:Option<Node<'_, '_>>)->String {
    let mut out=String::new();
    if let Some(n)=n {
        for child in n.children().filter(|n|n.is_element()) {
            if is_tag(child,"t"){out.push_str(&text(child))}
            else if is_tag(child,"r"){
                for t in child.children().filter(|t|is_tag(*t,"t")){out.push_str(&text(t))}
            }
        }
    }
    out
}
static DTD:LazyLock<Regex>=LazyLock::new(||Regex::new(r"(?i)<!\s*(?:DOCTYPE|ENTITY)\b").unwrap());
fn doc(s:&str)->Result<Document<'_>> {
    if DTD.is_match(s){return Err("Workbook XML entity and document declarations are not supported.".into())}
    Document::parse(s).map_err(|_|"Workbook contains invalid XML.".into())
}
fn read_xml<R:Read+std::io::Seek>(zip:&mut ZipArchive<R>,directory:&Directory<'_>,name:&str)->Result<String>{
    directory.validate_local(name)?;
    let entry=zip.by_name(name).map_err(|_|format!("Workbook entry is missing: {name}"))?;
    let size=entry.size();
    if size>MAX_XML{return Err("Workbook ZIP entry exceeds the 24 MB uncompressed limit.".into())}
    let mut data=Vec::with_capacity(size as usize);
    entry.take(size+1).read_to_end(&mut data).map_err(|error|{
        let message=error.to_string().to_ascii_lowercase();
        if message.contains("checksum")||message.contains("crc"){String::from("XLSX checksum mismatch.")}else{String::from("XLSX checksum or compression error.")}
    })?;
    if data.len() as u64!=size{return Err("XLSX entry length does not match.".into())}
    String::from_utf8(data).map(|mut s|{if s.starts_with('\u{feff}'){s.drain(..3);}s}).map_err(|_|"Workbook contains invalid UTF-8.".into())
}
fn date_format(id:u32,custom:&HashMap<u32,String>)->Option<Format>{
    if (14..=17).contains(&id)||(27..=36).contains(&id)||(50..=58).contains(&id){return Some(Format{date:true,time:false})}
    if (18..=21).contains(&id)||(45..=47).contains(&id){return Some(Format{date:false,time:true})}
    if id==22{return Some(Format{date:true,time:true})}
    static REMOVE:LazyLock<Regex>=LazyLock::new(||Regex::new(r#""(?:""|[^"])*"|\\.|\[[^\]]*\]|_.|\*."#).unwrap());
    static DATE:LazyLock<Regex>=LazyLock::new(||Regex::new(r"[yd]|\bm\b[/-]|[/-]\bm\b").unwrap());
    let code=REMOVE.replace_all(custom.get(&id)?,"").to_lowercase();
    let date=DATE.is_match(&code);
    let time=code.contains('h')||code.contains('s')||(code.contains('m')&&code.contains(':'));
    (date||time).then_some(Format{date,time})
}
fn styles(d:&Document<'_>)->Vec<Option<Format>>{
    let mut custom=HashMap::new();
    for n in d.descendants().filter(|n|is_tag(*n,"numFmt")){
        if let Ok(id)=n.attribute("numFmtId").unwrap_or("").parse(){custom.insert(id,n.attribute("formatCode").unwrap_or("").to_string());}
    }
    let base=first(d.root(),"cellXfs").unwrap_or(d.root());
    base.descendants().filter(|n|is_tag(*n,"xf")).map(|n|date_format(n.attribute("numFmtId").unwrap_or("0").parse().unwrap_or(0),&custom)).collect()
}
static SERIAL:LazyLock<Regex>=LazyLock::new(||Regex::new(r"^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$").unwrap());
static DATE_RE:LazyLock<Regex>=LazyLock::new(||Regex::new(r"^([0-9]{4})-([0-9]{2})-([0-9]{2})$").unwrap());
static TIME_RE:LazyLock<Regex>=LazyLock::new(||Regex::new(r"(?i)^([0-9]{4})-([0-9]{2})-([0-9]{2})[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]{1,3}))?)?(?:Z|\s+UTC)?$").unwrap());
fn time_text(ms:u64)->String{
    let base=format!("{:02}:{:02}:{:02}",ms/3_600_000,(ms/60_000)%60,(ms/1000)%60);
    if ms%1000>0{format!("{base}.{:03}",ms%1000)}else{base}
}
fn text_date(raw:&str,allow_time:bool)->Result<String>{
    let raw=trim(raw);if raw.is_empty(){return Ok(String::new())}
    let iso=DATE_RE.captures(raw);let timestamp=TIME_RE.captures(raw);
    if iso.is_none()&&timestamp.is_none(){return Err(format!("Date must use YYYY-MM-DD{}; date ranges and locale-dependent slash dates require explicit conversion.",if allow_time{" or YYYY-MM-DD HH:mm[:ss[.SSS]]"}else{""}))}
    if timestamp.is_some()&&!allow_time{return Err("A date-only column cannot accept a timestamp.".into())}
    let is_iso=iso.is_some();let c=iso.or(timestamp).unwrap();
    let num=|i:usize|c.get(i).map(|m|m.as_str().parse::<u32>().unwrap_or(0)).unwrap_or(0);
    let year=num(1);let date=NaiveDate::from_ymd_opt(year as i32,num(2),num(3)).filter(|_|year>=1&&year<=9999).ok_or("Calendar date is invalid or outside the supported years 0001–9999.")?;
    if is_iso{return Ok(date.format("%Y-%m-%d").to_string())}
    let (h,m,s)=(num(4),num(5),num(6));
    if h>23||m>59||s>59{return Err("Timestamp contains an invalid hour, minute or second.".into())}
    let millis=c.get(7).map(|x|num(7)*10u32.pow(3-x.as_str().len() as u32)).unwrap_or(0);
    Ok(format!("{}T{}Z",date.format("%Y-%m-%d"),time_text((h*3_600_000+m*60_000+s*1000+millis) as u64)))
}
fn serial_date(raw:&str,date1904:bool,format:Format)->Result<String>{
    let raw=trim(raw);
    if !SERIAL.is_match(raw){return Err("Expected a numeric Excel date serial; the cell contains text.".into())}
    let n=number(raw);
    if !n.is_finite()||n<0.0||n>2958465.999999{return Err("Excel serial must be a finite nonnegative date within the supported calendar range.".into())}
    let mut day=n.floor() as u64;let mut ms=((n-day as f64)*86_400_000.0).round() as u64;
    if ms==86_400_000{ms=0;day+=1}
    if !date1904&&day==60{return Err("Excel 1900 serial 60 refers to the nonexistent date 1900-02-29.".into())}
    if !format.date{
        if day!=0{return Err("A time-only field cannot include whole elapsed days.".into())}
        return Ok(time_text(ms))
    }
    if !date1904&&day==0{return Err("Excel 1900 date serial 0 has no valid calendar date.".into())}
    let base=if date1904{NaiveDate::from_ymd_opt(1904,1,1)}else{NaiveDate::from_ymd_opt(1899,12,if day<60{31}else{30})}.unwrap();
    let date=base.checked_add_days(Days::new(day)).filter(|d|d.year()<=9999).ok_or("Excel serial exceeds the supported calendar date range.")?;
    let date=date.format("%Y-%m-%d").to_string();
    Ok(if format.time{format!("{date}T{}Z",time_text(ms))}else{date})
}
fn cell_date(raw:&str,kind:&str,mode:bool,format:Format)->Result<String>{
    let s=trim(raw);if s.is_empty(){return Ok(String::new())}
    if kind.is_empty()||kind=="n"{return serial_date(s,mode,format)}
    if DATE_RE.is_match(s)||TIME_RE.is_match(s){return text_date(s,format.time)}
    Ok(s.to_string())
}
fn column(address:&str)->Option<usize>{
    let mut n=0usize;let mut i=0;
    for b in address.bytes(){if !b.is_ascii_alphabetic(){break}n=n.checked_mul(26)?.checked_add((b.to_ascii_uppercase()-b'A'+1) as usize)?;i+=1}
    let tail=address.get(i..)?;
    if n==0||n>256||tail.is_empty()||tail.starts_with('0')||!tail.bytes().all(|b|b.is_ascii_digit()){None}else{Some(n-1)}
}
fn header(values:&[Option<String>])->Option<Vec<String>>{
    if values.first()?.as_ref()?.is_empty(){return None}
    let last=values.iter().rposition(|v|v.as_ref().is_some_and(|s|!trim(s).is_empty()))?+1;
    if last<2{return None}
    let result:Vec<String>=values[..last].iter().map(|v|trim(v.as_deref().unwrap_or("")).to_string()).collect();
    let mut seen=HashSet::new();
    if result.iter().any(|s|s.is_empty()||s.encode_utf16().count()>240||!seen.insert(s.to_lowercase())){None}else{Some(result)}
}
fn contextual(name:&str,row:u64,address:&str,label:&str,raw:&str,reason:&str)->String{
    let length=raw.encode_utf16().count();
    let excerpt=String::from_utf16_lossy(&raw.encode_utf16().take(96).collect::<Vec<_>>());
    let suffix=if length>96{format!("…\" ({} characters)",grouped(length))}else{"\"".into()};
    let label=if label.is_empty(){String::new()}else{format!(" · column \"{label}\"")};
    format!("Worksheet \"{name}\" · row {row} · cell {address}{label} · value \"{excerpt}{suffix}: {reason}")
}
fn grouped(n:usize)->String{
    let s=n.to_string();let mut out=String::new();
    for (i,c) in s.chars().enumerate(){if i>0&&(s.len()-i)%3==0{out.push(',')}out.push(c)}out
}
// Serialize completed rows immediately, borrowing their strings. The reusable
// accumulator preserves physical row fallback, headers, warnings and order
// across bounded, independently validated XML fragments.
struct SheetRows<'a>{
    out:&'a mut Vec<u8>,
    start:usize,
    rows:usize,
    warnings:Vec<u8>,
    fallback:u64,
    known:Option<Vec<String>>,
    values:Vec<Option<String>>,
}
impl<'a> SheetRows<'a>{
    fn new(out:&'a mut Vec<u8>,has_sheet:bool)->Self{
        let start=out.len();
        if has_sheet{out.push(b',')}
        out.extend_from_slice(b"{\"entries\":[");
        Self{out,start,rows:0,warnings:Vec::new(),fallback:0,known:None,values:Vec::new()}
    }
    fn append(&mut self,d:&Document<'_>,shared:&[String],dates:&[Option<Format>],mode:bool,name:&str)->Result<()>{
        let Some(data)=first(d.root(),"sheetData") else{return Ok(())};
    for r in data.descendants().filter(|n|is_tag(*n,"row")){
        let num=number(r.attribute("r").unwrap_or(""));let num=if num==0.0||num.is_nan(){(self.fallback+1) as f64}else{num};
        if !safe_integer(num)||num<1.0{return Err(format!("Worksheet \"{name}\" contains an invalid row number."))}
        let row=num as u64;self.fallback=row;
        self.values.clear();let mut seen=[false;256];
        for cell in r.descendants().filter(|n|is_tag(*n,"c")){
            let addr=cell.attribute("r").unwrap_or("");
            let col=column(addr).filter(|n|!std::mem::replace(&mut seen[*n],true)).ok_or_else(||contextual(name,row,addr,"","","Missing, repeated or unsupported cell address."))?;
            let kind=cell.attribute("t").unwrap_or("");
            let style=number(cell.attribute("s").unwrap_or(""));let format=if safe_integer(style)&&style>=0.0{dates.get(style as usize).copied().flatten()}else{None};
            let cached=first(cell,"v");let formula=first(cell,"f");
            let label=self.known.as_ref().and_then(|h|h.get(col)).map(String::as_str).unwrap_or("");
            let mut raw=cached.map(text).unwrap_or_default();
            if formula.is_some_and(|f|text(f).contains('[')){return Err(contextual(name,row,addr,label,&raw,"External workbook formulas are not supported."))}
            if kind=="e"{return Err(contextual(name,row,addr,label,&raw,"Spreadsheet error cells cannot be imported."))}
            if formula.is_some()&&cached.is_none(){
                if !self.warnings.is_empty(){self.warnings.push(b',')}
                serde_json::to_writer(&mut self.warnings,&json!({"row":row,"cell":addr,"column":label})).expect("JSON Vec writer");
                raw.clear()
            }
            else if kind=="inlineStr"{raw=rich(first(cell,"is"))}
            else if kind=="s"{
                let i=number(&raw);
                if !safe_integer(i)||i<0.0||i>=shared.len() as f64{return Err(contextual(name,row,addr,label,&raw,"Invalid shared string index."))}
                raw=shared[i as usize].clone()
            }
            let converted=if kind=="b"{Some(match raw.as_str(){"1"=>Ok("true".into()),"0"=>Ok("false".into()),_=>Err("Invalid cached boolean.".into())})}
                else if kind=="d"{Some(text_date(&raw,raw.contains('T')||raw.contains(' ')))}
                else if let Some(fmt)=format.filter(|_|!raw.is_empty()){Some(cell_date(&raw,kind,mode,fmt))}
                else{None};
            let value=if let Some(converted)=converted{
                let value=converted.map_err(|reason|contextual(name,row,addr,label,&raw,&reason))?;
                if value.encode_utf16().count()>MAX_CELL{return Err(contextual(name,row,addr,label,&raw,"A source cell exceeds 131,072 characters."))}
                value
            }else{
                if raw.encode_utf16().count()>MAX_CELL{return Err(contextual(name,row,addr,label,&raw,"A source cell exceeds 131,072 characters."))}
                raw
            };
            if self.values.len()<=col{self.values.resize(col+1,None)}
            self.values[col]=Some(value)
        }
        if self.values.iter().any(|v|v.as_ref().is_some_and(|x|!trim(x).is_empty())){
            if self.known.is_none(){self.known=header(&self.values)}
            if self.rows!=0{self.out.push(b',')}
            self.out.extend_from_slice(b"{\"number\":");
            serde_json::to_writer(&mut *self.out,&row).expect("JSON Vec writer");
            self.out.extend_from_slice(b",\"values\":");
            serde_json::to_writer(&mut *self.out,&self.values).expect("JSON Vec writer");
            self.out.push(b'}');
            self.rows+=1;
        }
        if self.rows>20_070{return Err(format!("Worksheet \"{name}\" exceeds the 20,000-row source limit."))}
    }
        Ok(())
    }
    fn finish(self,name:&str)->bool{
        if self.rows==0{self.out.truncate(self.start);return false}
        self.out.extend_from_slice(b"],\"formulaWarnings\":[");
        self.out.extend_from_slice(&self.warnings);
        self.out.extend_from_slice(b"],\"name\":");
        serde_json::to_writer(&mut *self.out,name).expect("JSON Vec writer");
        self.out.extend_from_slice(b",\"worksheet\":");
        serde_json::to_writer(&mut *self.out,name).expect("JSON Vec writer");
        self.out.push(b'}');
        true
    }
}
fn sheet(xml:&str,shared:&[String],dates:&[Option<Format>],mode:bool,name:&str,out:&mut Vec<u8>,has_sheet:bool)->Result<bool>{
    sheet_with_budget(xml,shared,dates,mode,name,out,has_sheet,worksheet_partition::CHUNK_BYTES)
}
fn sheet_with_budget(xml:&str,shared:&[String],dates:&[Option<Format>],mode:bool,name:&str,out:&mut Vec<u8>,has_sheet:bool,budget:usize)->Result<bool>{
    // The original DTD guard runs over the entire unpartitioned document.
    if DTD.is_match(xml){return Err("Workbook XML entity and document declarations are not supported.".into())}
    if xml.len()>budget{
        if let Some(partition)=worksheet_partition::partition(xml,budget){
            // Validate all markup outside the selected sheetData exactly as
            // before, then validate every unchanged balanced fragment with the
            // same parser and its original ancestor namespace context.
            let skeleton=partition.skeleton(xml);
            if doc(&skeleton).is_ok(){
                let mut fragment=String::new();
                let mut state=SheetRows::new(out,has_sheet);
                let mut semantic_error=None;
                let mut validation_failed=false;
                for range in &partition.chunks{
                    partition.fragment(xml,range,&mut fragment);
                    match doc(&fragment){
                        Ok(parsed)=>{
                            // Whole-document validation used to precede all row
                            // errors. Continue parsing after a semantic error.
                            if semantic_error.is_none(){
                                if let Err(error)=state.append(&parsed,shared,dates,mode,name){
                                    semantic_error=Some(error);
                                }
                            }
                        }
                        Err(_)=>{validation_failed=true;break}
                    }
                }
                if !validation_failed{
                    if let Some(error)=semantic_error{return Err(error)}
                    return Ok(state.finish(name))
                }
                // Conservative compatibility path for unusual XML context:
                // no partially extracted output survives a failed partition.
                state.out.truncate(state.start);
            }
        }
    }
    let parsed=doc(xml)?;
    let mut state=SheetRows::new(out,has_sheet);
    state.append(&parsed,shared,dates,mode,name)?;
    Ok(state.finish(name))
}
fn extract_bytes(bytes:&[u8],envelope:bool)->Result<Vec<u8>>{
    let directory=Directory::parse(bytes)?;
    if !directory.contains("xl/workbook.xml"){return Err("Not an XLSX workbook.".into())}
    let mut zip=ZipArchive::new(Cursor::new(bytes)).map_err(|_|"Not a supported XLSX ZIP workbook.".to_string())?;
    let wb=read_xml(&mut zip,&directory,"xl/workbook.xml")?;let wb=doc(&wb)?;
    let rel=read_xml(&mut zip,&directory,"xl/_rels/workbook.xml.rels")?;let rel=doc(&rel)?;
    let dates=if directory.contains("xl/styles.xml"){let s=read_xml(&mut zip,&directory,"xl/styles.xml")?;styles(&doc(&s)?)}else{vec![]};
    let shared=if directory.contains("xl/sharedStrings.xml"){let s=read_xml(&mut zip,&directory,"xl/sharedStrings.xml")?;doc(&s)?.descendants().filter(|n|is_tag(*n,"si")).map(|n|rich(Some(n))).collect::<Vec<_>>()}else{vec![]};
    if shared.len()>100_000{return Err("Workbook shared strings exceed limits.".into())}
    let rels:HashMap<_,_>=rel.descendants().filter(|n|is_tag(*n,"Relationship")).map(|n|(n.attribute("Id"),n)).collect();
    let worksheets:Vec<_>=wb.descendants().filter(|n|is_tag(*n,"sheet")).collect();
    if worksheets.is_empty()||worksheets.len()>20{return Err("Workbook must contain 1–20 worksheets.".into())}
    let mode=first(wb.root(),"workbookPr").and_then(|n|n.attribute("date1904")).is_some_and(|s|s=="1"||s=="true");
    let mut out=if envelope{b"{\"sheets\":[".to_vec()}else{vec![b'[']};let mut populated=0usize;
    for ws in worksheets{
        let id=ws.attribute((REL_NS,"id"));
        let r=rels.get(&id).filter(|r|r.attribute("TargetMode")!=Some("External")).ok_or("Workbook contains an unsafe worksheet reference.")?;
        if !r.attribute("Type").unwrap_or("").ends_with("/worksheet"){continue}
        let target=r.attribute("Target").unwrap_or("");
        if target.is_empty()||target.contains("..")||target.contains('\\')||target.contains(':'){return Err("Workbook contains an unsafe worksheet reference.".into())}
        let path=if target.starts_with("/xl/"){target[1..].to_string()}else{format!("xl/{}",target.strip_prefix('/').unwrap_or(target))};
        let lower=path.to_ascii_lowercase();
        if !lower.strip_prefix("xl/worksheets/").is_some_and(|x|x.ends_with(".xml")&&!x.contains('/')&&x.len()>4){return Err("Workbook contains an unexpected worksheet path.".into())}
        let name=ws.attribute("name").filter(|x|!x.is_empty()).map(str::to_string).unwrap_or_else(||format!("Sheet {}",populated+1));
        let xml=read_xml(&mut zip,&directory,&path)?;
        if sheet(&xml,&shared,&dates,mode,&name,&mut out,populated!=0)?{populated+=1}
    }
    if populated==0{return Err("Workbook contains no populated worksheets to import.".into())}
    out.push(b']');
    if envelope{out.push(b'}')}
    Ok(out)
}
pub fn extract(bytes:&[u8])->Result<Value>{
    extract_bytes(bytes,false).and_then(|encoded|serde_json::from_slice(&encoded).map_err(|_|"Workbook output could not be serialized.".into()))
}
// Minimal owned-buffer ABI. Used only by the isolated hosted benchmark.
// Caller owns input and output and frees each exactly once.
#[cfg(target_arch="wasm32")]
#[no_mangle]
pub extern "C" fn allocate(len:u32)->u32{Box::into_raw(vec![0u8;len as usize].into_boxed_slice()) as *mut u8 as u32}
#[cfg(target_arch="wasm32")]
#[no_mangle]
pub unsafe extern "C" fn release(ptr:u32,len:u32){drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr as *mut u8,len as usize)))}
#[cfg(target_arch="wasm32")]
#[no_mangle]
pub unsafe extern "C" fn extract_json(ptr:u32,len:u32)->u64{
    let bytes=std::slice::from_raw_parts(ptr as *const u8,len as usize);
    let output=match extract_bytes(bytes,true){
        Ok(encoded)=>encoded,
        Err(error)=>serde_json::to_vec(&json!({"error":error})).expect("JSON Vec writer"),
    }.into_boxed_slice();
    let len=output.len() as u64;let ptr=Box::into_raw(output) as *mut u8 as u64;
    (len<<32)|ptr
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn invalid_inputs(){assert!(extract(&[]).is_err());assert!(extract(b"not a workbook").is_err())}
    fn worksheet_result(xml:&str,budget:usize)->Result<Vec<u8>>{
        let mut out=Vec::new();
        sheet_with_budget(xml,&["Shared".into()],&[],false,"Boundary",&mut out,false,budget)?;
        Ok(out)
    }
    #[test]fn exact_partition_matches_full_document(){
        let cases=[
        r#"<w:worksheet xmlns:w="urn:sheet" xmlns:c="urn:cell"><w:sheetData>
            <w:row r="5"><c:c r="A5" t="inlineStr"><c:is><c:t>Item</c:t></c:is></c:c><c:c r="B5" t="inlineStr"><c:is><c:t>Value</c:t></c:is></c:c></w:row>
            <!-- literal </w:row> --> <w:row><c:c r="A6" t="inlineStr"><c:is><c:r><c:t><![CDATA[A < B > C]]></c:t></c:r><c:r><c:t>&amp;😀</c:t></c:r></c:is></c:c><c:c r="B6"><c:f>1+1</c:f></c:c></w:row>
            <w:row r="9"><c:c r="A9" t="s"><c:v>0</c:v></c:c><c:c r="B9"><c:v>000.50</c:v></c:c></w:row>
            <w:row><c:c r="C10" t="b"><c:v>1</c:v></c:c></w:row>
        </w:sheetData><other/></w:worksheet>"#,
        r#"<worksheet><extension><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Header</t></is></c><c r="B1" t="inlineStr"><is><t>Value</t></is></c></row>
          <container><row><c r="A2"><v>1</v></c><row><c r="B2"><v>2</v></c></row></row></container>
          <row><c r="A4"><v>3</v></c></row><row r="5"/></sheetData></extension><sheetData><row><c r="A1"><v>ignored</v></c></row></sheetData></worksheet>"#,
        r#"<worksheet><sheetData><row><c r="A1"><f>1+1</f></c></row><row><c r="A2"><f>2+2</f></c></row></sheetData></worksheet>"#,
        r#"<worksheet><sheetData/><sheetData><row><c r="A1"><v>not first</v></c></row></sheetData></worksheet>"#,
        ];
        for xml in cases{
            assert_eq!(worksheet_result(xml,usize::MAX),worksheet_result(xml,1),"{xml}");
        }
    }
    #[test]fn partition_never_conceals_invalid_later_markup(){
        let cases=[
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><c r="A2" r="B2"><v>2</v></c></row></sheetData></worksheet>"#,
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><p:c r="A2"><v>2</v></p:c></row></sheetData></worksheet>"#,
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><c r="A2"><v>&unknown;</v></c></row></sheetData></worksheet>"#,
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><c r="A2"><v>2</v></row></c></sheetData></worksheet>"#,
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><c r="A2"><v>2</v></c></row></sheetData><bad></worksheet>"#,
            r#"<worksheet><sheetData><row><c r="A1"><f>[foreign]</f></c></row><row><c r="A2"><v>2</v></c></row></sheetData></worksheet>extra"#,
            r#"<!DOCTYPE worksheet><worksheet><sheetData><row/><row/></sheetData></worksheet>"#,
        ];
        for xml in cases{
            let baseline=worksheet_result(xml,usize::MAX);
            assert!(baseline.is_err());
            assert_eq!(baseline,worksheet_result(xml,1),"{xml}");
        }
    }
    #[test]fn semantic_context_crosses_partitions(){
        let xml=r#"<worksheet><sheetData><row r="20"><c r="A20" t="inlineStr"><is><t>Item</t></is></c><c r="B20" t="inlineStr"><is><t>Heading</t></is></c></row><row><c r="B21" t="e"><v>ERROR</v></c></row></sheetData></worksheet>"#;
        let expected=worksheet_result(xml,usize::MAX);
        assert!(expected.as_ref().unwrap_err().contains("row 21 · cell B21 · column \"Heading\""));
        assert_eq!(expected,worksheet_result(xml,1));
    }
    #[test]fn dates(){
        let f=Format{date:true,time:true};assert_eq!(serial_date("61.5",false,f).unwrap(),"1900-03-01T12:00:00Z");
        assert_eq!(serial_date("0.5",true,f).unwrap(),"1904-01-01T12:00:00Z");
        assert!(serial_date("60",false,f).is_err());assert!(serial_date("0",false,f).is_err());
        assert_eq!(text_date("2026-01-02 03:04:05.1 UTC",true).unwrap(),"2026-01-02T03:04:05.100Z");
        assert!(text_date("2026-02-30",false).is_err());
    }
}
