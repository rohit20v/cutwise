/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // iOS/WKWebView 15.4+, Android WebView 100+, last-2-years desktop browsers.
    target: ['es2021', 'safari15', 'chrome100', 'firefox100', 'edge100'],
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
