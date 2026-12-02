package io.github.openrocketmcp.or;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.sun.net.httpserver.HttpServer;

import io.github.openrocketmcp.mcp.ToolException;

/** Downloaded forecasts are kept on disk, and plan the launch when Open-Meteo cannot be reached or its limit is used up. */
class SavedForecastTest {

	private HttpServer server;

	@AfterEach
	void stop() {
		System.clearProperty("openrocketmcp.forecastDir");
		System.clearProperty("openrocketmcp.ensembleUrl");
		if (server != null) {
			server.stop(0);
		}
	}

	@Test
	void aKeptForecastStandsInWhenTheLimitIsUsedUp(@TempDir Path tmp) throws Exception {
		AtomicBoolean limited = new AtomicBoolean(false);
		String body = LaunchPlanTest.ensemble(3, true).toString();
		server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/", x -> {
			byte[] b = (limited.get() ? "{\"error\":true,\"reason\":\"Daily API request limit exceeded. Please try again tomorrow.\"}" : body)
					.getBytes(StandardCharsets.UTF_8);
			x.sendResponseHeaders(limited.get() ? 429 : 200, b.length);
			x.getResponseBody().write(b);
			x.close();
		});
		server.start();
		System.setProperty("openrocketmcp.ensembleUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/v1/ensemble");
		System.setProperty("openrocketmcp.forecastDir", tmp.toString());

		LaunchPlan.Got got = LaunchPlan.fetchOrSaved(LaunchPlan.Model.ECMWF, 47.9701, -81.8501, "2027-08-21");
		assertFalse(got.fallback());
		List<LaunchPlan.Saved> kept = LaunchPlan.saved();
		assertEquals(1, kept.size(), "the download is kept");
		assertEquals("2027-08-21", kept.get(0).date());
		assertEquals(47.9701, kept.get(0).latitude(), 1e-4);

		limited.set(true);
		// A slightly different site (another address, so not the copy in memory): the kept forecast is used, and said so.
		LaunchPlan.Got back = LaunchPlan.fetchOrSaved(LaunchPlan.Model.ECMWF, 47.9801, -81.8401, "2027-08-21");
		assertTrue(back.fallback());
		assertTrue(back.source().contains("daily limit") || back.source().contains("limit exceeded"), back.source());
		assertTrue(back.source().contains("downloaded"), back.source());
		assertEquals(got.json(), back.json());

		// Another day, or a site far away, has nothing to fall back on: the plain message says so.
		ToolException e = assertThrows(ToolException.class,
				() -> LaunchPlan.fetchOrSaved(LaunchPlan.Model.ECMWF, 47.97, -81.85, "2027-08-22"));
		assertTrue(e.getMessage().contains("free daily limit"), e.getMessage());
		assertTrue(e.getMessage().contains("No forecast for this site and day was downloaded earlier"), e.getMessage());
		assertThrows(ToolException.class, () -> LaunchPlan.fetchOrSaved(LaunchPlan.Model.ECMWF, 45.0, -81.85, "2027-08-21"));
		assertThrows(ToolException.class, () -> LaunchPlan.fetchOrSaved(LaunchPlan.Model.GFS, 47.97, -81.85, "2027-08-21"));
	}
}
