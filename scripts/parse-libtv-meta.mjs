import fs from 'fs'
const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
const d = j.data.detail
console.log({
  name: d.name,
  description: d.description,
  coverUrl: d.coverUrl,
  finalOutput: d.finalOutput,
  authorName: d.authorName,
  authorAvatar: d.authorAvatar,
  viewCount: d.viewCount,
  likeCount: d.likeCount,
  updateTime: d.updateTime,
  createTime: d.createTime,
  tags: d.tags,
  hasAiContent: d.hasAiContent,
})
console.log('recommend count', j.data.recommendList?.length)
if (j.data.recommendList?.[0]) {
  console.log('recommend[0]', {
    name: j.data.recommendList[0].name,
    coverUrl: j.data.recommendList[0].coverUrl,
    finalOutput: j.data.recommendList[0].finalOutput,
  })
}
