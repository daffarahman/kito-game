import sharp from 'sharp';

// Keep the tab, iOS Home Screen and installed app on the same artwork.
const source = 'public/kito-favicon-turquoise.png';
const png = { adaptiveFiltering: true, compressionLevel: 9 };
for (const size of [180, 192, 512]) {
  await sharp(source).resize(size, size).png(png).toFile(`public/kito-turquoise-${size}.png`);
}

// The badge in the bottom right needs extra space inside circular masks.
const inset = 80;
await sharp(source).resize(512 - inset * 2)
  .extend({ top: inset, right: inset, bottom: inset, left: inset, background: '#101b27' })
  .png(png).toFile('public/kito-turquoise-maskable.png');
