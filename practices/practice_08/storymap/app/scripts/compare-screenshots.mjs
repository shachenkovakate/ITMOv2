import sharp from "sharp";
import pixelmatch from "pixelmatch";
import { writeFile } from "node:fs/promises";
const [expected, actual, output, maxRatio = "0.002"] = process.argv.slice(2);
if (!expected || !actual || !output)
  throw new Error(
    "Usage: node scripts/compare-screenshots.mjs expected.jpg actual.jpg diff.png [maxRatio]",
  );
const decode = (path) =>
  sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const [a, b] = await Promise.all([decode(expected), decode(actual)]);
if (a.info.width !== b.info.width || a.info.height !== b.info.height)
  throw new Error("Viewport mismatch: capture both at the same size");
const { width, height } = a.info;
const diff = Buffer.alloc(width * height * 4);
const pixels = pixelmatch(a.data, b.data, diff, width, height, {
  threshold: 0.1,
  includeAA: false,
});
await sharp(diff, { raw: { width, height, channels: 4 } })
  .png()
  .toFile(output);
const result = {
  expected,
  actual,
  width,
  height,
  differentPixels: pixels,
  ratio: pixels / (width * height),
  maxRatio: Number(maxRatio),
  pass: pixels / (width * height) <= Number(maxRatio),
};
await writeFile(
  output.replace(/\.png$/, ".json"),
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
