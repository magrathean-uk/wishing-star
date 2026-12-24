# Compressed texture probe

This experiment writes a KTX1 base mip from ImageMagick's DXT1 or DXT5 DDS encoder. Phaser 4 loads it through its native S3TC texture loader, with a PNG fallback. It does not change the game's loader.

From the repository root, pick samples that do not contain personal art. Outputs go to a disposable build directory.

```sh
node tools/art/compression-probe/encode.ts public/assets/ground/island/n/0_0.webp bc1 "$CLEAN_DEV_BUILDS/compression-probe"
node tools/art/compression-probe/encode.ts public/assets/atlas/objects-0.webp bc3 "$CLEAN_DEV_BUILDS/compression-probe"
cp tools/bot/texture-capabilities.ts "$CLEAN_DEV_BUILDS/compression-probe/probe.ts"
cp node_modules/phaser/dist/phaser.min.js "$CLEAN_DEV_BUILDS/compression-probe/phaser.js"
cp -R node_modules/playwright-core "$CLEAN_DEV_BUILDS/compression-probe/pw"
node "$CLEAN_DEV_BUILDS/compression-probe/probe.ts" "$CLEAN_DEV_BUILDS/compression-probe"
```

The encoder crops the upper-left 256 square pixels. BC1 composites alpha onto a green background and BC3 preserves alpha. The KTX file holds the rows from the bottom up, as Phaser 4 expects of compressed textures. PNG is the pixel reference. WebP is quality 90 from that same PNG and is a transfer-size comparison, not a matched-quality comparison. The probe serves only those samples and Phaser over loopback. It launches muted headless Chrome, labels the page TEST, draws each texture with Phaser, and writes `result.json`. The JSON reports the renderer and extensions, selected texture format, PNG and compressed WebGL pixel error, forced PNG fallback error, PNG/WebP/KTX file sizes, upload-call duration, loader completion timestamps and animation-frame intervals. All times include normal browser scheduling and timer resolution. GPU byte counts for these 256 by 256 samples are 32,768 for BC1, 65,536 for BC3 and 262,144 for RGBA8, excluding driver overhead.

For Edge use `--edge`, and ensure the fixture contains the script, Phaser, Playwright and six sample files. The same fixture can be copied to a separate test directory on the Dell through `the Windows test runner`. A successful run on a supported GPU should select `COMPRESSED_RGB_S3TC_DXT1_EXT` and `COMPRESSED_RGBA_S3TC_DXT5_EXT`, report no loader or GL errors, and show zero difference for the forced PNG fallback. A device without S3TC should choose IMG for the normal fallback path.

The PNG reference is taken from the already shipped WebP, so error estimates measure this conversion only. Check edges at native scale and on representative material before considering any production use. The probe does not test context restoration, mipmaps, texture atlases, every device, or scene transitions.

## Basis experiment

`basisTexture.ts` and `basis.worker.ts` read a KTX2 file with one image and one level through the Basis transcoder, and fall back to a PNG. The game never loads them. `basis-browser.ts` measures them in headless Chrome from a folder of samples and a folder with `basis_transcoder.js` and `basis_transcoder.wasm`, neither of which is in the repository:

```sh
node tools/art/compression-probe/basis-browser.ts <sample-dir> <transcoder-dir> <report.json>
```

`tests/basis-texture.test.ts` covers the limits on the input, the fallback and the worker.
