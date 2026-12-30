/* Buitrelandia - interfaz. Licencia MIT. */
(() => {
'use strict';
const E = window.Engine, $ = id => document.getElementById(id), K = 1000, eur = E.eur;
const LOCAL_ONLY = !!window.BUITRE_LOCAL;
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('buitre-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('buitre-' + k, JSON.stringify(v)); } catch {} } };
const VULT = '<svg viewBox="88 20 108 100" aria-hidden="true"><path d="M92 120c-2-30 12-50 40-54 20 0 34 24 32 54z" fill="#33203b"/><path d="M92 86c4-16 22-24 40-20 14 2 24 10 26 22-10-4-14 6-24 2-8 8-16 0-24 6-6-8-12-2-18-10z" fill="#e9d6b4"/><path d="M112 74c-4-20-2-42 20-46 20-4 34 8 34 24 0 14-10 20-22 20 0 6 0 8 2 10-10 6-26 4-34-8z" fill="#f49a86"/><path d="M160 40c18-2 32 8 30 28-6-8-14-8-28-6-6-6-8-16-2-22z" fill="#e5a63a"/><circle cx="146" cy="44" r="8" fill="#fff"/><circle cx="148" cy="45" r="4.5" fill="#1f1226"/></svg>';
const TOK = { caca: ['💩', 'Caca'], derretido: ['🫠', 'Cara derretida'], buitre: [VULT, 'Buitre'], corazon: ['❤️', 'Corazón'], rata: ['🐀', 'Rata'], pasta: ['🤑', 'Cara de dinero'], maleta: ['🧳', 'Maleta'], grua: ['🏗️', 'Grúa'] };
const tk = t => `<span class="tk" title="${TOK[t][1]}">${TOK[t][0]}</span>`;
const ICON = { nudo: '🚇', burofax: '📨', pelotazo: '💥', pago: '🧾', salida: '💶', juzgado: '⚖️', asamblea: '📣', inspeccion: '🔎', urnas: '🗳️' }, MAZO = { burofax: 'Burofax', pelotazo: 'Pelotazo', urnas: 'Urnas' };
const SHORT = { 14: 'Avda. América', 9: 'Portal anuncios', 27: 'Pisos por noches', 0: 'Ronda de inversión', 18: 'Asamblea vecinal' };
const color = c => c.g ? E.GROUPS[c.g].color : c.t === 'nudo' ? '#5b6478' : '#b07a10';

let S = null, G = null, net = null, shown = {}, seen = -1, busy = false, tab = 'bienes', lastDice = -1, unread = 0, chatN = 0;
let V = null, queue = [], doing = '', menu = false;
let sel = ls.get('ficha', 'caca');
const say = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 3200); };
const P = id => G.players.find(p => p.id === id), me = () => P(S.me);
const show = id => ['home', 'lobby', 'game'].forEach(x => { $(x).hidden = x !== id; });
async function copy(x, m) { try { await navigator.clipboard.writeText(x); say(m); } catch { dlg(`<h2>Copia el enlace</h2><input readonly value="${esc(x)}"><div class="acts"><button data-close>Cerrar</button></div>`); } }
document.querySelectorAll('[data-logo]').forEach(async e => { e.innerHTML = await logo(); });
async function logo() { if (!logo.x) logo.x = window.BUITRE_LOGO || await fetch('logo.svg').then(r => r.text()).catch(() => ''); return logo.x; }

/* ---------- Conexión ---------- */
async function post(u, b) {
  let r; try { r = await fetch('/api/' + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(75000) }); } catch { throw new Error('Sin conexión con el servidor. Prueba otra vez.'); }
  const j = await r.json().catch(() => ({ error: 'El servidor no responde bien.' })); if (!r.ok) throw new Error(j.error); return j;
}
function Online(cred) {
  let stop = false, ac, last = 0, watch;
  async function loop() {
    while (!stop) {
      ac = new AbortController();
      try {
        const r = await fetch('/api/eventos', { headers: { 'x-sala': cred.code, 'x-clave': cred.key }, signal: ac.signal, cache: 'no-store' });
        if (r.status === 403 || r.status === 404) { const j = await r.json(); ls.set('salas', ls.get('salas', []).filter(x => x.code !== cred.code)); if (!stop) { leave(); say(j.error); } return; }
        if (!r.ok) throw 0;
        last = Date.now(); let b = ''; const rd = r.body.getReader(), d = new TextDecoder();
        for (;;) { const { done, value } = await rd.read(); if (done) break; last = Date.now(); b += d.decode(value, { stream: true }); let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = b.slice(0, i); b = b.slice(i + 2); if (m.startsWith('data: ') && !stop) receive(JSON.parse(m.slice(6))); } }
      } catch {}
      if (!stop) { if (S) say('Reconectando…'); await new Promise(r => setTimeout(r, 1500)); }
    }
  }
  const wake = () => { if (!document.hidden && Date.now() - last > 30000) ac.abort(); };
  document.addEventListener('visibilitychange', wake); watch = setInterval(wake, 10000);
  const awake = setInterval(() => { if (!document.hidden) fetch('/salud', { cache: 'no-store' }).catch(() => {}); }, 240000); // evita que el alojamiento gratuito se duerma a mitad de partida
  loop();
  return { cred, send: a => post('jugar', { ...cred, a }), chat: x => post('chat', { ...cred, x }), swap: id => post('sustituir', { ...cred, id }), close() { stop = true; ac.abort(); clearInterval(watch); clearInterval(awake); document.removeEventListener('visibilitychange', wake); } };
}
function Local(game, id) {
  let timer, off = false;
  const push = () => { ls.set('local', { game, id }); receive({ me: id, game: E.view(structuredClone(game)), chat: [], online: game.players.map(p => p.id) }); next(); };
  const next = () => { clearTimeout(timer); if (!off && E.bot(game, () => .99)) timer = setTimeout(() => { if (busy || document.hidden) return next(); const m = E.bot(game); if (m) { E.act(game, m.id, m.a); push(); } }, V ? 450 : 900); };
  setTimeout(push);
  return { local: true, send: async a => { const c = structuredClone(game); E.act(c, id, a); game = c; push(); }, close() { off = true; clearTimeout(timer); } };
}
async function send(a) { if (send.on) return; send.on = true; try { await net.send(a); } catch (e) { say(e.message); } finally { send.on = false; } }
function enter(cred) {
  const l = ls.get('salas', []).filter(x => x.code !== cred.code); l.unshift(cred); ls.set('salas', l.slice(0, 8));
  reset(); net = Online(cred); try { history.replaceState(null, '', '#' + cred.code); } catch {}
}
function reset() { if (net) net.close(); net = null; S = G = null; shown = {}; seen = -1; queue = []; busy = false; lastDice = -1; chatN = unread = 0; drawer(false); if (V) V.idle(); }
function leave() { reset(); if ($('dlg').open) $('dlg').close(); try { history.replaceState(null, '', '#'); } catch {} home(); }

