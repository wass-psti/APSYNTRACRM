use apsyntra_xlsx_pilot::extract;
use serde_json::json;
use std::{fs,time::Instant};
fn main(){
    let path=std::env::args().nth(1).expect("path required");
    let bytes=fs::read(path).expect("read fixture");
    let mut times=Vec::new();let mut output=String::new();
    for i in 0..18 {
        let start=Instant::now();
        match extract(&bytes){
            Ok(sheets)=>output=serde_json::to_string(&sheets).unwrap(),
            Err(error)=>{println!("{}",json!({"error":error}));return}
        }
        if i>=3{times.push(start.elapsed().as_secs_f64()*1000.0)}
    }
    println!("{}",json!({"times":times,"sheets":serde_json::from_str::<serde_json::Value>(&output).unwrap()}));
}
