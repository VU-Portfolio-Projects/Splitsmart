// Renders the PWA icons from the logo: two half-circles, one white, one marigold,
// on jade. Run with `node scripts/icons.mjs` after changing the design.
import sharp from "sharp";

const logo = (size, pad) => {
  const r = (size / 2) * (1 - pad);
  const c = size / 2;
  const gap = size * 0.03;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="#0f6e5a"/>
  <path d="M${c - gap} ${c - r}a${r} ${r} 0 0 0 0 ${2 * r}z" fill="#ffffff"/>
  <path d="M${c + gap} ${c - r}a${r} ${r} 0 0 1 0 ${2 * r}z" fill="#f5a524"/>
</svg>`);
};

for (const [file, size, pad] of [
  ["public/icon-192.png", 192, 0.42],
  ["public/icon-512.png", 512, 0.42],
  ["public/icon-maskable-512.png", 512, 0.55],
  ["src/app/apple-icon.png", 180, 0.45],
]) {
  await sharp(logo(size, pad)).png().toFile(file);
  console.log("wrote", file);
}
