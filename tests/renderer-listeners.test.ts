import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import * as ts from 'typescript'

const RENDERER = join(__dirname, '..', 'src', 'renderer')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : []
  })
}

/**
 * Listener calls that leak: key2pad.off (it cannot find a callback that crossed contextBridge)
 * and key2pad.on whose unsubscribe is thrown away. A stored unsubscribe that is never called
 * is not caught.
 */
export function leakedListeners(fileName: string, text: string): string[] {
  const kind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && /(^|\.)key2pad$/.test(node.expression.getText(source))) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      if (node.name.text === 'off') found.push(`${fileName}:${line} key2pad.off`)
      const call = node.parent
      if (node.name.text === 'on' && ts.isCallExpression(call) && call.expression === node) {
        const parent = call.parent
        if (ts.isExpressionStatement(parent) || ts.isVoidExpression(parent)) {
          found.push(`${fileName}:${line} key2pad.on without its unsubscribe`)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('renderer listeners', () => {
  it('keeps the unsubscribe of every key2pad.on and never calls key2pad.off', () => {
    const found = sourceFiles(RENDERER).flatMap((path) =>
      leakedListeners(relative(RENDERER, path), readFileSync(path, 'utf-8'))
    )
    expect(found).toEqual([])
  })

  it.each([
    ['a bare call', 'window.key2pad.on(CH, fn)'],
    ['a call behind void', 'void window.key2pad.on(CH, fn)'],
    ['the old off', 'const u = window.key2pad.on(CH, fn); window.key2pad.off(CH, fn)']
  ])('flags %s', (_name, body) => {
    const text = `import { useEffect } from 'react'\nexport function C(): JSX.Element {\n  useEffect(() => { ${body} }, [])\n  return <div />\n}\n`
    expect(leakedListeners('Mutant.tsx', text)).toHaveLength(1)
  })

  it('accepts a stored or returned unsubscribe', () => {
    const text = `useEffect(() => { const u = window.key2pad.on(CH, fn); return () => u() }, [])\nuseEffect(() => window.key2pad.on(CH, fn), [])\nuseEffect(() => { return window.key2pad.on(CH, fn) }, [])\n`
    expect(leakedListeners('Fine.ts', text)).toEqual([])
  })
})
