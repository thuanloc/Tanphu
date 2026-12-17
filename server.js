'use strict';
/**
 * Hồng Lĩnh – máy chủ web
 * Express + lưu trữ JSON (data/db.json) + file tải lên (data/uploads).
 */
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 200);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* Cơ sở dữ liệu JSON đơn giản                                         */
/* ------------------------------------------------------------------ */
let db;
function emptyDb() {
  return { seq: 1, users: {}, sessions: {}, posts: [], comments: [], notifications: [] };
}
function loadDb() {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    db = emptyDb();
    seed();
    saveDbNow();
  }
}
function saveDbNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
let saveTimer = null;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveDbNow, 200);
}
const nextId = () => db.seq++;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}
function checkPassword(user, password) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}

function createUser(username, name, password, extra = {}) {
  const { salt, hash } = hashPassword(password);
  db.users[username] = {
    username, name, bio: '', avatar: '', salt, hash,
    following: [], createdAt: Date.now(), ...extra,
  };
  return db.users[username];
}

function seed() {
  createUser('aihand', 'Ái Hân', process.env.SEED_PASSWORD || '123456', {
    avatar: '/assets/sample.jpg',
    bio: 'Yêu quê hương Hồng Lĩnh 🌄',
  });
  db.posts.push({
    id: nextId(),
    author: 'aihand',
    type: 'image',
    media: '/assets/sample.jpg',
    caption: 'Góc nhìn của tôi',
    music: 'Góc nhìn của tôi - @aihand',
    createdAt: Date.now() - 1000,
    // Số liệu nền để hiển thị giống thiết kế mẫu
    base: { likes: 4500, comments: 15, saves: 320, shares: 27 },
    likedBy: [], savedBy: [], shares: 0, views: 0,
  });
}

loadDb();
// Thêm video mẫu cho dữ liệu cũ (một lần)
if (!db.seedVideo) {
  db.seedVideo = true;
  if (db.users.aihand)
    db.posts.push({
      id: nextId(), author: 'aihand', type: 'video', media: '/assets/sample.mp4', cover: '/assets/sample.jpg',
      caption: 'Hồng Lĩnh mùa hoa loa kèn #honglinh', music: 'Sông La êm đềm - Nhạc Hồng Lĩnh', createdAt: Date.now(),
      audio: '/assets/music/song-la-em-dem.mp3',
      visibility: 'public', allowComments: true,
      base: { likes: 1200, comments: 8, saves: 96, shares: 12 }, likedBy: [], savedBy: [], shares: 0, views: 0,
    });
  saveDbNow();
}
// Gắn nhạc nền cho bài mẫu (một lần)
if (!db.seedMusic) {
  db.seedMusic = true;
  db.posts.forEach((p) => {
    if (p.author !== 'aihand' || p.audio) return;
    if (p.media === '/assets/sample.jpg') {
      p.audio = '/assets/music/binh-minh-hong-linh.mp3';
      p.music = 'Bình minh Hồng Lĩnh - Nhạc Hồng Lĩnh';
    } else if (p.media === '/assets/sample.mp4') {
      p.audio = '/assets/music/song-la-em-dem.mp3';
      p.music = 'Sông La êm đềm - Nhạc Hồng Lĩnh';
    }
  });
  saveDbNow();
}

/* ------------------------------------------------------------------ */
/* Tiện ích                                                            */
/* ------------------------------------------------------------------ */
const USERNAME_RE = /^[a-z0-9._]{3,24}$/;

function publicUser(u, me) {
  if (!u) return null;
  const followers = Object.values(db.users).filter((x) => x.following.includes(u.username)).length;
  const likes = db.posts
    .filter((p) => p.author === u.username)
    .reduce((s, p) => s + p.base.likes + p.likedBy.length, 0);
  return {
    username: u.username,
    name: u.name,
    bio: u.bio,
    avatar: u.avatar,
    followingCount: u.following.length,
    followers,
    likes,
    posts: db.posts.filter((p) => p.author === u.username).length,
    followed: me ? me.following.includes(u.username) : false,
    followsYou: me ? u.following.includes(me.username) : false,
    isMe: me ? me.username === u.username : false,
  };
}

