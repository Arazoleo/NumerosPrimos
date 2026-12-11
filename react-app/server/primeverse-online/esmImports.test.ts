import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * As functions em `api/` rodam na Vercel como ESM puro, sem bundle: o Node não
 * resolve import relativo sem extensão e a function cai com ERR_MODULE_NOT_FOUND.
 * Percorre todo o grafo a partir de `api/*.ts` e exige `.js` em cada import relativo.
 */
const root = path.resolve(__dirname, '../..')
const IMPORT = /(?:import|export)\s[^'"]*?from\s*(['"])(\.{1,2}\/[^'"]+)\1|import\s*\(\s*(['"])(\.{1,2}\/[^'"]+)\3\s*\)/g

function walkServerGraph() {
  const queue = readdirSync(path.join(root, 'api'))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .map((file) => path.join(root, 'api', file))
  const seen = new Set<string>()
  const problems: string[] = []
  while (queue.length > 0) {
    const file = queue.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const specifier = match[2] ?? match[4]
      const where = `${path.relative(root, file)} → ${specifier}`
      if (!specifier.endsWith('.js')) {
        problems.push(where)
        continue
      }
      const source = path.resolve(path.dirname(file), specifier).replace(/\.js$/, '.ts')
      if (existsSync(source)) queue.push(source)
      else if (!existsSync(path.resolve(path.dirname(file), specifier))) problems.push(`${where} (não existe)`)
    }
  }
  return { files: seen.size, problems }
}

describe('imports ESM das functions da Vercel', () => {
  it('todo import relativo alcançável a partir de api/ termina em .js', () => {
    const { files, problems } = walkServerGraph()
    expect(files).toBeGreaterThan(5)
    expect(problems).toEqual([])
  })
})
