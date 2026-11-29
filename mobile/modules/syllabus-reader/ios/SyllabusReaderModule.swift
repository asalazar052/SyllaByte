import ExpoModulesCore

public final class SyllabusReaderModule: Module {
  private let worker = DispatchQueue(label: "syllabyte.pdf-reader", qos: .userInitiated)
  private let reader = PdfReader()

  public func definition() -> ModuleDefinition {
    Name("SyllabusReader")
    AsyncFunction("open") { (job: String, uri: String) in
      try self.reader.open(job, uri)
    }.runOnQueue(worker)
    AsyncFunction("readPage") { (job: String, page: Int, method: String) in
      try self.reader.readPage(job, page, method)
    }.runOnQueue(worker)
    AsyncFunction("close") { (job: String) in
      self.reader.close(job)
    }.runOnQueue(worker)
    OnDestroy {
      self.worker.async { self.reader.closeAll() }
    }
  }
}
