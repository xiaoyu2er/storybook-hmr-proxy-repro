/** @type {import('@storybook/html-vite').StorybookConfig} */
export default {
  framework: '@storybook/html-vite',
  stories: ['../src/**/*.stories.js'],
  // Workaround: set HMR_CLIENT_PORT=8443 to point the HMR client at the proxy port.
  async viteFinal(config) {
    if (!process.env.HMR_CLIENT_PORT) return config;
    const { mergeConfig } = await import('vite');
    return mergeConfig(config, {
      server: { hmr: { clientPort: Number(process.env.HMR_CLIENT_PORT) } },
    });
  },
};
