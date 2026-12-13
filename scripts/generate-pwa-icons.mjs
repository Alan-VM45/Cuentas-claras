import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const logo = await readFile(new URL('../public/logo.svg', import.meta.url))
const outputPath = (filename) => fileURLToPath(new URL(`../public/${filename}`, import.meta.url))

await sharp(logo).resize(192, 192).png().toFile(outputPath('pwa-192.png'))
await sharp(logo).resize(512, 512).png().toFile(outputPath('pwa-512.png'))
await sharp(logo).resize(180, 180).png().toFile(outputPath('apple-touch-icon.png'))

const safeLogo = await sharp(logo).resize(410, 410).png().toBuffer()
await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: '#14b8a6',
  },
})
  .composite([{ input: safeLogo, left: 51, top: 51 }])
  .png()
  .toFile(outputPath('pwa-maskable-512.png'))
