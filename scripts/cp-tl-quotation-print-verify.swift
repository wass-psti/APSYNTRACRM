import Foundation
import PDFKit

// PDFKit can insert line breaks within a single printed word (e.g.
// "TER\nMSENDTOKEN"). Ignore extraction whitespace, not characters, and
// match within each page so a missing token cannot be assembled across pages.
func compact(_ value: String) -> String {
 value.components(separatedBy: .whitespacesAndNewlines).joined()
}
func occurrences(_ token: String, in pageTexts: [String]) -> Int {
 let marker=compact(token)
 precondition(!marker.isEmpty,"Empty expected marker")
 return pageTexts.reduce(0){$0+compact($1).components(separatedBy:marker).count-1}
}
// Negative and positive controls protect the original exact-content assertions.
precondition(occurrences("TERMSENDTOKEN",in:["TER\nMSENDTOKEN"])==1)
precondition(occurrences("TERMSENDTOKEN",in:["TER\nMSEND","TOKEN"])==0)
precondition(occurrences("TERMSENDTOKEN",in:["TERMSENDTOKE"])==0)
precondition(occurrences("TERMSENDTOKEN",in:["TERMSENDTOKEN","TER\nMSENDTOKEN"])==2)
precondition(occurrences("ITEMTOKEN001",in:["ITEMTOKEN010"])==0)
precondition(occurrences("WORKFLOW APPROVED",in:["WORKFLOW APPR\nOVED"])==1)

let root=URL(fileURLWithPath:CommandLine.arguments[1])
let records=try JSONSerialization.jsonObject(with:Data(contentsOf:root.appendingPathComponent("expected.json"))) as! [[String:Any]]
for record in records {
 let file=record["file"] as! String
 let count=record["count"] as! Int
 let doc=PDFDocument(url:URL(fileURLWithPath:file))!
 let pages=(0..<doc.pageCount).map{doc.page(at:$0)!}
 for page in pages {
  let b=page.bounds(for:.mediaBox)
  precondition(abs(b.width-612)<1 && abs(b.height-792)<1,"Unexpected paper size")
 }
 let pageTexts=pages.map{$0.string ?? ""}
 func require(_ condition: Bool,_ message: String) {
  if !condition {
   // All generated files contain synthetic fixtures only.
   FileHandle.standardError.write(Data(("PDF diagnostic: \(record["profile"]!) rows=\(count) pages=\(doc.pageCount)\n"+pageTexts.enumerated().map{"Page \($0.offset+1):\n"+$0.element}.joined(separator:"\n")+"\n").utf8))
  }
  precondition(condition,message)
 }
 for i in 1...count {
  let token=String(format:"ITEMTOKEN%03d",i)
  require(occurrences(token,in:pageTexts)==1,"Missing or duplicated "+token)
 }
 for token in record["notes"] as! [String] {
  require(occurrences(token,in:pageTexts)==1,"Missing or duplicated "+token)
 }
 for token in [record["total"] as! String,"Accepted by: (Client)","Synthetic creator","APPROVED"] {
  require(occurrences(token,in:pageTexts)>0,"Missing printed "+token)
 }
 require(occurrences("TERMSENDTOKEN",in:pageTexts)==1,"Missing or duplicated printed TERMSENDTOKEN")
 for token in ["WORKFLOW APPROVED","PDF NOT ISSUED","Approved revision"] {
  require(occurrences(token,in:pageTexts)==0,"Unexpected approval banner subtitle: "+token)
 }
 if count>=26 {require(doc.pageCount>=2 && pageTexts.filter{occurrences("MATERIAL DESCRIPTION",in:[$0])>0}.count>=2,"Missing repeated table headings")}
 print("VERIFIED \(record["profile"]!) rows=\(count) pages=\(doc.pageCount) total=\(record["total"]!) all printed tokens intact")
}
