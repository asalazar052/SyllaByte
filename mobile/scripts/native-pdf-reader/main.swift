// macOS native smoke test of the same PDFKit/Vision engine used by the iOS module.
// Compile with PdfReader.swift, then pass an output directory. Fixtures are synthetic.
import Foundation
import CoreGraphics
import CoreText
import PDFKit

let directory = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/syllabyte-pdf-fixtures")
try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
let media = CGRect(x: 0, y: 0, width: 612, height: 792)
let phrases = ["CS 240 Data Structures", "Fall 2026 - Professor Alex Morgan", "Midterm exam October 16 at 10:00 AM"]
func drawText(_ context: CGContext, _ text: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat = 18) {
  let attributes: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName("Helvetica" as CFString, size, nil),
    NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(gray: 0, alpha: 1)
  ]
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
  context.textPosition = CGPoint(x: x, y: y)
  CTLineDraw(line, context)
}
func makePdf(_ name: String, pages: Int = 1, scan: Bool = false, layout: Bool = false) throws -> URL {
  let url = directory.appendingPathComponent(name + ".pdf")
  var box = media
  guard let context = CGContext(url as CFURL, mediaBox: &box, nil) else { fatalError("PDF context") }
  for _ in 0..<pages {
    context.beginPDFPage(nil)
    if scan {
      let image = CGContext(data: nil, width: 1224, height: 1584, bitsPerComponent: 8, bytesPerRow: 1224 * 4,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
      image.setFillColor(CGColor(gray: 1, alpha: 1)); image.fill(CGRect(x: 0, y: 0, width: 1224, height: 1584))
      image.scaleBy(x: 2, y: 2)
      for (index, phrase) in phrases.enumerated() { drawText(image, phrase, 50, 700 - CGFloat(index) * 36) }
      context.draw(image.makeImage()!, in: media)
    } else if layout {
      drawText(context, "Course details", 50, 720)
      drawText(context, "Required materials", 330, 720)
      drawText(context, "CS 240 Data Structures", 50, 680, 14)
      drawText(context, "Algorithms textbook", 330, 680, 14)
      drawText(context, "Date", 50, 560); drawText(context, "Event", 250, 560)
      drawText(context, "October 16", 50, 520); drawText(context, "Midterm exam", 250, 520)
    } else {
      for (index, phrase) in phrases.enumerated() { drawText(context, phrase, 50, 700 - CGFloat(index) * 36) }
    }
    context.endPDFPage()
  }
  context.closePDF()
  return url
}
let embedded = try makePdf("embedded")
let scan = try makePdf("scan", scan: true)
let layout = try makePdf("columns-table", layout: true)
let rotated = PDFDocument(url: embedded)!
rotated.page(at: 0)!.rotation = 90
rotated.page(at: 0)!.setBounds(CGRect(x: 25, y: 25, width: 562, height: 742), for: .cropBox)
let rotatedUrl = directory.appendingPathComponent("rotated-cropped.pdf")
assert(rotated.write(to: rotatedUrl))
// A real empty page, not a zero-page document.
let blankUrl = directory.appendingPathComponent("blank.pdf")
var box = media
let blankContext = CGContext(blankUrl as CFURL, mediaBox: &box, nil)!
blankContext.beginPDFPage(nil); blankContext.endPDFPage(); blankContext.closePDF()
let mixed = PDFDocument()
mixed.insert(PDFDocument(url: embedded)!.page(at: 0)!, at: 0)
mixed.insert(PDFDocument(url: scan)!.page(at: 0)!, at: 1)
mixed.insert(PDFDocument(url: blankUrl)!.page(at: 0)!, at: 2)
let mixedUrl = directory.appendingPathComponent("mixed.pdf")
assert(mixed.write(to: mixedUrl))
let locked = PDFDocument(url: embedded)!
let lockedUrl = directory.appendingPathComponent("password.pdf")
assert(locked.write(to: lockedUrl, withOptions: [.userPasswordOption: "syllabyte-test", .ownerPasswordOption: "owner-test"]))
let malformed = directory.appendingPathComponent("malformed.pdf")
try Data("%PDF-1.7\nnot a document".utf8).write(to: malformed)
let empty = directory.appendingPathComponent("empty.pdf")
try Data().write(to: empty)
let many = try makePdf("too-many-pages", pages: 101)
let tenText = try makePdf("benchmark-text", pages: 10)
let tenScan = try makePdf("benchmark-scan", pages: 10, scan: true)

let reader = PdfReader()
func open(_ url: URL) throws -> Int {
  reader.close("test")
  return try reader.open("test", url.absoluteString)["pageCount"] as! Int
}
func inspect(_ number: Int, _ method: String) throws -> [String: Any] {
  let result = try reader.readPage("test", number, method)
  for span in result["spans"] as! [[String: Any]] {
    let bounds = span["bounds"] as! [String: CGFloat]
    for value in bounds.values { assert(value.isFinite && value >= 0 && value <= 1) }
    assert(bounds["x"]! + bounds["width"]! <= 1.0001)
    assert(bounds["y"]! + bounds["height"]! <= 1.0001)
  }
  return result
}
let embeddedCount = try open(embedded)
assert(embeddedCount == 1)
let result = try inspect(1, "embedded")
for phrase in phrases { assert((result["text"] as! String).contains(phrase)) }
let embeddedSpans = result["spans"] as! [[String: Any]]
assert(!embeddedSpans.isEmpty)
let firstBounds = embeddedSpans[0]["bounds"] as! [String: CGFloat]
assert(abs(firstBounds["x"]! - 50 / 612) < 0.01)
assert(firstBounds["y"]! < 0.2)
assert(embeddedSpans[0]["confidence"] is NSNull)
_ = try open(scan)
let scanLayer = try inspect(1, "embedded")["text"] as! String
assert(scanLayer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
let recognized = try inspect(1, "ocr")["text"] as! String
for phrase in ["CS 240", "Data Structures", "October 16"] { assert(recognized.contains(phrase), "OCR missing \(phrase): \(recognized)") }
_ = try open(rotatedUrl)
let rotatedPage = try inspect(1, "embedded")
assert(rotatedPage["width"] as! CGFloat == 742)
assert(rotatedPage["height"] as! CGFloat == 562)
let rotatedBounds = (rotatedPage["spans"] as! [[String: Any]])[0]["bounds"] as! [String: CGFloat]
assert(rotatedBounds["x"]! > 0.85 && rotatedBounds["y"]! < 0.1)
_ = try open(layout); _ = try inspect(1, "embedded")
let mixedCount = try open(mixedUrl)
assert(mixedCount == 3)
let emptyStatus = try inspect(3, "ocr")["status"] as! String
assert(emptyStatus == "empty")
for (url, code) in [(lockedUrl, "PASSWORD_REQUIRED"), (malformed, "MALFORMED"), (empty, "EMPTY"), (many, "TOO_MANY_PAGES")] {
  do { _ = try open(url); fatalError("Expected \(code)") }
  catch { assert(error.localizedDescription.contains(code), "\(code): \(error)") }
}
for (url, method) in [(tenText, "embedded"), (tenScan, "ocr")] {
  let start = Date()
  let count = try open(url)
  for page in 1...count { _ = try inspect(page, method) }
  print("BENCHMARK \(method): \(count) pages in \(Date().timeIntervalSince(start)) seconds (macOS; not a phone benchmark)")
}
reader.closeAll()
print("PASS: native PDFKit/Vision embedded text, OCR phrases, coordinates, rotation/crop, mixed pages, errors and repeated reads")
