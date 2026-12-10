import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const projectRoot = process.cwd()
const externalFontHosts = ['fonts.googleapis.com', 'fonts.gstatic.com']

function collectCssFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name)

    if (entry.isDirectory()) return collectCssFiles(entryPath)
    return entry.isFile() && entry.name.endsWith('.css') ? [entryPath] : []
  })
}

describe('self-hosted fonts', () => {
  it('does not load fonts from external Google Fonts hosts', () => {
    const files = [
      join(projectRoot, 'index.html'),
      ...collectCssFiles(join(projectRoot, 'src')),
    ]

    for (const file of files) {
      const contents = readFileSync(file, 'utf8')

      for (const host of externalFontHosts) {
        expect(
          contents,
          `${relative(projectRoot, file)} references ${host}`
        ).not.toContain(host)
      }
    }
  })
})
