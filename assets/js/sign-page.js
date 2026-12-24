/* 트루스코리아: 서명운동 화면(sign.html)의 안내 부분 (옛 서명 화면을 옮긴 것)
   - 참가 신청 인원: [data-sg-stats="파일"](없으면 data/sign-stats.json) {count, goal, as_of}을 읽어 숫자 칸과 ‘N명 남았습니다’를 맞추고, 화면에 들어올 때 한 번 세어 올립니다.
     숫자는 GitHub Actions가 매시간 구글 설문 응답 수(웹에 게시한 ‘숫자’ 탭)를 읽어 고칩니다(scripts/update-sign-counts.mjs, data/sign-sources.json).
     게시 주소가 없는 서명운동은 관리자가 파일의 숫자와 날짜를 직접 고칩니다.
     data-sg-hide-empty가 있는 칸은 숫자가 있을 때만 보입니다([data-sg-final-left]도 함께).
     파일을 읽지 못하거나 자바스크립트가 꺼져 있으면 sign.html에 적힌 숫자가 그대로 보입니다.
   - 명단: data/sign-list.json의 people[]을 9명씩 보여 줍니다. 9명보다 많을 때만 ‘이전/다음 명단’ 단추가 나옵니다.
   - 유튜브: [data-yt] 칸의 영상은 누를 때만 youtube-nocookie에서 불러옵니다(그 전에는 사이트 안 그림만 보임).
   - 공유: 숫자 아래 ‘카카오톡 공유 · 링크 복사 · QR 코드 보기’ (자바스크립트가 꺼져 있으면 숨김)
   - ‘움직임 줄이기’면 세어 올리지 않고 바로 숫자를 씁니다. 화면에 넣는 글자는 모두 textContent로 넣습니다. */
