import { app } from 'electron'
import { join } from 'path'
import { promises as fsPromises } from 'fs'
import { execFile } from 'child_process'

const DEFAULT_CLI_PATH = 'C:\\Program Files\\Nefarius Software Solutions\\HidHide\\x64\\HidHideCLI.exe'
const ALT_CLI_PATHS = [
  'C:\\Program Files\\Nefarius Software Solutions\\HidHide\\HidHideCLI.exe',
  'C:\\Program Files (x86)\\Nefarius Software Solutions\\HidHide\\x64\\HidHideCLI.exe'
]

export interface HidHideResult {
  success: boolean
  error?: string
  stdout?: string
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fsPromises.access(p)
    return true
  } catch {
    return false
  }
}

let cachedCliPath: string | null = null

export async function findHidHideCli(): Promise<string | null> {
  if (cachedCliPath && await fileExists(cachedCliPath)) return cachedCliPath
  const candidates = [DEFAULT_CLI_PATH, ...ALT_CLI_PATHS]
  for (const c of candidates) {
    if (await fileExists(c)) {
      cachedCliPath = c
      return c
    }
  }
  cachedCliPath = null
  return null
}

export async function isHidHideInstalled(): Promise<boolean> {
  return (await findHidHideCli()) !== null
}

function psQuote(s: string): string {
  // Escape single quotes for PowerShell single-quoted strings: ' becomes ''
  return `'${s.replace(/'/g, "''")}'`
}

function runDirect(cliPath: string, args: string[]): Promise<HidHideResult> {
  return new Promise((resolve) => {
    execFile(cliPath, args, { windowsHide: true }, (error, stdout) => {
      if (error) {
        resolve({ success: false, error: error.message, stdout: stdout?.toString() })
      } else {
        resolve({ success: true, stdout: stdout?.toString() })
      }
    })
  })
}

