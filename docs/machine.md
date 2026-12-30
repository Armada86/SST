# The original machine

Summarised from the old Java program (NetBeans, Pi4J, Raspberry Pi).

## Layout

The player stands in a circle in the middle of a round pitch. The wall has 28
columns, each with a low and a high panel.

- 4 columns are shooting towers, a quarter turn apart. Each has a low (odd) and
  a high (even) shooter.
- 24 columns are target windows, 6 between each pair of towers: 48 windows.

Seen from above, going counter-clockwise:

| Tower (shooters) | Position in the selector screen | Windows that follow |
| --- | --- | --- |
| 1 and 2 | top | 1-12 |
| 3 and 4 | left | 13-24 |
| 5 and 6 | bottom | 25-36 |
| 7 and 8 | right | 37-48 |

A moving window steps over the towers.

## Dimensions

Read from the 3D AutoCAD drawing (`FOOTBALL3D_26-10-16.dwg`). The values are
millimetres although the file's unit setting says inches. They come from the
corner points of the solids, so treat them as approximate.

| Part | Size |
| --- | --- |
| Wall radius (inner face of the window frames) | 6.70 to 6.80 m |
| Outer radius, with towers | 8.8 m |
| Wall height | 3.1 m |
| Columns | 28, each 12.86 degrees (about 1.5 m wide) |
| Low window opening, height above ground | 0.17 to 1.55 m |
| High window opening | 1.62 to 3.03 m |
| Shooter mouth height | about 0.65 m (low), 1.91 m (high) |
| Player circle radius | 2.15 to 2.25 m |

## Inside a tower

Balls ride the conveyor around the machine to the towers. At each tower they
drop into the rings of a vertical conveyor, which carries them up and tips them
onto the top of a spiral wire track. That one spiral holds the balls and feeds
both shooters.

## One ball, as the player sees it

1. The frame around the shooter's tower panel lights red and a siren sounds.
2. The shooter passes the ball to the player.
3. The target window's frame lights green, then blue.
4. The player shoots through the window. A goal lights white, a miss red.

## Signals (WiringPi numbering, outputs active low except the address bits)

| Signal | Pins |
| --- | --- |
| Lamp colour: red, green, blue | 7, 9, 8 |
| Address bits, most significant first | 29, 25, 24, 22 |
| Bank enables: shooters, windows 1-16, 17-32, 33-48 | 13, 14, 23, 21 |
| Motor speed (2 bits, 4 steps) | 3, 12 |
| Angle piston up, down | 28, 27 |
| Motor | 0 (declared, never switched) |
| Goal laser (input) | 26 |
| Angle sensor, 4 bits (inputs) | 4, 5, 6, 10 |
| Ball speed proximity sensors (inputs) | 1, 15, 16 |

An item number `n` in a 16-wide bank is sent as `n - 1` on the address bits.
Addresses 1-8 in the shooter bank fire shooters. Addresses 9-16 select the
angle adjuster for shooter `n - 8`.

Ball speed was `792 / milliseconds` km/h between two proximity pulses.

## Behaviour that was fixed

| Old program | Now |
| --- | --- |
| Random shooters went up to 12, which hit adjuster addresses | Shooters 1-8 only |
| Random windows only ever used 1-12 | All 48 windows |
| Clearing a selection removed only every other item | A selection is replaced whole |

## Not carried over

- GPIO driving: replaced by the simulation in `sst/engine.py`.
- Angle adjustment has no control in the dashboard; it has no visible effect there.
- TCP remote control: the game has its own Start, Pause and Stop buttons.
- Joystick screen: it only displayed joystick input and did not control the game.
- Ball speed readout: there is no sensor to measure in a simulation.
- Manual lamp and piston buttons, used to test the hardware.
- Saving "seconds between balls" is kept, but the old program never applied it.
