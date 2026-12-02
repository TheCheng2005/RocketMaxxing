package io.github.openrocketmcp.app;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipFile;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import info.openrocket.core.rocketcomponent.BodyTube;
import info.openrocket.core.rocketcomponent.RocketComponent;
import io.github.openrocketmcp.mcp.ToolException;
import io.github.openrocketmcp.or.Designs;

/** What a report to GitHub carries besides its words: pictures and a zipped copy of the design, saved to hand in. */
class ReportsTest {

	@Test
	void picturesAndTheDesignAreSavedWithoutTouchingTheDesignsOwnFile(@TempDir Path tmp) throws Exception {
		BufferedImage img = new BufferedImage(40, 20, BufferedImage.TYPE_INT_RGB);
		ByteArrayOutputStream png = new ByteArrayOutputStream();
		ImageIO.write(img, "png", png);
		Path photo = tmp.resolve("flight.jpg");
		ImageIO.write(img, "jpg", photo.toFile());

		Designs ds = new Designs();
		Path own = ds.save(ds.openExample("Dual parachute"), tmp.resolve("own.ork"));
		Designs.Design d = ds.open(own);
		for (RocketComponent c : d.doc.getRocket()) {
			if (c instanceof BodyTube b) {
				b.setLength(b.getLength() + 0.1); // an unsaved edit: the copy has it, the file does not
				break;
			}
		}
		long before = Files.size(own);
		Path out = Files.createDirectory(tmp.resolve("Downloads"));

		Map<String, Object> r = Reports.files(out, List.of(new Reports.Picture("", Base64.getEncoder().encodeToString(png.toByteArray()), null),
				new Reports.Picture(null, null, photo)), d);
		@SuppressWarnings("unchecked")
		List<String> pics = (List<String>) r.get("pictures");
		assertEquals(2, pics.size());
		assertTrue(Path.of(pics.get(0)).getFileName().toString().startsWith("RocketMaxxing screenshot"), pics.get(0));
		assertTrue(Files.size(Path.of(pics.get(0))) > 0);
		assertEquals(photo.toString(), pics.get(1), "a picture file is handed in as it is");
		assertFalse((Boolean) r.get("copied"), "no clipboard in the tests");

		Path zip = Path.of((String) r.get("design"));
		assertTrue(zip.getFileName().toString().endsWith(".zip"));
		try (ZipFile z = new ZipFile(zip.toFile())) {
			assertEquals(1, z.size());
			assertTrue(z.entries().nextElement().getName().endsWith(".ork"));
		}
		assertEquals(own.toFile(), d.doc.getFile(), "the design is still tied to its own file");
		assertFalse(d.doc.isSaved(), "and still has its unsaved edit");
		assertEquals(before, Files.size(own), "its file is untouched");
	}

	@Test
	void onlyPicturesGo(@TempDir Path tmp) throws Exception {
		Path txt = Files.writeString(tmp.resolve("notes.txt"), "hello");
		assertThrows(ToolException.class, () -> Reports.files(tmp, List.of(new Reports.Picture(null, null, txt)), null));
		assertThrows(ToolException.class, () -> Reports.files(tmp, List.of(new Reports.Picture("", "not base64!", null)), null));
	}

	@Test
	void noWindowNoScreenshot() {
		assertNull(Reports.screenshot().get("png"), "without the app's window there is nothing to take");
	}
}
