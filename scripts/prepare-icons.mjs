import { join } from 'node:path';
import sharp from 'sharp';

const folder = process.argv[2];
const png = { adaptiveFiltering: true, compressionLevel: 9 };
const icon = size => `public/kito-04-turquoise-${size}.png`;

// Import the original game captures without changing their pixels. The round
// layout has its own badge position for platforms that mask launcher icons.
if (folder) {
  const originals = {
    512: 'Icons-512/Kito-04-Turquoise.png',
    192: 'Launcher/04-Turquoise/mipmap-xxxhdpi/ic_launcher.png',
    maskable: 'Round-layout-512/Kito-04-Turquoise.png',
  };
  for (const [size, file] of Object.entries(originals)) {
    await sharp(join(folder, file)).png(png).toFile(icon(size));
  }
}
await sharp(icon(512)).resize(180, 180).png(png).toFile(icon(180));
