# Milliy Stadium — 3D ticketing

A 3D seat-picking and ticket site for Milliy Stadium (Tashkent, 34,000 seats).

Blender-baked model, bloom, ambient occlusion (N8AO), depth of field, a crowd in the view from your seat, and a night city with traffic. Resolution adapts automatically so it stays smooth on laptops.

## Run it

```powershell
npm install
npm run dev
```
Then open http://localhost:5180.

Build for hosting: `npm run build`. Upload the `dist/` folder to any static host.

## Viewing modes

- **TV mode** ("Watch the match"): a broadcast main camera on the west stand tracks the ball with automatic zoom. On a goal it cuts to a pitch-side camera on the scorer, then replays the last 6 s at half speed from behind the goal. A small score bug shows the score and minute.
- **Night / day / sunset** (top-bar button): day and sunset use a physically based sky (Rayleigh/Mie scattering), sky reflections and a real sun. On medium/high tiers the roof shades the stands and players shade the pitch. Floodlights, facade lighting and the night light bake fade out by day.

## App, sharing and search

- **Install as an app (PWA):** a manifest with icons generated from the stadium logo, and a service worker (`public/sw.js`) for instant repeat visits and an offline shell. It is registered only on the deployed site. An "Install the app" button appears where the browser supports it; on iPhone it shows the Share → Add to Home Screen instructions.
- **Link previews:** Open Graph and Twitter tags with a 1200×630 night shot of the stadium (`public/og.jpg`).
- **Search:** descriptive title and description, JSON-LD (`StadiumOrArena`, `WebSite`), a `<noscript>` summary in uz/ru/en, and `robots.txt` plus `sitemap.xml` generated at build time. Absolute URLs come from `SITE_URL` or Vercel's production domain.
- **Statistics:** Vercel Web Analytics (`@vercel/analytics`) loads only on the deployed site. Turn it on in the Vercel dashboard → Analytics.
- **Players:** anatomical figures (shoulders, waist, tapered limbs, neck, hair, boots), shorts that move with the legs, shirt numbers on the back in a contrasting ink, hip/shoulder counter-rotation when running, and heads that track the ball.

## Deploy

Vercel builds from `main` on GitHub. Every push redeploys. `vercel.json` sets long cache headers for static assets.

## Quality tiers

`src/app/quality.js` picks a tier automatically from the GPU name, the device type and its memory. You can override it with `?q=low|medium|high|ultra` or the quality dropdown in the top bar (the choice is remembered). The language is also a dropdown.

| | Low (phones, weak GPUs) | Medium (laptops) | High (strong GPUs) | Ultra (top GPUs) |
|---|---|---|---|---|
| Render scale | 1× screen (max 1×) | 1× (max 1.5×) | 1.25× supersampling (max 2×) | 1.75× supersampling (max 3×) |
| Anti-aliasing / sharpening | browser MSAA | SMAA medium + light sharpen | SMAA high + sharpen | SMAA ultra + stronger sharpen |
| Post-processing | none (fast) | AO (half-res), bloom, DOF | full-res AO, bloom, DOF | AO 24 samples, full-res DOF |
| Shadows | no | sun (day) | sun + 2 floodlight shadows | 4096 px floodlight shadows |
| 3D grass | off | 12 layers | 16 layers | 20 layers |
| Crowd | 35% | 100% + flags | 100% + flags | 100% + flags |
| City | small | full | larger | larger |

At runtime, resolution adapts to the display's real refresh rate. If the device is still too slow at the lowest resolution, effects switch off step by step (AO, then grass and beams, then DOF). A hidden or occluded tab is never mistaken for a slow GPU.

**No black screens:**
- Switching night/day/sunset never adds or removes a light or a shadow; only intensities change. Otherwise every material would recompile, which can stall a weak GPU long enough for the driver to reset it.
- All shaders, including the day sky, shadow depth materials and both tone-mapping variants, are compiled during loading.
- If the WebGL context is lost anyway (driver reset, phone memory), the site shows a "restarting graphics" card and reloads. If it happens twice in a session, it steps the quality down one tier.

**Flicker fix:** the camera's near plane moves out with distance, and ground, park and plaza layers are spaced far apart, so nothing z-fights even on GPUs with low depth precision. The ghosted roof also has a fixed draw order.

## How it works

- `src/core/geometry.js`: the stadium's plan, modelled from the real GMP Architekten design. It has a rounded-rectangle bowl, two tiers, a VIP band, 52 tensile-membrane crown arches and a pleated roof.
- `src/core/shell.js`: builds the architecture from that plan in code (the same code runs in the browser and in Node).
- `src/core/layout.js`: lays out **54 sectors** matching the published Milliy plan (lower tier stands 1–4, upper tier 5–8, letters clockwise from a corner; lower long stands A–F, lower ends A–E, upper stands A–H) and 34,556 seats. It uses Milliy's seat colours (green lower bowl with white stripes, navy upper bowl). Price structure follows real home-match ticketing: lower centre 500k, lower sides 300k, upper centre 100k, upper sides 75k (scaled per match).
- `src/app/stadium.js`: materials, pitch, goals, LED ribbons, floodlights, screens, instanced seats, and the "Flame of the East" facade lighting.
- `src/app/city.js`: night-time Tashkent around the stadium, with lit windows, streetlights, moving traffic and the park.
- `src/app/app.js`: the camera flights (aerial view → sector → your seat), picking, cart, checkout and QR tickets.

