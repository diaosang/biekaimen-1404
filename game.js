'use strict';
/* =========================================================
 * 备注：别开门 —— 深夜外卖恐怖记忆游戏
 * 纯前端，无依赖。图片为 AI 生成，音效全部由 WebAudio 实时合成。
 * ========================================================= */

/* ---------- 1. 工具 ---------- */
const $ = (s, r = document) => r.querySelector(s);
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const IMG = n => `img/${n}.jpg`;
const delay = ms => new Promise(r => setTimeout(r, ms));
const pad = n => String(n).padStart(2, '0');
const rev = s => [...String(s ?? '')].reverse().join('');
const spaced = s => [...String(s ?? '')].join(' ');
const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };
function code4() { let s; do { s = String(rnd(10000)).padStart(4, '0'); } while (new Set(s).size < 3 || s === rev(s)); return s; }
function mutateCode(s) { const i = rnd(4); let d; do { d = String(rnd(10)); } while (d === s[i]); return s.slice(0, i) + d + s.slice(i + 1); }
function swapCode(s) { for (let t = 0; t < 30; t++) { const i = rnd(3); if (s[i] !== s[i + 1]) return s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); } return mutateCode(s); }
function realHHMM() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function garble(t) { const g = '█▓▒░#%&@$*?'; return [...t].map(c => (c === ' ' || Math.random() > 0.65) ? c : pick([...g])).join(''); }

/* ---------- 2. 可中断流程 ---------- */
class Abort extends Error {}
let RUN = 0;
let waiters = [];
function sleep(ms) { const r = RUN; return new Promise((res, rej) => setTimeout(() => (r === RUN ? res() : rej(new Abort())), ms)); }
function waitEv(name, filter) { const r = RUN; return new Promise((res, rej) => waiters.push({ name, filter, res, rej, r })); }
function emit(name, data) {
  const keep = [];
  for (const w of waiters) {
    if (w.r !== RUN) { w.rej(new Abort()); continue; }
    if (w.name === name && (!w.filter || w.filter(data))) w.res(data); else keep.push(w);
  }
  waiters = keep;
}
function race(ms, name) {
  const r = RUN;
  return new Promise((res, rej) => {
    let done = false, t = 0;
    const w = {
      name, r,
      res: d => { if (done) return; done = true; clearTimeout(t); res(d); },
      rej: e => { if (done) return; done = true; clearTimeout(t); rej(e); },
    };
    waiters.push(w);
    t = setTimeout(() => {
      if (done) return; done = true;
      waiters = waiters.filter(x => x !== w);
      r === RUN ? res('timeout') : rej(new Abort());
    }, ms);
  });
}
function abortAll() { RUN++; const ws = waiters; waiters = []; ws.forEach(w => w.rej(new Abort())); }
async function waitView(pred, ev) { while (!pred()) await waitEv(ev); }

/* ---------- 3. 音效（WebAudio 合成） ---------- */
const A = {
  ctx: null, master: null, on: true, amb: null, _ring: 0, _heart: 0, _tq: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 6;
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.9 : 0;
    this.master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.wn = ctx.createBuffer(1, len, ctx.sampleRate); const d = this.wn.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.bn = ctx.createBuffer(1, len, ctx.sampleRate); const e = this.bn.getChannelData(0); let l = 0;
    for (let i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; e[i] = l * 3.5; }
    this.ambient(); this.tension(this._tq);
  },
  get t() { return this.ctx.currentTime; },
  src(buf, loop = true) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; return s; },
  g(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; },
  f(type, freq, q = 1) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; },
  osc(type, freq) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; },
  env(g, t, a, p, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone(f, dt, dur, v, type = 'sine') {
    if (!this.ctx) return; const t = this.t + dt;
    const o = this.osc(type, f), g = this.g(); this.env(g, t, 0.005, v, dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  ambient() {
    const rain = this.src(this.bn), rg = this.g(0.22); rain.connect(this.f('lowpass', 1100)).connect(rg).connect(this.master); rain.start();
    const hiss = this.src(this.wn), hg = this.g(0.012); hiss.connect(this.f('highpass', 5000)).connect(hg).connect(this.master); hiss.start();
    const hum = this.osc('sine', 50), mg = this.g(0.03); hum.connect(mg).connect(this.master); hum.start();
    const dg = this.g(0), df = this.f('lowpass', 240);
    [55, 58.27, 82.4, 110.6].forEach(fq => { const o = this.osc('sawtooth', fq); o.connect(df); o.start(); });
    const lfo = this.osc('sine', 0.13), lg = this.g(90); lfo.connect(lg).connect(df.frequency); lfo.start();
    df.connect(dg).connect(this.master);
    this.amb = { rg, hg, mg, dg, lvl: 0 };
  },
  tension(v) { this._tq = v; if (!this.ctx) return; this.amb.lvl = v; this.amb.dg.gain.setTargetAtTime(v * 0.07, this.t, 2); },
  silence(on) {
    if (!this.ctx) return; const a = this.amb, t = this.t, k = on ? 0.04 : 1.2;
    a.rg.gain.setTargetAtTime(on ? 0 : 0.22, t, k); a.hg.gain.setTargetAtTime(on ? 0 : 0.012, t, k);
    a.mg.gain.setTargetAtTime(on ? 0 : 0.03, t, k); a.dg.gain.setTargetAtTime(on ? 0 : a.lvl * 0.07, t, k);
  },
  dawn() {
    if (!this.ctx) return; const a = this.amb, t = this.t;
    a.rg.gain.setTargetAtTime(0.03, t, 3); a.dg.gain.setTargetAtTime(0, t, 2); a.mg.gain.setTargetAtTime(0, t, 2);
    [261.6, 329.6, 392, 523.3].forEach((fq, i) => {
      const o = this.osc('sine', fq), g = this.g(0); o.connect(g).connect(this.master); o.start(t);
      g.gain.setTargetAtTime(0.035, t + i * 0.6, 1.5); g.gain.setTargetAtTime(0, t + 16, 3); o.stop(t + 28);
    });
  },
  hit(t, s) {
    const o = this.osc('sine', 150); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.13);
    const g = this.g(); this.env(g, t, 0.003, Math.min(1.6, 0.9 * s), 0.2); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.3);
    const n = this.src(this.wn, false), ng = this.g(); this.env(ng, t, 0.002, Math.min(1, 0.45 * s), 0.06);
    n.connect(this.f('bandpass', 900 + Math.random() * 300, 1.4)).connect(ng).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.12);
  },
  knock(p = 'real', s = 1) {
    if (!this.ctx) return;
    const P = {
      real: [[0, 1], [0.17, 1], [0.34, 1], [1.05, 1.45]],
      even4: [[0, 1], [0.42, 1], [0.84, 1], [1.26, 1]],
      even5: [[0, 1], [0.3, 1], [0.6, 1], [0.9, 1], [1.2, 1]],
      longfirst: [[0, 1.45], [0.72, 1], [0.89, 1], [1.06, 1]],
      twotwo: [[0, 1], [0.17, 1], [0.62, 1], [0.79, 1]],
      heavy3: [[0, 1.75], [0.62, 1.75], [1.24, 1.75]],
    };
    let seq = P[p];
    if (p === 'bang') { seq = []; let t = 0; for (let i = 0; i < 9; i++) { seq.push([t, 1.3 + Math.random() * 0.6]); t += 0.09 + Math.random() * 0.12; } flashPhone(); }
    if (!seq) return;
    const t0 = this.t + 0.05; seq.forEach(([dt, k]) => this.hit(t0 + dt, k * s));
  },
  buzz() {
    if (!this.ctx) return; const t = this.t;
    for (let i = 0; i < 2; i++) {
      const st = t + i * 0.35, o = this.osc('square', 140), g = this.g(0), f = this.f('lowpass', 260);
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.12, st + 0.02); g.gain.setValueAtTime(0.12, st + 0.22); g.gain.linearRampToValueAtTime(0, st + 0.25);
      o.connect(f).connect(g).connect(this.master); o.start(st); o.stop(st + 0.3);
    }
  },
  ding() { this.tone(1046, 0, 0.25, 0.1); this.tone(1568, 0.09, 0.35, 0.08); },
  err() { this.tone(622, 0, 0.16, 0.11, 'triangle'); this.tone(466, 0.13, 0.32, 0.11, 'triangle'); },
  flashSnd() { this.tone(2400, 0, 0.05, 0.08, 'square'); this.staticN(0.18, 0.16); },
  sting() { if (!this.ctx) return; [1396, 1480, 1568, 2093].forEach((f, i) => this.tone(f, i * 0.012, 0.55, 0.06, 'sawtooth')); this.staticN(0.35, 0.18); this.thump(0, 0.9); },
  msg() { this.tone(880, 0, 0.12, 0.07); this.tone(1318, 0.07, 0.2, 0.06); },
  send() { this.tone(660, 0, 0.08, 0.05); },
  tap() { this.tone(1800, 0, 0.02, 0.025, 'triangle'); },
  blip(voice) {
    const base = voice === 'bad' ? 60 + Math.random() * 70 : voice === 'low' ? 105 + Math.random() * 20 : voice === 'hi' ? 240 + Math.random() * 60 : 165 + Math.random() * 45;
    this.tone(base, 0, 0.06, voice === 'bad' ? 0.1 : 0.05, voice === 'bad' ? 'sawtooth' : 'triangle');
  },
  staticN(d = 1, v = 0.15) {
    if (!this.ctx) return; const t = this.t;
    const n = this.src(this.wn, false), g = this.g(v);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + Math.max(0.05, d - 0.05)); g.gain.linearRampToValueAtTime(0, t + d);
    n.connect(this.f('bandpass', 2500, 0.6)).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + d);
  },
  glitch() { if (!this.ctx) return; for (let i = 0; i < 6; i++) this.tone(200 + Math.random() * 2000, i * 0.04, 0.03, 0.06, 'square'); this.staticN(0.3, 0.12); },
  paper() {
    if (!this.ctx) return; const t = this.t, n = this.src(this.wn, false), g = this.g();
    this.env(g, t, 0.01, 0.12, 0.25); n.connect(this.f('highpass', 2500)).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.3);
  },
  chime(big) { (big ? [523, 659, 784, 1046] : [784, 1046]).forEach((f, i) => this.tone(f, i * 0.09, big ? 1.2 : 0.4, 0.08)); },
  door() {
    if (!this.ctx) return; const t = this.t;
    const n = this.src(this.wn, false), g = this.g(); this.env(g, t, 0.002, 0.5, 0.05);
    n.connect(this.f('bandpass', 3000, 2)).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.08);
    const o = this.osc('sawtooth', 60); o.frequency.setValueAtTime(55, t + 0.1); o.frequency.linearRampToValueAtTime(95, t + 1.4);
    const f = this.f('bandpass', 500, 8); f.frequency.setValueAtTime(400, t + 0.1); f.frequency.linearRampToValueAtTime(1100, t + 1.4);
    const cg = this.g(); cg.gain.setValueAtTime(0.0001, t + 0.1); cg.gain.exponentialRampToValueAtTime(0.35, t + 0.3); cg.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    const l = this.osc('square', 18), lg = this.g(25); l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + 1.6);
    o.connect(f).connect(cg).connect(this.master); o.start(t + 0.1); o.stop(t + 1.6);
  },
  scream() {
    if (!this.ctx) return; const ctx = this.ctx, t = this.t;
    const out = this.g(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1.1, t + 0.015);
    out.gain.setValueAtTime(1.1, t + 0.5); out.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    const ws = ctx.createWaveShaper(); const cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 6); } ws.curve = cv;
    ws.connect(out).connect(this.master);
    [330, 452, 587, 790, 1040].forEach((fq, i) => {
      const o = this.osc(i % 2 ? 'sawtooth' : 'square', fq * 0.7);
      o.frequency.setValueAtTime(fq * 0.6, t); o.frequency.exponentialRampToValueAtTime(fq * 1.5, t + 0.2); o.frequency.exponentialRampToValueAtTime(fq * 0.9, t + 1.6);
      const l = this.osc('sine', 23 + i * 6), lg = this.g(fq * 0.06); l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + 1.7);
      const og = this.g(0.18); o.connect(og).connect(ws); o.start(t); o.stop(t + 1.7);
    });
    const n = this.src(this.wn, false), ng = this.g(0.5); n.connect(this.f('highpass', 1200)).connect(ng).connect(ws); n.start(t); n.stop(t + 1.7);
    const b = this.osc('sine', 90); b.frequency.setValueAtTime(110, t); b.frequency.exponentialRampToValueAtTime(28, t + 0.7);
    const bg = this.g(); this.env(bg, t, 0.005, 1.3, 0.9); b.connect(bg).connect(this.master); b.start(t); b.stop(t + 1.1);
  },
  ring(on) {
    clearInterval(this._ring); if (!on || !this.ctx) return;
    const r = () => [0, 0.25, 0.5, 0.75].forEach((d, i) => this.tone(i % 2 ? 660 : 880, d, 0.2, 0.07));
    r(); this._ring = setInterval(r, 2000);
  },
  thump(dt, v) {
    const t = this.t + dt, o = this.osc('sine', 60); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const g = this.g(); this.env(g, t, 0.01, v, 0.2); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.3);
  },
  heart(on) {
    clearInterval(this._heart); if (!on || !this.ctx) return;
    const b = () => { this.thump(0, 0.55); this.thump(0.22, 0.38); };
    b(); this._heart = setInterval(b, 1050);
  },
  setOn(v) { this.on = v; if (this.master) this.master.gain.setTargetAtTime(v ? 0.9 : 0, this.t, 0.05); },
};

/* ---------- 4. 状态与数据 ---------- */
const PHONE = $('#phone'), SCREEN = $('#screen');
const S = {
  ch: 'title', view: { app: 'lock' }, lock: false,
  clock: 13, battery: 33, objective: '',
  id: {}, orders: {}, order: null, lastOrder: null,
  shopId: null, cart: {}, note: '敲门就好', canOrder: true, openShops: ['mlt', 'fc', 'ap'],
  typing: null, chatChoices: null, chatThread: null,
  lockNotifs: [], badges: {}, sms: {}, smsOrder: [], album: [], notes: [], calls: [],
  cam: { v: null, log: [], asked: {}, waiting: false, deadline: 0, deadlineLen: 1, token: 0, shake: false, busy: false, fresh: false, zoom: false, badge: false, light: 0, zoomT: 0 },
  quiz: null, rateStars: 0, flags: {}, calm: false,
  stats: { start: 0, scares: 0, wrong: 0, quizWrong: 0 },
};

const SHOPS = {
  mlt: {
    name: '老街麻辣烫', img: 'food_malatang', rate: '4.8',
    items: [
      { id: 'm1', name: '招牌麻辣烫', desc: '自选荤素 · 微辣', price: 22 },
      { id: 'm2', name: '番茄锅麻辣烫', desc: '酸甜不辣', price: 24 },
      { id: 'm3', name: '炸豆皮', desc: '现炸', price: 6 },
      { id: 'm4', name: '红糖冰粉', desc: '解辣', price: 8 },
      { id: 'm5', name: '酸梅汤', desc: '冰的', price: 5 },
    ],
  },
  fc: {
    name: '金脆炸鸡 · 24h', img: 'food_chicken', rate: '4.6',
    items: [
      { id: 'f1', name: '原味炸鸡半只', desc: '外脆里嫩', price: 29 },
      { id: 'f2', name: '甜辣炸鸡半只', desc: '招牌酱', price: 32 },
      { id: 'f3', name: '粗薯条', desc: '撒梅子粉', price: 10 },
      { id: 'f4', name: '年糕串', desc: '两串', price: 9 },
      { id: 'f5', name: '冰可乐', desc: '330ml', price: 5 },
    ],
  },
  ap: { name: '阿婆夜粥', img: 'food_congee', rate: '5.0', items: [{ id: 'ap1', name: '白粥', desc: '一碗，温的', price: 0 }] },
};
const MEMOS = ['敲门就好', '放门口', '不要打电话', '多给点餐具'];
const MEMOS2 = ['多放辣', '不要葱', '酱料分开装', '别按门铃'];
const memoList = () => (S.ch === 'c2' ? MEMOS2 : MEMOS);

/* 三位骑手：每人的外貌、敲门方式、核对信息都不一样 */
const RIDERS = {
  a: { key: 'a', name: '周小满', th: 'ra', av: 'a_avatar', knock: 'twotwo', knockTxt: '两下，停一下，再两下', look: '短发 · 圆框眼镜', star: '4.92', trips: 862 },
  b: { key: 'b', name: '刘大强', th: 'rb', av: 'b_avatar', knock: 'heavy3', knockTxt: '三下，很重', look: '红围巾 · 胡茬', star: '4.88', trips: 5231 },
  c: { key: 'c', name: '陈默', th: 'rc', av: 'avatar', knock: 'real', knockTxt: '三短一长', look: '左眉有疤', star: '4.97', trips: 3127 },
};
const rider = o => RIDERS[((o || S.order) || {}).rider || 'a'];
const QSETS = {
  1: [{ id: 'name', t: '你叫什么名字？' }, { id: 'work', t: '你的工号是？' }, { id: 'code', t: '提取码是多少？' }, { id: 'items', t: '我点了什么？' }],
  2: [{ id: 'plate', t: '你的车牌号是？' }, { id: 'tail', t: '你手机尾号多少？' }, { id: 'code', t: '提取码是多少？' }, { id: 'note', t: '我备注写了什么？' }],
  3: [{ id: 'name', t: '你叫什么名字？' }, { id: 'work', t: '你的工号是？' }, { id: 'code', t: '提取码是多少？' }, { id: 'where', t: '三年前那单送到哪？' }],
};
const qset = () => QSETS[(S.order && S.order.n) || 1];

const NEWS = {
  a1: {
    title: '「他只是去送一碗粥」——青禾公寓外卖骑手失联三周年',
    src: '城市晚报 · 2026-12-07 22:10 · 阅读 10.4万', img: 'news', cap: '2023年12月8日凌晨，青禾公寓14楼。图 / 城市晚报',
    body: [
      '三年前的今天——2023年12月8日凌晨3点33分，23岁的饱饱外卖骑手陈默接到一笔订单：青禾公寓1404，白粥一碗，备注“放门口，别敲门”。',
      '楼道监控显示，陈默3点41分到达14楼。按照备注，他没有敲门，而是在1404门口站着等了41分钟。',
      '3点47分起，14楼的感应灯开始频繁闪烁。4点22分画面恢复时，门口只剩下一顶黄色头盔，和那碗粥。',
      '此后，陈默再也没有出现。他的电子工牌，有效期停在了2023年12月8日。',
      '当晚1404的租客告诉警方，她“一整晚都听见门外有人”，但始终没有开门。',
      '陈默的母亲至今保留着儿子的手机号。她说，儿子送餐有个习惯：“敲门总是三短一长，怕吓着人家。”',
      '青禾公寓1404此后多次易主。物业表示，14楼的灯“一直不太好”。',
    ],
    cm: [
      ['青禾12楼住户', '这两年半夜老有人敲门说送外卖，我根本没点过。'],
      ['匿名用户', '三短一长……我好像听过。'],
      ['夜班骑手老刘', '默子人很好，跑单从来不催人。愿他早点送完这一单。'],
      ['1404前租客', '对不起。'],
    ],
  },
  a2: {
    title: '饱饱外卖上线“安心送”：深夜订单需当面核验',
    src: '科技快讯 · 2026-11-30',
    body: [
      '饱饱外卖宣布，自即日起，22:00至次日06:00的订单将默认开启“安心送”服务：骑手到达后，需向顾客报出订单提取码，并可应要求出示电子工牌。',
      '平台建议用户通过智能猫眼与骑手对话，核对骑手姓名、工号、提取码与餐品信息。“任何一项对不上，都请不要开门。”',
      '对于网友关心的“为什么只在深夜开启”，平台未作回应。',
    ],
  },
};
const WANG2 = [
  '睡了没？', '跟你说个事，你别害怕。', '你住的那间，三年前的租客，也是半夜点外卖，点的粥。',
  '那天晚上送餐的小伙子，后来就再也没找到人。', '警察说，监控里他在你门口站了四十多分钟。', '我不该瞒你的。', '总之你千万别开门。等天亮就好了。',
];
const RULES = `（物业贴在电梯里的，王姐拍给你的）

一、骑手到门口会报出提取码。报不出、报错的，不是骑手。
二、可以请骑手出示电子工牌：照片、姓名、编号，逐项核对。
三、猫眼补光灯每位访客只能用一次。灯亮时，看清门外的“全部”。
四、只有影子、没有人的，不要回应。
五、已经送达的骑手，不会再回来敲门。
六、门外的人重复你说的话时，不要再和它说话。
七、天亮之前，任何一项对不上，都不要开门。`;

