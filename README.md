# Storybook Vite HMR behind an HTTPS reverse proxy

Minimal reproduction: `@storybook/builder-vite` sets `server.hmr.port` to the dev server port, so the Vite client hardcodes `hmrPort = 6006`. When the page is served through an HTTPS reverse proxy on another port, the HMR WebSocket goes to `wss://localhost:6006`, a TLS handshake against a plain HTTP port, and fails.

Related: storybookjs/storybook#37965

Versions: `storybook@11.0.0`, `@storybook/html-vite@11.0.0`, `vite@8.4.1`, Node 24.

## Reproduce

```sh
npm install
npm run storybook   # terminal 1: http://127.0.0.1:6006
npm run proxy       # terminal 2: https://localhost:8443 -> 127.0.0.1:6006
npm run check       # terminal 3
```

`proxy.mjs` is a zero-dependency Node HTTPS proxy that also forwards WebSocket upgrades. On first run it creates a self-signed certificate with `openssl` in `certs/` (gitignored). Nothing is added to your keychain or trust store.

`check.mjs` fetches `/@vite/client` through the proxy, reads `hmrPort`, and opens the HMR WebSocket on the port the browser would use.

To see it in a browser, open https://localhost:8443 and accept the self-signed certificate warning first. The browser console then shows the failed `wss://localhost:6006/` connection.

## Expected

The HMR client connects through the page's own origin (`wss://localhost:8443/`):

```
Client:   const hmrPort = null;
HMR URL:  wss://localhost:8443/
Result:   OK: 101 Switching Protocols, got {"type":"connected"}
```

## Actual

```
Page:     https://localhost:8443
Client:   const hmrPort = 6006;
HMR URL:  wss://localhost:6006/
Result:   FAIL: ERR_SSL_WRONG_VERSION_NUMBER ... wrong version number
```

## Workaround

Set `server.hmr.clientPort` in `viteFinal`. This repo does it when `HMR_CLIENT_PORT` is set (see `.storybook/main.js`):

```js
async viteFinal(config) {
  const { mergeConfig } = await import('vite');
  return mergeConfig(config, { server: { hmr: { clientPort: 8443 } } });
}
```

```sh
HMR_CLIENT_PORT=8443 npm run storybook
npm run check
# Client:   const hmrPort = 8443;
# HMR URL:  wss://localhost:8443/
# Result:   OK: 101 Switching Protocols, got {"type":"connected"}
```

The proper fix is to drop `port: options.port` from the builder's `hmr` options and keep `server: devServer`, so Vite leaves `hmrPort` unset and the client uses the page's port.
