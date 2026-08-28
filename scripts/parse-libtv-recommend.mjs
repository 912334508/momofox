import fs from 'fs'
const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
const list = j.data.recommendList || []
for (const item of list.slice(0, 10)) {
  console.log({
    uuid: item.templateUuid,
    name: item.name?.slice(0, 50),
    nickname: item.nickname,
    coverUrl: item.coverUrl,
    finalOutput: item.finalOutput,
    likeCount: item.likeCount,
    updateAt: item.updateAt,
    tags: item.tags?.map((t) => t.tagLabel).filter(Boolean).slice(0, 3),
  })
}
