import fs from 'fs'
const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
const d = j.data.detail
console.log(Object.keys(d).filter(k => !['snapshotData','nodes'].includes(k)))
for (const k of Object.keys(d)) {
  const v = d[k]
  if (typeof v === 'string' && v.length > 200) continue
  if (k === 'snapshotData') continue
  console.log(k, v)
}