function runElevated(cliPath: string, args: string[]): Promise<HidHideResult> {
  return new Promise((resolve) => {
    try {
      const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
      const psPath = join(systemRoot, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe')

      const argListPs = args.length > 0
        ? args.map(psQuote).join(',')
        : ''
      const argListClause = argListPs ? ` -ArgumentList ${argListPs}` : ''

      // Build PS command: launch HidHideCLI elevated, wait, propagate exit code.
      const psCommand =
        `$ErrorActionPreference='Stop'; ` +
        `$p = Start-Process -FilePath ${psQuote(cliPath)}${argListClause} -Verb RunAs -WindowStyle Hidden -PassThru -Wait; ` +
        `exit $p.ExitCode`

      const encodedCommand = Buffer.from(psCommand, 'utf16le').toString('base64')

      const psArgs = [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        encodedCommand
      ]

      execFile(psPath, psArgs, { windowsHide: true }, (error, stdout) => {
        if (error) {
          resolve({
            success: false,
            error: `HidHide elevation/exec failed: ${error.message}`,
            stdout: stdout?.toString()
          })
        } else {
          resolve({ success: true, stdout: stdout?.toString() })
        }
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      resolve({ success: false, error: `Failed to spawn elevated HidHideCLI: ${msg}` })
    }
  })
}

async function execCli(args: string[], opts: { elevated: boolean }): Promise<HidHideResult> {
  const cli = await findHidHideCli()
  if (!cli) return { success: false, error: 'HidHideCLI.exe not found. HidHide may not be installed.' }
  return opts.elevated ? runElevated(cli, args) : runDirect(cli, args)
}

/**
 * Register current Electron process in HidHide's whitelist so it can still
 * read the cloaked keyboard while other apps cannot.
 */
export async function registerCurrentApp(): Promise<HidHideResult> {
  const exePath = process.execPath
  return execCli(['--app-reg', exePath], { elevated: true })
}

export async function unregisterCurrentApp(): Promise<HidHideResult> {
  const exePath = process.execPath
  return execCli(['--app-unreg', exePath], { elevated: true })
}

/**
 * Hide a keyboard from non-whitelisted apps by its instance path (HID instance ID).
 * Also enables cloaking globally.
 */
export async function hideKeyboard(instancePath: string): Promise<HidHideResult> {
  if (!instancePath?.trim()) return { success: false, error: 'Empty instance path' }
  const res = await execCli(['--dev-hide', instancePath, '--cloak-on'], { elevated: true })
  return res
}

export async function unhideKeyboard(instancePath: string): Promise<HidHideResult> {
  if (!instancePath?.trim()) return { success: false, error: 'Empty instance path' }
  return execCli(['--dev-unhide', instancePath], { elevated: true })
}

export async function setCloak(enabled: boolean): Promise<HidHideResult> {
  return execCli([enabled ? '--cloak-on' : '--cloak-off'], { elevated: true })
}

function b64(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64')
}

// Defense-in-depth: reject instance paths containing characters outside the
// expected device-instance grammar. HidHide instance paths use only letters,
// digits, `\`, `#`, `&`, `_`, `{`, `}`, `-`, `.`. Anything else is rejected
// before being base64-encoded into the PowerShell payload.
const INSTANCE_PATH_RE = /^[A-Za-z0-9\\#&_{}.-]+$/
function sanitizeInstancePaths(paths: string[]): string[] {
  const clean: string[] = []
  for (const p of paths) {
    if (typeof p !== 'string') continue
    const t = p.trim()
    if (!t) continue
    if (!INSTANCE_PATH_RE.test(t)) {
      throw new Error(`Rejected unsafe instance path: ${t}`)
    }
    clean.push(t)
  }
  return clean
}

function buildApplyScript(cliB64: string, exeB64: string, devsB64: string, watchdogEncoded: string): string {
  return [
    `$ErrorActionPreference='Stop';`,
    `$cli = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${cliB64}'));`,
    `$exe = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${exeB64}'));`,
    `$devsJson = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${devsB64}'));`,
    `$devs = @($devsJson | ConvertFrom-Json);`,
    `if ($devs.Count -eq 0) { exit 87 };`,
    `$p1 = Start-Process -FilePath $cli -ArgumentList '--app-reg', $exe -Wait -PassThru -WindowStyle Hidden;`,
    `if ($p1.ExitCode -ne 0) { exit $p1.ExitCode };`,
    `$hideArgs = New-Object System.Collections.Generic.List[string];`,
    `foreach ($d in $devs) { $hideArgs.Add('--dev-hide'); $hideArgs.Add([string]$d) };`,
    `$hideArgs.Add('--cloak-on');`,
    `$p2 = Start-Process -FilePath $cli -ArgumentList $hideArgs.ToArray() -Wait -PassThru -WindowStyle Hidden;`,
    `if ($p2.ExitCode -ne 0) {`,
    `  Start-Process -FilePath $cli -ArgumentList '--app-unreg', $exe -Wait -WindowStyle Hidden | Out-Null;`,
    `  exit $p2.ExitCode;`,
    `};`,
    `Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", "${watchdogEncoded}";`,
    `exit 0;`
  ].join(' ')
}

function buildRemoveScript(cliB64: string, exeB64: string, devsB64: string): string {
  return [
    `$ErrorActionPreference='Continue';`,
    `$cli = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${cliB64}'));`,
    `$exe = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${exeB64}'));`,
    `$devsJson = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${devsB64}'));`,
    `$devs = @($devsJson | ConvertFrom-Json);`,
    `$code = 0;`,
    `if ($devs.Count -gt 0) {`,
    `  $unhideArgs = New-Object System.Collections.Generic.List[string];`,
    `  foreach ($d in $devs) { $unhideArgs.Add('--dev-unhide'); $unhideArgs.Add([string]$d) };`,
    `  $p1 = Start-Process -FilePath $cli -ArgumentList $unhideArgs.ToArray() -Wait -PassThru -WindowStyle Hidden;`,
    `  if ($p1.ExitCode -ne 0) { $code = $p1.ExitCode };`,
    `};`,
    `$p2 = Start-Process -FilePath $cli -ArgumentList '--app-unreg', $exe -Wait -PassThru -WindowStyle Hidden;`,
    `if ($p2.ExitCode -ne 0 -and $code -eq 0) { $code = $p2.ExitCode };`,
    `exit $code;`
  ].join(' ')
}

function runPipelineElevated(innerScript: string): Promise<HidHideResult> {
  return new Promise((resolve) => {
    try {
      const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
      const psPath = join(systemRoot, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe')

      const innerEncoded = Buffer.from(innerScript, 'utf16le').toString('base64')

      // Outer PS launches inner PS elevated (single UAC prompt for the whole pipeline).
      const outerScript =
        `$ErrorActionPreference='Stop'; ` +
        `$p = Start-Process -FilePath ${psQuote(psPath)} ` +
        `-ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand',${psQuote(innerEncoded)} ` +
        `-Verb RunAs -WindowStyle Hidden -PassThru -Wait; ` +
        `exit $p.ExitCode`

      const outerEncoded = Buffer.from(outerScript, 'utf16le').toString('base64')

      execFile(psPath, ['-NoProfile', '-NonInteractive', '-EncodedCommand', outerEncoded], { windowsHide: true }, (error, stdout) => {
        if (error) {
          resolve({
            success: false,
            error: `HidHide isolation pipeline failed: ${error.message}`,
            stdout: stdout?.toString()
          })
        } else {
          resolve({ success: true, stdout: stdout?.toString() })
        }
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      resolve({ success: false, error: `Failed to spawn elevated HidHide pipeline: ${msg}` })
    }
  })
}

function buildWatchdogScript(cliPath: string, exePath: string, instancePaths: string[], parentPid: number): string {
  const devsPsArray = instancePaths.map(p => psQuote(p)).join(',')
  return [
    `$ErrorActionPreference='SilentlyContinue';`,
    `Wait-Process -Id ${parentPid};`,
    `$devs = @(${devsPsArray});`,
    `if ($devs.Count -gt 0) {`,
    `  $unhideArgs = New-Object System.Collections.Generic.List[string];`,
    `  foreach ($d in $devs) { $unhideArgs.Add('--dev-unhide'); $unhideArgs.Add([string]$d) };`,
    `  Start-Process -FilePath ${psQuote(cliPath)} -ArgumentList $unhideArgs.ToArray() -Wait -WindowStyle Hidden;`,
    `};`,
    `Start-Process -FilePath ${psQuote(cliPath)} -ArgumentList '--app-unreg', ${psQuote(exePath)} -Wait -WindowStyle Hidden;`
  ].join(' ')
}

/**
 * Register the host EXE in HidHide's whitelist and cloak the target keyboard in
 * one elevated script. If the cloak step fails, the registration is rolled back.
 * The script also starts a watchdog that undoes both once this process exits.
 * Instance paths reach the apply script base64-encoded and the watchdog as single-quoted
 * literals, after sanitizeInstancePaths.
 */
export async function applyIsolation(exePath: string, instancePaths: string[]): Promise<HidHideResult> {
  if (!exePath?.trim()) return { success: false, error: 'Empty exe path' }
  if (!Array.isArray(instancePaths) || instancePaths.length === 0) {
    return { success: false, error: 'No instance paths provided' }
  }
  let clean: string[]
  try {
    clean = sanitizeInstancePaths(instancePaths)
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
  if (clean.length === 0) return { success: false, error: 'No valid instance paths after sanitization' }
  const cli = await findHidHideCli()
  if (!cli) return { success: false, error: 'HidHideCLI.exe not found. HidHide may not be installed.' }
  
  const parentPid = process.pid
  const watchdogScript = buildWatchdogScript(cli, exePath, clean, parentPid)
  const watchdogEncoded = Buffer.from(watchdogScript, 'utf16le').toString('base64')

  const devsB64 = b64(JSON.stringify(clean))
  const script = buildApplyScript(b64(cli), b64(exePath), devsB64, watchdogEncoded)
  return runPipelineElevated(script)
}

/**
 * Reverse of applyIsolation: uncloak the keyboard and unregister the host EXE.
 * Both steps are attempted regardless of intermediate failures so that no
 * resource is left half-isolated.
 */
export async function removeIsolation(exePath: string, instancePaths: string[]): Promise<HidHideResult> {
  if (!exePath?.trim()) return { success: false, error: 'Empty exe path' }
  if (!Array.isArray(instancePaths)) instancePaths = []
  let clean: string[] = []
  try {
    clean = sanitizeInstancePaths(instancePaths)
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
  const cli = await findHidHideCli()
  if (!cli) return { success: false, error: 'HidHideCLI.exe not found. HidHide may not be installed.' }
  const devsB64 = b64(JSON.stringify(clean))
  const script = buildRemoveScript(b64(cli), b64(exePath), devsB64)
  return runPipelineElevated(script)
}

async function getInstallerSourcePath(): Promise<string> {
  const prodPath = join(process.resourcesPath, 'drivers', 'HidHide_Setup.exe')
  const devPath = join(app.getAppPath(), 'resources', 'drivers', 'HidHide_Setup.exe')
  try {
    await fsPromises.access(prodPath)
    return prodPath
  } catch {
    return devPath
  }
}

/**
 * Run the bundled HidHide installer elevated and wait for it to exit. Resolves
 * { success: false, error } if the bundled installer is missing or the UAC
 * prompt is rejected.
 */
export async function installHidHide(): Promise<{ success: boolean; error?: string }> {
  const srcPath = await getInstallerSourcePath()

  try {
    await fsPromises.access(srcPath)
  } catch {
    return { success: false, error: 'HidHide installer not found in bundle' }
  }

  return new Promise((resolve) => {
    try {
      const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
      const psPath = join(systemRoot, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe')

      // The path travels in an environment variable, so quotes or $ in it cannot break the command.
      const psCommand =
        "$ProgressPreference = 'SilentlyContinue'; " +
        "Start-Process -FilePath \"$env:HIDHIDE_INSTALLER_PATH\" -Verb RunAs -Wait"
      const encodedCommand = Buffer.from(psCommand, 'utf16le').toString('base64')

      const args = ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedCommand]
      const childEnv = { ...process.env, HIDHIDE_INSTALLER_PATH: srcPath }

      execFile(psPath, args, { windowsHide: true, env: childEnv }, (error) => {
        // Invalidate CLI cache so the next status check re-probes disk.
        cachedCliPath = null
        if (error) {
          resolve({
            success: false,
            error: `HidHide installation failed or UAC was rejected: ${error.message}`
          })
        } else {
          resolve({ success: true })
        }
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      resolve({ success: false, error: `Failed to launch HidHide installer: ${msg}` })
    }
  })
}

export const hidHideManager = {
  isInstalled: isHidHideInstalled,
  findCli: findHidHideCli,
  registerApp: registerCurrentApp,
  unregisterApp: unregisterCurrentApp,
  hide: hideKeyboard,
  unhide: unhideKeyboard,
  setCloak,
  applyIsolation,
  removeIsolation,
  install: installHidHide
}
