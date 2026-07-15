import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { copyFile, cp, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const createExtensionAssetsPlugin = (outDir: string): Plugin => ({
  name: 'desktab-extension-assets',
  apply: 'build',
  async closeBundle() {
    const extensionRoot = path.resolve(__dirname, 'extension')
    const outputRoot = path.resolve(__dirname, outDir)
    await mkdir(outputRoot, { recursive: true })
    await copyFile(
      path.join(extensionRoot, 'manifest.json'),
      path.join(outputRoot, 'manifest.json'),
    )
    await cp(
      path.join(extensionRoot, 'icons'),
      path.join(outputRoot, 'icons'),
      { recursive: true, force: true },
    )
  },
})

// 网页和 Chrome 扩展共用同一应用入口，仅隔离构建产物与扩展静态文件。
export default defineConfig(({ mode }) => {
  const isExtension = mode === 'extension'
  const outDir = isExtension ? 'dist-extension' : 'dist'

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isExtension ? [createExtensionAssetsPlugin(outDir)] : []),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      emptyOutDir: true,
      outDir,
      rollupOptions: isExtension
        ? {
            input: {
              main: path.resolve(__dirname, 'index.html'),
              popup: path.resolve(__dirname, 'popup.html'),
            },
          }
        : undefined,
    },
  }
})