(function () {
  'use strict';
  var YT_RE = /^[A-Za-z0-9_-]{11}$/;
  var ROOT = (function () {
    var s = document.querySelector('script[src*="sign-page.js"]');
    return s ? s.getAttribute('src').replace(/assets\/js\/sign-page\.js.*$/, '') : '';
  })();

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function isInt(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n; }
  function reduced() { return typeof window.TKMotionReduced === 'function' ? window.TKMotionReduced() : false; }
  function getJSON(path) {
    if (!window.fetch) return Promise.reject(new Error('no fetch'));
    return fetch(ROOT + path, { cache: 'no-cache', credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }
  function onceVisible(node, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { io.disconnect(); fn(); return; }
    }, { threshold: 0.4 });
    io.observe(node);
  }

  /* ---------- 참가 신청 인원 ---------- */
  function padDigits(n) { return String(n); }
  function buildTiles(box, n) {
    while (box.firstChild) box.removeChild(box.firstChild);
    var s = padDigits(n), tiles = [];
    for (var i = 0; i < s.length; i++) {
      var t = el('span', 'sg-tile', s.charAt(i));
      box.appendChild(t);
      tiles.push(t);
      var rest = s.length - i - 1;
      if (rest && rest % 3 === 0) box.appendChild(el('span', 'sg-tiles__sep', ','));
    }
    return tiles;
  }
  /* 세어 올리는 동안 앞자리의 0은 흐리게 보입니다(자리 수가 바뀌어 숫자가 흔들리지 않게) */
  function setTiles(tiles, n) {
    var s = String(n), lead = true;
    while (s.length < tiles.length) s = '0' + s;
    for (var i = 0; i < tiles.length; i++) {
      var ch = s.charAt(i);
      if (ch !== '0' || i === tiles.length - 1) lead = false;
      tiles[i].textContent = ch;
      tiles[i].classList.toggle('is-lead', lead);
    }
  }
  function animate(D, step) {
    if (reduced() || !window.requestAnimationFrame) { step(1); return; }
    var t0 = null;
    function f(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / D);
      step(1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(f);
    }
    step(0);
    requestAnimationFrame(f);
  }
  function asOfText(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    return m ? m[1] + '년 ' + Number(m[2]) + '월 ' + Number(m[3]) + '일' : null;
  }
  function goalText(g) {
    if (g % 10000 === 0) return fmt(g / 10000) + '만 명';
    return fmt(g) + '명';
  }
  function initStats() {
    var box = document.querySelector('[data-sg-stats]');
    if (!box) return;
    var tilesBox = box.querySelector('[data-sg-tiles]');
    var sr = box.querySelector('[data-sg-count-sr]');
    var asof = box.querySelector('[data-sg-asof]');
    var left = document.querySelector('[data-sg-left]');
    var goalEl = document.querySelector('[data-sg-goal-text]');
    var path = box.getAttribute('data-sg-stats') || 'data/sign-stats.json';
    getJSON(path).then(function (d) {
      if (!d || !isInt(d.count)) return;
      var count = d.count;
      if (box.hasAttribute('data-sg-hide-empty')) {
        box.hidden = false;
        var fl = document.querySelectorAll('[data-sg-final-left]');
        for (var i = 0; i < fl.length; i++) fl[i].hidden = false;
      }
      var goal = isInt(d.goal) && d.goal > 0 ? d.goal : null;
      var date = asOfText(d.as_of);
      if (date && asof) asof.textContent = date;
      if (sr) sr.textContent = fmt(count) + '명';
      var tiles = buildTiles(tilesBox, count);
      if (goal) {
        if (goalEl) goalEl.textContent = goalText(goal);
        if (left) left.textContent = fmt(Math.max(0, goal - count));
      }
      if (count < 2 || reduced()) return;
      setTiles(tiles, 0);
      onceVisible(tilesBox, function () {
        animate(1400, function (e) { setTiles(tiles, Math.round(count * e)); });
      });
    }).catch(function () { /* sign.html에 적힌 숫자를 그대로 둡니다 */ });
  }

  /* ---------- 명단 (9명씩) ---------- */
  function initList() {
    var wrap = document.querySelector('[data-sg-list]');
    if (!wrap) return;
    var grid = wrap.querySelector('[data-sg-list-grid]');
    var nav = wrap.querySelector('[data-sg-list-nav]');
    var prev = wrap.querySelector('[data-sg-list-prev]');
    var next = wrap.querySelector('[data-sg-list-next]');
    var status = wrap.querySelector('[data-sg-list-status]');
    getJSON('data/sign-list.json').then(function (d) {
      var people = (d && d.people && d.people.length ? d.people : []).filter(function (p) {
        return p && typeof p.name === 'string' && p.name.trim() && typeof p.img === 'string' && /^assets\/img\/[A-Za-z0-9_./-]+$/.test(p.img) && p.img.indexOf('..') < 0;
      });
      if (!people.length) return;
      var per = isInt(d.per_page) && d.per_page > 0 ? d.per_page : 9;
      var pages = Math.ceil(people.length / per), cur = 0;
      function render(focusBtn) {
        while (grid.firstChild) grid.removeChild(grid.firstChild);
        people.slice(cur * per, cur * per + per).forEach(function (p) {
          var li = el('li', 'sg-person');
          var img = el('img', 'sg-person__img');
          img.src = ROOT + p.img;
          img.width = isInt(p.w) ? p.w : 230;
          img.height = isInt(p.h) ? p.h : 348;
          img.alt = p.name.trim() + ' 의원 사진';
          img.loading = 'lazy';
          img.decoding = 'async';
          li.appendChild(img);
          grid.appendChild(li);
        });
        if (pages > 1) {
          prev.disabled = cur === 0;
          next.disabled = cur === pages - 1;
          status.textContent = (cur + 1) + ' / ' + pages + '쪽';
          if (focusBtn && focusBtn.disabled) (focusBtn === prev ? next : prev).focus();
        }
      }
      if (pages > 1) {
        nav.hidden = false;
        prev.addEventListener('click', function () { if (cur > 0) { cur--; render(prev); } });
        next.addEventListener('click', function () { if (cur < pages - 1) { cur++; render(next); } });
      }
      render();
    }).catch(function () { /* sign.html에 적힌 9명을 그대로 둡니다 */ });
  }

  /* ---------- 유튜브: 누를 때만 불러오기 ---------- */
  function initVideos() {
    var boxes = document.querySelectorAll('[data-yt]');
    for (var i = 0; i < boxes.length; i++) (function (box) {
      var id = box.getAttribute('data-yt');
      var v = box.querySelector('.sg-video');
      var link = v && v.querySelector('.sg-video__link');
      if (!YT_RE.test(id || '') || !link) return;
      var title = v.getAttribute('data-yt-title') || '영상';
      var b = el('button', 'sg-video__link');
      b.type = 'button';
      while (link.firstChild) b.appendChild(link.firstChild);
      var label = b.querySelector('.sg-video__label');
      if (label) label.textContent = '영상 재생 (유튜브)';
      var note = b.querySelector('.sg-video__note');
      if (note) note.parentNode.removeChild(note);
      link.parentNode.replaceChild(b, link);
      b.addEventListener('click', function () {
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1';
        f.title = '영상: ' + title;
        f.width = '560'; f.height = '315';
        f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
        f.setAttribute('allowfullscreen', '');
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        v.replaceChild(f, b);
        try { f.focus(); } catch (e) {}
      });
    })(boxes[i]);
  }

  /* ---------- 공유: 카카오톡 · 링크 복사 · QR ----------
     카카오 SDK 키가 없으므로, 휴대전화의 ‘공유하기’ 창(navigator.share)이 있으면 그 창을 열고(카카오톡을 고를 수 있음),
     없으면 주소를 복사한 뒤 카카오톡 대화방에 붙여 넣으시도록 알려 드립니다.
     QR 코드는 누를 때 assets/vendor/qrcode-generator 를 불러와 브라우저 안에서 만듭니다(바깥으로 보내는 것 없음). */
  var toastTimer = null;
  function toast(text) {
    var t = document.getElementById('sg-toast');
    if (!t) return;
    if (toastTimer) clearTimeout(toastTimer);
    t.classList.remove('is-on');
    t.textContent = '';
    setTimeout(function () {
      t.textContent = text;
      t.classList.add('is-on');
      toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 5000);
    }, 60);
  }
  function pageUrl() { return location.href.split('#')[0]; }
  function copyLink(okText) {
    var url = pageUrl();
    var done = function (ok) { toast(ok ? okText : '복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요: ' + url); };
    if (window.TKCopy) window.TKCopy(url, null, done); else done(false);
  }
  var QR_SRC = 'assets/vendor/qrcode-generator/qrcode.js?v=20261019a';
  var qrLoading = null;
  function loadQr() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (qrLoading) return qrLoading;
    qrLoading = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = ROOT + QR_SRC;
      sc.onload = function () { window.qrcode ? resolve(window.qrcode) : reject(new Error('qr')); };
      sc.onerror = function () { qrLoading = null; reject(new Error('qr')); };
      document.head.appendChild(sc);
    });
    return qrLoading;
  }
  function toggleQr(btn) {
    var panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel) return;
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var label = btn.querySelector('[data-qr-label]');
    if (label) label.textContent = open ? 'QR 코드 접기' : 'QR 코드 보기';
    panel.hidden = !open;
    if (!open) return;
    var box = panel.querySelector('[data-qr-box]');
    var urlEl = panel.querySelector('[data-qr-url]');
    var url = pageUrl();
    if (urlEl) urlEl.textContent = url;
    if (box.getAttribute('data-for') === url) return;
    loadQr().then(function (qrcode) {
      var qr = qrcode(0, 'M');
      qr.addData(url, 'Byte');
      qr.make();
      var img = el('img');
      img.src = qr.createDataURL(8, 4);
      img.alt = '이 서명운동 화면 주소의 QR 코드';
      img.width = 220; img.height = 220;
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(img);
      box.setAttribute('data-for', url);
    }).catch(function () {
      while (box.firstChild) box.removeChild(box.firstChild);
      box.appendChild(el('p', null, 'QR 코드를 만들지 못했습니다. 아래 주소를 알려 주세요.'));
    });
  }
  function initShare() {
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-share]') : null;
      if (!b) return;
      var kind = b.getAttribute('data-share');
      if (kind === 'copy') { copyLink('링크를 복사했습니다. 붙여 넣을 곳에 붙여 넣어 주세요.'); return; }
      if (kind === 'qr') { toggleQr(b); return; }
      if (kind === 'kakao') {
        var kakaoMsg = '링크를 복사했습니다. 카카오톡 대화방에 붙여 넣어 주세요.';
        if (navigator.share) {
          navigator.share({ title: document.title, text: '국회해산 서명운동에 함께해 주세요.', url: pageUrl() }).catch(function (e) {
            if (!e || e.name !== 'AbortError') copyLink(kakaoMsg);
          });
        } else {
          copyLink(kakaoMsg);
        }
      }
    });
  }

  function init() { initStats(); initShare(); initList(); initVideos(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
