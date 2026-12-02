package io.github.openrocketmcp.app;

import java.awt.Frame;
import java.awt.Image;
import java.awt.Rectangle;
import java.awt.Toolkit;
import java.awt.datatransfer.DataFlavor;
import java.awt.datatransfer.Transferable;
import java.awt.datatransfer.UnsupportedFlavorException;
import java.awt.image.BufferedImage;
import java.awt.image.MultiResolutionImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import javax.imageio.ImageIO;
import javax.swing.SwingUtilities;

import info.openrocket.core.file.GeneralRocketSaver;
import io.github.openrocketmcp.mcp.Log;
import io.github.openrocketmcp.mcp.ToolException;
import io.github.openrocketmcp.or.Designs;

/**
 * What a report to GitHub carries besides its text. A link to GitHub's issue form can fill in words but not files, so
 * the pictures and the design are saved where the user can find them (the Downloads folder), and the first picture is
 * put on the clipboard to paste into the issue.
 */
final class Reports {
	private Reports() {
	}

	/** Largest picture the page may hand over (a screenshot of a large screen at twice the pixels is a few MB). */
	static final int LIMIT = 25 * 1024 * 1024;

	/**
	 * A picture of the app's window as it is now (the page, without the window's title bar), at the screen's own pixels;
	 * null with the reason when there is no window (the interface in a browser) or the system does not allow it.
	 */
	static Map<String, Object> screenshot() {
		Map<String, Object> out = new LinkedHashMap<>();
		Frame f = AppWindow.owner();
		if (f == null || java.awt.GraphicsEnvironment.isHeadless()) {
			out.put("png", null);
			out.put("why", "Only the app's own window can take a picture of itself: add a picture file instead.");
			return out;
		}
		try {
			Rectangle[] r = new Rectangle[1];
			SwingUtilities.invokeAndWait(() -> {
				java.awt.Container c = ((javax.swing.JFrame) f).getContentPane();
				java.awt.Point p = c.getLocationOnScreen();
				r[0] = new Rectangle(p.x, p.y, c.getWidth(), c.getHeight());
			});
			java.awt.Robot robot = new java.awt.Robot(f.getGraphicsConfiguration().getDevice());
			MultiResolutionImage shot = robot.createMultiResolutionScreenCapture(r[0]);
			Image best = null;
			for (Image v : shot.getResolutionVariants()) {
				if (best == null || v.getWidth(null) > best.getWidth(null)) {
					best = v;
				}
			}
			BufferedImage img = toBuffered(best);
			ByteArrayOutputStream png = new ByteArrayOutputStream();
			ImageIO.write(img, "png", png);
			out.put("png", Base64.getEncoder().encodeToString(png.toByteArray()));
			out.put("width", img.getWidth());
			out.put("height", img.getHeight());
		} catch (Exception | LinkageError e) {
			Log.info("Could not take a picture of the window: " + e);
			out.put("png", null);
			out.put("why", "The system did not allow a picture of the window" + (MacDesktop.isMac()
					? " (System Settings > Privacy & Security > Screen Recording, then reopen RocketMaxxing)" : "")
					+ ". Add a picture file instead.");
		}
		return out;
	}

	private static BufferedImage toBuffered(Image i) {
		if (i instanceof BufferedImage b) {
			return b;
		}
		BufferedImage b = new BufferedImage(i.getWidth(null), i.getHeight(null), BufferedImage.TYPE_INT_RGB);
		b.getGraphics().drawImage(i, 0, 0, null);
		return b;
	}

	/** One picture for the report: taken (base64 PNG) or a file the user chose. */
	record Picture(String name, String base64, Path path) {
	}

