import fs from 'fs'
import path from 'path'

const root = 'f:/HTML/filmflow-client-原型/src/components/canvas'
const reps = [
  [/background:\s*#8b5cf6/g, 'background: var(--primary)'],
  [/background:\s*#6366f1/g, 'background: var(--primary)'],
  [/background:\s*#7c3aed/g, 'background: var(--primary)'],
  [/border-color:\s*#818cf8/g, 'border-color: var(--primary-border)'],
  [/border-color:\s*#8b5cf6/g, 'border-color: var(--primary)'],
  [/border-color:\s*#6366f1/g, 'border-color: var(--primary)'],
  [/border-color:\s*#7c3aed/g, 'border-color: var(--primary)'],
  [/color:\s*#8b5cf6/g, 'color: var(--primary)'],
  [/color:\s*#7c3aed/g, 'color: var(--primary)'],
  [/color:\s*#6366f1/g, 'color: var(--primary)'],
  [/box-shadow:\s*0 0 0 1px #8b5cf6/g, 'box-shadow: 0 0 0 1px var(--primary)'],
  [/accent-color:\s*#7c3aed/g, 'accent-color: var(--primary)'],
  [/var\(--nav-active-solid,\s*#6366f1\)/g, 'var(--primary)'],
  [/var\(--nav-active-solid,\s*#8b5cf6\)/g, 'var(--primary)'],
  [/var\(--nav-active-solid,\s*#7c3aed\)/g, 'var(--primary)'],
  [/var\(--nav-active-solid,\s*#818cf8\)/g, 'var(--primary-border)'],
  [
    /var\(--nav-item-active,\s*linear-gradient\(90deg,\s*#ec4899,\s*#8b5cf6\)\)/g,
    'var(--primary)',
  ],
  [/var\(--ff-credit-gem,\s*#8b5cf6\)/g, 'var(--primary)'],
  [/color-mix\(in srgb,\s*#8b5cf6/g, 'color-mix(in srgb, var(--primary)'],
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
