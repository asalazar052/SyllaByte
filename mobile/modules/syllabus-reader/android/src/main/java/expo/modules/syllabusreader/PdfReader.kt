package expo.modules.syllabusreader

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import io.legere.pdfiumandroid.PdfDocument
import io.legere.pdfiumandroid.PdfiumCore
import java.io.File
import kotlin.math.max
import kotlin.math.min

internal class PdfReader {
  // Called on Expo's background queue; the lock also serializes destruction.
  private val lock = Any()
  private val documents = mutableMapOf<String, PdfDocument>()

  fun open(job: String, uri: String): Map<String, Int> = synchronized(lock) {
      val parsed = Uri.parse(uri)
      checkCode(parsed.scheme == "file", "MISSING")
      val file = File(parsed.path ?: "")
      checkCode(file.exists(), "MISSING")
      checkCode(file.length() > 0, "EMPTY")
      checkCode(file.length() <= 25L * 1024 * 1024, "TOO_LARGE")
      val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
      val document = try {
        PdfiumCore().newDocument(descriptor)
      } catch (error: Exception) {
        descriptor.close()
        // Pdfium exposes a dedicated exception for password failures.
        val password = error.javaClass.simpleName.contains("Password", ignoreCase = true)
        throw IllegalStateException("${if (password) "PASSWORD_REQUIRED" else "MALFORMED"}: Cannot open PDF")
      }
      try {
        checkCode(document.getPageCount() > 0, "MALFORMED")
        checkCode(document.getPageCount() <= 100, "TOO_MANY_PAGES")
        documents.put(job, document)?.close()
        mapOf("pageCount" to document.getPageCount())
      } catch (error: Exception) {
        document.close()
        throw error
      }
    }
  fun readPage(job: String, number: Int, method: String): Map<String, Any> = synchronized(lock) {
      val document = documents[job] ?: error("READ_FAILED: Document closed")
      checkCode(number in 1..document.getPageCount(), "READ_FAILED")
      document.openPage(number - 1).use { page ->
        val width = page.getPageWidthPoint().toDouble()
        val height = page.getPageHeightPoint().toDouble()
        checkCode(width > 0 && height > 0, "READ_FAILED")
        val spans = mutableListOf<Map<String, Any?>>()
        val text: String
        if (method == "embedded") {
          page.openTextPage().use { layer ->
            val count = layer.textPageCountChars()
            checkCode(count <= 200_000, "READ_FAILED")
            text = layer.textPageGetText(0, count) ?: ""
            var word = StringBuilder()
            var left = 1.0; var top = 1.0; var right = 0.0; var bottom = 0.0
            fun flush() {
              if (word.isNotEmpty() && right > left && bottom > top) {
                spans.add(span(word.toString(), spans.size, left, top, right - left, bottom - top, null))
              }
              word = StringBuilder(); left = 1.0; top = 1.0; right = 0.0; bottom = 0.0
            }
            for (index in 0 until count) {
              val character = layer.textPageGetUnicode(index)
              if (character.isWhitespace() || character == '\u0000') { flush(); continue }
              word.append(character)
              val box = layer.textPageGetCharBox(index) ?: continue
              // Let PDFium apply its crop/rotation transform into a top-left display rectangle.
              val points = listOf(
                page.mapPageCoordsToDevice(0, 0, 10000, 10000, 0, box.left.toDouble(), box.top.toDouble()),
                page.mapPageCoordsToDevice(0, 0, 10000, 10000, 0, box.right.toDouble(), box.bottom.toDouble())
              )
              left = min(left, points.minOf { it.x } / 10000.0).coerceIn(0.0, 1.0)
              top = min(top, points.minOf { it.y } / 10000.0).coerceIn(0.0, 1.0)
              right = max(right, points.maxOf { it.x } / 10000.0).coerceIn(0.0, 1.0)
              bottom = max(bottom, points.maxOf { it.y } / 10000.0).coerceIn(0.0, 1.0)
            }
            flush()
          }
        } else {
          checkCode(method == "ocr", "READ_FAILED")
          val scale = 2048.0 / max(width, height)
          val bitmap = Bitmap.createBitmap(max(1, (width * scale).toInt()), max(1, (height * scale).toInt()), Bitmap.Config.ARGB_8888)
          val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
          try {
            bitmap.eraseColor(Color.WHITE)
            page.renderPageBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, false)
            // Waiting is confined to the native worker, never the UI thread. Keep the bitmap alive until completion.
            val result = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)))
            for (block in result.textBlocks) for (line in block.lines) {
              val bounds = line.boundingBox ?: continue
              spans.add(span(line.text, spans.size,
                bounds.left.toDouble() / bitmap.width, bounds.top.toDouble() / bitmap.height,
                bounds.width().toDouble() / bitmap.width, bounds.height().toDouble() / bitmap.height,
                line.confidence?.toDouble()))
            }
            text = result.text
          } finally {
            recognizer.close()
            bitmap.recycle()
          }
        }
        mapOf("page" to number, "width" to width, "height" to height, "text" to text,
          "spans" to spans, "method" to method, "status" to if (text.isBlank()) "empty" else "readable",
          "warnings" to emptyList<String>(), "elapsedMs" to 0)
      }
    }
  fun close(job: String) = synchronized(lock) { documents.remove(job)?.close(); Unit }
  fun closeAll() = synchronized(lock) { documents.values.forEach { it.close() }; documents.clear() }

  private fun checkCode(condition: Boolean, code: String) {
    check(condition) { "$code: PDF reader failed" }
  }

  private fun span(text: String, order: Int, x: Double, y: Double, width: Double, height: Double, confidence: Double?): Map<String, Any?> {
    val left = x.coerceIn(0.0, 1.0)
    val top = y.coerceIn(0.0, 1.0)
    return mapOf("text" to text, "order" to order, "confidence" to confidence,
      "bounds" to mapOf("x" to left, "y" to top,
        "width" to width.coerceIn(0.0, 1.0 - left), "height" to height.coerceIn(0.0, 1.0 - top)))
  }
}