function postView(p, me) {
  const a = db.users[p.author];
  const commentCount = db.comments.filter((c) => c.postId === p.id).length;
  return {
    id: p.id,
    type: p.type,
    media: p.media,
    caption: p.caption,
    music: p.music,
    cover: p.cover || '',
    audio: p.audio || '',
    text: p.text || '',
    bg: p.bg || 0,
    visibility: p.visibility || 'public',
    allowComments: p.allowComments !== false,
    createdAt: p.createdAt,
    author: a
      ? { username: a.username, name: a.name, avatar: a.avatar, followed: me ? me.following.includes(a.username) : false }
      : { username: p.author, name: p.author, avatar: '' },
    likes: p.base.likes + p.likedBy.length,
    comments: p.base.comments + commentCount,
    saves: p.base.saves + p.savedBy.length,
    shares: p.base.shares + p.shares,
    liked: me ? p.likedBy.includes(me.username) : false,
    saved: me ? p.savedBy.includes(me.username) : false,
    isMine: me ? me.username === p.author : false,
  };
}

function notify(to, from, type, postId, text = '') {
  if (!to || to === from) return;
  db.notifications.push({ id: nextId(), to, from, type, postId, text, createdAt: Date.now(), read: false });
  if (db.notifications.length > 5000) db.notifications.splice(0, db.notifications.length - 5000);
}

const findPost = (id) => db.posts.find((p) => p.id === Number(id));

// Ai được xem bài: public = mọi người, friends = bạn bè (follow nhau), private = chỉ mình tôi
function canSee(p, me) {
  const v = p.visibility || 'public';
  if (v === 'public') return true;
  if (!me) return false;
  if (me.username === p.author) return true;
  if (v === 'friends') {
    const a = db.users[p.author];
    return !!a && a.following.includes(me.username) && me.following.includes(p.author);
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Ứng dụng                                                            */
/* ------------------------------------------------------------------ */
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Xác thực bằng token Bearer
app.use((req, _res, next) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const s = m && db.sessions[m[1]];
  req.me = s ? db.users[s.username] : null;
  req.token = m ? m[1] : null;
  next();
});
const requireAuth = (req, res, next) =>
  req.me ? next() : res.status(401).json({ error: 'Bạn cần đăng nhập' });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = (path.extname(file.originalname) || '').toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6);
      cb(null, crypto.randomBytes(12).toString('hex') + ext);
    },
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^(image|video|audio)\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('Chỉ hỗ trợ hình ảnh, video hoặc nhạc'));
  },
});

function newSession(res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { username: user.username, createdAt: Date.now() };
  saveDb();
  res.json({ token, me: publicUser(user, user) });
}

/* --- Tài khoản --- */
app.post('/api/register', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase().replace(/^@/, '');
  const name = String(req.body.name || '').trim().slice(0, 40) || username;
  const password = String(req.body.password || '');
  if (!USERNAME_RE.test(username))
    return res.status(400).json({ error: 'Tên đăng nhập 3–24 ký tự: chữ thường, số, dấu chấm, gạch dưới' });
  if (password.length < 6) return res.status(400).json({ error: 'Mật khẩu tối thiểu 6 ký tự' });
  if (db.users[username]) return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
  newSession(res, createUser(username, name, password));
});

app.post('/api/login', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase().replace(/^@/, '');
  const u = db.users[username];
  if (!u || !checkPassword(u, String(req.body.password || '')))
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu' });
  newSession(res, u);
});

