# SST - Super Soccer Tech

The soccer training machine as a Streamlit app: a top-view game replaces the
real machine. It is a Python rewrite of the original Java software.

## The game

48 lit windows form a ring (24 positions, low and high) and 8 shooters in 4
towers pass balls (odd = low, even = high). For each ball the shooter's tower
lights red and passes, then a window lights green and then purple.
The faster the shooter, the further the ball travels: only speed 4 can send it
out of the player's circle, past the far side, about half the time, unless the
player steps across to trap it.

- The game opens in a 3D view from behind the player, with a small map. A button
  switches to the top view.
- The 3D view uses Three.js (bundled, MIT licence) for the crowd, grass,
  materials, glowing lights, floodlight beams and colour grading. A button
  switches between high and low quality; a slow phone is set to low by itself.
- On screen: a television-style scoreboard, a ring counting down the lit window,
  points that pop up on a goal and a count of goals in a row. A lit window
  bursts into shards when the ball goes through, and a fast ball leaves a trail.
- The player's knees and feet are worked out from where the feet must be
  (`sst/web/legs.js`); the shooters' wheels, motors and bolts are built in
  `sst/web/parts.js`.
- After the last ball, "Round finished" appears with the score while the camera
  climbs over the machine and circles it, with confetti if you scored. Done returns to the round setup.
  A round that is stopped early ends without it.
- Behind the wall, balls run in a slot between the turf and a paved kerb, with
  a low wire fence and a net behind, back to any tower that is not full
  (`sst/web/conveyor.js`, for show only). Yellow laser beams with a black
  stripe are fitted behind each window's posts, as on the machine.
- A round opens with a ten-second animation (`sst/web/intro.js`) that follows
  one ball round the machine, from a kick to the next pass. The advertising
  boards show brand names listed in `ADS` in `sst/web/view3d.js`; showing a
  real brand needs that brand's permission.
- Move to the ball: tap the pitch, or use the arrow keys or WASD.
- Turn: drag sideways, or Q and E. An arrow points to a lit window out of sight.
- Kick: tap a window, on the wall or on the map. Space pauses.
- Load round opens the game full screen with a large Start button; Exit ends the
  round and saves what was played.
- On a phone it is shown in landscape: a joystick under the left
  thumb; the right thumb drags to turn and presses HIGH or LOW to kick at the
  window marked in yellow.
- Green goal 10 points, purple goal 5, each offside -5 (leaving the circle,
  once per ball). The score never goes below zero.

## Run

```bash
pip install -r requirements.txt
streamlit run streamlit_app.py
```

Without a database the app runs, but forgets everything when it restarts.

## Neon database

Copy the connection string from the Neon dashboard into
`.streamlit/secrets.toml` (see `.streamlit/secrets.toml.example`), or into the
Secrets box on Streamlit Community Cloud. The tables are created on first run.
Never commit the string.

The app has no sign-in: anyone who can open it can see, change and delete
players and levels.

## Layout

| File | Contents |
| --- | --- |
| `streamlit_app.py`, `views/`, `ui.py` | Dashboard pages |
| `sst/web/` | The game drawn in the browser (`viewgl.js` draws the 3D view, `view3d.js` handles taps and stands in without WebGL) |
| `sst/engine.py` | Round rules: timing, lamps, scoring, offside, moving windows |
| `sst/planner.py` | Picks the shooter and window for each ball |
| `sst/game.py` | Sends a round to the browser and scores what comes back |
| `sst/storage.py`, `sst/schema.sql` | PostgreSQL (Neon) storage |
| `docs/machine.md` | How the original machine was wired and behaved |

`sst/web/engine.js` is a copy of the rules in `sst/engine.py`, needed for smooth
animation. A test compares the two, so change them together.

## Test

```bash
pip install -r requirements-dev.txt
python -m pytest   # needs Node.js for the engine comparison
python -m sst      # a simulated round in the terminal
```

Database tests run only if `TEST_DATABASE_URL` is set. They drop the tables, so
never point it at your real database.
