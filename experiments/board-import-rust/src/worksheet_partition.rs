// The original roxmltree parser validates the outer worksheet and each balanced
// fragment. xmlparser only provides borrowed lexical boundaries: it is NOT the
// XML validation or extraction authority. Unsupported token shapes fall back
// to the original full-document parser.
use std::ops::Range;
use xmlparser::{ElementEnd,Token,Tokenizer};

pub const CHUNK_BYTES:usize=512*1024;

struct Frame<'a>{
    prefix:&'a str,
    local:&'a str,
    start:Range<usize>,
}
pub struct Partition{
    pub content:Range<usize>,
    pub chunks:Vec<Range<usize>>,
    prefix:String,
    suffix:String,
}
impl Partition{
    pub fn skeleton(&self,xml:&str)->String{
        let mut out=String::with_capacity(xml.len()-self.content.len());
        out.push_str(&xml[..self.content.start]);
        out.push_str(&xml[self.content.end..]);
        out
    }
    pub fn fragment(&self,xml:&str,range:&Range<usize>,buffer:&mut String){
        buffer.clear();
        buffer.push_str(&self.prefix);
        buffer.push_str(&xml[range.clone()]);
        buffer.push_str(&self.suffix);
    }
}

/// A definite mismatched qualified end tag is invalid under the original
/// parser too. Tokenizer-specific unsupported cases still request full parsing.
pub fn partition(xml:&str,budget:usize)->Result<Option<Partition>,()>{
    let mut mismatched=false;
    let part=partition_inner(xml,budget,&mut mismatched);
    if mismatched{Err(())}else{Ok(part)}
}
fn partition_inner(xml:&str,budget:usize,mismatched:&mut bool)->Option<Partition>{
    let mut stack:Vec<Frame<'_>>=Vec::new();
    let mut pending:Option<Frame<'_>>=None;
    let mut selected:Option<Partition>=None;
    let mut seen_data=false;
    let mut depth=0usize;
    let mut cursor=0usize;
    let mut closed=false;
    for token in Tokenizer::from(xml){
        match token.ok()?{
            Token::Declaration{version,..} if version.as_str()!="1.0"=>return None,
            Token::ElementStart{prefix,local,span}=>{
                if pending.is_some(){return None}
                pending=Some(Frame{prefix:prefix.as_str(),local:local.as_str(),start:span.start()..span.end()});
            }
            Token::ElementEnd{end:ElementEnd::Open,span}=>{
                let mut frame=pending.take()?;
                frame.start.end=span.end();
                stack.push(frame);
                if stack.last()?.local=="sheetData"&&!seen_data{
                    seen_data=true;
                    // All original ancestor start tags are retained byte for
                    // byte, including namespace declarations and attributes.
                    // Limit only this optimization; unusual context falls back.
                    if stack.iter().map(|f|f.start.len()).sum::<usize>()>64*1024{return None}
                    let prefix=stack.iter().map(|f|&xml[f.start.clone()]).collect::<String>();
                    let mut suffix=String::new();
                    for frame in stack.iter().rev(){
                        suffix.push_str("</");
                        if !frame.prefix.is_empty(){suffix.push_str(frame.prefix);suffix.push(':')}
                        suffix.push_str(frame.local);suffix.push('>');
                    }
                    depth=stack.len();cursor=span.end();
                    selected=Some(Partition{content:cursor..cursor,chunks:Vec::new(),prefix,suffix});
                }
            }
            Token::ElementEnd{end:ElementEnd::Empty,span}=>{
                let frame=pending.take()?;
                if frame.local=="sheetData"&&!seen_data{return None}
                if !closed&&stack.len()==depth{
                    if let Some(part)=selected.as_mut(){
                        if span.end()-cursor>=budget{
                            part.chunks.push(cursor..span.end());cursor=span.end();
                        }
                    }
                }
            }
            Token::ElementEnd{end:ElementEnd::Close(prefix,local),span}=>{
                if pending.is_some(){return None}
                let frame=stack.pop()?;
                if frame.prefix!=prefix.as_str()||frame.local!=local.as_str(){*mismatched=true;return None}
                if !closed{
                    if let Some(part)=selected.as_mut(){
                        if stack.len()+1==depth{
                            // Closing first sheetData. Include all trailing
                            // whitespace/text/comment/CDATA/PI for validation.
                            part.content.end=span.start();
                            if cursor<span.start(){part.chunks.push(cursor..span.start())}
                            closed=true;
                        }else if stack.len()==depth&&span.end()-cursor>=budget{
                            // A complete direct child just ended. Never split
                            // XML text, entities, attributes, or nested rows.
                            part.chunks.push(cursor..span.end());cursor=span.end();
                        }
                    }
                }
            }
            Token::DtdStart{..}|Token::EmptyDtd{..}|Token::EntityDeclaration{..}|Token::DtdEnd{..}=>return None,
            _=>{},
        }
    }
    if pending.is_some()||!stack.is_empty()||!closed{return None}
    let part=selected?;
    if part.chunks.len()<2{return None}
    Some(part)
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn balanced_ranges_preserve_exact_bytes(){
        let xml=r#"<?xml version="1.0"?><w:worksheet xmlns:w="urn:worksheet" xmlns:p="urn:cell"><w:sheetData a=">">
            <!-- row </w:row> --> <w:row r="1"><p:c r="A1"><p:is><p:t><![CDATA[A < B > C]]></p:t></p:is></p:c></w:row>
            <w:row r="2"><p:c r="B2"><p:v>2&amp;3</p:v></p:c></w:row> <?data keep?>
            <w:row r="3"/> </w:sheetData><w:other/></w:worksheet>"#;
        let p=partition(xml,40).unwrap().unwrap();
        let joined=p.chunks.iter().map(|r|&xml[r.clone()]).collect::<String>();
        assert_eq!(joined,&xml[p.content.clone()]);
        assert!(roxmltree::Document::parse(&p.skeleton(xml)).is_ok());
        let mut s=String::new();
        for r in &p.chunks{p.fragment(xml,r,&mut s);assert!(roxmltree::Document::parse(&s).is_ok())}
    }
    #[test]fn invalid_boundaries_fall_back(){
        for xml in ["<worksheet><sheetData><row></sheetData></row></worksheet>","<worksheet><sheetData/><sheetData><row/></sheetData></worksheet>","<worksheet><sheetData><row/></sheetData>"]{
            assert!(!matches!(partition(xml,1),Ok(Some(_))));
        }
    }
}
