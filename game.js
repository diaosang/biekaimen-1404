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
const rev = s => [...s].reverse().join('');
const spaced = s => [...s].join(' ');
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
  msg() { this.tone(880, 0, 0.12, 0.07); this.tone(1318, 0.07, 0.2, 0.06); },
  send() { this.tone(660, 0, 0.08, 0.05); },
  tap() { this.tone(1800, 0, 0.02, 0.025, 'triangle'); },
  blip(voice) {
    const base = voice === 'bad' ? 60 + Math.random() * 70 : voice === 'low' ? 105 + Math.random() * 20 : 165 + Math.random() * 45;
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
  workId: '0000', codes: {}, shopId: null, cart: {}, order1: [], note: '敲门就好',
  order: null, chat: [], chatTyping: false, chatChoices: null,
  lockNotifs: [], badges: {}, sms: {}, smsOrder: [], album: [], notes: [], calls: [],
  cam: { v: null, log: [], asked: {}, waiting: false, deadline: 0, deadlineLen: 1, token: 0, shake: false, busy: false, fresh: false },
  quiz: null, rateStars: 0, flags: {}, calm: false,
  stats: { start: 0, scares: 0, wrong: 0, quizWrong: 0 },
};

const SHOPS = {
  mlt: {
    name: '老街麻辣烫', img: 'food_malatang', rate: '4.8', sales: '月售 2103', eta: '约 28 分钟', tags: ['深夜营业', '满20减3'],
    items: [
      { id: 'm1', name: '招牌麻辣烫', desc: '自选荤素 · 微辣', price: 22 },
      { id: 'm2', name: '番茄锅麻辣烫', desc: '酸甜不辣', price: 24 },
      { id: 'm3', name: '炸豆皮', desc: '现炸', price: 6 },
      { id: 'm4', name: '红糖冰粉', desc: '解辣', price: 8 },
      { id: 'm5', name: '酸梅汤', desc: '冰的', price: 5 },
    ],
  },
  fc: {
    name: '金脆炸鸡 · 24h', img: 'food_chicken', rate: '4.6', sales: '月售 3398', eta: '约 25 分钟', tags: ['24小时', '新客立减'],
    items: [
      { id: 'f1', name: '原味炸鸡半只', desc: '外脆里嫩', price: 29 },
      { id: 'f2', name: '甜辣炸鸡半只', desc: '招牌酱', price: 32 },
      { id: 'f3', name: '粗薯条', desc: '撒梅子粉', price: 10 },
      { id: 'f4', name: '年糕串', desc: '两串', price: 9 },
      { id: 'f5', name: '冰可乐', desc: '330ml', price: 5 },
    ],
  },
  ap: { name: '阿婆夜粥', img: 'food_congee', rate: '5.0', sales: '月售 1', eta: '营业至天亮', tags: ['仅接受预订', '#1404'] },
};
const MEMOS = ['敲门就好', '放门口', '不要打电话', '多给点餐具'];
const Q_LIST = [
  { id: 'name', t: '你叫什么名字？' },
  { id: 'work', t: '你的工号是？' },
  { id: 'code', t: '核验码是多少？' },
  { id: 'items', t: '我点了什么？' },
];
const Q_TEXT = Object.fromEntries(Q_LIST.map(q => [q.id, q.t]));

const NEWS = {
  a1: {
    title: '「他只是去送一碗粥」——青禾公寓外卖骑手失联三周年',
    src: '城市晚报 · 2026-12-07 22:10 · 阅读 10.4万', img: 'news', cap: '2023年12月8日凌晨，青禾公寓14楼。图 / 城市晚报',
    body: [
      '三年前的今天——2023年12月8日凌晨3点33分，23岁的饱饱外卖骑手陈默接到一笔订单：青禾公寓1404，白粥一碗，备注“放门口，别敲门”。',
      '楼道监控显示，陈默3点41分到达14楼。按照备注，他没有敲门，而是在1404门口站着等了41分钟。',
      '3点47分起，14楼的感应灯开始频繁闪烁。4点22分画面恢复时，门口只剩下一顶黄色头盔，和那碗粥。',
      '此后，陈默再也没有出现。',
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
      '饱饱外卖宣布，自即日起，22:00至次日06:00的订单将默认开启“安心送”服务：骑手到达后，需向顾客报出订单核验码。',
      '平台建议用户通过智能猫眼与骑手对话，核对骑手姓名、工号、核验码与餐品信息。“任何一项对不上，都请不要开门。”',
      '对于网友关心的“为什么只在深夜开启”，平台未作回应。',
    ],
  },
};
const WANG2 = [
  '睡了没？', '跟你说个事，你别害怕。', '你住的那间，三年前的租客，也是半夜点外卖，点的粥。',
  '那天晚上送餐的小伙子，后来就再也没找到人。', '警察说，监控里他在你门口站了四十多分钟。', '我不该瞒你的。', '总之你千万别开门。等天亮就好了。',
];

