# Island artwork

The scene geometry, cast, articulated movement, weather, effects and 3D props live in [the renderer](../src/game/three). The camera can move around them in photo mode. The eight texture sources below were made with the built-in ImageGen tool. The game loads the WebP files in [the texture folder](../src/game/three/textures). The generation prompts follow verbatim. Re-running a prompt can produce different pixels.

## Compare the cast

The [character builders](../src/game/three/cast) follow the existing [character sheets](../art/src/chars). They define the visible models, joint positions and costume details in code. The game still selects them using its original character IDs. It can change clothes for the season or show equipped armour without changing the saved identity.

Run `THREE_BROWSER=chrome npm run cast:3d` to check the models against all 79 original drawings. In `test-results/three/cast.png`, each panel begins with the drawing and continues with front, side and rear views of the live mesh. `test-results/three/heroes.png` shows the 14 playable characters. Check silhouettes, expressions, eye lines, visible seams, hats, props and where the feet touch the ground. Check the actual movement and close-ups in game as well.

## Pictures from the 3D models

The title, equipment, dialogues and menu previews draw live models. The smaller stickers, map and 32 destination pictures are baked from those same meshes. After changing a model or adding new content, regenerate the affected sheets from the repository root. The commands use the local Chrome installation and write the finished files to `src/game/three/textures`.

```sh
THREE_BROWSER=chrome npm run faces:3d
THREE_BROWSER=chrome npm run stickers:3d
THREE_BROWSER=chrome npm run chart:3d
THREE_BROWSER=chrome npm run postcards:3d
```

| File | Source | Rebuild after changes to |
| --- | --- | --- |
| `faces.webp` and `faces.json` | [Portrait camera](../tools/art/three-face-sheet.ts) | The cast, their costumes or available face names |
| `items.webp` and `items.json` | [Item camera](../tools/art/three-sticker-sheet.ts) | Tools, inventory items or furniture |
| `places.webp` and `places.json` | [Scenery camera](../tools/art/three-sticker-sheet.ts) | Sticker art, trees or buildings |
| `chart.webp` | [Island survey](../tools/art/three-survey.ts) | Terrain, tracks or object placement |
| `postcards.webp` and `postcards.json` | [Destination camera](../tools/art/three-photographer.ts) | Visits, practice rounds, scenery, lighting or camera poses |

The iPad and hosted 3D builds include a second copy of the eight ground and foliage maps in [ASTC format](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_compressed_texture_astc). The browser checks for 4 × 4 sRGB support before requesting these files. It falls back to the original images if a map is missing or unreadable. Local HTML files use the original images directly.

