import Foundation
import PDFKit
import Vision

// Confined to the module's serial worker queue. No UIKit views or document bytes cross the bridge.
final class PdfReader {
  private var documents: [String: PDFDocument] = [:]

  func open(_ job: String, _ uri: String) throws -> [String: Any] {
    guard let url = URL(string: uri), url.isFileURL else { throw failure("MISSING") }
    guard FileManager.default.fileExists(atPath: url.path) else { throw failure("MISSING") }
    let bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    guard bytes > 0 else { throw failure("EMPTY") }
    guard bytes <= 25 * 1024 * 1024 else { throw failure("TOO_LARGE") }
    guard let document = PDFDocument(url: url) else { throw failure("MALFORMED") }
    guard !document.isLocked else { throw failure("PASSWORD_REQUIRED") }
    guard document.pageCount > 0 else { throw failure("MALFORMED") }
    guard document.pageCount <= 100 else { throw failure("TOO_MANY_PAGES") }
    documents[job] = document
    return ["pageCount": document.pageCount]
  }

  func close(_ job: String) { documents.removeValue(forKey: job) }
  func closeAll() { documents.removeAll() }

  func readPage(_ job: String, _ number: Int, _ method: String) throws -> [String: Any] {
    try autoreleasepool {
      guard let page = documents[job]?.page(at: number - 1), let cgPage = page.pageRef else {
        throw failure("READ_FAILED")
      }
      let crop = cgPage.getBoxRect(.cropBox)
      let rotated = ((page.rotation % 360) + 360) % 360
      let size = rotated == 90 || rotated == 270
        ? CGSize(width: crop.height, height: crop.width) : crop.size
      guard size.width > 0, size.height > 0, size.width.isFinite, size.height.isFinite else {
        throw failure("READ_FAILED")
      }
      let display = CGRect(origin: .zero, size: size)
      let transform = cgPage.getDrawingTransform(.cropBox, rect: display, rotate: 0, preserveAspectRatio: false)
      var spans: [[String: Any]] = []
      var text = ""
      if method == "embedded" {
        text = page.string ?? ""
        guard text.utf16.count <= 200_000 else { throw failure("READ_FAILED") }
        let source = text as NSString
        source.enumerateSubstrings(in: NSRange(location: 0, length: source.length), options: .byWords) {
          substring, range, _, _ in
          guard let value = substring, let selection = page.selection(for: range) else { return }
          let rect = selection.bounds(for: page).applying(transform).intersection(display)
          guard !rect.isNull, !rect.isEmpty else { return }
          spans.append(self.span(value, rect, size, spans.count, nil))
        }
      } else if method == "ocr" {
        // Render up to the cap, including upscaling ordinary 72 dpi PDF pages.
        let scale = 2048 / max(size.width, size.height)
        let width = max(1, Int((size.width * scale).rounded(.down)))
        let height = max(1, Int((size.height * scale).rounded(.down)))
        guard let context = CGContext(data: nil, width: width, height: height,
          bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw failure("READ_FAILED") }
        context.setFillColor(CGColor(gray: 1, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        context.concatenate(cgPage.getDrawingTransform(.cropBox,
          rect: CGRect(x: 0, y: 0, width: width, height: height), rotate: 0, preserveAspectRatio: false))
        context.drawPDFPage(cgPage)
        guard let image = context.makeImage() else { throw failure("READ_FAILED") }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["en-US"]
        request.usesLanguageCorrection = false
        try VNImageRequestHandler(cgImage: image, orientation: .up).perform([request])
        for observation in request.results ?? [] {
          guard let candidate = observation.topCandidates(1).first else { continue }
          let box = observation.boundingBox
          let rect = CGRect(x: box.minX * size.width, y: box.minY * size.height,
            width: box.width * size.width, height: box.height * size.height)
          spans.append(span(candidate.string, rect, size, spans.count, Double(candidate.confidence)))
        }
        text = spans.compactMap { $0["text"] as? String }.joined(separator: "\n")
      } else { throw failure("READ_FAILED") }
      return ["page": number, "width": size.width, "height": size.height, "text": text,
        "spans": spans, "method": method,
        "status": text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "empty" : "readable",
        "warnings": [], "elapsedMs": 0]
    }
  }

  private func span(_ text: String, _ rect: CGRect, _ size: CGSize, _ order: Int, _ confidence: Double?) -> [String: Any] {
    return ["text": text, "order": order, "confidence": confidence.map { $0 as Any } ?? NSNull(),
      "bounds": ["x": max(0, rect.minX / size.width), "y": max(0, 1 - rect.maxY / size.height),
        "width": min(1, rect.width / size.width), "height": min(1, rect.height / size.height)]]
  }

  private func failure(_ code: String) -> NSError {
    NSError(domain: "SyllabusReader", code: 1, userInfo: [NSLocalizedDescriptionKey: "\(code): PDF reader failed"])
  }
}
