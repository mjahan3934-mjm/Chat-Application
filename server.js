const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const CHANNELS = ['#general', '#projects', '#random'];
const users = new Map();   // name -> { token, socket }
const history = new Map(); // conversation key -> messages (in memory)
const TYPES = { 'index.html': 'text/html', 'style.css': 'text/css', 'script.js': 'text/javascript' };

const server = http.createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1);
  if (!Object.hasOwn(TYPES, file)) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': TYPES[file] + '; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, file)).pipe(res);
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });

const send = (ws, data) => ws && ws.readyState === 1 && ws.send(JSON.stringify(data));
const broadcast = data => users.forEach(u => send(u.socket, data));
const presence = () => broadcast({ type: 'presence', users: [...users].map(([name, u]) => ({ name, online: !!u.socket })) });
const keyFor = (from, to) => to.startsWith('#') ? to : [from, to.slice(1)].sort().join('|');

function join(ws, { name, token }) {
  name = String(name || '').trim();
  if (!/^[\p{L}\p{N}_ -]{2,20}$/u.test(name) || typeof token !== 'string')
    return send(ws, { type: 'error', text: 'Use 2 to 20 letters, numbers, spaces, - or _.' });
  const existing = users.get(name);
  if (existing && existing.token !== token) return send(ws, { type: 'error', text: 'That name is taken. Choose another.' });
  if (existing?.socket) existing.socket.close(4001);
  users.set(name, { token, socket: ws });
  ws.name = name;
  const visible = {};
  history.forEach((list, key) => {
    if (key.startsWith('#')) visible[key] = list;
    else {
      const names = key.split('|');
      if (names.includes(name)) visible['@' + (names[0] === name ? names[1] : names[0])] = list;
    }
  });
  send(ws, { type: 'welcome', name, channels: CHANNELS, history: visible });
  presence();
}

wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => {});
  ws.on('message', raw => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }
    if (!data) return;
    if (data.type === 'join') return !ws.name && join(ws, data);
    const { to } = data;
    if (!ws.name || typeof to !== 'string') return;
    const direct = to.startsWith('@') && users.has(to.slice(1));
    if (!direct && !CHANNELS.includes(to)) return;
    const targets = direct ? [...new Set([ws.name, to.slice(1)])] : [...users.keys()];
    const emit = payload => targets.forEach(n =>
      send(users.get(n).socket, { ...payload, chat: direct && n !== ws.name ? '@' + ws.name : to }));

    if (data.type === 'typing') emit({ type: 'typing', from: ws.name, on: !!data.on });
    if (data.type === 'msg') {
      const text = String(data.text || '').trim().slice(0, 1000);
      if (!text) return;
      const message = { id: Date.now() + Math.random(), from: ws.name, text, time: Date.now() };
      const key = keyFor(ws.name, to);
      history.set(key, [...(history.get(key) || []), message].slice(-100));
      emit({ type: 'msg', message });
    }
  });
  ws.on('close', () => {
    const user = users.get(ws.name);
    if (user?.socket === ws) { user.socket = null; presence(); }
  });
});

setInterval(() => wss.clients.forEach(ws => {
  if (!ws.alive) return ws.terminate();
  ws.alive = false;
  ws.ping();
}), 15000);

server.listen(process.env.PORT || 3000, () => console.log('Chat running at http://localhost:' + server.address().port));
