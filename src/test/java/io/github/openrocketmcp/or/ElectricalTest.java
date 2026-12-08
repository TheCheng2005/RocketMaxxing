package io.github.openrocketmcp.or;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.function.Function;

import org.junit.jupiter.api.Test;

import com.google.gson.JsonParser;

import io.github.openrocketmcp.mcp.ToolException;
import io.github.openrocketmcp.standards.Standards;
import io.github.openrocketmcp.units.Units;

/** Power and radio link budgets against hand calculations. */
class ElectricalTest {
	static final Electrical.Pyro PYRO = new Electrical.Pyro(1.6, 1.0, 0.3, 2);

	@Test
	void freeSpaceLossMatchesTheTextbook() {
		// FSPL = 20 log10(d_km) + 20 log10(f_MHz) + 32.44 dB: 1 km at 915 MHz = 91.67 dB.
		assertEquals(20 * Math.log10(915) + 32.44, Electrical.fspl(1000, 915e6), 0.01, "textbook constant rounded to 32.44");
		assertEquals(6.02, Electrical.fspl(2000, 915e6) - Electrical.fspl(1000, 915e6), 0.01, "6 dB per doubling");
	}

	@Test
	void onTheGroundTheLossGrowsFortyDbPerDecade() {
		Electrical.Radio r = new Electrical.Radio(915e6, 20, 2.15, 2.15, -123, 3, 10, 2, 0.1);
		double a = Electrical.groundLoss(1000, r), b = Electrical.groundLoss(10000, r);
		assertEquals(40, b - a, 0.01, "plane-earth: 40 dB per decade");
		assertEquals(40 * Math.log10(1000) - 20 * Math.log10(2) - 20 * Math.log10(0.1), a, 1e-9);
		assertTrue(a > Electrical.fspl(1000, 915e6), "worse than free space far out");
		double range = Electrical.groundRange(r);
		assertEquals(r.requiredMargin(), r.budget() - Electrical.groundLoss(range, r), 0.01, "range ends at the margin");
	}

	@Test
	void capacityFiringCurrentAndSag() {
		Electrical.Durations d = new Electrical.Durations(3600, 100, 3500); // 2 h
		Electrical.Circuit ok = new Electrical.Circuit("lipo", "", 7.4, 0.3, 0.15, 0.012, 2, 4);
		Electrical.Circuit weak = new Electrical.Circuit("9v", "", 9, 0.1, 3, 0.040, 1, 5);
		List<Map<String, Object>> rows = Electrical.power(List.of(ok, weak), PYRO, d, 0.8);
		assertEquals("PASS", rows.get(0).get("status"));
		assertTrue(rows.get(0).get("pyroCurrent").toString().startsWith(Units.num(7.4 / (0.15 + 1.6 + 0.3))), rows.get(0).toString());
		assertEquals("FAIL", rows.get(1).get("status"));
		String issues = rows.get(1).get("issues").toString();
		// 40 mA x 2 h = 80 mAh = all of 100 mAh x 0.8: flat; 9 / 4.9 = 1.84 A < 2 A; 9 - 1.84 x 3 = 3.49 V < 5 V.
		assertTrue(issues.contains("all-fire") && issues.contains("brownout"), issues);
	}

