import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5378,       // vTool 专用端口，避免与其他项目冲突
    strictPort: true, // 端口被占用时直接报错，不自动换端口
    host: '0.0.0.0',
    allowedHosts: true,
  },
  envPrefix: ['VITE_', 'TAURI_'],
})