app.post('/api/logout', (req, res) => {
  if (req.token) delete db.sessions[req.token];
  saveDb();
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => res.json(publicUser(req.me, req.me)));

app.post('/api/me', requireAuth, upload.single('avatar'), (req, res) => {
  const u = req.me;
  if (req.body.name !== undefined) u.name = String(req.body.name).trim().slice(0, 40) || u.username;
  if (req.body.bio !== undefined) u.bio = String(req.body.bio).trim().slice(0, 160);
  if (req.file) {
    if (!req.file.mimetype.startsWith('image/')) return res.status(400).json({ error: 'Ảnh đại diện phải là hình ảnh' });
    u.avatar = '/uploads/' + req.file.filename;
  }
  saveDb();
  res.json(publicUser(u, u));
});

/* --- Bài đăng --- */
app.get('/api/feed', (req, res) => {
  const tab = req.query.tab === 'following' ? 'following' : 'foryou';
  let list = db.posts.filter((p) => canSee(p, req.me)).sort((a, b) => b.createdAt - a.createdAt);
  if (tab === 'following') {
    if (!req.me) return res.json({ posts: [], needLogin: true });
    list = list.filter((p) => req.me.following.includes(p.author));
  }
  res.json({ posts: list.map((p) => postView(p, req.me)) });
});

app.get('/api/posts/:id', (req, res) => {
  const p = findPost(req.params.id);
  if (!p || !canSee(p, req.me)) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
  res.json(postView(p, req.me));
});

const postUpload = upload.fields([{ name: 'media', maxCount: 1 }, { name: 'cover', maxCount: 1 }, { name: 'audio', maxCount: 1 }]);
// Thư viện nhạc có sẵn (public/assets/music)
const TRACKS = ['binh-minh-hong-linh', 'song-la-em-dem', 'gio-nui', 'hoa-loa-ken', 'nhip-que'];
function pickAudio(req) {
  const af = req.files && req.files.audio && req.files.audio[0];
  if (af && af.mimetype.startsWith('audio/')) return '/uploads/' + af.filename;
  const t = String(req.body.track || '');
  return TRACKS.includes(t) ? `/assets/music/${t}.mp3` : '';
}
app.post('/api/posts', requireAuth, postUpload, (req, res) => {
  const file = req.files && req.files.media && req.files.media[0];
  const cover = req.files && req.files.cover && req.files.cover[0];
  const isText = req.body.type === 'text';
  const text = String(req.body.text || '').trim().slice(0, 500);
  if (isText && !text) return res.status(400).json({ error: 'Vui lòng nhập nội dung' });
  if (!isText && !file) return res.status(400).json({ error: 'Vui lòng chọn hình ảnh hoặc video' });
  const vis = ['public', 'friends', 'private'].includes(req.body.visibility) ? req.body.visibility : 'public';
  const p = {
    id: nextId(),
    author: req.me.username,
    type: isText ? 'text' : file.mimetype.startsWith('video/') ? 'video' : 'image',
    media: isText ? '' : '/uploads/' + file.filename,
    text: isText ? text : '',
    bg: isText ? Math.max(0, Math.min(6, parseInt(req.body.bg, 10) || 0)) : 0,
    cover: !isText && cover && cover.mimetype.startsWith('image/') ? '/uploads/' + cover.filename : '',
    visibility: vis,
    allowComments: req.body.allowComments !== '0',
    caption: String(req.body.caption || '').trim().slice(0, 300),
    music: String(req.body.music || '').trim().slice(0, 80) || `Âm thanh gốc - @${req.me.username}`,
    audio: pickAudio(req),
    createdAt: Date.now(),
    base: { likes: 0, comments: 0, saves: 0, shares: 0 },
    likedBy: [], savedBy: [], shares: 0, views: 0,
  };
  db.posts.push(p);
  saveDb();
  res.json(postView(p, req.me));
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const p = findPost(req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
  if (p.author !== req.me.username) return res.status(403).json({ error: 'Không có quyền' });
  db.posts = db.posts.filter((x) => x !== p);
  db.comments = db.comments.filter((c) => c.postId !== p.id);
  [p.media, p.cover, p.audio].forEach((m) => {
    if (m && m.startsWith('/uploads/')) fs.unlink(path.join(UPLOAD_DIR, path.basename(m)), () => {});
  });
  saveDb();
  res.json({ ok: true });
});

function toggle(field, notifyType) {
  return (req, res) => {
    const p = findPost(req.params.id);
    if (!p || !canSee(p, req.me)) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
    const arr = p[field];
    const i = arr.indexOf(req.me.username);
    if (i >= 0) arr.splice(i, 1);
    else {
      arr.push(req.me.username);
      if (notifyType) notify(p.author, req.me.username, notifyType, p.id);
    }
    saveDb();
    res.json(postView(p, req.me));
  };
}
app.post('/api/posts/:id/like', requireAuth, toggle('likedBy', 'like'));
app.post('/api/posts/:id/save', requireAuth, toggle('savedBy', 'save'));

app.post('/api/posts/:id/share', (req, res) => {
  const p = findPost(req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
  p.shares++;
  if (req.me) notify(p.author, req.me.username, 'share', p.id);
  saveDb();
  res.json(postView(p, req.me));
});

app.get('/api/posts/:id/comments', (req, res) => {
  const id = Number(req.params.id);
  const list = db.comments
    .filter((c) => c.postId === id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((c) => {
      const u = db.users[c.author];
      return { ...c, author: { username: c.author, name: u ? u.name : c.author, avatar: u ? u.avatar : '' } };
    });
  res.json({ comments: list });
});

app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
  const p = findPost(req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
  if (!canSee(p, req.me)) return res.status(404).json({ error: 'Không tìm thấy bài đăng' });
  if (p.allowComments === false && p.author !== req.me.username)
    return res.status(403).json({ error: 'Tác giả đã tắt bình luận' });
  const text = String(req.body.text || '').trim().slice(0, 500);
  if (!text) return res.status(400).json({ error: 'Bình luận trống' });
  const c = { id: nextId(), postId: p.id, author: req.me.username, text, createdAt: Date.now() };
  db.comments.push(c);
  notify(p.author, req.me.username, 'comment', p.id, text);
  saveDb();
  res.json({ comment: { ...c, author: { username: req.me.username, name: req.me.name, avatar: req.me.avatar } }, post: postView(p, req.me) });
});

/* --- Người dùng --- */
app.get('/api/users', (req, res) => {
  const all = Object.values(db.users).filter((u) => !req.me || u.username !== req.me.username);
  res.json({ users: all.map((u) => publicUser(u, req.me)) });
});

app.get('/api/users/:username', (req, res) => {
  const u = db.users[req.params.username];
  if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
  const posts = db.posts
    .filter((p) => p.author === u.username && canSee(p, req.me))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((p) => postView(p, req.me));
  const saved =
    req.me && req.me.username === u.username
      ? db.posts.filter((p) => p.savedBy.includes(u.username) && canSee(p, req.me)).map((p) => postView(p, req.me))
      : [];
  const liked =
    req.me && req.me.username === u.username
      ? db.posts.filter((p) => p.likedBy.includes(u.username) && canSee(p, req.me)).map((p) => postView(p, req.me))
      : [];
  res.json({ user: publicUser(u, req.me), posts, saved, liked });
});

app.post('/api/users/:username/follow', requireAuth, (req, res) => {
  const u = db.users[req.params.username];
  if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
  if (u.username === req.me.username) return res.status(400).json({ error: 'Không thể tự follow' });
  const i = req.me.following.indexOf(u.username);
  if (i >= 0) req.me.following.splice(i, 1);
  else {
    req.me.following.push(u.username);
    notify(u.username, req.me.username, 'follow');
  }
  saveDb();
  res.json(publicUser(u, req.me));
});

/* --- Tìm kiếm --- */
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ users: [], posts: [] });
  const users = Object.values(db.users)
    .filter((u) => u.username.includes(q) || u.name.toLowerCase().includes(q))
    .slice(0, 20)
    .map((u) => publicUser(u, req.me));
  const posts = db.posts
    .filter((p) => canSee(p, req.me) && (p.caption + ' ' + (p.text || '') + ' ' + p.music + ' ' + p.author).toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30)
    .map((p) => postView(p, req.me));
  res.json({ users, posts });
});

