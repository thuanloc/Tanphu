/* Hồng Lĩnh – ứng dụng phía trình duyệt */
(function () {
  'use strict';
  const I = window.HLIcons;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const state = {
    token: localStorage.getItem('hl_token') || '',
    me: null,
    tab: 'foryou',
    view: 'home',
    muted: true,
    local: false, // true = chạy không cần máy chủ (dữ liệu lưu trên trình duyệt)
  };

  /* ------------------------------------------------------------ */
  /* Tiện ích                                                     */
  /* ------------------------------------------------------------ */
  async function api(path, { method = 'GET', body, form } = {}) {
    if (state.local) {
      try {
        return await window.HLLocalApi.handle(method, path, { token: state.token, body, form });
      } catch (err) {
        if (err.status === 401 && state.token && !/login|register/.test(path)) setSession('', null);
        throw err;
      }
    }
    const headers = {};
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(path, { method, headers, body: payload });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && state.token && !/login|register/.test(path)) setSession('', null);
      throw new Error(data.error || 'Có lỗi xảy ra');
    }
    return data;
  }

  // #hashtag và @tên trong mô tả thành liên kết bấm được
  function linkify(text) {
    return esc(text).replace(/(^|\s)([#@])([\p{L}\p{N}_.]+)/gu, (m, sp, sym, word) =>
      `${sp}<b class="${sym === '#' ? 'tag' : 'mention'}" data-${sym === '#' ? 'tag' : 'mention'}="${word}">${sym}${word}</b>`
    );
  }

  // Thư viện nhạc nền có sẵn (tự soạn, không vướng bản quyền)
  const TRACKS = [
    { id: 'binh-minh-hong-linh', title: 'Bình minh Hồng Lĩnh', mood: 'Tươi sáng' },
    { id: 'song-la-em-dem', title: 'Sông La êm đềm', mood: 'Nhẹ nhàng' },
    { id: 'gio-nui', title: 'Gió núi', mood: 'Sâu lắng' },
    { id: 'hoa-loa-ken', title: 'Hoa loa kèn', mood: 'Trong trẻo' },
    { id: 'nhip-que', title: 'Nhịp quê', mood: 'Vui tươi' },
  ];
  const trackUrl = (id) => `assets/music/${id}.mp3`;

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmt(n) {
    n = Number(n) || 0;
    const short = (v, s) => (Math.round(v * 10) / 10).toString().replace('.', ',') + s;
    if (n >= 1e9) return short(n / 1e9, 'B');
    if (n >= 1e6) return short(n / 1e6, 'M');
    if (n >= 1e3) return short(n / 1e3, 'K');
    return String(n);
  }

  function timeAgo(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' ngày trước';
    return new Date(ts).toLocaleDateString('vi-VN');
  }

  // Ngày đăng kiểu Zalo: mới thì "x phút/giờ trước", trong năm "5-18", năm cũ "2024-5-18"
  function postDate(ts) {
    if (!ts) return '';
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'Vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    const d = new Date(ts), md = `${d.getMonth() + 1}-${d.getDate()}`;
    return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}-${md}`;
  }

  function avatarHtml(u, cls = 'avatar') {
    if (u && u.avatar) return `<img class="${cls}" src="${esc(u.avatar)}" alt="" loading="lazy">`;
    const ch = ((u && (u.name || u.username)) || '?').trim().charAt(0).toUpperCase();
    return `<div class="${cls} avatar-fallback">${esc(ch)}</div>`;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 1800);
  }

  function setSession(token, me) {
    state.token = token;
    state.me = me;
    if (token) localStorage.setItem('hl_token', token);
    else localStorage.removeItem('hl_token');
    checkUnread();
  }

  function requireLogin() {
    if (state.me) return true;
    openAuth();
    return false;
  }

  /* ------------------------------------------------------------ */
  /* Trình phát dạng cuộn dọc                                     */
  /* ------------------------------------------------------------ */
  const players = new Set();

  function liveSlideHtml(l) {
    return `
    <div class="slide live-slide" data-id="${esc(l.pid)}" data-type="live" data-live="${esc(l.id)}">
      <div class="live-bg" style="${l.host.avatar ? `background-image:url('${esc(l.host.avatar)}')` : ''}"></div>
      <div class="live-center">
        <div class="live-ring">${avatarHtml(l.host, 'avatar')}<span class="live-badge">TRỰC TIẾP</span></div>
        <b class="lc-name">${esc(l.host.name)}</b>
        <div class="lc-title">${esc(l.title)}</div>
        <div class="muted small">👁 ${fmt(l.viewers)} đang xem · ❤️ ${fmt(l.likes)}</div>
        <button class="btn btn-primary" type="button">Xem trực tiếp</button>
      </div>
    </div>`;
  }

  function slideHtml(p) {
    if (p.type === 'live') return liveSlideHtml(p);
    const media =
      p.type === 'text'
        ? `<div class="media textcard bg-${p.bg}" data-size="${textSize(p.text)}"><div class="tc-text">${linkify(p.text)}</div></div>`
        : p.type === 'video'
        ? `<video class="media" src="${esc(p.media)}" ${p.cover ? `poster="${esc(p.cover)}"` : ''} playsinline webkit-playsinline loop muted preload="auto"></video>
           <div class="video-msg" hidden></div>`
        : `<img class="media" src="${esc(p.media)}" alt="${esc(p.caption)}">`;
    return `
    <div class="slide" data-id="${p.id}" data-type="${p.type}">
      ${media}
      <div class="shade"></div>
      <div class="paused-ico"><svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M7 4l13 8-13 8z"/></svg><span>Chạm để phát</span></div>
      ${p.audio ? `<audio class="bgm" src="${esc(p.audio)}" loop preload="none"></audio>` : ''}
      ${p.type === 'video' || p.audio ? `<button class="mute-btn" type="button"></button>` : ''}
      <div class="side">
        <div class="avatar-wrap">
          <button class="go-user" type="button" aria-label="Hồ sơ">${avatarHtml(p.author)}</button>
          ${p.isMine ? '' : `<button class="follow-plus" type="button" aria-label="Follow"></button>`}
        </div>
        <button class="act" data-act="like" type="button">${I.icon('heart')}<span class="count"></span></button>
        <button class="act" data-act="comment" type="button">${I.icon('bubble')}<span class="count"></span></button>
        <button class="act" data-act="save" type="button">${I.icon('bookmark')}<span class="count"></span></button>
        <button class="act" data-act="share" type="button">${I.icon('share')}<span class="count"></span></button>
        <button class="more-btn" data-act="more" type="button" aria-label="Tùy chọn">•••</button>
        <button class="disc-btn" type="button" aria-label="Âm thanh">${I.disc()}<span class="note">♫</span></button>
      </div>
      <div class="info">
        <div class="byline"><a class="user go-user" href="#/u/${esc(p.author.username)}">${esc(p.author.name || p.author.username)}</a><span class="pdate"> · ${postDate(p.createdAt)}</span></div>
        <div class="caption">${p.visibility && p.visibility !== 'public' ? `<span class="vis-tag">${p.visibility === 'private' ? '🔒 Chỉ mình tôi' : '👥 Bạn bè'}</span>` : ''}${linkify(p.caption)}<span class="music-note">♫</span></div>
      </div>
      <div class="progress"><div class="track"><div class="fill"></div><div class="knob"></div></div></div>
    </div>`;
  }

  function applyPost(slide, p) {
    if (!slide || p.type === 'live') return;
    const set = (act, n, on) => {
      const b = $(`.act[data-act="${act}"]`, slide);
      $('.count', b).textContent = fmt(n);
      if (on !== undefined) b.classList.toggle('on', !!on);
    };
    set('like', p.likes, p.liked);
    set('comment', p.comments);
    set('save', p.saves, p.saved);
    set('share', p.shares);
    const f = $('.follow-plus', slide);
    if (f) {
      f.classList.toggle('done', !!p.author.followed);
      f.textContent = p.author.followed ? '✓' : '+';
    }
  }

  // Đồng bộ một bài đăng trên mọi trình phát đang mở
  const postCache = new Map();
  function updatePost(p) {
    postCache.set(p.id, p);
    $$(`.slide[data-id="${p.id}"]`).forEach((s) => applyPost(s, p));
  }
  function updateAuthorFollow(username, followed) {
    postCache.forEach((p) => {
      if (p.author.username === username) {
        p.author.followed = followed;
        updatePost(p);
      }
    });
  }

  function createPlayer(container, posts, { startIndex = 0, emptyHtml = '' } = {}) {
    container.innerHTML = posts.length ? posts.map(slideHtml).join('') : emptyHtml;
    posts.forEach((p) => {
      if (p.type === 'live') return;
      postCache.set(p.id, p);
      applyPost($(`.slide[data-id="${p.id}"]`, container), p);
    });
    const ctl = { container, enabled: false, active: null, start: performance.now() };
    const abort = new AbortController();

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && e.intersectionRatio >= 0.6) setActive(e.target);
        });
      },
      { root: container, threshold: [0.6] }
    );
    $$('.slide', container).forEach((s) => io.observe(s));
    $$('video.media', container).forEach((v) =>
      v.addEventListener('error', () => {
        const msg = $('.video-msg', v.closest('.slide'));
        if (!msg) return;
        msg.hidden = false;
        msg.innerHTML = 'Không phát được video này trên thiết bị của bạn.<br><small>Có thể định dạng chưa được hỗ trợ (ví dụ video HEVC/.mov trên Android). Hãy thử đăng lại dạng MP4.</small>';
      })
    );

    function videoOf(s) { return s && $('video', s); }
    function audioOf(s) { return s && $('audio.bgm', s); }
    function syncMuteBtn(s) {
      const b = s && $('.mute-btn', s);
      if (b) b.textContent = state.muted ? '🔇 Bật tiếng' : '🔊';
    }
    function play(s) {
      const v = videoOf(s);
      const au = audioOf(s);
      s.classList.remove('paused');
      syncMuteBtn(s);
      if (au) {
        // Nhạc nền thay cho âm thanh gốc của video
        if (state.muted) au.pause();
        else au.play().catch(() => { state.muted = true; syncAllMute(); });
      }
      if (v) {
        v.muted = au ? true : state.muted;
        syncMuteBtn(s);
        v.play().catch(() => {
          // Trình duyệt chặn phát có tiếng → phát không tiếng
          state.muted = true;
          v.muted = true;
          syncAllMute();
          v.play().then(() => s.classList.remove('paused')).catch(() => s.classList.add('paused'));
        });
      }
    }
    function stop(s) {
      const v = videoOf(s);
      if (v) v.pause();
      const au = audioOf(s);
      if (au) au.pause();
    }
    ctl.replay = () => ctl.enabled && ctl.active && play(ctl.active);
    function setActive(s) {
      if (ctl.active === s) return;
      if (ctl.active) stop(ctl.active);
      ctl.active = s;
      ctl.start = performance.now();
      if (ctl.enabled) play(s);
    }
    ctl.setEnabled = (on) => {
      ctl.enabled = on;
      if (!ctl.active) return;
      if (on) play(ctl.active);
      else stop(ctl.active);
    };
    ctl.destroy = () => {
      io.disconnect();
      abort.abort();
      $$('video', container).forEach((v) => v.pause());
      players.delete(ctl);
    };
    ctl.tick = (now) => {
      const s = ctl.active;
      if (!s || !ctl.enabled || s.dataset.type === 'live') return;
      let ratio;
      const v = videoOf(s);
      if (v) ratio = v.duration ? v.currentTime / v.duration : 0;
      else if (s.classList.contains('paused')) return;
      else ratio = ((now - ctl.start) % 10000) / 10000;
      $('.fill', s).style.width = ratio * 100 + '%';
      $('.knob', s).style.left = ratio * 100 + '%';
    };

    // Sự kiện
    let tapTimer = null;
    container.addEventListener('click', (e) => {
      const slide = e.target.closest('.slide');
      if (!slide) return;
      if (slide.dataset.type === 'live') return openLiveViewer(slide.dataset.live);
      const id = Number(slide.dataset.id);
      const p = postCache.get(id);
      const t = e.target;

      if (t.closest('.go-user')) {
        e.preventDefault();
        openUser(p.author.username);
        return;
      }
      if (t.closest('.follow-plus')) return doFollow(p.author.username);
      const tag = t.closest('[data-tag]');
      if (tag) return openSearch('#' + tag.dataset.tag);
      const men = t.closest('[data-mention]');
      if (men) return openUser(men.dataset.mention);
      if (t.closest('.more-btn')) return postMenu(p);
      if (t.closest('.mute-btn')) return toggleSound();
      if (t.closest('.disc-btn')) {
        if (state.muted) toggleSound();
        return toast('♫ ' + p.music);
      }
      const act = t.closest('.act');
      if (act) return doAction(act.dataset.act, p, slide);
      const prog = t.closest('.progress');
      if (prog) {
        const v = videoOf(slide);
        if (v && v.duration) {
          const r = prog.getBoundingClientRect();
          v.currentTime = ((e.clientX - r.left) / r.width) * v.duration;
        }
        return;
      }
      if (t.closest('.side, .info, .topbar')) return;

      // Chạm 1 lần: tạm dừng/phát · Chạm 2 lần: thả tim
      if (tapTimer) {
        clearTimeout(tapTimer);
        tapTimer = null;
        burst(slide, e);
        if (!p.liked) doAction('like', p, slide);
        return;
      }
      tapTimer = setTimeout(() => {
        tapTimer = null;
        const v = videoOf(slide);
        const au = audioOf(slide);
        if (v) {
          if (v.paused) { slide.classList.remove('paused'); v.play().catch(() => {}); if (au && !state.muted) au.play().catch(() => {}); }
          else { v.pause(); if (au) au.pause(); slide.classList.add('paused'); }
        } else {
          slide.classList.toggle('paused');
          ctl.start = performance.now();
          if (au) {
            if (slide.classList.contains('paused')) au.pause();
            else if (!state.muted) au.play().catch(() => {});
          }
        }
      }, 260);
    }, { signal: abort.signal });

    players.add(ctl);
    const first = $$('.slide', container)[startIndex];
    if (first) {
      requestAnimationFrame(() => {
        container.scrollTop = first.offsetTop;
        setActive(first);
        refreshPlayback();
      });
    }
    return ctl;
  }

  function syncAllMute() {
    $$('.mute-btn').forEach((b) => (b.textContent = state.muted ? '🔇 Bật tiếng' : '🔊'));
  }
  // Bật/tắt tiếng cho toàn bộ (video và nhạc nền)
  function toggleSound() {
    state.muted = !state.muted;
    $$('.slide video').forEach((v) => (v.muted = state.muted || !!$('audio.bgm', v.closest('.slide'))));
    if (state.muted) $$('audio.bgm').forEach((a) => a.pause());
    syncAllMute();
    players.forEach((p) => p.replay && p.replay());
  }

  function burst(slide, e) {
    const r = slide.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'burst';
    el.style.left = e.clientX - r.left + 'px';
    el.style.top = e.clientY - r.top + 'px';
    el.innerHTML = '<svg viewBox="0 0 24 24" width="110" height="110" fill="currentColor"><path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4.5 6 4.1c2.2-.2 3.7 1 4.7 2.4h2.6c1-1.4 2.5-2.6 4.7-2.4 3.7.4 5.6 4.3 4 7.6C19.5 16.4 12 21 12 21z"/></svg>';
    slide.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  (function loop(now) {
    players.forEach((p) => p.tick(now));
    requestAnimationFrame(loop);
  })(performance.now());

  // Chỉ trình phát trên cùng được phép phát
  function refreshPlayback() {
    const top = overlayStack.length ? overlayStack[overlayStack.length - 1].player : homePlayer && state.view === 'home' ? homePlayer : null;
    players.forEach((p) => p.setEnabled(p === top && !document.hidden));
  }
  document.addEventListener('visibilitychange', refreshPlayback);

  /* ------------------------------------------------------------ */
  /* Hành động                                                    */
  /* ------------------------------------------------------------ */
  async function doAction(act, p, slide) {
    try {
      if (act === 'like' || act === 'save') {
        if (!requireLogin()) return;
        // Cập nhật lạc quan
        const key = act === 'like' ? 'liked' : 'saved';
        const cnt = act === 'like' ? 'likes' : 'saves';
        const opt = { ...p, [key]: !p[key], [cnt]: p[cnt] + (p[key] ? -1 : 1) };
        updatePost(opt);
        updatePost(await api(`/api/posts/${p.id}/${act}`, { method: 'POST' }));
        if (act === 'save') toast(opt.saved ? 'Đã lưu vào bộ sưu tập' : 'Đã bỏ lưu');
      } else if (act === 'comment') {
        if (!p.allowComments && !p.isMine) return toast('Tác giả đã tắt bình luận');
        openComments(p.id);
      } else if (act === 'share') {
        const url = `${location.href.split('#')[0]}#/p/${p.id}`;
        let shared = false;
        if (navigator.share) {
          try {
            await navigator.share({ title: 'Hồng Lĩnh', text: p.caption, url });
            shared = true;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        if (!shared) {
          try {
            await navigator.clipboard.writeText(url);
            toast('Đã sao chép liên kết');
          } catch {
            prompt('Sao chép liên kết:', url);
          }
        }
        updatePost(await api(`/api/posts/${p.id}/share`, { method: 'POST' }));
      }
    } catch (err) {
      toast(err.message);
    }
  }

  async function doFollow(username) {
    if (!requireLogin()) return null;
    try {
      const u = await api(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'POST' });
      updateAuthorFollow(username, u.followed);
      toast(u.followed ? `Đã follow @${username}` : `Đã bỏ follow @${username}`);
      return u;
    } catch (err) {
      toast(err.message);
      return null;
    }
  }

  /* ------------------------------------------------------------ */
  /* Trang chủ                                                    */
  /* ------------------------------------------------------------ */
  let homePlayer = null;

  async function loadFeed() {
    const feed = $('#feed');
    if (homePlayer) homePlayer.destroy();
    homePlayer = null;
    try {
      const data = await api('/api/feed?tab=' + state.tab);
      try {
        const { lives } = await api('/api/lives');
        const shown = lives.filter((l) => !l.isMine);
        data.posts = shown
          .filter((l) => state.tab !== 'following' || l.followed)
          .map((l) => ({ ...l, type: 'live', pid: 'live-' + l.id }))
          .concat(data.posts);
      } catch {}
      let emptyHtml;
      if (data.needLogin) {
        emptyHtml = `<div class="empty">${I.icon('friends')}<div>Đăng nhập để xem video từ những người bạn follow</div>
          <button class="btn btn-primary" data-do="login" type="button">Đăng nhập</button></div>`;
      } else if (state.tab === 'following') {
        emptyHtml = `<div class="empty">${I.icon('friends')}<div>Bạn chưa follow ai hoặc họ chưa đăng bài.<br>Hãy khám phá mục <b>Đề xuất</b>!</div></div>`;
      } else {
        emptyHtml = `<div class="empty">${I.icon('house')}<div>Chưa có bài đăng nào. Hãy là người đầu tiên!</div>
          <button class="btn btn-primary" data-do="upload" type="button">Đăng bài</button></div>`;
      }
      homePlayer = createPlayer(feed, data.posts, { emptyHtml });
      refreshPlayback();
    } catch (err) {
      feed.innerHTML = `<div class="empty">Không tải được dữ liệu: ${esc(err.message)}</div>`;
    }
  }

  $('#feed').addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    if (b.dataset.do === 'login') openAuth();
    if (b.dataset.do === 'upload') showView('upload');
  });

  $$('.tab').forEach((t) =>
    t.addEventListener('click', () => {
      state.tab = t.dataset.tab;
      $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
      loadFeed();
    })
  );

  $('#btn-badge').addEventListener('click', () => toast('M15 · Cộng đồng Hồng Lĩnh'));
  $('#btn-search').addEventListener('click', () => openSearch());

  /* ------------------------------------------------------------ */
  /* Lớp phủ (overlay) xếp chồng                                  */
  /* ------------------------------------------------------------ */
  const overlayStack = [];
  function openPanel(html, { cls = '', onClose } = {}) {
    const ov = $('#overlay');
    ov.hidden = false;
    overlayStack.forEach((o) => (o.panel.style.display = 'none'));
    const panel = document.createElement('div');
    panel.className = 'panel ' + cls;
    panel.innerHTML = html;
    ov.appendChild(panel);
    const entry = { panel, player: null, onClose };
    overlayStack.push(entry);
    panel.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closePanel();
    });
    refreshPlayback();
    return entry;
  }
  function closePanel() {
    const entry = overlayStack.pop();
    if (!entry) return;
    if (entry.player) entry.player.destroy();
    entry.panel.remove();
    if (entry.onClose) entry.onClose();
    const top = overlayStack[overlayStack.length - 1];
    if (top) top.panel.style.display = '';
    else $('#overlay').hidden = true;
    if (/^#\/(p|u)\//.test(location.hash)) history.replaceState(null, '', location.pathname);
    refreshPlayback();
  }
  function closeAllPanels() {
    while (overlayStack.length) closePanel();
  }
  const panelHead = (title) =>
    `<div class="panel-head"><button class="back" data-close type="button" aria-label="Quay lại">‹</button><h1>${esc(title)}</h1><span></span></div>`;

  function openPlayer(posts, index = 0) {
    const entry = openPanel(
      `<button class="back-float" data-close type="button" aria-label="Quay lại">‹</button><div class="feed"></div>`,
      { cls: 'player' }
    );
    entry.player = createPlayer($('.feed', entry.panel), posts, { startIndex: index });
    refreshPlayback();
  }

  /* ------------------------------------------------------------ */
  /* Đăng nhập / Đăng ký                                          */
  /* ------------------------------------------------------------ */
  function authFormHtml(mode) {
    return `
      <div class="auth-hero">${I.logo()}<h2>Hồng Lĩnh</h2>
        <div class="muted small">Chia sẻ khoảnh khắc quê hương</div></div>
      <div class="auth-tabs">
        <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">Đăng nhập</button>
        <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">Đăng ký</button>
      </div>
      <form class="auth-form">
        <label class="field"><span>Tên đăng nhập</span><input class="input" name="username" autocomplete="username" required placeholder="vd: aihand"></label>
        ${mode === 'register' ? `<label class="field"><span>Tên hiển thị</span><input class="input" name="name" maxlength="40" placeholder="vd: Ái Hân"></label>` : ''}
        <label class="field"><span>Mật khẩu</span><input class="input" type="password" name="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6"></label>
        <div class="error"></div>
        <button class="btn btn-primary btn-block" type="submit">${mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
      </form>
      <div style="text-align:center">${installHtml()}</div>
      ${state.local ? '<div class="local-note">Bản chạy không cần máy chủ: tài khoản và bài đăng được lưu trên thiết bị này.</div>' : ''}`;
  }

  function mountAuth(root, onDone, startMode) {
    let mode = startMode || 'login';
    const render = () => {
      root.innerHTML = authFormHtml(mode);
      $$('[data-mode]', root).forEach((b) =>
        b.addEventListener('click', () => { mode = b.dataset.mode; render(); })
      );
      const form = $('.auth-form', root);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('button[type=submit]', form);
        btn.disabled = true;
        try {
          const body = Object.fromEntries(new FormData(form));
          const data = await api('/api/' + mode, { method: 'POST', body });
          setSession(data.token, data.me);
          toast(mode === 'login' ? 'Đăng nhập thành công' : 'Chào mừng bạn đến Hồng Lĩnh!');
          onDone && onDone();
          loadFeed();
        } catch (err) {
          $('.error', form).textContent = err.message;
        } finally {
          btn.disabled = false;
        }
      });
    };
    render();
  }

  function openAuth() {
    const entry = openPanel(panelHead('Tài khoản') + `<div class="panel-body"></div>`);
    mountAuth($('.panel-body', entry.panel), () => {
      closePanel();
      if (state.view !== 'home') showView(state.view);
    });
  }

  /* ------------------------------------------------------------ */
  /* Đăng bài                                                     */
  /* ------------------------------------------------------------ */
  /* Bước 1 – màn hình "Tạo": 1 nút đăng mọi thứ · Trực tiếp / Ảnh / Video / Chữ */
  const TEXT_BGS = 7;
  function openUpload(startMode = 'video') {
    const entry = openPanel(
      panelHead('Tạo') +
        `<div class="create-wrap">
          <div class="create-body"></div>
          <nav class="mode-tabs">
            <button type="button" data-mode="live"><i class="live-dot"></i>Trực tiếp</button>
            <button type="button" data-mode="photo">Ảnh</button>
            <button type="button" data-mode="video">Video</button>
            <button type="button" data-mode="text">Chữ</button>
          </nav>
          <input class="vh" type="file" data-input="video-cam" accept="video/*" capture="environment">
          <input class="vh" type="file" data-input="video-lib" accept="video/*">
          <input class="vh" type="file" data-input="photo-cam" accept="image/*" capture="environment">
          <input class="vh" type="file" data-input="photo-lib" accept="image/*">
        </div>`,
      { cls: 'create-panel' }
    );
    const body = $('.create-body', entry.panel);
    let stopPreview = null;
    entry.onClose = () => stopPreview && stopPreview();

    const pickBtn = (pick, icon, title, sub, primary) =>
      `<button class="create-btn ${primary ? 'primary' : ''}" data-pick="${pick}" type="button"><span class="ci">${icon}</span><b>${title}</b><small>${sub}</small></button>`;

    function render(mode) {
      if (stopPreview) { stopPreview(); stopPreview = null; }
      $$('[data-mode]', entry.panel).forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
      if (mode === 'video') {
        body.innerHTML = `<div class="create-hero">${I.plusButton()}<h2>Đăng video</h2>
            <p class="muted small">Khung dọc 9:16 hiển thị đẹp nhất · tối đa 200MB</p></div>
          <div class="create-actions">
            ${pickBtn('video-cam', '🎥', 'Quay video', 'Mở camera để quay', true)}
            ${pickBtn('video-lib', '🎞️', 'Chọn video từ thư viện', 'Video có sẵn trong máy')}
          </div>`;
      } else if (mode === 'photo') {
        body.innerHTML = `<div class="create-hero">${I.plusButton()}<h2>Đăng ảnh</h2>
            <p class="muted small">Chụp mới hoặc chọn ảnh có sẵn</p></div>
          <div class="create-actions">
            ${pickBtn('photo-cam', '📷', 'Chụp ảnh', 'Mở camera để chụp', true)}
            ${pickBtn('photo-lib', '🖼️', 'Chọn ảnh từ thư viện', 'Ảnh có sẵn trong máy')}
          </div>`;
      } else if (mode === 'text') {
        let bg = 0;
        body.innerHTML = `
          <div class="textcard editor bg-0"><textarea maxlength="500" placeholder="Bạn đang nghĩ gì?"></textarea></div>
          <div class="swatches">${Array.from({ length: TEXT_BGS }, (_, i) => `<button type="button" class="sw bg-${i} ${i ? '' : 'on'}" data-bg="${i}" aria-label="Nền ${i + 1}"></button>`).join('')}</div>
          <div class="muted small tcount">0/500</div>
          <button class="btn btn-primary btn-block" data-next type="button" disabled>Tiếp</button>`;
        const card = $('.textcard', body);
        const ta = $('textarea', body);
        const next = $('[data-next]', body);
        ta.addEventListener('input', () => {
          $('.tcount', body).textContent = ta.value.length + '/500';
          next.disabled = !ta.value.trim();
          card.dataset.size = textSize(ta.value);
        });
        $$('[data-bg]', body).forEach((b) =>
          b.addEventListener('click', () => {
            bg = Number(b.dataset.bg);
            card.className = 'textcard editor bg-' + bg;
            $$('[data-bg]', body).forEach((x) => x.classList.toggle('on', x === b));
          })
        );
        next.addEventListener('click', () => openComposer(null, { text: ta.value.trim(), bg }));
        setTimeout(() => ta.focus(), 50);
      } else if (mode === 'live') {
        renderLiveSetup(body, (fn) => (stopPreview = fn));
      }
    }

    $$('[data-mode]', entry.panel).forEach((b) => b.addEventListener('click', () => render(b.dataset.mode)));
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (b) $(`[data-input="${b.dataset.pick}"]`, entry.panel).click();
    });
    $$('[data-input]', entry.panel).forEach((inp) =>
      inp.addEventListener('change', () => {
        const f = inp.files[0];
        inp.value = '';
        if (!f) return;
        if (!/^(image|video)\//.test(f.type)) return toast('Chỉ hỗ trợ video hoặc hình ảnh');
        if (f.size > 200 * 1024 * 1024) return toast('File vượt quá 200MB');
        openComposer(f);
      })
    );
    render(startMode);
  }

  const textSize = (t) => (t.length < 40 ? 'l' : t.length < 140 ? 'm' : 's');

  /* ------------------------------------------------------------ */
  /* Phát trực tiếp                                               */
  /* ------------------------------------------------------------ */
  let iceCfg = null;
  async function getConfig() {
    if (!iceCfg) iceCfg = await api('/api/config').catch(() => ({ iceServers: [], live: false }));
    return iceCfg;
  }
  const liveSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection);

  async function renderLiveSetup(body, setStop) {
    const cfg = await getConfig();
    if (!cfg.live || !liveSupported()) {
      body.innerHTML = `<div class="create-hero"><div class="live-big">LIVE</div><h2>Phát trực tiếp</h2>
        ${!cfg.live
          ? `<p class="muted">Bản xem thử này chạy bên trong Claude: ở đây trình duyệt <b>không cho dùng camera</b> và không có máy chủ chuyển hình, nên chưa phát được.</p>
             <div class="live-howto">
               <b>Để phát trực tiếp thật:</b>
               <ol>
                 <li>Bấm nút dưới để tạo bản web riêng trên Render (miễn phí, có https sẵn).</li>
                 <li>Đăng nhập Render bằng tài khoản GitHub, bấm <b>Deploy</b>, chờ 3–5 phút.</li>
                 <li>Mở địa chỉ <b>…onrender.com</b> Render cấp trên điện thoại, đăng ký rồi bấm <b>+ → Trực tiếp</b>.</li>
               </ol>
               <a class="btn btn-primary btn-block" href="https://render.com/deploy?repo=https://github.com/thuanloc/Tanphu" target="_blank" rel="noopener">Tạo bản web để phát trực tiếp</a>
               <p class="muted small">Gói miễn phí chỉ để dùng thử: web “ngủ” khi 15 phút không ai dùng và dữ liệu bị xóa. Dùng lâu dài: xem DEPLOY.md.</p>
             </div>`
          : '<p class="muted">Trình duyệt này không cho phép dùng camera. Hãy mở web bằng Safari/Chrome trên địa chỉ https và cho phép quyền camera.</p>'}</div>`;
      return;
    }
    body.innerHTML = `
      <div class="live-setup">
        <video class="live-prev" playsinline muted autoplay></video>
        <div class="live-setup-ui">
          <input class="input" data-title maxlength="80" placeholder="Thêm tiêu đề cho buổi phát trực tiếp">
          <div class="live-setup-row">
            <button class="btn btn-ghost" data-flip type="button">🔄 Đổi camera</button>
            <button class="btn btn-primary" data-golive type="button" disabled><i class="live-dot"></i> Phát trực tiếp</button>
          </div>
          <div class="error"></div>
        </div>
      </div>`;
    const video = $('.live-prev', body);
    let facing = 'user';
    let stream = null;
    let handedOver = false;
    const stop = () => { if (!handedOver && stream) stream.getTracks().forEach((t) => t.stop()); };
    setStop(stop);
    async function open() {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        video.srcObject = stream;
        $('[data-golive]', body).disabled = false;
      } catch (err) {
        $('.error', body).textContent = 'Không mở được camera/micro: ' + (err.message || err.name) + '. Hãy cho phép quyền camera.';
      }
    }
    $('[data-flip]', body).addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; open(); });
    $('[data-golive]', body).addEventListener('click', async () => {
      if (!stream) return;
      handedOver = true;
      const title = $('[data-title]', body).value;
      closeAllPanels();
      startLiveHost(stream, title, facing);
    });
    open();
  }

  function sse(url, handlers) {
    const es = new EventSource(url);
    Object.entries(handlers).forEach(([ev, fn]) =>
      es.addEventListener(ev, (e) => { try { fn(JSON.parse(e.data)); } catch (err) { console.warn(err); } })
    );
    return es;
  }

  function liveChatRow(m) {
    return `<div class="lc-row">${avatarHtml(m.user, 'lc-ava')}<div><b>${esc(m.user.name)}</b> ${esc(m.text)}</div></div>`;
  }
  function liveHeart(root) {
    const h = document.createElement('i');
    h.className = 'live-heart';
    h.textContent = ['❤️', '💖', '🧡', '💛', '💚'][Math.floor(Math.random() * 5)];
    h.style.right = 18 + Math.random() * 30 + 'px';
    root.appendChild(h);
    setTimeout(() => h.remove(), 2200);
  }
  function liveShell(live, isHost) {
    return `
      <video class="live-video" playsinline autoplay ${isHost ? 'muted' : ''}></video>
      <div class="live-top">
        <div class="live-host">${avatarHtml(live.host, 'lh-ava')}<div><b>${esc(live.host.name)}</b><small>@${esc(live.host.username)}</small></div></div>
        <span class="live-badge">TRỰC TIẾP</span>
        <span class="live-viewers">👁 <b data-viewers>${live.viewers}</b></span>
        <button class="live-x" data-live-close type="button" aria-label="Đóng">✕</button>
      </div>
      <div class="live-title">${esc(live.title)}${isHost ? ' · <span data-timer>00:00</span>' : ''}</div>
      <div class="live-status" data-status>${isHost ? '' : 'Đang kết nối...'}</div>
      <div class="live-chat" data-chat></div>
      <div class="live-hearts" data-hearts></div>
      <div class="live-bottom">
        <form class="live-form"><input placeholder="Bình luận..." maxlength="200"></form>
        ${isHost
          ? '<button class="live-btn" data-flip type="button" aria-label="Đổi camera">🔄</button><button class="live-btn" data-mic type="button" aria-label="Micro">🎙️</button>'
          : '<button class="live-btn" data-unmute type="button" aria-label="Bật tiếng">🔇</button><button class="live-btn heart" data-like type="button" aria-label="Thả tim">❤️</button>'}
      </div>
      <div class="live-likes">❤️ <b data-likes>${fmt(live.likes)}</b></div>`;
  }
  function bindLiveCommon(panel, live, es) {
    const chat = $('[data-chat]', panel);
    const addChat = (m) => {
      chat.insertAdjacentHTML('beforeend', liveChatRow(m));
      while (chat.children.length > 40) chat.firstElementChild.remove();
      chat.scrollTop = chat.scrollHeight;
    };
    $('.live-form', panel).addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireLogin()) return;
      const inp = $('input', e.target);
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      api(`/api/live/${live.id}/chat`, { method: 'POST', body: { text } }).catch((err) => toast(err.message));
    });
    let lastLikes = live.likes;
    return {
      hello: (d) => { chat.innerHTML = ''; (d.chat || []).forEach(addChat); },
      chat: addChat,
      viewers: (d) => ($('[data-viewers]', panel).textContent = d.viewers),
      like: (d) => {
        $('[data-likes]', panel).textContent = fmt(d.likes);
        const n = Math.min(6, d.likes - lastLikes);
        lastLikes = d.likes;
        for (let i = 0; i < n; i++) setTimeout(() => liveHeart($('[data-hearts]', panel)), i * 120);
      },
    };
  }

  async function startLiveHost(stream, title, facing) {
    let live, key;
    try {
      ({ live, key } = await api('/api/live/start', { method: 'POST', body: { title } }));
    } catch (err) {
      stream.getTracks().forEach((t) => t.stop());
      return toast(err.message);
    }
    const cfg = await getConfig();
    const entry = openPanel(liveShell(live, true), { cls: 'live-panel' });
    const panel = entry.panel;
    const video = $('.live-video', panel);
    video.srcObject = stream;
    const pcs = new Map();
    const pending = new Map();
    const signal = (to, data) =>
      api(`/api/live/${live.id}/signal`, { method: 'POST', body: { to, from: 'host', key, data } }).catch(() => {});
    const t0 = Date.now();
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      const el = $('[data-timer]', panel);
      if (el) el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 1000);

    async function addViewer(cid) {
      if (pcs.has(cid)) pcs.get(cid).close();
      const pc = new RTCPeerConnection({ iceServers: cfg.iceServers });
      pcs.set(cid, pc);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (ev) => ev.candidate && signal(cid, { candidate: ev.candidate });
      await pc.setLocalDescription(await pc.createOffer());
      signal(cid, { sdp: pc.localDescription });
    }
    const common = bindLiveCommon(panel, live, null);
    const es = sse(`api/live/${live.id}/stream?role=host&key=${key}`, {
      ...common,
      'viewer-join': (d) => addViewer(d.cid),
      'viewer-leave': (d) => { const pc = pcs.get(d.cid); if (pc) pc.close(); pcs.delete(d.cid); },
      signal: async ({ from, data }) => {
        const pc = pcs.get(from);
        if (!pc) return;
        if (data.sdp) {
          await pc.setRemoteDescription(data.sdp);
          (pending.get(from) || []).forEach((c) => pc.addIceCandidate(c).catch(() => {}));
          pending.delete(from);
        } else if (data.candidate) {
          if (pc.remoteDescription) pc.addIceCandidate(data.candidate).catch(() => {});
          else pending.set(from, [...(pending.get(from) || []), data.candidate]);
        }
      },
      end: () => finish(false),
    });
    es.onerror = () => { $('[data-status]', panel).textContent = 'Mất kết nối, đang thử lại...'; };
    es.onopen = () => { $('[data-status]', panel).textContent = ''; };

    let ended = false;
    function finish(callApi) {
      if (ended) return;
      ended = true;
      clearInterval(timer);
      es.close();
      pcs.forEach((pc) => pc.close());
      stream.getTracks().forEach((t) => t.stop());
      if (callApi) api(`/api/live/${live.id}/end`, { method: 'POST' }).catch(() => {});
      if (overlayStack.includes(entry)) {
        entry.onClose = null;
        closePanel();
      }
      toast('Đã kết thúc phát trực tiếp');
    }
    entry.onClose = () => finish(true);
    $('[data-live-close]', panel).addEventListener('click', () =>
      actionSheet('Kết thúc phát trực tiếp?', [{ label: 'Kết thúc', danger: true, run: () => finish(true) }])
    );
    $('[data-mic]', panel).addEventListener('click', (e) => {
      const a = stream.getAudioTracks()[0];
      if (!a) return;
      a.enabled = !a.enabled;
      e.currentTarget.textContent = a.enabled ? '🎙️' : '🔇';
    });
    $('[data-flip]', panel).addEventListener('click', async () => {
      try {
        facing = facing === 'user' ? 'environment' : 'user';
        const ns = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } } });
        const nt = ns.getVideoTracks()[0];
        const old = stream.getVideoTracks()[0];
        stream.removeTrack(old);
        old.stop();
        stream.addTrack(nt);
        pcs.forEach((pc) => pc.getSenders().forEach((s) => s.track && s.track.kind === 'video' && s.replaceTrack(nt)));
        video.srcObject = stream;
      } catch (err) {
        toast('Không đổi được camera');
      }
    });
  }

  async function openLiveViewer(id) {
    let live;
    try {
      live = await api('/api/live/' + encodeURIComponent(id));
    } catch (err) {
      return toast(err.message);
    }
    if (live.isMine) return toast('Bạn đang phát buổi này trên thiết bị khác');
    const cfg = await getConfig();
    const entry = openPanel(liveShell(live, false), { cls: 'live-panel' });
    const panel = entry.panel;
    const video = $('.live-video', panel);
    const status = $('[data-status]', panel);
    let cid = null;
    let pc = null;
    let queue = [];
    const signal = (data) => api(`/api/live/${live.id}/signal`, { method: 'POST', body: { to: 'host', from: cid, data } }).catch(() => {});
    const common = bindLiveCommon(panel, live, null);
    const es = sse(`api/live/${live.id}/stream?role=viewer`, {
      ...common,
      hello: (d) => { cid = d.cid; common.hello(d); },
      signal: async ({ data }) => {
        if (data.sdp) {
          if (pc) pc.close();
          pc = new RTCPeerConnection({ iceServers: cfg.iceServers });
          pc.ontrack = (ev) => {
            video.srcObject = ev.streams[0];
            video.muted = state.muted;
            video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
            status.textContent = '';
          };
          pc.onicecandidate = (ev) => ev.candidate && signal({ candidate: ev.candidate });
          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed') status.textContent = 'Không kết nối được hình ảnh (mạng chặn). Thử mạng khác.';
          };
          await pc.setRemoteDescription(data.sdp);
          queue.forEach((c) => pc.addIceCandidate(c).catch(() => {}));
          queue = [];
          await pc.setLocalDescription(await pc.createAnswer());
          signal({ sdp: pc.localDescription });
        } else if (data.candidate) {
          if (pc && pc.remoteDescription) pc.addIceCandidate(data.candidate).catch(() => {});
          else queue.push(data.candidate);
        }
      },
      end: () => {
        status.textContent = 'Phiên trực tiếp đã kết thúc';
        video.srcObject = null;
        es.close();
      },
    });
    entry.onClose = () => { es.close(); if (pc) pc.close(); };
    $('[data-live-close]', panel).addEventListener('click', () => closePanel());
    $('[data-unmute]', panel).addEventListener('click', (e) => {
      video.muted = !video.muted;
      state.muted = video.muted;
      e.currentTarget.textContent = video.muted ? '🔇' : '🔊';
      video.play().catch(() => {});
    });
    let likeBuf = 0, likeTimer = null;
    $('[data-like]', panel).addEventListener('click', () => {
      liveHeart($('[data-hearts]', panel));
      likeBuf++;
      clearTimeout(likeTimer);
      likeTimer = setTimeout(() => {
        const n = likeBuf;
        likeBuf = 0;
        api(`/api/live/${live.id}/like`, { method: 'POST', body: { n } }).catch(() => {});
      }, 400);
    });
  }

  /* Bước 2 – soạn bài: mô tả, hashtag, ảnh bìa, quyền xem, bình luận */
  function openComposer(file, textPost) {
    const isText = !!textPost;
    const isVideo = !isText && file.type.startsWith('video/');
    const objUrl = isText ? '' : URL.createObjectURL(file);
    const entry = openPanel(
      panelHead('Đăng') +
        `<div class="panel-body">
          <form class="compose">
            <div class="compose-top">
              <div class="compose-prev">
                ${isText
                  ? `<div class="textcard mini bg-${textPost.bg}" data-size="${textSize(textPost.text)}"><div class="tc-text">${esc(textPost.text)}</div></div>`
                  : isVideo
                  ? `<video src="${objUrl}" playsinline muted loop autoplay preload="auto"></video>`
                  : `<img src="${objUrl}" alt="">`}
                <span class="prev-tag">${isText ? 'Chữ' : isVideo ? 'Video' : 'Ảnh'}</span>
              </div>
              <div class="compose-text">
                <textarea class="input" name="caption" maxlength="300" placeholder="${isText ? 'Thêm mô tả, #hashtag (không bắt buộc)' : 'Viết mô tả cho bài đăng của bạn...'}"></textarea>
                <div class="chips">
                  <button type="button" class="chip" data-ins="#"># Hashtag</button>
                  <button type="button" class="chip" data-ins="@">@ Nhắc tên</button>
                </div>
                <div class="muted small counter">0/300</div>
              </div>
            </div>
            ${isVideo ? `
            <div class="field cover-field"><span>Ảnh bìa</span>
              <input type="range" class="cover-range" min="0" max="100" value="5" step="0.1">
              <div class="muted small">Kéo để chọn khung hình làm ảnh bìa</div>
            </div>` : ''}
            <div class="field"><span>♫ Thêm nhạc</span>
              <div class="music-list">
                <label class="mrow"><input type="radio" name="track" value="" checked><span class="mt">${isVideo ? '🎙️ Âm thanh gốc của video' : '🔕 Không dùng nhạc'}</span></label>
                ${TRACKS.map((t) => `<label class="mrow"><input type="radio" name="track" value="${t.id}"><span class="mt">♫ ${esc(t.title)}<small>${esc(t.mood)} · Nhạc Hồng Lĩnh</small></span><button type="button" class="mprev" data-prev="${t.id}" aria-label="Nghe thử">▶</button></label>`).join('')}
                <label class="mrow"><input type="radio" name="track" value="__file"><span class="mt">📁 Chọn nhạc từ máy<small data-afile>MP3, M4A, WAV… tối đa 200MB</small></span></label>
              </div>
              <input class="vh" type="file" accept="audio/*" data-audio>
              <input class="input" name="music" maxlength="80" placeholder="Tên âm thanh (tự điền khi chọn nhạc)" style="margin-top:8px">
            </div>
            <div class="field"><span>Ai có thể xem bài đăng này</span>
              <div class="seg">
                <label><input type="radio" name="visibility" value="public" checked><span>🌏 Mọi người</span></label>
                <label><input type="radio" name="visibility" value="friends"><span>👥 Bạn bè</span></label>
                <label><input type="radio" name="visibility" value="private"><span>🔒 Chỉ mình tôi</span></label>
              </div>
            </div>
            <label class="switch-row"><span>💬 Cho phép bình luận</span>
              <input type="checkbox" name="allowComments" checked><i class="switch"></i></label>
            <div class="uploadbar" hidden><i></i></div>
            <div class="error"></div>
            <div class="compose-btns">
              <button class="btn btn-ghost" type="button" data-close>Hủy</button>
              <button class="btn btn-primary" type="submit">Đăng</button>
            </div>
          </form>
        </div>`
    );
    const previewer = new Audio();
    previewer.loop = true;
    entry.onClose = () => { objUrl && URL.revokeObjectURL(objUrl); previewer.pause(); };
    const form = $('.compose', entry.panel);
    let audioFile = null;
    const musicName = $('[name=music]', form);
    const audioInput = $('[data-audio]', form);
    $$('[data-prev]', form).forEach((b) =>
      b.addEventListener('click', (e) => {
        e.preventDefault();
        const src = trackUrl(b.dataset.prev);
        const playing = !previewer.paused && previewer.src.endsWith(src);
        $$('[data-prev]', form).forEach((x) => (x.textContent = '▶'));
        if (playing) return previewer.pause();
        previewer.src = src;
        previewer.play().then(() => (b.textContent = '⏸')).catch(() => toast('Không phát được nhạc thử'));
      })
    );
    $$('[name=track]', form).forEach((r) =>
      r.addEventListener('change', () => {
        if (r.value === '__file') return audioInput.click();
        const t = TRACKS.find((x) => x.id === r.value);
        musicName.value = t ? `${t.title} - Nhạc Hồng Lĩnh` : '';
      })
    );
    audioInput.addEventListener('change', () => {
      const f = audioInput.files[0];
      if (!f) return;
      if (!f.type.startsWith('audio/')) return toast('Vui lòng chọn file nhạc');
      audioFile = f;
      $('[data-afile]', form).textContent = f.name;
      musicName.value = f.name.replace(/\.[^.]+$/, '').slice(0, 80);
    });
    const ta = $('textarea', form);
    const submit = $('button[type=submit]', form);
    const counter = $('.counter', form);
    ta.addEventListener('input', () => (counter.textContent = ta.value.length + '/300'));
    $$('[data-ins]', form).forEach((b) =>
      b.addEventListener('click', () => {
        const pre = ta.value && !/\s$/.test(ta.value) ? ' ' : '';
        ta.value = (ta.value + pre + b.dataset.ins).slice(0, 300);
        ta.focus();
        ta.dispatchEvent(new Event('input'));
      })
    );

    const vid = isVideo && $('video', form);
    const range = $('.cover-range', form);
    if (vid && range) {
      range.addEventListener('input', () => {
        if (!vid.duration) return;
        vid.pause();
        vid.currentTime = (range.value / 100) * vid.duration;
      });
    }

    // Lấy khung hình hiện tại của video làm ảnh bìa
    function grabCover() {
      return new Promise((resolve) => {
        if (!vid || !vid.videoWidth) return resolve(null);
        try {
          const w = Math.min(720, vid.videoWidth);
          const h = Math.round((vid.videoHeight / vid.videoWidth) * w);
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(vid, 0, 0, w, h);
          c.toBlob((b) => resolve(b), 'image/jpeg', 0.82);
        } catch {
          resolve(null);
        }
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submit.disabled = true;
      submit.textContent = 'Đang đăng...';
      const bar = $('.uploadbar', form);
      bar.hidden = false;
      const fd = new FormData();
      if (isText) {
        fd.append('type', 'text');
        fd.append('text', textPost.text);
        fd.append('bg', String(textPost.bg));
      } else fd.append('media', file, file.name || (isVideo ? 'video.mp4' : 'image.jpg'));
      fd.append('caption', ta.value);
      fd.append('music', musicName.value);
      const track = $('[name=track]:checked', form).value;
      if (track === '__file' && audioFile) fd.append('audio', audioFile, audioFile.name);
      else if (track && track !== '__file') fd.append('track', track);
      previewer.pause();
      fd.append('visibility', $('[name=visibility]:checked', form).value);
      fd.append('allowComments', $('[name=allowComments]', form).checked ? '1' : '0');
      const cover = await grabCover();
      if (cover) fd.append('cover', cover, 'cover.jpg');

      const fail = (msg) => {
        $('.error', form).textContent = msg;
        submit.disabled = false;
        submit.textContent = 'Đăng';
      };
      const done = () => {
        toast('Đăng bài thành công!');
        closeAllPanels();
        state.tab = 'foryou';
        $$('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === 'foryou'));
        showView('home');
        loadFeed();
      };
      if (state.local) {
        $('i', bar).style.width = '60%';
        api('/api/posts', { method: 'POST', form: fd }).then(done).catch((err) => fail(err.message));
        return;
      }
      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'api/posts');
      xhr.setRequestHeader('Authorization', 'Bearer ' + state.token);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) $('i', bar).style.width = (ev.loaded / ev.total) * 100 + '%';
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) done();
        else fail(data.error || 'Đăng bài thất bại');
      };
      xhr.onerror = () => fail('Mất kết nối, vui lòng thử lại');
      xhr.send(fd);
    });
  }

  /* Bảng lựa chọn nhanh (kiểu action sheet) */
  function actionSheet(title, items) {
    const wrap = document.createElement('div');
    wrap.className = 'asheet-wrap';
    wrap.innerHTML = `<div class="asheet">
      ${title ? `<div class="asheet-title">${esc(title)}</div>` : ''}
      ${items.map((it, i) => `<button type="button" data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.label}</button>`).join('')}
      <button type="button" class="cancel" data-i="-1">Hủy</button></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b && e.target !== wrap) return;
      wrap.remove();
      const it = b && items[Number(b.dataset.i)];
      if (it) it.run();
    });
  }

  async function deletePost(p) {
    actionSheet('Xóa bài đăng này? Không thể hoàn tác.', [
      {
        label: 'Xóa',
        danger: true,
        run: async () => {
          try {
            await api('/api/posts/' + p.id, { method: 'DELETE' });
            toast('Đã xóa bài đăng');
            closeAllPanels();
            loadFeed();
            if (state.view === 'profile') showView('profile');
          } catch (err) {
            toast(err.message);
          }
        },
      },
    ]);
  }

  async function downloadMedia(p) {
    const ext = p.type === 'video' ? 'mp4' : 'jpg';
    const name = `honglinh-${p.author.username}-${p.id}.${ext}`;
    try {
      const blob = await (await fetch(p.media)).blob();
      const file = new File([blob], name, { type: blob.type || (p.type === 'video' ? 'video/mp4' : 'image/jpeg') });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('Đang tải về máy...');
    } catch {
      window.open(p.media, '_blank');
    }
  }

  function postMenu(p) {
    const link = `${location.href.split('#')[0]}#/p/${p.id}`;
    const items = [
      {
        label: '🔗 Sao chép liên kết',
        run: () => navigator.clipboard.writeText(link).then(() => toast('Đã sao chép liên kết'), () => toast(link)),
      },
    ];
    if (p.media && p.type !== 'text' && p.type !== 'live') {
      items.unshift({ label: p.type === 'video' ? '⬇️ Tải video về máy' : '⬇️ Tải ảnh về máy', run: () => downloadMedia(p) });
    }
    if (p.isMine) items.push({ label: '🗑️ Xóa bài đăng', danger: true, run: () => deletePost(p) });
    actionSheet(p.isMine ? 'Bài đăng của bạn' : '', items);
  }

  /* ------------------------------------------------------------ */
  /* Bình luận                                                    */
  /* ------------------------------------------------------------ */
  let sheetPostId = null;
  function commentRow(c) {
    return `<div class="row">${avatarHtml(c.author)}<div class="grow">
      <div class="sub">${esc(c.author.name)} · @${esc(c.author.username)}</div>
      <div class="ctext">${esc(c.text)}</div>
      <div class="sub small">${timeAgo(c.createdAt)}</div></div></div>`;
  }
  async function openComments(id) {
    sheetPostId = id;
    const p = postCache.get(id);
    $('#sheet-title').textContent = `${fmt(p ? p.comments : 0)} bình luận`;
    $('#sheet-list').innerHTML = '<div class="empty-c">Đang tải...</div>';
    $('#sheet-backdrop').hidden = false;
    $('#sheet').classList.add('open');
    try {
      const { comments } = await api(`/api/posts/${id}/comments`);
      $('#sheet-list').innerHTML = comments.length
        ? comments.map(commentRow).join('')
        : '<div class="empty-c">Hãy là người đầu tiên bình luận!</div>';
    } catch (err) {
      $('#sheet-list').innerHTML = `<div class="empty-c">${esc(err.message)}</div>`;
    }
  }
  function closeComments() {
    $('#sheet').classList.remove('open');
    $('#sheet-backdrop').hidden = true;
    sheetPostId = null;
  }
  $('#sheet-close').addEventListener('click', closeComments);
  $('#sheet-backdrop').addEventListener('click', closeComments);
  $('#sheet-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireLogin()) return;
    const input = $('#sheet-input');
    const text = input.value.trim();
    if (!text || !sheetPostId) return;
    try {
      const { comment, post } = await api(`/api/posts/${sheetPostId}/comments`, { method: 'POST', body: { text } });
      input.value = '';
      const list = $('#sheet-list');
      if ($('.empty-c', list)) list.innerHTML = '';
      list.insertAdjacentHTML('afterbegin', commentRow(comment));
      updatePost(post);
      $('#sheet-title').textContent = `${fmt(post.comments)} bình luận`;
    } catch (err) {
      toast(err.message);
    }
  });

  /* ------------------------------------------------------------ */
  /* Tìm kiếm                                                     */
  /* ------------------------------------------------------------ */
  function thumbHtml(p, cls = '') {
    if (p.type === 'text')
      return `<div class="${cls} textcard thumbcard bg-${p.bg || 0}"><div class="tc-text">${esc((p.text || '').slice(0, 80))}</div></div>`;
    if (p.cover || p.type !== 'video') return `<img class="${cls}" src="${esc(p.cover || p.media)}" alt="" loading="lazy">`;
    const src = p.media.startsWith('blob:') ? p.media : p.media + '#t=0.1';
    return `<video class="${cls}" src="${esc(src)}" muted preload="metadata" playsinline></video>`;
  }
  function gridHtml(posts) {
    return `<div class="grid">${posts
      .map(
        (p, i) => `<div class="cell" data-i="${i}">
          ${thumbHtml(p)}
          <span class="kind">${p.visibility === 'private' ? '🔒 ' : p.visibility === 'friends' ? '👥 ' : ''}${p.type === 'video' ? '▶' : p.type === 'text' ? 'Aa' : '🖼'}</span>
          <span class="views">♥ ${fmt(p.likes)}</span></div>`
      )
      .join('')}</div>`;
  }
  function bindGrid(root, posts) {
    $$('.cell', root).forEach((c) => c.addEventListener('click', () => openPlayer(posts, Number(c.dataset.i))));
  }

  function userRow(u) {
    const btn = u.isMe
      ? ''
      : `<button class="btn-follow ${u.followed ? 'done' : ''}" data-follow="${esc(u.username)}" type="button">${
          u.followed ? (u.followsYou ? 'Bạn bè' : 'Đang follow') : u.followsYou ? 'Follow lại' : 'Follow'
        }</button>`;
    return `<div class="row" data-user="${esc(u.username)}">${avatarHtml(u)}<div class="grow">
      <div class="title">${esc(u.name)}</div><div class="sub">@${esc(u.username)} · ${fmt(u.followers)} follower</div></div>${btn}</div>`;
  }
  function bindUserRows(root, onChange) {
    root.addEventListener('click', async (e) => {
      const fb = e.target.closest('[data-follow]');
      if (fb) {
        const u = await doFollow(fb.dataset.follow);
        if (u) {
          fb.outerHTML = userRow(u).match(/<button[\s\S]*<\/button>/)[0];
          onChange && onChange();
        }
        return;
      }
      const row = e.target.closest('[data-user]');
      if (row) openUser(row.dataset.user);
    });
  }

  function openSearch(preset) {
    const entry = openPanel(
      `<div class="search-bar"><button class="back" data-close type="button">‹</button>
        <input class="input" type="search" placeholder="Tìm người dùng, video, âm thanh..." autofocus></div>
       <div class="panel-body"><div class="muted small">Nhập từ khóa để tìm kiếm</div></div>`
    );
    const input = $('input', entry.panel);
    const body = $('.panel-body', entry.panel);
    let timer;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const q = input.value.trim();
        if (!q) { body.innerHTML = '<div class="muted small">Nhập từ khóa để tìm kiếm</div>'; return; }
        try {
          const { users, posts } = await api('/api/search?q=' + encodeURIComponent(q));
          body.innerHTML =
            (users.length ? `<div class="section-title">Người dùng</div><div class="ulist">${users.map(userRow).join('')}</div>` : '') +
            (posts.length ? `<div class="section-title">Video & hình ảnh</div>${gridHtml(posts)}` : '') +
            (!users.length && !posts.length ? '<div class="muted">Không tìm thấy kết quả</div>' : '');
          const ul = $('.ulist', body);
          if (ul) bindUserRows(ul);
          bindGrid(body, posts);
        } catch (err) {
          body.innerHTML = `<div class="error">${esc(err.message)}</div>`;
        }
      }, 250);
    });
    if (typeof preset === 'string' && preset) {
      input.value = preset;
      input.dispatchEvent(new Event('input'));
    } else setTimeout(() => input.focus(), 50);
  }

  /* ------------------------------------------------------------ */
  /* Bạn bè                                                       */
  /* ------------------------------------------------------------ */
  async function renderFriends() {
    const body = $('#friends-body');
    body.innerHTML = '<div class="muted">Đang tải...</div>';
    try {
      const { users } = await api('/api/users');
      const friends = users.filter((u) => u.followed && u.followsYou);
      const following = users.filter((u) => u.followed && !u.followsYou);
      const followers = users.filter((u) => !u.followed && u.followsYou);
      const suggest = users.filter((u) => !u.followed && !u.followsYou);
      const sec = (title, list) => (list.length ? `<div class="section-title">${title}</div>${list.map(userRow).join('')}` : '');
      body.innerHTML =
        (state.me ? '' : `<div class="row"><div class="grow muted">Đăng nhập để kết bạn và follow mọi người</div><button class="btn btn-primary" data-login type="button">Đăng nhập</button></div>`) +
        sec('Bạn bè', friends) +
        sec('Follow bạn', followers) +
        sec('Đang follow', following) +
        sec('Gợi ý cho bạn', suggest) +
        (users.length ? '' : '<div class="muted">Chưa có người dùng nào khác.</div>');
      const lb = $('[data-login]', body);
      if (lb) lb.addEventListener('click', openAuth);
    } catch (err) {
      body.innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  }
  bindUserRows($('#friends-body'), () => setTimeout(renderFriends, 300));

  /* ------------------------------------------------------------ */
  /* Hộp thư                                                      */
  /* ------------------------------------------------------------ */
  const NOTI_TEXT = {
    like: 'đã thích bài đăng của bạn',
    comment: 'đã bình luận',
    follow: 'đã bắt đầu follow bạn',
    save: 'đã lưu bài đăng của bạn',
    share: 'đã chia sẻ bài đăng của bạn',
    live: '🔴 đang phát trực tiếp',
  };
  async function renderInbox() {
    const body = $('#inbox-body');
    if (!state.me) {
      body.innerHTML = `<div class="empty">${I.icon('mail')}<div>Đăng nhập để xem thông báo và tin nhắn</div>
        <button class="btn btn-primary" data-login type="button">Đăng nhập</button></div>`;
      $('[data-login]', body).addEventListener('click', openAuth);
      return;
    }
    body.innerHTML = '<div class="muted">Đang tải...</div>';
    try {
      const { notifications } = await api('/api/inbox');
      body.innerHTML = notifications.length
        ? `<div class="section-title">Hoạt động</div>` +
          notifications
            .map(
              (n) => `<div class="row ${n.read ? '' : 'unread'}" data-noti-user="${esc(n.from.username)}" ${n.type === 'live' ? 'data-live' : ''} ${n.post ? `data-post="${n.post.id}"` : ''}>
            ${avatarHtml(n.from)}<div class="grow"><div class="title">${esc(n.from.name)}</div>
            <div class="sub">${NOTI_TEXT[n.type] || ''}${n.text ? ': ' + esc(n.text) : ''} · ${timeAgo(n.createdAt)}</div></div>
            ${n.post ? thumbHtml(n.post, 'thumb') : ''}
          </div>`
            )
            .join('')
        : `<div class="empty">${I.icon('mail')}<div>Chưa có thông báo nào</div></div>`;
      api('/api/inbox/read', { method: 'POST' }).then(checkUnread).catch(() => {});
    } catch (err) {
      body.innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  }
  $('#inbox-body').addEventListener('click', async (e) => {
    const row = e.target.closest('[data-noti-user]');
    if (!row) return;
    if (row.dataset.live !== undefined) {
      try {
        const { lives } = await api('/api/lives');
        const l = lives.find((x) => x.host.username === row.dataset.notiUser);
        return l ? openLiveViewer(l.id) : toast('Phiên trực tiếp đã kết thúc');
      } catch (err) { return toast(err.message); }
    }
    if (row.dataset.post && (e.target.closest('.thumb') || e.target.closest('.grow'))) {
      try {
        openPlayer([await api('/api/posts/' + row.dataset.post)]);
      } catch (err) { toast(err.message); }
    } else openUser(row.dataset.notiUser);
  });

  async function checkUnread() {
    if (!state.token) { $('#inbox-dot').hidden = true; return; }
    try {
      const { unread } = await api('/api/inbox/unread');
      $('#inbox-dot').hidden = !unread;
    } catch {}
  }
  setInterval(checkUnread, 30000);

  /* ------------------------------------------------------------ */
  /* Hồ sơ                                                        */
  /* ------------------------------------------------------------ */
  async function renderProfile(root, username, { inPanel = false } = {}) {
    root.innerHTML = '<div class="panel-body muted">Đang tải...</div>';
    let data;
    try {
      data = await api('/api/users/' + encodeURIComponent(username));
    } catch (err) {
      root.innerHTML = `<div class="panel-body error">${esc(err.message)}</div>`;
      return;
    }
    const u = data.user;
    let tab = 'posts';
    const actions = u.isMe
      ? `<button class="btn btn-primary" data-upload type="button">＋ Đăng video</button><button class="btn btn-ghost" data-edit type="button">Sửa hồ sơ</button><button class="btn btn-ghost btn-icon" data-menu type="button" aria-label="Cài đặt">☰</button>`
      : `<button class="btn ${u.followed ? 'btn-ghost' : 'btn-primary'}" data-pfollow type="button">${u.followed ? 'Đang follow' : 'Follow'}</button>`;
    root.innerHTML = `
      <div class="profile-cover">
        <div class="top-actions">
          ${inPanel ? '<button class="back" data-close type="button" style="font-size:26px">‹</button>' : '<span></span>'}
          <span class="handle">@${esc(u.username)}</span>
          ${u.isMe ? '<button data-upload type="button" class="head-plus" aria-label="Đăng bài">＋</button>' : '<span></span>'}
        </div>
        ${avatarHtml(u, 'big-avatar')}
        <div class="pname">${esc(u.name)}</div>
        <div class="stats">
          <div><b>${fmt(u.followingCount)}</b><span>Đang follow</span></div>
          <div><b>${fmt(u.followers)}</b><span>Follower</span></div>
          <div><b>${fmt(u.likes)}</b><span>Thích</span></div>
        </div>
        <div class="profile-actions">${actions}</div>

        ${u.bio ? `<div class="bio">${esc(u.bio)}</div>` : ''}
      </div>
      <div class="ptabs">
        <button class="active" data-ptab="posts" type="button">Bài đăng (${u.posts})</button>
        ${u.isMe ? `<button data-ptab="saved" type="button">Đã lưu</button><button data-ptab="liked" type="button">Đã thích</button>` : ''}
      </div>
      <div class="pgrid"></div>`;
    const drawGrid = () => {
      const list = data[tab];
      const g = $('.pgrid', root);
      g.innerHTML = list.length
        ? gridHtml(list) +
          (tab === 'posts' && u.isMe ? '<div style="text-align:center;padding:18px"><button class="btn btn-primary" data-upload2 type="button">＋ Đăng thêm video / ảnh</button></div>' : '')
        : `<div class="empty" style="padding:40px 20px;height:auto">${
            tab === 'posts'
              ? u.isMe
                ? `${I.plusButton()}<div><b>Chia sẻ video đầu tiên của bạn</b></div><button class="btn btn-primary" data-upload2 type="button">＋ Đăng video</button>`
                : 'Chưa có bài đăng'
              : 'Chưa có mục nào'
          }</div>`;
      const up2 = $('[data-upload2]', g);
      if (up2) up2.addEventListener('click', () => showView('upload'));
      bindGrid(g, list);
    };
    drawGrid();
    $$('[data-ptab]', root).forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.ptab;
        $$('[data-ptab]', root).forEach((x) => x.classList.toggle('active', x === b));
        drawGrid();
      })
    );
    const on = (sel, fn) => { const el = $(sel, root); if (el) el.addEventListener('click', fn); };
    on('[data-edit]', () => openEditProfile(() => renderProfile(root, username, { inPanel })));
    $$('[data-upload]', root).forEach((b) => b.addEventListener('click', () => showView('upload')));
    on('[data-menu]', () =>
      actionSheet('@' + u.username, [
        { label: '✏️ Sửa hồ sơ', run: () => openEditProfile(() => renderProfile(root, username, { inPanel })) },
        { label: '👤 Tạo tài khoản mới', run: () => switchAccount('register') },
        { label: '🔁 Chuyển tài khoản khác', run: () => switchAccount('login') },
        ...(isStandalone() ? [] : [{ label: '📲 Cài ứng dụng Hồng Lĩnh', run: () => doInstall() }]),
        { label: '🚪 Đăng xuất', danger: true, run: () => logout() },
      ])
    );
    on('[data-pfollow]', async () => {
      const r = await doFollow(u.username);
      if (r) renderProfile(root, username, { inPanel });
    });
  }

  async function logout(silent) {
    try { await api('/api/logout', { method: 'POST' }); } catch {}
    setSession('', null);
    if (!silent) toast('Đã đăng xuất');
    closeAllPanels();
    showView('profile');
    loadFeed();
  }
  async function switchAccount(mode) {
    await logout(true);
    const body = $('#profile-body');
    body.innerHTML = '<div class="panel-body"></div>';
    mountAuth($('.panel-body', body), () => showView('profile'), mode);
  }

  function openUser(username) {
    if (state.me && username === state.me.username && !overlayStack.length) return showView('profile');
    const entry = openPanel('<div class="panel-body" style="padding:0"></div>');
    renderProfile($('.panel-body', entry.panel), username, { inPanel: true });
  }

  function openEditProfile(onSaved) {
    const me = state.me;
    const entry = openPanel(
      panelHead('Sửa hồ sơ') +
        `<div class="panel-body"><form class="edit-form">
          <div style="text-align:center;margin-bottom:16px">
            <label style="cursor:pointer;display:inline-block">
              <span class="ava-prev">${avatarHtml(me, 'big-avatar avatar')}</span>
              <input type="file" name="avatar" accept="image/*" hidden>
              <div class="small" style="color:var(--gold-2);margin-top:6px">Đổi ảnh đại diện</div>
            </label>
          </div>
          <label class="field"><span>Tên hiển thị</span><input class="input" name="name" maxlength="40" value="${esc(me.name)}"></label>
          <label class="field"><span>Tiểu sử</span><textarea class="input" name="bio" maxlength="160">${esc(me.bio || '')}</textarea></label>
          <div class="error"></div>
          <button class="btn btn-gold btn-block" type="submit">Lưu</button>
        </form></div>`
    );
    const form = $('.edit-form', entry.panel);
    const fi = $('input[type=file]', form);
    fi.addEventListener('change', () => {
      if (fi.files[0]) $('.ava-prev', form).innerHTML = `<img class="big-avatar avatar" src="${URL.createObjectURL(fi.files[0])}" style="width:96px;height:96px">`;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const fd = new FormData(form);
        if (!fi.files[0]) fd.delete('avatar');
        state.me = await api('/api/me', { method: 'POST', form: fd });
        toast('Đã cập nhật hồ sơ');
        closePanel();
        onSaved && onSaved();
        loadFeed();
      } catch (err) {
        $('.error', form).textContent = err.message;
      }
    });
  }

  /* ------------------------------------------------------------ */
  /* Cài ứng dụng (PWA)                                           */
  /* ------------------------------------------------------------ */
  let installPrompt = null;
  const isStandalone = () =>
    matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function installHtml() {
    return isStandalone() ? '' : '<button class="install-btn" data-install type="button">📲 Cài ứng dụng Hồng Lĩnh</button>';
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    $$('[data-install]').forEach((b) => b.remove());
    toast('Đã cài ứng dụng Hồng Lĩnh');
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-install]')) doInstall();
  });
  async function doInstall() {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => {});
      installPrompt = null;
    } else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      toast('Trên iPhone: mở bằng Safari, bấm nút Chia sẻ rồi chọn "Thêm vào MH chính"');
    } else {
      toast('Mở menu trình duyệt (⋮) và chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính"');
    }
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ------------------------------------------------------------ */
  /* Điều hướng                                                   */
  /* ------------------------------------------------------------ */
  function showView(name) {
    if (name === 'upload') {
      if (!requireLogin()) return;
      return openUpload();
    }
    closeAllPanels();
    closeComments();
    state.view = name;
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'friends') renderFriends();
    if (name === 'inbox') renderInbox();
    if (name === 'profile') {
      const body = $('#profile-body');
      if (state.me) renderProfile(body, state.me.username);
      else {
        body.innerHTML = '<div class="panel-body"></div>';
        mountAuth($('.panel-body', body), () => showView('profile'));
      }
    }
    refreshPlayback();
  }

  $$('.nav-item').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.view === 'home' && state.view === 'home') loadFeed();
      else showView(b.dataset.view);
    })
  );

  async function handleHash() {
    const m = /^#\/(p|u)\/(.+)$/.exec(location.hash);
    if (!m) return;
    try {
      if (m[1] === 'p') openPlayer([await api('/api/posts/' + encodeURIComponent(m[2]))]);
      else openUser(decodeURIComponent(m[2]));
    } catch (err) {
      toast(err.message);
    }
  }
  window.addEventListener('hashchange', handleHash);

  /* ------------------------------------------------------------ */
  /* Khởi động                                                    */
  /* ------------------------------------------------------------ */
  function mountStaticIcons() {
    $('#brand').innerHTML = `${I.logo()}<div class="logo-text">${I.ornament(false)}<h2>Hồng Lĩnh</h2>${I.ornament(true)}</div>`;
    $$('.ni').forEach((el) => {
      const k = el.dataset.icon;
      el.innerHTML = k === 'plus' ? I.plusButton() : I.icon(k);
    });
  }

  async function detectMode() {
    try {
      const r = await fetch('api/feed?tab=foryou', { cache: 'no-store' });
      const ct = r.headers.get('content-type') || '';
      if (r.ok && ct.includes('json') && Array.isArray((await r.json()).posts)) return;
    } catch {}
    state.local = true;
    await window.HLLocalApi.init();
  }

  async function init() {
    mountStaticIcons();
    await detectMode();
    if (state.token) {
      try {
        state.me = await api('/api/me');
      } catch {
        setSession('', null);
      }
    }
    checkUnread();
    await loadFeed();
    handleHash();
  }
  init();
})();
