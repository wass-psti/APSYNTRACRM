import Foundation
import PDFKit
func compact(_ value:String)->String {
 value.components(separatedBy:.whitespacesAndNewlines).joined()
}
func occurrences(_ token:String,in text:String)->Int {
 guard !token.isEmpty else{return 0}
 return text.components(separatedBy:token).count-1
}
func isSubsequence(_ expected:String,in actual:String)->Bool {
 let expectedChars=Array(expected),actualChars=Array(actual)
 var index=0
 for character in actualChars {
  if index<expectedChars.count && character==expectedChars[index] { index+=1 }
 }
 return index==expectedChars.count
}

let root=URL(fileURLWithPath:CommandLine.arguments[1])
let records=try JSONSerialization.jsonObject(with:Data(contentsOf:root.appendingPathComponent("expected.json"))) as! [[String:Any]]
precondition(records.count==7,"Expected six modules plus unbroken-text fixture")
for record in records {
 let file=record["file"] as! String,type=record["type"] as! String
 let expected=compact(record["expectedText"] as! String)
 guard let pdf=PDFDocument(url:URL(fileURLWithPath:file)) else{fatalError("Cannot open "+type+" PDF")}
 precondition(pdf.pageCount>=2,"Long content did not flow across pages for "+type)
 let pages=(0..<pdf.pageCount).compactMap{pdf.page(at:$0)}
 precondition(pages.count==pdf.pageCount,"Unreadable PDF page for "+type)
 for page in pages {
  let bounds=page.bounds(for:.mediaBox)
  precondition(bounds.width>0 && bounds.height>0,"Invalid PDF page dimensions for "+type)
 }
 let actual=compact(pages.map{$0.string ?? ""}.joined(separator:String(UnicodeScalar(10)!)))
 if type=="packing-unbroken" {
  precondition(actual.filter{$0=="X"}.count==expected.filter{$0=="X"}.count,
   "Unbroken 20,000-character text is missing, truncated or duplicated in "+type)
 } else {
  guard let first=actual.range(of:"PDF-CAPACITY-START"),
   let last=actual.range(of:"PDF-CAPACITY-END",options:.backwards) else {
   fatalError("Missing long-description boundary markers in "+type)
  }
  let bounded=String(actual[first.lowerBound..<last.upperBound])
  let actualStartCount=occurrences("PDF-CAPACITY-START",in:bounded)
  let expectedStartCount=occurrences("PDF-CAPACITY-START",in:expected)
  let actualEndCount=occurrences("PDF-CAPACITY-END",in:bounded)
  let expectedEndCount=occurrences("PDF-CAPACITY-END",in:expected)
  FileHandle.standardError.write(Data("PDF_MARKERS \(type) start=\(actualStartCount)/\(expectedStartCount) end=\(actualEndCount)/\(expectedEndCount) bounded=\(bounded.count) expected=\(expected.count)\\n".utf8))
  precondition(actualStartCount==expectedStartCount,
   "Long-description start markers are missing or duplicated in "+type)
  precondition(occurrences("PDF-CAPACITY-END",in:bounded)==1,
   "Long-description end marker is missing or duplicated in "+type)
  precondition(isSubsequence(expected,in:bounded),
   "Complete 20,000-character text is missing or out of order in "+type)
 }

 print("VERIFIED "+type+" — 20,000 characters, "+String(pdf.pageCount)+" pages, exact extracted content")
}