function initData() {
  S.sms = {
    wang: { name: '房东 王姐', av: '王', unread: 1, msgs: [
      { t: '11月20日 14:02', from: 'r', text: '小林，钥匙放你门口地垫下面了。猫眼App记得装，楼道灯不太好。' },
      { from: 'r', text: '有事打我电话。' },
      { t: '今天 00:05', from: 'r', text: '1404的，最近半夜有人冒充外卖员敲门。物业的《深夜收餐守则》我拍给你了，在备忘录里。' },
    ] },
    wuye: { name: '青禾物业', av: '物', unread: 1, msgs: [{ t: '昨天 23:58', from: 'r', text: '【青禾物业】今晚0:00-6:00楼道监控维护，期间猫眼录像可能异常，敬请谅解。' }] },
    mom: { name: '妈', av: '妈', unread: 0, msgs: [{ t: '12月6日 21:30', from: 'r', text: '降温了，记得穿秋裤。' }, { from: 'r', text: '别老点外卖，不干净。' }, { from: 'm', text: '知道啦' }] },
    unknown: { name: '未知号码', av: '?', unread: 0, sub: '此号码不在你的通讯录中', msgs: [] },
  };
  S.smsOrder = ['wang', 'wuye', 'mom'];
  S.album = [
    { id: 'cor', img: 'corridor_empty', label: '猫眼App装好那天，试拍了一张。楼道灯一直在闪。', time: '11月20日' },
    { id: 'mlt', img: 'food_malatang', label: '上周的夜宵。', time: '12月1日' },
  ];
  S.notes = [
    { id: 'rules', title: '深夜收餐守则', paper: true, body: RULES },
    { id: 'todo', title: '搬家待办', body: '☑ 交押金\n☑ 装猫眼App\n☐ 买灯泡（楼道的灯老闪）\n☐ 早点睡！！' },
    { id: 'drawer', title: '抽屉里的纸条（上一任租客的）', paper: true, body: '（字迹很乱，像是急着写的）\n\n如果半夜有人说送外卖——\n先问名字，再问号码。\n它答不全。\n\n千万，千万别开门。' },
  ];
  S.calls = [{ name: '房东 王姐', t: '11月20日', type: '呼出' }, { name: '妈', t: '12月6日', type: '呼入' }];
  S.badges = { sms: 2, notes: 1 };
}

/* ---------- 5. 界面基础 ---------- */
const clockHM = () => [pad(Math.floor(S.clock / 60) % 24), pad(S.clock % 60)];
const clockStr = () => clockHM().join(':');
const camTS = () => `2026-12-08 ${clockStr()}:${pad(new Date().getSeconds())}`;
function updateStatus() {
  $('#sb-time').textContent = clockStr();
  $('#sb-bp').textContent = S.battery + '%';
  $('#sb-bb').style.width = S.battery + '%';
  $('#sb-batt').classList.toggle('low', S.battery <= 10);
}
function setObj(t) { S.objective = t; refreshIf('home'); }
function hb(on) { $('#homebar').classList.toggle('off', !on); }
function calcSms() { S.badges.sms = Object.values(S.sms).reduce((a, t) => a + t.unread, 0); }

function go(app, page, arg) {
  if (page === undefined && app.includes('/')) [app, page, arg] = app.split('/');
  const wasLock = S.view.app === 'lock';
  S.view = { app, page: page || null, arg: arg || null };
  if (app === 'food') { if (page === 'chat') S.badges.food = 0; }
  else if (app === 'sms') calcSms();
  else if (!page) S.badges[app] = 0;
  render();
  if (wasLock && app !== 'lock') emit('unlock');
}
let lastViewKey = '';
function render() {
  const v = S.view, fn = VIEWS[v.app] || VIEWS.home;
  const key = `${v.app}/${v.page || ''}/${v.arg || ''}`, keep = {};
  if (key === lastViewKey) SCREEN.querySelectorAll('.scroll[id]').forEach(e => { keep[e.id] = e.scrollTop; });
  lastViewKey = key;
  const extra = (v.app === 'home' && /c3/.test(S.ch)) ? ' late' : '';
  SCREEN.innerHTML = `<div class="view v-${v.app} p-${v.page || 'index'}${extra}">${fn(v.page, v.arg)}</div>`;
  for (const id in keep) { const e = document.getElementById(id); if (e) e.scrollTop = keep[id]; }
  after();
}
function refreshIf(app) { if (S.view.app === app) render(); }
function after() {
  const v = S.view;
  const light = ['rate', 'sms', 'notes', 'phone', 'settings', 'browser'].includes(v.app) || (v.app === 'album' && v.page !== 'p');
  $('#statusbar').classList.toggle('dk', light || (v.app === 'food' && v.page !== 'shop'));
  $('#homebar').classList.toggle('dk', light || v.app === 'food');
  if (v.app === 'food') emit('foodOpen');
  const so = document.getElementById('fxorder');
  if (so) { const vw = so.closest('.view'), f = () => vw.classList.toggle('scrolled', so.scrollTop > 220); so.addEventListener('scroll', f, { passive: true }); f(); }
  if (v.app === 'food' && v.page === 'chat') { const sc = $('#chatscroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  if (v.app === 'sms' && v.page === 't') { const sc = $('#smsscroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  if (v.app === 'cam') {
    const l = $('#camlog'); if (l) l.scrollTop = l.scrollHeight;
    S.cam.fresh = false; startNoise(); bindHold(); emit('camOpen');
    if (S.cam.v && !S.flags.camTip) {
      S.flags.camTip = true;
      modal('👁 猫眼使用说明', '门外有人时，你可以：<br>· 点问题向门外的人<b>提问</b>（每单要问的不一样）<br>· <b>🪪 看工牌</b>：比对照片、姓名、编号、有效期<br>· <b>🔦 补光</b>：每位访客只能用一次，灯亮时看清门外的“全部”<br>· <b>🔍 放大</b>：检查脸、脖子、手里的袋子<br>· <b>🔊 敲门声</b>：每位骑手敲门方式不同<br>全部对得上，<b>按住「开门」</b>约 1 秒；有任何不对，就点<b>「不开门」</b>。<br><br><span style="color:#888">开错门的后果，你不会想知道。</span>', '明白');
    }
  }
  if (v.app === 'food' && v.page === 'order' && S.order && S.order.mode === 'pending') emit('orderViewed');
  if (v.app === 'album' && v.page === 'p') emit('photoOpen', v.arg);
  updateStatus();
}

let bannerT = 0;
function notifHTML(n, attrs = '') {
  const ic = n.app === 'sys' ? '⚠️' : (n.app === 'food' || GLYPH[n.app]) ? appGlyph(n.app) : '🔔';
  return `<div class="ln" ${attrs}><div class="ic ${n.app}">${ic}</div><div class="tx"><div class="t1">${esc(n.title)}<span>${esc(n.time || '现在')}</span></div><div class="t2">${esc(n.text)}</div></div></div>`;
}
function notify(n) {
  A.ding(); vib(60);
  if (S.lock) return;
  const b = $('#banner');
  b.innerHTML = notifHTML(n);
  b.onclick = e => {
    e.stopPropagation(); b.classList.remove('on');
    if (!n.go || S.lock || S.view.app === 'sign' || S.view.app === 'rate' || S.view.app === 'boot') return;
    if (n.thread) go('sms', 't', n.thread); else go(n.go);
  };
  b.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), 4200);
}
let toastT = 0;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); }
function modal(title, html, btn = '知道了') {
  return new Promise(res => {
    const m = $('#modal');
    m.innerHTML = `<div class="mbox"><h3>${title}</h3><div class="mb">${html}</div>${btn ? `<button id="mok">${btn}</button>` : ''}</div>`;
    m.classList.add('on');
    if (btn) $('#mok').onclick = e => { e.stopPropagation(); closeModal(); A.tap(); res(); };
    else res();
  });
}
function closeModal() { const m = $('#modal'); m.className = ''; m.innerHTML = ''; }
function showOverlay(cls, html) { const o = $('#overlay'); o.className = 'on ' + cls; o.innerHTML = html; return o; }
function hideOverlay() { const o = $('#overlay'); o.className = ''; o.innerHTML = ''; }
function flashPhone() {
  if (S.calm) return;
  PHONE.classList.remove('shake'); void PHONE.offsetWidth; PHONE.classList.add('shake');
  setTimeout(() => PHONE.classList.remove('shake'), 800);
}
function pushLock(n) { S.lockNotifs.unshift(n); A.ding(); vib(80); refreshIf('lock'); }

