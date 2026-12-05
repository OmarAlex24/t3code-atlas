import sharp from "sharp";
const [a, b, out] = process.argv.slice(2);
const [ma, mb] = await Promise.all([sharp(a).metadata(), sharp(b).metadata()]);
await sharp({ create: { width: ma.width + mb.width + 10, height: Math.max(ma.height, mb.height), channels: 3, background: "#f0f" } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: ma.width + 10, top: 0 }]).png().toFile(out);
