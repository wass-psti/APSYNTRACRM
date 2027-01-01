// Preserve the existing bounded XLSX reader's archive admission and local-header
// contract. Actual decompression remains the ZIP library's responsibility.
use std::collections::HashMap;
type Result<T> = std::result::Result<T,String>;
const MAX_FILE:u64=8*1024*1024;
const MAX_XML:u64=24*1024*1024;
const U32_MAX:u32=u32::MAX;
const U16_MAX:u16=u16::MAX;

fn u16_at(b:&[u8],p:usize)->u16{u16::from_le_bytes(b[p..p+2].try_into().unwrap())}
fn u32_at(b:&[u8],p:usize)->u32{u32::from_le_bytes(b[p..p+4].try_into().unwrap())}
fn u64_at(b:&[u8],p:usize,end:usize)->Result<u64>{
    if p+8>end{return Err("ZIP64 XLSX entry is missing required size metadata.".into())}
    let v=u64::from_le_bytes(b[p..p+8].try_into().unwrap());
    if v>9_007_199_254_740_991{return Err("ZIP64 XLSX entry size exceeds the supported numeric range.".into())}
    Ok(v)
}
#[derive(Default)]
struct Extra { raw:Option<u64>,packed:Option<u64>,local:Option<u64>,disk:Option<u64> }
fn extra(b:&[u8],start:usize,len:usize,needed:[bool;4],allow_missing:bool)->Result<Extra>{
    let end=start+len;
    if end>b.len(){return Err("Damaged XLSX ZIP extra field.".into())}
    let mut p=start;
    let mut found=None;
    while p<end{
        if p+4>end{return Err("Damaged XLSX ZIP extra field.".into())}
        let id=u16_at(b,p);
        let size=u16_at(b,p+2) as usize;
        p+=4;
        if p+size>end{return Err("Damaged XLSX ZIP extra field.".into())}
        if id==1{
            if found.is_some(){return Err("Duplicate ZIP64 XLSX entry metadata.".into())}
            let mut q=p;
            let field_end=p+size;
            let mut data=Extra::default();
            for (need,slot) in [(needed[0],&mut data.raw),(needed[1],&mut data.packed),(needed[2],&mut data.local)]{
                if need{*slot=Some(u64_at(b,q,field_end)?);q+=8;}
            }
            if needed[3]{
                if q+4>field_end{return Err("ZIP64 XLSX entry is missing its disk metadata.".into())}
                data.disk=Some(u32_at(b,q) as u64);q+=4;
            }
            if q!=field_end{return Err("Unexpected ZIP64 XLSX entry metadata.".into())}
            found=Some(data);
        }
        p+=size;
    }
    if needed.iter().any(|x|*x)&&found.is_none()&&!allow_missing{
        return Err("ZIP64 XLSX entry is missing required size metadata.".into())
    }
    Ok(found.unwrap_or_default())
}
fn crc32(b:&[u8])->u32{
    static TABLE:std::sync::LazyLock<[u32;256]>=std::sync::LazyLock::new(||{
        let mut table=[0;256];
        for (i,entry) in table.iter_mut().enumerate(){
            let mut crc=i as u32;
            for _ in 0..8{crc=(crc>>1)^if crc&1!=0{0xedb88320}else{0};}
            *entry=crc;
        }
        table
    });
    let mut crc=0xffffffff;
    for &byte in b{crc=(crc>>8)^TABLE[((crc^byte as u32)&0xff) as usize];}
    !crc
}
fn utf8(b:&[u8])->Result<&str>{
    std::str::from_utf8(b).map(|s|s.strip_prefix('\u{feff}').unwrap_or(s)).map_err(|_|"The encoded data was not valid for encoding utf-8".into())
}
struct Entry {flags:u16,method:u16,crc:u32,packed:u64,raw:u64,local:usize}
pub struct Directory<'a>{bytes:&'a [u8],offset:usize,entries:HashMap<String,Entry>}
impl<'a> Directory<'a>{
    pub fn parse(b:&'a [u8])->Result<Self>{
        if b.is_empty()||b.len() as u64>MAX_FILE{return Err("Choose a nonempty file no larger than 8 MB.".into())}
        if b.len()<22{return Err("Not a supported XLSX ZIP workbook.".into())}
        let eocd=(b.len().saturating_sub(65557)..=b.len()-22).rev().find(|&p|u32_at(b,p)==0x06054b50&&p+22+u16_at(b,p+20) as usize==b.len())
            .ok_or("Not a supported XLSX ZIP workbook.")?;
        let disk=u16_at(b,eocd+4);let directory_disk=u16_at(b,eocd+6);
        let entries_on_disk=u16_at(b,eocd+8);let count=u16_at(b,eocd+10);
        let size=u32_at(b,eocd+12);let offset=u32_at(b,eocd+16);
        if disk!=0||directory_disk!=0||entries_on_disk!=count{return Err("Multi-disk XLSX archives are not supported.".into())}
        if count==U16_MAX||size==U32_MAX||offset==U32_MAX{return Err("ZIP64 end-of-central-directory records are not supported by the bounded 8 MB XLSX reader.".into())}
        let offset=offset as usize;
        let directory_end=offset.checked_add(size as usize).ok_or("XLSX ZIP directory exceeds the supported workbook limits.")?;
        if count>300||offset>=b.len()||directory_end>eocd{return Err("XLSX ZIP directory exceeds the supported workbook limits.".into())}
        let mut entries=HashMap::new();
        let mut p=offset;let mut total=0u64;
        for _ in 0..count{
            if p+46>directory_end||u32_at(b,p)!=0x02014b50{return Err("Damaged XLSX directory.".into())}
            let flags=u16_at(b,p+8);let method=u16_at(b,p+10);let crc=u32_at(b,p+16);
            let packed32=u32_at(b,p+20);let raw32=u32_at(b,p+24);
            let name_len=u16_at(b,p+28) as usize;let extra_len=u16_at(b,p+30) as usize;
            let comment_len=u16_at(b,p+32) as usize;let disk32=u16_at(b,p+34);let local32=u32_at(b,p+42);
            let end=p+46+name_len+extra_len+comment_len;
            if end>directory_end{return Err("Damaged XLSX entry name or extra data.".into())}
            if flags&0x2041!=0{return Err("Encrypted XLSX workbook entries are not supported.".into())}
            if method!=0&&method!=8{return Err("Unsupported XLSX compression method.".into())}
            let ex=extra(b,p+46+name_len,extra_len,[raw32==U32_MAX,packed32==U32_MAX,local32==U32_MAX,disk32==U16_MAX],false)?;
            let raw=ex.raw.unwrap_or(raw32 as u64);let packed=ex.packed.unwrap_or(packed32 as u64);
            let local=ex.local.unwrap_or(local32 as u64);let disk_start=ex.disk.unwrap_or(disk32 as u64);
            if disk_start!=0{return Err("Multi-disk XLSX entries are not supported.".into())}
            if packed>MAX_FILE{return Err("XLSX compressed entry exceeds the 8 MB input limit.".into())}
            if raw>MAX_XML{return Err("Workbook ZIP entry exceeds the 24 MB uncompressed limit.".into())}
            total+=raw;
            if total>MAX_XML{return Err("Workbook expands beyond the 24 MB uncompressed XML limit.".into())}
            let name=utf8(&b[p+46..p+46+name_len])?;
            if name.is_empty()||name.contains("..")||name.starts_with('/')||name.contains('\\')||entries.contains_key(name){return Err("Unsafe or duplicate XLSX path.".into())}
            if local>=offset as u64||local+30>offset as u64{return Err("XLSX local entry points outside the data section.".into())}
            entries.insert(name.to_owned(),Entry{flags,method,crc,packed,raw,local:local as usize});
            p=end;
        }
        if p!=directory_end{return Err("XLSX ZIP directory size does not match its entries.".into())}
        Ok(Self{bytes:b,offset,entries})
    }
    pub fn contains(&self,name:&str)->bool{self.entries.contains_key(name)}
    pub fn validate_local(&self,path:&str)->Result<()>{
        let i=self.entries.get(path).ok_or_else(||format!("Workbook entry is missing: {path}"))?;
        let b=self.bytes;let p=i.local;
        if p+30>self.offset||u32_at(b,p)!=0x04034b50{return Err("Damaged XLSX local entry.".into())}
        let flags=u16_at(b,p+6);let method=u16_at(b,p+8);let crc=u32_at(b,p+14);
        let packed32=u32_at(b,p+18);let raw32=u32_at(b,p+22);
        let name_len=u16_at(b,p+26) as usize;let extra_len=u16_at(b,p+28) as usize;
        if flags!=i.flags||method!=i.method||flags&0x2041!=0{return Err("XLSX local entry metadata does not match its directory record.".into())}
        let name_start=p+30;let name_end=name_start+name_len;let end=name_end+extra_len;
        if end>self.offset||end as u64+i.packed>self.offset as u64{return Err("Truncated or overlapping XLSX entry data.".into())}
        if utf8(&b[name_start..name_end])?!=path{return Err("XLSX local and directory entry names do not match.".into())}
        let ex=extra(b,name_end,extra_len,[raw32==U32_MAX,packed32==U32_MAX,false,false],flags&8!=0)?;
        let raw=if raw32==U32_MAX{ex.raw}else{Some(raw32 as u64)};
        let packed=if packed32==U32_MAX{ex.packed}else{Some(packed32 as u64)};
        if flags&8==0{
            if crc!=i.crc||raw!=Some(i.raw)||packed!=Some(i.packed){return Err("XLSX local entry sizes or checksum do not match its directory record.".into())}
        }else{
            if crc!=0&&crc!=i.crc{return Err("XLSX local entry checksum does not match its directory record.".into())}
            if raw.is_some_and(|v|v!=0&&v!=i.raw){return Err("XLSX local entry size does not match its directory record.".into())}
            if packed.is_some_and(|v|v!=0&&v!=i.packed){return Err("XLSX local compressed size does not match its directory record.".into())}
        }
        // Stored entries require no decompression. Validate the exact payload
        // before handing it to the ZIP library, retaining the reference error.
        if i.method==0{
            if i.packed!=i.raw{return Err("Damaged XLSX entry size.".into())}
            if crc32(&b[end..end+i.packed as usize])!=i.crc{return Err("XLSX checksum mismatch.".into())}
        }
        Ok(())
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn crc_reference(){assert_eq!(crc32(b"123456789"),0xcbf43926);}
    #[test]fn bounded_invalid_zip(){assert!(Directory::parse(b"not zip").is_err());}
}
