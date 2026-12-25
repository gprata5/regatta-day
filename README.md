# Regatta

A rowing game for the browser. Pick a crew from your squad by their stats, choose a seat for each rower, then race. There are two modes:

- **Regatta:** 2,000 m against five other crews, through a heat, a semi-final and a final.
- **Oxford bumps:** a four-day campaign in the style of Summer Eights. Choose a college, row in its colours, and catch the boat ahead before the one behind catches you.

## Play

Open `index.html` in a browser. There is nothing to install or build.

On the hosted site, the game is stored on your device the first time you open it, so it works offline after that. Changes reach stored copies the next time they are opened with a connection, and show from the opening after that.

| Control | Keyboard | Touch or mouse |
| --- | --- | --- |
| Catch (time each stroke) | Space | Tap the dial or the water |
| Rate | Up / Down | + / − |
| Push for ten | P | Push for ten button |
| Pause | Esc | Pause button |

## How it works

- **Seats matter.** Stroke and seven set the rhythm, the engine room supplies power, and the bow pair needs technique and a light build.
- **Sides matter.** Even seats row on stroke side and odd seats on bow side. A rower on the wrong side loses 14% of every stat, and uneven power slows the boat.
- **Conditions change** each round and shift which stats count most.
- **Tiredness carries over**, so rest people between rounds.

## The bumps

- Three divisions of twelve. Crews start in single file with a length and a half of clear water between them.
- Touch the boat ahead and you have bumped it: both crews stop, and you swap places for the next day. If the two crews ahead of you have bumped out, you can go for the over-bump.
- The course passes under Donnington Bridge, through the Gut, along the Green Banks and past Boathouse Island. The order is right, but the distances are squeezed to fit the race.
- The crew at the head of Division II or III rows again the same day at the foot of the division above, as the sandwich boat.
- Bump every day for blades. Get bumped every day for spoons. Top of Division I on Saturday is Head of the River.
- College colours follow the ones their boat clubs row in, but the shades are approximate. The starting order is invented, and one second crew makes up the thirty-six.

## Your own names

Choose **Use your own names** in the crew room to rename any rower or cox. You can paste a list with one name on each line. Names are stored only in your browser and used again in later regattas and bumps weeks. All the built-in names are invented.

## Code

- `js/sim.js`: rules and race physics, with no DOM access
- `js/scene.js`: canvas and portrait drawing
- `js/game.js`: screens, input and the race loop
- `js/install.js` and `sw.js`: the Add to Home Screen bar and offline play
- `fonts/`: Bowlby One and Figtree, under the SIL Open Font License

**After changing any game file, run `node tools/version.js`.** It stamps `sw.js` so stored copies update. A test fails if you forget.

Run the tests with `node --test tests/*.test.js`.
