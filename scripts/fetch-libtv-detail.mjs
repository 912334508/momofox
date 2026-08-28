import fs from 'fs'

const url =
  'https://api.liblib.tv/api/community/project/template/detail?projectTemplateUuid=6997e82a18334655b312bcc0a6f5df40&withRecommendList=true'

const res = await fetch(url)
const j = await res.json()
fs.writeFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', JSON.stringify(j, null, 2))
console.log('status', res.status)
const data = j.data ?? j
console.log('keys', Object.keys(data))
console.log(JSON.stringify(data, null, 2).slice(0, 12000))