/* 猫眼噪点 */
let noiseRAF = 0;
function startNoise() {
  cancelAnimationFrame(noiseRAF);
  const cv = $('#noise'); if (!cv) return;
  const g = cv.getContext('2d'), id = g.createImageData(160, 120), d = id.data;
  let f = 0;
  const loop = () => {
    if (!cv.isConnected) return;
    if (f++ % 2 === 0) { for (let i = 0; i < d.length; i += 4) { const x = Math.random() * 255 | 0; d[i] = d[i + 1] = d[i + 2] = x; d[i + 3] = 255; } g.putImageData(id, 0, 0); }
    noiseRAF = requestAnimationFrame(loop);
  };
  loop();
}
/* 按住开门 */
function bindHold() {
  const b = $('#holdopen'); if (!b) return;
  const fill = b.querySelector('.fill'); let t0 = 0, raf = 0;
  const stop = () => { cancelAnimationFrame(raf); t0 = 0; fill.style.width = '0'; };
  b.addEventListener('pointerdown', e => {
    if (!S.cam.waiting) return;
    e.preventDefault(); t0 = performance.now(); A.tone(90, 0, 0.6, 0.05, 'sawtooth');
    const step = now => {
      if (!t0) return;
      const p = Math.min(1, (now - t0) / 1100); fill.style.width = p * 100 + '%';
      if (p >= 1) { stop(); doorDecide('open'); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { if (t0) stop(); }));
  b.addEventListener('contextmenu', e => e.preventDefault());
}
function doorDecide(r) { if (!S.cam.waiting) return; S.cam.waiting = false; emit('door', r); refreshIf('cam'); }

/* ---------- 6. 视图 ---------- */
/* ---------- iOS 系统 App：桌面 / 锁屏 / 照片 / 备忘录 / Safari / 电话 / 设置 ---------- */
const GLYPH = {
  sms: '<path d="M12 4C6.5 4 2.5 7.6 2.5 12c0 2.5 1.3 4.7 3.4 6.1-.2 1.3-.9 2.5-1.9 3.4 2-.1 3.8-.8 5.1-1.9.9.2 1.9.4 2.9.4 5.5 0 9.5-3.6 9.5-8S17.5 4 12 4z" fill="#fff"/>',
  phone: '<path d="M6.6 3.5c.6-.3 1.3-.1 1.7.5l1.8 3c.4.6.2 1.4-.3 1.8l-1.3 1c.9 2 2.6 3.7 4.6 4.6l1-1.3c.4-.6 1.2-.7 1.8-.3l3 1.8c.6.4.8 1.1.5 1.7l-.9 1.8c-.5 1-1.6 1.6-2.7 1.4C9.6 18.6 5.4 14.4 4.7 8.7c-.1-1.1.4-2.2 1.4-2.7z" fill="#fff"/>',
  cam: '<circle cx="12" cy="12" r="8.2" fill="#1c1f26" stroke="#5b6170" stroke-width="1.6"/><circle cx="12" cy="12" r="4.6" fill="#0d3b5e"/><circle cx="12" cy="12" r="2.2" fill="#050b12"/><circle cx="10.4" cy="10.3" r="1.1" fill="#9fd2ff"/><circle cx="18.2" cy="5.6" r="1.2" fill="#ff3b30"/>',
  album: '<g transform="translate(12 12)">' + ['#ff9500', '#ffcc00', '#34c759', '#5ac8fa', '#007aff', '#af52de', '#ff2d55', '#ff3b30'].map((c, i) => `<ellipse rx="3" ry="6" cy="-5" fill="${c}" opacity=".85" transform="rotate(${i * 45})"/>`).join('') + '</g>',
  browser: '<circle cx="12" cy="12" r="9.3" fill="#fff"/><circle cx="12" cy="12" r="8.4" fill="none" stroke="#c7d8ee" stroke-width=".5" stroke-dasharray="1 1.6"/><path d="m12 12 4.6-4.6-6.2 3.1z" fill="#ff3b30"/><path d="m12 12-4.6 4.6 6.2-3.1z" fill="#9aa4b1"/>',
  notes: '<rect x="3" y="3" width="18" height="6.2" fill="#ffcc00"/><rect x="3" y="9.2" width="18" height="11.8" fill="#fff"/><path d="M5.5 12.6h13M5.5 15.6h13M5.5 18.6h9" stroke="#d6d6d6" stroke-width=".9"/>',
  settings: '<g fill="#d8dbe0"><circle cx="12" cy="12" r="6.4"/>' + Array.from({ length: 10 }, (_, i) => `<rect x="10.9" y="2.6" width="2.2" height="4" rx=".6" transform="rotate(${i * 36} 12 12)"/>`).join('') + '</g><circle cx="12" cy="12" r="4.3" fill="#8d939b"/><circle cx="12" cy="12" r="2.3" fill="#d8dbe0"/>',
};
const APPS = [
  { id: 'food', name: '饱饱外卖' }, { id: 'sms', name: '信息' }, { id: 'cam', name: '猫眼' }, { id: 'album', name: '照片' },
  { id: 'browser', name: 'Safari' }, { id: 'notes', name: '备忘录' },
];
const DOCK = [{ id: 'phone', name: '电话' }, { id: 'sms', name: '信息' }, { id: 'browser', name: 'Safari' }, { id: 'settings', name: '设置' }];
const appGlyph = id => (id === 'food' ? '饱' : `<svg viewBox="0 0 24 24" width="${id === 'notes' ? 60 : 36}" height="${id === 'notes' ? 60 : 36}">${GLYPH[id]}</svg>`);
const appIcon = (a, dock) => `<div class="app" data-act="open" data-arg="${a.id}"><div class="ic ${a.id}">${appGlyph(a.id)}${S.badges[a.id] ? `<i class="badge">${S.badges[a.id]}</i>` : ''}</div>${dock ? '' : `<span>${a.name}</span>`}</div>`;
const backH = (title, to = 'home', rt = '') => `<div class="app-h"><span class="back" data-act="${to === 'home' ? 'home' : 'go'}" data-arg="${to}">‹</span>${title}${rt ? `<span class="rt">${rt}</span>` : ''}</div>`;
const iosNav = (to, label, right = '') => `<div class="ios-nav"><span class="ios-nb" data-act="${to === 'home' ? 'home' : 'go'}" data-arg="${to}">‹ ${label}</span><span class="ios-nr">${right}</span></div>`;
const chev = '<i class="chev">›</i>';

const VIEWS = {};
VIEWS.lock = () => {
  const [h, m] = clockHM();
  return `<div class="lock-c"><div class="lock-lk">${svgI('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 18)}</div><div class="lock-d">12月8日 星期二</div><div class="lock-t">${h}:${m}</div></div>
  <div class="lock-n">${S.lockNotifs.map((n, i) => notifHTML(n, `data-act="lockNotif" data-arg="${i}"`)).join('')}</div>
  <div class="lock-fl"><i>${svgI('<path d="M9 3h6l-1 5h-4z"/><rect x="9" y="8" width="6" height="13" rx="1.5"/>', 22)}</i><i>${svgI('<rect x="3" y="7" width="18" height="13" rx="2.5"/><circle cx="12" cy="13.5" r="3.6"/><path d="M8.5 7 10 4.5h4L15.5 7"/>', 22)}</i></div>
  <div class="lock-u">轻点屏幕解锁</div>`;
};
VIEWS.boot = () => `<div class="boot" style="flex:1"><svg viewBox="0 0 24 24" width="64" height="64"><path fill="#fff" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-.9-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg><div class="bootbar"><i></i></div></div>`;
VIEWS.home = () => `
  <div class="widget"><div class="w-h">${svgI('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', 14)}提醒事项</div><div class="w-b">${esc(S.objective || '早点睡')}</div></div>
  <div class="grid">${APPS.map(a => appIcon(a)).join('')}</div>
  <div class="pgdots"><i class="on"></i><i></i></div>
  <div class="dock">${DOCK.map(a => appIcon(a, true)).join('')}</div>`;

/* 照片 */
VIEWS.album = (page, arg) => {
  if (page === 'p') {
    const p = S.album.find(x => x.id === arg); if (!p) return VIEWS.album();
    p.isNew = false;
    const body = p.broken ? `<div class="broken">无法载入照片<br><small>IMG_1404.HEIC</small></div>` : `<img src="${IMG(p.img)}" class="${p.dark ? 'dk' : ''}">`;
    const cap = p.broken ? '拍摄于 01:52 · 本机前置摄像头（当时屏幕是关着的）' : p.label;
    return `<div class="ph-top"><span class="ios-nb" data-act="go" data-arg="album">‹ 图库</span><div><b>${esc(p.time)}</b><small>${p.broken ? '01:52' : ''}</small></div><span class="ios-nr">编辑</span></div>
    <div class="pv">${body}</div><div class="ph-cap">${esc(cap)}</div>
    <div class="ph-bar">${svgI('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 22)}${svgI('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', 22)}${svgI('<circle cx="12" cy="12" r="9"/><path d="M12 8v.5M12 11v5"/>', 22)}${svgI('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 22)}</div>`;
  }
  return `<div class="ph-head"><b>图库</b><span>${S.album.length} 张照片</span></div>
  <div class="scroll"><div class="agrid">${S.album.slice().reverse().map(p => `<div class="${p.dark && !p.broken ? 'dark' : ''} ${p.isNew ? 'newp' : ''}" style="background-image:url(${IMG(p.broken ? 'corridor_empty' : p.img)})" data-act="go" data-arg="album/p/${p.id}"></div>`).join('')}</div>
  <div class="ph-foot">${S.album.length} 张照片<br><small>上次同步：12月8日 00:13</small></div></div>
  <div class="ph-tabs"><b>图库</b><span>为你推荐</span><span>相簿</span><span>搜索</span></div>`;
};
/* Safari */
VIEWS.browser = page => {
  const a = NEWS[page];
  if (a) {
    return `<div class="scroll sf-page" id="sfart"><div class="art"><h1>${a.title}</h1><div class="src">${a.src}</div>
    ${a.img ? `<figure><img src="${IMG(a.img)}" style="width:100%"><figcaption>${a.cap}</figcaption></figure>` : ''}${a.body.map(p => `<p>${p}</p>`).join('')}
    ${a.cm ? `<div class="cm"><div class="cmh">网友评论 ${a.cm.length}</div>${a.cm.map(c => `<div><b>${c[0]}</b>${c[1]}</div>`).join('')}</div>` : ''}</div></div>
    <div class="sf-bot"><div class="sf-url">${svgI('<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>', 13)} news.qinghe.local</div>
      <div class="sf-tb"><span data-act="go" data-arg="browser">‹</span><span class="g">›</span>${svgI('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 22)}${svgI('<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"/>', 22)}${svgI('<rect x="7" y="7" width="13" height="13" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>', 22)}</div></div>`;
  }
  const hot = [
    ['青禾公寓外卖骑手失联三周年', 'go', 'browser/a1', '热'],
    ['饱饱外卖上线深夜防冒充核验', 'go', 'browser/a2', '新'],
    ['本周末强降温，注意保暖', 'toast', '无法打开网页：网络连接已中断', ''],
    ['失眠的人凌晨都在干什么', 'toast', '无法打开网页：网络连接已中断', ''],
    ['怎么分辨门外的人是不是真的', 'toast', '该内容已被删除', ''],
  ];
  return `<div class="scroll sf-page"><div class="sf-start"><h3>个人收藏</h3><div class="sf-favs">${[['青禾', '#ff9500'], ['饱饱', '#ffcc00'], ['晚报', '#ff3b30'], ['物业', '#34c759']].map(f => `<div data-act="toast" data-arg="无法打开网页：网络连接已中断"><i style="background:${f[1]}">${f[0][0]}</i>${f[0]}</div>`).join('')}</div>
    <h3>本地热搜</h3><div class="sf-hot">${hot.map((h, i) => `<div class="sf-hr" data-act="${h[1]}" data-arg="${h[2]}"><span class="num ${i < 2 ? 't' : ''}">${i + 1}</span><b>${h[0]}</b>${h[3] ? `<em class="${h[3] === '热' ? 'r' : 'o'}">${h[3]}</em>` : ''}</div>`).join('')}</div></div></div>
  <div class="sf-bot"><div class="sf-url">${svgI(ICP.search, 14)} 搜索或输入网站名称</div><div class="sf-tb"><span class="g">‹</span><span class="g">›</span>${svgI('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 22)}${svgI('<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"/>', 22)}${svgI('<rect x="7" y="7" width="13" height="13" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>', 22)}</div></div>`;
};
/* 备忘录 */
VIEWS.notes = (page, arg) => {
  if (page === 'n') {
    const n = S.notes.find(x => x.id === arg) || S.notes[0];
    return `${iosNav('notes', '备忘录', svgI('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>', 22))}<div class="scroll nt-body ${n.paper ? 'paper' : ''}"><small>12月8日 ${n.time || '00:05'}</small><h2>${esc(n.title)}</h2><div class="${n.paper ? 'hand' : ''}">${esc(n.body)}</div></div>`;
  }
  return `${iosNav('home', '文件夹')}<div class="nt-title">备忘录</div><div class="ios-search">${svgI(ICP.search, 15)}搜索</div>
  <div class="scroll"><div class="nt-sec">今天</div><div class="nt-list">${S.notes.map(n => `<div class="nt-row" data-act="go" data-arg="notes/n/${n.id}"><b>${esc(n.title)}</b><p><span>${n.time || '00:05'}</span>${esc(n.body.split('\n').filter(Boolean)[n.paper ? 1 : 0] || '')}</p></div>`).join('')}</div></div>
  <div class="nt-foot"><span>${S.notes.length} 个备忘录</span>${svgI(ICP.compose, 22)}</div>`;
};
/* 电话 */
VIEWS.phone = () => `<div class="pn-head"><span class="ios-nr">编辑</span><b>最近通话</b><div class="pn-seg"><i class="on">所有通话</i><i>未接来电</i></div></div>
  <div class="scroll pn-list">${S.calls.map(c => `<div class="pn-row"><div><b class="${c.miss ? 'miss' : ''}">${esc(c.name)}</b><small>${c.type}</small></div><span>${c.t}</span><i class="info">ⓘ</i></div>`).join('')}</div>
  <div class="pn-tabs"><span>个人收藏</span><b>最近通话</b><span>通讯录</span><span>拨号键盘</span><span>语音留言</span></div>`;
/* 设置 */
VIEWS.settings = () => {
  const row = (ic, bg, label, right, act) => `<div class="st-row" ${act ? `data-act="${act}"` : ''}><i style="background:${bg}">${ic}</i><span>${label}</span>${right}</div>`;
  const sw = on => `<em class="sw ${on ? 'on' : ''}"></em>`;
  return `<div class="st-title">设置</div><div class="scroll st-page">
    <div class="st-me"><img src="${IMG('title')}"><div><b>林</b><small>Apple 账户、iCloud 及更多</small></div>${chev}</div>
    <div class="st-grp">${row('✈', '#ff9500', '飞行模式', sw(false), 'toast" data-arg="现在不行。你需要网络')}${row('📶', '#34c759', '蜂窝网络', '<small>5G</small>' + chev)}${row('🔋', '#34c759', '电池', `<small>${S.battery}%</small>` + chev)}</div>
    <div class="st-grp">${row('🔊', '#ff2d55', '声音', sw(A.on), 'toggleSound')}${row('✨', '#007aff', '减弱闪烁与震屏', sw(S.calm), 'toggleCalm')}${row('🌙', '#5856d6', '勿扰模式', '<small>已被“1404”关闭</small>' + chev)}</div>
    <div class="st-grp">${row('📍', '#007aff', '定位服务', `<small>${REAL.allowed ? '使用期间' : '关闭'}</small>` + chev)}${row('📱', '#8e8e93', '本机号码', '<small>尾号 1404</small>')}${row('🏠', '#8e8e93', '住址', '<small>青禾公寓 14栋 1404</small>')}</div>
  </div>`;
};

/* 外卖（浅色黄主题，版式参考主流外卖 App：首页分类+商家流、左右分栏点菜、地图送餐页；一晚三单） */
const svgI = (p, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICP = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  vip: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>',
  list: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  xc: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  store: '<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16"/><path d="M10 20v-6h4v6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  wave: '<path d="M7 10a3 3 0 0 1 0 4M10.5 7.5a7 7 0 0 1 0 9M14 5a10.5 10.5 0 0 1 0 14"/>',
  compose: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
};
const FI = { m1: 'food_malatang', m2: 'item_m2', m3: 'item_m3', m4: 'item_m4', m5: 'item_m5', f1: 'food_chicken', f2: 'item_f2', f3: 'item_f3', f4: 'item_f4', f5: 'item_f5', ap1: 'food_congee' };
const itemImg = i => FI[i.id] || (/粥/.test(i.name) ? 'food_congee' : /鸡|薯|年糕|可乐/.test(i.name) ? 'food_chicken' : 'food_malatang');
const ITEM_META = { m1: [812, 97, 26], m2: [356, 95, 28], m3: [1290, 98, 0], m4: [640, 96, 10], m5: [503, 94, 0], f1: [1022, 96, 35], f2: [1376, 97, 38], f3: [980, 95, 12], f4: [455, 93, 0], f5: [1530, 99, 0], ap1: [1, 100, 0] };
const SHOP_META = {
  mlt: { sales: 2103, avg: 25, min: 20, fee: 3, feeOld: 5, time: '28分钟', dist: '1.2km', badge: '品牌', brand: '饱饱专送', notice: '深夜营业至凌晨3点，汤底每日现熬，辣度可备注。',
    coupons: [[3, '无门槛'], [8, '满40可用']], promos: [{ t: '20减3' }, { t: '40减8' }, { t: '夜宵神券', c: 'o' }, { t: '准时宝', c: 'g' }], rec: '汤底很香，深夜救星',
    cats: [['热销', ['m1', 'm3', 'm4']], ['招牌', ['m1', 'm2']], ['小吃', ['m3']], ['甜品饮料', ['m4', 'm5']]] },
  fc: { sales: 3398, avg: 32, min: 20, fee: 3, feeOld: 6, time: '25分钟', dist: '0.9km', badge: '24h', brand: '饱饱专送', notice: '24小时营业，现点现炸，请耐心等待。',
    coupons: [[5, '满35可用'], [2, '无门槛']], promos: [{ t: '新客立减5' }, { t: '35减5' }, { t: '夜宵神券', c: 'o' }, { t: '准时宝', c: 'g' }], rec: '外皮超脆，凌晨也不糊弄',
    cats: [['热销', ['f1', 'f2', 'f3']], ['炸鸡', ['f1', 'f2']], ['小食', ['f3', 'f4']], ['饮料', ['f5']]] },
  ap: { sales: 1, avg: 0, min: 0, fee: 0, time: '营业至天亮', dist: '0m', badge: '', brand: '', notice: '本店只做一碗粥。粥一直温着，等人来拿。',
    coupons: [], promos: [{ t: '仅接受预订', c: 'g' }, { t: '#1404', c: 'g' }], rec: '粥一直温着。等人来拿。', cats: [['夜粥', ['ap1']]] },
};
const CATS = [['美食', '🍱', '#ffefd6'], ['甜点饮品', '🧋', '#ffe3ea'], ['超市便利', '🏪', '#e2f3ff'], ['蔬菜水果', '🥬', '#e3f7e1'], ['看病买药', '💊', '#e8f0ff'],
  ['炸鸡汉堡', '🍗', '#fff1dc'], ['夜宵', '🌙', '#ece6ff'], ['粥粉面', '🍜', '#fff4d6'], ['跑腿代购', '🛵', '#e0f7f3'], ['全部分类', '▦', '#f1f1f1']];
const CLOSED = [['张记生煎包', '🥟', '4.7', 1634, '明日 06:30 营业'], ['好再来烧烤', '🍢', '4.6', 2251, '今日已打烊'], ['半糖甜品屋', '🍰', '4.8', 987, '明日 10:00 营业'], ['堡堡汉堡', '🍔', '4.5', 3120, '明日 07:00 营业']];
const etaOf = n => ['', '00:41', '02:05', '——'][n] || '——';

VIEWS.food = (page, arg) => {
  if (page === 'shop') return foodShop(arg);
  if (page === 'checkout') return foodCheckout();
  if (page === 'order') return foodOrder(arg);
  if (page === 'orders') return foodOrders();
  return foodHome();
};
const foodTabs = on => `<div class="fx-tabs">${[['home', '首页', 'home', 'food'], ['vip', '会员', 'vip', ''], ['orders', '订单', 'list', 'food/orders'], ['me', '我的', 'me', '']]
  .map(([k, t, ic, to]) => `<div class="${on === k ? 'on' : ''}" ${to ? `data-act="go" data-arg="${to}"` : 'data-act="toast" data-arg="夜深了，先吃点东西吧"'}>${svgI(ICP[ic], 23)}<span>${t}</span></div>`).join('')}</div>`;
function cartSum() {
  const shop = SHOPS[S.shopId], list = [];
  if (shop && shop.items) for (const it of shop.items) if (S.cart[it.id]) list.push({ ...it, qty: S.cart[it.id] });
  return { list, sum: list.reduce((a, b) => a + b.price * b.qty, 0), n: list.reduce((a, b) => a + b.qty, 0) };
}
function ckTotals() {
  const { list, sum } = cartSum(), m = SHOP_META[S.shopId] || { fee: 3 }, ap = S.shopId === 'ap';
  const fee = m.fee, pack = ap ? 0 : 1, cp = !ap && sum + fee + pack >= 30 ? 14.04 : 0;
  return { list, sum, fee, pack, cp, total: +(sum + fee + pack - cp).toFixed(2) };
}
function shopCard(id) {
  const s = SHOPS[id], m = SHOP_META[id];
  return `<div class="fx-shop ${id === 'ap' ? 'weird' : ''}" data-act="go" data-arg="food/shop/${id}">
    <div class="fx-simg"><img src="${IMG(s.img)}">${m.badge ? `<i>${m.badge}</i>` : ''}</div>
    <div class="fx-si"><div class="fx-sn">${s.name}</div>
      <div class="fx-sm"><b>${s.rate}分</b>月售${m.sales}${m.avg ? `　人均¥${m.avg}` : ''}<span>${m.time} ${m.dist}</span></div>
      <div class="fx-sm2">起送¥${m.min}　配送¥${m.fee}${m.feeOld ? ` <s>¥${m.feeOld}</s>` : ''}${m.brand ? `<span class="brand">${m.brand}</span>` : ''}</div>
      <div class="fx-tags">${(id === 'ap' && S.ch === 'c3' ? [{ t: '营业中', c: 'o' }, { t: '#1404', c: 'g' }] : m.promos).map(p => `<em class="${p.c || ''}">${p.t}</em>`).join('')}</div>
      ${m.rec ? `<div class="fx-rec">“${m.rec}”</div>` : ''}</div></div>`;
}
function foodHome() {
  const late = S.ch !== 'intro', moved = !!(S.order && S.order.addr);
  const addr = (S.order && S.order.addr) || '青禾公寓14栋1404';
  const open = (S.openShops || []).slice();
  const closed = CLOSED.map(c => ({ name: c[0], emo: c[1], rate: c[2], sales: c[3], note: c[4] }));
  ['fc', 'mlt'].forEach(id => { if (!open.includes(id)) closed.unshift({ id, note: id === 'mlt' ? '今日已打烊' : '暂停营业' }); });
  const closedHTML = closed.map(c => {
    const s = c.id ? SHOPS[c.id] : null, m = c.id ? SHOP_META[c.id] : null;
    return `<div class="fx-shop closed" data-act="toast" data-arg="商家休息中，看看别家吧"><div class="fx-simg">${s ? `<img src="${IMG(s.img)}">` : `<div class="emo">${c.emo}</div>`}</div>
      <div class="fx-si"><div class="fx-sn">${s ? s.name : c.name}</div><div class="fx-sm"><b>${s ? s.rate : c.rate}分</b>月售${m ? m.sales : c.sales}<span>${c.note}</span></div><div class="fx-sm2">起送¥20　配送¥3</div></div></div>`;
  }).join('');
  return `<div class="fx-top"><div class="fx-loc"><b class="${moved ? 'warn' : ''}">${svgI(ICP.pin, 18)}${esc(addr)}</b><span>▾</span><i class="fx-msg">${svgI(ICP.bell)}</i></div>
    <div class="fx-search"><span>${svgI(ICP.search, 16)}麻辣烫</span><b>搜索</b></div></div>
  <div class="scroll fx-page" id="fxhome">
    <div class="fx-cats">${CATS.map(c => `<div class="fx-cat" data-act="toast" data-arg="${late ? '夜深了，附近该品类商家都已休息' : '附近该品类商家已休息，试试夜宵吧'}"><i style="background:${c[2]}">${c[1]}</i>${c[0]}</div>`).join('')}</div>
    <div class="fx-banner ${late ? 'off' : ''}"><div><b>深夜食堂 · 夜宵神券</b><small>${late ? '活动已结束' : '满30减14.04 · 00:30 过期'}</small></div><span>${late ? '已过期' : '去使用'}</span></div>
    <div class="fx-filter"><b>综合排序 ▾</b><span>距离最近</span><span>销量最高</span><span>筛选</span></div>
    ${open.map(shopCard).join('')}
    <div class="fx-closed-h">—— 以下商家已休息 ——</div>${closedHTML}
    <div class="fx-end">夜深了，附近还在营业的商家不多</div>
  </div>${foodTabs('home')}`;
}
const itemRow = shopId => id => {
  const it = SHOPS[shopId].items.find(x => x.id === id), mt = ITEM_META[id];
  const q = S.shopId === shopId ? (S.cart[id] || 0) : 0;
  return `<div class="fx-item"><img src="${IMG(FI[id])}"><div class="fx-ii"><b>${it.name}</b><small>${it.desc}</small><small class="g">月售${mt[0]}　好评率${mt[1]}%</small>
    <div class="fx-ip"><span class="pr"><i>¥</i>${it.price}</span>${mt[2] ? `<s>¥${mt[2]}</s>` : ''}<div class="fx-qty">${q ? `<button class="mi" data-act="sub" data-arg="${id}">−</button><span>${q}</span>` : ''}<button class="pl" data-act="add" data-arg="${id}">+</button></div></div></div></div>`;
};
function foodShop(id) {
  const s = SHOPS[id], m = SHOP_META[id];
  const { n, sum } = S.shopId === id ? cartSum() : { n: 0, sum: 0 };
  const lack = m.min - sum, ok = n && lack <= 0;
  return `<div class="fx-hero" style="background-image:url(${IMG(s.img)})"><div class="fx-back" data-act="go" data-arg="food">‹</div><div class="fx-hact"><i>☆</i><i>⋯</i></div></div>
  <div class="fx-shead"><img src="${IMG(s.img)}"><div><h2>${s.name}</h2><p>${s.rate}分 · 月售${m.sales} · 约${m.time} · ${m.dist}</p></div></div>
  <div class="fx-notice">公告：${m.notice}</div>
  <div class="fx-coupons">${m.coupons.map(c => `<span><b>¥${c[0]}</b>${c[1]}<i>领</i></span>`).join('')}<span class="fx-cp2">${m.promos[0].t}</span></div>
  <div class="fx-stabs"><b>点菜</b><span>评价 ${s.rate}</span><span>商家</span></div>
  <div class="fx-menu">
    <div class="fx-side">${m.cats.map((c, i) => `<div class="${i ? '' : 'on'}" data-act="cat" data-arg="${i}">${c[0]}</div>`).join('')}</div>
    <div class="fx-items scroll" id="fxitems">${m.cats.map((c, i) => `<div class="fx-ch" id="fxc${i}">${c[0]}</div>${c[1].map(itemRow(id)).join('')}`).join('')}
      ${id === 'ap' ? '<div class="fx-rev"><div class="fx-rvh"><span class="av">匿</span><b>匿名用户 · 1404</b><small>2023-12-08</small></div><p class="g">（该用户未填写评价）</p><small class="g">骑手：陈默 · 送达用时：——</small></div>' : ''}<div style="height:96px"></div></div>
  </div>
  <div class="fx-cart"><div class="fx-cicon ${n ? 'on' : ''}">${svgI(ICP.bag, 24)}${n ? `<i>${n}</i>` : ''}</div>
    <div class="fx-ct">${n ? `<b>¥${sum}</b>` : '<span>未选购商品</span>'}<small>另需配送费¥${m.fee}</small></div>
    <button class="${ok ? '' : 'no'}" data-act="checkout">${ok ? '去结算' : (n ? `差¥${lack}起送` : `¥${m.min}起送`)}</button></div>`;
}
function foodCheckout() {
  const t = ckTotals(), s = SHOPS[S.shopId], m = SHOP_META[S.shopId], ap = S.shopId === 'ap';
  const eta = S.ch === 'c2' ? '02:05' : ap ? '——' : '00:41';
  const memo = ap ? `<div class="fx-row"><span>备注</span><span class="red">放门口，别敲门。<br><small class="g">商家默认备注，不可修改</small></span></div>`
    : `<div class="fx-row col"><span>备注</span><div class="fx-chips">${memoList().map(n => `<span class="chip ${S.note === n ? 'on' : ''}" data-act="memo" data-arg="${n}">${n}</span>`).join('')}</div></div>`;
  return `<div class="fx-ck-top"><div class="fx-hdr"><span class="back" data-act="go" data-arg="food/shop/${S.shopId}">‹</span>提交订单</div>
    <div class="fx-addr"><b>青禾公寓 14栋 1404</b><span>林　138****1404</span>${hasPlace() ? `<em>📡 当前定位：${esc(place(true))}，与收货地址不一致</em>` : ''}</div>
    <div class="fx-when"><span>立即送出</span><b>${ap ? '天亮前送达 ›' : `大约 ${eta} 送达 ›`}</b></div></div>
  <div class="scroll fx-page" id="fxck">
    <div class="fx-card"><div class="fx-ch2"><img src="${IMG(s.img)}">${s.name}</div>
      ${t.list.map(i => `<div class="fx-li"><img src="${IMG(FI[i.id])}"><div><b>${i.name}</b><small>x${i.qty}</small></div><span>¥${i.price * i.qty}</span></div>`).join('')}
      <div class="fx-row"><span>打包费</span><span>¥${t.pack}</span></div>
      <div class="fx-row"><span>配送费</span><span>${m.feeOld ? `<s class="g">¥${m.feeOld}</s> ` : ''}¥${t.fee}</span></div>
      <div class="fx-row"><span><em class="fx-red">券</em>夜宵神券</span><span class="fx-redt">${t.cp ? '-¥14.04' : ap ? '本店不可用' : '满¥30可用'}</span></div>
      <div class="fx-row sum"><span>已优惠 ¥${t.cp ? '14.04' : '0'}</span><span>小计 <b>¥${t.total.toFixed(2)}</b></span></div></div>
    <div class="fx-card"><div class="fx-row"><span>餐具数量</span><span>依据餐量提供 ›</span></div>${memo}<div class="fx-row"><span>发票</span><span class="g">本店不支持开发票</span></div></div>
    <div class="fx-card fx-safetip">🛡 <b>饱饱安心送</b> 已自动开启：深夜订单骑手到门口需报出提取码，可要求出示电子工牌，核对无误再开门。</div>
    <div style="height:16px"></div>
  </div>
  <div class="fx-paybar"><div>合计 <b>¥${t.total.toFixed(2)}</b><small>${t.cp ? '已优惠¥14.04' : ''}</small></div><button data-act="pay">提交订单</button></div>`;
}

/* 送餐页地图（SVG 绘制，骑手头像沿路线移动） */
const ROUTE = [[70, 256], [70, 232], [150, 232], [150, 170], [236, 170], [236, 136], [296, 136]];
const RSEG = (() => { const a = [0]; for (let i = 1; i < ROUTE.length; i++) a.push(a[i - 1] + Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1])); return a; })();
function routeAt(t) {
  const L = RSEG[RSEG.length - 1] * Math.max(0, Math.min(1, t));
  for (let i = 1; i < ROUTE.length; i++) {
    if (L <= RSEG[i]) { const k = (L - RSEG[i - 1]) / ((RSEG[i] - RSEG[i - 1]) || 1); return { x: ROUTE[i - 1][0] + (ROUTE[i][0] - ROUTE[i - 1][0]) * k, y: ROUTE[i - 1][1] + (ROUTE[i][1] - ROUTE[i - 1][1]) * k, i }; }
  }
  const p = ROUTE[ROUTE.length - 1]; return { x: p[0], y: p[1], i: ROUTE.length - 1 };
}
const remainPts = p => [[p.x, p.y], ...ROUTE.slice(p.i)].map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
function riderT(o) {
  if (o.n === 3) return o.status >= 6 ? 1 : (o.t3 || 0.05);
  const v = [0, 0, 0.03, o.t || 0.12, 0.97, 1, 1][o.status]; return v == null ? 1 : v;
}
function bubbleText(o) {
  const km = ((1 - riderT(o)) * 1.8).toFixed(1);
  if (o.n === 3) return o.status >= 6 ? '已送达' : o.addr ? `正在赶来 · 距你 ${km}km` : `已超时 1096 天 · ${km}km`;
  return ['等待商家接单', '骑手正在赶往商家', '骑手已取餐', `距你 ${km}km`, '骑手已到楼下', '已送达', '已送达'][o.status] || '已送达';
}
function mapSVG(o) {
  const R = rider(o), p = routeAt(riderT(o)), txt = bubbleText(o), bw = 24 + txt.length * 11;
  const shop = SHOPS[o.shopId].name;
  const home = o.addr ? '你的位置 · ' + o.addr.replace('（你当前的位置）', '') : '青禾公寓14栋';
  const xs = [-10, 70, 150, 236, 296, 400], ys = [-10, 136, 170, 232, 300, 350];
  let blocks = '';
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const x = xs[i] + 9, y = ys[j] + 9, w = xs[i + 1] - xs[i] - 18, h = ys[j + 1] - ys[j] - 18;
    if (w < 8 || h < 8) continue;
    if (i === 3 && j === 2) { blocks += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#cfe8c2"/><text x="${x + w / 2}" y="${y + h / 2 + 3}" text-anchor="middle" font-size="9" fill="#5f9a52">滨河公园</text>`; continue; }
    if (w > 60) blocks += `<rect x="${x}" y="${y}" width="${w / 2 - 4}" height="${h}" rx="4" fill="#e8e4dc"/><rect x="${x + w / 2 + 4}" y="${y}" width="${w / 2 - 4}" height="${h}" rx="4" fill="#ebe7df"/>`;
    else blocks += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#e8e4dc"/>`;
  }
  const road = (d, w) => `<path d="${d}" stroke="#dbd5ca" stroke-width="${w + 3}" fill="none"/><path d="${d}" stroke="#fff" stroke-width="${w}" fill="none"/>`;
  const roads = [['M-10 232H400', 13], ['M150 -10V360', 12], ['M-10 136H400', 10], ['M70 -10V360', 9], ['M236 -10V360', 9], ['M-10 170H400', 7], ['M296 -10V360', 7], ['M-10 300H400', 8]].map(r => road(...r)).join('');
  const lbl = (x, y, t, rot) => `<text x="${x}" y="${y}" font-size="9" fill="#a39d92" text-anchor="middle" ${rot ? `transform="rotate(90 ${x} ${y})"` : ''}>${t}</text>`;
  const sw = 20 + shop.length * 10, hw = Math.min(250, 20 + home.length * 10), hx = ROUTE[ROUTE.length - 1][0], hlx = Math.min(Math.max(-hw / 2, 8 - hx), 382 - hx - hw);
  return `<svg class="fx-svg" viewBox="0 0 390 340" preserveAspectRatio="xMidYMid slice">
    <defs><filter id="fsh" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1" stdDeviation="1.6" flood-opacity=".28"/></filter><clipPath id="clipav"><circle r="14"/></clipPath></defs>
    <rect width="390" height="340" fill="#f2efe9"/>
    <path d="M-10 74 C 40 98 64 44 136 -10" stroke="#b9dbf3" stroke-width="18" fill="none"/>
    ${blocks}${roads}
    ${lbl(110, 235, '青禾路')}${lbl(112, 139, '建设路')}${lbl(150, 84, '老街', 1)}${lbl(236, 204, '滨河路', 1)}${lbl(266, 173, '光明巷')}
    <circle cx="190" cy="206" r="6" fill="#2d7ff9"/><text x="190" y="208.5" font-size="7" fill="#fff" text-anchor="middle" font-weight="700">M</text><text x="200" y="209" font-size="9" fill="#666">青禾站</text>
    <circle cx="100" cy="196" r="3.5" fill="#ff9f43"/><text x="106" y="199" font-size="9" fill="#888">便利店</text>
    <text x="345" y="92" font-size="9" fill="#888" text-anchor="middle">青禾小学</text>
    <polyline points="${ROUTE.map(q => q.join(',')).join(' ')}" stroke="#fff" stroke-width="8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${ROUTE.map(q => q.join(',')).join(' ')}" stroke="#c9c9c9" stroke-width="4.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline id="fxremain" points="${remainPts(p)}" stroke="#ff8a00" stroke-width="4.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <g transform="translate(${ROUTE[0][0]},${ROUTE[0][1]})" filter="url(#fsh)"><circle r="12" fill="#fff" stroke="#ff8a00" stroke-width="2.5"/><text y="4.3" text-anchor="middle" font-size="12" font-weight="700" fill="#ff8a00">商</text>
      <rect x="${-sw / 2}" y="16" width="${sw}" height="18" rx="9" fill="#fff"/><text y="28.5" text-anchor="middle" font-size="10" fill="#444">${esc(shop)}</text></g>
    <g transform="translate(${hx},${ROUTE[ROUTE.length - 1][1]})" filter="url(#fsh)"><path d="M0 0C-9-12-13-17-13-24a13 13 0 0 1 26 0c0 7-4 12-13 24z" fill="#FFD100" stroke="#d9a400"/><text y="-20" text-anchor="middle" font-size="11" font-weight="700" fill="#222">收</text>
      <rect x="${hlx}" y="6" width="${hw}" height="18" rx="9" fill="${o.addr ? '#ff4a26' : '#fff'}"/><text x="${hlx + hw / 2}" y="18.5" text-anchor="middle" font-size="10" fill="${o.addr ? '#fff' : '#444'}">${esc(home)}</text></g>
    <g id="fxrider" class="fx-rg" style="transform:translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)">
      <g filter="url(#fsh)"><rect id="fxbubr" x="${-bw / 2}" y="-58" width="${bw}" height="24" rx="12" fill="#fff"/><path d="M-5 -34.5h10l-5 5z" fill="#fff"/></g>
      <text id="fxbub" y="-42" text-anchor="middle" font-size="11.5" font-weight="600" fill="#222">${esc(txt)}</text>
      <circle r="17" fill="#FFD100" filter="url(#fsh)"/><image href="img/${R.av}.jpg" x="-14" y="-14" width="28" height="28" clip-path="url(#clipav)" preserveAspectRatio="xMidYMid slice"/>
    </g></svg>`;
}
function mapTick() {
  const o = S.order; if (!o) return;
  if (o.n !== 3 && o.status === 3) o.t = (o.t || 0.12) + (0.86 - (o.t || 0.12)) * 0.012;
  if (o.n === 3 && o.status < 6) o.t3 = Math.min(0.995, (o.t3 || 0.05) + (o.addr ? 0.0016 : 0.0007));
  if (!(S.view.app === 'food' && S.view.page === 'order')) return;
  const g = document.getElementById('fxrider'); if (!g) return;
  const vo = viewOrder(); if (vo !== o) return;
  const p = routeAt(riderT(o));
  g.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
  const tx = document.getElementById('fxbub'), txt = bubbleText(o);
  if (tx && tx.textContent !== txt) { tx.textContent = txt; const r = document.getElementById('fxbubr'); if (r) { const w = 24 + txt.length * 11; r.setAttribute('x', -w / 2); r.setAttribute('width', w); } }
  const rem = document.getElementById('fxremain'); if (rem) rem.setAttribute('points', remainPts(p));
}
function orderHead(o) {
  if (o.mode === 'moved') return { big: '骑手正在前往你的位置', sub: '<span class="red">收货地址已被修改</span> · 订单信息已隐藏' };
  if (o.mode === 'error') return { big: o.status >= 5 ? '订单已送达' : '订单状态异常', sub: '网络异常，部分信息暂时无法加载' };
  if (o.n === 3) return { big: o.status >= 6 ? '订单已送达' : '骑手正在送货', sub: '<span class="red">已与 2023-12-08 的订单 #1404 合并配送</span>' };
  const B = ['订单已提交', '商家正在备餐', '骑手已取餐', '骑手正在送货', '骑手即将送达', '订单已送达', '订单已送达'];
  const U = ['等待商家接单…', '商家已接单，骑手正在赶往商家', '骑手已取餐，正在火速赶来', `预计 <b>${etaOf(o.n)}</b> 送达 · 饱饱安心送`, '骑手已到楼下，请留意敲门声', '感谢你对饱饱外卖的信任', '感谢你对饱饱外卖的信任'];
  return { big: B[o.status], sub: U[o.status] };
}
const viewOrder = () => (S.view.app === 'food' && S.view.page === 'order' && S.view.arg && S.orders[S.view.arg]) || S.order;
function foodOrder() {
  const o = viewOrder();
  if (!o) return foodOrders();
  const R = rider(o), I = S.id;
  const cor = o.mode === 'corrupt', moved = o.mode === 'moved', err = o.mode === 'error' || moved;
  const X = t => cor ? `<span class="corrupt glitch-txt">${esc(garble(String(t)))}</span>` : esc(t);
  const hd = orderHead(o);
  const mapCls = o.mode === 'error' ? 'err' : moved ? 'moved glitch' : (o.n === 3 ? 'old glitch' : '');
  const flash = o.mode === 'flash' ? `<div class="fx-flash">⚠ 订单数据正在损坏，请尽快记住关键信息<div class="bar"><i id="fbar"></i></div></div>` : '';
  const refresh = cor && o.refreshLeft ? `<button class="fx-refresh" data-act="orderRefresh">刷新订单（剩余 1 次）</button>` : '';
  const idLine = o.n === 2 ? `车牌 <i class="mono">青A·${X(I.b.plate)}</i> · ★${R.star}` : `工号 <i class="mono">${X(I[o.rider].work)}</i> · ★${R.star}`;
  const subLine = o.n === 2 ? `隐私号尾号 <i class="mono">${X(I.b.tail)}</i> · ${R.look}` : `${R.look} · 已安全配送 ${R.trips} 单`;
  const mid = err
    ? `<div class="fx-card fx-err"><div class="e1">⚠</div><b class="glitch-txt">${moved ? '订单信息已隐藏' : o.status >= 5 ? '订单已送达' : '订单信息加载失败'}</b><small class="mono">ERR_1404 · DATA_CORRUPTED</small><small>骑手信息已隐藏，请在【猫眼】中当面核对</small>${o.addr ? `<small class="red">收货地址已更新：${esc(o.addr)}</small>` : ''}<button data-act="openChat">联系骑手</button></div>`
    : `<div class="fx-card fx-rc"><img src="${IMG(R.av)}" class="${cor ? 'cor' : ''}"><div class="fx-ri"><b>${X(R.name)}<em>饱饱专送</em></b><span>${idLine}</span><small>${subLine}</small></div>
        <button class="fx-ib" data-act="openChat">${svgI(ICP.chat)}<span>短信</span></button><button class="fx-ib" data-act="riderCall">${svgI(ICP.phone)}<span>电话</span></button></div>
      <div class="fx-card fx-acts"><div data-act="urge">${svgI(ICP.clock)}<span>催单</span></div><div data-act="toast" data-arg="骑手已取餐，暂不支持修改地址">${svgI(ICP.pin)}<span>改地址</span></div><div data-act="toast" data-arg="骑手已取餐，无法取消订单">${svgI(ICP.xc)}<span>取消订单</span></div><div data-act="toast" data-arg="商家已休息，请稍后再试">${svgI(ICP.store)}<span>联系商家</span></div></div>
      <div class="fx-card fx-safe"><div class="fx-sh">${svgI(ICP.shield, 18)}饱饱安心送 · 送达提取码</div><div class="fx-code">${X(o.code)}</div><p>骑手到门口会报出这串提取码，也可以请他出示电子工牌。敲门习惯：<b>${X(R.knockTxt)}</b>。全部一致再开门。</p></div>`;
  const items = o.items.map(i => `<div class="fx-li"><img src="${IMG(itemImg(i))}"><div><b>${X(i.name)}</b><small>x${i.qty}</small></div><span>¥${(i.price * i.qty).toFixed(2)}</span></div>`).join('');
  return `<div class="fx-map ${mapCls}">${mapSVG(o)}${o.mode === 'error' ? '<div class="fx-maperr">地图加载失败<small>ERR_1404</small></div>' : ''}</div>
  <div class="fx-otop">订单详情</div><div class="fx-mback" data-act="go" data-arg="food/orders">‹</div><div class="fx-mkf">客服</div>
  <div class="fx-sheet2 scroll" id="fxorder"><div class="fx-sin">
    <div class="fx-sthead"><div class="fx-grab"></div><h2>${hd.big}</h2><p>${hd.sub}</p>${refresh}</div>
    ${flash}${mid}
    <div class="fx-card"><div class="fx-ch2"><img src="${IMG(SHOPS[o.shopId].img)}">${X(o.shop)}<span>›</span></div>${items}
      <div class="fx-row"><span>配送费</span><span>¥${SHOP_META[o.shopId].fee.toFixed(2)}</span></div><div class="fx-row sum"><span></span><span>实付 <b>¥${(o.total || 0).toFixed(2)}</b></span></div></div>
    <div class="fx-card"><h4>订单信息</h4>
      <div class="fx-row"><span>送达地址</span><span class="${o.addr ? 'red' : ''}">${X(o.addr || '青禾公寓 14栋 1404')}<br><small class="g">林 138****1404</small></span></div>
      <div class="fx-row"><span>备注</span><span>${X(o.note)}</span></div>
      <div class="fx-row"><span>配送服务</span><span>饱饱专送 · 安心送</span></div>
      <div class="fx-row"><span>订单号码</span><span>${X(o.no)}<em class="fx-copy">复制</em></span></div>
      <div class="fx-row"><span>下单时间</span><span>${X(o.time)}</span></div>
      <div class="fx-row"><span>支付方式</span><span>${o.n === 3 ? '预订（免单）' : '零钱支付'}</span></div></div>
  </div></div>`;
}
function foodOrders() {
  const rows = [];
  const card = (img, name, st, cls, line, price, time, btns, to) => `<div class="fx-oc" ${to ? `data-act="go" data-arg="${to}"` : ''}><div class="fx-och"><img src="${IMG(img)}"><b>${esc(name)} ›</b><span class="${cls}">${st}</span></div>
    <div class="fx-oci">${esc(line)}<span>¥${price}</span></div><div class="fx-ocb"><small>${time}</small>${btns.map(b => `<button class="${b[1] || ''}">${b[0]}</button>`).join('')}</div></div>`;
  const ST = ['等待接单', '商家备餐中', '骑手已取餐', '骑手配送中', '即将送达', '已送达', '已送达'];
  for (const n of [3, 2, 1]) {
    const o = S.orders[n]; if (!o) continue;
    const line = o.items[0].name + (o.items.length > 1 ? ` 等${o.items.reduce((a, b) => a + b.qty, 0)}件` : ` x${o.items[0].qty}`);
    const done = n === 3 ? o.status >= 6 : o.status >= 5;
    const st = n === 3 && !done ? '配送中 · 已超时1096天' : done ? '已送达' : ST[o.status];
    rows.push(card(SHOPS[o.shopId].img, o.shop, st, done ? '' : n === 3 ? 'red' : 'hot', `${line} · 骑手 ${rider(o).name}`, (o.total || 0).toFixed(2), o.time.slice(5), done ? [['再来一单'], ['评价', 'y']] : [['联系骑手', 'y']], `food/order/${n}`));
  }
  if (!S.orders[3] && S.ch !== 'intro') rows.push(card('food_congee', '阿婆夜粥', '配送中 · 已超时1096天', 'red', '白粥 x1 · 骑手 陈默', '0.00', '2023-12-08 03:33', [['查看订单', 'y']], ''));
  rows.push(card('food_malatang', '老街麻辣烫', '已完成', 'g', '招牌麻辣烫 x1', '25.00', '12-01 23:48', [['再来一单'], ['已评价']], ''));
  return `<div class="fx-hdr">订单</div><div class="fx-otabs"><b>全部</b><span>待评价</span><span>退款/售后</span></div>
  <div class="scroll fx-page" id="fxorders">${rows.join('')}<div class="fx-end">— 仅显示近 3 个月的订单 —</div></div>${foodTabs('orders')}`;
}
function iosAlert(title, msg, btns, allowIdx) {
  return new Promise(res => {
    const m = $('#modal');
    m.className = 'on ios';
    m.innerHTML = `<div class="ios-a"><h4>${title}</h4><p>${msg}</p><div class="ios-b ${btns.length > 2 ? 'v' : ''}">${btns.map((b, i) => `<button data-i="${i}" ${i === allowIdx ? 'data-allow' : ''}>${b}</button>`).join('')}</div></div>`;
    m.querySelectorAll('.ios-b button').forEach(b => { b.onclick = e => { e.stopPropagation(); A.init(); A.tap(); closeModal(); res(+b.dataset.i); }; });
  });
}

