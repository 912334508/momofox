import fs from 'fs'
import path from 'path'

const root = 'f:/HTML/filmflow-client-原型/src/components/canvas'

const reps = [
  [
    /background: var\(--ff-action-bg\);\s*\n\s*color: #fff;/g,
    'background: var(--ff-action-bg);\n  color: var(--primary-fg);',
  ],
  [
    /background: var\(--primary\);\s*\n\s*color: #fff;/g,
    'background: var(--primary);\n  color: var(--primary-fg);',
  ],
  [/color: #fff;\s*\n\s*border-color: transparent;\s*\n\s*background: var\(--primary\)/g,
    'color: var(--primary-fg);\n  border-color: transparent;\n  background: var(--primary)'],
]

function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f)
    if (fs.statSync(p).isDirectory()) walk(p)
    else if (p.endsWith('.vue')) {
      let t = fs.readFileSync(p, 'utf8')
      const orig = t
      for (const [a, b] of reps) t = t.replace(a, b)
      if (t !== orig) {
        fs.writeFileSync(p, t)
        console.log('updated', p)
      }
    }
  }
}

walk(root)