	/**
	 * Saves the report's pictures and, when asked, a copy of the design (zipped: GitHub does not take .ork files) in
	 * {@code folder}, and puts the first picture on the clipboard. The design is written as it is now, unsaved edits
	 * included, without changing where it is saved.
	 */
	static Map<String, Object> files(Path folder, List<Picture> pictures, Designs.Design design) throws IOException {
		String stamp = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH.mm", Locale.ROOT));
		List<String> saved = new ArrayList<>();
		BufferedImage first = null;
		for (Picture p : pictures) {
			byte[] bytes;
			String name;
			if (p.base64() != null) {
				try {
					bytes = Base64.getDecoder().decode(p.base64());
				} catch (IllegalArgumentException e) {
					throw new ToolException("The picture did not arrive whole (not valid base64).");
				}
				name = (p.name() == null || p.name().isBlank() ? "RocketMaxxing screenshot " + stamp : p.name()) + ".png";
			} else {
				Path src = p.path().toAbsolutePath().normalize();
				if (!Files.isRegularFile(src) || !src.getFileName().toString().toLowerCase(Locale.ROOT).matches(".*\\.(png|jpe?g|gif)$")) {
					throw new ToolException("A picture for the report is a .png, .jpg or .gif file: " + src.getFileName());
				}
				bytes = Files.readAllBytes(src);
				name = null; // already a file the user can drag in
				saved.add(src.toString());
			}
			if (bytes.length == 0 || bytes.length > LIMIT) {
				throw new ToolException(bytes.length == 0 ? "A picture is empty." : "A picture is too large for a report (over 25 MB).");
			}
			if (name != null) {
				Path to = Downloads.freePath(folder, name);
				Files.write(to, bytes);
				saved.add(to.toString());
			}
			if (first == null) {
				first = ImageIO.read(new ByteArrayInputStream(bytes));
			}
		}
		Map<String, Object> out = new LinkedHashMap<>();
		if (design != null) {
			out.put("design", zipDesign(folder, design, stamp).toString());
		}
		out.put("pictures", saved);
		out.put("folder", folder.toString());
		out.put("folderName", folder.getFileName() == null ? folder.toString() : folder.getFileName().toString());
		out.put("copied", first != null && copy(first));
		return out;
	}

	private static Path zipDesign(Path folder, Designs.Design d, String stamp) throws IOException {
		String base = d.name() == null || d.name().isBlank() ? "design" : d.name();
		Path tmp = Files.createTempFile("rocketmaxxing-report-", ".ork");
		boolean saved = d.doc.isSaved();
		java.io.File file = d.doc.getFile();
		try {
			new GeneralRocketSaver().save(tmp.toFile(), d.doc);
			Path zip = Downloads.freePath(folder, base + " for the report " + stamp + ".zip");
			try (ZipOutputStream z = new ZipOutputStream(Files.newOutputStream(zip))) {
				z.putNextEntry(new ZipEntry(base.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", " ").strip() + ".ork"));
				Files.copy(tmp, z);
				z.closeEntry();
			}
			return zip;
		} catch (IOException e) {
			throw e;
		} catch (Exception e) {
			throw new ToolException("Could not write a copy of the design for the report: " + e.getMessage(), e);
		} finally {
			// Writing a copy must not change the design's own file or whether it has unsaved edits.
			d.doc.setFile(file);
			d.doc.setSaved(saved);
			Files.deleteIfExists(tmp);
		}
	}

	/** Puts a picture on the system's clipboard, to paste into the issue; false when there is no clipboard. */
	private static boolean copy(BufferedImage img) {
		if (img == null || java.awt.GraphicsEnvironment.isHeadless()) {
			return false;
		}
		try {
			Toolkit.getDefaultToolkit().getSystemClipboard().setContents(new Transferable() {
				@Override
				public DataFlavor[] getTransferDataFlavors() {
					return new DataFlavor[] { DataFlavor.imageFlavor };
				}

				@Override
				public boolean isDataFlavorSupported(DataFlavor f) {
					return DataFlavor.imageFlavor.equals(f);
				}

				@Override
				public Object getTransferData(DataFlavor f) throws UnsupportedFlavorException {
					if (!isDataFlavorSupported(f)) {
						throw new UnsupportedFlavorException(f);
					}
					return img;
				}
			}, null);
			return true;
		} catch (IllegalStateException | LinkageError e) {
			return false;
		}
	}
}