/* 猫眼（伪人核查：提问 / 看工牌 / 补光 / 放大） */
function camLogHTML() {
  const c = S.cam;
  if (!c.log.length) return `<p class="hint">${c.v ? '' : '门外有人敲门时，可以提问、看工牌、补光、放大画面，核对身份。'}</p>`;
  return c.log.map(e => e.hint ? `<p class="hint">${esc(e.text)}</p>` : `<p class="${e.me ? 'me' : ''} ${e.bad ? 'bad' : ''}"><span class="w">${e.who}：</span>${esc(e.shown)}</p>`).join('');
}
function updLog() { const l = $('#camlog'); if (l) { l.innerHTML = camLogHTML(); l.scrollTop = l.scrollHeight; } }
function badgeHTML(v) {
  const b = v.badge;
  if (!b) return `<div class="ebadge none" data-act="camBadge">（门外的人没有举起工牌）</div>`;
  return `<div class="ebadge ${b.mirror ? 'mir' : ''} ${b.wet ? 'wet' : ''}" data-act="camBadge">
    <div class="eb-h"><b>饱饱外卖</b><span>骑手电子工牌</span></div>
    <div class="eb-b"><div class="eb-ph ${b.stretch ? 'stretch' : ''}" style="background-image:url(${IMG(b.photo)})"></div>
      <div class="eb-i"><p><span>姓名</span><b>${esc(b.name)}</b></p><p><span>${b.idLabel}</span><b class="mono">${esc(b.id)}</b></p><p><span>站点</span><b>${b.site}</b></p><p><span>有效期至</span><b class="${b.expired ? 'exp' : ''}">${esc(b.exp)}${b.expired ? '（已过期）' : ''}</b></p></div></div>
    <div class="eb-f">轻点收起 · 饱饱安心送</div></div>`;
}
VIEWS.cam = () => {
  const c = S.cam, v = c.v;
  const img = v ? v.img : 'corridor_empty';
  const dis = c.waiting && !c.busy ? '' : 'disabled';
  const qs = qset().map(q => `<button ${dis} class="${c.asked[q.id] ? 'done' : ''}" data-act="camAsk" data-arg="${q.id}">${q.t}</button>`).join('');
  const tools = [
    ['camReplay', '🔊', '敲门声', v ? '' : 'disabled'],
    ['camBadge', '🪪', c.badge ? '收起工牌' : '看工牌', v && (c.badge || !dis) ? '' : 'disabled'],
    ['camLight', '🔦', c.light ? '已补光' : '补光', !dis && !c.light ? '' : 'disabled'],
    ['camZoom', '🔍', c.zoom ? '缩小' : '放大', v ? '' : 'disabled'],
  ];
  return `<div class="cam-h"><span class="back" data-act="home">‹</span><b>青禾智能猫眼 · 1404</b><span class="live">● LIVE</span></div>
  <div class="feed ${c.shake ? 'shk' : ''} ${c.zoom ? 'zoom' : ''}"><img id="camimg" src="${IMG(img)}" class="${v && v.flip ? 'flip' : ''} ${c.fresh ? 'vin' : ''}" style="transform-origin:${v ? v.zo : '50% 50%'}"><canvas id="noise" width="160" height="120"></canvas><div class="roll"></div><div class="scan"></div><div class="vig"></div>
    <div class="osd tl">CAM-1404 · 广角${c.zoom ? ' · 2.1x' : ''}</div><div class="osd tr"><i class="rec"></i>REC</div><div class="osd bl" id="camts">${camTS()}</div>
    ${v ? '' : '<div class="osd c">— 门外无人 —</div>'}${S.flags.floodDone && /^c3/.test(S.ch) ? `<div class="osd br" style="color:#ff6a5a">观看中 2 · ${esc(REAL.ip || '未知设备')}</div>` : ''}${c.deadline ? '<div class="tbar"><i id="tbar"></i></div>' : ''}
    ${c.badge && v ? badgeHTML(v) : ''}</div>
  <div class="camlog" id="camlog">${camLogHTML()}</div>
  <div class="qs">${qs}</div>
  <div class="tools">${tools.map(([a, ic, t, d]) => `<button ${d} data-act="${a}"><i>${ic}</i>${t}</button>`).join('')}</div>
  <div class="door"><button class="refuse" ${c.waiting ? '' : 'disabled'} data-act="camRefuse">不开门</button><button class="open ${c.waiting ? '' : 'off'}" id="holdopen"><i class="fill"></i><span>按住 开门</span></button></div>`;
};

