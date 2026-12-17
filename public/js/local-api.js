/* Hồng Lĩnh – chế độ chạy không cần máy chủ.
 * Dùng khi trang được mở từ hosting tĩnh (không có /api). Dữ liệu được lưu
 * ngay trên trình duyệt: localStorage (thông tin) + IndexedDB (video, ảnh).
 * Các "API" bên dưới mô phỏng đúng các API trong server.js. */
(function () {
  'use strict';
  const KEY = 'hl_local_db';
  let db;
  const mediaUrls = new Map(); // id media -> object URL

  /* ---------- IndexedDB cho file ---------- */
  let idbP;
  function idb() {
    if (!idbP)
      idbP = new Promise((res, rej) => {
        const r = indexedDB.open('hl_media', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    return idbP;
  }
  async function idbDo(mode, fn) {
    const d = await idb();
    return new Promise((res, rej) => {
      const tx = d.transaction('files', mode);
      const req = fn(tx.objectStore('files'));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
    });
  }
  async function putFile(file) {
    const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    mediaUrls.set(id, URL.createObjectURL(file));
    try {
      const buf = await file.arrayBuffer();
      await idbDo('readwrite', (s) => s.put({ buf, type: file.type }, id));
    } catch (e) {
      // Trình duyệt không cho lưu file lâu dài: vẫn hiển thị trong phiên này
      console.warn('Không lưu được file vào IndexedDB', e);
    }
    return 'idb:' + id;
  }
  const delFile = (ref) => ref.startsWith('idb:') && idbDo('readwrite', (s) => s.delete(ref.slice(4))).catch(() => {});
  const url = (ref) => (ref && ref.startsWith('idb:') ? mediaUrls.get(ref.slice(4)) || '' : ref || '');

  /* ---------- Dữ liệu ---------- */
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn(e); }
  };
  const now = () => Date.now();
  const nextId = () => db.seq++;

  async function hashPw(pw, salt) {
    const data = new TextEncoder().encode(salt + ':' + pw);
    if (crypto.subtle) {
      const h = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0;
    for (const b of data) h = (h * 31 + b) >>> 0;
    return String(h);
  }
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

  async function createUser(username, name, password, extra = {}) {
    const salt = rand();
    db.users[username] = {
      username, name, bio: '', avatar: '', salt, hash: await hashPw(password, salt),
      following: [], createdAt: now(), ...extra,
    };
    return db.users[username];
  }

  const SAMPLE_IMG = 'assets/sample.jpg';
  const SAMPLE_VID = 'assets/sample.mp4';
  const TRACKS = ['binh-minh-hong-linh', 'song-la-em-dem', 'gio-nui', 'hoa-loa-ken', 'nhip-que'];
  async function pickAudio(src) {
    const af = field(src, 'audio');
    if (af && af.size && af.type.startsWith('audio/')) return putFile(af);
    const t = String(field(src, 'track') || '');
    return TRACKS.includes(t) ? `assets/music/${t}.mp3` : '';
  }
  async function init() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
    if (!db) {
      db = { seq: 1, users: {}, sessions: {}, posts: [], comments: [], notifications: [] };
      await createUser('aihand', 'Ái Hân', '123456', { avatar: SAMPLE_IMG, bio: 'Yêu quê hương Hồng Lĩnh 🌄' });
      db.posts.push({
        id: nextId(), author: 'aihand', type: 'image', media: SAMPLE_IMG,
        caption: 'Góc nhìn của tôi', music: 'Góc nhìn của tôi - @aihand', createdAt: now() - 1000,
        base: { likes: 4500, comments: 15, saves: 320, shares: 27 }, likedBy: [], savedBy: [], shares: 0,
      });
    }
    // Đường dẫn ảnh mẫu lưu theo kiểu tương đối (bản cũ lưu đường dẫn đầy đủ)
    const rel = (v) => (typeof v === 'string' && /\/assets\/sample\.jpg$/.test(v) && !v.startsWith('idb:') ? SAMPLE_IMG : v);
    Object.values(db.users).forEach((u) => (u.avatar = rel(u.avatar)));
    db.posts.forEach((p) => { p.media = rel(p.media); p.cover = rel(p.cover); });
    // Thêm video mẫu (một lần)
    if (!db.seedVideo) {
      db.seedVideo = true;
      db.posts.push({
        id: nextId(), author: 'aihand', type: 'video', media: SAMPLE_VID, cover: SAMPLE_IMG,
        caption: 'Hồng Lĩnh mùa hoa loa kèn #honglinh', music: 'Sông La êm đềm - Nhạc Hồng Lĩnh', createdAt: now(),
        audio: 'assets/music/song-la-em-dem.mp3',
        visibility: 'public', allowComments: true,
        base: { likes: 1200, comments: 8, saves: 96, shares: 12 }, likedBy: [], savedBy: [], shares: 0,
      });
    }
    if (!db.seedMusic) {
      db.seedMusic = true;
      db.posts.forEach((p) => {
        if (p.author !== 'aihand' || p.audio) return;
        if (p.media === SAMPLE_IMG) { p.audio = 'assets/music/binh-minh-hong-linh.mp3'; p.music = 'Bình minh Hồng Lĩnh - Nhạc Hồng Lĩnh'; }
        else if (p.media === SAMPLE_VID) { p.audio = 'assets/music/song-la-em-dem.mp3'; p.music = 'Sông La êm đềm - Nhạc Hồng Lĩnh'; }
      });
    }
    save();
    // Nạp file đã lưu
    try {
      const d = await idb();
      await new Promise((res) => {
        const tx = d.transaction('files', 'readonly');
        const cur = tx.objectStore('files').openCursor();
        cur.onsuccess = () => {
          const c = cur.result;
          if (!c) return res();
          const v = c.value;
          const blob = v instanceof Blob ? v : new Blob([v.buf], { type: v.type || 'application/octet-stream' });
          mediaUrls.set(c.key, URL.createObjectURL(blob));
          c.continue();
        };
        cur.onerror = () => res();
      });
    } catch (e) { console.warn('IndexedDB không khả dụng', e); }
  }

  /* ---------- Hiển thị ---------- */
  function publicUser(u, me) {
    return {
      username: u.username, name: u.name, bio: u.bio, avatar: url(u.avatar),
      followingCount: u.following.length,
      followers: Object.values(db.users).filter((x) => x.following.includes(u.username)).length,
      likes: db.posts.filter((p) => p.author === u.username).reduce((s, p) => s + p.base.likes + p.likedBy.length, 0),
      posts: db.posts.filter((p) => p.author === u.username).length,
      followed: me ? me.following.includes(u.username) : false,
      followsYou: me ? u.following.includes(me.username) : false,
      isMe: me ? me.username === u.username : false,
    };
  }
  const hasMedia = (p) => p.type === 'text' || !String(p.media).startsWith('idb:') || mediaUrls.has(p.media.slice(4));
  function postView(p, me) {
    const a = db.users[p.author] || { username: p.author, name: p.author, avatar: '' };
    return {
      id: p.id, type: p.type, media: url(p.media), caption: p.caption, music: p.music, createdAt: p.createdAt,
      cover: url(p.cover), audio: url(p.audio), visibility: p.visibility || 'public', allowComments: p.allowComments !== false,
      text: p.text || '', bg: p.bg || 0,
      author: { username: a.username, name: a.name, avatar: url(a.avatar), followed: me ? me.following.includes(a.username) : false },
      likes: p.base.likes + p.likedBy.length,
      comments: p.base.comments + db.comments.filter((c) => c.postId === p.id).length,
      saves: p.base.saves + p.savedBy.length,
      shares: p.base.shares + p.shares,
      liked: me ? p.likedBy.includes(me.username) : false,
      saved: me ? p.savedBy.includes(me.username) : false,
      isMine: me ? me.username === p.author : false,
    };
  }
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
  function notify(to, from, type, postId, text = '') {
    if (!to || to === from) return;
    db.notifications.push({ id: nextId(), to, from, type, postId, text, createdAt: now(), read: false });
  }
  function fail(status, error) {
    const e = new Error(error);
    e.status = status;
    throw e;
  }
  const findPost = (id) => db.posts.find((p) => p.id === Number(id)) || fail(404, 'Không tìm thấy bài đăng');
  const findUser = (u) => db.users[u] || fail(404, 'Không tìm thấy người dùng');
  const field = (src, k) => (src instanceof FormData ? src.get(k) : src && src[k]);

  function session(user) {
    const token = rand();
    db.sessions[token] = { username: user.username, createdAt: now() };
    save();
    return { token, me: publicUser(user, user) };
  }

  /* ---------- Bộ định tuyến ---------- */
  async function handle(method, fullPath, { token, body, form } = {}) {
    const [path, qs] = fullPath.replace(/^\/?api/, '').split('?');
    const q = new URLSearchParams(qs || '');
    const src = form || body || {};
    const s = token && db.sessions[token];
    const me = s ? db.users[s.username] : null;
    const auth = () => me || fail(401, 'Bạn cần đăng nhập');
    let m;
    const R = (re) => (m = re.exec(path));

    if (method === 'POST' && path === '/register') {
      const username = String(field(src, 'username') || '').trim().toLowerCase().replace(/^@/, '');
      const name = String(field(src, 'name') || '').trim().slice(0, 40) || username;
      const password = String(field(src, 'password') || '');
      if (!/^[a-z0-9._]{3,24}$/.test(username)) fail(400, 'Tên đăng nhập 3–24 ký tự: chữ thường, số, dấu chấm, gạch dưới');
      if (password.length < 6) fail(400, 'Mật khẩu tối thiểu 6 ký tự');
      if (db.users[username]) fail(409, 'Tên đăng nhập đã tồn tại');
      return session(await createUser(username, name, password));
    }
    if (method === 'POST' && path === '/login') {
      const u = db.users[String(field(src, 'username') || '').trim().toLowerCase().replace(/^@/, '')];
      if (!u || (await hashPw(String(field(src, 'password') || ''), u.salt)) !== u.hash) fail(401, 'Sai tên đăng nhập hoặc mật khẩu');
      return session(u);
    }
    if (method === 'POST' && path === '/logout') {
      delete db.sessions[token];
      save();
      return { ok: true };
    }
    if (path === '/me') {
      const u = auth();
      if (method === 'POST') {
        const name = field(src, 'name'), bio = field(src, 'bio'), av = field(src, 'avatar');
        if (name != null) u.name = String(name).trim().slice(0, 40) || u.username;
        if (bio != null) u.bio = String(bio).trim().slice(0, 160);
        if (av && av.size) {
          if (!av.type.startsWith('image/')) fail(400, 'Ảnh đại diện phải là hình ảnh');
          if (u.avatar) delFile(u.avatar);
          u.avatar = await putFile(av);
        }
        save();
      }
      return publicUser(u, u);
    }
    if (method === 'GET' && path === '/feed') {
      let list = db.posts.filter((p) => canSee(p, me) && hasMedia(p)).sort((a, b) => b.createdAt - a.createdAt);
      if (q.get('tab') === 'following') {
        if (!me) return { posts: [], needLogin: true };
        list = list.filter((p) => me.following.includes(p.author));
      }
      return { posts: list.map((p) => postView(p, me)) };
    }
    if (method === 'POST' && path === '/posts') {
      const u = auth();
      const vis0 = String(field(src, 'visibility') || 'public');
      if (field(src, 'type') === 'text') {
        const text = String(field(src, 'text') || '').trim().slice(0, 500);
        if (!text) fail(400, 'Vui lòng nhập nội dung');
        const tp = {
          id: nextId(), author: u.username, type: 'text', media: '', cover: '', text,
          bg: Math.max(0, Math.min(6, parseInt(field(src, 'bg'), 10) || 0)),
          visibility: ['public', 'friends', 'private'].includes(vis0) ? vis0 : 'public',
          allowComments: field(src, 'allowComments') !== '0',
          caption: String(field(src, 'caption') || '').trim().slice(0, 300),
          music: String(field(src, 'music') || '').trim().slice(0, 80) || `Âm thanh gốc - @${u.username}`,
          audio: await pickAudio(src),
          createdAt: now(), base: { likes: 0, comments: 0, saves: 0, shares: 0 }, likedBy: [], savedBy: [], shares: 0,
        };
        db.posts.push(tp);
        save();
        return postView(tp, u);
      }
      const f = field(src, 'media');
      if (!f || !f.size) fail(400, 'Vui lòng chọn hình ảnh hoặc video');
      if (!/^(image|video)\//.test(f.type)) fail(400, 'Chỉ hỗ trợ hình ảnh hoặc video');
      const cv = field(src, 'cover');
      const vis = String(field(src, 'visibility') || 'public');
      const p = {
        id: nextId(), author: u.username, type: f.type.startsWith('video/') ? 'video' : 'image',
        media: await putFile(f),
        cover: cv && cv.size && cv.type.startsWith('image/') ? await putFile(cv) : '',
        visibility: ['public', 'friends', 'private'].includes(vis) ? vis : 'public',
        allowComments: field(src, 'allowComments') !== '0',
        caption: String(field(src, 'caption') || '').trim().slice(0, 300),
        music: String(field(src, 'music') || '').trim().slice(0, 80) || `Âm thanh gốc - @${u.username}`,
        audio: await pickAudio(src),
        createdAt: now(), base: { likes: 0, comments: 0, saves: 0, shares: 0 }, likedBy: [], savedBy: [], shares: 0,
      };
      db.posts.push(p);
      save();
      return postView(p, u);
    }
    if (R(/^\/posts\/(\d+)$/)) {
      const p = findPost(m[1]);
      if (!canSee(p, me)) fail(404, 'Không tìm thấy bài đăng');
      if (method === 'DELETE') {
        if (auth().username !== p.author) fail(403, 'Không có quyền');
        db.posts = db.posts.filter((x) => x !== p);
        db.comments = db.comments.filter((c) => c.postId !== p.id);
        delFile(p.media);
        if (p.cover) delFile(p.cover);
        if (p.audio) delFile(p.audio);
        save();
        return { ok: true };
      }
      return postView(p, me);
    }
    if (method === 'POST' && R(/^\/posts\/(\d+)\/(like|save)$/)) {
      const u = auth();
      const p = findPost(m[1]);
      if (!canSee(p, u)) fail(404, 'Không tìm thấy bài đăng');
      const arr = m[2] === 'like' ? p.likedBy : p.savedBy;
      const i = arr.indexOf(u.username);
      if (i >= 0) arr.splice(i, 1);
      else { arr.push(u.username); notify(p.author, u.username, m[2], p.id); }
      save();
      return postView(p, u);
    }
    if (method === 'POST' && R(/^\/posts\/(\d+)\/share$/)) {
      const p = findPost(m[1]);
      p.shares++;
      if (me) notify(p.author, me.username, 'share', p.id);
      save();
      return postView(p, me);
    }
    if (R(/^\/posts\/(\d+)\/comments$/)) {
      const p = findPost(m[1]);
      const view = (c) => {
        const a = db.users[c.author];
        return { ...c, author: { username: c.author, name: a ? a.name : c.author, avatar: a ? url(a.avatar) : '' } };
      };
      if (method === 'POST') {
        const u = auth();
        if (!canSee(p, u)) fail(404, 'Không tìm thấy bài đăng');
        if (p.allowComments === false && p.author !== u.username) fail(403, 'Tác giả đã tắt bình luận');
        const text = String(field(src, 'text') || '').trim().slice(0, 500);
        if (!text) fail(400, 'Bình luận trống');
        const c = { id: nextId(), postId: p.id, author: u.username, text, createdAt: now() };
        db.comments.push(c);
        notify(p.author, u.username, 'comment', p.id, text);
        save();
        return { comment: view(c), post: postView(p, u) };
      }
      return { comments: db.comments.filter((c) => c.postId === p.id).sort((a, b) => b.createdAt - a.createdAt).map(view) };
    }
    if (method === 'GET' && path === '/users') {
      return { users: Object.values(db.users).filter((u) => !me || u.username !== me.username).map((u) => publicUser(u, me)) };
    }
    if (method === 'POST' && R(/^\/users\/([^/]+)\/follow$/)) {
      const u = auth();
      const t = findUser(decodeURIComponent(m[1]));
      if (t.username === u.username) fail(400, 'Không thể tự follow');
      const i = u.following.indexOf(t.username);
      if (i >= 0) u.following.splice(i, 1);
      else { u.following.push(t.username); notify(t.username, u.username, 'follow'); }
      save();
      return publicUser(t, u);
    }
    if (method === 'GET' && R(/^\/users\/([^/]+)$/)) {
      const u = findUser(decodeURIComponent(m[1]));
      const mine = me && me.username === u.username;
      return {
        user: publicUser(u, me),
        posts: db.posts.filter((p) => p.author === u.username && canSee(p, me)).sort((a, b) => b.createdAt - a.createdAt).map((p) => postView(p, me)),
        saved: mine ? db.posts.filter((p) => p.savedBy.includes(u.username)).map((p) => postView(p, me)) : [],
        liked: mine ? db.posts.filter((p) => p.likedBy.includes(u.username)).map((p) => postView(p, me)) : [],
      };
    }
    if (method === 'GET' && path === '/search') {
      const k = (q.get('q') || '').trim().toLowerCase();
      if (!k) return { users: [], posts: [] };
      return {
        users: Object.values(db.users).filter((u) => u.username.includes(k) || u.name.toLowerCase().includes(k)).map((u) => publicUser(u, me)),
        posts: db.posts.filter((p) => canSee(p, me) && (p.caption + ' ' + (p.text || '') + ' ' + p.music + ' ' + p.author).toLowerCase().includes(k))
          .sort((a, b) => b.createdAt - a.createdAt).map((p) => postView(p, me)),
      };
    }
    if (path === '/inbox/unread') {
      return { unread: me ? db.notifications.filter((n) => n.to === me.username && !n.read).length : 0 };
    }
    if (method === 'POST' && path === '/inbox/read') {
      const u = auth();
      db.notifications.forEach((n) => { if (n.to === u.username) n.read = true; });
      save();
      return { ok: true };
    }
    if (method === 'GET' && path === '/inbox') {
      const u = auth();
      const list = db.notifications.filter((n) => n.to === u.username).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100)
        .map((n) => {
          const f = db.users[n.from];
          const p = n.postId && db.posts.find((x) => x.id === n.postId);
          return {
            ...n,
            from: { username: n.from, name: f ? f.name : n.from, avatar: f ? url(f.avatar) : '' },
            post: p ? { id: p.id, type: p.type, media: url(p.media), cover: url(p.cover), text: p.text || '', bg: p.bg || 0 } : null,
          };
        });
      return { notifications: list, unread: list.filter((n) => !n.read).length };
    }
    if (path === '/config') return { iceServers: [], live: false };
    if (path === '/lives') return { lives: [] };
    if (path.startsWith('/live')) fail(501, 'Phát trực tiếp cần chạy bản có máy chủ');
    fail(404, 'Không tìm thấy');
  }

  window.HLLocalApi = { init, handle };
})();
