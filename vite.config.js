import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](vue|@vue|gsap)[\\/]/,
              priority: 20,
            },
            {
              name: 'playground-engine',
              test: /src[\\/](lib[\\/]playgroundEngine\.js|data[\\/](playgroundScenarios|harnessChallenges|faultRecipes)\.js)/,
              priority: 15,
            },
            {
              name: 'anatomy-kit',
              test: /src[\\/]lib[\\/]anatomy[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