/* 信息（iOS 风格） */
const WAVE = [6, 10, 16, 9, 20, 13, 7, 18, 22, 11, 6, 15, 19, 9, 13, 21, 8, 12, 6, 10];
function smsAv(th, size) {
  return th.img ? `<img class="ios-av" src="${IMG(th.av)}" style="width:${size}px;height:${size}px">`
    : `<span class="ios-av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">${esc(th.av)}</span>`;
}
function lastMsg(th) { return th.msgs[th.msgs.length - 1] || { text: '' }; }
function lastTime(th) {
  for (let i = th.msgs.length - 1; i >= 0; i--) { const t = th.msgs[i].t; if (t) return t.startsWith('今天 ') ? t.slice(3) : t.split(' ')[0]; }
  return '';
}
function smsList() {
  return `<div class="ios-top"><span>编辑</span><span>${svgI(ICP.compose, 22)}</span></div>
  <div class="ios-title">信息</div><div class="ios-search">${svgI(ICP.search, 15)}搜索</div>
  <div class="scroll ios-list" id="smslist">${S.smsOrder.map(id => {
    const th = S.sms[id], last = lastMsg(th);
    const pv = last.k ? '音频信息' : (last.from === 'm' ? '' : '') + last.text;
    return `<div class="ios-row" data-act="go" data-arg="sms/t/${id}"><i class="${th.unread ? 'ud' : ''}"></i>${smsAv(th, 46)}
      <div class="ios-rt"><div class="ios-r1"><b>${esc(th.name)}</b><span>${esc(lastTime(th))} ›</span></div><p>${esc(pv)}</p></div></div>`;
  }).join('')}</div>`;
}
function smsThread(id) {
  const th = S.sms[id]; if (!th) return smsList();
  th.unread = 0; calcSms();
  let lastMe = -1; th.msgs.forEach((m, i) => { if (m.from === 'm') lastMe = i; });
  const rows = th.msgs.map((m, i) => {
    const sep = m.t ? `<div class="ios-ts">${esc(m.t)}</div>` : '';
    const me = m.from === 'm', nx = th.msgs[i + 1];
    const tail = !nx || nx.from !== m.from || nx.t ? 'tail' : '';
    const body = m.k
      ? `<div class="ios-bub in voice ${tail}" data-act="playKnock" data-arg="${m.k}"><span class="pl">▶</span><span class="wv">${WAVE.map(h => `<i style="height:${h}px"></i>`).join('')}</span><span class="du">0:04</span></div>`
      : `<div class="ios-bub ${me ? 'out' : 'in'} ${tail}">${esc(m.text)}</div>`;
    return sep + body + (i === lastMe ? '<div class="ios-read">已送达</div>' : '');
  }).join('');
  const choice = S.chatChoices && S.chatThread === id;
  return `<div class="ios-hdr"><span class="ios-back" data-act="go" data-arg="sms">‹<em>${S.badges.sms || ''}</em></span>
    <div class="ios-who">${smsAv(th, 42)}<span>${esc(th.name)} ›</span></div><span class="ios-vid">${svgI(ICP.video, 26)}</span></div>
  <div class="scroll ios-msgs" id="smsscroll">${th.sub ? `<div class="ios-ts">${esc(th.sub)}</div>` : ''}${rows}${S.typing === id ? '<div class="ios-bub in tail typing"><i></i><i></i><i></i></div>' : ''}</div>
  ${choice ? `<div class="ios-qt">${S.chatChoices.map((c, i) => `<button data-act="chatChoice" data-arg="${i}">${esc(c)}</button>`).join('')}</div>` : ''}
  <div class="ios-in"><span class="plus">+</span><span class="fld">${choice ? '<i>轻点上方的联想词回复</i>' : '短信'}<em>${svgI(ICP.mic, 19)}</em></span></div>`;
}
VIEWS.sms = (page, arg) => (page === 't' ? smsThread(arg) : smsList());
/* 签收核对 */
VIEWS.sign = () => {
  const q = S.quiz, cur = q.list[q.i];
  const lamps = [0, 1, 2].map(i => `<i class="${i < q.lives ? '' : 'off'}"></i>`).join('');
  const f = q.lives === 3 ? '' : q.lives === 2 ? 'filter:brightness(.6) contrast(1.3) saturate(.5)' : 'filter:brightness(.45) contrast(1.6) saturate(.2)';
  return `<div class="sg-img" style="background-image:url(${IMG(q.lives <= 1 ? 'fake_smile' : 'rider_close')});${f}"><div class="lamps">${lamps}</div></div>
  <div class="sg-q"><div class="qn">签收核对 · ${q.i + 1} / ${q.list.length}　|　“今晚来过的人，你都记得吗？”</div><h3>${esc(cur.q)}</h3></div>
  <div class="sg-opts">${cur.opts.map((o, i) => `<div class="op"><button class="a" data-act="answer" data-arg="${i}">${esc(o)}</button>${cur.knocks ? `<button class="pl" data-act="playKnock" data-arg="${cur.knocks[i]}">▶</button>` : ''}</div>`).join('')}</div>`;
};
VIEWS.rate = () => `<div class="fx-hdr">订单已送达</div><div class="scroll fx-page" id="fxrate">
  <div class="fx-card fx-done"><div class="ok">✓</div><h2>订单已送达</h2><p>阿婆夜粥 · 白粥 ×1<br>配送用时 1096 天 2 小时 27 分</p></div>
  <div class="fx-card fx-rate"><div class="fx-rc"><img src="${IMG('avatar')}"><div class="fx-ri"><b>陈默<em>饱饱专送</em></b><span>工号 <i class="mono">${S.id.c.work}</i></span><small>本单已完成 · 骑手已离开</small></div></div>
    <p class="q">骑手送餐服务满意吗？</p>
    <div class="stars">${[1, 2, 3, 4, 5].map(n => `<span class="${n <= S.rateStars ? 'on' : ''}" data-act="star" data-arg="${n}">★</span>`).join('')}</div>
    <div class="rate-t">${S.rateStars ? '骑手很好。他叫陈默。' : '<span style="color:#aaa">点亮星星后自动填写</span>'}</div>
    <div class="fx-chips">${['准时送达', '态度很好', '穿着整洁', '餐品完好', '三短一长'].map(t => `<span class="chip ${S.rateStars ? 'on' : ''}">${t}</span>`).join('')}</div></div>
  <div style="height:16px"></div></div>
  <div class="fx-paybar single"><button data-act="submitRate" class="${S.rateStars ? '' : 'no'}">提交评价</button></div>`;

/* ---------- 7. 交互 ---------- */
const ACT = {
  home() { if (S.lock || ['lock', 'boot', 'sign', 'rate'].includes(S.view.app)) return; go('home'); },
  open(id) {
    if (id === 'food') return go(S.canOrder || !S.order ? 'food' : 'food/order');
    go(id);
  },
  go(p) { go(p); },
  toast(m) { toast(m); },
  lockNotif(i) {
    const n = S.lockNotifs[+i]; if (!n) return;
    if (n.app === 'sys') return go('home');
    if (n.app === 'sms') go('sms', n.thread ? 't' : undefined, n.thread);
    else if (n.app === 'food') go(S.order ? 'food/order' : 'food');
    else go(n.app);
  },
  openChat() {
    const o = (S.view.app === 'food' && S.view.page === 'order' && viewOrder()) || S.order;
    if (!o) return toast('暂无消息');
    const r = rider(o); ensureThread(r); go('sms', 't', r.th);
  },
  add(id) {
    const shopId = id.startsWith('ap') ? 'ap' : id[0] === 'm' ? 'mlt' : 'fc';
    if (shopId === 'ap' && S.ch !== 'c3') return toast('阿婆夜粥仅接受 #1404 预订，03:33 后开放');
    if (!S.canOrder) return toast('你还有一笔订单没送到。');
    if (!S.openShops.includes(shopId)) return toast('商家已休息');
    if (S.shopId && S.shopId !== shopId && Object.keys(S.cart).length) { S.cart = {}; toast('已清空另一家店的购物车'); }
    S.shopId = shopId; S.cart[id] = Math.min(5, (S.cart[id] || 0) + 1); render();
  },
  sub(id) { if (!S.cart[id]) return; S.cart[id]--; if (!S.cart[id]) delete S.cart[id]; render(); },
  checkout() { const t = cartSum(), m = SHOP_META[S.shopId]; if (!t.n) return toast('先选点吃的吧'); if (!S.canOrder) return; if (t.sum < m.min) return toast(`还差 ¥${m.min - t.sum} 起送`); go('food', 'checkout'); },
  memo(n) { if (S.shopId === 'ap') return toast('该商家备注不可修改'); S.note = n; render(); },
  cat(i) {
    const box = $('#fxitems'), h = $('#fxc' + i);
    if (box && h) box.scrollTop = h.offsetTop - 2;
    document.querySelectorAll('.fx-side div').forEach((d, k) => d.classList.toggle('on', k === +i));
  },
  urge() { toast(S.order && S.order.n === 3 ? '该订单已超时 1096 天，无法催单' : '已提醒骑手尽快送达'); },
  riderCall() {
    if (S.order && S.order.n === 3) { A.staticN(1.2, 0.08); toast('您拨打的号码是空号'); }
    else toast('骑手正在骑行中，建议发消息联系');
  },
  async pay() {
    if (!S.canOrder || S.flags.paying) return;
    const t = ckTotals(); if (!t.list.length) return;
    S.flags.paying = true;
    const m = $('#modal'); m.className = 'on sheet';
    m.innerHTML = `<div class="fx-paysheet"><div class="fx-ps-h"><span class="x" id="paycancel">✕</span>饱饱支付</div>
      <div class="fx-ps-amt"><small>¥</small>${t.total.toFixed(2)}</div><div class="fx-ps-shop">${SHOPS[S.shopId].name}</div>
      <div class="fx-ps-row"><span>付款方式</span><b>零钱（剩余 ¥86.20）›</b></div>
      <div class="fx-ps-row"><span>优惠</span><b class="${t.cp ? 'red' : 'g'}">${t.cp ? '夜宵神券 -¥14.04' : '暂无可用'}</b></div>
      <button id="paysure">确认支付</button></div>`;
    const ok = await new Promise(res => {
      $('#paysure').onclick = e => { e.stopPropagation(); A.tap(); res(true); };
      $('#paycancel').onclick = e => { e.stopPropagation(); res(false); };
    });
    if (!ok) { closeModal(); S.flags.paying = false; return; }
    $('.fx-paysheet').innerHTML = '<div class="fx-ps-wait"><i class="spin2"></i>支付中…</div>';
    await delay(1100); A.chime();
    $('.fx-paysheet').innerHTML = '<div class="fx-ps-wait ok"><i>✓</i>支付成功</div>';
    await delay(900); closeModal();
    S.lastOrder = { shopId: S.shopId, items: t.list.map(i => ({ id: i.id, name: i.name, qty: i.qty, price: i.price })), total: t.total, note: S.shopId === 'ap' ? '放门口，别敲门。' : S.note };
    S.cart = {}; S.flags.paying = false; S.canOrder = false;
    emit('ordered');
  },
  chatChoice(i) { if (S.chatChoices) emit('chatChoice', +i); },
  playKnock(p) { A.knock(p); },
  camAsk(q) { camAsk(q); },
  camBadge() { camBadge(); },
  camLight() { camLight(); },
  camZoom() { camZoom(); },
  camReplay() { if (S.cam.v) A.knock(S.cam.v.knock); },
  camRefuse() { doorDecide('refuse'); },
  orderRefresh() { emit('orderRefresh'); },
  callAcc() { emit('call', 'acc'); },
  callDec() { emit('call', 'dec'); },
  answer(i) { answer(+i); },
  star(n) { S.rateStars = +n; A.chime(); render(); },
  submitRate() { if (S.rateStars) emit('rated'); },
  retry() { hideOverlay(); startChapter(S.ch, true); },
  restartAll() { location.reload(); },
  toggleSound() { A.init(); A.setOn(!A.on); syncSoundBtn(); render(); },
  toggleCalm() { S.calm = !S.calm; render(); },
};
PHONE.addEventListener('click', e => {
  A.init();
  const el = e.target.closest('[data-act]');
  if (el && PHONE.contains(el)) {
    if (el.disabled) return;
    const f = ACT[el.dataset.act];
    if (f) { if (el.dataset.act !== 'camAsk') A.tap(); f(el.dataset.arg, el); }
    return;
  }
  if (S.view.app === 'lock' && !S.lock && e.target.closest('#screen')) go('home');
});

/* ---------- 8. 猫眼访客（伪人核查：提问 / 工牌 / 补光 / 放大） ---------- */
function hintLine(text) { return { hint: true, text }; }
function camShake(ms) {
  if (S.calm) return;
  S.cam.shake = true; const f = $('.feed'); if (f) f.classList.add('shk');
  setTimeout(() => { S.cam.shake = false; const g = $('.feed'); if (g) g.classList.remove('shk'); }, ms);
}
function camSay(text, v, who = '门外') {
  const c = S.cam, tok = c.token, bad = !!(v && v.voice === 'bad');
  const chars = [...text];
  const e = { who, text, shown: '', bad };
  c.log.push(e); updLog();
  const at = []; let acc = 0;
  for (const ch of chars) { acc += ch === '…' ? 150 : (bad ? 80 + rnd(70) : 58); at.push(acc); }
  return new Promise(res => {
    const t0 = performance.now(); let n = 0, done = false, guard = 0;
    const end = full => { if (done) return; done = true; clearTimeout(guard); if (full) { e.shown = text; updLog(); } res(); };
    guard = setTimeout(() => end(true), acc + 2000);
    const step = () => {
      if (done) return;
      if (c.token !== tok) return end(false);
      const el = performance.now() - t0;
      let k = n; while (k < chars.length && at[k] <= el) k++;
      if (k > n) {
        try { if (chars.slice(n, k).some((ch, j) => (n + j) % 2 === 1 && ch !== '…')) A.blip(v ? v.voice : 'ok'); } catch (err) { /* 音频失败不影响台词 */ }
        n = k; e.shown = chars.slice(0, n).join(''); updLog();
      }
      if (n >= chars.length) return end(true);
      setTimeout(step, Math.max(10, at[n] - el));
    };
    step();
  });
}
function camLock(on) { document.querySelectorAll('.qs button, .tools [data-act="camBadge"], .tools [data-act="camLight"]').forEach(b => { b.disabled = on; }); }
async function camAsk(q) {
  const c = S.cam, v = c.v;
  if (!v || !c.waiting || c.busy) return;
  c.busy = true; c.asked[q] = true; camLock(true);
  const qt = (qset().find(x => x.id === q) || {}).t || '';
  c.log.push({ who: '你', text: qt, shown: qt, me: true }); updLog(); A.send();
  await delay(450 + rnd(450));
  const tok = c.token;
  await camSay((v.ans && v.ans[q]) || '……', v);
  if (c.token !== tok) return;
  c.busy = false; refreshIf('cam');
  if (!v.real && Object.keys(c.asked).length >= 3 && !v.agitated) {
    v.agitated = true; await delay(700);
    if (c.token === tok) { A.knock('bang', 1.2); camShake(900); }
  }
}
async function camBadge() {
  const c = S.cam, v = c.v;
  if (!v) return;
  if (c.badge) { c.badge = false; refreshIf('cam'); return; }
  if (!c.waiting || c.busy) return;
  c.busy = true; camLock(true);
  c.log.push({ who: '你', text: '请出示一下工牌。', shown: '请出示一下工牌。', me: true }); updLog(); A.send();
  await delay(600);
  const tok = c.token;
  await camSay(v.badge ? (v.badgeSay || '好。') : (v.noBadge || '……'), v);
  if (c.token !== tok) return;
  c.busy = false; c.badge = true; A.paper(); refreshIf('cam');
}
async function camLight() {
  const c = S.cam, v = c.v;
  if (!v || !c.waiting || c.busy || c.light) return;
  c.light = 1; S.battery = Math.max(1, S.battery - 1); updateStatus();
  A.flashSnd();
  const f = $('.feed'); if (f) { f.classList.remove('lit'); void f.offsetWidth; f.classList.add('lit'); }
  const im = $('#camimg');
  if (v.trueImg && im) {
    const orig = im.src, fl = im.classList.contains('flip');
    setTimeout(() => { im.src = IMG(v.trueImg); im.classList.remove('flip'); A.sting(); vib([60, 30, 120]); }, 70);
    setTimeout(() => { im.src = orig; im.classList.toggle('flip', fl); }, 360);
  }
  const tok = c.token;
  await delay(600);
  if (c.token !== tok) return;
  c.log.push(hintLine(v.lightLine || (v.trueImg ? '（灯亮的一瞬间，你看见了别的东西。）' : '（灯光下，门外的人眯了一下眼。）')));
  refreshIf('cam');
  if (v.trueImg && !v.real) { await delay(400); if (c.token === tok) { A.knock('bang', 1.1); camShake(700); } }
}
function camZoom() {
  const c = S.cam, v = c.v; if (!v) return;
  c.zoom = !c.zoom;
  const f = $('.feed'); if (f) f.classList.toggle('zoom', c.zoom);
  const b = document.querySelector('.tools [data-act="camZoom"]'); if (b) b.innerHTML = `<i>🔍</i>${c.zoom ? '缩小' : '放大'}`;
  clearTimeout(c.zoomT);
  if (c.zoom && v.trueImg && !v.zoomSeen) {
    const tok = c.token;
    c.zoomT = setTimeout(() => {
      if (c.token !== tok || !c.zoom) return;
      v.zoomSeen = true;
      const im = $('#camimg'); if (!im) return;
      const orig = im.src;
      im.src = IMG(v.trueImg); A.sting(); camShake(380);
      setTimeout(() => { im.src = orig; }, 120);
      c.log.push(hintLine('（它好像也凑近了猫眼。）')); updLog();
    }, 2300);
  }
}
function knockAlert(v, again) {
  A.knock(v.knock); A.buzz(); vib([80, 60, 80]);
  if (S.view.app !== 'cam') {
    S.badges.cam = (S.badges.cam || 0) + 1;
    notify({ app: 'cam', title: '青禾智能猫眼', text: again ? '门外的人还在敲门……' : '检测到有人敲门', go: 'cam' });
    refreshIf('home');
  }
}
function camReset(v) {
  const c = S.cam;
  c.v = v; c.log = []; c.asked = {}; c.token++; c.fresh = !!v; c.shake = false; c.deadline = 0; c.busy = false; c.waiting = false;
  c.zoom = false; c.badge = false; c.light = 0; clearTimeout(c.zoomT);
}
function clearCam() { camReset(null); refreshIf('cam'); }
async function visit(v, opt = {}) {
  const c = S.cam;
  camReset(v);
  knockAlert(v);
  refreshIf('cam');
  while (S.view.app !== 'cam') {
    const r = await race(10000, 'camOpen');
    if (r !== 'timeout') break;
    knockAlert(v, true);
  }
  await sleep(600);
  await camSay(v.greet, v);
  c.waiting = true;
  if (opt.timeout) { c.deadline = Date.now() + opt.timeout; c.deadlineLen = opt.timeout; }
  refreshIf('cam');
  let r;
  if (opt.timeout) r = await race(opt.timeout, 'door');
  else {
    for (;;) {
      r = await race(26000, 'door');
      if (r !== 'timeout') break;
      if (v.real) { A.knock(v.knock); camSay('您好？还在吗？', v); }
      else { A.knock('bang', 1.3); camShake(1000); camSay(v.impatient || '……开门。', v); }
    }
  }
  c.waiting = false; c.deadline = 0; c.badge = false;
  refreshIf('cam');
  return r;
}
/* 返回：ok / missed（真的被拒两次）/ dead（给假的开门）/ refused / timeout */
async function doorCheck(v, opt = {}) {
  let r = await visit(v, opt);
  if (!v.real) return r === 'open' ? 'dead' : (r === 'timeout' ? 'timeout' : 'refused');
  if (r === 'open') return 'ok';
  await camSay(v.hurt || '……是我啊。你再看看？', v);
  await sleep(1300);
  S.cam.v = null; S.cam.log.push(hintLine('（门外安静了几秒）')); refreshIf('cam');
  say('我还在门口。是我。', { fast: true }).catch(() => {});
  await sleep(4000);
  r = await visit(v, opt);
  return r === 'open' ? 'ok' : 'missed';
}
async function fakeLeave(v, r) {
  await camSay(r === 'timeout' ? '……' : (v.refuse || '……'), v);
  A.knock('bang', 1.5); camShake(1400);
  await sleep(1600);
  S.cam.v = null; S.cam.log.push(hintLine('（脚步声远去了。）')); S.cam.badge = false; refreshIf('cam');
}

