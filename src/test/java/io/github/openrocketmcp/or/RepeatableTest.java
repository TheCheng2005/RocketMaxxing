package io.github.openrocketmcp.or;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import info.openrocket.core.document.Simulation;
import info.openrocket.core.rocketcomponent.BodyTube;
import info.openrocket.core.rocketcomponent.MassComponent;
import info.openrocket.core.rocketcomponent.Rocket;
import info.openrocket.core.rocketcomponent.RocketComponent;
import info.openrocket.core.simulation.FlightDataType;
import io.github.openrocketmcp.standards.Standards;

/** The same file gives the same flight every time it is opened (OpenRocket does not save the random seed). */
class RepeatableTest {
	@Test
	void reopeningADesignGivesTheSameFlight(@TempDir Path tmp) throws Exception {
		Designs ds = new Designs();
		Path f = ds.save(ds.openExample("Two stage high power"), tmp.resolve("two.ork"));
		double[] first = null;
		for (int i = 0; i < 2; i++) {
			Designs.Design d = new Designs().open(f);
			assertTrue(d.doc.isSaved(), "opening a file does not mark it changed");
			Simulation sim = Sims.prepare(d, null, null, Sims.Overrides.none(), Standards.defaults(), false);
			Sims.run(sim);
			double[] got = { sim.getSimulatedData().getMaxAltitude(),
					Branch.of(sim.getSimulatedData().getBranch(0)).last(FlightDataType.TYPE_POSITION_XY) };
			if (first == null) {
				first = got;
			} else {
				assertEquals(first[0], got[0], 1e-9, "apogee");
				assertEquals(first[1], got[1], 1e-9, "landing distance (turbulence)");
			}
		}
	}

	/** Parts added in a session get the same IDs, and so the same flight, every time (OpenRocket's are random). */
	@Test
	void partsAddedInASessionGiveTheSameFlight(@TempDir Path tmp) throws Exception {
		Path f = new Designs().save(new Designs().openExample("Two stage high power"), tmp.resolve("two.ork"));
		java.util.List<String> firstIds = null;
		double firstApogee = 0;
		for (int i = 0; i < 2; i++) {
			Designs.Design d = new Designs().open(f);
			Rocket r = d.doc.getRocket();
			BodyTube tube = null;
			for (RocketComponent c : r) {
				if (c instanceof BodyTube b && tube == null) {
					tube = b;
				}
			}
			MassComponent m = new MassComponent(0.05, 0.02, 0.15);
			m.setName("Tracker");
			tube.addChild(m);
			MassComponent copy = (MassComponent) m.copy();
			tube.addChild(copy);
			assertTrue(!m.getID().equals(copy.getID()), "a copy gets its own ID");
			java.util.List<String> ids = new java.util.ArrayList<>();
			for (RocketComponent c : r) {
				ids.add(c.getID().toString());
			}
			// An undo puts back the parts as they were, with their IDs.
			Rocket before = r.copyWithOriginalID();
			tube.removeChild(copy);
			r.loadFrom(before);
			java.util.List<String> after = new java.util.ArrayList<>();
			for (RocketComponent c : r) {
				after.add(c.getID().toString());
			}
			assertEquals(ids, after, "undo keeps the IDs");

			Simulation sim = Sims.prepare(d, null, null, Sims.Overrides.none(), Standards.defaults(), false);
			Sims.run(sim);
			if (firstIds == null) {
				firstIds = ids;
				firstApogee = sim.getSimulatedData().getMaxAltitude();
			} else {
				assertEquals(firstIds, ids, "the same parts get the same IDs");
				assertEquals(firstApogee, sim.getSimulatedData().getMaxAltitude(), 0, "apogee");
			}
		}
	}

	@Test
	void aNewDesignStartsWithTheSameIds() {
		Designs.Design a = new Designs().create("A"), b = new Designs().create("B");
		java.util.List<String> x = new java.util.ArrayList<>(), y = new java.util.ArrayList<>();
		a.doc.getRocket().forEach(c -> x.add(c.getID().toString()));
		b.doc.getRocket().forEach(c -> y.add(c.getID().toString()));
		assertEquals(x, y);
	}
}
