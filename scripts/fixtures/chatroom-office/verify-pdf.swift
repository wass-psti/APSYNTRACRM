import Foundation
import PDFKit
let args = CommandLine.arguments
guard args.count >= 4, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])), doc.pageCount == Int(args[2]) else {
    print("PDF_PAGE_COUNT_OR_PARSE_FAILED \(args.count > 1 ? args[1] : "")")
    exit(1)
}
let pages = (0..<doc.pageCount).map { doc.page(at: $0)?.string ?? "" }
for marker in args.dropFirst(3) {
    guard pages.contains(where: { $0.contains(marker) }) else { print("MISSING_MARKER \(marker)"); exit(1) }
}
print("PDF_PASS \(URL(fileURLWithPath: args[1]).lastPathComponent) pages=\(doc.pageCount) markers=\(args.count - 3)")