const itemsSay = o => (o.items || []).map(i => `${i.name}${i.qty > 1 ? i.qty + '份' : '一份'}`).join('，');
const spacedPlate = p => `青A ${[...p].join(' ')}`;
function mutPlate(p) { return Math.random() < 0.5 ? p[0] + swapCode(p.slice(1)) : pick([...'BCDEFGHJKLMN'].filter(x => x !== p[0])) + p.slice(1); }
function V(kind) {
  const I = S.id, o1 = S.orders[1] || {}, o2 = S.orders[2] || {}, o3 = S.orders[3] || {};
  const base = { kind, real: false, knock: 'real', img: 'rider_real', flip: false, voice: 'ok', zo: '51% 40%' };
  const badge = (name, idLabel, id, photo, exp, extra = {}) => ({ name, idLabel, id, photo, exp, site: '青禾站', ...extra });
  const T = {
    /* 第一单 · 周小满 */
    a_real: { real: true, img: 'a_real', knock: 'twotwo', voice: 'hi', greet: '你好～饱饱外卖，到啦！', hurt: '……是我呀，周小满。你再看看？',
      ans: { name: '周小满，饱饱骑手～', work: `工号 ${spaced(I.a.work)}。`, code: `提取码 ${spaced(o1.code)}。`, items: `${itemsSay(o1)}，都在这儿！` },
      badge: badge('周小满', '工号', I.a.work, 'a_avatar', '2027-06-30'), badgeSay: '喏，工牌～', lightLine: '（灯光下，她抬手挡了一下眼睛。镜片反着光。）' },
    a_fake: { img: 'a_nog', trueImg: 'a_fake', knock: 'even5', voice: 'bad', greet: '你好……饱饱外卖……到啦……', refuse: '……好冷啊。开门。', impatient: '好冷……开门……',
      ans: { name: '周……小……满……', work: `工号 ${spaced(mutateCode(I.a.work))}。`, code: '提取码……提取码……被水泡烂了……', items: '……你点的……湿的……' },
      badge: badge('周小满', '工号', mutateCode(I.a.work), 'g_avatar', '2027-06-30', { wet: true }), badgeSay: '工牌……给你看……', lightLine: '（灯亮的一瞬间，你看见她站在一滩黑水里。）' },
    /* 第二单 · 刘大强 */
    b_neck: { img: 'b_neck', trueImg: 'b_hang', knock: 'even4', voice: 'bad', zo: '51% 30%', greet: '外卖。开门。', refuse: '…………', impatient: '开门。',
      ans: { plate: `车牌 ${spacedPlate(mutPlate(I.b.plate))}。`, tail: `尾号 ${spaced(mutateCode(I.b.tail))}。`, code: `提取码 ${spaced(o2.code)}。`, note: '备注……没写。' },
      badge: badge('刘大强', '车牌', '青A·' + mutPlate(I.b.plate), 'b_avatar', '2027-03-31', { stretch: true }), badgeSay: '工牌。', lightLine: '（灯亮的一瞬间，它的脖子一直伸到了天花板。）' },
    b_shadow: { img: 'corridor_shadow', trueImg: 'b_jump_shadow', knock: 'heavy3', voice: 'low', zo: '74% 42%', greet: '外卖到了。我就在门口。', refuse: '你看不见我吗？我就站在你门口啊。', impatient: '我就在这儿啊。开门。',
      ans: { plate: `车牌 ${spacedPlate(I.b.plate)}。`, tail: '尾号……你开门，我给你看。', code: `提取码 ${spaced(o2.code)}。`, note: `备注写的是「${o2.note}」。` },
      badge: null, noBadge: '工牌……在我身上。你开门就看见了。', lightLine: '（灯亮的一瞬间，墙上的影子朝你转过了头。）' },
    b_real: { real: true, img: 'b_real', knock: 'heavy3', voice: 'low', zo: '51% 32%', greet: '饱饱外卖。你的外卖到了。', hurt: '……是我，刘大强。你问我车牌。',
      ans: { plate: `车牌 ${spacedPlate(I.b.plate)}，车停楼下了。`, tail: `尾号 ${spaced(I.b.tail)}。`, code: `提取码 ${spaced(o2.code)}。`, note: `备注写的「${o2.note}」，我照做了。` },
      badge: badge('刘大强', '车牌', '青A·' + I.b.plate, 'b_avatar', '2027-03-31'), badgeSay: '工牌，你看。', lightLine: '（灯光下，他眯了一下眼，红围巾上还沾着雨水。）' },
    /* 第三单 · 陈默 */
    c_smile: { img: 'fake_smile', trueImg: 'jump_smile', greet: '您好，饱饱外卖。请签收。', refuse: '嘻。',
      ans: { name: '陈默。', work: `工号 ${spaced(I.c.work)}。`, code: `提取码 ${spaced(o3.code)}。`, where: '送到你这儿。一直都是你这儿。' },
      badge: badge('陈默', '工号', I.c.work, 's_avatar', '2027-12-31'), badgeSay: '嘻。工牌，新的。', lightLine: '（灯亮的一瞬间，它的嘴咧到了耳根。）' },
    c_mirror: { img: 'rider_real', flip: true, trueImg: 'jump_rider', zo: '49% 40%', greet: '您好，饱饱外卖。请签收。', refuse: '……为什么？我和他，一模一样。',
      ans: { name: '我是陈默。', work: `工号 ${spaced(I.c.work)}。`, code: `提取码 ${spaced(rev(o3.code))}。`, where: '1404。' },
      badge: badge('陈默', '工号', I.c.work, 'avatar', '2023-12-08', { mirror: true, expired: true }), badgeSay: '工牌在这儿。', lightLine: '（灯亮的一瞬间，它的脸像蜡一样往下淌。）' },
    c_noface: { img: 'fake_noface', trueImg: 'jump_noface', voice: 'bad', greet: '……嗯。嗯嗯……', refuse: '嗯嗯嗯嗯嗯嗯嗯嗯嗯！',
      ans: Object.fromEntries(QSETS[3].map(q => [q.id, q.t])),
      badge: badge('■■', '工号', '????', 'n_avatar', '????-??-??'), badgeSay: '嗯。', lightLine: '（灯亮的一瞬间，那张脸从中间裂开了。）' },
    c_real: { real: true, img: 'rider_real', greet: '是我，陈默。最后一趟了。', hurt: '……是我。别怕。',
      ans: { name: '陈默。', work: `工号 ${spaced(I.c.work)}。`, code: `提取码 ${spaced(o3.code)}。`, where: '1404 门口。我在那儿站了四十一分钟。' },
      badge: badge('陈默', '工号', I.c.work, 'avatar', '2023-12-08', { expired: true }), badgeSay: '工牌……早就过期了。', lightLine: '（灯光下，他好像比刚才更淡了一点。）' },
  };
  return Object.assign(base, T[kind]);
}
const DEATH = {
  a_fake: { img: 'a_jump', title: '你开了门', line: '门外站着的是周小满。<br>浑身湿透，黑水从镜片后面一直往下流。', tip: '提示：周小满戴着圆框眼镜，敲门是「两下，停，再两下」。而且她已经说过自己下楼了——送达过的骑手不会再回来。' },
  b_neck: { img: 'b_jump_hang', title: '你开了门', line: '刘大强的脖子，一直伸到了天花板。<br>它低下头，看着你。', tip: '提示：车牌号和手机尾号要逐位核对。放大画面，看看他的脖子；工牌上的照片也被拉长了。' },
  b_shadow: { img: 'b_jump_shadow', title: '你开了门', line: '门外没有人。<br>只有一个影子，围着红围巾。', tip: '提示：敲门声对了，不代表门外有人。只有影子、没有人的，不要回应。' },
  c_smile: { img: 'jump_smile', title: '你开了门', line: '它笑得太开了。<br>手里还拿着一张崭新的工牌。', tip: '提示：陈默的工牌三年前就过期了。拿着新工牌来的，都不是他。' },
  c_mirror: { img: 'jump_rider', title: '你开了门', line: '一模一样——<br>只是左右反了。', tip: '提示：工牌上的字是反的，餐袋换到了另一只手，提取码也是倒着念的。' },
  c_noface: { img: 'jump_noface', title: '你开了门', line: '它没有脸。<br>它只会重复你说过的话。', tip: '提示：……这个真的需要提示吗？' },
  missed_a: { missed: true, img: 'a_jump', title: '你没有开门', line: '周小满在门口等了很久，最后转身走进了楼梯间。<br>走廊的灯灭了。只剩下它。', tip: '提示：姓名、工号、提取码、餐品、工牌、敲门声全都对得上的，才是她。' },
  missed_b: { missed: true, img: 'b_jump_hang', title: '你没有开门', line: '刘大强在门口站了很久，最后骂了一句，下楼了。<br>楼梯间里，有什么东西跟了上去。', tip: '提示：车牌、尾号、提取码、备注、工牌全都对得上的，才是他。' },
  missed_c: { missed: true, img: 'jump_smile', title: '你没有开门', line: '陈默在门口站了四十一分钟。<br>和三年前一样。', tip: '提示：名字、工号、提取码、过期的工牌、三短一长，全都对得上的，才是他。' },
};

/* ---------- 9. 短信（iOS 信息）：骑手与“陈” ---------- */
function ensureThread(r) {
  if (!S.sms[r.th]) S.sms[r.th] = { name: r.name, av: r.av, img: true, unread: 0, sub: '饱饱外卖 · 骑手隐私号', msgs: [] };
  return S.sms[r.th];
}
const inThread = id => S.view.app === 'sms' && S.view.page === 't' && S.view.arg === id;
function refreshThread(id) { if (inThread(id) || (S.view.app === 'sms' && !S.view.page)) render(); }
function pushMsg(id, m, notifyText) {
  const th = S.sms[id], ck = clockStr();
  if (th.lastClock !== ck) { m.t = '今天 ' + ck; th.lastClock = ck; }
  th.msgs.push(m);
  S.smsOrder = [id, ...S.smsOrder.filter(x => x !== id)];
  if (m.from !== 'm' && !inThread(id)) {
    th.unread++; calcSms();
    notify({ app: 'sms', title: th.name, text: notifyText || m.text, go: 'sms', thread: id });
    refreshIf('home');
  }
  refreshThread(id);
}
function smsPush(id, text) { pushMsg(id, { from: 'r', text }); }
async function say(text, o = {}) {
  const r = o.r ? RIDERS[o.r] : rider(); ensureThread(r);
  S.typing = r.th; refreshThread(r.th);
  await sleep(o.fast ? 700 : Math.min(2600, 700 + text.length * 65));
  S.typing = null;
  pushMsg(r.th, { from: 'r', text, k: o.k }, o.k ? '[语音] 敲门声 0:04' : text);
  A.msg();
  await sleep(o.after ?? 450);
}
async function chenSay(text, o = {}) {
  S.typing = 'unknown'; refreshThread('unknown');
  await sleep(o.fast ? 600 : Math.min(2400, 600 + text.length * 60));
  S.typing = null;
  pushMsg('unknown', { from: 'r', text }); A.msg();
  await sleep(400);
}
async function ask(opts, o = {}) {
  const r = o.r ? RIDERS[o.r] : rider(); ensureThread(r);
  S.chatChoices = opts; S.chatThread = r.th; refreshThread(r.th);
  let i;
  for (;;) {
    const res = await race(25000, 'chatChoice');
    if (res !== 'timeout') { i = res; break; }
    if (!inThread(r.th)) notify({ app: 'sms', title: r.name, text: '（在等你回复）', go: 'sms', thread: r.th });
  }
  S.chatChoices = null; S.chatThread = null;
  pushMsg(r.th, { from: 'm', text: opts[i] }); A.send();
  await sleep(600);
  return i;
}
function setOrder(p) { if (!S.order) return; Object.assign(S.order, p); if (S.view.app === 'food' && S.view.page === 'order') render(); }
async function flashOrder(ms, refreshOnce) {
  setOrder({ mode: 'flash', flashEnd: Date.now() + ms, flashLen: ms });
  await sleep(ms);
  A.glitch();
  if (refreshOnce) {
    setOrder({ mode: 'corrupt', refreshLeft: 1, flashEnd: 0 });
    const r = await race(10000, 'orderRefresh');
    if (r !== 'timeout') { setOrder({ mode: 'flash', flashEnd: Date.now() + 3000, flashLen: 3000, refreshLeft: 0 }); await sleep(3000); A.glitch(); }
  }
  setOrder({ mode: 'error', flashEnd: 0 });
}
function addNote(title, body) { S.notes.unshift({ id: 'n' + S.notes.length, title, body, paper: true }); S.badges.notes = (S.badges.notes || 0) + 1; }

/* ---------- 10. 剧情演出 ---------- */
function tap(el) { return new Promise(res => setTimeout(() => el.addEventListener('click', () => res(), { once: true }), 450)); }
async function scene(img, lines) {
  S.lock = true; hb(false);
  const ov = showOverlay('scene', `<div class="sc-img" style="background-image:url(${IMG(img)})"></div><div class="sc-text"></div><div class="sc-tap">点击继续</div>`);
  await delay(60); $('.sc-img', ov).classList.add('in');
  const tx = $('.sc-text', ov);
  for (const ln of lines) {
    [...tx.children].forEach(p => p.classList.add('old'));
    while (tx.children.length > 3) tx.removeChild(tx.firstChild);
    const p = document.createElement('p'); p.textContent = ln; if (ln.startsWith('「')) p.classList.add('q');
    tx.appendChild(p); await delay(40); p.classList.add('in');
    await tap(ov);
  }
  hideOverlay(); S.lock = false; hb(true);
}
function btnClick(sel) { return new Promise(res => { const b = $(sel); b.addEventListener('click', e => { e.stopPropagation(); A.tap(); res(); }, { once: true }); }); }
async function receipt(front, back) {
  S.lock = true; hb(false);
  showOverlay('rcwrap', `<div class="receipt" id="rc">${front}</div><button class="rcbtn" id="rcb">翻到背面</button>`);
  A.paper();
  await btnClick('#rcb');
  const rc = $('#rc'); rc.className = 'receipt back'; rc.innerHTML = `<div class="hand">${esc(back)}</div>`; A.paper();
  $('#rcb').textContent = '收好';
  await btnClick('#rcb');
  hideOverlay(); S.lock = false; hb(true);
}
function receiptFront(o) {
  const rows = o.items.map(i => `<div class="rr"><span>${esc(i.name)} x${i.qty}</span><span>${(i.price * i.qty).toFixed(2)}</span></div>`).join('');
  return `<h3>饱饱外卖</h3><div style="text-align:center">#${['', '27', '61', '1404'][o.n]} ${esc(o.shop)}</div><div class="dl"></div>
    <div>下单：${o.time}</div><div>送至：青禾公寓14栋1404</div><div>骑手：${rider(o).name}</div><div class="dl"></div>${rows}<div class="dl"></div>
    <div>备注：${esc(o.note)}</div><div class="dl"></div><div style="text-align:center;font-size:11px">—— 饱饱安心送 · 深夜请勿随意开门 ——</div>`;
}
async function card(t, s) {
  S.lock = true; hb(false);
  showOverlay('ccard', `<h2>${t}</h2><p>${s}</p>`);
  await delay(3300);
  hideOverlay(); S.lock = false; hb(true);
}
async function jumpscare(img, o = {}) {
  S.stats.scares++;
  const js = $('#js');
  js.innerHTML = `<img src="${IMG(img)}"><div class="jf"></div>`;
  js.className = 'on' + (o.zoom ? ' zf' : '') + (S.calm ? ' calm' : '');
  A.scream(); vib([250, 50, 350]);
  await delay(o.hold || 1300);
  js.classList.add('out'); await delay(260);
  js.className = ''; js.innerHTML = '';
  A.silence(false);
}
async function die(d) {
  S.stats.wrong++;
  S.cam.waiting = false; closeModal();
  if (d.missed) { A.knock('bang', 1.6); await delay(900); }
  else { A.door(); await delay(800); }
  A.silence(true);
  await jumpscare(d.img);
  S.cam.v = null; S.cam.log = [];
  S.lock = true; hb(false);
  showOverlay('death', `<h2>${d.title}</h2><div class="dl1">${d.line}</div><div class="dl2">${esc(deathAddr())}</div>${d.tip ? `<div class="tip">${d.tip}</div>` : ''}<button data-act="retry">重来这一单</button>`);
  await waitEv('__never__');
}
async function videoCallScare() {
  S.calls.unshift({ name: '陈默', t: '今天 03:36', type: '视频通话 · 未接', miss: true });
  for (let n = 1; ; n++) {
    const name = n < 3 ? '陈默' : '陈默陈默陈默陈默';
    S.lock = true; hb(false); closeModal();
    showOverlay('call', `<img class="cav" src="${IMG('avatar')}"><h2>${name}</h2><p>邀请你进行视频通话…</p>
      <div class="cbtns"><div><button class="dec" data-act="callDec">✕</button><small>拒绝</small></div><div><button class="acc" data-act="callAcc">📹</button><small>接听</small></div></div>`);
    A.ring(true); vib([400, 200, 400, 200, 400]);
    let r;
    if (n < 3) r = await race(10000, 'call'); else { await sleep(2400); r = 'acc'; }
    A.ring(false);
    if (r === 'acc' || (n >= 2 && r === 'timeout')) {
      showOverlay('call vid', `<div class="vfeed" style="background-image:url(${IMG('corridor_empty')})"></div><div class="vt">正在连接……</div>`);
      A.staticN(1.8, 0.1); A.silence(true);
      await sleep(1900);
      const vt = $('#overlay .vt'); if (vt) vt.innerHTML = '已接通 · 00:01<br><span style="color:#ff6a5a">对方正在看着你' + (hasPlace() ? ' · ' + esc(place(true)) : '') + '</span>';
      await sleep(1400);
      hideOverlay(); S.lock = false; hb(true);
      await jumpscare('fake_smile', { zoom: true });
      return;
    }
    hideOverlay(); S.lock = false; hb(true);
    await sleep(2300);
  }
}

/* ---------- 11. 章节：一晚三单，三位骑手，一个一个来 ---------- */
const CH = {};
function startChapter(name, retry) {
  abortAll();
  hideOverlay(); closeModal(); $('#banner').classList.remove('on');
  S.lock = false; hb(true);
  S.ch = name;
  camReset(null);
  A.heart(false); A.ring(false); A.silence(false);
  popsReset(name);
  CH[name](!!retry).catch(e => { if (!(e instanceof Abort)) console.error(e); });
}
function mkIds() {
  S.id = { a: { work: code4() }, b: { plate: pick([...'BCDEFGHJKLMN']) + code4(), tail: code4() }, c: { work: code4() } };
}
function mkOrder(n) {
  const L = S.lastOrder;
  return {
    n, rider: ['', 'a', 'b', 'c'][n], shopId: L.shopId, shop: SHOPS[L.shopId].name, items: L.items, note: L.note, total: L.total,
    time: ['', '2026-12-08 00:16', '2026-12-08 01:42', '2026-12-08 03:33'][n],
    no: ['', '2026120800161404', '2026120801422731', '2023120803331404'][n],
    mode: 'normal', status: n === 3 ? 3 : 0, code: code4(), t: 0, t3: 0.05,
  };
}
async function orderPhase(shops, obj) {
  S.openShops = shops; S.canOrder = true; S.cart = {}; S.shopId = null;
  setObj(obj);
  await waitEv('ordered');
}

CH.intro = async () => {
  mkIds(); S.orders = {};
  console.log('%c青禾公寓 1404', 'color:#ff8a00;font-size:16px');
  console.log(`%c如果你在看这里——周小满的工号是 ${S.id.a.work}。别告诉它。`, 'color:#888');
  S.clock = 13; S.battery = 33; S.objective = '点一份夜宵，然后早点睡';
  S.canOrder = true; S.openShops = ['mlt', 'fc', 'ap']; S.note = MEMOS[0];
  S.lockNotifs = [{ app: 'sys', title: '温馨提示', text: '本游戏含突然惊吓、尖叫音效与闪烁画面，建议戴上耳机。可在【设置】中减弱闪烁。', time: '现在' }];
  S.view = { app: 'lock' }; render();
  A.tension(0.05);
  await sleep(1500);
  pushLock({ app: 'sms', thread: 'wuye', title: '青禾物业', text: '【青禾物业】今晚0:00-6:00楼道监控维护，期间猫眼录像可能异常，敬请谅解。', time: '23:58' });
  await sleep(1300);
  pushLock({ app: 'sms', thread: 'wang', title: '房东 王姐', text: '1404的，最近半夜有人冒充外卖员敲门。物业的《深夜收餐守则》我拍给你了，在备忘录里。', time: '00:05' });
  await sleep(1300);
  pushLock({ app: 'food', title: '饱饱外卖', text: '深夜饿了吗？¥14.04 夜宵券将在 00:30 过期，点一份热乎的吧～', time: '00:12' });
  await waitView(() => S.view.app !== 'lock', 'unlock');
  setObj('打开【饱饱外卖】，点一份夜宵');
  await waitView(() => S.view.app === 'food', 'foodOpen');
  await sleep(600);
  const loc = await iosAlert('允许“饱饱外卖”使用你的位置？', '用于推荐附近仍在营业的商家，并帮助骑手准确找到你。', ['允许一次', '使用 App 期间允许', '不允许'], 1);
  REAL.allowed = loc !== 2;
  probeReal().catch(() => {});
  if (loc === 2) toast('已为你定位到收货地址：青禾公寓');
  await waitEv('ordered');
  S.orders[1] = mkOrder(1);
  startChapter('c1');
};