/* ---------- Inicio ---------- */
function home() {
  show('home'); if (!$('name').value) $('name').value = ls.get('nombre', '');
  $('tokens').innerHTML = E.TOKENS.map(t => `<button type="button" data-tok="${t}" aria-label="${TOK[t][1]}" aria-pressed="${t === sel}">${tk(t)}</button>`).join('');
  $('bots').innerHTML = [1, 3, 5, 7].map(n => `<button class="sun" data-bots="${n}">${n} ${n > 1 ? 'bots' : 'bot'}</button>`).join('');
  document.querySelector('.net').hidden = LOCAL_ONLY;
  const l = LOCAL_ONLY ? [] : ls.get('salas', []), loc = ls.get('local', null);
  $('saved').innerHTML = l.map((x, i) => `<button data-resume="${i}">Seguir en la sala ${esc(x.code)} como ${esc(x.name)}</button>`).join('') + (loc && loc.game.status === 'playing' ? `<button data-local>Seguir la partida contra bots (ronda ${+loc.game.round})</button>` : '');
}
const myName = () => { const n = $('name').value.trim(); if (!n) { $('name').focus(); throw new Error('Escribe tu nombre primero.'); } ls.set('nombre', n); ls.set('ficha', sel); return n; };
async function go(btn, f) { btn.disabled = true; const t = btn.textContent, w = setTimeout(() => { btn.textContent = 'Despertando al servidor…'; }, 2500); try { await f(); } catch (e) { say(e.message); } clearTimeout(w); btn.textContent = t; btn.disabled = false; }
$('create').onclick = e => go(e.target, async () => { const name = myName(); enter({ ...await post('crear', { name, token: sel }), name }); });
$('joinf').onsubmit = e => { e.preventDefault(); go(e.submitter || e.target.querySelector('button'), async () => { const name = myName(), code = $('code').value.trim().toUpperCase(); if (code.length !== 5) throw new Error('El código tiene 5 caracteres.'); enter({ ...await post('unirse', { code, name, token: sel }), name }); }); };
function practice(n) {
  const g = E.create('LOCAL'), p = E.addPlayer(g, myName(), sel); for (let i = 0; i < n; i++) E.act(g, p.id, { t: 'bot' }); E.act(g, p.id, { t: 'empezar' });
  reset(); net = Local(g, p.id);
}

/* ---------- Estado que llega ---------- */
function receive(m) {
  const first = !S; S = m; G = m.game;
  if (!G.players.some(p => p.id === S.me)) { leave(); return say('Has salido de la sala.'); }
  if (S.chat.length && (S.chat.at(-1).at !== chatN)) { if (!first && tab !== 'chat') unread++; chatN = S.chat.at(-1).at; }
  if (G.status === 'lobby') { show('lobby'); return lobby(); }
  if ($('game').hidden) { show('game'); window.scrollTo(0, 0); }
  if (first) { seen = G.seq; G.players.forEach(p => { shown[p.id] = p.pos; }); if (V) V.sync(G, shown, false).then(resume); }
  else if (G.seq > seen) {
    const fx = G.seq === seen + 1 ? G.fx : []; seen = G.seq; G.players.forEach(p => { if (shown[p.id] === undefined) shown[p.id] = p.pos; });
    queue.push({ g: G, fx }); if (!busy) animate();
  }
  render();
}
/** Al volver a una partida, la cámara se coloca donde toca. */
function resume() { if (V && G && G.status === 'playing') { const id = E.actor(G); if (id === S.me) V.follow(shown[id], 8.4); else V.wide(); } }
const still = () => document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches;
const pause = ms => new Promise(r => setTimeout(r, ms));
/** Enseña cada jugada en orden. Si se acumulan muchas, las viejas se saltan. */
async function animate() {
  const my = net, ok = () => my === net; busy = true;
  while (queue.length && ok()) {
    const { g, fx } = queue.shift(), skip = still() || queue.length > 4, who = id => { const p = g.players.find(x => x.id === id); return p ? p.name : ''; };
    if (skip) { g.players.forEach(p => { shown[p.id] = p.pos; }); if (V) await V.sync(g, shown, false); continue; }
    for (const f of fx) {
      if (!ok()) return; const mine = f.p === S.me, far = mine ? 7.8 : 9.4; if (V) V.speed(queue.length > 2 ? 1.5 : 1);
      if (f.t === 'dice') { doing = who(f.p) + ' tira los dados'; render(); if (V) { V.setActive(f.p); V.follow(shown[f.p], far); await V.roll(f.d); } else await pause(450); }
      else if (f.t === 'jail') { doing = who(f.p) + ' va al juzgado'; render(); if (V) await V.step(f.p, E.JAIL, 650, far); shown[f.p] = E.JAIL; pawns(); if (V) { await V.land(f.p); await V.mazo(); } else await pause(200); }
      else if (f.t === 'move') {
        doing = who(f.p) + ' se mueve'; render(); let i = shown[f.p], k = 0; const d = ((f.back ? i - f.to : f.to - i) + E.N) % E.N, ms = d > 12 ? Math.max(130, 4600 / d) : 380; // una casilla por salto; solo se acelera en viajes largos por carta
        while (i !== f.to && ok() && k++ < E.N) { i = (i + (f.back ? -1 : 1) + E.N) % E.N; if (V) await V.step(f.p, i, ms, far); else await pause(300); if (!ok()) return; shown[f.p] = i; if (V) { if (i === 0 && !f.back) V.label(f.p, '+' + eur(f.cobro || E.CFG.salary), '#7dffb0'); } else pawns(); }
        if (V && ok()) await V.land(f.p);
      } else if (f.t === 'card' && V) { doing = f.p ? MAZO[f.deck] + ' para ' + who(f.p) : 'Elecciones generales'; render(); await V.card(f); }
      else if (f.t === 'gob') { doing = 'Nuevo Gobierno'; render(); if (V && ls.get('escenas', true)) { await V.investir(f.k, f.n); if (ok()) V.follow(shown[f.p || S.me], 8.4); } else say('Nuevo Gobierno: ' + E.GOBS[f.k].n + '.'); }
      else if (f.t === 'pay' && V) { doing = who(f.from) + ' paga ' + eur(f.n); render(); await V.pay(f.from, f.to, f.n); }
    }
    if (!ok()) return; G.players.forEach(p => { if (shown[p.id] === undefined) shown[p.id] = p.pos; }); g.players.forEach(p => { shown[p.id] = p.pos; });
    if (V) { doing = 'Cambios en el tablero'; const ob = fx.find(f => f.t === 'build'); if (ob && ls.get('escenas', true) && E.drama(g.code, ob.n)) { doing = 'Desahucio en ' + E.BOARD[ob.i].name; render(); await V.sync(g, shown, true, ob); } else await V.sync(g, shown, true); if (ok() && g.status === 'fin') V.party(g.winner); }
  }
  if (!ok()) return; busy = false; G.players.forEach(p => { shown[p.id] = p.pos; }); render();
}

