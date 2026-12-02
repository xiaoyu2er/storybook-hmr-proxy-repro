// Reads hmrPort from the Vite client served through the proxy, then opens the
// HMR WebSocket the same way the browser would: wss://localhost:<hmrPort ?? proxy port>.
import https from 'node:https';
import tls from 'node:tls';
import { randomBytes } from 'node:crypto';

const PROXY_PORT = Number(process.env.PROXY_PORT ?? 8443);
const HOST = 'localhost';

const client = await new Promise((resolve, reject) => {
  https
    .get({ host: HOST, port: PROXY_PORT, path: '/@vite/client', rejectUnauthorized: false }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c)).on('end', () => resolve(body));
    })
    .on('error', reject);
});

const line = client.match(/^const hmrPort = (\d+|null);$/m)?.[0];
if (!line) {
  console.log('FAIL: no `const hmrPort = <number|null>;` line in /@vite/client');
  process.exit(2);
}
const hmrPort = Number(line.match(/= (\d+)/)?.[1]) || PROXY_PORT; // null -> page's own port
console.log(`Page:     https://${HOST}:${PROXY_PORT}`);
console.log(`Client:   ${line}`);
console.log(`HMR URL:  wss://${HOST}:${hmrPort}/`);

const result = await new Promise((resolve) => {
  const socket = tls.connect({ host: HOST, port: hmrPort, servername: HOST, rejectUnauthorized: false }, () => {
    socket.write(
      `GET / HTTP/1.1\r\nHost: ${HOST}:${hmrPort}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n` +
        `Sec-WebSocket-Protocol: vite-hmr\r\n\r\n`,
    );
  });
  let data = '';
  socket.setTimeout(5000, () => { socket.destroy(); resolve('FAIL: timeout'); });
  socket.on('data', (c) => {
    data += c.toString('latin1');
    if (data.startsWith('HTTP/1.1 101') && data.includes('connected')) {
      socket.destroy();
      resolve('OK: 101 Switching Protocols, got {"type":"connected"}');
    } else if (data.includes('\r\n\r\n') && !data.startsWith('HTTP/1.1 101')) {
      socket.destroy();
      resolve(`FAIL: ${data.split('\r\n')[0]}`);
    }
  });
  socket.on('error', (err) => resolve(`FAIL: ${err.code ?? ''} ${err.message}`.trim()));
});

console.log(`Result:   ${result}`);
process.exitCode = result.startsWith('OK') ? 0 : 1;