CH.c1 = async retry => {
  let o = S.orders[1] || (S.orders[1] = mkOrder(1));
  if (retry) Object.assign(o, { code: code4(), mode: 'normal', status: 0, t: 0 });
  S.order = o; S.canOrder = false; S.chatChoices = null; S.typing = null;
  const th = ensureThread(RIDERS.a); if (retry) { th.msgs = []; th.lastClock = ''; }
  S.clock = 16; S.battery = 31; S.objective = '等外卖送到（骑手会发短信给你）';
  A.tension(0.1);
  if (retry) await card('第 一 单', '00:16 · 再来一次');
  go('food', 'order');
  await sleep(500);
  if (!S.flags.safeTip) {
    S.flags.safeTip = true;
    await modal('🛡 饱饱安心送 · 深夜防冒充', '凌晨订单已开启防冒充核验。骑手到门口时，请用【猫眼】核对：<br>· 向门外的人<b>提问</b>（每单要问的不一样）<br>· 请他<b>出示电子工牌</b>，逐项比对<br>· 打开<b>补光灯</b>，看清门外的“全部”<br>· <b>放大</b>画面检查细节<br>全部一致，再开门。<br><br><span style="color:#888">深夜网络不稳定，订单信息可能随时无法查看，<b style="color:#ff8c80">请提前记住骑手信息和提取码</b>。备忘录里还有一份物业的《深夜收餐守则》。</span>', '记住了');
  }
  if (!S.flags.notifAsk) {
    S.flags.notifAsk = true;
    await sleep(800);
    const nr = await iosAlert('“饱饱外卖”想给你发送通知', '通知可能包括提醒、声音和图标标记。开启后可及时收到骑手的配送状态。', ['不允许', '允许'], 1);
    if (nr === 1) askNotify();
  }
  await sleep(2500); setOrder({ status: 1 });
  await sleep(2500); setOrder({ status: 2 });
  await say(`你好～我是饱饱骑手周小满，${o.shop.split(' ')[0]}已经取到啦，马上给你送过去！`);
  let c = await ask(['好的，辛苦了', '大概多久到？']);
  await say(c ? '二十分钟左右～这么晚还没睡呀。' : '不辛苦～这么晚还没睡呀。');
  c = await ask(['饿醒了', '睡不着']);
  await say(c ? '我也是，夜班习惯了。' : '那等着，热乎的！');
  setOrder({ status: 3 }); S.clock = Math.max(S.clock, 27);
  await sleep(4000);
  await say('你是青禾公寓14楼吧？');
  await ask(['对，1404']);
  await say('……好。');
  await sleep(1200);
  await say('电梯停在14楼一直不动，我走楼梯上来。');
  await say('到了我会敲门：两下，停一下，再两下。像这样——');
  await say('咚咚 —— 咚咚', { k: 'twotwo' });
  c = await ask(['记住了', '为什么要这样敲？']);
  if (c) { await say('站长教的。说这栋楼……要让住户听得出是谁。'); await say('别人敲的，不算哦。'); }
  else await say('嗯！别人敲的，不算哦。');
  setOrder({ status: 4 }); setObj('等周小满敲门（两下，停，再两下）');
  await sleep(6000);
  S.clock = Math.max(S.clock, 39);
  setOrder({ mode: 'error' }); A.glitch();
  notify({ app: 'food', title: '饱饱外卖', text: '网络异常：订单信息暂时无法加载（ERR_1404）', go: 'food/order' });
  await sleep(2500);
  setObj('有人敲门。去【猫眼】看看是谁');
  A.tension(0.3);
  const res = await doorCheck(V('a_real'));
  if (res !== 'ok') await die(DEATH.missed_a);
  A.door(); clearCam();
  await scene('a_close', [
    '门开了一条缝。湿冷的风灌进来。',
    '周小满站在门口，眼镜上全是雾气，雨衣还在往下滴水。',
    '她把袋子塞给你，手指冰凉。',
    '「刚才楼梯间里……有人跟在我后面上来。」',
    '「穿得跟我一模一样。」',
    '「今晚，别再给任何人开门。」',
    '门关上了。袋子里，除了餐，还有一张小票。',
  ]);
  setOrder({ status: 5 });
  const back1 = '它会学送餐人的样子，\n学他们的声音。\n\n可它学不全。\n\n—— 陈';
  await receipt(receiptFront(o), back1);
  addNote('第一单 · 小票背面', back1);
  S.objective = '吃完，早点睡'; S.clock = Math.max(S.clock, 43); A.tension(0.15);
  go('home');
  await sleep(6000);
  A.tension(0.5);
  const vf = V('a_fake');
  const pv = visit(vf);
  (async () => {
    await sleep(5000);
    await say('我已经下楼了。', { fast: true });
    await say('刚才在楼梯间……我看见我自己了。', { fast: true });
    await say('门口那个，不是我！！', { fast: true });
  })().catch(() => {});
  const r2 = await pv;
  if (r2 === 'open') await die(DEATH.a_fake);
  await camSay('……好冷啊。开门。', vf);
  A.knock('bang', 1.6); camShake(1600); await sleep(1700);
  await camSay('开门。开门。开门。开门。', vf);
  A.knock('bang', 2); camShake(1600); await sleep(1800);
  S.cam.v = null; S.cam.log.push(hintLine('（敲门声停了。门缝下面，渗进来一滩黑水。）')); refreshIf('cam');
  A.silence(true);
  await sleep(2800);
  await jumpscare('a_jump');
  await card('第 二 单', '01:40');
  startChapter('c2');
};

CH.c2 = async retry => {
  const other = S.orders[1].shopId === 'mlt' ? 'fc' : 'mlt';
  S.chatChoices = null; S.typing = null;
  S.clock = Math.max(S.clock, 100); S.battery = Math.min(S.battery, 24); A.tension(0.25);
  if (!S.orders[2]) {
    if (!S.flags.c2sms) {
      S.flags.c2sms = true;
      const w = S.sms.wang; w.msgs.push(...WANG2.map((text, i) => ({ from: 'r', text, t: i ? undefined : '今天 01:38' }))); w.unread += WANG2.length;
      S.smsOrder = ['wang', ...S.smsOrder.filter(x => x !== 'wang')]; calcSms();
    }
    S.lockNotifs = [
      { app: 'food', title: '饱饱外卖', text: `睡不着？${SHOPS[other].name} 还在营业，凌晨下单立减 5 元`, time: '01:40' },
      { app: 'sms', thread: 'wang', title: '房东 王姐', text: '睡了没？跟你说个事，你别害怕……', time: '01:38' },
    ];
    S.view = { app: 'boot' }; render(); await sleep(2800);
    S.view = { app: 'lock' }; render(); A.ding(); vib(100);
    await waitView(() => S.view.app !== 'lock', 'unlock');
    S.note = MEMOS2[0];
    await orderPhase([other, 'ap'], `肚子还是饿。再点一单（${SHOPS[other].name.split(' ')[0]}）`);
    S.orders[2] = mkOrder(2);
  } else if (retry) Object.assign(S.orders[2], { code: code4(), mode: 'normal', status: 0, t: 0 });
  const o = S.order = S.orders[2]; S.canOrder = false;
  const th = ensureThread(RIDERS.b); if (retry) { th.msgs = []; th.lastClock = ''; }
  if (retry) await card('第 二 单', '01:42 · 再来一次');
  go('food', 'order');
  setObj('等第二单送到（这次是另一位骑手）');
  await sleep(2000); setOrder({ status: 1 });
  await sleep(2000); setOrder({ status: 2 });
  await say(`饱饱骑手刘大强。${o.shop.split(' ')[0]}取了，这就送。`);
  let c = await ask(['麻烦了', '大概多久？']);
  await say(c ? '二十来分钟。' : '应该的。');
  await say('青禾公寓……14楼，1404？');
  await ask(['对']);
  await say('……那栋楼，夜里我们一般不接。');
  await say(`算了。我车牌 青A·${S.id.b.plate}，到了你从猫眼问我。`);
  await say('敲门我就三下，重的。');
  await say('咚 —— 咚 —— 咚', { k: 'heavy3' });
  await say(`你备注写的「${o.note}」，我记着呢。`);
  setOrder({ status: 3 }); S.clock = Math.max(S.clock, 108);
  await sleep(2500);
  setOrder({ mode: 'pending' });
  notify({ app: 'food', title: '饱饱外卖', text: '订单数据异常，即将无法查看，请尽快确认骑手信息', go: 'food/order' });
  setObj('订单信息要坏了，快去看一眼');
  for (let k = 0; k < 6 && !(S.view.app === 'food' && S.view.page === 'order'); k++) await race(5000, 'orderViewed');
  await flashOrder(8000, true);
  if (!S.flags.bedDone) {
    await sleep(1500);
    if (!S.album.find(x => x.id === 'bed')) S.album.unshift({ id: 'bed', img: 'jump_bed2', label: '', time: '今天 01:52', dark: true, isNew: true });
    S.badges.album = 1; refreshIf('home'); refreshIf('album');
    notify({ app: 'album', title: '相册', text: '新增 1 张照片 · 拍摄于 01:52 · 拍摄设备：本机', go: 'album' });
    await sleep(1500);
    await chenSay('你相册里多了一张照片。', { fast: true });
    await chenSay('看一眼。别怕。');
    setObj('打开相册里那张新照片');
    await waitView(() => S.view.app === 'album' && S.view.page === 'p' && S.view.arg === 'bed', 'photoOpen');
    A.silence(true);
    await sleep(1000);
    await jumpscare('jump_bed2');
    S.flags.bedDone = true;
    const ph = S.album.find(x => x.id === 'bed'); if (ph) { ph.broken = true; ph.isNew = false; }
    refreshIf('album');
    await chenSay('那是它想让你看到的。');
    await chenSay('它想让你慌，想让你跑出门。');
    await chenSay('它进不来。除非你自己开门。');
    await chenSay('今晚来送餐的人，每一个你都要记住。');
  }
  if (!S.flags.c2login) {
    S.flags.c2login = true;
    await sleep(1500);
    smsPush('wuye', loginAlert());
    await sleep(3500);
    await chenSay('……刚才那条，你看到了吗？它在找的，不只是1404。');
  }
  await say('我到楼下了。楼道灯一直在闪。');
  await say('我上来了。');
  setOrder({ status: 4 }); setObj('等刘大强敲门（三下，很重）');
  A.tension(0.45);
  await sleep(3500); S.clock = Math.max(S.clock, 121);
  let v = V('b_neck'), res = await doorCheck(v);
  if (res === 'dead') await die(DEATH.b_neck);
  await fakeLeave(v, res);
  await say('刚才敲门的不是我，我还在13楼。', { fast: true });
  await say('楼梯间里……有个人一直往上走。脖子很长。', { fast: true });
  await sleep(4000); S.clock = Math.max(S.clock, 126);
  v = V('b_shadow'); res = await doorCheck(v);
  if (res === 'dead') await die(DEATH.b_shadow);
  await fakeLeave(v, res);
  await say('……楼梯口有个影子，围着跟我一样的围巾。', { fast: true });
  await say('这次真是我了。', { fast: true });
  await sleep(3500); S.clock = Math.max(S.clock, 131);
  v = V('b_real'); res = await doorCheck(v);
  if (res !== 'ok') await die(DEATH.missed_b);
  A.door(); clearCam(); A.tension(0.2);
  await scene('b_close', [
    '门开了。',
    '刘大强站在门口，喘着粗气，红围巾上沾着水。',
    '他把袋子递给你，回头看了一眼楼梯间。',
    '「刚才那两个……你都没开门吧？」',
    '「好。」',
    '「楼下有个穿我们衣服的人，一直在念：1404。」',
    '「我得走了。你……保重。」',
    '门关上了。袋子底下压着一张小票。',
  ]);
  setOrder({ status: 5 });
  const back2 = '第三单，是我。\n\n只有我送到了，\n它们才会走。\n\n今晚来过的每一个人，\n都要记住。\n—— 陈';
  await receipt(receiptFront(o), back2);
  addNote('第二单 · 小票背面', back2);
  await card('第 三 单', '03:33');
  startChapter('c3');
};

CH.c3 = async retry => {
  S.chatChoices = null; S.typing = null;
  S.clock = Math.max(S.clock, 213); S.battery = Math.min(S.battery, 11); A.tension(0.35);
  if (!S.orders[3]) {
    go('home');
    await sleep(1200);
    notify({ app: 'food', title: '饱饱外卖', text: '阿婆夜粥 已为你开放预订 · 仅限 #1404', go: 'food' });
    if (!S.flags.c3sms) {
      S.flags.c3sms = true;
      await sleep(2500);
      await chenSay(`你那边现在是 ${realHHMM()} 吧。`, { fast: true });
      await chenSay('我这边，一直是 03:47。', { fast: true });
      await chenSay('点一碗阿婆的粥。最后一单，我来送。');
    }
    await orderPhase(['ap'], '点一碗阿婆夜粥。最后一单，陈默会送来');
    S.orders[3] = mkOrder(3);
  } else if (retry) Object.assign(S.orders[3], { code: code4(), status: 3, t3: 0.05, mode: 'normal' });
  const o = S.order = S.orders[3]; S.canOrder = false;
  const th = ensureThread(RIDERS.c); if (retry) { th.msgs = []; th.lastClock = ''; }
  if (retry) await card('第 三 单', '03:33 · 再来一次');
  go('food', 'order');
  setObj('记住陈默的工号和提取码');
  await sleep(2500);
  await flashOrder(8000, false);
  await sleep(1000);
  setObj('陈默发来了短信');
  await say('是我。陈默。');
  await say('这一单，我来送。');
  const c = await ask(['你是……？', '三年前那个骑手？']);
  await say(c ? '嗯。三年前的今晚，我也送过一碗粥到1404。' : '三年前的今晚，我送过一碗粥到1404。');
  await say('备注写着“别敲门”。我就没敲，一直站着等。');
  await say('等了四十一分钟。等着等着，楼道的灯灭了。');
  await ask(['然后呢？']);
  await say('然后，它学会了我的样子。');
  await say('今晚来敲你门的那些，都是它。它学每一个来送餐的人。');
  await say('这一次，它会学我。');
  await say('记住：我的工牌三年前就过期了。拿着新工牌来的，都不是我。');
  await say('我敲门是三短一长。');
  await say('咚咚咚 —— 咚', { k: 'real' });
  if (!S.flags.floodDone) {
    await sleep(2500);
    setOrder({ addr: newAddr(), mode: 'moved', t3: 0.05 });
    notify({ app: 'food', title: '饱饱外卖', text: `订单 #1404 收货地址已更新：${newAddr()}`, go: 'food/order' });
    refreshIf('food');
    await sleep(3000);
    await say('……它改了地址。', { fast: true });
    await say('它不想去1404了。');
    await say('它想去你那儿。');
    await sleep(1500);
    await popFlood();
    S.flags.floodDone = true;
    refreshIf('cam');
    await say('别管那些窗口。关不掉的。');
    await say('它想让你慌，想让你分心。只要你不开门，它就进不来。');
  } else if (!o.addr) Object.assign(o, { addr: newAddr(), mode: 'moved', t3: 0.05 });
  setObj('天亮前，只给真正的陈默开门');
  A.tension(0.6);
  const seq = ['c_smile', 'c_mirror', 'c_noface', 'c_real'];
  const times = [221, 226, 232, 239];
  for (let i = 0; i < seq.length; i++) {
    if (i === 2 && !S.flags.callDone) {
      await sleep(2500);
      await videoCallScare();
      S.flags.callDone = true;
      await say('我没有给你打过视频。', { fast: true });
      await say('它急了。剩下的，会一个接一个来。', { fast: true });
    }
    await sleep(i ? 3500 : 5000);
    S.clock = Math.max(S.clock, times[i]);
    const v = V(seq[i]);
    const r = await doorCheck(v, { timeout: v.real ? 40000 : 30000 });
    if (r === 'dead') await die(DEATH[seq[i]]);
    if (r === 'missed') await die(DEATH.missed_c);
    if (r === 'ok') break;
    await fakeLeave(v, r);
  }
  A.door(); clearCam(); A.tension(0.3);
  await scene('rider_close', [
    '门开了。',
    '陈默站在门口。雨衣还在滴水，他好像比刚才更淡了一点。',
    '这一次，他没有把粥递给你。',
    '「订单 #1404。」',
    '「签收之前，要核对一下——」',
    '「今晚来过的每一个人，你还记得吗？」',
  ]);
  startChapter('c3sign');
};

function uniq4(right, gen) { const s = new Set([right]); let g = 0; while (s.size < 4 && g++ < 80) s.add(gen()); return [...s]; }
function itemOpts(o) {
  const fmt = arr => arr.join('、');
  const cur = o.items.map(i => i.name + (i.qty > 1 ? ` ×${i.qty}` : ''));
  const names = o.items.map(i => i.name);
  const others = SHOPS[o.shopId].items.map(i => i.name).filter(n => !names.includes(n));
  const otherShop = SHOPS[o.shopId === 'mlt' ? 'fc' : 'mlt'].items.map(i => i.name);
  return uniq4(fmt(cur), () => {
    let arr = cur.slice(); const m = rnd(3);
    if (m === 0 && others.length) arr[rnd(arr.length)] = pick(others);
    else if (m === 1) { if (arr.length > 1) arr.splice(rnd(arr.length), 1); else arr.push(pick(others.length ? others : otherShop)); }
    else arr = shuffle(otherShop).slice(0, Math.max(1, Math.min(3, arr.length)));
    return fmt(arr);
  });
}
function buildQuiz() {
  const I = S.id, o1 = S.orders[1], o2 = S.orders[2];
  const raw = [
    { q: '第一单的骑手叫什么？', opts: ['周小满', '周晓满', '邹小满', '周小曼'] },
    { q: '第一单你点了什么？', opts: itemOpts(o1) },
    { q: '第二单骑手的车牌号是？', opts: uniq4(I.b.plate, () => mutPlate(I.b.plate)).map(p => '青A·' + p) },
    { q: '第二单你写的备注是？', opts: [o2.note, ...shuffle(MEMOS2.concat(MEMOS).filter(m => m !== o2.note))].slice(0, 4) },
    { q: '陈默的工号是？', opts: uniq4(I.c.work, () => (Math.random() < 0.5 ? swapCode(I.c.work) : mutateCode(I.c.work))) },
    { q: '陈默敲门的节奏是？（可以点 ▶ 试听）', opts: ['三短一长', '两下，停，再两下', '三下，很重', '五下，很急'], knocks: ['real', 'twotwo', 'heavy3', 'even5'] },
  ];
  const list = raw.map(x => {
    const idx = shuffle(x.opts.map((_, i) => i));
    return { q: x.q, opts: idx.map(i => x.opts[i]), knocks: x.knocks ? idx.map(i => x.knocks[i]) : null, a: idx.indexOf(0) };
  });
  return { list, i: 0, lives: 3, busy: false };
}
async function answer(i) {
  const q = S.quiz; if (!q || q.busy || q.i >= q.list.length) return;
  q.busy = true;
  const cur = q.list[q.i], btn = document.querySelectorAll('.sg-opts button.a')[i];
  if (i === cur.a) { btn && btn.classList.add('right'); A.chime(); await delay(750); }
  else {
    btn && btn.classList.add('wrong'); A.glitch(); A.knock('bang', 1); q.lives--; S.stats.quizWrong++; flashPhone();
    await delay(1000);
  }
  q.i++; q.busy = false;
  if (q.lives <= 0) return emit('quizEnd', 'fail');
  if (q.i >= q.list.length) return emit('quizEnd', 'pass');
  render();
}
CH.c3sign = async retry => {
  S.order = S.orders[3];
  S.clock = Math.max(S.clock, 245); S.quiz = buildQuiz(); A.tension(0.2);
  if (retry) await card('签 收', '04:05 · 再试一次');
  S.objective = '签收';
  go('sign'); A.heart(true);
  const res = await waitEv('quizEnd');
  A.heart(false);
  if (res === 'fail') {
    A.silence(true);
    await sleep(700);
    await jumpscare('jump_all');
    popsBad();
    S.lock = true; hb(false);
    showOverlay('badend', `<div class="bi" style="background-image:url(${IMG('ending_bad')})"></div><div class="bt"><h2>坏结局 · 未签收</h2><p>你没能记住他们。<br>门开着。楼道里站满了穿黄色雨衣的人。<br>他们都在等一个人签收。<br>现在，轮到你在门口等了。</p><p style="color:#ff6a5a;font-family:Consolas,monospace;font-size:13px;margin-top:10px">下一单送至：${esc(addrShort())}<br>你那边：${realDT()}</p><button data-act="retry">再试一次签收</button><button data-act="restartAll">从头开始</button></div>`);
    await waitEv('__never__');
  }
  await goodEnding();
};
async function goodEnding() {
  A.chime(true); A.tension(0);
  S.lock = true; hb(false);
  showOverlay('ccard', '<h2 style="color:#35c26b">签收成功</h2><p style="color:#6a9">#1404</p>');
  await sleep(2800); hideOverlay(); S.lock = false;
  await popsFarewell();
  S.clock = 360; A.dawn();
  await scene('ending_good', [
    '楼道的灯，一盏一盏亮了起来。',
    '陈默笑了一下。这是你第一次看见他笑。',
    '「谢谢你。」',
    '「三年了，终于有人记得每一个来过的人。」',
    '你眨了一下眼。',
    '门口只剩下一碗温热的白粥，和一顶黄色的头盔。',
    '06:00。天亮了。',
  ]);
  pushMsg('rc', { from: 'r', text: '粥趁热吃。' });
  pushMsg('rc', { from: 'r', text: '替我谢谢周小满和刘大强。他们今晚也都平安。' });
  setOrder({ mode: 'normal', status: 6 });
  S.objective = '给骑手一个评价';
  go('rate'); hb(false);
  await waitEv('rated');
  showEnding();
}
function showEnding() {
  const ms = Date.now() - S.stats.start, m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
  document.title = '订单已送达 · 陈默';
  S.ch = 'end'; S.lock = true; hb(false);
  popsReset('end');
  showOverlay('ending', `<div class="sub">THE END</div><h1>备注：别开门</h1><div class="sub">—— 今晚的三单，全部送达 ——</div>
    <div class="stat">游玩时长 <b>${m} 分 ${pad(s)} 秒</b><br>被吓到 <b>${S.stats.scares}</b> 次<br>开错门 <b>${S.stats.wrong}</b> 次<br>签收核对答错 <b>${S.stats.quizWrong}</b> 题</div>
    <div style="font-size:13px;color:#aaa;line-height:1.9;margin-bottom:10px">你那边现在是 <b style="color:#ffcf7a;font-weight:400">${realDT()}</b>${hasPlace() ? '，' + esc(place(true)) : ''}。<br>天亮了吗？</div>
    <div style="font-size:13px;color:#777;line-height:1.9">周小满敲门两下，停，再两下。<br>刘大强敲三下，很重。<br>陈默敲门总是三短一长，怕吓着人家。</div>
    <button data-act="restartAll">再点一次外卖</button>`);
}

