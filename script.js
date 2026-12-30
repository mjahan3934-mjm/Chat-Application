const { useState, useEffect, useRef } = React;
const html = htm.bind(React.createElement);
const URL_WS = location.protocol === 'file:' ? 'ws://localhost:3000'
  : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;

function getToken() {
  const make = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  try {
    const saved = localStorage.getItem('chat-token') || make();
    localStorage.setItem('chat-token', saved);
    return saved;
  } catch { return make(); }
}
const TOKEN = getToken();

function App() {
  const [name, setName] = useState('');
  const [me, setMe] = useState('');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [channels, setChannels] = useState([]);
  const [users, setUsers] = useState([]);
  const [chats, setChats] = useState({});
  const [active, setActive] = useState('#general');
  const [unread, setUnread] = useState({});
  const [typing, setTyping] = useState({});
  const [draft, setDraft] = useState('');
  const [jump, setJump] = useState(false);
  const socket = useRef(null), stream = useRef(null), stick = useRef(true);
  const activeRef = useRef(active), stopTimer = useRef(null), lastTyping = useRef(0), timers = useRef({});
  activeRef.current = active;

  const send = data => socket.current?.readyState === 1 && socket.current.send(JSON.stringify(data));

  function setTyper(chat, from, on) {
    const id = chat + '|' + from;
    clearTimeout(timers.current[id]);
    setTyping(t => ({ ...t, [chat]: [...(t[chat] || []).filter(n => n !== from), ...(on ? [from] : [])] }));
    if (on) timers.current[id] = setTimeout(() => setTyper(chat, from, false), 3000);
  }

  function connect(username) {
    setStatus('connecting');
    const ws = new WebSocket(URL_WS);
    socket.current = ws;
    let joined = false, rejected = false;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name: username, token: TOKEN }));
    ws.onmessage = e => {
      const d = JSON.parse(e.data);
      if (d.type === 'welcome') {
        joined = true;
        setMe(d.name); setChannels(d.channels); setChats(d.history); setStatus('online'); setError('');
      }
      if (d.type === 'error') { rejected = true; setError(d.text); ws.close(); }
      if (d.type === 'presence') setUsers(d.users);
      if (d.type === 'typing' && d.from !== username) setTyper(d.chat, d.from, d.on);
      if (d.type === 'msg') {
        setChats(c => ({ ...c, [d.chat]: [...(c[d.chat] || []), d.message] }));
        setTyper(d.chat, d.message.from, false);
        if (d.chat !== activeRef.current) setUnread(u => ({ ...u, [d.chat]: (u[d.chat] || 0) + 1 }));
      }
    };
    ws.onclose = e => {
      if (rejected) return setStatus('idle');
      if (e.code === 4001) { setError('This chat was opened in another tab.'); setMe(''); return setStatus('idle'); }
      setStatus('connecting');
      if (!joined) setError('Cannot reach the server. Run npm start. Retrying.');
      setTimeout(() => connect(username), 2000);
    };
  }

  const messages = chats[active] || [];
  const toBottom = () => { stream.current.scrollTop = stream.current.scrollHeight; stick.current = true; setJump(false); };
  useEffect(() => { if (stream.current) toBottom(); }, [active]);
  useEffect(() => {
    if (!stream.current) return;
    if (stick.current || messages.at(-1)?.from === me) toBottom();
    else setJump(true);
  }, [messages.length]);

  function open(chat) {
    stopTyping();
    setActive(chat); setDraft('');
    setUnread(u => ({ ...u, [chat]: 0 }));
  }
  function stopTyping() {
    clearTimeout(stopTimer.current);
    if (lastTyping.current) send({ type: 'typing', to: activeRef.current, on: false });
    lastTyping.current = 0;
  }
  function type(e) {
    setDraft(e.target.value);
    if (!e.target.value) return stopTyping();
    if (Date.now() - lastTyping.current > 1000) {
      send({ type: 'typing', to: active, on: true });
      lastTyping.current = Date.now();
    }
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(stopTyping, 1500);
  }
  function submit(e) {
    e.preventDefault();
    if (!draft.trim() || status !== 'online') return;
    send({ type: 'msg', to: active, text: draft });
    stopTyping();
    setDraft('');
  }

  if (!me) return html`<form class="join" onSubmit=${e => { e.preventDefault(); setError(''); connect(name.trim()); }}>
    <h1>Join the chat</h1>
    <input aria-label="Your name" placeholder="Your name" value=${name} maxLength="20" required onChange=${e => setName(e.target.value)} />
    <button disabled=${status === 'connecting'}>${status === 'connecting' ? 'Connecting…' : 'Join chat'}</button>
    <p class="error" role="alert">${error}</p>
  </form>`;

  const item = (chat, label, online) => html`<button key=${chat} class=${chat === active ? 'active' : ''} onClick=${() => open(chat)}>
    ${online !== undefined && html`<span class=${'dot' + (online ? ' on' : '')} title=${online ? 'Online' : 'Offline'}></span>`}
    ${label}${unread[chat] > 0 && html`<span class="badge">${unread[chat]}</span>`}
  </button>`;
  const typers = typing[active] || [];
  const peer = active.startsWith('@') && users.find(u => u.name === active.slice(1));

  return html`<div class="app">
    <aside>
      <strong>${me}</strong> <small>${status === 'online' ? 'Online' : 'Reconnecting…'}</small>
      <h2>Channels</h2>${channels.map(c => item(c, c))}
      <h2>Direct messages</h2>
      ${users.filter(u => u.name !== me).map(u => item('@' + u.name, u.name, u.online))}
      ${users.length < 2 && html`<small>Open another tab to add a second user.</small>`}
    </aside>
    <main>
      <header><strong>${active}</strong> ${peer && (peer.online ? 'is online' : 'is offline')}</header>
      <div class="stream" ref=${stream} onScroll=${e => {
        const el = e.target;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        if (stick.current) setJump(false);
      }}>
        ${!messages.length && html`<p>No messages yet. Say hello.</p>`}
        ${messages.map(m => html`<div key=${m.id} class=${'msg' + (m.from === me ? ' mine' : '')}>
          <small>${m.from}, ${new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>${m.text}
        </div>`)}
      </div>
      ${jump && html`<button class="jump" onClick=${toBottom}>New messages</button>`}
      <div class="typing" aria-live="polite">${typers.length > 0 && `${typers.join(', ')} ${typers.length > 1 ? 'are' : 'is'} typing…`}</div>
      <form class="composer" onSubmit=${submit}>
        <input aria-label="Message" placeholder=${'Message ' + active} value=${draft} maxLength="1000" onChange=${type} />
        <button disabled=${status !== 'online' || !draft.trim()}>Send</button>
      </form>
    </main>
  </div>`;
}

ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
