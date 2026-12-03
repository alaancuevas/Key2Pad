import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as ts from 'typescript'
import { IPC_CHANNELS } from '../src/shared/types'

const HANDLERS = join(__dirname, '..', 'src', 'main', 'ipc', 'handlers.ts')

// Written out on purpose: a new profile channel has to be added here too.
const GUARDED_PROFILE_CHANNELS = [
  'PROFILE_LIST',
  'PROFILE_LOAD',
  'PROFILE_GET',
  'PROFILE_GET_ACTIVE',
  'PROFILE_FLAGS',
  'PROFILE_SAVE',
  'PROFILE_DELETE',
  'PROFILE_LIST_DELETED',
  'PROFILE_RESTORE',
  'PROFILE_PURGE',
  'PROFILE_RESET_DEFAULT',
  'PROFILE_CAPTURE',
  'PROFILE_IMPORT',
  'PROFILE_EXPORT',
  'PROFILE_EXPORT_CHECK',
  'PROFILE_IMPORT_CONFIRM',
  'PROFILE_IMPORT_CANCEL'
]

type Handler = ts.ArrowFunction | ts.FunctionExpression

/** Every ipcMain.handle(IPC_CHANNELS.X, fn) in handlers.ts, by channel key. */
function findHandlers(): Map<string, Handler> {
  const source = ts.createSourceFile(HANDLERS, readFileSync(HANDLERS, 'utf-8'), ts.ScriptTarget.Latest, true)
  const found = new Map<string, Handler>()
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(source) === 'ipcMain.handle' &&
      node.arguments.length === 2 &&
      ts.isPropertyAccessExpression(node.arguments[0]) &&
      node.arguments[0].expression.getText(source) === 'IPC_CHANNELS'
    ) {
      const fn = node.arguments[1]
      if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) found.set(node.arguments[0].name.text, fn)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** Text of the guard problem, or null when the first statement is the sender check. */
function guardProblem(fn: Handler): string | null {
  const param = fn.parameters[0]
  if (!param || !ts.isIdentifier(param.name) || param.name.text.startsWith('_')) {
    return 'the handler does not read its event'
  }
  if (!fn.body || !ts.isBlock(fn.body) || fn.body.statements.length === 0) return 'the handler has no body'
  const first = fn.body.statements[0]
  const expected = `!isTrustedSender(${param.name.text}.senderFrame)`
  if (!ts.isIfStatement(first) || first.expression.getText().replace(/\s+/g, '') !== expected) {
    return `the first statement is not "if (${expected})"`
  }
  return null
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return full.endsWith('.ts') ? [full] : []
  })
}

describe('IPC sender guard', () => {
  it('lists every profile channel', () => {
    const declared = Object.entries(IPC_CHANNELS)
      .filter(([, value]) => value.startsWith('profile:'))
      .map(([key]) => key)
      .sort()
    expect([...GUARDED_PROFILE_CHANNELS].sort()).toEqual(declared)
  })

  it.each(GUARDED_PROFILE_CHANNELS)('%s checks the sender before anything else', (channel) => {
    const handler = findHandlers().get(channel)
    if (!handler) throw new Error(`Missing handler for ${channel}`)
    expect({ channel, problem: guardProblem(handler) }).toEqual({ channel, problem: null })
  })

  it('opens file dialogs only with the async API', () => {
    const offenders = sourceFiles(join(__dirname, '..', 'src', 'main')).filter((file) =>
      /show(Open|Save|MessageBox)DialogSync/.test(readFileSync(file, 'utf-8'))
    )
    expect(offenders).toEqual([])
  })
})
