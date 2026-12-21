// This entry is only used by the optional, single-file local preview.
// Phaser's SVG loader wants a document URL. Avoid a file:// request for it.
import { BRAND } from '../../src/game/assets.ts';
import watermark from '../../public/assets/brand/magrathean.svg?raw';

BRAND.url = URL.createObjectURL(new Blob([watermark], { type: 'image/svg+xml' }));
await import('../../src/main.ts');
