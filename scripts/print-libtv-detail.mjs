import fs from 'fs'
const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
console.log(JSON.stringify(j, null, 2))
