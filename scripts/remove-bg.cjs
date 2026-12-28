// Script to remove gray checkered background from logo JPG
// The logo is white content on a gray checker background
// Strategy: pixels with brightness > 180 (white/near-white) → keep white opaque
//           pixels with lower brightness (gray checker) → make transparent

const { Jimp } = require('jimp');
const path = require('path');
const fs = require('fs');

const INPUT = path.join(__dirname, '..', 'src', 'assets', 'logo.png');
const OUTPUT_PNG = path.join(__dirname, '..', 'src', 'assets', 'logo_transparent.png');

async function removeBackground() {
  console.log('Loading image...');
  const img = await Jimp.read(INPUT);
  const { width, height } = img.bitmap;
  console.log(`Image size: ${width}x${height}`);

  // Sample some background pixels to understand the threshold
  const samples = [];
  // Check corners (should be checker background)
  [[5,5],[width-5,5],[5,height-5],[width-5,height-5]].forEach(([x,y]) => {
    const color = img.getPixelColor(x, y);
    const r = (color >> 24) & 0xff;
    const g = (color >> 16) & 0xff;
    const b = (color >> 8) & 0xff;
    const brightness = (r + g + b) / 3;
    samples.push({ x, y, r, g, b, brightness });
  });
  console.log('Corner pixel samples:', samples);

  // Now process: make non-white pixels transparent
  // Corner brightness ~84-131 = gray checker background
  // White logo pixels brightness > 160
  const { data, width: w, height: h } = img.bitmap;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx + 0];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const brightness = (r + g + b) / 3;
      if (brightness > 160) {
        data[idx + 3] = 255; // keep white, fully opaque
      } else {
        // Make transparent
        data[idx + 0] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 0;   // fully transparent
      }
    }
  }

  await img.write(OUTPUT_PNG);
  console.log('Saved transparent PNG to:', OUTPUT_PNG);
  
  // Now read back and convert to base64
  const pngBuf = fs.readFileSync(OUTPUT_PNG);
  const b64 = pngBuf.toString('base64');
  const tsContent = `export const SHOP_LOGO_DATA_URL = 'data:image/png;base64,${b64}';\n`;
  
  const tsPath = path.join(__dirname, '..', 'src', 'assets', 'logoBase64.ts');
  fs.writeFileSync(tsPath, tsContent, 'utf8');
  console.log('Updated logoBase64.ts, size:', tsContent.length);
  console.log('Done!');
}

removeBackground().catch(console.error);
