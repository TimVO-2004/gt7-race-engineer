
module.exports = {
  // Electron Forge gebruikt Vite voor de applicatie.
  plugins: [
    {
      name: '@electron-forge/plugin-vite',
      config: {
        // Electron hoofdproces.
        build: [
          {
            entry: 'Electron/main.cjs',
            config: 'vite.main.config.mjs',
          },
          {
            entry: 'Electron/preload.cjs',
            config: 'vite.preload.config.mjs',
          },
        ],

        // React-interface.
        renderer: [
          {
            name: 'main_window',
            config: 'vite.renderer.config.mjs',
          },
        ],
      },
    },
  ],
};
