import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const source = process.argv[2];
const target = process.argv[3];
if (!source || !target) throw new Error("Specify the input directory and output directory");
fs.mkdirSync(target, { recursive: true });
for (let i = 0; i <= 37; i++) {
  const file = path.join(source, "final-" + i + ".png");
  if (!fs.existsSync(file)) continue;
  const dest = path.join(target, (i === 37 ? "detail" : i) + ".webp");
  const quality = i === 37 ? 92 : i === 0 ? 90 : i % 18 === 0 ? 88 : 85;
  await sharp(file).webp({ quality, effort: 5 }).toFile(dest);
  if (i === 37) {
    await sharp(file).resize(1440).webp({quality:90}).toFile(path.join(target, "detail-small.webp"));
  }
}
await sharp(path.join(source, "shadow.png")).resize(960).webp({quality:78,alphaQuality:100,effort:6}).toFile(path.join(target, "shadow.webp"));
