package expo.modules.syllabusreader

import android.net.Uri
import android.os.Debug
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

@RunWith(AndroidJUnit4::class)
class PdfReaderTest {
  private val reader = PdfReader()
  private val context = InstrumentationRegistry.getInstrumentation().context
  private val copies = mutableListOf<File>()

  private fun fixture(name: String): File {
    val file = File(context.cacheDir, name)
    context.assets.open(name).use { input -> file.outputStream().use { input.copyTo(it) } }
    copies.add(file)
    return file
  }
  private fun open(name: String): Int {
    reader.close("test")
    return reader.open("test", Uri.fromFile(fixture(name)).toString())["pageCount"]!!
  }
  @Suppress("UNCHECKED_CAST")
  private fun read(number: Int, method: String): Map<String, Any> {
    val result = reader.readPage("test", number, method)
    for (span in result["spans"] as List<Map<String, Any?>>) {
      val bounds = span["bounds"] as Map<String, Double>
      assertTrue(bounds.values.all { it.isFinite() && it >= 0 && it <= 1 })
      assertTrue(bounds.getValue("x") + bounds.getValue("width") <= 1.0001)
      assertTrue(bounds.getValue("y") + bounds.getValue("height") <= 1.0001)
    }
    return result
  }
  @After fun cleanup() { reader.closeAll(); copies.forEach { it.delete() } }

  @Test fun embeddedAndMixedPages() {
    assertEquals(1, open("embedded.pdf"))
    val result = read(1, "embedded")
    val text = result["text"] as String
    for (phrase in listOf("CS 240", "Data Structures", "October 16")) assertTrue(text.contains(phrase))
    @Suppress("UNCHECKED_CAST")
    val spans = result["spans"] as List<Map<String, Any?>>
    assertTrue(spans.isNotEmpty())
    @Suppress("UNCHECKED_CAST")
    val firstBounds = spans[0]["bounds"] as Map<String, Double>
    assertEquals(50.0 / 612, firstBounds.getValue("x"), 0.01)
    assertTrue(firstBounds.getValue("y") < 0.2)
    assertNull(spans[0]["confidence"])
    assertEquals(3, open("mixed.pdf"))
    assertTrue((read(2, "embedded")["text"] as String).isBlank())
    assertEquals("empty", read(3, "ocr")["status"])
  }
  @Test fun bundledOcrAndCoordinates() {
    open("scan.pdf")
    assertTrue((read(1, "embedded")["text"] as String).isBlank())
    val text = read(1, "ocr")["text"] as String
    for (phrase in listOf("CS 240", "Data Structures", "October 16")) assertTrue("Missing $phrase", text.contains(phrase))
    open("rotated-cropped.pdf")
    val rotated = read(1, "embedded")
    assertEquals(742.0, rotated["width"])
    assertEquals(562.0, rotated["height"])
    @Suppress("UNCHECKED_CAST")
    val rotatedSpans = rotated["spans"] as List<Map<String, Any?>>
    @Suppress("UNCHECKED_CAST")
    val rotatedBounds = rotatedSpans.first { it["text"] == "CS" }["bounds"] as Map<String, Double>
    assertTrue("Rotated CS span: $rotatedBounds", rotatedBounds.getValue("x") > 0.85 && rotatedBounds.getValue("y") < 0.1)
    open("columns-table.pdf"); read(1, "embedded")
  }
  @Test fun inputErrorsAndLimits() {
    for ((name, code) in listOf("password.pdf" to "PASSWORD_REQUIRED", "malformed.pdf" to "MALFORMED",
      "empty.pdf" to "EMPTY", "too-many-pages.pdf" to "TOO_MANY_PAGES")) {
      try { open(name); fail("Expected $code") }
      catch (error: IllegalStateException) { assertTrue(error.message.orEmpty().contains(code)) }
    }
    val large = File(context.cacheDir, "large.pdf")
    copies.add(large)
    java.io.RandomAccessFile(large, "rw").use { it.setLength(25L * 1024 * 1024 + 1) }
    try { reader.open("test", Uri.fromFile(large).toString()); fail("Expected TOO_LARGE") }
    catch (error: IllegalStateException) { assertTrue(error.message.orEmpty().contains("TOO_LARGE")) }
  }
  @Test fun benchmarkRepeatedReads() {
    for ((name, method) in listOf("benchmark-text.pdf" to "embedded", "benchmark-scan.pdf" to "ocr")) {
      val start = System.nanoTime()
      val count = open(name)
      for (page in 1..count) read(page, method)
      val memory = Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }
      Log.i("SyllabusReaderBenchmark", "$method: $count pages, ${(System.nanoTime() - start) / 1_000_000} ms, current PSS ${memory.totalPss} KiB; emulator, not a physical-phone benchmark")
    }
  }
}
