import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base: './' → GitHub Pages(하위 경로)에서도 그대로 동작합니다.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
