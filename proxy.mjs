// Zero-dependency HTTPS reverse proxy: https://localhost:8443 -> http://127.0.0.1:6006
// Forwards plain requests and WebSocket upgrades. Uses a self-signed cert made with openssl.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const PORT = Number(process.env.PROXY_PORT ?? 8443);
const TARGET_PORT = Number(process.env.TARGET_PORT ?? 6006);
const TARGET_HOST = '127.0.0.1';
const dir = new URL('./certs/', import.meta.url).pathname;

if (!existsSync(`${dir}cert.pem`)) {
  mkdirSync(dir, { recursive: true });
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout', `${dir}key.pem`, '-out', `${dir}cert.pem`,
  ], { stdio: 'ignore' });
}

const server = https.createServer(
  { key: readFileSync(`${dir}key.pem`), cert: readFileSync(`${dir}cert.pem`) },
  (req, res) => {
    const upstream = http.request(
      { host: TARGET_HOST, port: TARGET_PORT, method: req.method, path: req.url, headers: req.headers },
      (up) => {
        res.writeHead(up.statusCode, up.headers);
        up.pipe(res);
      },
    );
    upstream.on('error', (err) => {
      res.writeHead(502).end(`proxy error: ${err.message}\n`);
    });
    req.pipe(upstream);
  },
);

server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(TARGET_PORT, TARGET_HOST, () => {
    const headers = Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n');
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers}\r\n\r\n`);
    upstream.write(head);
    upstream.pipe(socket).pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(PORT, () => {
  console.log(`HTTPS proxy on https://localhost:${PORT} -> http://${TARGET_HOST}:${TARGET_PORT}`);
});