/* --- Hộp thư --- */
app.get('/api/inbox', requireAuth, (req, res) => {
  const list = db.notifications
    .filter((n) => n.to === req.me.username)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 100)
    .map((n) => {
      const u = db.users[n.from];
      const p = n.postId ? findPost(n.postId) : null;
      return {
        ...n,
        from: { username: n.from, name: u ? u.name : n.from, avatar: u ? u.avatar : '' },
        post: p ? { id: p.id, type: p.type, media: p.media, cover: p.cover || '', text: p.text || '', bg: p.bg || 0 } : null,
      };
    });
  res.json({ notifications: list, unread: list.filter((n) => !n.read).length });
});

app.get('/api/inbox/unread', (req, res) => {
  if (!req.me) return res.json({ unread: 0 });
  res.json({ unread: db.notifications.filter((n) => n.to === req.me.username && !n.read).length });
});

app.post('/api/inbox/read', requireAuth, (req, res) => {
  db.notifications.forEach((n) => { if (n.to === req.me.username) n.read = true; });
  saveDb();
  res.json({ ok: true });
});

/* --- Phát trực tiếp (WebRTC, máy chủ chỉ chuyển tín hiệu qua SSE) --- */
const STUN = { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] };
const TURN_URLS = (process.env.TURN_URL || '').split(',').map((x) => x.trim()).filter(Boolean);
// TURN_SECRET (khuyên dùng): cấp mật khẩu TURN tạm thời 12 giờ, khớp "use-auth-secret" của coturn.
// Hoặc TURN_USER/TURN_PASS: mật khẩu cố định.
function iceServers() {
  const list = [STUN];
  if (!TURN_URLS.length) return list;
  if (process.env.TURN_SECRET) {
    const username = Math.floor(Date.now() / 1000) + 12 * 3600 + ':honglinh';
    const credential = crypto.createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64');
    list.push({ urls: TURN_URLS, username, credential });
  } else if (process.env.TURN_USER) {
    list.push({ urls: TURN_URLS, username: process.env.TURN_USER, credential: process.env.TURN_PASS });
  }
  return list;
}

