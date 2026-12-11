# LOW LEVEL

An AH-64A attack helicopter sim that runs in your browser.

## [▶ Play it now](https://cekuhnen.github.io/low-level/)

Nothing to install. You need a keyboard.

## Getting into the air

1. On the title screen, press any key.
2. In the pilot roster, pick an empty slot, press **Enter**, type a name and press **Enter** to save it. Press **Enter** once more to fly as that pilot.
3. Press **Enter** to move through assignment, mission orders and arming.
4. On the transit screen, press **Space** to man the aircraft.
5. In the cockpit, press **1** and **2** to start the engines.
6. When the radio asks, press **3** to engage the rotor.
7. Once the rotor is up to speed, hold **W** to raise the collective and lift off (**Shift + W** is faster).

Press **P** in flight to pause and see the controls.

## Controls

| Key | Action |
|---|---|
| Arrows | Cyclic: pitch and roll |
| W / S | Collective up / down (with Shift: fast) |
| A / D / X | Tail rotor left / right / stop |
| Z | Hover hold |
| L | Height hold: follows the terrain; W / S set the height |
| 1, 2 | Port / starboard engine |
| 3 | Rotor engage / disengage |
| Space | Lock target / fire |
| Tab | Next target (Shift + Tab: previous) |
| 4, 5, 6, 7 | AIM-9 / rockets / Hellfire / gun |
| F / C | Flare / chaff (with Shift: jammer) |
| Q / R / E | Look left / ahead / right |
| N / Shift + N | Centre screen page forward / back: target camera, map, camera below, messages (or click the screen) |
| 9 | Centre screen: swap between target camera and map |
| = / - | Zoom the centre-screen map in / out |
| M | Sector map |
| I | Damage report (pauses) |
| H / U | Full HUD view / window HUD |
| V / O | Sound / retro pixel look |
| P or Esc | Pause |

## Running it on your own computer

With [Node.js](https://nodejs.org/) 24 installed:

```bash
npm install
npm run dev
```

Then open the address it prints.

## Painting your own art

Every picture is drawn by code, so the game needs no image files. You can swap in your own paintings: put a PNG in a `public/` folder and set its path in one line of code. If the file is missing, the game keeps the drawn version.

| Picture | Size (logical pixels; paint at 4x) | Where to set the path |
|---|---|---|
| Cockpit, front / left / right | 320 x 200, window and centre screen transparent | `ART_IMAGES` in `src/ui/cockpitLayout.ts` |
| Style portraits (regular, volunteer, hazardous) | 26 x 30 | `PORTRAIT_IMAGES` in `src/ui/art/images.ts` |
| Medal ceremony | 320 x 118, leave the open case empty | `CEREMONY_IMAGE` in `src/ui/art/images.ts` |

Paths are written without a leading slash, e.g. `'art/ceremony.png'` for `public/art/ceremony.png`. A logical pixel shows 1.2 times taller than it is wide. Add `?template` to the address to see guide boxes over the cockpit and the ceremony: anything inside them is drawn by the game.