function initData() {
  S.sms = {
    wang: { name: '房东 王姐', av: '👩', unread: 1, msgs: [
      { t: '11月20日 14:02', text: '小林，钥匙放你门口地垫下面了。猫眼App记得装，楼道灯不太好。' },
      { t: '11月20日 14:03', text: '有事打我电话。' },
      { t: '今天 00:05', text: '1404的，最近半夜有人冒充外卖员敲门，你一个人住，别乱开门啊' },
    ] },
    wuye: { name: '青禾物业', av: '🏢', unread: 1, msgs: [{ t: '昨天 23:58', text: '【青禾物业】今晚0:00-6:00楼道监控维护，期间猫眼录像可能异常，敬请谅解。' }] },
    mom: { name: '妈', av: '👵', unread: 0, msgs: [{ t: '12月6日 21:30', text: '降温了，记得穿秋裤。' }, { t: '12月6日 21:31', text: '别老点外卖，不干净。' }] },
    unknown: { name: '未知号码', av: '？', unread: 0, msgs: [] },
  };
  S.smsOrder = ['wang', 'wuye', 'mom'];
  S.album = [
    { id: 'cor', img: 'corridor_empty', label: '猫眼App装好那天，试拍了一张。楼道灯一直在闪。', time: '11月20日' },
    { id: 'mlt', img: 'food_malatang', label: '上周的夜宵。', time: '12月1日' },
  ];
  S.notes = [
    { id: 'todo', title: '搬家待办', body: '☑ 交押金\n☑ 装猫眼App\n☐ 买灯泡（楼道的灯老闪）\n☐ 早点睡！！' },
    { id: 'drawer', title: '抽屉里的纸条（上一任租客的）', paper: true, body: '（字迹很乱，像是急着写的）\n\n如果半夜有人说送外卖——\n先问名字，再问号码。\n它答不全。\n\n千万，千万别开门。' },
  ];
  S.calls = [{ name: '房东 王姐', t: '11月20日', type: '呼出' }, { name: '妈', t: '12月6日', type: '呼入' }];
  S.badges = { sms: 2, notes: 0 };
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
function render() {
  const v = S.view, fn = VIEWS[v.app] || VIEWS.home;
  const extra = (v.app === 'home' && /c3/.test(S.ch)) ? ' late' : '';
  SCREEN.innerHTML = `<div class="view v-${v.app}${extra}">${fn(v.page, v.arg)}</div>`;
  after();
}
function refreshIf(app) { if (S.view.app === app) render(); }
function after() {
  const v = S.view;
  if (v.app === 'food' && v.page === 'chat') { const sc = $('#chatscroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  if (v.app === 'sms' && v.page === 't') { const sc = $('#smsscroll'); if (sc) sc.scrollTop = sc.scrollHeight; }
  if (v.app === 'cam') {
    const l = $('#camlog'); if (l) l.scrollTop = l.scrollHeight;
    S.cam.fresh = false; startNoise(); bindHold(); emit('camOpen');
    if (S.cam.v && !S.flags.camTip) {
      S.flags.camTip = true;
      modal('👁 猫眼使用说明', '门外有人时：<br>· 点下面的问题向门外的人<b>提问</b>，核对答案<br>· 可以<b>回放敲门声</b><br>· 全部对得上，<b>按住「开门」</b>约 1 秒开门<br>· 有任何不对，就点<b>「不开门」</b><br><br><span style="color:#888">开错门的后果，你不会想知道。</span>', '明白');
    }
  }
  if (v.app === 'food' && v.page === 'order' && S.order && S.order.mode === 'pending') emit('orderViewed');
  if (v.app === 'album' && v.page === 'p') emit('photoOpen', v.arg);
  updateStatus();
}

let bannerT = 0;
function notifHTML(n, attrs = '') {
  const ic = { food: '🍜', sms: '💬', cam: '👁️', album: '🌄', notes: '📝', phone: '📞' }[n.app] || '🔔';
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
function closeModal() { const m = $('#modal'); m.classList.remove('on'); m.innerHTML = ''; }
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
const APPS = [
  { id: 'food', name: '饱饱外卖', ic: '🍜' }, { id: 'sms', name: '短信', ic: '💬' }, { id: 'cam', name: '猫眼', ic: '👁️' },
  { id: 'album', name: '相册', ic: '🌄' }, { id: 'browser', name: '浏览器', ic: '🌐' }, { id: 'notes', name: '便签', ic: '📝' },
];
const DOCK = [{ id: 'phone', name: '电话', ic: '📞' }, { id: 'settings', name: '设置', ic: '⚙️' }];
const appIcon = a => `<div class="app" data-act="open" data-arg="${a.id}"><div class="ic ${a.id}">${a.ic}${S.badges[a.id] ? `<i class="badge">${S.badges[a.id]}</i>` : ''}</div><span>${a.name}</span></div>`;
const backH = (title, to = 'home', rt = '') => `<div class="app-h"><span class="back" data-act="${to === 'home' ? 'home' : 'go'}" data-arg="${to}">‹</span>${title}${rt ? `<span class="rt">${rt}</span>` : ''}</div>`;

const VIEWS = {};
VIEWS.lock = () => {
  const [h, m] = clockHM();
  return `<div class="lock-c"><div class="lock-d">12月8日 星期二</div><div class="lock-t">${h}:${m}</div></div>
  <div class="lock-n">${S.lockNotifs.map((n, i) => notifHTML(n, `data-act="lockNotif" data-arg="${i}"`)).join('')}</div>
  <div class="lock-u">点击屏幕解锁</div>`;
};
VIEWS.boot = () => `<div class="boot" style="flex:1"><div class="spin"></div>正在重启……</div>`;
VIEWS.home = () => `
  <div class="widget"><div class="w-h">📌 待办</div><div class="w-b">${esc(S.objective || '早点睡')}</div></div>
  <div class="grid">${APPS.map(appIcon).join('')}</div>
  <div class="dock" style="grid-template-columns:repeat(2,1fr)">${DOCK.map(appIcon).join('')}</div>`;

/* 外卖 */
VIEWS.food = (page, arg) => {
  if (page === 'shop') return arg === 'ap' ? apShop() : foodShop(arg);
  if (page === 'checkout') return foodCheckout();
  if (page === 'order') return foodOrder();
  if (page === 'chat') return foodChat();
  return foodHome();
};
const foodTabs = on => `<div class="tabs"><div class="${on === 'home' ? 'on' : ''}" data-act="go" data-arg="food"><i>🏠</i>首页</div><div class="${on === 'order' ? 'on' : ''}" data-act="go" data-arg="food/order"><i>🧾</i>订单</div><div data-act="openChat"><i>💬</i>消息</div></div>`;
function foodHome() {
  const late = S.ch !== 'intro';
  const shops = ['mlt', 'fc', 'ap'].map(id => {
    const s = SHOPS[id], closed = late && id !== 'ap';
    return `<div class="shop ${closed ? 'dim' : ''} ${id === 'ap' ? 'weird' : ''}" data-act="go" data-arg="food/shop/${id}">
      <img src="${IMG(s.img)}"><div class="si"><div class="sn">${s.name}</div>
      <div class="sm">★${s.rate} · ${s.sales} · ${closed ? '已打烊' : s.eta}</div>
      <div class="st">${s.tags.map(t => `<span class="tag ${id === 'ap' ? 'g' : ''}">${t}</span>`).join('')}</div></div></div>`;
  }).join('');
  return `<div class="fh"><div class="addr" style="${S.order && S.order.addr ? 'color:#7a0b00' : ''}">📍 送至：${esc((S.order && S.order.addr) || '青禾公寓 14栋 1404')} ▾</div><div class="brand">饱饱外卖</div><div class="search">🔍 深夜想吃点什么？</div></div>
  <div class="scroll">
    <div class="coupon"><div><b>¥14.04</b> <span>夜宵券 · 满30可用</span></div><span>${late ? '已过期' : '00:30 过期'}</span></div>
    <div class="sec">${late ? '深夜 · 附近只剩一家还开着' : '深夜还在营业'}</div>${shops}
    <div style="text-align:center;color:#444;font-size:12px;padding:20px">—— 夜深了，附近只剩这些店 ——</div>
  </div>${foodTabs('home')}`;
}
function cartSum() {
  const shop = SHOPS[S.shopId], list = [];
  if (shop && shop.items) for (const it of shop.items) if (S.cart[it.id]) list.push({ ...it, qty: S.cart[it.id] });
  return { list, sum: list.reduce((a, b) => a + b.price * b.qty, 0), n: list.reduce((a, b) => a + b.qty, 0) };
}
function foodShop(id) {
  const s = SHOPS[id];
  const items = s.items.map(it => {
    const q = S.shopId === id ? (S.cart[it.id] || 0) : 0;
    return `<div class="item"><div class="in"><b>${it.name}</b><small>${it.desc}</small><div class="pr">¥${it.price}</div></div>
    <div class="qty">${q ? `<button class="minus" data-act="sub" data-arg="${it.id}">−</button><span>${q}</span>` : ''}<button class="plus" data-act="add" data-arg="${it.id}">+</button></div></div>`;
  }).join('');
  const { n, sum } = S.shopId === id ? cartSum() : { n: 0, sum: 0 };
  return `<div class="shop-hero" style="background-image:url(${IMG(s.img)})"><div class="back" data-act="go" data-arg="food">‹</div></div>
  <div class="shop-ti"><h2>${s.name}</h2><p>★${s.rate} · ${s.sales} · ${s.eta} · 配送费 ¥3</p></div>
  <div class="scroll">${items}<div style="height:20px"></div></div>
  <div class="cartbar"><div class="ct">${n ? `已选 ${n} 件 <b>¥${sum}</b>` : '还没选餐品'}</div><button class="${n ? '' : 'no'}" data-act="checkout">去结算</button></div>`;
}
function apShop() {
  return `<div class="shop-hero" style="background-image:url(${IMG('food_congee')})"><div class="back" data-act="go" data-arg="food">‹</div></div>
  <div class="shop-ti"><h2>阿婆夜粥</h2><p>★5.0 · 月售 1 · 营业至天亮</p></div>
  <div class="scroll">
    <div class="item"><div class="in"><b>白粥</b><small>一碗，温的</small><div class="pr">¥0.00</div></div><div class="qty"><span style="color:#666;font-size:12px">仅限预订 #1404</span></div></div>
    <div class="sec">评价（1）</div>
    <div class="review"><div class="rn"><span>匿名用户 · 1404</span><span>2023-12-08</span></div>（该用户未填写评价）<br><span style="color:#777">骑手：陈默 · 送达用时：——</span></div>
    <div class="review"><div class="rn"><span>商家回复</span><span>每年 12-08</span></div>粥一直温着。等人来拿。</div>
  </div>`;
}
function foodCheckout() {
  const { list, sum } = cartSum();
  const fee = 3, pack = 1, cp = sum + fee + pack >= 30 ? 14.04 : 0;
  const total = (sum + fee + pack - cp).toFixed(2);
  return `${backH('确认订单', `food/shop/${S.shopId}`)}
  <div class="scroll">
    <div class="card"><h4>📍 青禾公寓 14栋 1404</h4><div style="font-size:13px;color:#999">林 · 尾号 1404 · 立即送出（预计 00:41 送达）</div>${hasPlace() ? `<div style="font-size:12px;color:#d9a46a;margin-top:6px">📡 当前定位：${esc(place(true))}（与收货地址不一致）</div>` : ''}</div>
    <div class="card"><h4>${SHOPS[S.shopId].name}</h4>${list.map(i => `<div class="row2"><span>${i.name} ×${i.qty}</span><span>¥${i.price * i.qty}</span></div>`).join('')}
      <div class="row2"><span>打包费</span><span>¥${pack}</span></div><div class="row2"><span>配送费</span><span>¥${fee}</span></div>
      <div class="row2"><span>夜宵券</span><span style="color:#ff7a3a">${cp ? '-¥14.04' : '未满30元'}</span></div></div>
    <div class="card"><h4>备注</h4><div class="chips">${MEMOS.map(n => `<span class="chip ${S.note === n ? 'on' : ''}" data-act="memo" data-arg="${n}">${n}</span>`).join('')}</div></div>
    <div class="card" style="font-size:12px;color:#7a9;line-height:1.6">🛡 深夜订单已自动开启「饱饱安心送」：骑手到门口需报出核验码。</div>
  </div>
  <button class="paybtn" data-act="pay">确认支付 ¥${total}</button>`;
}
function foodOrder() {
  const o = S.order, head = backH('订单详情', 'food/');
  if (!o) return head + `<div class="oerr"><div class="e2">暂无进行中的订单</div></div>` + foodTabs('order');
  if (o.mode === 'error') {
    const done = o.ch === 1 && o.status >= 5;
    return head + `<div class="oerr"><div class="e1">⚠</div><div class="e2 glitch-txt">${done ? '订单已送达' : '订单信息加载失败'}</div><div class="e3">ERR_1404 · DATA_CORRUPTED</div>
      <div class="e3" style="color:#555;line-height:1.7">骑手信息已隐藏<br>请在【猫眼】中当面核对</div>${o.addr ? `<div class="e3" style="color:#ff6a5a">收货地址已更新：${esc(o.addr)}</div>` : ''}<button class="btn" data-act="openChat">联系骑手</button></div>` + foodTabs('order');
  }
  const cor = o.mode === 'corrupt';
  const X = t => cor ? `<span class="corrupt glitch-txt">${esc(garble(String(t)))}</span>` : esc(t);
  const ST1 = ['已下单', '商家已接单', '骑手已取餐', '配送中', '骑手即将送达', '已送达', '已送达'];
  let big, sub;
  if (o.ch === 1) { big = ST1[o.status]; sub = o.status >= 5 ? '感谢使用饱饱外卖' : '预计 00:41 送达 · 饱饱安心送'; }
  else if (o.ch === 2) { big = '配送中'; sub = '<span style="color:#ff6a5a">已超时 1096 天</span>'; }
  else { big = o.status >= 6 ? '已送达' : '待签收'; sub = '<span style="color:#ff6a5a">已超时 1096 天 · 请在天亮前签收</span>'; }
  const steps = [0, 1, 2, 3, 4].map(i => `<i class="${(o.ch > 1 || i <= o.status) ? 'on' : ''}"></i>`).join('');
  const flash = o.mode === 'flash' ? `<div class="flashbar">⚠ 订单数据正在损坏，请尽快记住关键信息<div class="bar"><i id="fbar"></i></div></div>` : '';
  const refresh = cor && o.refreshLeft ? `<div style="text-align:center;margin:4px 0 8px"><button class="btn pri" data-act="orderRefresh">刷新（剩余 1 次）</button></div>` : '';
  const items = o.items.map(i => `<div class="row2"><span>${X(i.name)} ×${i.qty}</span><span>¥${(i.price * i.qty).toFixed(2)}</span></div>`).join('');
  return head + flash + `<div class="scroll">
    <div class="ost"><div class="big">${big}</div><div class="sub">${sub}</div><div class="steps">${steps}</div></div>${refresh}
    <div class="card rider"><img src="${IMG('avatar')}" style="${cor ? 'filter:contrast(3) brightness(.4) hue-rotate(90deg)' : ''}"><div class="ri"><b>${X('陈默')}</b><span class="wid">工号 ${X(S.workId)}</span><span>★4.97 · 黄色头盔 · 电动车</span></div><button data-act="openChat">联系骑手</button></div>
    <div class="card safe"><div class="sh">🛡 饱饱安心送 · 深夜防冒充</div><div class="code">${X(S.codes[o.ch])}</div><div class="stx">骑手到门口会报出这串<b>核验码</b>。开门前请在【猫眼】中核对<b>姓名 / 工号 / 核验码 / 餐品</b>，全部一致再开门。</div></div>
    <div class="card"><h4>${X(o.shop)}</h4>${items}<div class="row2"><span>送至</span><span style="${o.addr ? 'color:#ff6a5a' : ''}">${X(o.addr || '青禾公寓 14栋 1404')}</span></div><div class="row2"><span>备注</span><span>${X(o.note)}</span></div><div class="row2"><span>下单时间</span><span>${X(o.time)}</span></div><div class="row2"><span>订单号</span><span style="font-size:12px">${X(o.no)}</span></div></div>
  </div>` + foodTabs('order');
}
function foodChat() {
  const delivered = S.order && S.order.ch === 1 && S.order.status >= 5;
  const sub = S.chatTyping ? '<small class="typing">对方正在输入…</small>' : `<small>${delivered ? '订单已送达' : '配送中'}</small>`;
  const msgs = S.chat.map(m => m.k
    ? `<div class="msg r k" data-act="playKnock" data-arg="${m.k}">▶ ${esc(m.text)}</div>`
    : `<div class="msg ${m.from}">${esc(m.text)}</div>`).join('');
  const ch = S.chatChoices
    ? S.chatChoices.map((c, i) => `<button data-act="chatChoice" data-arg="${i}">${esc(c)}</button>`).join('')
    : `<span class="ph">${S.chatTyping ? '……' : '（等待骑手消息）'}</span>`;
  return `<div class="chat-h"><span class="back" data-act="go" data-arg="food/order">‹</span><img src="${IMG('avatar')}"><div><b>陈默 · 骑手</b>${sub}</div></div>
  <div class="scroll" id="chatscroll"><div class="msgs">${msgs || '<div class="msg s">暂无消息</div>'}</div></div><div class="choices">${ch}</div>`;
}

/* 猫眼 */
function camLogHTML() {
  const c = S.cam;
  if (!c.log.length) return `<p class="hint">${c.v ? '' : '门外有人敲门时，可以在这里向他提问，核对身份。'}</p>`;
  return c.log.map(e => e.hint ? `<p class="hint">${esc(e.text)}</p>` : `<p class="${e.me ? 'me' : ''} ${e.bad ? 'bad' : ''}"><span class="w">${e.who}：</span>${esc(e.shown)}</p>`).join('');
}
function updLog() { const l = $('#camlog'); if (l) { l.innerHTML = camLogHTML(); l.scrollTop = l.scrollHeight; } }
VIEWS.cam = () => {
  const c = S.cam, v = c.v;
  const img = v ? v.img : 'corridor_empty';
  const dis = c.waiting && !c.busy ? '' : 'disabled';
  const qs = Q_LIST.map(q => `<button ${dis} class="${c.asked[q.id] ? 'done' : ''}" data-act="camAsk" data-arg="${q.id}">${q.t}</button>`).join('');
  return `<div class="cam-h"><span class="back" data-act="home">‹</span><b>青禾智能猫眼 · 1404</b><span class="live">● LIVE</span></div>
  <div class="feed ${c.shake ? 'shk' : ''}"><img src="${IMG(img)}" class="${v && v.flip ? 'flip' : ''} ${c.fresh ? 'vin' : ''}"><canvas id="noise" width="160" height="120"></canvas><div class="roll"></div><div class="scan"></div><div class="vig"></div>
    <div class="osd tl">CAM-1404 · 广角</div><div class="osd tr"><i class="rec"></i>REC</div><div class="osd bl" id="camts">${camTS()}</div>
    ${v ? '' : '<div class="osd c">— 门外无人 —</div>'}${S.flags.floodDone && /^c3/.test(S.ch) ? `<div class="osd br" style="color:#ff6a5a">观看中 2 · ${esc(REAL.ip || '未知设备')}</div>` : ''}${c.deadline ? '<div class="tbar"><i id="tbar"></i></div>' : ''}</div>
  <div class="camlog" id="camlog">${camLogHTML()}</div>
  <div class="qs">${qs}</div>
  <button class="replay" ${v ? '' : 'disabled'} data-act="camReplay">▶ 回放刚才的敲门声</button>
  <div class="door"><button class="refuse" ${c.waiting ? '' : 'disabled'} data-act="camRefuse">不开门</button><button class="open ${c.waiting ? '' : 'off'}" id="holdopen"><i class="fill"></i><span>按住 开门</span></button></div>`;
};

/* 短信 */
VIEWS.sms = (page, arg) => {
  if (page === 't') {
    const th = S.sms[arg]; th.unread = 0; calcSms();
    return `${backH(esc(th.name), 'sms')}<div class="scroll" id="smsscroll"><div class="msgs">${th.msgs.map(m => `<div class="sms-t">${m.t}</div><div class="sms-b">${esc(m.text)}</div>`).join('')}</div></div>`;
  }
  return `${backH('短信')}<div class="scroll list">${S.smsOrder.map(id => {
    const th = S.sms[id], last = th.msgs[th.msgs.length - 1];
    return `<div class="li" data-act="go" data-arg="sms/t/${id}"><div class="av">${th.av}</div><div class="lt"><b>${esc(th.name)}<span>${last ? last.t : ''}</span></b><p>${esc(last ? last.text : '')}</p></div>${th.unread ? '<i class="dot"></i>' : ''}</div>`;
  }).join('')}</div>`;
};
/* 相册 */
VIEWS.album = (page, arg) => {
  if (page === 'p') {
    const p = S.album.find(x => x.id === arg); if (!p) return backH('相册', 'album');
    p.isNew = false;
    const body = p.broken ? `<div class="broken">照片已损坏<br>IMG_1404.HEIC</div>` : `<img src="${IMG(p.img)}" class="${p.dark ? 'dk' : ''}">`;
    const cap = p.broken ? '拍摄于 01:52 · 拍摄设备：本机（当时相机并未开启）' : p.label;
    return `${backH(p.time, 'album')}<div class="pv">${body}<div class="cap">${esc(cap)}</div></div>`;
  }
  return `${backH('相册')}<div class="scroll"><div class="agrid">${S.album.map(p => `<div class="${p.dark && !p.broken ? 'dark' : ''} ${p.isNew ? 'newp' : ''}" style="background-image:url(${IMG(p.broken ? 'corridor_empty' : p.img)})" data-act="go" data-arg="album/p/${p.id}"></div>`).join('')}</div><div style="text-align:center;color:#555;font-size:12px;padding:20px">${S.album.length} 张照片</div></div>`;
};
/* 浏览器 */
VIEWS.browser = page => {
  const a = NEWS[page];
  if (a) {
    return `${backH('<span style="font-size:13px;color:#999;font-weight:400">news.qinghe.local</span>', 'browser')}<div class="scroll"><div class="art"><h1>${a.title}</h1><div class="src">${a.src}</div>
    ${a.img ? `<figure><img src="${IMG(a.img)}" style="width:100%"><figcaption>${a.cap}</figcaption></figure>` : ''}${a.body.map(p => `<p>${p}</p>`).join('')}
    ${a.cm ? `<div class="cm"><div style="color:#888">网友评论</div>${a.cm.map(c => `<div><b>${c[0]}</b>${c[1]}</div>`).join('')}</div>` : ''}</div></div>`;
  }
  const hot = [
    ['青禾公寓外卖骑手失联三周年', 'go', 'browser/a1', '热'],
    ['饱饱外卖上线深夜防冒充核验', 'go', 'browser/a2', ''],
    ['本周末强降温，注意保暖', 'toast', '网页加载失败', ''],
    ['失眠的人凌晨都在干什么', 'toast', '网页加载失败', ''],
    ['怎么分辨门外的人是不是真的', 'toast', '该内容已被删除', ''],
  ];
  return `${backH('浏览器')}<div class="bsearch">🔍 搜索或输入网址</div><div class="sec">🔥 本地热搜</div>
  <div class="scroll hot list">${hot.map((h, i) => `<div class="li" data-act="${h[1]}" data-arg="${h[2]}"><span class="num ${i < 2 ? 't' : ''}">${i + 1}</span><div class="lt"><b>${h[0]}${h[3] ? '<span style="color:#ff4a3a">热</span>' : ''}</b></div></div>`).join('')}</div>`;
};
/* 便签 */
VIEWS.notes = (page, arg) => {
  if (page === 'n') {
    const n = S.notes.find(x => x.id === arg);
    return `${backH(esc(n.title), 'notes')}<div class="notep ${n.paper ? 'paper hand' : ''}">${esc(n.body)}</div>`;
  }
  return `${backH('便签')}<div class="scroll list">${S.notes.map(n => `<div class="li" data-act="go" data-arg="notes/n/${n.id}"><div class="av" style="background:#3a3216">📝</div><div class="lt"><b>${esc(n.title)}</b><p>${esc(n.body.split('\n').filter(Boolean)[0])}</p></div></div>`).join('')}</div>`;
};
VIEWS.phone = () => `${backH('最近通话')}<div class="scroll list">${S.calls.map(c => `<div class="li"><div class="av">${esc(c.name[0])}</div><div class="lt"><b style="${c.miss ? 'color:#ff453a' : ''}">${esc(c.name)}<span>${c.t}</span></b><p>${c.type}</p></div></div>`).join('')}</div>`;
VIEWS.settings = () => `${backH('设置')}<div class="scroll">
  <div class="card"><div class="row2" data-act="toggleSound" style="cursor:pointer"><span>声音</span><span>${A.on ? '开' : '关'}</span></div>
  <div class="row2" data-act="toggleCalm" style="cursor:pointer"><span>减弱闪烁与震屏</span><span>${S.calm ? '开' : '关'}</span></div></div>
  <div class="card"><div class="row2"><span>本机号码</span><span>尾号 1404</span></div><div class="row2"><span>电池</span><span>${S.battery}%</span></div><div class="row2"><span>位置</span><span>青禾公寓 14栋</span></div></div></div>`;

/* 签收核对 */
VIEWS.sign = () => {
  const q = S.quiz, cur = q.list[q.i];
  const lamps = [0, 1, 2].map(i => `<i class="${i < q.lives ? '' : 'off'}"></i>`).join('');
  const f = q.lives === 3 ? '' : q.lives === 2 ? 'filter:brightness(.6) contrast(1.3) saturate(.5)' : 'filter:brightness(.45) contrast(1.6) saturate(.2)';
  return `<div class="sg-img" style="background-image:url(${IMG(q.lives <= 1 ? 'fake_smile' : 'rider_close')});${f}"><div class="lamps">${lamps}</div></div>
  <div class="sg-q"><div class="qn">签收核对 · ${q.i + 1} / ${q.list.length}　|　“你还记得我吗？”</div><h3>${esc(cur.q)}</h3></div>
  <div class="sg-opts">${cur.opts.map((o, i) => `<div class="op"><button class="a" data-act="answer" data-arg="${i}">${esc(o)}</button>${cur.knocks ? `<button class="pl" data-act="playKnock" data-arg="${cur.knocks[i]}">▶</button>` : ''}</div>`).join('')}</div>`;
};
VIEWS.rate = () => `<div class="app-h">订单已送达</div><div class="scroll">
  <div class="ost"><div class="big" style="color:#35c26b">已送达 ✓</div><div class="sub">订单 #1404 · 阿婆夜粥 · 白粥 ×1<br>配送用时：1096 天 2 小时 27 分</div></div>
  <div class="card rider"><img src="${IMG('avatar')}"><div class="ri"><b>陈默</b><span class="wid">工号 ${S.workId}</span><span>本单已完成 · 骑手已离开</span></div></div>
  <div class="sec" style="text-align:center">给骑手打个分吧</div>
  <div class="stars">${[1, 2, 3, 4, 5].map(n => `<span class="${n <= S.rateStars ? 'on' : ''}" data-act="star" data-arg="${n}">★</span>`).join('')}</div>
  <div class="rate-t">${S.rateStars ? '骑手很好。他叫陈默。' : '<span style="color:#555">点亮星星后自动填写</span>'}</div>
  </div><button class="paybtn" data-act="submitRate" style="${S.rateStars ? '' : 'opacity:.4'}">提交评价</button>`;

/* ---------- 7. 交互 ---------- */
const ACT = {
  home() { if (S.lock || ['lock', 'boot', 'sign', 'rate'].includes(S.view.app)) return; go('home'); },
  open(id) {
    if (id === 'food') {
      if (S.badges.food && S.chat.length) return go('food', 'chat');
      return go(S.order ? 'food/order' : 'food');
    }
    go(id);
  },
  go(p) { go(p); },
  toast(m) { toast(m); },
  lockNotif(i) {
    const n = S.lockNotifs[+i]; if (!n) return;
    if (n.app === 'sms') go('sms', n.thread ? 't' : undefined, n.thread);
    else if (n.app === 'food') go(S.order ? 'food/order' : 'food');
    else go(n.app);
  },
  openChat() {
    if (!S.chat.length && !S.order) return toast('暂无消息');
    go('food', 'chat');
  },
  add(id) {
    if (S.ch !== 'intro') return toast('你还有一笔订单没送到。');
    const shopId = id[0] === 'm' ? 'mlt' : 'fc';
    if (S.shopId && S.shopId !== shopId && Object.keys(S.cart).length) { S.cart = {}; toast('已清空另一家店的购物车'); }
    S.shopId = shopId; S.cart[id] = Math.min(5, (S.cart[id] || 0) + 1); render();
  },
  sub(id) { if (!S.cart[id]) return; S.cart[id]--; if (!S.cart[id]) delete S.cart[id]; render(); },
  checkout() { if (!cartSum().n) return toast('先选点吃的吧'); if (S.ch !== 'intro') return; go('food', 'checkout'); },
  memo(n) { S.note = n; render(); },
  async pay() {
    const { list } = cartSum();
    if (!list.length || S.ch !== 'intro' || S.flags.paying) return;
    S.flags.paying = true;
    modal('', '<div style="text-align:center;padding:16px 0;font-size:16px">⏳ 支付中…</div>', '');
    await delay(1100); A.chime();
    $('#modal .mb').innerHTML = '<div style="text-align:center;padding:16px 0;font-size:18px;color:#35c26b">✓ 支付成功</div>';
    await delay(900); closeModal();
    S.order1 = list.map(i => ({ name: i.name, qty: i.qty, price: i.price }));
    emit('ordered');
  },
  chatChoice(i) { if (S.chatChoices) emit('chatChoice', +i); },
  playKnock(p) { A.knock(p); },
  camAsk(q) { camAsk(q); },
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
  toggleSound() { A.setOn(!A.on); syncSoundBtn(); render(); },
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

/* ---------- 8. 猫眼访客 ---------- */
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
async function camAsk(q) {
  const c = S.cam, v = c.v;
  if (!v || !c.waiting || c.busy) return;
  c.busy = true; c.asked[q] = true;
  document.querySelectorAll('.qs button').forEach(b => { b.disabled = true; });
  c.log.push({ who: '你', text: Q_TEXT[q], shown: Q_TEXT[q], me: true }); updLog(); A.send();
  await delay(450 + rnd(450));
  const tok = c.token;
  await camSay(v.ans[q], v);
  c.busy = false;
  if (c.token !== tok) return;
  document.querySelectorAll('.qs button').forEach(b => { b.disabled = !c.waiting; if (c.asked[b.dataset.arg]) b.classList.add('done'); });
  if (!v.real && Object.keys(c.asked).length >= 3 && !v.agitated) {
    v.agitated = true; await delay(700);
    if (c.token === tok) { A.knock('bang', 1.2); camShake(900); }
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
async function visit(v, opt = {}) {
  const c = S.cam;
  c.v = v; c.log = []; c.asked = {}; c.token++; c.fresh = true; c.shake = false; c.deadline = 0; c.busy = false; c.waiting = false;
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
      r = await race(24000, 'door');
      if (r !== 'timeout') break;
      if (v.real) { A.knock('real'); camSay('您好？还在吗？', v); }
      else { A.knock('bang', 1.3); camShake(1000); camSay(v.impatient || '……开门。', v); }
    }
  }
  c.waiting = false; c.deadline = 0;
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
  S.cam.v = null; S.cam.log.push(hintLine('（脚步声远去了。）')); refreshIf('cam');
}

function itemsSay() { return S.order1.map(i => `${i.name}${i.qty > 1 ? i.qty + '份' : '一份'}`).join('，'); }
function V(kind) {
  const C1 = S.codes[1], C2 = S.codes[2], C3 = S.codes[3], W = S.workId;
  const base = { kind, real: false, knock: 'real', img: 'rider_real', flip: false, voice: 'ok' };
  const T = {
    c1real: { real: true, greet: '您好，饱饱外卖，到了。', hurt: '……是我啊。你再看看？',
      ans: { name: '我是陈默，给您送餐的骑手。', code: `核验码是 ${spaced(C1)}。`, items: `${itemsSay()}，都在这儿了。`, work: `工号 ${spaced(W)}。` } },
    c1fake: { knock: 'even5', voice: 'bad', greet: '您好，饱饱外卖，到了。', refuse: '……开门。',
      ans: { name: '我是陈默，给您送餐的骑手。', code: '核验码是……核验码……核验码是……', items: '你点的……你点的是……开门就知道了。', work: '工号……工……号……' } },
    c2red: { img: 'fake_red', knock: 'even4', voice: 'bad', greet: '外卖。开门。', refuse: '…………',
      ans: { name: '陈默。', code: `核验码 ${spaced(mutateCode(C2))}。`, items: '白粥，一碗。', work: `工号 ${spaced(swapCode(W))}。` } },
    c2shadow: { img: 'corridor_shadow', voice: 'low', greet: '您好……外卖到了。我就在门口。', refuse: '你看不见我吗？我就站在你门口啊。', impatient: '我就在这儿啊。开门。',
      ans: { name: '我是陈默呀。', code: `核验码 ${spaced(C2)}。`, items: '白粥一碗，还热着呢。', work: '工号……工号……你开门，我给你看。' } },
    c2real: { real: true, greet: '是我，陈默。粥到了。', hurt: '……是我。真的是我。',
      ans: { name: '陈默。三年前也是我。', code: `核验码 ${spaced(C2)}。`, items: '阿婆夜粥，白粥一碗。', work: `工号 ${spaced(W)}。` } },
    c3smile: { img: 'fake_smile', greet: '您好，饱饱外卖。请签收。', refuse: '嘻。',
      ans: { name: '陈默。', code: `核验码 ${spaced(C3)}。`, items: '白粥一碗。', work: `工号 ${spaced(W)}。` } },
    c3mirror: { flip: true, greet: '您好，饱饱外卖。请签收。', refuse: '……为什么？我和他，一模一样。',
      ans: { name: '我是陈默。', code: `核验码 ${spaced(rev(C3))}。`, items: '白粥一碗。', work: `工号 ${spaced(W)}。` } },
    c3noface: { img: 'fake_noface', voice: 'bad', greet: '……嗯。嗯嗯……', refuse: '嗯嗯嗯嗯嗯嗯嗯嗯嗯！',
      ans: { name: '嗯嗯……嗯。', code: '嗯……嗯嗯嗯……', items: '……嗯。', work: '嗯嗯嗯嗯嗯嗯嗯。' } },
    c3real: { real: true, greet: '是我，陈默。最后一趟了。', hurt: '……是我。别怕。',
      ans: { name: '陈默。', code: `核验码 ${spaced(C3)}。`, items: '白粥一碗。三年了，还温着。', work: `工号 ${spaced(W)}。` } },
  };
  return Object.assign(base, T[kind]);
}
const DEATH = {
  c1fake: { img: 'jump_rider', title: '你开了门', line: '陈默已经把餐送到了。<br>门外的东西，学会了他的脸。', tip: '提示：真正的陈默敲门是「三短一长」，而且他已经说过自己下楼了。' },
  c2red: { img: 'jump_rider', title: '你开了门', line: '红色的头盔，歪着的脖子。<br>它报出的号码，差了一位。', tip: '提示：核验码和工号，每一位都要对。也看看他戴的头盔。' },
  c2shadow: { img: 'jump_face', title: '你开了门', line: '门外没有人。<br>只有一个影子，和一只伸进门缝的手。', tip: '提示：敲门声对了，不代表门外有人。先看画面。' },
  c3smile: { img: 'jump_face', title: '你开了门', line: '它笑得太开了。', tip: '提示：它已经偷听到了所有数字。看清画面里的那张脸。' },
  c3mirror: { img: 'jump_rider', title: '你开了门', line: '一模一样——<br>只是左右反了。', tip: '提示：它像照镜子一样学他。餐袋在画面哪一侧？核验码是不是倒着念的？' },
  c3noface: { img: 'jump_face', title: '你开了门', line: '它没有脸。<br>它只是想要一张。', tip: '提示：……这个真的需要提示吗？' },
  missed: { img: 'jump_face', title: '你没有开门', line: '陈默在门口站了很久，最后转身走进了楼梯间。<br>走廊的灯灭了。只剩下它。', tip: '提示：名字、工号、核验码、餐品、敲门声全都对得上的，才是他。' },
};

/* ---------- 9. 骑手聊天 ---------- */
const inChat = () => S.view.app === 'food' && S.view.page === 'chat';
function refreshChat() { if (inChat()) render(); }
async function say(text, o = {}) {
  S.chatTyping = true; refreshChat();
  await sleep(o.fast ? 700 : Math.min(2600, 700 + text.length * 65));
  S.chatTyping = false;
  S.chat.push({ from: 'r', text, k: o.k });
  A.msg();
  if (!inChat()) {
    S.badges.food = (S.badges.food || 0) + 1;
    notify({ app: 'food', title: '陈默（骑手）', text: o.k ? '[敲门声] 点击收听' : text, go: 'food/chat' });
    refreshIf('home');
  }
  refreshChat();
  await sleep(o.after ?? 450);
}
async function ask(opts) {
  S.chatChoices = opts; refreshChat();
  let i;
  for (;;) {
    const r = await race(25000, 'chatChoice');
    if (r !== 'timeout') { i = r; break; }
    if (!inChat()) notify({ app: 'food', title: '陈默（骑手）', text: '（在等你回复）', go: 'food/chat' });
  }
  S.chat.push({ from: 'm', text: opts[i] }); S.chatChoices = null; A.send(); refreshChat();
  await sleep(600);
  return i;
}
function setOrder(p) { Object.assign(S.order, p); if (S.view.app === 'food' && (S.view.page === 'order')) render(); }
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
function smsPush(id, text) {
  const th = S.sms[id];
  th.msgs.push({ t: '今天 ' + clockStr(), text }); th.unread++;
  S.smsOrder = [id, ...S.smsOrder.filter(x => x !== id)]; calcSms();
  notify({ app: 'sms', title: th.name, text, go: 'sms', thread: id });
  if (S.view.app === 'sms' && S.view.page === 't' && S.view.arg === id) render(); else { refreshIf('sms'); refreshIf('home'); }
}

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
function receiptFront(n) {
  const o = S.order;
  const rows = o.items.map(i => `<div class="rr"><span>${esc(i.name)} x${i.qty}</span><span>${(i.price * i.qty).toFixed(2)}</span></div>`).join('');
  return `<h3>饱饱外卖</h3><div style="text-align:center">#${n === 1 ? '27' : '1404'} ${esc(o.shop)}</div><div class="dl"></div>
    <div>下单：${o.time}</div><div>送至：青禾公寓14栋1404</div><div>骑手：陈默</div><div class="dl"></div>${rows}<div class="dl"></div>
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
  if (d === DEATH.missed) { A.knock('bang', 1.6); await delay(900); }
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

/* ---------- 11. 章节 ---------- */
const CH = {};
function startChapter(name, retry) {
  abortAll();
  hideOverlay(); closeModal(); $('#banner').classList.remove('on');
  S.lock = false; hb(true);
  S.ch = name;
  const c = S.cam; c.v = null; c.log = []; c.waiting = false; c.deadline = 0; c.token++; c.busy = false;
  A.heart(false); A.ring(false); A.silence(false);
  popsReset(name);
  CH[name](!!retry).catch(e => { if (!(e instanceof Abort)) console.error(e); });
}

CH.intro = async () => {
  S.workId = code4(); S.codes = { 1: code4(), 2: code4(), 3: code4() };
  console.log('%c青禾公寓 1404', 'color:#ff8a00;font-size:16px');
  console.log(`%c如果你在看这里——他的工号是 ${S.workId}。别告诉它。`, 'color:#888');
  S.clock = 13; S.battery = 33; S.objective = '点一份夜宵，然后早点睡';
  S.lockNotifs = []; S.view = { app: 'lock' }; render();
  A.tension(0.05);
  await sleep(1500);
  pushLock({ app: 'sms', thread: 'wuye', title: '青禾物业', text: '【青禾物业】今晚0:00-6:00楼道监控维护，期间猫眼录像可能异常，敬请谅解。', time: '23:58' });
  await sleep(1300);
  pushLock({ app: 'sms', thread: 'wang', title: '房东 王姐', text: '1404的，最近半夜有人冒充外卖员敲门，你一个人住，别乱开门啊', time: '00:05' });
  await sleep(1300);
  pushLock({ app: 'food', title: '饱饱外卖', text: '深夜饿了吗？¥14.04 夜宵券将在 00:30 过期，点一份热乎的吧～', time: '00:12' });
  await waitView(() => S.view.app !== 'lock', 'unlock');
  setObj('打开【饱饱外卖】，点一份夜宵');
  await waitEv('ordered');
  startChapter('c1');
};

CH.c1 = async retry => {
  if (retry) { S.codes[1] = code4(); S.workId = code4(); }
  S.chat = []; S.chatChoices = null; S.chatTyping = false; S.badges.food = 0;
  S.order = { ch: 1, no: '202612080016' + '1404', mode: 'normal', status: 0, shop: SHOPS[S.shopId].name, items: S.order1, note: S.note, time: '2026-12-08 00:16' };
  S.clock = 16; S.battery = 31; S.objective = '等外卖送到（可以和骑手聊几句）';
  A.tension(0.1);
  if (retry) await card('第 一 单', '00:16 · 再来一次');
  go('food', 'order');
  await sleep(500);
  if (!S.flags.safeTip) {
    S.flags.safeTip = true;
    await modal('🛡 饱饱安心送 · 深夜防冒充', '凌晨订单已开启防冒充核验。<br>骑手到门口时，请在【猫眼】App 里向他<b>提问</b>，核对：<br>· 骑手<b>姓名</b>、<b>工号</b><br>· 订单<b>核验码</b>、你点的<b>餐品</b><br>全部一致再开门。<br><br><span style="color:#888">深夜网络不稳定，订单信息可能随时无法查看，<b style="color:#ff8c80">请提前记住</b>。</span>', '记住了');
  }
  await sleep(4000); setOrder({ status: 1 });
  await sleep(4000); setOrder({ status: 2 });
  await say('您好，我是饱饱骑手陈默，餐已经取到了，马上给您送过去。');
  let c = await ask(['好的，辛苦了', '大概多久到？']);
  await say(c ? '二十分钟左右。这么晚还没睡啊。' : '不辛苦。这么晚还没睡啊。');
  c = await ask(['饿醒了', '睡不着']);
  await say(c ? '……我也是。' : '那等着，热乎的。');
  setOrder({ status: 3 }); S.clock = Math.max(S.clock, 27);
  await sleep(7000);
  await say('你们青禾公寓……是14楼对吧？');
  await ask(['对，1404']);
  await say('……好。');
  await sleep(1500);
  await say('电梯停在14楼一直不动，我走楼梯上来。');
  await say('到了我会敲门。三短一长，像这样——');
  await say('咚 咚 咚 —— 咚（点我收听）', { k: 'real' });
  c = await ask(['记住了', '为什么要这样敲？']);
  if (c) { await say('这样你就知道是我。'); await say('这栋楼里，敲门的……不一定都是我。'); }
  else await say('嗯。别人敲的，不算。');
  setOrder({ status: 4 }); setObj('等骑手敲门');
  await sleep(10000);
  S.clock = Math.max(S.clock, 39);
  setOrder({ mode: 'error' }); A.glitch();
  notify({ app: 'food', title: '饱饱外卖', text: '网络异常：订单信息暂时无法加载（ERR_1404）', go: 'food/order' });
  await sleep(2500);
  setObj('有人敲门。去【猫眼】看看是谁');
  A.tension(0.3);
  const r = await doorCheck(V('c1real'));
  if (r !== 'ok') await die(DEATH.missed);
  A.door(); S.cam.v = null; S.cam.log = []; refreshIf('cam');
  await scene('rider_close', [
    '门开了一条缝。湿冷的风灌进来。',
    '陈默站在门口，雨衣还在往下滴水。',
    '他把袋子递给你。指尖碰到你的手——冰凉。',
    '他回头看了一眼走廊尽头，压低声音：',
    '「今晚，别再给任何人开门。」',
    '门关上了。袋子里，除了餐，还有一张小票。',
  ]);
  setOrder({ status: 5 });
  S.chat.push({ from: 's', text: '—— 订单已送达 ——' });
  const back1 = '它会学我的样子，\n学我的声音。\n\n可它学不全。\n\n—— 陈';
  await receipt(receiptFront(1), back1);
  addNote('小票背面', back1);
  S.objective = '吃完，早点睡'; S.clock = Math.max(S.clock, 43); A.tension(0.15);
  go('home');
  await sleep(8000);
  /* 剧情固定的第二次敲门 */
  A.tension(0.5);
  const vf = V('c1fake');
  const pv = visit(vf);
  (async () => { await sleep(5000); await say('我已经下楼了。', { fast: true }); await say('门口那个，不是我。', { fast: true }); })().catch(() => {});
  const r2 = await pv;
  if (r2 === 'open') await die(DEATH.c1fake);
  await camSay('……开门。', vf);
  A.knock('bang', 1.6); camShake(1600); await sleep(1700);
  await camSay('开门。开门。开门。开门。', vf);
  A.knock('bang', 2); camShake(1600); await sleep(1800);
  S.cam.v = null; S.cam.log.push(hintLine('（敲门声停了。）')); refreshIf('cam');
  A.silence(true);
  await sleep(2800);
  await jumpscare('jump_face');
  await card('第 二 单', '01:44');
  startChapter('c2');
};

CH.c2 = async retry => {
  S.codes[2] = code4();
  S.chat = [{ from: 's', text: '—— 新订单 #1404 · 阿婆夜粥 ——' }]; S.chatChoices = null; S.chatTyping = false; S.badges.food = 0;
  S.order = { ch: 2, no: '2023120803331404', mode: 'pending', status: 3, shop: '阿婆夜粥', items: [{ name: '白粥', qty: 1, price: 0 }], note: '放门口，别敲门。', time: '2023-12-08 03:33' };
  S.clock = 104; S.battery = 21; A.tension(0.25);
  S.objective = '查看那笔不是你下的订单';
  if (retry) { await card('第 二 单', '01:44 · 再来一次'); go('home'); }
  else {
    S.view = { app: 'boot' }; render(); await sleep(2800);
    if (!S.flags.c2sms) {
      S.flags.c2sms = true;
      WANG2.forEach((t, i) => S.sms.wang.msgs.push({ t: `今天 01:${40 + Math.floor(i / 2)}`, text: t }));
      S.sms.wang.unread += WANG2.length; S.smsOrder = ['wang', ...S.smsOrder.filter(x => x !== 'wang')]; calcSms();
    }
    S.lockNotifs = [
      { app: 'food', title: '饱饱外卖', text: '您预订的订单 #1404 已开始配送：阿婆夜粥 · 白粥 ×1', time: '01:44' },
      { app: 'sms', thread: 'wang', title: '房东 王姐', text: '睡了没？跟你说个事，你别害怕……', time: '01:41' },
    ];
    S.view = { app: 'lock' }; render(); A.ding(); vib(100);
    await waitView(() => S.view.app !== 'lock', 'unlock');
  }
  await waitView(() => S.view.app === 'food' && S.view.page === 'order', 'orderViewed');
  await flashOrder(8000, true);
  await sleep(1500);
  setObj('和骑手聊聊');
  await say('又是这一单。');
  await say('三年了。每年的今晚，它都会被重新派出来。');
  await ask(['你是谁？', '你是……陈默？']);
  await say('我是陈默。来送粥的。');
  await say('三年前的今晚，这碗粥，我也送到了你门口。');
  await say('备注写着“别敲门”。我就没敲，一直站着等。');
  await say('等着等着，楼道的灯灭了。');
  await ask(['然后呢？']);
  await say('然后……我就一直在这栋楼里，送这一单。');
  if (!S.flags.bedDone) {
    await sleep(1500);
    if (!S.album.find(x => x.id === 'bed')) S.album.unshift({ id: 'bed', img: 'jump_bed', label: '', time: '今天 01:52', dark: true, isNew: true });
    S.badges.album = 1; refreshIf('home'); refreshIf('album');
    notify({ app: 'album', title: '相册', text: '新增 1 张照片 · 拍摄于 01:52 · 拍摄设备：本机', go: 'album' });
    await sleep(1200);
    await say('你先去看看相册。');
    await say('它刚刚……拍了点东西。');
    setObj('打开相册里那张新照片');
    await waitView(() => S.view.app === 'album' && S.view.page === 'p' && S.view.arg === 'bed', 'photoOpen');
    A.silence(true);
    await sleep(1000);
    await jumpscare('jump_bed');
    S.flags.bedDone = true;
    const ph = S.album.find(x => x.id === 'bed'); if (ph) { ph.broken = true; ph.isNew = false; }
    refreshIf('album');
    await say('别怕。');
    await say('那是它想让你看到的。它想让你慌，想让你跑出门。');
    await say('它进不来。除非你自己开门。');
  }
  if (!S.flags.c2login) {
    S.flags.c2login = true;
    await sleep(1500);
    smsPush('wuye', loginAlert());
    await sleep(3500);
    await say('……刚才那条短信，你看到了吗？');
    await say('它在找的，不只是1404。');
  }
  setObj('等陈默敲门。只给真正的他开门');
  await say('我在上楼了。我还是会三短一长地敲。');
  await say('但是……它也在听。');
  await ask(['那我怎么认出你？']);
  await say('看我。问我。');
  await say('它学不全。');
  await say('我的工号，你还记得吧？');
  const c = await ask(['记得', '……好像不太记得']);
  await say(c ? '……那就多问几句。别急着开门。' : '那就好。');
  A.tension(0.45);
  await sleep(6000);
  S.clock = Math.max(S.clock, 133);
  let v = V('c2red'), r = await doorCheck(v);
  if (r === 'dead') await die(DEATH.c2red);
  await fakeLeave(v, r);
  await say('刚才那个，不是我。', { fast: true });
  await sleep(6000);
  await say('我到14楼了。', { fast: true });
  await sleep(3000);
  S.clock = Math.max(S.clock, 141);
  v = V('c2shadow'); r = await doorCheck(v);
  if (r === 'dead') await die(DEATH.c2shadow);
  await fakeLeave(v, r);
  await say('……那个是影子。', { fast: true });
  await say('它学会我敲门了。', { fast: true });
  await sleep(7000);
  S.clock = Math.max(S.clock, 150);
  v = V('c2real'); r = await doorCheck(v);
  if (r !== 'ok') await die(DEATH.missed);
  A.door(); S.cam.v = null; S.cam.log = []; refreshIf('cam'); A.tension(0.2);
  await scene('rider_close', [
    '门开了。',
    '陈默站在门口，雨衣还在滴水。他好像比刚才更淡了一点。',
    '他把粥递给你。碗是温的。',
    '「刚才那两个，你都没开门。」他像是松了一口气。',
    '「最后一次，它会变得更像我。」',
    '「它学我，像照镜子一样。」',
    '「记住你在猫眼里看到的我。」',
    '门关上了。粥的袋子上，贴着一张便签。',
  ]);
  setOrder({ status: 5, mode: 'error' });
  S.chat.push({ from: 's', text: '—— 订单 #1404 状态：待签收 ——' });
  const back2 = '它学会了敲门，\n也偷听了数字。\n\n最后，看清我在画面里的样子。\n它会弄反。\n\n—— 陈';
  await receipt(receiptFront(2), back2);
  addNote('袋子上的便签', back2);
  await card('第 三 单', '03:33');
  startChapter('c3');
};

CH.c3 = async retry => {
  S.codes[3] = code4();
  S.chat = [{ from: 's', text: '—— 订单 #1404 · 待签收 ——' }]; S.chatChoices = null; S.chatTyping = false; S.badges.food = 0;
  S.order = { ch: 3, no: '2023120803331404', mode: 'pending', status: 5, shop: '阿婆夜粥', items: [{ name: '白粥', qty: 1, price: 0 }], note: '放门口，别敲门。', time: '2023-12-08 03:33' };
  S.clock = 213; S.battery = 9; A.tension(0.35);
  S.objective = '查看订单 #1404';
  if (retry) await card('第 三 单', '03:33 · 再来一次');
  go('home');
  await sleep(1500);
  notify({ app: 'food', title: '饱饱外卖', text: '订单 #1404 状态更新：待签收（已超时 1096 天）', go: 'food/order' });
  if (!S.flags.c3sms) {
    S.flags.c3sms = true;
    await sleep(2500);
    smsPush('unknown', `你那边现在是 ${realHHMM()} 吧。`);
    await sleep(2200);
    smsPush('unknown', '我这边，一直是 03:47。');
  }
  await waitView(() => S.view.app === 'food' && S.view.page === 'order', 'orderViewed');
  await flashOrder(7000, false);
  await sleep(1200);
  setObj('和骑手聊聊');
  await say('最后一趟了。');
  await say('天亮之前，这一单必须有人签收。');
  await say('签收的时候要核对。你得……记得我。');
  await ask(['我记得你。', '核对什么？']);
  await say('那天晚上，没有人记得我来过。');
  await say('它会一次来好几个。都长得像我，都会敲对门。');
  await say('这次的核验码，别告诉它。');
  if (!S.flags.floodDone) {
    await sleep(2500);
    setOrder({ addr: newAddr() });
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
  } else if (!S.order.addr) S.order.addr = newAddr();
  setObj('天亮前，只给真正的陈默开门');
  A.tension(0.6);
  const seq = ['c3smile', 'c3mirror', 'c3noface', 'c3real'];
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
    const r = await doorCheck(v, { timeout: v.real ? 30000 : 22000 });
    if (r === 'dead') await die(DEATH[seq[i]]);
    if (r === 'missed') await die(DEATH.missed);
    if (r === 'ok') break;
    await fakeLeave(v, r);
  }
  A.door(); S.cam.v = null; S.cam.log = []; refreshIf('cam'); A.tension(0.3);
  await scene('rider_close', [
    '门开了。',
    '陈默站在门口。这一次，他没有把袋子递给你。',
    '「订单 #1404。」',
    '「签收之前，要核对一下——」',
    '「你还记得我吗？」',
  ]);
  startChapter('c3sign');
};

function uniq4(right, gen) { const s = new Set([right]); let g = 0; while (s.size < 4 && g++ < 80) s.add(gen()); return [...s]; }
function itemOpts() {
  const fmt = arr => arr.join('、');
  const cur = S.order1.map(i => i.name + (i.qty > 1 ? ` ×${i.qty}` : ''));
  const names = S.order1.map(i => i.name);
  const others = SHOPS[S.shopId].items.map(i => i.name).filter(n => !names.includes(n));
  const otherShop = SHOPS[S.shopId === 'mlt' ? 'fc' : 'mlt'].items.map(i => i.name);
  return uniq4(fmt(cur), () => {
    let arr = cur.slice(); const m = rnd(3);
    if (m === 0 && others.length) arr[rnd(arr.length)] = pick(others);
    else if (m === 1) { if (arr.length > 1) arr.splice(rnd(arr.length), 1); else arr.push(pick(others.length ? others : otherShop)); }
    else arr = shuffle(otherShop).slice(0, Math.max(1, Math.min(3, arr.length)));
    return fmt(arr);
  });
}
function buildQuiz() {
  const W = S.workId;
  const raw = [
    { q: '他叫什么名字？', opts: ['陈默', '陈墨', '程默', '陈漠'] },
    { q: '他的工号是？', opts: uniq4(W, () => (Math.random() < 0.5 ? swapCode(W) : mutateCode(W))) },
    { q: '他敲门的节奏是？（可以点 ▶ 试听）', opts: ['三短一长', '四下均匀', '一长三短', '两短两短'], knocks: ['real', 'even4', 'longfirst', 'twotwo'] },
    { q: '在猫眼画面里，他的餐袋在哪一侧？', opts: ['画面左侧', '画面右侧'] },
    { q: '你今晚第一单点了什么？', opts: itemOpts() },
    { q: '三年前那张旧订单，备注写着？', opts: ['放门口，别敲门', '敲门，别放门口', '放门口，记得敲门', '别开门'] },
  ];
  const list = raw.map(x => {
    const idx = shuffle(x.opts.map((_, i) => i));
    return { q: x.q, opts: idx.map(i => x.opts[i]), knocks: x.knocks ? idx.map(i => x.knocks[i]) : null, a: idx.indexOf(0) };
  });
  return { list, i: 0, lives: 3, busy: false };
}
async function answer(i) {
  const q = S.quiz; if (!q || q.busy) return;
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
  S.clock = 245; S.quiz = buildQuiz(); A.tension(0.2);
  if (retry) await card('签 收', '04:05 · 再试一次');
  S.objective = '签收';
  go('sign'); A.heart(true);
  const res = await waitEv('quizEnd');
  A.heart(false);
  if (res === 'fail') {
    A.silence(true);
    await sleep(700);
    await jumpscare('jump_face');
    popsBad();
    S.lock = true; hb(false);
    showOverlay('badend', `<div class="bi" style="background-image:url(${IMG('ending_bad')})"></div><div class="bt"><h2>坏结局 · 未签收</h2><p>你没能记住他。<br>门开着。楼道里站满了穿黄色雨衣的人。<br>他们都在等一个人签收。<br>现在，轮到你在门口等了。</p><p style="color:#ff6a5a;font-family:Consolas,monospace;font-size:13px;margin-top:10px">下一单送至：${esc(addrShort())}<br>你那边：${realDT()}</p><button data-act="retry">再试一次签收</button><button data-act="restartAll">从头开始</button></div>`);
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
    '「三年了，终于有人记得我来过。」',
    '你眨了一下眼。',
    '门口只剩下一碗温热的白粥，和一顶黄色的头盔。',
    '06:00。天亮了。',
  ]);
  S.chat.push({ from: 'r', text: '粥趁热吃。' }, { from: 'r', text: '谢谢你记得我。' }, { from: 's', text: '—— 骑手已离开 ——' });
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
  showOverlay('ending', `<div class="sub">THE END</div><h1>备注：别开门</h1><div class="sub">—— 订单 #1404 已完成 ——</div>
    <div class="stat">游玩时长 <b>${m} 分 ${pad(s)} 秒</b><br>被吓到 <b>${S.stats.scares}</b> 次<br>开错门 <b>${S.stats.wrong}</b> 次<br>签收核对答错 <b>${S.stats.quizWrong}</b> 题</div>
    <div style="font-size:13px;color:#aaa;line-height:1.9;margin-bottom:10px">你那边现在是 <b style="color:#ffcf7a;font-weight:400">${realDT()}</b>${hasPlace() ? '，' + esc(place(true)) : ''}。<br>天亮了吗？</div><div style="font-size:13px;color:#777;line-height:1.9">他敲门总是三短一长，怕吓着人家。<br>谢谢你记得他。</div>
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
  await jumpscare('jump_face');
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
const PRELOAD = ['rider_real', 'corridor_empty', 'corridor_shadow', 'fake_smile', 'fake_noface', 'fake_red', 'rider_close', 'jump_face', 'jump_rider', 'jump_bed', 'food_malatang', 'food_chicken', 'food_congee', 'news', 'ending_good', 'ending_bad', 'avatar', 'title'];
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
$('#btn-start').onclick = () => {
  A.init(); preload();
  S.calm = $('#opt-calm').checked;
  REAL.allowed = $('#opt-ip').checked;
  probeReal().catch(() => {});
  if ($('#opt-notify').checked) askNotify();
  S.stats.start = Date.now();
  $('#title').classList.add('hide');
  if (DEBUG && CH[DEBUG]) {
    S.shopId = 'mlt'; S.order1 = [{ name: '招牌麻辣烫', qty: 1, price: 22 }, { name: '红糖冰粉', qty: 1, price: 8 }];
    S.workId = code4(); S.codes = { 1: code4(), 2: code4(), 3: code4() };
    S.flags.safeTip = true;
    startChapter(DEBUG);
  } else startChapter('intro');
};