const lives = new Map(); // id -> phiên trực tiếp
function liveView(l, me) {
  const u = db.users[l.host];
  return {
    id: l.id, title: l.title, startedAt: l.startedAt, viewers: l.viewers.size, likes: l.likes,
    host: { username: l.host, name: u ? u.name : l.host, avatar: u ? u.avatar : '' },
    isMine: !!me && me.username === l.host,
    followed: !!me && me.following.includes(l.host),
  };
}
function sseOpen(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write(':ok\n\n');
}
const sseSend = (res, ev, data) => res && res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
function liveBroadcast(l, ev, data) {
  sseSend(l.hostRes, ev, data);
  l.viewers.forEach((v) => sseSend(v.res, ev, data));
}
function endLive(l, reason) {
  if (!lives.has(l.id)) return;
  lives.delete(l.id);
  clearTimeout(l.graceTimer);
  liveBroadcast(l, 'end', { reason });
  if (l.hostRes) l.hostRes.end();
  l.viewers.forEach((v) => v.res.end());
}
setInterval(() => lives.forEach((l) => liveBroadcast(l, 'ping', {})), 20000);
const findLive = (id) => lives.get(String(id));

app.get('/api/config', (_req, res) => res.json({ iceServers: iceServers(), live: true }));

app.get('/api/lives', (req, res) => {
  res.json({ lives: [...lives.values()].filter((l) => l.hostRes).map((l) => liveView(l, req.me)) });
});

app.get('/api/live/:id', (req, res) => {
  const l = findLive(req.params.id);
  if (!l) return res.status(404).json({ error: 'Phiên trực tiếp đã kết thúc' });
  res.json(liveView(l, req.me));
});

app.post('/api/live/start', requireAuth, (req, res) => {
  lives.forEach((l) => { if (l.host === req.me.username) endLive(l, 'restart'); });
  const l = {
    id: crypto.randomBytes(6).toString('hex'),
    host: req.me.username,
    title: String(req.body.title || '').trim().slice(0, 80) || `${req.me.name} đang phát trực tiếp`,
    startedAt: Date.now(),
    key: crypto.randomBytes(16).toString('hex'),
    viewers: new Map(), likes: 0, chat: [], hostRes: null, notified: false,
  };
  lives.set(l.id, l);
  // Tự hủy nếu máy phát không kết nối trong 30 giây
  l.graceTimer = setTimeout(() => { if (!l.hostRes) endLive(l, 'timeout'); }, 30000);
  res.json({ live: liveView(l, req.me), key: l.key });
});

