// Experimental native extraction only, not production validation.
use calamine::{open_workbook_from_rs, Data, Reader, Xlsx};
use serde_json::{json, Value};
use std::{error::Error, fs, io::Cursor, time::Instant};

fn extract(bytes: &[u8]) -> Result<Value, Box<dyn Error>> {
    if bytes.is_empty() || bytes.len() > 8 * 1024 * 1024 {
        return Err("invalid file size".into());
    }
    let mut book: Xlsx<_> = open_workbook_from_rs(Cursor::new(bytes))?;
    let names = book.sheet_names().to_vec();
    if names.is_empty() || names.len() > 20 {
        return Err("invalid worksheet count".into());
    }
    let mut sheets = Vec::new();
    for name in names {
        // Formula handling is deliberately unsupported pending parity design.
        let formulas = book.worksheet_formula(&name)?;
        if formulas.rows().flatten().any(|f| !f.is_empty()) {
            return Err("formula extraction not implemented".into());
        }
        let range = book.worksheet_range(&name)?;
        let Some((first_row, first_col)) = range.start() else { continue };
        let (height, width) = range.get_size();
        if height > 20_070 || first_col as usize + width > 256 {
            return Err("invalid worksheet dimensions".into());
        }
        let mut entries = Vec::new();
        for (index, row) in range.rows().enumerate() {
            let mut values = vec![Value::Null; first_col as usize];
            for cell in row {
                let value = match cell {
                    Data::Empty => Value::Null,
                    Data::String(s) => json!(s),
                    Data::Bool(b) => json!(b.to_string()),
                    Data::Int(n) => json!(n.to_string()),
                    Data::Float(n) => json!(n.to_string()),
                    _ => return Err("date/error/other cell extraction not implemented".into()),
                };
                if value.as_str().is_some_and(|s| s.encode_utf16().count() > 131_072) {
                    return Err("cell exceeds limit".into());
                }
                values.push(value);
            }
            while values.last() == Some(&Value::Null) { values.pop(); }
            if values.iter().any(|v| v.as_str().is_some_and(|s| !s.trim().is_empty())) {
                entries.push(json!({"number":first_row as usize + index + 1,"values":values}));
            }
        }
        if !entries.is_empty() {
            sheets.push(json!({"name":name,"worksheet":name,"entries":entries,"formulaWarnings":[]}));
        }
    }
    if sheets.is_empty() { return Err("no populated worksheets".into()); }
    Ok(json!(sheets))
}
fn run() -> Result<(), Box<dyn Error>> {
    let filename = std::env::args().nth(1).ok_or("path required")?;
    let bytes = fs::read(filename)?;
    // Identical work in every sample: extraction plus JSON serialization.
    let mut times = Vec::new();
    let mut output = String::new();
    for i in 0..18 {
        let start = Instant::now();
        output = serde_json::to_string(&extract(&bytes)?)?;
        if i >= 3 { times.push(start.elapsed().as_secs_f64() * 1000.0); }
    }
    let value: Value = serde_json::from_str(&output)?;
    println!("{}", json!({"times":times,"sheets":value}));
    Ok(())
}
fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(2);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invalid_inputs_are_rejected() {
        assert!(extract(&[]).is_err());
        assert!(extract(b"not a workbook").is_err());
    }
}
