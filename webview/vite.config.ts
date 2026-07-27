import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite';
import { ArcoResolver } from 'unplugin-vue-components/resolvers';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    AutoImport({
      resolvers: [ArcoResolver()],
    }),
    Components({
      resolvers: [
        ArcoResolver({
          sideEffect: true
        })
      ]
    })
  ],
  // WebView 不能解析以 / 开头的站点绝对路径，必须生成相对资源路径。
  base: "./",
  build: {
    outDir: "../dist/webview",
    emptyOutDir: true,
    assetsDir: "assets",
    assetsInlineLimit: 0, // 关键：禁用所有静态资源的 Base64 内联，全部输出为独立文件
    rolldownOptions: {
      output: {
        entryFileNames: "assets/index.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
