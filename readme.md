# My Room in 3D

## Links

- [GitHub](https://github.com/brunosimon/my-room-in-3d)
- [Live](https://my-room-in-3d.vercel.app)

## Setup

Download [Node.js](https://nodejs.org/en/download/).
Run this followed commands:

``` bash
# Install dependencies (only the first time)
npm install

# Run the local server at localhost:8080
npm run dev

# Build for production in the dist/ directory
npm run build
```

## Production size and runtime overhead

`npm run build` keeps all seven scenes and the current visual quality, but excludes
the archived 4K room textures, unused Basis files, Draco encoders and alternate
decoders. Original source assets remain in `static/`. The room still uses its
fixed 2048-square textures and the original videos and models. Production retains
the JavaScript Draco decoder required by the compressed GLTF models.

Run `npm run size` after a build to see deployment size, category totals, and raw
and estimated gzip sizes for scripts and styles. Initial JavaScript includes
every entry script, including the shared Three.js vendor and runtime chunks.
Gzip estimates require compression at the hosting server; deployment size is
not the amount downloaded by every scene. `npm run size -- --check` enforces a
12 MB decimal production budget and checks required and excluded assets. The
comparison baseline in `bundler/size-baseline.json` is commit `dcb3faf`.

Production source maps are off by default. Use `npm run build:debug` when source
maps are needed; this is a larger diagnostic build, so run the ordinary build
again before checking the production budget or deploying. Development source
maps are unchanged. Deploy the complete generated directory, including runtime,
vendor and asynchronous scene chunks.

Normal visits do not import or construct debug OrbitControls; these load with
the other tools only for an initial `#debug` URL. Rendering keeps its existing
antialiasing, pixel ratio, colors and direct-render path without constructing an
unused postprocessing composer. Draco uses at most two workers, then terminates
them and revokes its generated worker URL after the final asset group settles.
Room screens pause in background tabs and resume only when playback was still
wanted; an explicit user pause survives tab changes.

## Room exploration

Click a numbered hotspot, the computer screens, coffee cup, or chair to move in
for a closer look. The bottom navigation provides the same actions for keyboard
and touch users. In the detail card you can pause/resume both computer screens,
give the coffee a burst of steam, or spin the chair. Press **Esc** or **全景** to
return to the overview.

- Drag to orbit; use the wheel to zoom.
- Right/middle drag or Shift/Ctrl + drag to pan.
- On touchscreens, use one finger to orbit and two fingers to pan/pinch.
- Add `#debug` to the URL to show the original Tweakpane controls.
- Exploration progress lasts for the current page visit.

Webpack has been updated within version 5 for compatibility with modern Node.js
(verified with Node.js 24). Existing Three.js assets and APIs remain at r130.

## Room atmosphere

Open **氛围** in the top-right corner to switch between **白天 / 夜晚** and the
**暖色放松 / 霓虹游戏 / 深夜工作** lighting themes. Changes blend over 1.1 seconds;
the reduced-motion preference makes them immediate.

The panel provides independent desk, PC and TV accent-light switches. Click the
white panel lamp above the monitor, or its power hotspot, to toggle the desk
light directly. The lamp and the panel always share the same state. Changing
the theme or time preserves individually disabled lights and does not pause the
screen videos.

Time, theme and all three light switches are stored in localStorage and restored
on the next visit. If browser storage is blocked, the controls still work for
the current visit. Press **Esc** to close the atmosphere panel first, then again
to leave a close-up.

Run the interaction and atmosphere regression checks with `npm test`.

## Weather, sound and a little reward

The **氛围 → 天气与声音** tab provides **晴朗 / 下雨 / 飘雪**. Rain and snow fall around
the outside of the room and blend when switching. Weather and volume are saved
separately from the lighting preferences. Reduced-motion mode keeps weather
and fireflies still; hidden pages pause their animation.

Press **听听这个房间** to enable locally generated stereo ambience: a quiet room
hum, rain in rainy weather, or soft wind in snowy weather. Use the volume slider
to adjust it, and press the sound button again to mute. Audio always starts off
after loading the page, even when saved weather is restored. It requires a
user gesture, pauses in a background tab, and handles unsupported or blocked
audio without affecting the room. No external audio assets are downloaded.

Discover all three objects to unlock **点亮萤火虫** beside the discovery counter.
The reward can be toggled without changing the camera, lights or weather; it
lasts for the current visit along with exploration progress.

## Scene 002 · 山脊观星台

Click **去山脊观星台** under the room title, or open
`http://localhost:8080/?scene=observatory` after starting the development server.
The top-right scene menu returns to Room 001 or opens the record store. Scene selection is encoded in the URL; changing
scenes reloads the page, so the original room's visit-only discovery progress
starts over. Its saved atmosphere preferences remain available.

The second scene is a procedural diorama: an open ivory observatory dome,
articulated telescope, brass star atlas, pine-covered ridge, stone path and warm
lanterns beneath a moonlit sky. It uses no additional downloaded models, textures
or packages. The landscape and star distribution use fixed seeds.

- **望远镜**: move closer and switch between the survey and elevated observing poses.
- **星图**: reveal or hide a fictional constellation in the sky.
- **引路灯**: turn the path lanterns on or off; the station windows stay warm.
- Click a labelled hotspot, tap an object, or use the bottom navigation.
  Drag to orbit, scroll to zoom, and press **Esc** or **全景** to reset the view.
- Portrait framing adapts to the screen. Reduced motion freezes sky shimmer and
  makes telescope/camera changes immediate; background tabs pause animation.

Scene configuration lives in `src/Experience/scenes.js` as lightweight metadata
and lazy world loaders. The entry point awaits `loadSceneOptions(selectedScene)`
before passing the resolved world class, asset groups, optional resource loader,
camera and navigation settings to the synchronous `Experience` singleton.
An absent or unknown scene selects the original room through `roomScene.js`;
procedural routes do not download its model loaders or media-control code.
Tweakpane and performance stats are requested only when the URL ends in `#debug`.
`window.experienceReady` resolves to the initialized experience, or `null` after
a handled startup failure with a refresh message. Deploy the whole `dist/`
directory, including the generated JavaScript and CSS chunks.

Each world implements `update()`, `resize()` and `destroy()`. The observatory
modules are in `src/Experience/Observatory/`; their groups, event listeners,
geometries, materials and generated textures belong to the world and are
released by it.

Run `npm test` for the room interaction checks plus scene-loading, camera-reset,
portrait framing and deterministic terrain regressions; `npm run build` produces
the static site in `dist/`.

## Scene 003 · 雨巷唱片店

Open `http://localhost:8080/?scene=records`, click **去雨巷唱片店** under
the room title, or choose **雨巷唱片店** in the top-right scene menu. All seven
scenes are reachable from each other. Scene changes reload the page and reset
visit-only progress; saved room lighting/weather preferences remain available.

A small terracotta record store sits on a wet street corner, with a striped
awning, warm display windows, shelves of sleeves, a bicycle, bench, chalkboard
and coral umbrella. All geometry, lettering, rain and audio are generated
locally; there are no additional packages or downloaded media assets.

- **黑胶唱机** lowers the tonearm, rotates the record and plays an original,
  softly synthesized eight-bar jazz loop. Audio starts only after a click.
  Click again to pause. Unsupported or blocked audio provides a retry message.
- **店铺招牌** switches the neon signs off or on while the windows stay warm.
- **雨停之前** fades rain and puddle ripples out or back in, independently of
  music and signage. The wet pavement remains after the rain stops.
- Hotspots, model taps and bottom buttons share the same actions. **Esc** closes
  the scene menu first or returns a close-up to the overview. Portrait layouts
  reframe the camera; reduced motion freezes rain and record rotation.
- Background tabs pause rain, rotation and the audio scheduler. Returning to the
  page only resumes music if the user had left it playing.

`src/Experience/RecordStore/` contains the world controller, Architecture,
Street, Rain, VinylSound and HUD. `src/Experience/Shared/SceneSwitcher.js`
builds navigation while retaining unrelated URL parameters and debug fragments.
`src/Experience/scenes.js` is the registry for the procedural worlds.

`npm test` covers the existing room/observatory interactions and the record
store's audio gesture gating, rejected/pending audio requests, background
playback, rain placement and scene links. `npm run build` emits the static site.

## Scene 004 · 潮汐邮局

Open `http://localhost:8080/?scene=tide`, click **去潮汐邮局** under the room
title, or choose **潮汐邮局** from the scene menu. The cream clapboard post office
sits on a timber pier over a shallow teal sea, beside a moored rowboat and a
small harbor beacon. The coral roof, mail counter, envelopes, boat, ropework,
lettering and water are all generated locally with no additional dependencies.

- **寄一封信** seals an envelope, guides it into the physical mailbox, closes
  the slot flap, raises the flag and displays a receipt. Delivery takes about
  2.6 seconds; the action becomes available again after completion. This is a
  local scene animation and never sends a message or submits data.
- **航标灯** independently switches the lantern and its soft light cones. Its
  optical assembly slowly rotates while the lamp is on.
- **潮来潮往** blends between low tide (`Y=-0.25`) and high tide (`Y=0.2`).
  The boat floats with the same water level and its mooring ropes follow it.
- Model taps, projected markers and the footer navigation share the same detail
  views. **Esc** closes the scene menu first, or returns to the overview.
- Reduced motion makes delivery and tide changes immediate, keeps the boat
  still and freezes the water/beacon animation. Background tabs pause all scene
  animation and preserve a pending delivery until returning.

`src/Experience/TidePost/` contains Architecture, Harbor, Ocean, the scene
controller and the HUD. Shared input/detail navigation is in
`src/Experience/Shared/SceneExploration.js`; `disposeGroup.js` releases shared
GPU resources exactly once. Scene registration remains in
`src/Experience/scenes.js`. Changing scenes reloads the page; mail counts last
for that visit, alongside the other scenes' visit-only discoveries.

The regression checks cover tide bounds and convergence, boat and rope motion,
mailbox animation, independent controls, reduced motion, hidden-page pause,
keyboard focus, gesture cancellation and resource cleanup.

## Scene 005 · 雪夜温室

Open `http://localhost:8080/?scene=greenhouse` or choose **雪夜温室** from the
scene menu. Snow falls around a glasshouse with copper framing, terracotta
pots, a seedling bench, and two amber pendant lights.

- **浇水** tilts the watering can and animates droplets into the seedling tray.
  The action becomes available again once the can returns to the bench.
- **暖灯** toggles both pendant lights and their illumination of the plants.
- **天窗** opens or closes the hinged roof vent independently of the lights.

The scene uses the shared camera and exploration controls. Reduced motion holds
the snowfall still and applies the watering and vent actions immediately.
Animations pause while the page is hidden.

## Scene 006 · 枫谷电车站

Open `http://localhost:8080/?scene=maple`, click **去枫谷电车站** from the room,
or choose **枫谷电车站** in any procedural scene's menu. A mint-green vintage
tram waits beside a timber shelter, a warm ticket kiosk and an autumn grove.
The closed-loop rails, carriage, platform, trees and lettering are generated
locally without additional assets, packages or network requests.

- **电车** closes its sliding doors, makes one circuit and returns to the same
  stop with its doors open. A departure cannot be queued twice; a completed
  journey increments the visit-only counter once. You can depart again.
- **站台灯** switches the platform lamps independently. The tram headlights,
  cabin and ticket-kiosk windows remain warm.
- **线路牌** physically turns the timetable over to reveal the local loop map;
  another click turns it back.
- Model taps, projected markers and footer buttons use shared exploration.
  **Esc** closes the scene menu before returning a detail to the overview.
  Desktop-to-portrait resize reframes the current detail without selecting it
  again. Focus lost while departure is disabled returns only if the user has
  not moved focus elsewhere.
- Reduced motion completes the journey and board changes immediately. Hidden
  pages pause the journey rather than skipping it on return. No audio is
  auto-started, and this scene makes no external submissions.

`src/Experience/MapleStation/` contains the world, Railway, Tram, Station,
Landscape and HUD. Resources are released through the shared instanced-resource
disposer. `npm test` runs the original checks plus railway closure, deterministic
landscape, journey/door state, independent controls, hidden-page pause, reduced
motion, seven-scene navigation and cleanup regressions. `npm run build` generates
the production site.
