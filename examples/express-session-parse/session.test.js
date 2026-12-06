'use strict';

const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('../..');

const server = spawn(process.execPath, ['index.js'], { cwd: __dirname });

function request(method, path, cookie) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: 8080, method, path, headers: cookie ? { Cookie: cookie } : {} }, (res) => {
      res.resume();
      res.on('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end();
  });
}

function connect(cookie) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket('ws://127.0.0.1:8080', { headers: cookie ? { Cookie: cookie } : {} });
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

async function run() {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`server exited: ${code}`)));
  });
  let rejected = false;
  try { await connect(); } catch (err) { rejected = true; }
  assert(rejected, 'anonymous websocket must be rejected');
  const login = await request('POST', '/login');
  assert.strictEqual(login.statusCode, 200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  const socket = await connect(cookie);
  const closed = new Promise((resolve) => socket.once('close', resolve));
  const logout = await request('DELETE', '/logout', cookie);
  assert.strictEqual(logout.statusCode, 200);
  await closed;
  rejected = false;
  try { await connect(cookie); } catch (err) { rejected = true; }
  assert(rejected, 'logged-out websocket must be rejected');
}

run().then(() => server.kill(), (err) => {
  console.error(err);
  server.kill();
  process.exitCode = 1;
});
