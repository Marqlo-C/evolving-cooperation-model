package evolutionaryGames;

import java.awt.Color;

import sweep.GUIStateSweep;
import sweep.SimStateSweep;

public class GUI extends GUIStateSweep {

	// Configure the histogram once when the class loads so it is available even if main(...) is bypassed.
	static {
		GUIStateSweep.initializeHistogramChart("Strategy Distribution", "Strategy", "Count", Strategy.values().length);
	}

	public GUI(SimStateSweep state, int gridWidth, int gridHeight, Color backdrop, Color agentDefaultColor,
			boolean agentPortrayal) {
		super(state, gridWidth, gridHeight, backdrop, agentDefaultColor, agentPortrayal);
	}

	public static void main(String[] args) {
		GUIStateSweep.initializeHistogramChart("Strategy Distribution", "Strategy", "Count", Strategy.values().length);
		GUI.initialize(Environment.class, Experimenter.class, GUI.class, 400, 400, Color.WHITE, Color.RED, false, spaces.SPARSE);

	}

}
