# Regatta

A rowing game for the browser. Pick a crew from your squad by their stats, choose a seat for each rower, then race 2,000 m against five other crews through a heat, a semi-final and a final.

## Play

Open `index.html` in a browser. There is nothing to install or build.

| Control | Keyboard | Touch or mouse |
| --- | --- | --- |
| Catch (time each stroke) | Space | Tap the dial or the water |
| Stroke rate | Up / Down | + / − |
| Power ten | P | Power ten button |
| Pause | Esc | Pause button |

## How it works

- **Seats matter.** Stroke and seven set the rhythm, the engine room supplies power, and the bow pair needs technique and a light build.
- **Sides matter.** Even seats row port and odd seats row starboard. A rower on the wrong side loses 14% of every stat, and uneven power slows the boat.
- **Conditions change** each round and shift which stats count most.
- **Tiredness carries over**, so rest people between rounds.

## Code

- `js/sim.js`: rules and race physics, with no DOM access
- `js/scene.js`: canvas and portrait drawing
- `js/game.js`: screens, input and the race loop

Run the tests with `node --test tests/*.test.js`.