After changing a source listed in [sources.json](../src/game/three/textures/astc/sources.json), put [Arm astcenc](https://github.com/ARM-software/astc-encoder/releases/tag/5.7.1) on the path or set `ASTCENC` to the executable. Run `npm run astc:3d` and include the refreshed files. The encoder runs only when rebuilding this artwork. The compression tests check the source hashes, tile dimensions and mip levels.

The destination camera opens each stop in a fresh in-memory game, advances it for a fixed number of ticks and renders a frame without the HUD. Inspect the individual pictures in `test-results/three/postcards/`. These shots use the built-in neutral story and never touch browser saves.

Check the journal, the bag, the hotbar and the map in the [playable build](3d-preview.md) after regenerating. A browser or driver change can alter antialiasing. Commit the affected pictures together with their frame indexes.

## Slow connections

[Small texture copies](../src/game/three/textures/small) are embedded in the 3D code. They cover the ground, trees and walls until the full images arrive. After changing the source artwork, run `node tools/art/three-surfaces.ts` to regenerate them. The offline game already includes the full images.

## ImageGen source prompts

### Ground

[`ground.webp`](../src/game/three/textures/ground.webp) · 1254 × 1254 pixels

```text
Use case: stylized-concept. Asset type: professional tileable ground albedo atlas for an original 3D storybook village game. Create ONE SQUARE image, 2048x2048, exact 2-by-2 grid of FOUR square game textures meeting precisely at the horizontal and vertical centre lines, no margins or dividers. Every quadrant is its own perfectly repeating seamless material swatch filling its square edge to edge at the same scale, each swatch depicts 4 metres square. Straight down orthographic, no perspective. Exquisite art-directed, tactile painterly photorealism like hand-finished scan materials with fine detail and subtle irregularities, believable natural proportions. TOP LEFT: a verdant, deep soft moss green meadow of tiny grass blades and dense clover leaflets, very occasional straw tufts, calm and lush with subtle warm and cool variations. TOP RIGHT: packed warm umber village walking trail, tiny flint pebbles in dry ochre clay and dusty earth, no grass, no wheel tracks. BOTTOM LEFT: traditional small irregular old reclaimed cobblestones, grey taupe and muted mauve, 15 to 18 cobbles across, rough hewn rounded rectangular granite stones pressed tightly together in irregular offset horizontal bands, earth and hints of moss between the stones. BOTTOM RIGHT: natural settled fresh white snow, gently dimpled and textured ice crystals, chilly blue-grey mottling, very subtle powdery variations, fills square completely. Each material homogeneous, continuous, no obvious landmarks. Flat neutral diffuse lighting, zero directional lighting, no shadows from anything above, no objects, no paths cutting across, no borders, no text, no label, no vignetting, no frame.
```

### Building materials

[`materials.webp`](../src/game/three/textures/materials.webp) · 1254 × 1254 pixels

```text
Use case: stylized-concept. Asset type: seamless PBR material albedo for an original fantasy village game. One square texture page, exact 2x2 GRID of four equal size square materials. Each quadrant completely filled by one homogeneous continuous surface, with sharp boundaries between the quadrants at the image centre. No borders, margins, bevels or separators. Very high-resolution delightful tactile painterly realism like an expensive scan hand-graded for a premium storybook video game. All materials are seen straight down, orthographic, no perspective, no directional shadow, neutral colour and light. TOP LEFT is a 4 metre square of soft warm pale dune sand with very delicate wind ripples and scattered little flecks of quartz, no shells, no stones. TOP RIGHT is a 4 metre square of honey chestnut cottage floor, medium oak rich oiled wooden floorboards, twelve boards across, running perfectly horizontal, long lengths, tiny nail holes, worn edges, occasional knot, natural grain. BOTTOM LEFT is a 4 metre square of rugged dark grey and slate blue natural rock cliff, exquisite cracked irregular scales of rock and traces of pale lichen. BOTTOM RIGHT is a 4 metre square of dark damp brown churned soil with fine grains and some gravel and twigs, natural rich earth. All materials tile independently and seamlessly, avoid distinctive features that draw the eye. No objects whatsoever, no labels, no text, no seams between quadrants apart from material changes.
```

### Volcanic rock, shingle, forest floor and riverbed

[`wilds.webp`](../src/game/three/textures/wilds.webp) · 1254 × 1254 pixels

```text
Use case: stylized-concept. Asset type: seamless physically based diffuse ground colour atlas for an original 3D storybook adventure. Generate ONE SQUARE high resolution image, an EXACT 2 by 2 square grid of four different terrain materials. Each material fills one quarter to the last pixel, precisely meeting at 50 percent across and 50 percent down. NO seams, margins, grid lines, labels, writing, text or borders. The camera looks straight down. No horizon, no perspective tilt. Exquisite hand-painted realism with the fine grain and tactile colour of a premium material scan, neutral non-directional lighting. Each quadrant represents about 4 by 4 metres. TOP LEFT is cooled volcanic ground composed of naturally fractured plates of slate-coloured charcoal basalt, black cracks, dusty ash and angular dark stones. Some of the narrow fissures carry a hint of deep burnt copper, never bright red. TOP RIGHT is sunny beach shingle, newly exposed damp buff sand with a gently varying mix of pale small tumbled pebbles, white chips of broken shells, honey, pale coral, pinks, soft taupes, occasional dark flecks. Everything very small, many hundreds of tiny fragments. No large stones, no water. BOTTOM LEFT is a deep green mossy conifer forest floor scattered with copper beech leaves, pine needles, lichen, tiny twigs, little patches of fern shoots, richly textured dark umber earth. BOTTOM RIGHT is the shallow bed of a stream with small smooth rounded pebble stones (about 24 to 30 pebbles across) in muted cool grey, subtle jade greens, smoky slate, warm soft earth and dull white, no water visible. Each of these four materials must be homogeneous across its square, with extremely subtle tonal variation and fine crisp surface detail, no focal points. Avoid a shiny appearance. No shadows from objects above. No vehicles, buildings, people, UI, photos of props, roads or manmade items. No vignette, no large cracks crossing an entire tile.
```

### Leaf clusters

[`foliage.webp`](../src/game/three/textures/foliage.webp) · 1254 × 1254 pixels

```text
Make an original finely detailed photorealistic botanical texture atlas for close up miniature 3D game foliage. Perfect square, 2 by 2 equal square grid, FOUR SEPARATE isolated plants ONLY, on fully transparent background with fine cut-out alpha, ample transparent gutter around each, NO TEXT, no lines, shadows, floor, horizon, pots, or labels. Textures for individual branching 3D tree parts in a cosy cinematic adventure, high resolution. Four plants uniformly lit by soft overcast light, all sharp, texture visible on leaves, natural greens and dark little branches. At the TOP LEFT, one broad spreading small spray of dense ENGLISH OAK foliage with many distinct little mossy and olive green oval leaves at various angles on forked delicate brown twigs, clear individual leaves at edges, stem base centred at the BOTTOM of the quadrant. At the TOP RIGHT, one detailed wide NORDIC SPRUCE branch with several graceful spreading secondary smaller twigs bristling with individual dark evergreen bluish needles. Stem at the BOTTOM centre, branch pointing up. At the BOTTOM LEFT, a thick tuft of fine meadow grass with many varied bending blades, scattered wild grass seed heads, rich meadow green, dark bases in a horizontal row at bottom, golden green pointed tips reaching up. BOTTOM RIGHT a clump of wild flowering pink red and tiny cream daisies on slender stems and dark green small oval leaves, loose upright bushy growth, stem bases all aligned at the bottom. All four individual organic shapes are square-ish, each occupies 87% of its own square, plants must not overlap, all fully in frame. Exquisite organic natural shapes, real plant surfaces like botanical scans, ready to map onto 3D foliage. Keep background transparent.
```

### Title lettering

[`title.webp`](../src/game/three/textures/title.webp) · 1611 × 976 pixels

```text
Create an original, gorgeous professional painted fantasy adventure video game title logotype, as a transparent PNG, for a magical children's storybook winter woodland adventure. This must read EXACTLY “Amelia and the Wishing Star”. Transparent background. The title lettering itself is the entire image with no illustrated backdrop, no scene, no character. Tight, balanced composition, roughly 1.65:1 landscape width to height. The first line says “Amelia”, very large, mixed case with an exquisite sweeping capital A, high-contrast hand-lettered whimsical storybook roman lettering, lyrical flourishes, warm ivory faces catching buttery gold light along the edges, subtle bevels, narrow antique gold outline, deep petrol blue keyline and a rich tight navy shadow. The second line says “and the”, very small and elegantly centred, in pale gold italic lettering between two thin ornamented gold dividers with a tiny four-point sparkle at each end. The third and bottom line says “Wishing Star” in the same large highly legible ornate mixed-case hand-lettering as Amelia, all on a single baseline which curves gently and gracefully, the W and S have beautiful flowing swashes. A single joyful, five-point luminous golden wishing star nestled above the end of Amelia, with a graceful arched streak of tiny golden sparkles passing overhead like a comet. Delicate little gilded filigree glints at the foot. Readable, iconic, professionally designed, clean crisp silhouettes, high budget, magical gilded carved letterpress, gold trim, royal navy inner shadows, glowing honey and ivory. Preserve the translucent quality of light around star. Ensure all letters and swashes are fully inside the transparent canvas. Do not add any other words, badges, watermark, crest, frame, scenery, black rectangle, plate or background.
```

### Shrub cover

[`hedge.webp`](../src/game/three/textures/hedge.webp) · 768 × 768 pixels

```text
Generate a single square, SEAMLESS, edge-to-edge game texture for a lush shrub. Full-frame orthographic view directly into very dense leafy undergrowth. A tabletop width of about 1.4 metres. Hundreds of small, distinct, overlapping rich olive, mid green, and deep forest green leaves on the outside of a mature leafy hedge. Each individual leaf is tapered and slightly serrated, about 1/24 of the image width, with subtle veins, on sprays pointing in all directions. Realistic painterly nature in an exquisite 3D fairy-tale game. Slight layered variation, soft shadows between leaves, healthy leaves in body green, a few light yellow green tips. Detailed richly textured. NO flowers, no berries, no twigs, no sky, no holes, no pumpkins, no objects, no dirt, no borders or text. The shrub fills every pixel, uniformly detailed to all four edges. Neutral diffuse albedo lighting, no baked-in sun direction, no bright patches of light, no focal point, no vignette, evenly lit, everything sharply in focus. Must be a perfectly repeating texture in X and Y.
```

### Clouds for undiscovered areas

[`clouds.webp`](../src/game/three/textures/clouds.webp) · 1448 × 1086 pixels

```text
Create a beautiful original 4:3 landscape video game UI background texture. This is a rectangular sheet of illustrated fog of war for an heirloom celestial explorer's atlas in a children's autumn and winter storybook adventure. Show ONLY a delightfully painterly, continuous top-down aerial SEA OF CLOUDS on a flat full-bleed 4:3 chart. The clouds are a printed gouache and watercolour painting viewed directly face on with exquisite stipple and ink details on fine parchment grain. The palette is a luminous ivory, parchment champagne and warm cream, with receding mist forming pale muted powder-blue and soft sage-grey rolling shadows between occasional pillowy cloud banks. Gentle warm early morning light from upper left. Elegant fine engraved hairline metallic pale gold rhumb lines and a few tiny scattered four-point glints and dotted constellations floating faintly over clouds at edges. In the upper right corner only, include one modest, delicate, decorative eight-point star compass rose in muted gold and ink-teal. Centre of that compass at 91 percent of image width and 12 percent from top, diameter about 12 percent of image width, plain radial ornament with absolutely NO writing or letters. Keep it small. The overall effect is luminous, friendly, inviting and expensive. Quiet low contrast particularly in middle 65 percent, restrained visual detail as the actual playable terrain will be drawn on top. The edge clouds can be more sculpted than the centre. No actual map features, no land, no mountains, no trees, no ocean or blue sky, no boats, no people, no horizon, no buildings, no heavy border, no ripped edges, no dark vignette and NO typography or lettering anywhere. Render the painted paper flat edge-to-edge, no frame or outside objects, meeting all four edges.
```

### Journal paper

[`paper.webp`](../src/game/three/textures/paper.webp) · 1280 × 853 pixels

```text
An original printed endpaper texture for the inside leaves of an illustrated children's fantasy game journal, rectangular landscape 3:2. Flat scan, PAPER only, full bleed. The upper central 85 percent is nearly blank luminous warm vanilla ivory Bristol vellum with extremely fine paper fibres, natural irregular watercolour granulation, soft antique champagne and pale apricot mottling. Never grungy or dark. The very bottom 16 percent and lower corners have beautiful very subtle hand-painted layers of misty blue-grey and sage green pine forest in the distance, small dark evergreen silhouettes at bottom corners only, receding into pale atmospheric haze. Fade out to the cream of the page. A very faint cloud of stars and tiny golden speckles, a few filigree line-art gold four-point stars towards both upper corners, practically transparent. Restrained, understated, delicate, warm, high quality, expensive picture-book print, like a softly inked watermark. Very very pale so ALL text printed on top later will be readable. All colours extremely light and desaturated, especially in the central 80 percent. The entire page is covered by continuous cream card stock, right up to frame. NO edge or border, no binding, no rolled corners, no perspective, no shadows, no background, no drawing in centre, no people or animals, no buildings, no symbols in the centre, absolutely NO letters, NO numbers, NO writing or text anywhere.
```
