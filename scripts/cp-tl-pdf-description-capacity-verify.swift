import Foundation
import PDFKit
func compact(_ value:String)->String {
 value.components(separatedBy:.whitespacesAndNewlines).joined()
}
func occurrences(_ token:String,in text:String)->Int {
 guard !token.isEmpty else{return 0}
 return text.components(separatedBy:token).count-1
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
 if occurrences(expected,in:actual) != 1 {
  let expectedChars=Array(expected),actualChars=Array(actual)
  var commonPrefix=0
  while commonPrefix<min(expectedChars.count,actualChars.count) &&
   expectedChars[commonPrefix]==actualChars[commonPrefix] { commonPrefix+=1 }
  let diagnostic="PDF_DIAGNOSTIC \(type) expected=\(expectedChars.count) extracted=\(actualChars.count) pages=\(pdf.pageCount) commonPrefix=\(commonPrefix)\\nPDF_ACTUAL_PREFIX "+String(actual.prefix(240))+"\\nPDF_ACTUAL_SUFFIX "+String(actual.suffix(240))+"\\nPDF_EXPECTED_AT_MISMATCH "+String(expected.dropFirst(commonPrefix).prefix(240))+"\\n"
  FileHandle.standardError.write(Data(diagnostic.utf8))
  FileHandle.standardError.synchronizeFile()
 }
 precondition(occurrences(expected,in:actual)==1,
  "Complete 20,000-character content missing, truncated or duplicated in "+type)
 if type != "packing-unbroken" {
  precondition(actual.contains("PDF-CAPACITY-START") && actual.contains("PDF-CAPACITY-END"),
   "Missing boundary markers in "+type)
 }
 print("VERIFIED "+type+" — 20,000 characters, "+String(pdf.pageCount)+" pages, exact extracted content")
}
