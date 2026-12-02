(function () {
  "use strict";

  var S = window.SHOW;
  var TBD = "추후 공개";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 받침에 따라 을/를 고르기
  function eul(word) {
    var code = word.charCodeAt(word.length - 1) - 0xac00;
    if (code < 0 || code > 11171) return "를";
    return code % 28 === 0 ? "를" : "을";
  }

  /* 추적 이벤트 (GA4 이벤트 이름 기준). 실제 연동 전에는 dataLayer 와 콘솔에만 남깁니다. */
  function track(name, params) {
    window.dataLayer = window.dataLayer || [];
    var payload = Object.assign({ event: name }, params || {});
    window.dataLayer.push(payload);
    if (window.console && console.debug) console.debug("[track]", name, params || {});
  }

  /* 데이터 채우기 */
  function path(obj, key) {
    return key.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, obj);
  }
  $$("[data-fill]").forEach(function (el) {
    var v = path(S, el.getAttribute("data-fill"));
    el.textContent = v || TBD;
    if (!v) el.classList.add("is-tbd");
  });

  /* 상단 계측기: 산소 잔여량과 심장 박동
     - 처음 열면 산소는 100%에서 현재 수치까지 떨어지고, 심박은 안정 상태에서 올라감
     - 이후에는 페이지를 내릴수록 산소가 줄고 심박이 빨라짐 */
  (function vitals() {
    var bar = $(".bar");
    var o2 = $("[data-meter-o2]");
    var hr = $("[data-meter-hr]");
    if (!bar || !o2 || !hr) return;
    var H = S.heart || { rest: 72, start: 96, end: 124 };
    var o2Num = $$("[data-o2]"), hrNum = $("[data-hr]", hr);
    var o2Cells = $$(".meter__cells i", o2), hrCells = $$(".meter__cells i", hr);
    var lastO2 = null, lastHr = null, dropTimer;

    function progress() {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    }
    function light(cells, n) {
      cells.forEach(function (c, i) { c.classList.toggle("is-on", i < n); });
    }
    function paint(v, bpm, flash) {
      // 산소: 한 칸이 10%
      bar.classList.toggle("is-ok", v > 30);
      bar.classList.toggle("is-warn", v <= 30 && v > 20);
      light(o2Cells, Math.max(1, Math.ceil(v / 10)));
      var t = v.toFixed(1);
      if (t !== lastO2) {
        var dropped = lastO2 !== null && parseFloat(t) < parseFloat(lastO2);
        lastO2 = t;
        o2Num.forEach(function (n) { n.textContent = t; });
        if (flash && dropped) {
          o2.classList.remove("is-drop");
          void o2.offsetWidth; // 애니메이션 다시 시작
          o2.classList.add("is-drop");
          clearTimeout(dropTimer);
          dropTimer = setTimeout(function () { o2.classList.remove("is-drop"); }, 500);
        }
      }
      // 심박: 50~160bpm 을 10칸으로
      var b = Math.round(bpm);
      if (b !== lastHr) {
        lastHr = b;
        hrNum.textContent = b;
        light(hrCells, Math.max(1, Math.min(10, Math.round((b - 50) / 11))));
        hr.classList.toggle("is-high", b >= 100);
        hr.setAttribute("data-bpm", b);
      }
    }
    function targets() {
      var p = progress();
      return [S.oxygen.start - (S.oxygen.start - S.oxygen.end) * p, H.start + (H.end - H.start) * p];
    }

    if (reduceMotion) { paint(S.oxygen.start, H.start, false); return; } // 움직임 줄이기: 고정

    var intro = true, ticking = false;
    window.addEventListener("scroll", function () {
      if (intro || ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; var t = targets(); paint(t[0], t[1], true); });
    }, { passive: true });

    var DURATION = 2600, DELAY = 350, t0 = null;
    paint(100, H.rest, false);
    function step(now) {
      if (t0 === null) t0 = now + DELAY;
      var k = Math.min(1, Math.max(0, (now - t0) / DURATION));
      var eased = 1 - Math.pow(1 - k, 3);
      var t = targets();
      paint(100 - (100 - t[0]) * eased, H.rest + (t[1] - H.rest) * eased, false);
      if (k < 1) { requestAnimationFrame(step); return; }
      intro = false;
      paint(t[0], t[1], false);
    }
    requestAnimationFrame(step);
  })();

  /* 심전도: 실제 모니터처럼 밝은 점이 왼쪽에서 오른쪽으로 지나가며 파형을 그림.
     지나가는 속도는 일정하고, 심박이 빨라지면 봉우리 사이가 좁아짐 */
  (function ecg() {
    var box = $("[data-meter-hr]");
    var canvas = $("[data-ecg]");
    if (!box || !canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var dot = $(".ecg__dot", box);
    var val = $(".ecg__val", box);
    var W = 0, H = 0, dpr = 1;

    // 한 박동의 모양: P파, QRS, T파
    function g(x, m, sd) { return Math.exp(-((x - m) * (x - m)) / (2 * sd * sd)); }
    function wave(ph) {
      return 0.12 * g(ph, 0.16, 0.025) - 0.14 * g(ph, 0.262, 0.008) + g(ph, 0.295, 0.011) -
        0.32 * g(ph, 0.328, 0.011) + 0.22 * g(ph, 0.5, 0.04);
    }
    function yOf(ph) { return H * 0.66 - wave(ph) * H * 0.56; }
    function bpm() { return parseInt(box.getAttribute("data-bpm"), 10) || 96; }
    function size() {
      var r = canvas.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.lineCap = "round";
    }
    function color() { return getComputedStyle(box).color; }

    size();
    if (!W) return;

    if (reduceMotion) { // 움직임 줄이기: 멈춘 파형 한 장
      ctx.strokeStyle = color();
      ctx.beginPath();
      for (var i = 0; i <= W; i++) {
        var py = yOf(((i / W) * 2.2) % 1);
        if (i) ctx.lineTo(i, py); else ctx.moveTo(i, py);
      }
      ctx.stroke();
      dot.style.display = "none";
      return;
    }

    var x = 0, phase = 0, last = null, lastY = yOf(0), peaked = false, stroke = color();
    function frame(now) {
      if (last === null) last = now;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      var speed = W / 1.6; // 화면 한 번을 1.6초에 지나감
      var steps = Math.max(1, Math.ceil(dt * speed));
      for (var i = 0; i < steps; i++) {
        var nx = x + (dt * speed) / steps;
        phase += (dt / steps) * (bpm() / 60);
        if (phase >= 1) { phase -= 1; peaked = false; stroke = color(); }
        var ny = yOf(phase);
        if (nx >= W) { nx = 0; x = 0; lastY = ny; }
        // 점 바로 앞의 이전 파형을 지움
        var gap = Math.max(8, W * 0.12);
        ctx.clearRect(nx, 0, gap, H);
        if (nx + gap > W) ctx.clearRect(0, 0, nx + gap - W, H);
        ctx.strokeStyle = stroke;
        ctx.beginPath(); ctx.moveTo(x, lastY); ctx.lineTo(nx, ny); ctx.stroke();
        x = nx; lastY = ny;
        // 봉우리(R파)에서 수치가 한 번 반짝임
        if (!peaked && phase > 0.295) {
          peaked = true;
          val.classList.remove("is-beat");
          void val.offsetWidth;
          val.classList.add("is-beat");
        }
      }
      dot.style.transform = "translate(" + x.toFixed(1) + "px," + lastY.toFixed(1) + "px)";
      requestAnimationFrame(frame);
    }
    window.addEventListener("resize", function () { size(); x = 0; lastY = yOf(phase); });
    requestAnimationFrame(frame);
  })();

  /* 입장 연무: 처음 열 때 양쪽 벽의 분사구에서 소독 연무가 세게 뿜어져 나옴.
     연기 알갱이는 빠르게 튀어나와 곧 느려지고, 커지면서 흩어짐. 끝나면 캔버스를 치움 */
  (function jets() {
    if (reduceMotion) return;
    var canvas = document.createElement("canvas");
    if (!canvas.getContext) return;
    canvas.className = "jets";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var SCALE = 0.5; // 연기는 흐릿하므로 절반 해상도로 그려 가볍게
    var W = 0, H = 0;
    function size() {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * SCALE); canvas.height = Math.round(H * SCALE);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    }
    size();
    window.addEventListener("resize", size);

    // 부드러운 연기 한 덩이
    var puff = document.createElement("canvas");
    puff.width = puff.height = 128;
    var pc = puff.getContext("2d");
    var gr = pc.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(228,223,210,.55)");
    gr.addColorStop(0.45, "rgba(228,223,210,.2)");
    gr.addColorStop(1, "rgba(228,223,210,0)");
    pc.fillStyle = gr; pc.fillRect(0, 0, 128, 128);

    // 분사구: 왼쪽 벽 3개, 오른쪽 벽 2개. 서로 조금씩 늦게 터짐
    var NOZZLES = [
      { side: -1, y: 0.24, delay: 0 }, { side: 1, y: 0.4, delay: 0.12 },
      { side: -1, y: 0.58, delay: 0.2 }, { side: 1, y: 0.74, delay: 0.3 },
      { side: -1, y: 0.88, delay: 0.38 }
    ];
    var SPRAY = 1.5; // 분사 시간(초)
    var parts = [], t = 0, last = null;

    function emit(n, strength, count) {
      var speed = Math.max(900, W * 1.25) * strength;
      for (var k = 0; k < count; k++) {
        var a = (Math.random() - 0.5) * 0.34; // 퍼지는 각도
        var v = speed * (0.55 + Math.random() * 0.6);
        parts.push({
          x: n.side < 0 ? -10 : W + 10, y: n.y * H + (Math.random() - 0.5) * 14,
          vx: -n.side * Math.cos(a) * v, vy: Math.sin(a) * v,
          r: 10 + Math.random() * 14, grow: 70 + Math.random() * 90,
          age: 0, life: 2.2 + Math.random() * 1.8, a: 0.3 + Math.random() * 0.25
        });
      }
    }
    function frame(now) {
      if (last === null) last = now;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      NOZZLES.forEach(function (n) {
        var lt = t - n.delay;
        if (lt < 0 || lt > SPRAY) return;
        n.acc = (n.acc || 0) + dt * 55; // 초당 55덩이, 화면 주사율과 무관
        var c = Math.floor(n.acc); n.acc -= c;
        if (c) emit(n, lt < 0.25 ? 1.15 : 1 - 0.35 * (lt / SPRAY), c); // 처음에 가장 세게
      });
      ctx.clearRect(0, 0, W, H);
      var drag = Math.exp(-2.6 * dt);
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.age += dt;
        if (p.age >= p.life) { parts.splice(i, 1); continue; }
        p.vx *= drag; p.vy = p.vy * drag - 14 * dt; // 느려지면서 살짝 떠오름
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.r += p.grow * dt;
        var k = p.age / p.life;
        ctx.globalAlpha = p.a * (k < 0.08 ? k / 0.08 : Math.pow(1 - k, 1.7));
        ctx.drawImage(puff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      if (t > SPRAY + 0.5 && !parts.length) { // 끝: 정리
        window.removeEventListener("resize", size);
        canvas.remove();
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();

  /* 5. 네 개 공간 */
  var rooms = $("[data-rooms]");
  if (rooms) {
    rooms.innerHTML = S.suspects.map(function (s) {
      return '<li><img src="' + esc(s.roomPhoto) + '" width="1200" height="675" loading="lazy" alt="' +
        esc(s.room) + ' 내부"><span>' + esc(s.room) + "</span></li>";
    }).join("");
  }

  /* 7. 공연 정보 */
  (function facts() {
    var el = $("[data-facts]");
    if (!el) return;
    var i = S.info;
    var rows = [
      ["기간", i.period],
      ["공연 시간", i.times],
      ["장소", i.venue, i.address],
      ["러닝타임", i.runtime],
      ["관람 형태", i.format],
      ["출연", i.cast],
      ["관람등급", i.rating],
      ["접근성", i.access]
    ];
    el.innerHTML = rows.map(function (r) {
      var val = r[1] ? esc(r[1]) : '<span class="is-tbd">' + TBD + "</span>";
      var sub = r[2] ? "<small>" + esc(r[2]) + "</small>" : "";
      return "<div><dt>" + r[0] + "</dt><dd>" + val + sub + "</dd></div>";
    }).join("");
    var map = $("[data-map]");
    if (map && i.mapUrl) {
      map.innerHTML = '<a class="btn btn--line" href="' + esc(i.mapUrl) + '" target="_blank" rel="noopener">길찾기 (새 창)</a>';
    }
  })();

  /* 8. 티켓 */
  (function ticket() {
    var el = $("[data-ticket]");
    if (!el) return;
    var t = S.ticket;
    if (!t.prices) {
      el.innerHTML = '<p>가격, 할인, 예매처는 확정되는 대로 이 자리에서 안내합니다.</p>';
      return;
    }
    el.innerHTML = '<dl class="facts">' + t.prices.map(function (p) {
      return "<div><dt>" + esc(p.name) + "</dt><dd>" + esc(p.price) + "</dd></div>";
    }).join("") + "</dl>";
  })();

  /* 9. 관람 안내 */
  var faq = $("[data-faq]");
  if (faq) {
    faq.innerHTML = S.faq.map(function (f) {
      return "<details><summary>" + esc(f.q) + "</summary><p>" + esc(f.a) + "</p></details>";
    }).join("");
  }

  /* 2. 브리핑 릴: DAY 01 → 07 을 옆으로 넘김 */
  (function reel() {
    var root = $("[data-reel]");
    if (!root) return;
    var track_ = $(".reel__track", root);
    var slides = $$(".reel__slide", root);
    var now = $("[data-reel-now]", root);
    var prev = $("[data-reel-prev]", root);
    var next = $("[data-reel-next]", root);
    var index = 0;

    function paint() {
      now.textContent = index + 1;
      slides.forEach(function (sl, i) { sl.classList.toggle("is-now", i === index); });
      prev.disabled = index === 0;
      next.disabled = index === slides.length - 1;
    }
    function go(i) {
      index = Math.max(0, Math.min(slides.length - 1, i));
      paint();
      var left = slides[index].offsetLeft - slides[0].offsetLeft;
      track_.scrollTo({ left: left, behavior: reduceMotion ? "auto" : "smooth" });
    }
    // 손으로 밀어서 넘겼을 때 현재 위치 맞추기
    function sync() {
      var best = 0, bestD = Infinity;
      var origin = slides[0].offsetLeft;
      slides.forEach(function (sl, i) {
        var d = Math.abs(sl.offsetLeft - origin - track_.scrollLeft);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (track_.scrollLeft + track_.clientWidth >= track_.scrollWidth - 4) best = slides.length - 1;
      index = best;
      paint();
    }
    var t;
    track_.addEventListener("scroll", function () { clearTimeout(t); t = setTimeout(sync, 140); }, { passive: true });
    prev.addEventListener("click", function () { go(index - 1); });
    next.addEventListener("click", function () { go(index + 1); });
    track_.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
    });
    sync();
  })();

  /* 히어로의 버튼이 보이는 동안에는 하단 고정 버튼을 숨김 */
  (function dock() {
    var cta = $("[data-hero-cta]");
    var dock = $(".dock");
    if (!cta || !dock || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (entries) {
      dock.classList.toggle("is-away", entries[0].isIntersecting);
    }).observe(cta);
  })();

  /* 예매 버튼: 시연용 안내 창 */
  var modal = $("#book-modal");
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-book]");
    if (!b) return;
    track("ticket_click", { location: b.getAttribute("data-book"), vendor: "demo" });
    if (modal.showModal) modal.showModal(); else modal.setAttribute("open", "");
  });

  /* 3. 용의자 파일 */
  (function file() {
    var root = $("[data-file]");
    if (!root) return;
    // 누구도 먼저 읽히지 않도록, 처음 펼쳐지는 기록은 매번 무작위
    var current = Math.floor(Math.random() * S.suspects.length);

    function sheet(s, dir) {
      return '<article class="sheet sheet--file' + (dir ? " is-in-" + dir : "") + '" id="file-panel" role="tabpanel" aria-labelledby="file-tab-' + s.id + '">' +
          '<header class="sheet__head"><p class="sheet__title">외부인 4명의 기록</p><p class="num">' + (current + 1) + " / " + S.suspects.length + "</p></header>" +
          '<div class="sheet__body">' +
            '<div class="sheet__photo"><img src="' + esc(s.photo) + '" width="800" height="800" alt="' + esc(s.name + ", " + s.job) + '의 신원 사진"></div>' +
            '<div class="sheet__main">' +
              '<h3 class="sheet__name">' + esc(s.name) + "</h3>" +
              '<dl class="sheet__rows">' +
                "<div><dt>직업</dt><dd>" + esc(s.job) + "</dd></div>" +
                "<div><dt>탐색 공간</dt><dd>" + esc(s.room) + "</dd></div>" +
              "</dl>" +
              '<dl class="sheet__sus"><dt>의혹</dt><dd>' + esc(s.suspicion) + "</dd></dl>" +
              '<p class="sheet__act"><button class="btn btn--ink" type="button" data-probe="' + s.id + '">' + esc(s.room) + " 조사하기</button></p>" +
            "</div>" +
          "</div>" +
        "</article>";
    }

    // 처음 한 번만 전체를 그리고, 이후에는 탭 상태와 종이만 바꿈
    function render() {
      root.innerHTML =
        '<div class="file__tabs" role="tablist" aria-label="용의자 선택">' +
        S.suspects.map(function (x, i) {
          var on = i === current;
          return '<button class="file__tab" type="button" role="tab" id="file-tab-' + x.id + '" aria-selected="' + on +
            '" aria-controls="file-panel" tabindex="' + (on ? 0 : -1) + '" data-i="' + i + '">' +
            '<img src="' + esc(x.photo) + '" width="800" height="800" alt=""><span>' + esc(x.name) + "</span></button>";
        }).join("") +
        '</div><div class="file__stack">' + sheet(S.suspects[current]) + "</div>";
    }

    function swap(focusTab, dir) {
      $$(".file__tab", root).forEach(function (t, i) {
        var on = i === current;
        t.setAttribute("aria-selected", on);
        t.tabIndex = on ? 0 : -1;
        if (on && focusTab) t.focus({ preventScroll: true });
      });
      var stack = $(".file__stack", root);
      $$(".sheet.is-out", stack).forEach(function (o) { o.remove(); });
      var old = $("#file-panel", stack);
      if (reduceMotion) { old.outerHTML = sheet(S.suspects[current]); return; }
      // 나가는 기록은 새 종이가 덮을 때까지 그 자리에 남겨 둠
      old.removeAttribute("id");
      old.removeAttribute("role");
      old.setAttribute("aria-hidden", "true");
      old.inert = true;
      old.classList.remove("is-in-next", "is-in-prev");
      old.classList.add("is-out");
      old.insertAdjacentHTML("afterend", sheet(S.suspects[current], dir));
      var fresh = $("#file-panel", stack);
      var done = function () { old.remove(); };
      fresh.addEventListener("animationend", done, { once: true });
      setTimeout(done, 700);
    }

    function show(i, focus) {
      if (i === current) return;
      var dir = i > current ? "next" : "prev";
      current = i;
      track("suspect_view", { suspect: S.suspects[current].name, location: "suspect_file" });
      swap(focus, dir);
    }

    root.addEventListener("click", function (e) {
      var tab = e.target.closest(".file__tab");
      if (tab) { show(+tab.getAttribute("data-i"), true); return; }
      var go = e.target.closest("[data-probe]");
      if (go) window.BunkerVote.enter("suspect_file", go.getAttribute("data-probe"));
    });
    root.addEventListener("keydown", function (e) {
      if (!e.target.closest(".file__tab")) return;
      var n = S.suspects.length;
      if (e.key === "ArrowRight") { e.preventDefault(); show((current + 1) % n, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show((current + n - 1) % n, true); }
    });
    render();
  })();

  /* 4. 모의투표 */
  (function vote() {
    var root = $("[data-vote]");
    if (!root) return;
    var KEY = "bunker-zero-vote";
    var STEPS = ["시민 입장", "관제실 브리핑", "용의자 조사", "추방 투표", "결과"];
    function fresh(from) { return { step: 0, room: S.suspects[Math.floor(Math.random() * S.suspects.length)].id, found: {}, sel: null, noteOpen: false, pick: null, confirming: false, sending: false, from: from }; }
    var st = fresh("vote_section");

    function load() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
    function save(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} }
    function byId(id) { return S.suspects.filter(function (s) { return s.id === id; })[0]; }
    function roomsDone() {
      return S.suspects.filter(function (x) {
        return x.spots.some(function (sp, i) { return st.found[x.id + ":" + i]; });
      }).length;
    }

    var saved = load();
    if (saved && byId(saved)) { st.pick = saved; st.step = 4; }

    var screens = [
      function enter() {
        return '<div class="enter"><div class="enter__copy">' +
          '<h3 tabindex="-1">벙커 시민으로 입장합니다</h3>' +
          '<p class="term__say">입장하면 관제실 브리핑을 듣고, 네 공간을 조사한 뒤 이 리모컨으로 한 표를 던집니다. 3분이면 끝납니다.</p>' +
          '<p class="term__hint">이름이나 연락처는 묻지 않습니다.</p>' +
          '<div class="term__act"><button class="btn btn--danger" type="button" data-act="start">입장하기</button></div>' +
          '</div><img class="enter__remote" src="images/vote-remote.jpg" width="787" height="1339" alt="손에 든 투표 리모컨"></div>';
      },
      function briefing() {
        return '<h3 tabindex="-1">관제실 공지</h3>' +
          '<p class="term__o2 num"><small>산소 잔여량</small>' + S.oxygen.start.toFixed(1) + "%</p>" +
          '<p class="term__say">DAY 07, 산소 코어가 파손됐습니다. 지금 인원으로는 산소가 오래 버티지 못합니다.</p>' +
          '<p class="term__say">관제실은 외부인 4명 중 1명을 추방하기로 결정했습니다. 누구를 내보낼지는 시민 여러분이 정합니다.</p>' +
          '<div class="term__act"><button class="btn btn--danger" type="button" data-act="next">용의자 조사하기</button></div>';
      },
      function probe() {
        var s = byId(st.room) || S.suspects[0];
        var done = roomsDone();
        var ready = done >= 2;
        var TYPE = { sealed: "봉인된 증거물", clue: "공개 단서", rumor: "주민 소문", note: "관찰" };
        var sel = null;
        if (st.sel && st.sel.indexOf(s.id + ":") === 0) sel = s.spots[+st.sel.split(":")[1]];

        var found = [];
        S.suspects.forEach(function (x) {
          x.spots.forEach(function (sp, i) { if (st.found[x.id + ":" + i]) found.push({ s: x, sp: sp }); });
        });

        return '<h3 tabindex="-1">벙커를 조사하십시오</h3>' +
          '<p class="term__say">공간을 옮겨 다니며 표시된 곳을 눌러 보십시오. 찾은 것은 단서 수첩에 적힙니다.</p>' +
          '<div class="map" role="group" aria-label="공간 이동">' + S.suspects.map(function (x) {
            var n = x.spots.filter(function (sp, i) { return st.found[x.id + ":" + i]; }).length;
            return '<button class="map__room" type="button" data-act="room" data-id="' + x.id + '" aria-pressed="' + (x.id === s.id) + '">' +
              "<b>" + esc(x.room) + '</b><small class="num">' + n + " / " + x.spots.length + "</small></button>";
          }).join("") + "</div>" +
          '<div class="who"><img src="' + esc(s.photo) + '" width="800" height="800" alt="">' +
            "<p><b>" + esc(s.name) + "</b> " + esc(s.job) + "<small>" + esc(s.suspicion) + "</small></p></div>" +
          '<div class="scene" tabindex="-1"><div class="scene__inner">' +
            '<img src="' + esc(s.roomPhoto) + '" width="1200" height="675" alt="' + esc(s.room) + ' 내부">' +
            s.spots.map(function (sp, i) {
              var k = s.id + ":" + i;
              return '<button class="spot' + (st.found[k] ? " is-found" : "") + '" type="button" data-act="spot" data-k="' + k + '"' +
                ' style="left:' + sp.x + "%;top:" + sp.y + '%" aria-pressed="' + (st.sel === k) + '"' +
                ' aria-label="' + esc(sp.label) + " 조사" + (st.found[k] ? " (조사함)" : "") + '"></button>';
            }).join("") +
            (sel ? popHTML(sel, true) : "") +
          "</div></div>" +
          '<p class="scene__swipe">화면을 좌우로 밀어 방을 둘러볼 수 있습니다.</p>' +
          '<p class="scene__hint">' + esc(s.room) + "입니다. 표시된 곳에 마우스를 올리면 내용이 보이고, 누르면 고정됩니다.</p>" +
          '<details class="notebook"' + (st.noteOpen ? " open" : "") + "><summary>단서 수첩 <span class=\"num\">" + found.length + "</span></summary>" +
            (found.length ? "<ul>" + found.map(function (f) {
              return "<li><small>" + esc(f.s.name) + ", " + TYPE[f.sp.type] +
                (f.sp.type === "rumor" ? '<span class="tag-unverified">미확인 정보</span>' : "") + "</small>" + esc(f.sp.type === "sealed" ? f.sp.label + ": 봉인됨. 벙커 안에서 공개" : f.sp.text) + "</li>";
            }).join("") + "</ul>" : "<p>아직 적힌 것이 없습니다.</p>") +
          "</details>" +
          '<div class="term__act">' +
            '<button class="btn btn--danger" type="button" data-act="to-ballot" aria-disabled="' + !ready + '" aria-describedby="probe-hint">투표하러 가기</button>' +
            '<p class="term__hint" id="probe-hint" style="margin:0">' +
              (ready ? done + "개 공간을 조사했습니다. 더 조사해도 됩니다." : "2개 공간 이상 조사해야 투표할 수 있습니다. 지금 " + done + "개 조사했습니다.") +
            "</p>" +
          "</div>";
      },
      function ballot() {
        var picked = st.pick ? byId(st.pick) : null;
        var screen, hint, btnAct, btnLabel, btnOff = false;
        if (st.sending) {
          screen = '<p class="rs__big num" data-send>전송 중</p>';
          hint = "표를 전송하고 있습니다.";
          btnAct = ""; btnLabel = "전송 중"; btnOff = true;
        } else if (st.confirming && picked) {
          screen = '<p class="rs__head">추방 대상</p><p class="rs__big">' + esc(picked.name) + "</p>" +
            '<p class="rs__warn">한 번 던진 표는 되돌릴 수 없습니다.</p>' +
            '<button class="rs__back" type="button" data-act="unpick">다시 고르기</button>';
          hint = "리모컨의 둥근 버튼을 한 번 더 누르면 " + picked.name + eul(picked.name) + " 추방하는 데 표를 던집니다.";
          btnAct = "confirm"; btnLabel = "표 확정하기";
        } else {
          screen = '<fieldset class="rs__list"><legend class="rs__head">추방 대상</legend>' + S.suspects.map(function (s) {
            return '<label><input type="radio" name="pick" value="' + s.id + '"' + (st.pick === s.id ? " checked" : "") + "><span>" + esc(s.name) + "</span></label>";
          }).join("") + "</fieldset>";
          hint = "리모컨 화면에서 이름을 고른 뒤 아래 둥근 버튼을 누르십시오.";
          btnAct = "cast"; btnLabel = "투표하기"; btnOff = !picked;
        }
        return '<h3 tabindex="-1">추방할 한 명을 고르십시오</h3>' +
          '<div class="remote-band"><div class="remote' + (st.sending ? " is-press is-sent" : "") + '">' +
            '<img class="remote__img" src="images/vote-remote.jpg" width="787" height="1339" alt="손에 든 투표 리모컨">' +
            '<img class="remote__img remote__img--press" src="images/vote-remote-press.jpg" width="787" height="1339" alt="" aria-hidden="true">' +
            '<div class="remote__screen">' + screen + "</div>" +
            '<i class="remote__led" aria-hidden="true"></i>' +
            '<button class="remote__btn" type="button" data-act="' + btnAct + '" aria-label="' + btnLabel + '" aria-disabled="' + btnOff + '" aria-describedby="remote-hint"></button>' +
          "</div></div>" +
          '<p class="term__hint" id="remote-hint" role="status">' + esc(hint) + "</p>" +
          (st.sending ? "" : '<div class="term__act"><button class="btn btn--text" type="button" data-act="back">조사로 돌아가기</button></div>');
      },
      function result() {
        var mine = byId(st.pick);
        var total = 1;
        S.suspects.forEach(function (s) { total += s.votes; });
        var rows = S.suspects.map(function (s) {
          var v = s.votes + (s.id === mine.id ? 1 : 0);
          return { s: s, pct: Math.round((v / total) * 100) };
        });
        var minePct = rows.filter(function (r) { return r.s.id === mine.id; })[0].pct;
        var maxPct = Math.max.apply(null, rows.map(function (r) { return r.pct; }));
        return '<div class="term__act" style="margin-top:0"><button class="btn btn--danger" type="button" data-book="vote_result">예매하기</button></div>' +
          '<h3 tabindex="-1" style="margin-top:26px">당신은 ' + esc(mine.name) + eul(mine.name) + " 추방했습니다</h3>" +
          '<p class="result__same">당신과 같은 선택을 한 시민<span class="num">' + minePct + "%</span></p>" +
          '<div class="tally">' + rows.map(function (r) {
            return '<div class="tally__row' + (r.s.id === mine.id ? " is-mine" : "") + '"><b>' + esc(r.s.name) + "</b>" +
              '<span class="tally__track"><i class="tally__fill" style="width:' + Math.round((r.pct / maxPct) * 100) + '%"></i></span>' +
              '<span class="num">' + r.pct + "%</span></div>";
          }).join("") + "</div>" +
          '<p class="result__truth">진실은 벙커 안에서만 확인할 수 있습니다.</p>' +
          '<div class="term__act">' +
            '<button class="btn btn--line" type="button" data-act="card" data-size="story">공유 카드 저장 (스토리)</button>' +
            '<button class="btn btn--line" type="button" data-act="card" data-size="feed">공유 카드 저장 (피드)</button>' +
            '<button class="btn btn--text" type="button" data-act="reset">다시 투표하기</button>' +
          "</div>" +
          '<p class="term__hint" data-card-msg role="status"></p>' +
          '<p class="result__demo">시연용 예시 수치</p>';
      }
    ];

    function render(opts) {
      opts = opts || {};
      root.innerHTML =
        '<div class="term__bar"><span>벙커 제로 관제 시스템</span><span class="num">' + (st.step + 1) + " / " + STEPS.length + " " + "</span></div>" +
        '<div class="term__body' + (opts.flick && !reduceMotion ? " is-" + (opts.back ? "back" : "fwd") : "") + '">' + screens[st.step]() + "</div>";
      $(".term__bar .num", root).insertAdjacentText("beforeend", STEPS[st.step]);
      if (opts.focus) {
        var target = opts.focus === true ? $("h3", root) : $(opts.focus, root);
        if (target) target.focus({ preventScroll: opts.keepScroll });
      }
    }
    function go(step) { var back = step < st.step; st.step = step; render({ flick: true, focus: true, back: back }); }

    root.addEventListener("change", function (e) {
      if (e.target.name === "pick") {
        st.pick = e.target.value;
        var btn = $('[data-act="cast"]', root);
        if (btn) btn.setAttribute("aria-disabled", "false");
      }
    });

    // 버튼을 누르는 손 이미지로 잠깐 바꿨다가 돌아옴
    function pressFlash() {
      var r = $(".remote", root);
      if (!r || reduceMotion) return;
      r.classList.add("is-press");
      setTimeout(function () { r.classList.remove("is-press"); }, 220);
    }

    var TYPE_NAME = { sealed: "봉인된 증거물", clue: "공개 단서", rumor: "주민 소문", note: "관찰" };
    // 조사 팝업. pinned: 눌러서 고정한 것(닫기 버튼 있음). 아니면 손가락을 올렸을 때만 보이는 미리보기
    function popHTML(sp, pinned) {
      return '<div class="pop' + (pinned ? "" : " is-peek") + '"' + (pinned ? ' role="status" data-pop' : ' data-peek aria-hidden="true"') + ">" +
        (pinned ? '<button class="pop__x" type="button" data-act="close-spot" aria-label="조사 내용 닫기"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>' : "") +
        (sp.image ? (sp.type === "sealed"
          ? '<p class="finding__seal"><img class="finding__img" src="' + esc(sp.image) + '" width="960" height="720" alt="흐리게 가려진 증거물"><span aria-hidden="true">봉인</span></p>'
          : '<img class="finding__img" src="' + esc(sp.image) + '" width="960" height="720" alt="' + esc(sp.label) + ' 가까이 본 모습">') : "") +
        '<div class="pop__body">' +
          '<p class="finding__type">' + TYPE_NAME[sp.type] + (sp.type === "rumor" ? '<span class="tag-unverified">미확인 정보</span>' : "") + "</p>" +
          '<p class="pop__label"><b>' + esc(sp.label) + "</b></p>" +
          "<p>" + esc(sp.text) + "</p>" +
          (pinned ? "" : '<p class="pop__tip">누르면 고정됩니다</p>') +
        "</div></div>";
    }

    // 조사 팝업을 누른 지점 바로 옆에 놓음. 방 사진 밖으로 나가지 않게 맞춤.
    // 넓은 화면: 지점의 오른쪽(자리가 없으면 왼쪽). 좁은 화면: 지점의 아래(자리가 없으면 위), 가로형 배치
    function placePop(pop, key) {
      var scene = $(".scene", root);
      if (!pop || !pop.nodeType) { pop = $("[data-pop]", root); key = st.sel; }
      if (!scene || !pop || !key) return;
      var inner = $(".scene__inner", root);
      var spot = $('[data-act="spot"][data-k="' + key + '"]', root);
      if (!spot) return;
      var vw = scene.clientWidth, H = inner.offsetHeight, sl = scene.scrollLeft;
      var compact = vw < 620;
      pop.classList.toggle("is-compact", compact);
      pop.style.width = compact ? Math.min(340, vw - 16) + "px" : "";
      var sx = spot.offsetLeft + spot.offsetWidth / 2, sy = spot.offsetTop + spot.offsetHeight / 2;
      var pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 24, left, top;
      function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
      if (!compact) {
        left = sx + gap + pw <= sl + vw - 8 ? sx + gap : sx - gap - pw;
        left = clamp(left, sl + 8, sl + vw - pw - 8);
        top = clamp(sy - ph / 2, 8, H - ph - 8);
      } else {
        left = clamp(sx - pw / 2, sl + 8, sl + vw - pw - 8);
        top = sy + gap + ph <= H - 6 ? sy + gap : sy - gap - ph;
        top = clamp(top, 6, Math.max(6, H - ph - 6));
      }
      pop.style.left = Math.round(left) + "px";
      pop.style.top = Math.round(top) + "px";
    }
    window.addEventListener("resize", function () { placePop(); });

    // 미리보기: 마우스를 지점에 올리면 뜨고, 벗어나면 사라짐. 고정된 팝업이 있으면 그동안만 가려 둠
    function unpeek() {
      var pk = $("[data-peek]", root), inner = $(".scene__inner", root);
      if (pk) pk.remove();
      if (inner) inner.classList.remove("is-peeking");
    }
    root.addEventListener("pointerover", function (e) {
      if (e.pointerType !== "mouse") return;
      var b = e.target.closest('[data-act="spot"]');
      if (!b) return;
      var k = b.getAttribute("data-k");
      if (k === st.sel) return;
      unpeek();
      var inner = $(".scene__inner", root), parts = k.split(":");
      var sp = byId(parts[0]).spots[+parts[1]];
      inner.insertAdjacentHTML("beforeend", popHTML(sp, false));
      inner.classList.add("is-peeking");
      placePop($("[data-peek]", root), k);
    });
    root.addEventListener("pointerout", function (e) {
      if (e.target.closest('[data-act="spot"]')) unpeek();
    });
    function closeSpot() {
      if (!st.sel) return;
      keepNote();
      var k = st.sel, scene = $(".scene", root), left = scene ? scene.scrollLeft : 0;
      st.sel = null;
      render({ focus: '[data-act="spot"][data-k="' + k + '"]', keepScroll: true });
      scene = $(".scene", root);
      if (scene) scene.scrollLeft = left;
    }
    root.addEventListener("keydown", function (e) { if (e.key === "Escape" && st.sel) closeSpot(); });

    function keepNote() { var n = $(".notebook", root); if (n) st.noteOpen = n.open; }

    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.getAttribute("aria-disabled") === "true") return;
      var act = b.getAttribute("data-act");

      if (act === "start") { track("vote_start", { location: st.from }); go(1); }
      else if (act === "next") go(2);
      else if (act === "room") {
        keepNote();
        st.room = b.getAttribute("data-id");
        st.sel = null;
        render({ focus: '[data-act="room"][data-id="' + st.room + '"]', keepScroll: true });
        var sc = $(".scene", root);
        if (sc && !reduceMotion) sc.classList.add("is-switch");
      }
      else if (act === "spot") {
        keepNote();
        var k = b.getAttribute("data-k");
        if (st.sel === k) { closeSpot(); return; }
        var scene = $(".scene", root);
        var left = scene ? scene.scrollLeft : 0;
        var firstInRoom = !byId(st.room).spots.some(function (sp, i) { return st.found[st.room + ":" + i]; });
        st.sel = k;
        st.found[k] = true;
        if (firstInRoom) track("suspect_view", { suspect: byId(st.room).name, location: "vote" });
        render({ focus: '[data-act="spot"][data-k="' + k + '"]', keepScroll: true });
        scene = $(".scene", root);
        if (scene) scene.scrollLeft = left;
        placePop();
        var fd = $("[data-pop]", root);
        if (fd && !reduceMotion) fd.classList.add("is-new");
      }
      else if (act === "close-spot") closeSpot();
      else if (act === "to-ballot") { st.pick = null; st.confirming = false; go(3); }
      else if (act === "back") go(2);
      else if (act === "cast") { st.confirming = true; render({ focus: '[data-act="confirm"]', keepScroll: true }); pressFlash(); }
      else if (act === "unpick") { st.confirming = false; render({ focus: 'input[name="pick"]:checked', keepScroll: true }); }
      else if (act === "confirm") {
        save(st.pick);
        track("vote_submit", { suspect: byId(st.pick).name });
        st.confirming = false;
        st.sending = true;
        render({ focus: true, keepScroll: true });
        setTimeout(function () {
          var el = $("[data-send]", root);
          if (el) el.textContent = "전송 완료";
        }, reduceMotion ? 0 : 700);
        setTimeout(function () { st.sending = false; go(4); }, reduceMotion ? 900 : 1700);
      }
      else if (act === "reset") {
        save(null);
        st = fresh("revote");
        render({ flick: true, focus: true, back: true });
      }
      else if (act === "card") makeCard(b.getAttribute("data-size"));
    });

    /* 공유 카드: 키비주얼 위에 문구를 얹어 이미지로 저장 */
    function makeCard(size) {
      var mine = byId(st.pick);
      var W = 1080, H = size === "story" ? 1920 : 1080;
      var msg = $("[data-card-msg]", root);
      var line2 = mine.name + eul(mine.name);
      var url = S.siteUrl || (location.host ? location.host + location.pathname.replace(/index\.html$/, "").replace(/\/$/, "") : "");
      var family = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
      var sample = "나는 추방했다 " + line2 + S.title + S.message;

      function draw(img, logo) {
        var c = document.createElement("canvas");
        c.width = W; c.height = H;
        var x = c.getContext("2d");
        x.fillStyle = "#131412";
        x.fillRect(0, 0, W, H);
        if (img) {
          var scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
          var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
          x.drawImage(img, (W - w) / 2, H - h, w, h);
        }
        var g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "rgba(19,20,18,.92)");
        g.addColorStop(size === "story" ? 0.42 : 0.5, "rgba(19,20,18,.25)");
        g.addColorStop(0.8, "rgba(19,20,18,.35)");
        g.addColorStop(1, "rgba(19,20,18,.95)");
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);

        var left = 84;
        var top = size === "story" ? 250 : 110;
        x.textBaseline = "top";
        if (logo) {
          var lw = 300;
          x.drawImage(logo, left, top - 10, lw, lw * logo.naturalHeight / logo.naturalWidth);
        } else {
          x.fillStyle = "#8f948d";
          x.font = "600 38px " + family;
          x.fillText(S.title, left, top);
        }

        var big = size === "story" ? 156 : 132;
        x.fillStyle = "#e6e2d8";
        x.font = "300 " + big + "px " + family;
        x.fillText("나는", left, top + 80);
        x.font = "900 " + big + "px " + family;
        x.fillStyle = "#e5484d";
        x.fillText(line2, left, top + 80 + big * 1.12);
        x.fillStyle = "#e6e2d8";
        x.fillText("추방했다", left, top + 80 + big * 2.24);

        x.textBaseline = "alphabetic";
        var bottom = H - (size === "story" ? 220 : 90);
        x.font = "500 36px " + family;
        x.fillStyle = "#e6e2d8";
        x.fillText("진실은 벙커 안에서만 확인할 수 있습니다.", left, bottom - (url ? 58 : 0));
        if (url) {
          x.font = "500 32px " + family;
          x.fillStyle = "#8f948d";
          x.fillText(url, left, bottom);
        }
        return c;
      }

      function download(canvas) {
        canvas.toBlob(function (blob) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "bunker-zero-" + size + ".png";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
          track("share_card_save", { size: W + "x" + H });
          if (msg) msg.textContent = "공유 카드를 저장했습니다 (" + W + "×" + H + ").";
        }, "image/png");
      }

      if (msg) msg.textContent = "공유 카드를 만드는 중입니다.";
      var fonts = document.fonts && document.fonts.load
        ? Promise.all([document.fonts.load("900 100px " + family, sample), document.fonts.load("300 100px " + family, sample), document.fonts.load("500 36px " + family, sample)]).catch(function () {})
        : Promise.resolve();
      fonts.then(function () {
        function loadImg(src) {
          return new Promise(function (res) {
            var im = new Image();
            im.onload = function () { res(im); };
            im.onerror = function () { res(null); };
            im.src = src;
          });
        }
        Promise.all([loadImg("images/kv-portrait.jpg"), loadImg("images/title-ko.png")]).then(function (r) {
          try { download(draw(r[0], r[1])); }
          catch (err) { download(draw(null, null)); } // 파일을 직접 열었을 때는 사진 없이 저장
        });
      });
    }

    /* 다른 섹션에서 투표로 들어오기 */
    window.BunkerVote = {
      enter: function (from, suspectId) {
        st.from = from;
        if (st.step < 4 && suspectId) {
          if (st.step < 2) track("vote_start", { location: from });
          st.step = 2;
          st.room = suspectId;
          st.sel = null;
          render({ flick: true });
        }
        $("#vote").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
        var h = $("h3", root);
        if (h) h.focus({ preventScroll: true });
      }
    };
    $$("[data-vote-start]").forEach(function (a) {
      a.addEventListener("click", function () { if (st.step === 0) st.from = a.getAttribute("data-vote-start"); });
    });

    new Image().src = "images/vote-remote-press.jpg";
    render();
  })();
})();
