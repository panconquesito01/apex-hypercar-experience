// Hoja de contacto: node tools/shared/montage.mjs <salida.jpg> <columnas> <imágenes...>
import sharp from 'sharp'; const [out, cols, ...f] = process.argv.slice(2), n = +cols, w = Math.floor(1960 / n), h = Math.round(w * 9 / 16);
await sharp({ create: { width: w * n, height: h * Math.ceil(f.length / n), channels: 3, background: '#000' } }).composite(await Promise.all(f.map(async (p, i) => ({ input: await sharp(p).resize(w, h).toBuffer(), left: (i % n) * w, top: Math.floor(i / n) * h })))).jpeg({ quality: 88 }).toFile(out);
