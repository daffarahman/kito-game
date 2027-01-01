import sharp from 'sharp';

const png = { adaptiveFiltering: true, compressionLevel: 9 };
const icon = size => `public/icons/kito-${size}.png`;

// The square Sopwith photograph comes from scripts/models/covers.html.
const source = sharp(icon(512));
for (const size of [64, 180, 192]) {
  await source.clone().resize(size).png(png).toFile(size === 64 ? 'public/icons/favicon.png' : icon(size));
}

// Keep the outer wing tips and the corner logo inside a circular mask.
await source.resize(328).extend({ top: 92, bottom: 92, left: 92, right: 92, background: 'white' })
  .png(png).toFile(icon('maskable'));
