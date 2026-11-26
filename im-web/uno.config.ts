import { defineConfig, presetIcons, presetUno } from 'unocss'

export default defineConfig({
  presets: [
    presetUno(),
    presetIcons({
      scale: 1.15,
      warn: true,
      extraProperties: {
        display: 'inline-block',
        'vertical-align': 'middle'
      }
    })
  ],
  shortcuts: {
    'icon-btn': 'inline-flex items-center justify-center rounded-lg transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/10'
  }
})
