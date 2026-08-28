import fs from 'fs'
import path from 'path'

const outDir = 'f:/HTML/filmflow-client-原型/public/examples/libtv-prometheus'
fs.mkdirSync(outDir, { recursive: true })

const assets = [
  {
    url: 'https://libtv-res.liblib.art/upload-images/5bfba5ffe39740b097218f35c0fdcb10/674b184ef0a3669c683d17cd9c2070d699c8c189.jpg',
    file: 'cover.jpg',
  },
  {
    url: 'https://libtv-res.liblib.art/upload-images/5bfba5ffe39740b097218f35c0fdcb10/4deb6ea63cd268652c45c60582178e5ff0703801.mp4',
    file: 'video.mp4',
  },
  {
    url: 'https://liblibai-online.liblib.cloud/img/5bfba5ffe39740b097218f35c0fdcb10/7d73d4fa636aadb28f967e5216c7d625c637085a87b957bc25a12244fdde2944.jpg',
    file: 'avatar.jpg',
  },
]

for (const { url, file } of assets) {
  const dest = path.join(outDir, file)
  process.stdout.write(`Downloading ${file}...\n`)
  const res = await fetch(url)
  if (!res.ok) {
    console.error('FAIL', file, res.status)
    continue
  }
  const buf = Buffer.from(await res.arrayBuffer())
  fs.writeFileSync(dest, buf)
  console.log('OK', file, buf.length, 'bytes')
}
