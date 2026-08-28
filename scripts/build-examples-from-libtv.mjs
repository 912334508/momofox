import fs from 'fs'

function parseLibtvDate(s) {
  const m = s?.match(/(\d{4})年(\d{2})月(\d{2})日\s+(\d{2}):(\d{2})/)
  if (!m) return '2026-08-27T12:00:00.000Z'
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00.000Z`
}

function mapTags(tags) {
  return (tags || [])
    .map((t) => t.tagLabel?.trim())
    .filter((label) => label && label.length <= 12 && !label.endsWith(' '))
    .slice(0, 3)
}

function mapItem(raw, overrides = {}) {
  const verified = (raw.userTags || []).some((t) => t.verifyLevel >= 1)
  const tags = mapTags(raw.tags)
  const cover = overrides.coverUrl || raw.coverUrl
  const video = raw.finalOutput
  const slides = []
  if (video && /\.(mp4|mov|webm)(\?|$)/i.test(video)) {
    slides.push({ type: 'video', src: video, poster: cover })
  } else if (cover) {
    slides.push({ type: 'image', src: cover })
  }
  return {
    id: overrides.id || `ex-${raw.templateUuid.slice(0, 8)}`,
    title: raw.name,
    author: raw.nickname || 'LibTV',
    authorAvatar: overrides.authorAvatar || raw.avatar,
    verified,
    hasAiContent: true,
    clicks: Math.max(raw.likeCount || 0, 1) * 420,
    updatedAt: parseLibtvDate(raw.updateAt),
    img: overrides.img || cover,
    tags: tags.length ? tags : ['AI短片'],
    slides: slides.length ? slides : [{ type: 'image', src: cover }],
  }
}

const j = JSON.parse(fs.readFileSync('f:/HTML/filmflow-client-原型/.tmp-libtv-detail.json', 'utf8'))
const detail = j.data.detail

const prometheus = mapItem(detail, {
  id: 'ex-prometheus',
  img: '/examples/libtv-prometheus/cover.jpg',
  authorAvatar: '/examples/libtv-prometheus/avatar.jpg',
  coverUrl: '/examples/libtv-prometheus/cover.jpg',
})

const recommend = (j.data.recommendList || []).map((item) => mapItem(item))

const examples = [prometheus, ...recommend]
fs.writeFileSync(
  'f:/HTML/filmflow-client-原型/src/data/mock/examples.json',
  JSON.stringify(examples, null, 2) + '\n',
  'utf8',
)
console.log('written', examples.length, 'examples')
console.log('first', examples[0].title.slice(0, 40))