/* ---------- Sala ---------- */
function lobby() {
  const host = G.host === S.me; $('lcode').textContent = G.code;
  $('lplayers').innerHTML = G.players.map(p => `<li>${tk(p.token)}<span>${esc(p.name)}${p.id === S.me ? ' (tú)' : p.bot ? ' (bot)' : S.online.includes(p.id) ? '' : ' (desconectado)'}</span>${host && p.id !== S.me ? `<button class="ghost" data-act='${JSON.stringify({ t: 'echar', id: p.id })}'>Quitar</button>` : ''}</li>`).join('');
  $('lopts').innerHTML = `<div class="tokens">${E.TOKENS.map(t => { const o = G.players.find(p => p.token === t); return `<button aria-label="${TOK[t][1]}" aria-pressed="${!!o && o.id === S.me}" ${o && o.id !== S.me ? 'disabled' : ''} data-act='{"t":"ficha","token":"${t}"}'>${tk(t)}</button>`; }).join('')}</div>` + (host
    ? `<label for="rnd">Duración</label><select id="rnd">${[[0, 'Hasta que solo quede uno'], [15, '15 rondas (corta)'], [25, '25 rondas (media)'], [40, '40 rondas (larga)']].map(([n, x]) => `<option value="${n}" ${G.opts.rounds === n ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <button class="sun" data-act='{"t":"bot"}' ${G.players.length > 7 ? 'disabled' : ''}>Añadir un bot</button><button class="big" data-act='{"t":"empezar"}' ${G.players.length < 2 ? 'disabled' : ''}>Empezar con ${G.players.length} ${G.players.length > 1 ? 'jugadores' : 'jugador'}</button>`
    : `<p class="mid">Esperando a que ${esc((P(G.host) || { name: 'alguien' }).name)} empiece la partida.</p>`);
}
const link = () => location.origin + location.pathname + '#' + G.code;
$('share').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: 'Buitrelandia', text: 'Entra en mi partida de Buitrelandia. Código: ' + G.code, url: link() }); } catch {} } else copy(link(), 'Enlace copiado.'); };
$('mylink').onclick = $('mylink2').onclick = () => { if (net.local) return say('En las partidas contra bots no hay enlace: se guardan en este dispositivo.'); dlg(`<h2>Tu enlace personal</h2><p>Sirve para seguir con tu ficha desde otro móvil u ordenador. No lo compartas: quien lo tenga juega por ti.</p><div class="acts"><button data-mine>Copiar mi enlace</button><button class="ghost" data-close>Cerrar</button></div>`); };

/* ---------- Tablero ---------- */
const xy = i => i <= 6 ? [i, 0] : i <= 18 ? [6, i - 6] : i <= 24 ? [24 - i, 12] : [0, 36 - i];
$('cells').innerHTML = E.BOARD.map((c, i) => { const [x, y] = xy(i); return `<button class="cell" data-cell="${i}" style="grid-area:${y + 1}/${x + 1};--g:${color(c)}"></button>`; }).join('');
const cellEls = [...document.querySelectorAll('.cell')];
function cells() {
  if (V) return V.setPick(!busy && E.phase(G) === 'huelga' && E.actor(G) === S.me ? E.strikable(G, S.me) : []);
  E.BOARD.forEach((c, i) => {
    const q = G.props[i], corner = [0, 6, 18, 24].includes(i), o = q && P(q.o), name = SHORT[i] || c.name;
    const pick = !busy && E.phase(G) === 'huelga' && E.actor(G) === S.me && E.strikable(G, S.me).includes(i);
    const h = `${c.price ? '<span class="aw"></span>' : ''}${c.t === 'barrio' ? '' : `<span class="ic">${ICON[c.t] || (i === 9 ? '📱' : '🛎️')}</span>`}<span class="${/\S{10}/.test(name) ? 'lg' : ''}">${name}</span>${c.price && !q ? `<span class="pr">${c.price / K} mil €</span>` : c.amount ? `<span class="pr">${E.tax(G, c) / K} mil €</span>` : ''}${q ? `<span class="own">${tk(o.token)}${q.h === 5 ? '🏨' : q.h ? '🏠' + q.h : ''}</span>` : ''}${G.strikes[i] ? '<span class="stk">📣</span>' : ''}`;
    const el = cellEls[i]; if (el.h !== h) { el.innerHTML = el.h = h; }
    el.className = 'cell' + (corner ? ' corner' : c.price ? '' : ' esp') + (q && q.m ? ' mort' : '') + (pick ? ' pick' : '') + (q ? ' has' : '');
    el.setAttribute('aria-label', c.name + (c.price ? ', ' + eur(c.price) : '') + (o ? ', de ' + o.name : ''));
  });
}
function pawns() {
  if (V) return busy || V.setActive(E.actor(G));
  const box = $('pawns'), by = {}, act = E.actor(G);
  G.players.forEach(p => { if (!p.out) (by[shown[p.id]] ||= []).push(p.id); });
  G.players.forEach(p => {
    let el = box.querySelector(`[data-p="${p.id}"]`);
    if (p.out) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('span'); el.dataset.p = p.id; el.innerHTML = tk(p.token); box.append(el); }
    const i = shown[p.id], [x, y] = xy(i), l = by[i], k = l.indexOf(p.id), n = l.length, cols = n > 4 ? 3 : 2, dx = n > 1 ? (k % cols - (cols - 1) / 2) * 4.4 : 0, dy = n > 1 ? (Math.floor(k / cols) - (Math.ceil(n / cols) - 1) / 2) * 2.7 : 0;
    el.className = 'pawn' + (p.id === act ? ' on' : ''); el.style.left = (x + .5) / 7 * 100 + dx + '%'; el.style.top = (y + .55) / 13 * 100 + dy + '%';
  });
}
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = n => `<div class="die" role="img" aria-label="${n}">${PIPS[n].map(k => `<i style="grid-area:${Math.ceil(k / 3)}/${(k - 1) % 3 + 1}"></i>`).join('')}</div>`;
const b = (x, a, cls, off) => `<button class="${cls || ''}" ${off ? 'disabled' : ''} data-act='${JSON.stringify(a)}'>${x}</button>`;
function center() {
  const ph = E.phase(G), act = E.actor(G), mine = act === S.me, p = P(act), i = me(); let h = '', a = '';
  if (ph === 'fin' && G.status === 'fin') {
    const w = P(G.winner); h = `<h3>${w.id === S.me ? '¡Ganas!' : 'Gana ' + esc(w.name)}</h3><p>${w.id === S.me ? 'Madrid es tuyo. Ahora, a ver quién paga el alquiler.' : 'Se queda con las llaves de medio Madrid.'}</p>`; a = '<button class="leave">Volver al inicio</button>';
  } else if (busy) h = `<h3>${esc(doing || 'Un momento')}…</h3>`;
  else if (ph === 'subasta') {
    const u = G.auction, c = E.BOARD[u.prop], nx = u.bid || 0, min = u.bid ? u.bid + E.CFG.step : E.CFG.minBid;
    h = `<h3>Subasta: ${c.name}</h3><p>Precio normal: ${eur(c.price)}</p><p>${u.high ? `Gana ${esc(P(u.high).name)} con ${eur(u.bid)}` : 'Aún no hay pujas'}</p><p>${mine ? 'Te toca pujar' : 'Decide ' + esc(p.name)}</p>`;
    if (mine) a = `<div class="row">${[min, nx + 25 * K, nx + 100 * K].map(n => b(eur(n).replace(' €', '&nbsp;€'), { t: 'pujar', n }, 'sun', n > i.cash)).join('')}</div>` + b('Me retiro', { t: 'pasar' });
  } else if (ph === 'deuda') {
    const d = G.debts[0]; h = `<h3>${mine ? 'Te falta dinero' : esc(p.name) + ' no puede pagar'}</h3><p>${mine ? 'Debes' : 'Debe'} ${eur(d.amount)} por ${esc(d.why)}.</p>`;
    if (mine) { h += '<p>Hipoteca bienes o vende edificios. Se paga solo en cuanto te llegue.</p>'; a = '<button class="sun" data-tabgo="bienes">Ver mis bienes</button><button data-quiebra>Declararme en quiebra</button>'; }
  } else if (!mine) h = `<h3>Turno de ${esc(p.name)}</h3>${p.bot || p.auto || S.online.includes(p.id) ? '' : '<p>Está desconectado. Puede sustituirle un bot hasta que vuelva: mira la lista de jugadores.</p>'}`;
  else if (ph === 'tirar') {
    h = `<h3>${p.jail ? 'Estás en el juzgado' : G.again ? 'Dobles: tiras otra vez' : 'Es tu turno'}</h3>` + (p.jail ? `<p>${['Te asignan abogado de oficio. Está de vacaciones.', 'Segunda vista. Han perdido tu expediente. Dos veces.', 'Última vista. Si no hay dobles, ' + (E.fine(G) ? 'pagas la fianza y sales.' : 'tu caso prescribe y sales gratis.')][p.jail - 1]} Con dobles quedas libre.</p>` : '');
    a = b('Tirar los dados', { t: 'tirar' }, 'sun') + (p.jail ? (E.fine(G) ? b('Pagar la fianza: ' + eur(E.fine(G)), { t: 'fianza' }, '', p.cash < E.fine(G)) : '') + (p.cards.length ? b('Llamar al primo (usar carta)', { t: 'carta' }) : '') : '');
  } else if (ph === 'comprar') { const c = E.BOARD[p.pos]; h = `<h3>${c.name} está libre</h3><p>${c.g ? E.GROUPS[c.g].name + '. ' : ''}Alquiler ${c.rent ? 'inicial de ' + eur(E.conGob(G, p.pos, c.rent[0])) : 'según lo que reúnas'}.</p>`; a = b('Comprar por ' + eur(c.price), { t: 'comprar' }, 'sun', p.cash < c.price) + b('Sacar a subasta', { t: 'subastar' }); }
  else if (ph === 'urnas') { const k = G.gob ? G.gob.k : 'gestora'; h = `<h3>Hay elecciones</h3><p>Puedes respetar la democracia o hacer una donación anónima de ${eur(E.SOBRE)}. Una de cada tres veces hay cámara y acabas en el juzgado.</p>`; a = b('Dejar que voten', { t: 'votar' }, 'sun') + ['social', 'capital'].filter(g => g !== k).map(g => b(`✉️ Sobre para ${E.GOBS[g].n} ${E.GOBS[g].e}`, { t: 'sobre', g }, '', p.cash < E.SOBRE)).join(''); }
  else if (ph === 'huelga') h = '<h3>Los vecinos te escuchan</h3><p>Toca en el tablero un bien de un rival (en azul). El próximo que caiga allí no pagará.</p>';
  else if (ph === 'fin') { h = '<h3>¿Algo más?</h3><p>Puedes construir, hipotecar o negociar antes de terminar.</p>'; a = b('Terminar turno', { t: 'fin' }, 'sun'); }
  const card = !busy && G.card ? `<div class="card ${G.card.deck}"><b>${G.card.e || ''} ${esc(G.card.h || MAZO[G.card.deck])}</b>${esc(G.card.x)}${G.card.ef ? `<em class="${G.card.b > 0 ? 'si' : G.card.b < 0 ? 'no' : ''}">${esc(G.card.ef)}</em>` : ''}</div>` : '';
  const rolled = G.fx.some(f => f.t === 'dice') && lastDice !== G.seq; if (rolled) lastDice = G.seq;
  const t = G.trades.find(x => x.to === S.me);
  const feed = busy || G.status === 'fin' ? '' : `<div class="feed">${G.log.slice(mine ? -1 : -2).reverse().map(x => `<span>${esc(x.length > 90 ? x.slice(0, 88) + '…' : x)}</span>`).join('')}</div>`;
  const tr = t && !busy && G.status === 'playing' ? `<button class="ghost" data-tabgo="tratos">Tienes un trato de ${esc(P(t.from).name)}</button>` : '';
  const html = V ? `<div class="hh">${h}</div>${mine && !busy ? card : ''}${card && mine ? '' : feed}${tr || a ? `<div class="acts">${tr}${a}</div>` : ''}` : `<div>${card || `<div class="logo">${logo.x || ''}</div>`}<div class="brand">Buitrelandia</div></div><div>${G.dice ? `<div class="dice">${G.dice.map(die).join('')}</div>` : ''}<div class="feed">${busy ? '' : G.log.slice(-3).reverse().map(x => `<span>${esc(x.length > 80 ? x.slice(0, 78) + '…' : x)}</span>`).join('')}</div></div><div>${h}</div><div class="acts">${t && !busy && G.status === 'playing' ? `<button class="ghost" data-tabgo="tratos">Tienes un trato de ${esc(P(t.from).name)}</button>` : ''}${a}<div class="cashme">${eur(i.cash)}</div></div>`;
  if (center.h !== html) { center.h = html; $('center').innerHTML = html; }
  if (rolled && !V) $('center').querySelector('.dice').classList.add('roll');
}
const short = n => n >= 1e6 ? (Math.floor(n / 1e4) / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 }) + ' M€' : Math.floor(n / K) + ' mil €';
function players() {
  const act = E.actor(G), mineFirst = [...G.players].sort((x, y) => (y.id === S.me) - (x.id === S.me));
  const sh = !V ? '' : mineFirst.map(p => `<button class="chip${p.id === act ? ' on' : ''}${p.out ? ' out' : ''}" data-who="${p.id}" style="--c:${V.col[G.players.indexOf(p)]}" aria-label="${esc(p.name)}, ${eur(p.cash)}">${tk(p.token)}<span><b>${p.id === S.me ? 'Tú' : esc(p.name)}</b><i>${p.out ? 'Quiebra' : p.id === S.me ? eur(p.cash) : short(p.cash)}</i></span></button>`).join('');
  if (players.h !== sh) { const k = $('strip').scrollLeft; $('strip').innerHTML = players.h = sh; $('strip').scrollLeft = k; }
  $('players').innerHTML = G.players.map(p => { const n = E.owns(G, p.id).length, off = !p.bot && !S.online.includes(p.id), why = p.out ? 'En quiebra' : [n + (n === 1 ? ' propiedad' : ' propiedades'), p.jail ? 'en el juzgado' : '', p.auto ? 'juega un bot' : off ? 'desconectado' : ''].filter(Boolean).join(', ');
    return `<div class="pl ${p.id === act ? 'on' : ''} ${p.out ? 'out' : ''}">${tk(p.token)}<div><b>${esc(p.name)}${p.id === S.me ? ' (tú)' : ''}</b><small>${why}</small></div>${off && !p.auto && !p.out && G.status === 'playing' ? `<button data-swap="${p.id}">Poner bot</button>` : ''}<span class="mo">${eur(p.cash)}</span></div>`; }).join('');
}
const chip = i => { const c = E.BOARD[i], q = G.props[i]; return `<button class="pp" data-cell="${i}" style="--g:${color(c)}"><i></i><span>${c.name}</span><span>${q.m ? 'hipotecado' : q.h === 5 ? '🏨' : q.h ? '🏠'.repeat(q.h) : eur(c.price)}</span></button>`; };
const sideTxt = x => [x.cash ? eur(x.cash) : '', ...x.props.map(i => E.BOARD[i].name + (G.props[i] && G.props[i].m ? ' (hipotecado)' : '')), x.cards ? x.cards + ' carta del juzgado' : ''].filter(Boolean).join(', ') || 'nada';
function panel() {
  document.querySelectorAll('#tabs button').forEach(x => { const t = x.dataset.tab, n = t === 'tratos' ? G.trades.filter(y => y.to === S.me).length : t === 'chat' ? unread : 0; x.setAttribute('aria-pressed', t === tab); x.textContent = { bienes: 'Mis bienes', tratos: 'Tratos', registro: 'Registro', chat: 'Chat' }[t] + (n ? ` (${n})` : ''); if (t === 'chat') x.hidden = !!net.local; });
  $('tabs').style.gridTemplateColumns = `repeat(${net.local ? 3 : 4},1fr)`; $('mylink2').hidden = !!net.local; $('chatf').hidden = tab !== 'chat';
  let h = '';
  if (tab === 'bienes') { const m = E.owns(G, S.me); h = (m.length ? m.sort((x, y) => x - y).map(chip).join('') : '<p>Todavía no tienes nada. Compra donde caigas.</p>') + (me().cards.length ? `<p>⚖️ Cartas para salir del juzgado: ${me().cards.length}</p>` : '') + `<p>Quedan ${G.houses} casas y ${G.hotels} hoteles por construir.${G.opts.rounds ? ` Ronda ${G.round} de ${G.opts.rounds}.` : ` Ronda ${G.round}.`}</p>`; }
  if (tab === 'tratos') h = (G.status === 'playing' && !me().out ? '<button class="big" data-newtrade>Proponer un trato</button>' : '') + '<div style="height:10px"></div>' + (G.trades.map(t => `<div class="tr"><p><b>${esc(P(t.from).name)}</b> da: ${sideTxt(t.give)}</p><p><b>${esc(P(t.to).name)}</b> da: ${sideTxt(t.get)}</p>${t.to === S.me ? `<div class="row">${b('Aceptar', { t: 'aceptar', id: t.id }, 'sun')}${b('Rechazar', { t: 'rechazar', id: t.id })}</div>` : t.from === S.me ? b('Retirar oferta', { t: 'rechazar', id: t.id }, 'ghost') : ''}</div>`).join('') || '<p>No hay tratos sobre la mesa.</p>');
  if (tab === 'registro') h = G.log.slice().reverse().map(x => `<p>${esc(x)}</p>`).join('');
  if (tab === 'chat') { if (!V || menu || innerWidth >= 900) unread = 0; h = S.chat.map(c => `<p><b>${esc(c.n)}:</b> ${esc(c.x)}</p>`).join('') || '<p>Nadie ha dicho nada todavía.</p>'; }
  if (panel.h !== h) { panel.h = h; $('panel').innerHTML = h; if (tab === 'chat') $('panel').scrollTop = 1e6; }
}
function render() { if (!G || G.status === 'lobby') return; govBar(); cells(); pawns(); center(); players(); panel(); if ($('dlg').open && $('dlg').dataset.cell) deed(+$('dlg').dataset.cell); }

/* ---------- Diálogos ---------- */
function dlg(h, cell) { const d = $('dlg'); d.dataset.cell = cell ?? ''; if (dlg.h !== h || !d.open) d.innerHTML = dlg.h = h; if (!d.open) d.showModal(); }
const HELP = { get salida() { return `Cada vez que pasas o caes aquí cobras. Ahora mismo te tocarían ${eur(E.salary(G, S.me))}, según el Gobierno y los bienes que tengas.`; }, urnas: `Si caes aquí hay elecciones. Puedes dejar que voten o dar un sobre de ${eur(E.SOBRE)} al partido que te convenga. Una de cada tres veces te pillan: pierdes el dinero y vas al juzgado.`, get juzgado() { return `Si caes de paso, solo vienes a saludar. Si te mandan aquí, sales con dobles, con una carta o ${E.fine(G) ? 'pagando la fianza de ' + eur(E.fine(G)) : 'esperando a que prescriba (este Gobierno no admite fianzas)'}. Al tercer intento sales sí o sí.${G.gob && G.gob.k === 'social' ? ' Con este Gobierno, desde el juzgado no cobras alquileres.' : ' Mientras tanto sigues cobrando alquileres: para eso está el administrador.'}`; }, asamblea: 'Eliges un bien de un rival y se declara en huelga: el próximo que caiga allí no paga alquiler.', inspeccion: 'Te han pillado. Vas directo al juzgado sin cobrar.', burofax: 'Robas una carta de Burofax. Casi nunca son buenas noticias.', pelotazo: 'Robas una carta de Pelotazo. A veces sale bien.', pago: 'Pagas esta cantidad a la banca.' };
function deed(i) {
  const c = E.BOARD[i], q = G.props[i];
  if (!c.price) return dlg(`<h2>${c.name}</h2><p>${HELP[c.t]}${c.amount ? ' Ahora son ' + eur(E.tax(G, c)) + '.' : ''}</p><div class="acts"><button data-close>Cerrar</button></div>`, i);
  const cg = n => eur(E.conGob(G, i, n)), go = E.gob(G);
  const rows = c.rent ? [['Alquiler', cg(c.rent[0])], ['Con el grupo completo', cg(c.rent[0] * 2)], ...[1, 2, 3, 4].map(n => [n + (n > 1 ? ' casas' : ' casa'), cg(c.rent[n])]), ['Hotel', cg(c.rent[5])], ['Cada edificio cuesta', eur(E.houseCost(G, c.g))]]
    : c.t === 'nudo' ? [['Con 1 nudo', cg(20 * K)], ['Con 2 nudos', cg(50 * K)], ['Con 3 nudos', cg(110 * K)], ['Con 4 nudos', cg(220 * K)]] : [['Con 1 negocio', 'dados × 5.000 €'], ['Con los 2', 'dados × 12.000 €']];
  rows.push(['Hipoteca', eur(c.price / 2)]);
  const ph = E.phase(G), turn = E.actor(G) === S.me && !busy, mine = q && q.o === S.me; let a = '';
  if (turn && ph === 'huelga' && E.strikable(G, S.me).includes(i)) a = b('Montar huelga aquí', { t: 'huelga', i }, 'sun');
  if (mine && turn && ['tirar', 'fin', 'deuda', 'comprar'].includes(ph)) {
    const free = ['tirar', 'fin'].includes(ph);
    if (c.g && !q.m && free) { const w = E.whyNotBuild(G, S.me, i); a += b(`Construir ${q.h === 4 ? 'hotel' : 'casa'} (${eur(E.houseCost(G, c.g))})`, { t: 'construir', i }, 'sun', !!w) + (w ? `<small>${w}</small>` : ''); }
    if (q.h) { const w = E.whyNotSell(G, S.me, i); a += b(`Vender un edificio (+${eur(E.GROUPS[c.g].house / 2)})`, { t: 'vender', i }, '', !!w) + (w ? `<small>${w}</small>` : '') + b('Vender todos los del grupo', { t: 'vendergrupo', i }); }
    if (q.m && free) a += b(`Levantar hipoteca (${eur(E.unmortgageCost(i))})`, { t: 'levantar', i }, 'sun', me().cash < E.unmortgageCost(i));
    if (!q.m && !E.whyNotMortgage(G, S.me, i)) a += b(`Hipotecar (+${eur(c.price / 2)})`, { t: 'hipotecar', i });
  } else if (mine && G.status === 'playing') a = '<small>Podrás construir o hipotecar en tu turno.</small>';
  dlg(`<div class="deed" style="--g:${color(c)}"><h2>${c.name}</h2><p>${c.g ? E.GROUPS[c.g].name : c.t === 'nudo' ? 'Nudo de transporte' : 'Negocio'}. ${q ? 'De ' + esc(P(q.o).name) + (q.m ? ', hipotecado' : '') + '.' : 'Libre por ' + eur(c.price) + '.'}${G.strikes[i] ? ' En huelga de alquileres.' : ''}</p><table>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${(c.t === 'barrio' ? go.rent : c.t === 'nudo' ? go.nudo : 1) !== 1 ? `<small>Precios con ${go.n} ${go.e}: cambian con el Gobierno.</small>` : ''}<div class="acts">${a}<button class="ghost" data-close>Cerrar</button></div></div>`, i);
}
function trade(to) {
  const riv = G.players.filter(p => !p.out && p.id !== S.me); if (!riv.length) return; to = to || riv[0].id;
  const side = (id, n) => `<div><h3>${n === 'give' ? 'Tú das' : 'Tú recibes'}</h3><label>Dinero (miles de €)<input type="number" inputmode="numeric" min="0" step="1" name="${n}-cash" placeholder="0"></label>${E.owns(G, id).sort((x, y) => x - y).map(i => { const lock = E.BOARD[i].g && E.groupOf(i).some(j => G.props[j] && G.props[j].h); return `<label class="chk"><input type="checkbox" name="${n}" value="${i}" ${lock ? 'disabled' : ''}><span style="border-left:6px solid ${color(E.BOARD[i])};padding-left:5px">${E.BOARD[i].name}${G.props[i].m ? ' (hip.)' : ''}</span></label>`; }).join('')}${P(id).cards.length ? `<label class="chk"><input type="checkbox" name="${n}-card">Carta del juzgado</label>` : ''}</div>`;
  dlg(`<form id="tf"><h2>Proponer un trato</h2><label>Con<select id="tto">${riv.map(p => `<option value="${p.id}" ${p.id === to ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><div class="two">${side(S.me, 'give')}${side(to, 'get')}</div><small>Los barrios con edificios en su grupo no se pueden ceder. Quien recibe algo hipotecado paga un 10 % de interés.</small><div class="acts"><button>Enviar oferta</button><button type="button" class="ghost" data-close>Cancelar</button></div></form>`);
  $('tto').onchange = e => trade(e.target.value);
  $('tf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target), s = n => ({ cash: Math.round(Number(f.get(n + '-cash') || 0)) * K, props: f.getAll(n).map(Number), cards: f.get(n + '-card') ? 1 : 0 });
    try { await net.send({ t: 'ofrecer', to: $('tto').value, give: s('give'), get: s('get') }); $('dlg').close(); tab = 'tratos'; panel(); say('Oferta enviada.'); } catch (x) { say(x.message); } };
}
$('rules').onclick = () => dlg(`<h2>Cómo se juega</h2><ul><li>Gana quien arruina a los demás o, con límite de rondas, quien acaba con más patrimonio.</li><li>Empiezas con ${eur(E.CFG.start)} y cobras ${eur(E.CFG.salary)} por vuelta, más o menos según quien gobierne.</li><li>El Gobierno cambia alquileres, obras, impuestos y fianza. Dura ${E.LEGISLATURA} rondas, salvo que lo tumbe una carta o alguien caiga en Urnas. Toca su nombre, arriba, para ver sus normas.</li><li>Si caes en algo libre, lo compras o sale a subasta para todos.</li><li>Con el grupo completo cobras el doble y puedes construir, siempre de forma equilibrada: hasta 4 casas y luego hotel.</li><li>Solo hay ${E.CFG.houses} casas y ${E.CFG.hotels} hoteles. Si se acaban, no se construye.</li><li>Los edificios se venden a mitad de precio. Hipotecar te da la mitad del valor; levantarla cuesta un 10 % más.</li><li>Con dobles repites. Al tercer doble seguido vas al juzgado.</li><li>Del juzgado sales con dobles, pagando la fianza o con una carta. Al tercer intento sales sí o sí.</li><li>En la Asamblea vecinal montas una huelga de alquileres en un bien de un rival.</li><li>Puedes proponer tratos en cualquier momento, salvo durante una subasta.</li></ul><div class="acts"><button data-close>Entendido</button></div>`);

/* ---------- Tablero 3D ---------- */
const HORAS = { auto: ['🕒', 'Automático: según la hora de Madrid'], dia: ['☀️', 'Siempre de día'], noche: ['🌙', 'Siempre de noche'] };
function govBar() { const go = E.gob(G), n = E.LEGISLATURA - (G.round - (G.gob ? G.gob.r : G.round)), h = `<span>${go.e}</span><b>${go.c}</b><i>${n > 1 ? 'Quedan ' + n + ' rondas' : 'Elecciones ya'}</i>`; const x = $('gob'); x.hidden = G.status !== 'playing'; if (x.h !== h) { x.innerHTML = x.h = h; x.style.setProperty('--c', go.col); x.setAttribute('aria-label', `Gobierna ${go.n}. Ver sus normas`); } }
const govList = go => `<ul class="gl">${go.r.map(([s, x]) => `<li class="${s === '▲' ? 'si' : s === '▼' ? 'no' : ''}"><i>${s}</i>${esc(x)}</li>`).join('')}</ul>`;
$('gob').onclick = () => { const k = G.gob ? G.gob.k : 'gestora', go = E.GOBS[k]; dlg(`<div class="deed" style="--g:${go.col}"><h2>${go.e} ${go.n}</h2><p><b>${go.lema}</b></p>${govList(go)}<p>Ahora mismo cobrarías ${eur(E.salary(G, S.me))} al pasar por la Ronda.</p><details><summary>Qué harían los demás</summary>${Object.keys(E.GOBS).filter(x => x !== k).map(x => `<h3>${E.GOBS[x].e} ${E.GOBS[x].n}</h3>${govList(E.GOBS[x])}`).join('')}</details><p><small>Un Gobierno dura ${E.LEGISLATURA} rondas. Antes puede caer por una carta, por una moción de censura o por un sobre bien puesto en Urnas. Los partidos son inventados; el parecido, no tanto.</small></p><div class="acts"><button data-close>Cerrar</button></div></div>`); };
function hourBtn() { const h = ls.get('hora', 'auto'), x = document.querySelector('[data-tool=hora]'); x.textContent = HORAS[h][0]; x.setAttribute('aria-label', 'Luz del tablero. ' + HORAS[h][1]); }
function sceneBtn() { document.querySelector('[data-tool=escenas]').textContent = 'Escenas: ' + (ls.get('escenas', true) ? 'sí' : 'no'); }
function drawer(on) { menu = on; document.body.classList.toggle('menu', on); if (on && G) panel(); }
function flat() { if (V) V.flush(); V = null; document.body.classList.remove('g3'); $('stage').hidden = true; center.h = null; if (G) render(); }
/** Galería para ver desahucios, gobiernos y cartas: añade ?escenas a la dirección. */
async function gallery() {
  const { BARRIOS, actosDe } = await import('./desahucios.js'), T = { judicial: 'Comisión judicial', llave: 'La llave no entra', cacerola: 'Cacerolada', tele: 'En directo', zapatilla: 'Zapatillazos', turistas: 'Llegan los turistas', cheque: 'El cheque' };
  $('home').hidden = true; const d = document.createElement('section'); d.id = 'gal'; document.body.append(d); let i = BARRIOS[0], v = 0, on = false, mode = 'd', n = { burofax: 0, pelotazo: 0, urnas: 0 };
  const bt = (k, x, t, p) => `<button class="${p || 'sun'}" data-${k}="${x}">${t}</button>`;
  const draw = () => { d.innerHTML = `<div class="gt">${[['d', 'Desahucios'], ['g', 'Gobiernos'], ['c', 'Cartas']].map(([k, t]) => `<button aria-pressed="${k === mode}" data-modo="${k}">${t}</button>`).join('')}</div>` + (mode === 'd' ? `<label for="gb">Barrio</label><select id="gb">${BARRIOS.map(x => `<option value="${x}" ${x === i ? 'selected' : ''}>${E.BOARD[x].name}</option>`).join('')}</select><div class="ga">${actosDe(E.BOARD[i].g).map(a => bt('acto', a, T[a])).join('')}</div>` : mode === 'g' ? `<div class="ga">${Object.keys(E.GOBS).map(k => bt('gob', k, E.GOBS[k].e + ' ' + E.GOBS[k].c)).join('')}</div>` : `<div class="ga">${Object.keys(MAZO).map(k => bt('mazo', k, `${ICON[k]} ${MAZO[k]} (${n[k] % E.CARDS[k].length + 1} de ${E.CARDS[k].length})`)).join('')}${bt('juez', 1, '⚖️ El mazo del juez')}</div>`) + '<button class="ghost" data-salir>Ir al juego</button>'; const r = d.getBoundingClientRect(); V.setFree({ x: 0, y: 0, w: innerWidth, h: r.top }); };
  const look = () => V.follow(mode === 'd' ? i : mode === 'g' ? 21 : 6, 8); draw(); look(); d.onchange = e => { i = +e.target.value; draw(); look(); };
  d.onclick = async e => { const t = e.target.closest('button'); if (!t || on) return; const x = t.dataset; if (x.salir !== undefined) { location.href = location.pathname; return; } if (x.modo) { mode = x.modo; draw(); return look(); }
    on = true; d.classList.add('off'); V.setFree({ x: 0, y: 0, w: innerWidth, h: innerHeight });
    if (x.acto) await V.escena(i, x.acto, v++ * 17 + i, ls.get('nombre', '') || 'Fondo Carroña'); else if (x.gob) await V.investir(x.gob, v++); else if (x.juez) await V.mazo(); else { const k = E.CARDS[x.mazo][n[x.mazo]++ % E.CARDS[x.mazo].length], [ef, b] = E.effect({ gob: null }, k); await V.card({ deck: x.mazo, ...k, ef, b }); }
    d.classList.remove('off'); on = false; draw(); look(); };
}
function space() { // hueco que dejan libre los paneles: ahí se encuadra el tablero
  if (!V || $('stage').hidden || $('gal')) return; const s = $('stage').getBoundingClientRect(); let y0 = 0, y1 = s.height;
  if (!$('game').hidden) { y0 = $('strip').getBoundingClientRect().bottom + 4; y1 = Math.min(y1, $('center').getBoundingClientRect().top - 6); } else y1 = s.height * .55; V.setFree({ x: 0, y: y0, w: s.width, h: y1 - y0 });
}
async function boot3d() {
  if (LOCAL_ONLY || ls.get('plano', false)) return;
  try {
    const x = document.createElement('canvas'); if (!x.getContext('webgl2')) return; const m = await import('./tablero3d.js');
    await Promise.race([Promise.all(['400 40px Bungee', '700 40px "Barlow Semi Condensed"'].map(f => document.fonts.load(f))), pause(2500)]).catch(() => {});
    $('stage').hidden = false; document.body.classList.add('g3');
    const v = m.createBoard($('stage'), { emoji: Object.fromEntries(Object.entries(TOK).map(([k, a]) => [k, k === 'buitre' ? '🦅' : a[0]])), hour: ls.get('hora', 'auto'), onCell: i => { if (G && G.status !== 'lobby') deed(i); }, onFail: () => { flat(); say('El 3D ha fallado en este dispositivo. Sigues con el tablero plano.'); } });
    v.col = m.PCOL; V = v; window.Tablero = v; center.h = null; new ResizeObserver(space).observe($('center')); new MutationObserver(space).observe($('game'), { attributes: true }); addEventListener('resize', space);
    if (G && G.status !== 'lobby') { v.sync(G, shown, false).then(resume); render(); } space(); if (/[?&]escenas/.test(location.search)) gallery();
  } catch (e) { console.warn(e); flat(); }
}

/* ---------- Toques ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) { if (e.target === $('dlg')) $('dlg').close(); return; } const d = t.dataset;
  if (d.tool === 'menu') drawer(!menu);
  else if (d.tool === 'vista' && V) { if (V.isWide()) V.follow(shown[S.me], 8.4); else V.wide(); }
  else if (d.tool === 'hora' && V) { const l = Object.keys(HORAS), h = l[(l.indexOf(ls.get('hora', 'auto')) + 1) % 3]; ls.set('hora', h); hourBtn(); V.setHour(h); say(HORAS[h][1] + '.'); }
  else if (d.tool === 'escenas') { ls.set('escenas', !ls.get('escenas', true)); sceneBtn(); say(ls.get('escenas', true) ? 'Verás desahucios e investiduras.' : 'Sin escenas de desahucio ni de investidura en este dispositivo.'); }
  else if (d.tool === 'plano') { ls.set('plano', !!V); location.reload(); }
  else if (d.who && V) { if (!P(d.who).out) V.follow(shown[d.who], 8.4); }
  else if (d.act) { const a = JSON.parse(d.act); if (a.t === 'huelga' || (V && ['construir', 'vender', 'vendergrupo'].includes(a.t))) { if ($('dlg').open) $('dlg').close(); drawer(false); } send(a); }
  else if (d.cell !== undefined) deed(+d.cell);
  else if (d.close !== undefined) $('dlg').close();
  else if (d.tab) { tab = d.tab; panel(); }
  else if (d.tabgo) { tab = d.tabgo; panel(); if (V) drawer(true); else $('tabs').scrollIntoView({ behavior: 'smooth' }); }
  else if (d.newtrade !== undefined) trade();
  else if (d.quiebra !== undefined) dlg('<h2>¿Seguro?</h2><p>Lo pierdes todo y quedas fuera de la partida. No se puede deshacer.</p><div class="acts"><button data-quiebraok>Sí, me declaro en quiebra</button><button class="ghost" data-close>Seguir intentándolo</button></div>');
  else if (d.quiebraok !== undefined) { $('dlg').close(); send({ t: 'quiebra' }); }
  else if (d.mine !== undefined) copy(link() + '.' + net.cred.key, 'Enlace personal copiado.');
  else if (d.swap) net.swap(d.swap).catch(x => say(x.message));
  else if (d.tok) { sel = d.tok; home(); }
  else if (d.bots) { try { practice(+d.bots); } catch (x) { say(x.message); } }
  else if (d.resume) enter(ls.get('salas', [])[d.resume]);
  else if (d.local !== undefined) { const l = ls.get('local'); reset(); net = Local(l.game, l.id); }
  else if (t.classList.contains('leave')) leave();
});
$('lopts').onchange = e => { if (e.target.id === 'rnd') send({ t: 'rondas', n: +e.target.value }); };
$('chatf').onsubmit = async e => { e.preventDefault(); const x = $('chatx').value.trim(); if (!x) return; try { await net.chat(x); $('chatx').value = ''; } catch (y) { say(y.message); } };

/* ---------- Arranque: enlace de invitación (#ABCDE) o personal (#ABCDE.clave) ---------- */
document.querySelector('[data-tool=plano]').textContent = ls.get('plano', false) ? 'Tablero 3D' : 'Tablero plano'; hourBtn(); sceneBtn(); boot3d();
logo().then(() => { if (G && G.status !== 'lobby') center(); }); home();
function fromHash() {
  const m = !LOCAL_ONLY && location.hash.match(/^#([A-Za-z2-9]{5})(?:\.([\w-]{20,}))?$/); if (!m) return; const code = m[1].toUpperCase(), old = ls.get('salas', []).find(x => x.code === code);
  if (m[2]) enter({ code, key: m[2], name: old ? old.name : 'mi ficha' }); else if (old) enter(old); else { $('code').value = code; say('Pon tu nombre, elige ficha y pulsa Unirme.'); }
}
fromHash(); window.addEventListener('hashchange', fromHash);
})();
