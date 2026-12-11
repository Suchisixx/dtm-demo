import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Đảm bảo webfont Tabler Icons sử dụng font-display: swap để không chặn hiển thị chữ khi tải lần đầu
const tablerFontDisplaySwapPlugin = () => ({
  name: 'tabler-font-display-swap',
  transform(code, id) {
    if (id.includes('tabler-icons') && id.endsWith('.css')) {
      return code.replace(/@font-face\{(?![^}]*font-display)/g, '@font-face{font-display:swap;');
    }
    return null;
  },
});

export default defineConfig({
  plugins: [vue(), tablerFontDisplaySwapPlugin()],
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('../shared', import.meta.url)),
    },
  },
  server: {
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../backend/public',
    emptyOutDir: true,
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-vue',
              test: /[\\/]node_modules[\\/](vue|@vue)[\\/]/,
            },
            {
              name: 'vendor-leaflet',
              test: /[\\/]node_modules[\\/]leaflet/,
            },
          ],
        },
      },
    },
  },
});
