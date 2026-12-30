# SST - Super Soccer Tech

A Python rewrite of the soccer training machine's software. A simulated machine
replaces the Raspberry Pi hardware, so a Streamlit dashboard can show it.

## The game

48 lit windows form a ring (24 positions, low and high) and 8 shooters feed
balls (odd = low, even = high). For each ball the shooter fires, then a window
lights green (10 points) and then blue (5 points). A ball that misses both is a
red. Levels can move the lit window round the ring.

## Layout

| File | Contents |
| --- | --- |
| `sst/models.py` | Players, levels, shots, results |
| `sst/planner.py` | Picks the shooter and window for each ball |
| `sst/engine.py` | Runs a round: timing, lamps, scoring, pause/stop, moving windows |
| `sst/storage.py`, `sst/schema.sql` | PostgreSQL (Neon) storage |
| `sst/report.py` | Score sheet |
| `docs/machine.md` | How the original machine was wired and behaved |

## Run

```bash
pip install -r requirements-dev.txt
python -m sst      # a simulated round in the terminal
python -m pytest   # storage tests need TEST_DATABASE_URL (a throwaway database)
```

For Neon, put the connection string in `DATABASE_URL` (never in the code), then:

```python
from sst.storage import Store
Store().create_tables()
```

The storage tests drop and recreate the tables, so never point
`TEST_DATABASE_URL` at your real database.

## Not built yet

The Streamlit dashboard and the animated game.
