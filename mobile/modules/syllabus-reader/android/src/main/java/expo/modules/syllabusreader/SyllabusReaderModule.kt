package expo.modules.syllabusreader

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class SyllabusReaderModule : Module() {
  private val reader = PdfReader()

  override fun definition() = ModuleDefinition {
    Name("SyllabusReader")
    AsyncFunction("open") { job: String, uri: String -> reader.open(job, uri) }
    AsyncFunction("readPage") { job: String, page: Int, method: String -> reader.readPage(job, page, method) }
    AsyncFunction("close") { job: String -> reader.close(job) }
    OnDestroy {
      // Do not block the UI waiting for an in-flight OCR request during context teardown.
      val cleanup = Executors.newSingleThreadExecutor()
      cleanup.execute { try { reader.closeAll() } finally { cleanup.shutdown() } }
    }
  }
}
