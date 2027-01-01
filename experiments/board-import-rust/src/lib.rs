// Experimental lossless SpreadsheetML reader. No formula evaluation, no database I/O.
use chrono::{Datelike, Days, NaiveDate};
use regex::Regex;
use roxmltree::{Document, Node};
use serde_json::{json, Value};
use std::{collections::{HashMap, HashSet}, io::{Cursor, Read}, sync::LazyLock};
use zip::{CompressionMethod, ZipArchive};

type Result<T> = std::result::Result<T, String>;
const MAX_FILE: u64 = 8 * 1024 * 1024;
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
        if s.to_ascii_lowercase().starts_with(prefix) {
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
fn read_xml<R:Read+std::io::Seek>(zip:&mut ZipArchive<R>,name:&str)->Result<String>{
    let entry=zip.by_name(name).map_err(|_|format!("Workbook entry is missing: {name}"))?;
    let size=entry.size();
    if size>MAX_XML{return Err("Workbook ZIP entry exceeds the 24 MB uncompressed limit.".into())}
    let mut data=Vec::with_capacity(size as usize);
    entry.take(size+1).read_to_end(&mut data).map_err(|_|"XLSX checksum or compression error.".to_string())?;
    if data.len() as u64!=size{return Err("XLSX entry length does not match.".into())}
    String::from_utf8(data).map(|s|s.strip_prefix('\u{feff}').unwrap_or(&s).to_string()).map_err(|_|"Workbook contains invalid UTF-8.".into())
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
fn sheet(d:&Document<'_>,shared:&[String],dates:&[Option<Format>],mode:bool,name:&str)->Result<Option<Value>>{
    let Some(data)=first(d.root(),"sheetData") else{return Ok(None)};
    let mut rows=Vec::new();let mut warnings=Vec::new();let mut fallback=0u64;let mut known:Option<Vec<String>>=None;
    for r in data.descendants().filter(|n|is_tag(*n,"row")){
        let num=number(r.attribute("r").unwrap_or(""));let num=if num==0.0||num.is_nan(){(fallback+1) as f64}else{num};
        if !safe_integer(num)||num<1.0{return Err(format!("Worksheet \"{name}\" contains an invalid row number."))}
        let row=num as u64;fallback=row;
        let mut values:Vec<Option<String>>=Vec::new();let mut seen=HashSet::new();
        for cell in r.descendants().filter(|n|is_tag(*n,"c")){
            let addr=cell.attribute("r").unwrap_or("");
            let col=column(addr).filter(|n|seen.insert(*n)).ok_or_else(||contextual(name,row,addr,"","","Missing, repeated or unsupported cell address."))?;
            let kind=cell.attribute("t").unwrap_or("");
            let style=number(cell.attribute("s").unwrap_or(""));let format=if safe_integer(style)&&style>=0.0{dates.get(style as usize).copied().flatten()}else{None};
            let cached=first(cell,"v");let formula=first(cell,"f");
            let label=known.as_ref().and_then(|h|h.get(col)).map(String::as_str).unwrap_or("");
            let mut raw=cached.map(text).unwrap_or_default();
            if formula.is_some_and(|f|text(f).contains('[')){return Err(contextual(name,row,addr,label,&raw,"External workbook formulas are not supported."))}
            if kind=="e"{return Err(contextual(name,row,addr,label,&raw,"Spreadsheet error cells cannot be imported."))}
            if formula.is_some()&&cached.is_none(){warnings.push(json!({"row":row,"cell":addr,"column":label}));raw.clear()}
            else if kind=="inlineStr"{raw=rich(first(cell,"is"))}
            else if kind=="s"{
                let i=number(&raw);
                if !safe_integer(i)||i<0.0||i>=shared.len() as f64{return Err(contextual(name,row,addr,label,&raw,"Invalid shared string index."))}
                raw=shared[i as usize].clone()
            }
            let converted=if kind=="b"{match raw.as_str(){"1"=>Ok("true".into()),"0"=>Ok("false".into()),_=>Err("Invalid cached boolean.".into())}}
                else if kind=="d"{text_date(&raw,raw.contains('T')||raw.contains(' '))}
                else if let Some(fmt)=format.filter(|_|!raw.is_empty()){cell_date(&raw,kind,mode,fmt)}
                else{Ok(raw.clone())};
            let value=converted.map_err(|reason|contextual(name,row,addr,label,&raw,&reason))?;
            if value.encode_utf16().count()>MAX_CELL{return Err(contextual(name,row,addr,label,&raw,"A source cell exceeds 131,072 characters."))}
            if values.len()<=col{values.resize(col+1,None)}
            values[col]=Some(value)
        }
        if values.iter().any(|v|v.as_ref().is_some_and(|x|!trim(x).is_empty())){
            if known.is_none(){known=header(&values)}
            rows.push(json!({"number":row,"values":values}));
        }
        if rows.len()>20_070{return Err(format!("Worksheet \"{name}\" exceeds the 20,000-row source limit."))}
    }
    Ok((!rows.is_empty()).then(||json!({"name":name,"worksheet":name,"entries":rows,"formulaWarnings":warnings})))
}
pub fn extract(bytes:&[u8])->Result<Value>{
    if bytes.is_empty()||bytes.len() as u64>MAX_FILE{return Err("Choose a nonempty file no larger than 8 MB.".into())}
    let mut zip=ZipArchive::new(Cursor::new(bytes)).map_err(|_|"Not a supported XLSX ZIP workbook.".to_string())?;
    if zip.len()>300{return Err("XLSX ZIP directory exceeds the supported workbook limits.".into())}
    let mut names=HashSet::new();let mut total=0u64;
    for i in 0..zip.len(){
        let f=zip.by_index(i).map_err(|_|"Damaged XLSX directory.".to_string())?;
        let name=f.name().map_err(|_|"Unsafe or duplicate XLSX path.".to_string())?;
        if name.is_empty()||name.contains("..")||name.starts_with('/')||name.contains('\\')||!names.insert(name.to_string()){return Err("Unsafe or duplicate XLSX path.".into())}
        if !matches!(f.compression(),CompressionMethod::Stored|CompressionMethod::Deflated){return Err("Unsupported XLSX compression method.".into())}
        if f.compressed_size()>MAX_FILE{return Err("XLSX compressed entry exceeds the 8 MB input limit.".into())}
        if f.size()>MAX_XML{return Err("Workbook ZIP entry exceeds the 24 MB uncompressed limit.".into())}
        total=total.checked_add(f.size()).ok_or("Workbook expands beyond the 24 MB uncompressed XML limit.")?;
        if total>MAX_XML{return Err("Workbook expands beyond the 24 MB uncompressed XML limit.".into())}
    }
    if !names.contains("xl/workbook.xml"){return Err("Not an XLSX workbook.".into())}
    let wb=read_xml(&mut zip,"xl/workbook.xml")?;let wb=doc(&wb)?;
    let rel=read_xml(&mut zip,"xl/_rels/workbook.xml.rels")?;let rel=doc(&rel)?;
    let dates=if names.contains("xl/styles.xml"){let s=read_xml(&mut zip,"xl/styles.xml")?;styles(&doc(&s)?)}else{vec![]};
    let shared=if names.contains("xl/sharedStrings.xml"){let s=read_xml(&mut zip,"xl/sharedStrings.xml")?;doc(&s)?.descendants().filter(|n|is_tag(*n,"si")).map(|n|rich(Some(n))).collect::<Vec<_>>()}else{vec![]};
    if shared.len()>100_000{return Err("Workbook shared strings exceed limits.".into())}
    let rels:HashMap<_,_>=rel.descendants().filter(|n|is_tag(*n,"Relationship")).map(|n|(n.attribute("Id"),n)).collect();
    let worksheets:Vec<_>=wb.descendants().filter(|n|is_tag(*n,"sheet")).collect();
    if worksheets.is_empty()||worksheets.len()>20{return Err("Workbook must contain 1–20 worksheets.".into())}
    let mode=first(wb.root(),"workbookPr").and_then(|n|n.attribute("date1904")).is_some_and(|s|s=="1"||s=="true");
    let mut out=Vec::new();
    for ws in worksheets{
        let id=ws.attribute((REL_NS,"id"));
        let r=rels.get(&id).filter(|r|r.attribute("TargetMode")!=Some("External")).ok_or("Workbook contains an unsafe worksheet reference.")?;
        if !r.attribute("Type").unwrap_or("").ends_with("/worksheet"){continue}
        let target=r.attribute("Target").unwrap_or("");
        if target.is_empty()||target.contains("..")||target.contains('\\')||target.contains(':'){return Err("Workbook contains an unsafe worksheet reference.".into())}
        let path=if target.starts_with("/xl/"){target[1..].to_string()}else{format!("xl/{}",target.strip_prefix('/').unwrap_or(target))};
        let lower=path.to_ascii_lowercase();
        if !lower.strip_prefix("xl/worksheets/").is_some_and(|x|x.ends_with(".xml")&&!x.contains('/')&&x.len()>4){return Err("Workbook contains an unexpected worksheet path.".into())}
        let name=ws.attribute("name").filter(|x|!x.is_empty()).map(str::to_string).unwrap_or_else(||format!("Sheet {}",out.len()+1));
        let xml=read_xml(&mut zip,&path)?;
        if let Some(parsed)=sheet(&doc(&xml)?,&shared,&dates,mode,&name)?{out.push(parsed)}
    }
    if out.is_empty(){return Err("Workbook contains no populated worksheets to import.".into())}
    Ok(json!(out))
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
    let result=match extract(bytes){Ok(sheets)=>json!({"sheets":sheets}),Err(error)=>json!({"error":error})};
    let output=serde_json::to_vec(&result).unwrap().into_boxed_slice();
    let len=output.len() as u64;let ptr=Box::into_raw(output) as *mut u8 as u64;
    (len<<32)|ptr
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn invalid_inputs(){assert!(extract(&[]).is_err());assert!(extract(b"not a workbook").is_err())}
    #[test]fn dates(){
        let f=Format{date:true,time:true};assert_eq!(serial_date("61.5",false,f).unwrap(),"1900-03-01T12:00:00Z");
        assert_eq!(serial_date("0.5",true,f).unwrap(),"1904-01-01T12:00:00Z");
        assert!(serial_date("60",false,f).is_err());assert!(serial_date("0",false,f).is_err());
        assert_eq!(text_date("2026-01-02 03:04:05.1 UTC",true).unwrap(),"2026-01-02T03:04:05.100Z");
        assert!(text_date("2026-02-30",false).is_err());
    }
}