/* ---------- 13. 真实世界：IP / 位置 / 时间 / 设备（只在本机显示） ---------- */
const REAL = { allowed: true, ip: '', city: '', region: '', country: '', isp: '', tz: '', device: '', browser: '', screen: '', battery: null, charging: null, done: false };
function realDT() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
const hasPlace = () => !!(REAL.city || REAL.region);
function place(short) {
  const parts = [];
  for (const x of [/^(中国|China|CN)$/i.test(REAL.country) ? '' : REAL.country, REAL.region, REAL.city]) if (x && !parts.includes(x)) parts.push(x);
  if (parts.length) return parts.join(' ') + (!short && REAL.isp ? ' · ' + REAL.isp : '');
  return REAL.tz ? REAL.tz + ' 时区' : '未知位置';
}
function addrShort() { return hasPlace() ? place(true) + (REAL.ip ? ' · IP ' + REAL.ip : '') : (REAL.ip ? 'IP ' + REAL.ip : '屏幕前的你那里'); }
function newAddr() { return hasPlace() ? place(true) + '（你当前的位置）' : (REAL.ip ? `IP ${REAL.ip}（你当前的位置）` : '屏幕前的你那里'); }
function deathAddr() { return (S.ch === 'c1' || !(REAL.ip || hasPlace())) ? '它记住了你的门牌号：1404' : `它记住了你的地址：${addrShort()}`; }
function batteryText() { return REAL.battery == null ? '——' : `${REAL.battery}%${REAL.charging ? '（充电中）' : ''}`; }
function loginAlert() {
  return `【青禾物业】1404 门禁账号在新设备登录：${REAL.device} · ${REAL.browser}${REAL.ip ? '，IP ' + REAL.ip : ''}${hasPlace() ? '，' + place(true) : ''}，时间 ${realDT()}。如非本人操作，请勿开门。`;
}
async function fetchJSON(url, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal, cache: 'no-store', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const IP_SOURCES = [
  ['https://ipwho.is/?lang=zh-CN', j => (j.success === false ? null : { ip: j.ip, city: j.city, region: j.region, country: j.country, isp: j.connection && (j.connection.isp || j.connection.org) })],
  ['https://api.ip.sb/geoip', j => ({ ip: j.ip, city: j.city, region: j.region, country: j.country, isp: j.isp || j.organization })],
  ['https://ipinfo.io/json', j => ({ ip: j.ip, city: j.city, region: j.region, country: j.country, isp: String(j.org || '').replace(/^AS\d+\s*/, '') })],
  ['https://ipapi.co/json/', j => (j.error ? null : { ip: j.ip, city: j.city, region: j.region, country: j.country_name, isp: j.org })],
];
async function probeReal() {
  const ua = navigator.userAgent;
  try { REAL.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* ignore */ }
  REAL.screen = `${screen.width}×${screen.height}`;
  REAL.device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android 手机' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows 电脑' : /Linux/.test(ua) ? 'Linux 电脑' : '未知设备';
  REAL.browser = /MicroMessenger/.test(ua) ? '微信' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '浏览器';
  try {
    if (navigator.getBattery) {
      const b = await navigator.getBattery();
      const upd = () => { REAL.battery = Math.round(b.level * 100); REAL.charging = b.charging; };
      upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd);
    }
  } catch (e) { /* ignore */ }
  if (REAL.allowed) {
    const get = ([u, map], ms) => fetchJSON(u, ms).then(j => { const m = map(j); if (!m || !m.ip || !m.city) throw new Error('no city'); return m; });
    try { Object.assign(REAL, await get(IP_SOURCES[0], 4000)); } // 优先中文地名
    catch (e0) { try { Object.assign(REAL, await Promise.any(IP_SOURCES.slice(1).map(s => get(s, 6000)))); }
    catch (e) { try { const j = await fetchJSON('https://api.ipify.org?format=json', 5000); REAL.ip = j.ip || ''; } catch (e2) { /* 离线也能玩 */ } } }
  }
  for (const k of ['ip', 'city', 'region', 'country', 'isp']) REAL[k] = String(REAL[k] || '').slice(0, 40);
  REAL.done = true;
}

/* ---------- 14. 窥视弹窗：关不掉、越关越多、一直弹出 ---------- */
const POPS = { mode: 'off', closes: 0, periodicT: 0, watcherT: 0, badT: 0 };
const POP_HEADS = ['我找到你了。', '关不掉的。', '别关我。', '你那边几点了？', '我看见你了。', '你也是一个人吗？', '下一单，送你那儿。', '为什么要关掉我？', '我就在门外。你的门外。', '1404 1404 1404 1404'];
const W_TAUNTS = ['关不掉的。', '我说了，关不掉的。', '你越关，我越近。', '别费劲了。', '我还在。', '你关一次，我记一次。'];
function popRows() {
  return `<table class="prow">
  <tr><td>IP 地址</td><td>${esc(REAL.ip || (REAL.allowed ? (REAL.done ? '未知' : '定位中…') : '已隐藏'))}</td></tr>
  <tr><td>位置</td><td>${esc(place())}</td></tr>
  <tr><td>你那边</td><td class="live-time">${realDT()}</td></tr>
  <tr><td>设备</td><td>${esc(`${REAL.device} · ${REAL.browser} · ${REAL.screen}`)}</td></tr>
  <tr><td>电量</td><td>${esc(batteryText())}</td></tr></table>`;
}
function sideSpot(w, h) {
  const r = PHONE.getBoundingClientRect(), M = 14, xs = [];
  if (r.left - w - M * 2 >= 0) xs.push(M + Math.random() * (r.left - w - M * 2));
  if (innerWidth - r.right - w - M * 2 >= 0) xs.push(r.right + M + Math.random() * (innerWidth - r.right - w - M * 2));
  if (!xs.length) return null;
  return [pick(xs), 50 + Math.random() * Math.max(0, innerHeight - h - 100)];
}
function anySpot(w, h) { return [8 + Math.random() * Math.max(0, innerWidth - w - 16), 30 + Math.random() * Math.max(0, innerHeight - h - 60)]; }
const popW = () => Math.min(340, innerWidth - 24);
function spawnPop(o = {}) {
  const w = o.w || popW(), h = o.h || 280;
  const pos = o.side ? sideSpot(w, h) : anySpot(w, h);
  if (!pos) return null;
  const el = document.createElement('div');
  el.className = 'pop' + (o.cls ? ' ' + o.cls : '');
  el.style.cssText = `left:${Math.round(pos[0])}px;top:${Math.round(pos[1])}px;width:${w}px`;
  el.innerHTML = `<div class="pt"><span class="pi">!</span><span class="pn">${esc(o.title || '1404 · 饱饱安心送')}</span><button class="px" aria-label="关闭">✕</button></div>
    <div class="pb"><div class="ph">${esc(o.head || pick(POP_HEADS))}</div>${o.body != null ? `<div class="pm">${esc(o.body)}</div>` : popRows()}</div>
    <div class="pf"><button class="pk">${esc(o.ok || '关闭')}</button>${o.door === false ? '' : '<button class="pd">开门</button>'}</div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation(); A.init();
    (o.onClose || popCloseFlood)(el, b.classList.contains('pd'));
  });
  $('#pops').appendChild(el);
  return el;
}
function killPop(el) { if (!el.isConnected) return; el.classList.add('gone'); setTimeout(() => el.remove(), 200); }
function clearPops() { $('#pops').innerHTML = ''; }
function popCloseFlood(el, door) {
  if (POPS.mode !== 'flood') return killPop(el);
  if (el.classList.contains('deny')) return;
  el.classList.add('deny'); A.err(); vib(60);
  const ph = el.querySelector('.ph'); if (ph) ph.textContent = door ? '门已经开了。是我开的。' : pick(POP_HEADS);
  setTimeout(() => {
    killPop(el);
    for (let i = 0; i < (door ? 3 : 2); i++) setTimeout(() => { if (POPS.mode === 'flood') { spawnPop(); A.err(); } }, 120 + i * 170);
  }, 280);
  emit('popClose');
}
async function popFlood() {
  POPS.mode = 'flood'; clearInterval(POPS.periodicT);
  A.err(); vib([120, 60, 120]);
  spawnPop({ head: '我找到你了。', cls: 'first' });
  let closes = 0;
  for (;;) {
    const r = await race(closes ? 7000 : 12000, 'popClose');
    if (r === 'timeout' || ++closes >= 4) break;
  }
  for (let i = 0; i < 16; i++) { spawnPop(); A.err(); await sleep(110); }
  A.staticN(0.8, 0.12);
  await sleep(700);
  A.silence(true); await sleep(700);
  POPS.mode = 'jump';
  await jumpscare('jump_all');
  clearPops();
  POPS.mode = 'persist';
  showWatcher(); startPeriodic();
}
function setIsland(on) {
  const isl = $('#island');
  isl.classList.toggle('live', on);
  isl.innerHTML = on ? `<i class="idot"></i><span class="itx">1404 · <b class="live-hm">${realDT().slice(11)}</b></span>` : '';
}
function showWatcher(again) {
  if (POPS.mode !== 'persist') return;
  setIsland(true);
  if (document.querySelector('#pops .watch')) return;
  const n = POPS.closes;
  spawnPop({
    side: true, w: 290, h: 300, cls: 'watch', door: false, title: '1404 · 正在看着你',
    head: again ? W_TAUNTS[(n - 1) % W_TAUNTS.length] + (n > 1 ? `（第 ${n} 次）` : '') : '我在看着你。',
    onClose: el => {
      POPS.closes++; A.err(); killPop(el);
      clearTimeout(POPS.watcherT); POPS.watcherT = setTimeout(() => showWatcher(true), 2200 + rnd(1800));
    },
  });
}
function periodicLine() {
  return pick([
    `你那边 ${realHHMM()} 了。还不睡吗？`,
    REAL.battery != null ? `你的电量 ${REAL.battery}%。比我的多。` : '你的手机，还有电吗？',
    `你用的是 ${REAL.browser} 吧。`,
    `${REAL.screen}。屏幕挺大的，我看得很清楚。`,
    hasPlace() ? `${place(true)}，今晚冷吗？` : '你那边下雨了吗？',
    REAL.ip ? `${REAL.ip}。我记住了。` : '我记住你了。',
    '你身后那扇门，锁了吗？',
  ]);
}
function phoneTaunt(text) {
  if (S.lock) return;
  const b = $('#banner');
  b.innerHTML = `<div class="ln taunt"><div class="ic" style="background:#3a0d0b">👁️</div><div class="tx"><div class="t1">1404<span>${realHHMM()}</span></div><div class="t2">${esc(text)}</div></div></div>`;
  b.onclick = e => { e.stopPropagation(); A.err(); const t = b.querySelector('.t2'); if (t) t.textContent = '关不掉的。'; };
  b.classList.add('on'); A.err(); vib(60);
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), 4500);
}
function periodicPop() {
  if (document.querySelectorAll('#pops .pop:not(.watch)').length >= 2) return;
  const w = Math.min(280, popW());
  if (!sideSpot(w, 170)) return phoneTaunt(periodicLine());
  A.err();
  let again = 0;
  const mk = head => spawnPop({
    side: true, w, h: 170, cls: 'mini', door: false, title: '1404', head, body: '',
    onClose: el => { killPop(el); if (again++ < 1 && POPS.mode === 'persist') setTimeout(() => { A.err(); mk('关不掉的。'); }, 900); },
  });
  mk(periodicLine());
}
function startPeriodic() {
  clearInterval(POPS.periodicT);
  POPS.periodicT = setInterval(() => {
    if (POPS.mode !== 'persist' || S.lock || document.hidden || $('#js').classList.contains('on')) return;
    if (Math.random() < 0.5) periodicPop();
  }, 21000);
}
function stopPopTimers() { clearInterval(POPS.periodicT); clearTimeout(POPS.watcherT); clearInterval(POPS.badT); }
async function popsFarewell() {
  stopPopTimers();
  if (POPS.mode === 'off') return;
  POPS.mode = 'bye';
  const w = document.querySelector('#pops .watch');
  if (w) {
    const ph = w.querySelector('.ph');
    ph.textContent = '订单已送达。'; await sleep(1700);
    ph.textContent = '我不会再来了。'; await sleep(1900);
  }
  for (const el of [...document.querySelectorAll('#pops .pop')]) { killPop(el); await sleep(150); }
  setIsland(false);
  POPS.mode = 'off';
}
function popsBad() {
  stopPopTimers(); clearPops(); POPS.mode = 'bad'; setIsland(true);
  let i = 0;
  POPS.badT = setInterval(() => {
    if (POPS.mode !== 'bad' || i++ >= 8) return clearInterval(POPS.badT);
    if (spawnPop({ side: true, w: 290, h: 300, door: false, head: '下一单，送你那儿。', onClose: killPop })) A.err();
  }, 450);
}
function popsReset(name) {
  stopPopTimers(); clearPops();
  if (S.flags.floodDone && /^c3/.test(name)) { POPS.mode = 'persist'; showWatcher(); startPeriodic(); }
  else { POPS.mode = 'off'; setIsland(false); }
}
setInterval(() => {
  const t = realDT();
  document.querySelectorAll('.live-time').forEach(e => { e.textContent = t; });
  const hm = document.querySelector('#island .live-hm'); if (hm) hm.textContent = t.slice(11);
}, 1000);

/* ---------- 15. 页面外：系统通知、离开挽留 ---------- */
const NT = { ok: false, n: 0, t: 0 };
function askNotify() {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') NT.ok = true;
    else if (Notification.permission === 'default') Notification.requestPermission().then(p => { NT.ok = p === 'granted'; }).catch(() => {});
  } catch (e) { /* ignore */ }
}
function sysNotify() {
  if (!NT.ok || !document.hidden || ['title', 'end'].includes(S.ch) || NT.n >= 6) return;
  const M = [['陈默（骑手）', '你去哪了？我还在门口。'], ['青禾智能猫眼', '检测到有人敲门'], ['1404', `你那边 ${realHHMM()} 了。我这边，一直是 03:47。`], ['1404', '关掉我也没用。']];
  const [t, b] = M[NT.n % M.length];
  try {
    const n = new Notification(t, { body: b, icon: 'img/avatar.jpg', tag: '1404-' + NT.n });
    n.onclick = () => { try { window.focus(); } catch (e) { /* ignore */ } n.close(); };
  } catch (e) { NT.ok = false; return; }
  NT.n++;
  NT.t = setTimeout(sysNotify, 40000);
}
document.addEventListener('visibilitychange', () => {
  clearTimeout(NT.t);
  if (document.hidden) NT.t = setTimeout(sysNotify, 5000);
});
addEventListener('beforeunload', e => {
  if (['title', 'end'].includes(S.ch)) return;
  e.preventDefault(); e.returnValue = '他还在门口。'; return '他还在门口。';
});

/* ---------- 12. 启动 ---------- */
const PRELOAD = ['a_avatar', 'a_close', 'a_fake', 'a_jump', 'a_nog', 'a_real', 'avatar', 'b_avatar', 'b_close', 'b_hang', 'b_jump_hang', 'b_jump_shadow', 'b_neck', 'b_real', 'corridor_empty', 'corridor_shadow', 'ending_bad', 'ending_good', 'fake_noface', 'fake_smile', 'food_chicken', 'food_congee', 'food_malatang', 'g_avatar', 'item_f2', 'item_f3', 'item_f4', 'item_f5', 'item_m2', 'item_m3', 'item_m4', 'item_m5', 'jump_all', 'jump_bed2', 'jump_noface', 'jump_rider', 'jump_smile', 'n_avatar', 'news', 'rider_close', 'rider_real', 's_avatar', 'title'];
const preloaded = [];
function preload() { PRELOAD.forEach(n => { const i = new Image(); i.src = IMG(n); preloaded.push(i); }); }
function fit() {
  if (innerWidth <= 520) { PHONE.style.transform = ''; PHONE.style.setProperty('--sc', 'scale(1)'); return; }
  const k = Math.min(1.08, (innerHeight - 28) / 844, (innerWidth - 28) / 390);
  PHONE.style.transform = `scale(${k})`; PHONE.style.setProperty('--sc', `scale(${k})`);
}
function syncSoundBtn() { $('#btn-sound').textContent = A.on ? '🔊 声音开' : '🔇 声音关'; }
addEventListener('resize', fit); fit();
$('#btn-sound').onclick = () => { A.init(); A.setOn(!A.on); syncSoundBtn(); };
setInterval(() => {
  const ts = $('#camts'); if (ts) ts.textContent = camTS();
  const tb = $('#tbar'); if (tb && S.cam.deadline) tb.style.width = Math.max(0, (S.cam.deadline - Date.now()) / S.cam.deadlineLen) * 100 + '%';
  const fb = $('#fbar'); if (fb && S.order && S.order.flashEnd) fb.style.width = Math.max(0, (S.order.flashEnd - Date.now()) / S.order.flashLen) * 100 + '%';
  mapTick();
}, 200);
setInterval(() => {
  if (['title', 'end'].includes(S.ch) || S.lock) return;
  S.clock++; updateStatus(); if (S.view.app === 'lock') render();
}, 20000);
document.addEventListener('visibilitychange', () => {
  if (['title', 'end'].includes(S.ch)) return;
  document.title = document.hidden ? pick(['别走……他还在门口', '有人在敲 1404 的门', '你的外卖到了，请开门']) : '备注：别开门';
});

initData();
updateStatus();
const DEBUG = new URLSearchParams(location.search).get('ch');
preload();
S.stats.start = Date.now();
if (DEBUG && CH[DEBUG]) {
  mkIds();
  S.lastOrder = { shopId: 'mlt', items: [{ id: 'm1', name: '招牌麻辣烫', qty: 1, price: 22 }, { id: 'm4', name: '红糖冰粉', qty: 1, price: 8 }], total: 19.96, note: '敲门就好' };
  S.orders[1] = mkOrder(1);
  if (DEBUG !== 'c1') Object.assign(S.orders[1], { status: 5, mode: 'error' });
  if (['c3', 'c3sign'].includes(DEBUG)) {
    S.lastOrder = { shopId: 'fc', items: [{ id: 'f2', name: '甜辣炸鸡半只', qty: 1, price: 32 }], total: 35, note: '酱料分开装' };
    S.orders[2] = mkOrder(2); Object.assign(S.orders[2], { status: 5, mode: 'error' });
  }
  if (DEBUG === 'c3sign') { S.lastOrder = { shopId: 'ap', items: [{ id: 'ap1', name: '白粥', qty: 1, price: 0 }], total: 0, note: '放门口，别敲门。' }; S.orders[3] = mkOrder(3); }
  S.order = S.orders[1]; S.canOrder = false;
  S.flags.safeTip = true; S.flags.notifAsk = true;
  REAL.allowed = true; probeReal().catch(() => {});
  startChapter(DEBUG);
} else startChapter('intro');
