package io.github.openrocketmcp.or;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.google.gson.JsonParser;

import info.openrocket.core.document.Simulation;
import io.github.openrocketmcp.standards.Standards;

/** The team's harness ratings and cameras, as the Standards page sets them. */
class TeamHardwareTest {
	@Test
	void theWeakestRatedHarnessPartIsCheckedAgainstTheOpeningLoad() throws Exception {
		Standards std = Standards.defaults().patched(JsonParser.parseString(
				"{\"recovery\": {\"harness\": {\"Shock cord\": {\"ratedLoad\": \"1500 lbf\"}, \"Quick links\": {\"ratedLoad\": \"100 N\"}}}}")
				.getAsJsonObject());
		Standards.Harness h = std.harness();
		assertEquals("Quick links", h.rated().get(0).getKey(), "weakest first");
		assertEquals(List.of("Eyebolts", "Swivel"), h.unrated());
		Designs.Design d = new Designs().openExample("Dual parachute");
		Simulation sim = Sims.prepare(d, null, null, Sims.Overrides.none(), std, false);
		Sims.run(sim);
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> summary = (List<Map<String, Object>>) Recovery.analyze(sim, std, Double.NaN, null, Double.NaN).get("summary");
		String main = summary.get(summary.size() - 1).get("weakestHarnessPart").toString();
		assertTrue(main.startsWith("Quick links 100 N") && main.contains("FAIL"), main);
		assertTrue(summary.get(0).get("harnessNotRated").toString().startsWith("Eyebolts, Swivel"), summary.toString());
		// Nothing rated: no verdict, and the parts to rate are named.
		List<?> plain = (List<?>) Recovery.analyze(sim, Standards.defaults(), Double.NaN, null, Double.NaN).get("summary");
		assertTrue(plain.toString().contains("harnessNotRated") && !plain.toString().contains("weakestHarnessPart"), plain.toString());
	}

	@Test
	void camerasAreBatteryCircuitsOfTheirOwn() {
		Standards std = Standards.defaults().patched(JsonParser.parseString(
				"{\"electronics\": {\"cameras\": [{\"name\": \"Camera\", \"battery\": \"1S LiPo 1000 mAh\", \"voltage\": 3.7, \"capacityMah\": 1000, \"currentMa\": 250}]}}")
				.getAsJsonObject());
		List<Electrical.Circuit> c = ElectronicsSummary.circuits(std);
		assertEquals(4, c.size(), "three default circuits and the camera");
		Electrical.Circuit cam = c.get(3);
		assertEquals("Camera", cam.name());
		assertEquals(0, cam.pyroChannels());
		assertEquals(3.7, Electrical.energyWh(cam), 1e-9);
		assertEquals("PASS", Electrical.vehicleEnergy(c, Electrical.Limits.of(std)).get("status"), "7.4 Wh of 25");
	}
}