	@Test
	void launchCanadaBatteryLimits() {
		// DTEG 2026 Supplement 1.2.6: <= 10 Wh per battery, <= 25 Wh per vehicle, capacity <= 3 x needed.
		Electrical.Limits lim = Electrical.Limits.of(Standards.defaults());
		assertEquals(10, lim.maxBatteryWh());
		Electrical.Durations d = new Electrical.Durations(7200, 100, 7100); // 4 h: 12 mA needs 48 mAh
		Electrical.Circuit small = new Electrical.Circuit("2S 130", "", 7.4, 0.13, 0.3, 0.012, 2, 4);
		Electrical.Circuit nineVolt = new Electrical.Circuit("9 V", "", 9, 0.55, 1.7, 0.012, 2, 4);
		Electrical.Circuit big = new Electrical.Circuit("3S 2200", "", 11.1, 2.2, 0.02, 1.0, 0, Double.NaN);
		List<Map<String, Object>> rows = Electrical.power(List.of(small, nineVolt, big), PYRO, d, 0.8, lim);
		assertEquals("PASS", rows.get(0).get("status"), rows.get(0).toString());
		assertTrue(rows.get(0).get("energy").toString().startsWith("0.962 Wh"), rows.get(0).toString());
		assertEquals("FAIL", rows.get(1).get("status"));
		assertTrue(rows.get(1).get("issues").toString().contains("11.46 x what it needs"), rows.get(1).toString());
		assertEquals("FAIL", rows.get(2).get("status"));
		assertTrue(rows.get(2).get("issues").toString().contains("10 Wh per battery"), rows.get(2).toString());
		Map<String, Object> total = Electrical.vehicleEnergy(List.of(big, big), lim);
		assertEquals("FAIL", total.get("status"), "48.8 Wh > 25 Wh");
		assertEquals(null, Electrical.vehicleEnergy(List.of(big), Electrical.Limits.NONE));
		assertEquals("PASS", Electrical.power(List.of(nineVolt), PYRO, d, 0.8).get(0).get("status"), "no limits without the rule set");
	}

	@Test
	void theTeamDefaultsMeetTheLaunchCanadaLimits() {
		Standards std = Standards.defaults();
		var circuits = ElectronicsSummary.circuits(std);
		var d = new Electrical.Durations(7200, 160, 7200);
		for (Map<String, Object> row : Electrical.power(circuits, ElectronicsSummary.pyro(std, Double.NaN, Double.NaN), d,
				ElectronicsSummary.derating(std), Electrical.Limits.of(std))) {
			assertTrue(!"FAIL".equals(row.get("status")), row.toString());
		}
		assertEquals("PASS", Electrical.vehicleEnergy(circuits, Electrical.Limits.of(std)).get("status"));
	}

	@Test
	void theTeamDefaultsParse() {
		var pw = Standards.defaults().data().getAsJsonObject("electronics").getAsJsonObject("power");
		assertEquals(3, Electrical.circuits(pw.getAsJsonArray("circuits")).size());
	}

	@Test
	void badCircuitsAreRefusedByName() {
		Function<String, String> refused = json -> assertThrows(ToolException.class,
				() -> Electrical.circuits(JsonParser.parseString(json).getAsJsonArray())).getMessage();
		assertTrue(refused.apply("[{\"name\":\"A\",\"voltage\":\"9 V\",\"capacityMah\":500,\"currentMa\":10}]").contains("'voltage'"));
		assertTrue(refused.apply("[{\"name\":\"A\",\"voltage\":9,\"capacityMah\":500,\"currentMa\":10,\"pyroChannels\":1.5}]")
				.contains("pyroChannels"));
		assertTrue(refused.apply("[{\"name\":\"A\",\"voltage\":9,\"capacityMah\":500,\"currentMa\":10,\"internalResistance\":-1}]")
				.contains("internalResistance"));
		assertTrue(refused.apply("[\"abc\"]").contains("object"));
		// Internal resistance and pyro channels are optional.
		Electrical.Circuit c = Electrical.circuits(JsonParser.parseString("[{\"name\":\"A\",\"voltage\":9,\"capacityMah\":500,\"currentMa\":10}]")
				.getAsJsonArray()).get(0);
		assertEquals(0, c.pyroChannels());
	}

	@Test
	void badTeamDataCostsOnlyItsOwnPartOfTheSummary() throws Exception {
		Designs.Design d = new Designs().openExample("Dual parachute");
		Standards std = Standards.defaults().patched(JsonParser.parseString(
				"{\"electronics\":{\"power\":{\"circuits\":[{\"name\":\"bad\"}]}}}").getAsJsonObject());
		var sim = Sims.prepare(d, null, null, Sims.Overrides.none(), std);
		Sims.ensure(sim);
		ElectronicsSummary.Summary s = ElectronicsSummary.of(d, sim, std);
		assertTrue(s.power().isEmpty());
		assertTrue(s.radio() != null && !s.sensors().isEmpty(), "radio and sensors still checked");
		assertTrue(s.issues().stream().anyMatch(x -> x.what().startsWith("Power not checked") && x.tool().equals("update_standards")));
		assertTrue(ElectronicsSummary.markdown(s, "## Electronics").contains("Power not checked"));
	}
}
