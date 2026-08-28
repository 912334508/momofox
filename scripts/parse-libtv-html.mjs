import fs from 'fs'
const h = fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv.html', 'utf8')
const idx = h.indexOf('6997e82a')
console.log('idx', idx)
if (idx > 0) console.log(h.slice(idx - 200, idx + 500))

const urls = [...h.matchAll(/https:\/\/libtv-res[^"'\\s]+/g)]
console.log('libtv-res urls', urls.length)
;[...new Set(urls.map((m) => m[0]))].slice(0, 30).forEach((u) => console.log(u))

const apis = [...h.matchAll(/\/api\/[a-zA-Z0-9_\/-]{5,80}/g)]
console.log('apis in html', [...new Set(apis.map((m) => m[0]))].slice(0, 30))
