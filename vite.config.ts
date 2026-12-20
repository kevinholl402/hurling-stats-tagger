import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Builds one self-contained index.html that can be opened straight from disk
// or hosted anywhere.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
})
