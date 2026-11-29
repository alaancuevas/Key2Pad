import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json'

export default defineConfig(({ command }) => {
  const isBuild = command === 'build'

  return {
    main: {
      resolve: {
        alias: {
          '@shared': resolve('src/shared')
        }
      },
      build: {
        sourcemap: !isBuild
      }
    },
    preload: {
      resolve: {
        alias: {
          '@shared': resolve('src/shared')
        }
      },
      build: {
        sourcemap: !isBuild,
        rollupOptions: {
          input: {
            index: resolve('src/preload/index.ts'),
            overlay: resolve('src/preload/overlay.ts')
          }
        }
      }
    },
    renderer: {
      define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
      },
      resolve: {
        alias: {
          '@': resolve('src/renderer/src'),
          '@shared': resolve('src/shared')
        }
      },
      plugins: [react()],
      build: {
        sourcemap: !isBuild,
        rollupOptions: {
          input: {
            index: resolve('src/renderer/index.html'),
            overlay: resolve('src/renderer/overlay.html')
          }
        }
      }
    }
  }
})
