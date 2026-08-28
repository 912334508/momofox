import fs from 'fs'
const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
const r = j.data.recommendList[0]
console.log(Object.keys(r))
console.log({ avatar: r.avatar, nickname: r.nickname, userTags: r.userTags })
