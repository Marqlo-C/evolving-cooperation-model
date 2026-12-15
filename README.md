# Evolving Cooperation

An agent-based simulation of the iterated prisoner's dilemma. Two thousand agents on a 100×100 grid play their neighbors, earn or lose resources, reproduce, and die. Strategies that cooperate well spread. Strategies that get exploited disappear.

**Live:** https://cooperation.marqlott.dev

![Tit-for-Tat taking over a population of defectors](docs/demo.gif)

The original model is Java on the [MASON](https://cs.gmu.edu/~eclab/projects/mason/) multi-agent framework, written for Agent-Based Modeling (PSC 120) at UC Davis. The `web/` folder is a dependency-free JavaScript port of the same rules, so it runs in a browser.

## What happens

![Population by strategy across five scenarios](docs/scenarios.png)

| Scenario | Outcome |
|---|---|
| Cooperators vs. defectors | Boom and bust. Defectors feed on cooperators until they run out, starve, and let cooperators recover. Often everyone dies. |
| Tit-for-Tat vs. defectors | Defectors are gone by step 200. Tit-for-Tat fills the grid to carrying capacity. |
| Pavlov vs. Tit-for-Tat vs. defectors | Both memory strategies shut defectors out and then split the population roughly evenly. |
| Mobile vs. stationary memory | Identical rules, but agents that never move find fewer partners. The stationary half fades out. |
| Walk away from defectors | No memory, just leaving after being cheated. Neither side wins and the populations keep cycling. |

## The model

Each step, every agent in random order:

1. Dies if it is past its lifespan (about 50 ± 10 steps) or its resources dropped below zero.
2. Reproduces if it has 30 resources. The offspring takes its strategy, unless it mutates.
3. Plays one round against a random neighbor. Mobile agents wander until they find one.

| | They cooperate | They defect |
|---|---|---|
| **I cooperate** | +3 | −1 |
| **I defect** | +5 | 0 |

Defecting always pays more in a single round, so cooperation has to earn its place through who agents play and what they remember.

| Strategy | Rule |
|---|---|
| Cooperator / Defector | Always does the same thing. |
| Walk-away | Moves to a new spot after being defected on. |
| **Tit-for-Tat** | Cooperates with strangers, then copies the partner's last move. |
| **Pavlov** | Win-stay, lose-shift. Keeps its last move if it paid off, switches if it didn't. |

Tit-for-Tat and Pavlov keep a small per-partner memory (3 partners by default, oldest forgotten first) and come in mobile and stationary versions.

## My part

The course supplied MASON, a sweep/charting layer and a starter model with cooperators, defectors and walk-away agents. I added:

- **Tit-for-Tat and Pavlov**, each in mobile and stationary versions, deciding each move from a per-opponent memory (`Agent.getStrategyTFT`, `Agent.getStrategyPAVLOV`)
- Population setup, mutation options, colors and data collection for the four new strategies (`Environment`, `Experimenter`, `Strategy`)
- A live strategy-distribution histogram in the MASON GUI
- The browser port in `web/`: the simulation engine, canvas rendering, live chart and scenario presets

## Run it

**Browser version.** No build step, no dependencies.

```bash
cd web
python3 -m http.server 8000
# open http://localhost:8000
```

URL parameters load a scenario and fast-forward it, which is handy for sharing a specific moment:
`?preset=tft-vs-d&steps=150&seed=2`. Keyboard: `Space` plays or pauses, `→` steps, `R` resets.

**Java version.** Needs MASON and the course's MASONplus library on the classpath (not included here). Import `java/` into Eclipse as a Java project, add both libraries, and run `evolutionaryGames.GUI`. The `runTimeFile` configures output for parameter sweeps.

## Deploy

The site is a static folder, so Cloudflare Pages serves it as is:

1. Cloudflare dashboard → Workers & Pages → Create → Pages → connect this repo
2. Framework preset: **None**, build command: *(empty)*, build output directory: **`web`**
3. Deploy, then add `cooperation.marqlott.dev` under the project's Custom domains

To refresh the README screenshot from the live site: `python docs/capture.py https://cooperation.marqlott.dev`

## Layout

```
web/                 browser version (Cloudflare Pages root)
  sim.js             simulation engine, a port of the Java rules
  app.js             rendering, chart, controls
  css/site.css       shared styles from marqlott.dev
  css/lab.css        page styles
java/src/evolutionaryGames/
  Agent.java         strategies, movement, play, reproduction
  Environment.java   parameters and population setup
  Experimenter.java  per-step data collection and charts
  Memory.java        per-opponent memory used by TFT and Pavlov
docs/                README images
```

## Port notes

The browser version follows the Java defaults and rules. Two small differences:

- Each pairing resolves as one simultaneous round. In the Java version the two agents score the same encounter in two separate calls, so a memory agent's move can change between them.
- Starting agents are placed on empty cells. The Java setup can stack two agents on one cell at step 0.

![Screenshot of the web version](docs/screenshot.png)
