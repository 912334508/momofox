import fs from 'fs'
const h = fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv.html', 'utf8')
const js = [...h.matchAll(/https:\/\/liblibai-web-static[^"']+\.js/g)].map((m) => m[0])
console.log('js files', js.length)
for (const url of js.slice(0, 15)) {
  try {
    const res = await fetch(url)
    const t = await res.text()
    const apis = [...t.matchAll(/\/api\/[a-zA-Z0-9_\/-]{3,60}/g)].map((m) => m[0])
    const libtv = [...t.matchAll(/libtv[^"']{0,80}/gi)].slice(0, 5)
    if (apis.length || libtv.length) {
      console.log('\n', url.split('/').pop())
      console.log([...new Set(apis)].slice(0, 15))
      libtv.forEach((m) => console.log(m[0]))
    }
  } catch (e) {
    console.log('fail', url)
  }
}
