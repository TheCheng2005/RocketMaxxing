package io.github.openrocketmcp.or;

import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.WeakHashMap;

import info.openrocket.core.rocketcomponent.ComponentChangeEvent;
import info.openrocket.core.rocketcomponent.ComponentChangeListener;
import info.openrocket.core.rocketcomponent.FlightConfigurationId;
import info.openrocket.core.rocketcomponent.Rocket;
import info.openrocket.core.rocketcomponent.RocketComponent;

/**
 * Repeatable IDs for the parts added to a design in a session.
 *
 * <p>OpenRocket gives each new part a random ID, and its aerodynamics add up the parts' forces in the order of a hash
 * map keyed by part, which follows the ID. Floating-point sums in a different order differ in the last digit, and
 * turbulence grows that to the fourth significant figure of the apogee: the same edits gave slightly different numbers
 * in each session. A saved file keeps its parts' IDs, so only new parts need this. Each part a design gains (added,
 * pasted, or made by a tool) is given the next ID of a fixed sequence the design does not use yet, the moment it joins
 * the rocket and before any tool reports it, so the same edits give the same IDs and the same numbers every time.
 * Flight configurations made here are numbered the same way ({@link #newConfigId}), so they too keep their IDs.
 */
public final class PartIds implements ComponentChangeListener {

	private static final Map<Rocket, PartIds> WATCHED = Collections.synchronizedMap(new WeakHashMap<>());

	/** Weakly: the map of watched rockets must not keep a closed design (and its flights) in memory. */
	private final java.lang.ref.WeakReference<Rocket> rocket;
	private final Set<UUID> known = new HashSet<>();
	private int next;
	private final Set<FlightConfigurationId> configs = new HashSet<>();
	private int nextConfig;

	private PartIds(Rocket rocket) {
		this.rocket = new java.lang.ref.WeakReference<>(rocket);
	}

	/**
	 * Watches a design's rocket. Parts read from a design file keep their IDs; with {@code renumber} (a new design, or
	 * one imported from a format that stores no IDs) the parts it starts with are numbered as well.
	 */
	public static void watch(Rocket rocket, boolean renumber) {
		PartIds ids = new PartIds(rocket);
		if (!renumber) {
			for (RocketComponent c : rocket) {
				ids.known.add(c.getID());
			}
		}
		ids.configs.addAll(rocket.getIds());
		ids.stamp();
		rocket.addComponentChangeListener(ids);
		WATCHED.put(rocket, ids);
	}

	/**
	 * The ID for a new flight configuration of this rocket: the next of a fixed sequence, never one it has had (a
	 * simulation of a deleted configuration must not pick up a new one). A rocket not watched gets a random one.
	 */
	public static FlightConfigurationId newConfigId(Rocket rocket) {
		PartIds ids = WATCHED.get(rocket);
		if (ids == null) {
			return new FlightConfigurationId();
		}
		synchronized (ids) {
			ids.configs.addAll(rocket.getIds());
			FlightConfigurationId id;
			do {
				id = new FlightConfigurationId(UUID.nameUUIDFromBytes(("rocketmaxxing-config-" + ids.nextConfig++).getBytes(StandardCharsets.UTF_8)));
			} while (!ids.configs.add(id));
			return id;
		}
	}

	@Override
	public void componentChanged(ComponentChangeEvent e) {
		if (e.isTreeChange() || e.isTreeChildrenChange() || e.isUndoChange()) {
			stamp();
		}
	}

	/** Numbers every part the design has not had before (an undo brings back parts it had, with their IDs). */
	private synchronized void stamp() {
		Rocket rocket = this.rocket.get();
		if (rocket == null) {
			return;
		}
		boolean changed = false;
		for (RocketComponent c : rocket) {
			if (known.add(c.getID())) {
				UUID id;
				do {
					id = UUID.nameUUIDFromBytes(("rocketmaxxing-part-" + next++).getBytes(StandardCharsets.UTF_8));
				} while (!known.add(id));
				c.setID(id);
				changed = true;
			}
		}
		if (changed) {
			// OpenRocket filed the parts under their old IDs in each flight configuration before telling listeners:
			// file them again (this event finds nothing new to number).
			rocket.fireComponentChangeEvent(ComponentChangeEvent.TREE_CHANGE);
		}
	}
}
