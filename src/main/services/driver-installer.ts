import { app } from 'electron'
import { join } from 'path'
import { promises as fsPromises } from 'fs'
import { execFile } from 'child_process'

async function getDriverSourcePath(): Promise<string> {
  const prodPath = join(process.resourcesPath, 'drivers', 'ViGEmBus_Setup.exe')
  const devPath = join(app.getAppPath(), 'resources', 'drivers', 'ViGEmBus_Setup.exe')
  try {
    await fsPromises.access(prodPath)
    return prodPath
  } catch {
    return devPath
  }
}

export async function isDriverBundled(): Promise<boolean> {
  const p = await getDriverSourcePath()
  try {
    await fsPromises.access(p)
    return true
  } catch {
    return false
  }
}

export async function installDriver(): Promise<{ success: boolean; error?: string }> {
  const srcPath = await getDriverSourcePath()

  try {
    await fsPromises.access(srcPath)
  } catch {
    return { success: false, error: 'Driver installer not found in bundle' }
  }

  return new Promise((resolve) => {
    try {
      const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
      const psPath = join(systemRoot, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe')

      // The path travels in an environment variable, so quotes or $ in it cannot break the command.
      const psCommand = 'Start-Process -FilePath "$env:DRIVER_INSTALLER_PATH" -Verb RunAs -Wait'
      const encodedCommand = Buffer.from(psCommand, 'utf16le').toString('base64')

      const args = [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        encodedCommand
      ]

      const childEnv = {
        ...process.env,
        DRIVER_INSTALLER_PATH: srcPath
      }

      execFile(psPath, args, { windowsHide: true, env: childEnv }, (error) => {
        if (error) {
          resolve({ success: false, error: `Driver installation or UAC elevation failed: ${error.message}` })
        } else {
          resolve({ success: true })
        }
      })
    } catch (err: any) {
      resolve({ success: false, error: `Could not prepare the driver installer: ${err?.message || String(err)}` })
    }
  })
}