app.get('/api/live/:id/stream', (req, res) => {
  const l = findLive(req.params.id);
  if (!l) return res.status(404).json({ error: 'Phiên trực tiếp đã kết thúc' });
  if (req.query.role === 'host') {
    if (req.query.key !== l.key) return res.status(403).json({ error: 'Không có quyền' });
    sseOpen(res);
    if (l.hostRes) l.hostRes.end();
    l.hostRes = res;
    clearTimeout(l.graceTimer);
    sseSend(res, 'hello', { live: liveView(l), chat: l.chat });
    l.viewers.forEach((_v, cid) => sseSend(res, 'viewer-join', { cid }));
    if (!l.notified) {
      l.notified = true;
      Object.values(db.users)
        .filter((u) => u.following.includes(l.host))
        .forEach((u) => notify(u.username, l.host, 'live', null, l.title));
      saveDb();
    }
    req.on('close', () => {
      if (l.hostRes !== res) return;
      l.hostRes = null;
      l.graceTimer = setTimeout(() => { if (!l.hostRes) endLive(l, 'host-left'); }, 15000);
    });
    return;
  }
  sseOpen(res);
  const cid = 'v' + crypto.randomBytes(6).toString('hex');
  l.viewers.set(cid, { res });
  sseSend(res, 'hello', { cid, live: liveView(l), chat: l.chat });
  sseSend(l.hostRes, 'viewer-join', { cid });
  liveBroadcast(l, 'viewers', { viewers: l.viewers.size });
  req.on('close', () => {
    l.viewers.delete(cid);
    sseSend(l.hostRes, 'viewer-leave', { cid });
    liveBroadcast(l, 'viewers', { viewers: l.viewers.size });
  });
});

app.post('/api/live/:id/signal', (req, res) => {
  const l = findLive(req.params.id);
  if (!l) return res.status(404).json({ error: 'Phiên trực tiếp đã kết thúc' });
  const { to, from, key, data } = req.body || {};
  if (to === 'host') {
    if (!l.viewers.has(from)) return res.status(403).json({ error: 'Không hợp lệ' });
    sseSend(l.hostRes, 'signal', { from, data });
  } else {
    if (key !== l.key) return res.status(403).json({ error: 'Không có quyền' });
    const v = l.viewers.get(to);
    if (v) sseSend(v.res, 'signal', { from: 'host', data });
  }
  res.json({ ok: true });
});

app.post('/api/live/:id/chat', requireAuth, (req, res) => {
  const l = findLive(req.params.id);
  if (!l) return res.status(404).json({ error: 'Phiên trực tiếp đã kết thúc' });
  const text = String(req.body.text || '').trim().slice(0, 200);
  if (!text) return res.status(400).json({ error: 'Tin nhắn trống' });
  const msg = { id: nextId(), user: { username: req.me.username, name: req.me.name, avatar: req.me.avatar }, text, at: Date.now() };
  l.chat.push(msg);
  if (l.chat.length > 50) l.chat.shift();
  liveBroadcast(l, 'chat', msg);
  res.json({ ok: true });
});

app.post('/api/live/:id/like', (req, res) => {
  const l = findLive(req.params.id);
  if (!l) return res.status(404).json({ error: 'Phiên trực tiếp đã kết thúc' });
  l.likes += Math.max(1, Math.min(20, parseInt(req.body.n, 10) || 1));
  liveBroadcast(l, 'like', { likes: l.likes });
  res.json({ likes: l.likes });
});

app.post('/api/live/:id/end', requireAuth, (req, res) => {
  const l = findLive(req.params.id);
  if (l && l.host === req.me.username) endLive(l, 'ended');
  res.json({ ok: true });
});

/* --- File tĩnh --- */
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res, next) =>
  req.path.startsWith('/api/') ? next() : res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

app.use((err, _req, res, _next) => {
  const msg = err.code === 'LIMIT_FILE_SIZE' ? `File vượt quá ${MAX_UPLOAD_MB}MB` : err.message || 'Lỗi máy chủ';
  res.status(400).json({ error: msg });
});

process.on('SIGINT', () => { saveDbNow(); process.exit(0); });
process.on('SIGTERM', () => { saveDbNow(); process.exit(0); });

app.listen(PORT, () => console.log(`Hồng Lĩnh đang chạy tại http://localhost:${PORT}`));