## Blender pipeline

```powershell
npm run bake
```
1. `tools/export-shell.mjs` exports the stadium geometry (`build/shell.obj`), a pitch surface for bounce light, and the light rig (`build/lights.json`: 66 floodlight spots on the roof ring, 240 plaza lamps).
2. `blender/bake_ao.py` runs Blender 5.3 headless with Cycles and bakes two layers into vertex colours:
   - **Color**: ambient occlusion (soft contact shadows)
   - **Light**: full lighting from the floodlights, plaza lamps and moon, including light bounced off the green pitch and real shadows
3. It exports `public/models/stadium_shell.glb` (Draco-compressed) plus `stadium_shell.json` (the light scale). On a laptop CPU at 128 samples this takes a few minutes.
4. The site uses the baked light in place of real-time light on the architecture. If the GLB is missing, it falls back to the procedural model.

Run the bake again after any change to `geometry.js` or `shell.js`.

## Realism layers

- Photo-scanned PBR materials: concrete stands, plaza pavers, membrane weave
- A real HDRI night sky with Tashkent light pollution near the horizon, plus night-city reflections
- Volumetric floodlight beams, glare halos on every floodlight head, and haze inside the bowl that thickens as you move from the aerial view to your seat

## Turf

- **Mowing stripes** are computed in the shader from blades that lean in alternating directions. A stripe looks lighter when its blades lean away from you, so the stripes shift as the camera moves, like on TV.
- Two scales of colour variation plus drier patches and wear in the goalmouths.
- **3D grass**: 12 layered shells (4.5 cm tall, with dark roots, bright tips and a gentle sway). They switch on in the sector and seat views and fade out beyond about 40 m, so they cost almost nothing from far away.

## Stadium details

`src/app/details.js` adds the parts that make it read as a real, used building:
- aisle half-steps with yellow safety edges, centre handrails, and painted row numbers
- an entrance portal with a lit sector sign at the top of every sector
- a glass balustrade on the upper-tier front
- the players' tunnel, and both dugouts with team benches
- the fourth official's desk, corner flags, TV cameras and the main camera gantry
- waving Uzbekistan flags along the main plaza

## Live match

- **Match director** (`src/app/match.js`): the home side plays a **4-3-3** against a **4-2-3-1**.
- **Each attack lasts about a minute:**
  1. The opponent kicks off and the home side wins the ball (the very first attack starts from the keeper).
  2. About 40 s of patient possession is generated from a passing network: centre-backs, holding midfielder, full-backs, central midfielders and wingers, with carries and switches of play. It's different every time.
  3. One of four scripted final moves: right-wing cut-back, wall pass and through ball, right-side combination, or left-wing one-two with a curler.
- **Off the ball:** players keep a moving team shape, the two nearest defenders press, and the keeper dives.
- **After a goal:** the scorer runs to the corner with his arms out, nearby teammates join him, and the opponents stand dejected. The whole crowd jumps and roars. There's no on-screen text: the stadium screens just update the score and the minute.
- **Figures** (`src/app/figures.js`): articulated, instanced players and their procedural poses.

## Sound

`src/app/audio.js` plays real crowd recordings only, with no synthesis:
- a stadium ambience layer and a chatter layer, crossfaded so the loop point is never heard
- rhythmic cheering that rises while the home side is on the final attack
- a loud goal roar, with the background dipping underneath it

The speaker button turns sound on or off, and the choice is remembered.

## Credits

Crowd recordings: "Free Crowd Cheering Sounds" by [Gregor Quendel](https://www.gregorquendel.com), [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/), from [OpenGameArt](https://opengameart.org/content/free-crowd-cheering-sounds). They were loudness-normalised and re-encoded.


Textures and HDRIs from [Poly Haven](https://polyhaven.com) (CC0): `brushed_concrete_03`, `concrete_pavers_02`, `fabric_pattern_05`, `modern_buildings_night`, `kloppenheim_02_puresky`.

## Going live (real payments)

Right now the site runs in **demo mode**: sold seats and orders are stored in the browser, and no money moves. To go live:

1. Build a backend with the three endpoints described at the top of `src/app/api.js`: sold seats, create order, and order status.
2. Connect a merchant account with **Payme / Click / Uzum / Uzcard-Humo**. The `createOrder` call should return the provider's checkout URL.
3. Set `window.MILLIY_API = 'https://your-api'` before the app script loads. The demo banner then disappears.
4. Replace the demo fixtures in `src/app/data.js` with the real match calendar and prices.

Selling real tickets for Milliy Stadium needs an agreement with the stadium operator or the federation.
"# miliiy-stadium-ticket-sale" 
