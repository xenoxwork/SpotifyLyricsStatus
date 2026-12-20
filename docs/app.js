/* SpotifyLyricsStatus — landing page script
   © 2026 kutsalxenox · GPL-3.0-or-later
   Motion systems follow the btw.bio profile page: click-to-enter (katana), corners cursor, WebGL nebula,
   cascade entrance, spring pop sections, snap pager. */

(function () {
    "use strict";

    // Replaced at build time by tools/build-site.mjs — matches the "parmak izi" in the plugin settings.
    var FINGERPRINT = "E78AD558C8E431F4";
    var REPO = "xenoxwork/SpotifyLyricsStatus";
    var COUNTER_NS = "spotifylyricsstatus";
    var ATTRIBUTION = "\n\n— SpotifyLyricsStatus · © 2026 kutsalxenox · https://github.com/" + REPO;

    var $ = function (id) { return document.getElementById(id); };
    var docEl = document.documentElement;
    var body = document.body;
    var reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    /* ---------- fingerprint ---------- */
    function fillFingerprint() {
        var value = /^[0-9A-F]{16}$/.test(FINGERPRINT) ? FINGERPRINT : "integrity.json";
        var ids = ["stat-fp", "fp-inline", "fp-footer"];
        for (var i = 0; i < ids.length; i++) {
            var el = $(ids[i]);
            if (el) el.textContent = value;
        }
    }

    /* ---------- hero: animated lyric line ---------- */
    var LYRICS = [
        "Never gonna give you up, never gonna let you down",
        "Şehrin ışıkları sönüyor, biz hâlâ yoldayız",
        "Sadece orda bi dur",
        "Tengo solo una mentalité",
        "Benim tek bir düşünce yapım var."
    ];

    function startLyricAnimation() {
        var line = $("lyric-line");
        var bar = $("lyric-progress");
        if (!line) return;

        if (reducedMotion) { line.textContent = LYRICS[0]; return; }

        var index = 0;
        var swap = function (text) {
            line.classList.add("swap");
            window.setTimeout(function () {
                line.textContent = text;
                line.classList.remove("swap");
            }, 350);
            if (bar) {
                bar.classList.remove("run");
                void bar.offsetWidth; // restart the CSS animation
                bar.classList.add("run");
            }
        };

        swap(LYRICS[0]);
        window.setInterval(function () {
            index = (index + 1) % LYRICS.length;
            swap(LYRICS[index]);
        }, 3200);
    }

    /* ---------- live stats ---------- */
    // 10-minute UTC buckets — the plugin pings at most once per bucket, so one device is never counted twice.
    function minuteBucket(date) {
        return String(date.getUTCFullYear()) +
            String(date.getUTCMonth() + 1).padStart(2, "0") +
            String(date.getUTCDate()).padStart(2, "0") +
            String(date.getUTCHours()).padStart(2, "0") +
            String(Math.floor(date.getUTCMinutes() / 10) * 10).padStart(2, "0");
    }

    // Returns the counter value, 0 for "no pings yet" (404), or null when the service failed.
    function getCounter(key) {
        return fetch("https://abacus.jasoncameron.dev/get/" + COUNTER_NS + "/" + key, { cache: "no-store" })
            .then(function (r) {
                if (r.status === 404) return 0;
                if (!r.ok) return null;
                return r.json().then(function (j) { return j && typeof j.value === "number" ? j.value : null; });
            })
            .catch(function () { return null; });
    }

    function loadActiveUsers() {
        var el = $("stat-active");
        var chip = $("chip-active");
        if (!el) return;
        var now = new Date();
        var prev = new Date(now.getTime() - 10 * 60 * 1000);
        Promise.all([getCounter("active-" + minuteBucket(now)), getCounter("active-" + minuteBucket(prev))])
            .then(function (values) {
                var current = values[0];
                var previous = values[1];
                var value = null;
                // Current bucket first; if nobody has pinged yet in this bucket, show the previous one.
                if (current !== null && current > 0) value = current;
                else if (previous !== null && previous > 0) value = previous;
                else if (current === 0 || previous === 0) value = 0;

                if (value === null) {
                    // Counter service hiccup: keep showing the last known value instead of "—".
                    try { value = window.localStorage.getItem("sls-active") || "—"; } catch (e) { value = "—"; }
                } else {
                    try { window.localStorage.setItem("sls-active", String(value)); } catch (e) { /* ignore */ }
                }
                el.textContent = String(value);
                if (chip) chip.textContent = String(value);
            });
    }

    function formatDate(iso) {
        try {
            var d = new Date(iso);
            return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
        } catch (e) { return ""; }
    }

    function formatSize(bytes) {
        if (!bytes) return "";
        if (bytes > 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
        return Math.max(1, Math.round(bytes / 1024)) + " KB";
    }

    function loadReleases() {
        var list = $("release-list");
        if (!list) return;

        fetch("https://api.github.com/repos/" + REPO + "/releases?per_page=6", { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)); })
            .then(function (releases) {
                if (!Array.isArray(releases) || releases.length === 0) {
                    list.innerHTML = "";
                    var empty = document.createElement("li");
                    empty.className = "panel release release-empty";
                    empty.textContent = "Henüz yayınlanmış sürüm yok.";
                    list.appendChild(empty);
                    return;
                }

                var totalDownloads = 0;
                var latest = releases[0];
                var versionEl = $("stat-version");
                var dateEl = $("stat-date");
                if (versionEl) versionEl.textContent = latest.tag_name || latest.name || "—";
                if (dateEl) dateEl.textContent = formatDate(latest.published_at);

                list.innerHTML = "";
                releases.forEach(function (rel) {
                    var downloads = 0;
                    (rel.assets || []).forEach(function (a) { downloads += a.download_count || 0; });
                    totalDownloads += downloads;

                    var li = document.createElement("li");
                    li.className = "panel release";

                    var main = document.createElement("div");
                    main.className = "release-main";
                    var tag = document.createElement("span");
                    tag.className = "release-tag";
                    tag.textContent = rel.tag_name || rel.name || "sürüm";
                    var name = document.createElement("span");
                    name.className = "release-name";
                    name.textContent = rel.name || "";
                    main.appendChild(tag);
                    main.appendChild(name);

                    var meta = document.createElement("div");
                    meta.className = "release-meta";
                    var date = document.createElement("span");
                    date.textContent = formatDate(rel.published_at);
                    var size = document.createElement("span");
                    var zip = (rel.assets || []).filter(function (a) { return /\.zip$/i.test(a.name); })[0];
                    size.textContent = zip ? formatSize(zip.size) : "";
                    var dl = document.createElement("span");
                    dl.textContent = downloads + " indirme";
                    meta.appendChild(date);
                    if (size.textContent) meta.appendChild(size);
                    meta.appendChild(dl);

                    var link = document.createElement("a");
                    link.className = "link-mini";
                    link.href = rel.html_url;
                    link.target = "_blank";
                    link.rel = "noopener";
                    link.textContent = "İndir";

                    li.appendChild(main);
                    li.appendChild(meta);
                    li.appendChild(link);
                    list.appendChild(li);
                });

                var dlEl = $("stat-downloads");
                if (dlEl) dlEl.textContent = String(totalDownloads);
            })
            .catch(function () {
                list.innerHTML = "";
                var li = document.createElement("li");
                li.className = "panel release release-empty";
                li.textContent = "Sürüm listesi yüklenemedi — GitHub Releases sayfasına bakabilirsin.";
                list.appendChild(li);
            });
    }

    function loadRepoStars() {
        var el = $("gh-stars");
        var pill = $("gh-pill");
        if (!el) return;
        fetch("https://api.github.com/repos/" + REPO, { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (repo) {
                if (!repo) return;
                var stars = Number(repo.stargazers_count) || 0;
                if (stars > 0) {
                    el.textContent = String(stars);
                    if (pill) pill.setAttribute("data-tip", "GitHub deposu · " + stars + " yıldız");
                }
            })
            .catch(function () { /* keep the plain label */ });
    }

    /* ---------- copy keeps attribution ---------- */
    document.addEventListener("copy", function (event) {
        var selection = window.getSelection && window.getSelection();
        var text = selection ? selection.toString() : "";
        if (!text || !event.clipboardData) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", text + ATTRIBUTION);
    });

    /* ---------- cascade entrance ---------- */
    /** How far each part starts above its place, at most 80 px and its own height. */
    function cascadePull() {
        if (!body.classList.contains("in-cascade")) return;
        var els = document.querySelectorAll(".card > *");
        for (var i = 0; i < els.length; i++) {
            els[i].style.setProperty("--cascade-pull", Math.min(80, els[i].offsetHeight) + "px");
        }
    }

    /* ---------- katana enter screen ---------- */
    var KATANA = [
        { a: 45, d: 40, y: -10, w: 80, from: -220, to: 220 },
        { a: -45, d: 180, y: -10, w: 80, from: 220, to: -220 },
        { a: -15, d: 340, y: 30, w: 70, from: 220, to: -220 },
        { a: 0, d: 520, y: 0, w: 90, from: -240, to: 240 }
    ];
    var EASE_OUT = "cubic-bezier(.22, 1, .36, 1)";

    /** Split: the screen is two black halves, each holding a copy of the text cut at the middle. */
    function buildHalves(enter) {
        var box = enter.querySelector(".enter-box");
        if (!box) return;
        box.classList.add("e-src");
        ["top", "bot"].forEach(function (side) {
            var half = document.createElement("div");
            half.className = "e-half " + side;
            half.setAttribute("aria-hidden", "true");
            var inner = document.createElement("div");
            inner.className = "e-half-in";
            var copy = box.cloneNode(true);
            copy.classList.remove("e-src");
            inner.appendChild(copy);
            half.appendChild(inner);
            enter.appendChild(half);
        });
    }

    function slash(enter, s) {
        var wrap = document.createElement("span");
        wrap.className = "e-slash";
        wrap.setAttribute("aria-hidden", "true");
        wrap.style.width = s.w + "vw";
        wrap.style.transform = "translate(-50%, -50%) translateY(" + s.y + "px) rotate(" + s.a + "deg)";
        wrap.style.setProperty("--c", "#eafff2");
        var soft = document.createElement("i");
        soft.className = "soft";
        var core = document.createElement("i");
        core.className = "core";
        wrap.appendChild(soft);
        wrap.appendChild(core);
        enter.appendChild(wrap);
        [soft, core].forEach(function (layer) {
            if (typeof layer.animate !== "function") return;
            layer.animate([
                { opacity: 0, transform: "translateX(" + s.from + "px) scaleY(.4)" },
                { opacity: 1, transform: "translateX(" + (s.from + (s.to - s.from) * 0.22) + "px) scaleY(1)", offset: 0.22 },
                { opacity: 1, transform: "translateX(" + (s.from + (s.to - s.from) * 0.82) + "px) scaleY(1)", offset: 0.82 },
                { opacity: 0, transform: "translateX(" + s.to + "px) scaleY(.4)" }
            ], { duration: 220, delay: s.d, easing: EASE_OUT, fill: "forwards" });
        });
    }

    function initEnter(onOpen) {
        var enter = $("enter");
        if (!enter) { onOpen(); return; }

        buildHalves(enter);
        var done = false;

        var unlock = function () {
            body.classList.remove("locked");
            onOpen();
        };

        var go = function () {
            if (done) return;
            done = true;
            cascadePull();
            enter.classList.add("hide");
            if (reducedMotion) {
                enter.classList.add("e-plain");
                unlock();
                window.setTimeout(function () { if (enter.parentNode) enter.parentNode.removeChild(enter); }, 700);
                return;
            }
            KATANA.forEach(function (s) { slash(enter, s); });
            window.setTimeout(function () { enter.classList.add("e-cut-text"); }, 180);
            window.setTimeout(function () { enter.classList.add("e-cut"); }, 510);
            window.setTimeout(unlock, 510);
            window.setTimeout(function () { if (enter.parentNode) enter.parentNode.removeChild(enter); }, 1000);
        };

        enter.addEventListener("click", go);
        enter.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
        });
        try { enter.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }

    /* ---------- corners cursor (btw.bio targetcursor) ----------
       Four white corners turn slowly around the pointer, with a small dot in the middle; over anything clickable
       they let go of the pointer and settle around that element's box (5 px out, upright), following it while the
       page scrolls or the element moves. Off on touch screens and with reduced motion. */
    function startTargetCursor() {
        if (reducedMotion) return;
        if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

        var TARGETS = 'a[href], button, [role="button"], [role="slider"], summary, label, select, input:not([type="hidden"]), textarea, .widget, [data-tip]';
        var PAD = 5;   // px between the element's box and the corners
        var IDLE = 11; // half size of the corners' square around the pointer
        var TURN = (Math.PI * 2) / 3.2; // idle turn speed: once every 3.2 s
        var QUARTER = Math.PI / 2;
        var ease = function (dt, tau) { return 1 - Math.exp(-dt / tau); };
        var snap = function (a) { return QUARTER * Math.round(a / QUARTER); };

        var box = document.createElement("div");
        box.className = "tc";
        box.setAttribute("aria-hidden", "true");
        var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (p) {
            var c = document.createElement("i");
            c.className = "tc-c tc-" + (p[1] < 0 ? "t" : "b") + (p[0] < 0 ? "l" : "r");
            box.appendChild(c);
            return { c: c, sx: p[0], sy: p[1] };
        });
        var dot = document.createElement("i");
        dot.className = "tc-dot";
        dot.setAttribute("aria-hidden", "true");
        document.body.appendChild(box);
        document.body.appendChild(dot);

        var ptr = { x: 0, y: 0, seen: false, inside: false, moved: true };
        var cx = 0, cy = 0, hw = IDLE, hh = IDLE, rot = 0;
        var target = null, hitAt = 0, raf = 0, last = 0;

        var show = function (on) {
            box.classList.toggle("on", on);
            dot.classList.toggle("on", on);
            docEl.classList.toggle("tc-hide", on);
        };

        var inside = function (n, x, y) {
            var r = n.getBoundingClientRect();
            return x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1;
        };

        /** The clickable element under the pointer (the enter screen's text box for the enter screen). */
        var pick = function () {
            var el = document.elementFromPoint(ptr.x, ptr.y);
            var t = el instanceof Element ? el.closest(TARGETS) : null;
            if (t && t.id === "enter") t = t.querySelector(".enter-box") || t;
            while (t && !inside(t, ptr.x, ptr.y)) t = t.parentElement;
            return t === document.body || t === document.documentElement ? null : t;
        };

        var frame = function (now) {
            raf = 0;
            var dt = Math.min(0.05, Math.max(0.001, (now - (last || now)) / 1000));
            last = now;
            if (!ptr.inside) {
                show(false);
                return;
            }
            // Hit test after a move or a scroll, and now and then while still (moving badges, a closing panel).
            if (ptr.moved || now - hitAt > 120) {
                target = pick();
                hitAt = now;
                ptr.moved = false;
            }
            var vw = window.innerWidth;
            var vh = window.innerHeight;
            var r = target && target.isConnected ? target.getBoundingClientRect() : null;
            // Nothing to frame, or something as large as half the window: the corners stay on the pointer.
            var on = Boolean(r && r.width > 0 && r.height > 0 && r.width * r.height <= 0.5 * vw * vh);
            var tx = ptr.x, ty = ptr.y, thw = IDLE, thh = IDLE;
            if (on) {
                tx = r.left + r.width / 2;
                ty = r.top + r.height / 2;
                thw = r.width / 2 + PAD;
                thh = r.height / 2 + PAD;
                // Turned a quarter: width and height swap so the corners still sit on the box.
                if (Math.abs(Math.round(snap(rot) / QUARTER)) % 2 === 1) { var tmp = thw; thw = thh; thh = tmp; }
            }
            var k = ease(dt, on ? 0.07 : 0.045);
            cx += (tx - cx) * k;
            cy += (ty - cy) * k;
            hw += (thw - hw) * k;
            hh += (thh - hh) * k;
            rot = on ? rot + (snap(rot) - rot) * ease(dt, 0.08) : rot + dt * TURN;
            // Keep the angle small (one full turn looks the same).
            if (!on && rot > Math.PI * 2) rot -= Math.PI * 2;

            box.style.transform = "translate(" + cx.toFixed(2) + "px, " + cy.toFixed(2) + "px) rotate(" + rot.toFixed(4) + "rad)";
            for (var i = 0; i < corners.length; i++) {
                corners[i].c.style.transform = "translate(" + (corners[i].sx * hw).toFixed(2) + "px, " + (corners[i].sy * hh).toFixed(2) + "px)";
            }
            dot.style.transform = "translate(" + ptr.x + "px, " + ptr.y + "px)";
            show(true);
            raf = window.requestAnimationFrame(frame);
        };

        var wake = function () {
            if (!raf) {
                last = 0;
                raf = window.requestAnimationFrame(frame);
            }
        };

        window.addEventListener("pointermove", function (e) {
            if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
            ptr.x = e.clientX;
            ptr.y = e.clientY;
            ptr.inside = true;
            ptr.moved = true;
            if (!ptr.seen) {
                // First move: start on the pointer instead of flying in from the corner.
                ptr.seen = true;
                cx = ptr.x;
                cy = ptr.y;
            }
            wake();
        }, { passive: true });
        document.addEventListener("mouseout", function (e) {
            if (!e.relatedTarget) { ptr.inside = false; wake(); }
        }, { passive: true });
        window.addEventListener("scroll", function () { ptr.moved = true; wake(); }, { passive: true, capture: true });
        window.addEventListener("blur", function () { ptr.inside = false; wake(); });
    }

    /* ---------- WebGL nebula (btw.bio page visualizer) ----------
       Slow coloured smoke; the bass makes it brighter and folds it more, a kick lights it for a moment.
       There is no audio here, so a calm made-up beat (the btw.bio demo beat) drives it. */
    function initNebula() {
        var canvas = $("viz-page");
        if (!canvas || reducedMotion) return null;
        var gl = null;
        try {
            gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
        } catch (e) { gl = null; }
        if (!gl) return null;

        var HEAD = "precision mediump float;\n" +
            "uniform vec2 r; uniform float t, bass, mid, high, kick, fade; uniform vec3 c1, c2;\n" +
            "float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n" +
            "float ns(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);\n" +
            "  return mix(mix(hs(i), hs(i + vec2(1., 0.)), u.x), mix(hs(i + vec2(0., 1.)), hs(i + vec2(1., 1.)), u.x), u.y); }\n" +
            "float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * ns(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }\n" +
            "vec2 cuv(){ return (gl_FragCoord.xy - .5 * r) / min(r.x, r.y); }\n" +
            "void out3(vec3 col){ col = clamp(col, 0., 1.) * fade; gl_FragColor = vec4(col, max(col.r, max(col.g, col.b))); }\n";
        var NEBULA = "void main(){\n" +
            "  vec2 uv = cuv();\n" +
            "  vec2 q = vec2(fbm(uv * 1.5 + t), fbm(uv * 1.5 - t + 3.1));\n" +
            "  vec2 w = vec2(fbm(uv * 1.5 + 2. * q + vec2(1.7, 9.2) + t * 1.3), fbm(uv * 1.5 + 2. * q + vec2(8.3, 2.8) - t));\n" +
            "  float f = fbm(uv * 1.5 + (1.5 + bass * 1.6) * w);\n" +
            "  vec3 col = mix(c1, c2, clamp(q.x * 1.5 - .25, 0., 1.));\n" +
            "  float lum = smoothstep(.22, .88, f) * (.42 + bass * 1.15 + kick * .55 + high * .25);\n" +
            "  out3(col * lum * smoothstep(1.25, .15, length(uv)));\n" +
            "}";

        var compile = function (type, src) {
            var s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
        };
        var vs = compile(gl.VERTEX_SHADER, "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }");
        var fs = compile(gl.FRAGMENT_SHADER, HEAD + NEBULA);
        if (!vs || !fs) return null;
        var prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        gl.useProgram(prog);

        var buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(prog, "p");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        var u = {};
        ["r", "t", "bass", "mid", "high", "kick", "fade", "c1", "c2"].forEach(function (n) {
            u[n] = gl.getUniformLocation(prog, n);
        });

        var lost = false;
        canvas.addEventListener("webglcontextlost", function (e) {
            e.preventDefault();
            lost = true;
        });

        var size = function () {
            // Half resolution: the shapes are soft, so nobody sees the difference, and phones stay cool.
            var dpr = Math.min(window.devicePixelRatio || 1, 2) * 0.5;
            canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
            canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
            gl.viewport(0, 0, canvas.width, canvas.height);
        };
        size();
        window.addEventListener("resize", size);

        var C1 = [30 / 255, 215 / 255, 96 / 255];   // --accent #1ed760
        var C2 = [88 / 255, 101 / 255, 242 / 255];  // --grad #5865f2
        var KICK_STRENGTH = 0.45;
        var active = false;
        var phase = 0, fade = 0, last = 0, raf = 0;
        var demoT = 0, lastKick = 0, demoNext = 0;
        var bass = 0, mid = 0, high = 0, kick = 0;

        var bandAt = function (x, hit) {
            return (0.24 + 0.14 * Math.sin(demoT * 1.6 + x * 9) + 0.09 * Math.sin(demoT * 2.7 - x * 17) + (1 - x) * 0.28 * hit) * (0.95 - x * 0.35);
        };

        var frame = function (now) {
            raf = 0;
            if (lost) return;
            var dt = last ? Math.min(100, now - last) : 16;
            last = now;
            var k = dt / 16.67;
            demoT += dt / 1000;
            var hit = Math.max(0, 1 - (now - lastKick) / 320);
            if (now >= demoNext) {
                demoNext = now + 700 + Math.random() * 300;
                lastKick = now;
                kick = 1;
            }
            var b = 0, m = 0, h = 0, i;
            for (i = 0; i < 12; i++) b += bandAt((i + 0.5) / 48, hit);
            for (i = 12; i < 32; i++) m += bandAt((i + 0.5) / 48, hit);
            for (i = 32; i < 48; i++) h += bandAt((i + 0.5) / 48, hit);
            var easeK = Math.min(1, 0.3 * k);
            bass += (Math.max(0, Math.min(1, b / 12)) - bass) * easeK;
            mid += (Math.max(0, Math.min(1, m / 20)) - mid) * easeK;
            high += (Math.max(0, Math.min(1, h / 16)) - high) * easeK;
            kick *= Math.pow(0.86, k);

            var want = active ? 1 : 0;
            fade += (want - fade) * (want > fade ? 0.04 : 0.05) * k;
            phase = (phase + (dt / 1000) * (0.035 + mid * 0.09)) % 1000;

            gl.uniform2f(u.r, canvas.width, canvas.height);
            gl.uniform1f(u.t, phase);
            gl.uniform1f(u.bass, bass);
            gl.uniform1f(u.mid, mid);
            gl.uniform1f(u.high, high);
            gl.uniform1f(u.kick, kick * KICK_STRENGTH);
            gl.uniform1f(u.fade, fade);
            gl.uniform3fv(u.c1, C1);
            gl.uniform3fv(u.c2, C2);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (fade > 0.003) gl.drawArrays(gl.TRIANGLES, 0, 3);
            if (active || fade > 0.003) raf = window.requestAnimationFrame(frame);
            else last = 0;
        };

        document.addEventListener("visibilitychange", function () {
            if (!document.hidden && active && !raf) { last = 0; raf = window.requestAnimationFrame(frame); }
        });

        return {
            start: function () {
                if (active) return;
                active = true;
                last = 0;
                raf = window.requestAnimationFrame(frame);
            }
        };
    }

    /* ---------- sections: dots, reveal, spring pop, smooth jumps ---------- */
    var POP_FRAMES = [
        { opacity: 0, transform: "scale(0.78)", easing: "cubic-bezier(0.2, 0.75, 0.35, 1)" },
        { opacity: 1, transform: "scale(1.04)", offset: 0.26, easing: "ease-in-out" },
        { transform: "scale(0.992)", offset: 0.52, easing: "ease-in-out" },
        { transform: "scale(1.003)", offset: 0.76, easing: "ease-in-out" },
        { opacity: 1, transform: "scale(1)" }
    ];

    /** The parts of a section that pop in turn: its title, then every card of a grid (or the one panel). */
    function popParts(sec) {
        var inner = sec.querySelector(":scope > .psec-inner");
        if (!inner) return [];
        var out = [];
        Array.prototype.forEach.call(inner.children, function (c) {
            if (c.classList.contains("psec-grid")) Array.prototype.push.apply(out, Array.prototype.slice.call(c.children));
            else out.push(c);
        });
        return out;
    }

    /** Pop: a section's parts spring up one after another once its top is near the middle of the screen, and
     *  play again each time it comes back (they reset once it is fully off screen). Reduce motion: shown as they are. */
    function popReveal(pops) {
        var running = new Map();
        var stop = function (sec) {
            (running.get(sec) || []).forEach(function (a) { a.cancel(); });
            running.delete(sec);
        };
        if (reducedMotion || typeof Element.prototype.animate !== "function") {
            pops.forEach(function (sec) { sec.classList.add("seen"); });
            return;
        }
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                var sec = entry.target;
                if (!entry.isIntersecting || sec.classList.contains("seen")) return;
                stop(sec);
                sec.classList.add("seen");
                // A long grid does not keep the last cards waiting: the steps stop growing after the ninth part.
                var anims = popParts(sec).map(function (el, i) {
                    return el.animate(POP_FRAMES, { duration: 560, delay: Math.min(i, 8) * 70, fill: "backwards" });
                });
                running.set(sec, anims);
                // On the clock: a page whose frames are held back still ends up shown.
                window.setTimeout(function () {
                    if (running.get(sec) === anims) anims.forEach(function (a) { if (a.playState !== "finished") a.finish(); });
                }, 560 + Math.min(anims.length, 9) * 70 + 200);
            });
        }, { rootMargin: "-1px 0px -55% 0px" });
        pops.forEach(function (sec) { io.observe(sec); });

        // -1px: the section right above or below one in view only touches the screen's edge, and counts as gone.
        var ioGone = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) return;
                stop(entry.target);
                entry.target.classList.remove("seen");
            });
        }, { rootMargin: "-1px 0px" });
        pops.forEach(function (sec) { ioGone.observe(sec); });
    }

    /** Snap scrolling: one wheel flick, swipe or key press moves exactly one section, with no free dragging in
     *  between. A section taller than the screen still scrolls normally until its edge, and so does anything
     *  scrollable inside a section. */
    function pager(list) {
        var root = docEl;
        root.classList.add("js-pager");
        // A section up to this much taller than the screen counts as fitting: no extra swipe for a few hidden pixels.
        var SLACK = 40;
        var busy = false;
        var doneTimer = 0;
        var lastWheelAt = 0;
        var lastMag = 0;

        var vh = function () { return window.innerHeight; };
        var docTop = function (el) { return el.getBoundingClientRect().top + window.scrollY; };
        // The section across the middle of the screen.
        var current = function () {
            var mid = vh() / 2;
            for (var i = 0; i < list.length; i++) {
                var r = list[i].getBoundingClientRect();
                if (r.top <= mid && r.bottom > mid) return i;
            }
            return -1;
        };
        var finish = function () {
            busy = false;
            window.clearTimeout(doneTimer);
        };
        window.addEventListener("scrollend", function () { if (busy) window.setTimeout(finish, 60); });
        var go = function (top) {
            busy = true;
            window.clearTimeout(doneTimer);
            doneTimer = window.setTimeout(finish, reducedMotion ? 120 : 950);
            window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: reducedMotion ? "auto" : "smooth" });
        };

        /** dir 1 = down, -1 = up. Returns false when the browser should scroll by itself instead. */
        var step = function (dir) {
            var i = current();
            if (i < 0) return false;
            var r = list[i].getBoundingClientRect();
            if (dir > 0) {
                if (r.bottom > vh() + SLACK) return false; // more of this section below
                var next = list[i + 1];
                if (!next) return false; // past the last section: plain scrolling
                go(docTop(next));
                return true;
            }
            if (r.top < -SLACK) {
                // Inside a tall section, or between two: a short section is shown from its top again.
                if (r.height <= vh() + SLACK) go(docTop(list[i]));
                else return false;
                return true;
            }
            var prev = list[i - 1];
            if (!prev) return false;
            // A tall previous section is entered from its bottom, so nothing is skipped.
            var pr = prev.getBoundingClientRect();
            go(pr.height <= vh() + SLACK ? docTop(prev) : docTop(prev) + pr.height - vh());
            return true;
        };

        // An element between the target and the page that can still scroll that way keeps the gesture.
        var innerScroll = function (target, dir) {
            for (var el = target instanceof Element ? target : null; el && el !== document.body && el !== root; el = el.parentElement) {
                if (el.scrollHeight <= el.clientHeight + 1) continue;
                var oy = getComputedStyle(el).overflowY;
                if (oy !== "auto" && oy !== "scroll") continue;
                if (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
            }
            return false;
        };
        var locked = function () { return body.classList.contains("locked"); };

        window.addEventListener("wheel", function (e) {
            if (locked() || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
            var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh() : 1);
            var dir = Math.sign(dy);
            if (!dir || innerScroll(e.target, dir)) return;
            // A trackpad flick keeps sending smaller and smaller events for a second or more ("momentum"). Only a
            // pause, or a sudden stronger push, starts a new gesture.
            var now = performance.now();
            var mag = Math.abs(dy);
            var fresh = now - lastWheelAt > 220 || mag > lastMag * 1.6 + 8;
            lastWheelAt = now;
            lastMag = mag;
            if (busy) {
                e.preventDefault();
                return;
            }
            var i = current();
            var r = i >= 0 ? list[i].getBoundingClientRect() : null;
            // Native scrolling inside a tall section (the next/previous check runs in step()).
            if (r && ((dir > 0 && r.bottom > vh() + SLACK) || (dir < 0 && r.top < -SLACK && r.height > vh() + SLACK))) return;
            if (!fresh || mag < 4) {
                if (i >= 0) e.preventDefault();
                return;
            }
            if (step(dir)) e.preventDefault();
        }, { passive: false });

        window.addEventListener("keydown", function (e) {
            if (locked() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
            var t = e.target;
            if (t instanceof Element && t.closest('input, textarea, select, button, [contenteditable], audio, video, [role="slider"]')) return;
            var keys = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1, " ": e.shiftKey ? -1 : 1 };
            var dir = keys[e.key];
            if (!dir) return;
            if (busy) {
                e.preventDefault();
                return;
            }
            if (step(dir)) e.preventDefault();
        });

        // Touch: the finger does not drag the page between sections; a swipe pages once it ends.
        var touch = null;
        window.addEventListener("touchstart", function (e) {
            touch = e.touches.length === 1 && !locked() ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: performance.now(), axis: "", native: false } : null;
        }, { passive: true });
        window.addEventListener("touchmove", function (e) {
            if (!touch || e.touches.length !== 1) return;
            var dx = e.touches[0].clientX - touch.x;
            var dy = e.touches[0].clientY - touch.y;
            // Decided on the first move: once the browser starts scrolling it can no longer be stopped.
            if (!touch.axis) {
                if (!dx && !dy) return;
                touch.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
                if (touch.axis === "y") {
                    var dir = dy < 0 ? 1 : -1;
                    var i = current();
                    var r = i >= 0 ? list[i].getBoundingClientRect() : null;
                    touch.native = innerScroll(e.target, dir) || !r || (dir > 0 ? r.bottom > vh() + SLACK || !list[i + 1] : r.top < -SLACK && r.height > vh() + SLACK);
                }
            }
            if (touch.axis === "y" && !touch.native && e.cancelable) e.preventDefault();
        }, { passive: false });
        window.addEventListener("touchend", function (e) {
            var t0 = touch;
            touch = null;
            if (!t0 || t0.axis !== "y" || t0.native || busy) return;
            var dy = (e.changedTouches[0] ? e.changedTouches[0].clientY : t0.y) - t0.y;
            var fast = Math.abs(dy) / Math.max(1, performance.now() - t0.at) > 0.3;
            if (Math.abs(dy) > 40 || (fast && Math.abs(dy) > 12)) step(dy < 0 ? 1 : -1);
        });
    }

    function initSections() {
        docEl.classList.add("sec-js");
        var list = Array.prototype.slice.call(document.querySelectorAll(".psec"));
        var dots = Array.prototype.slice.call(document.querySelectorAll(".sec-dot"));
        if (!list.length) return;

        // Dots and the "Scroll for more" hint are links to #sec-N (they work without JavaScript too).
        document.addEventListener("click", function (e) {
            var a = e.target instanceof Element ? e.target.closest("a[data-go]") : null;
            var target = a ? document.getElementById(a.getAttribute("data-go") || "") : null;
            if (!target) return;
            e.preventDefault();
            window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: reducedMotion ? "auto" : "smooth" });
        });

        if (docEl.classList.contains("snap")) pager(list);

        if (!("IntersectionObserver" in window)) {
            list.forEach(function (el) { el.classList.add("seen"); });
            return;
        }
        // The section across the middle of the screen is the current one.
        var mid = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                dots.forEach(function (d) {
                    if (d.getAttribute("data-go") === entry.target.id) d.setAttribute("aria-current", "true");
                    else d.removeAttribute("aria-current");
                });
            });
        }, { rootMargin: "-45% 0px -54% 0px" });
        list.forEach(function (el) { mid.observe(el); });

        // Pop (the page's reveal): the sections that follow it (not the card).
        var popOn = body.classList.contains("rv-pop");
        var pops = popOn ? list.filter(function (el) { return !el.classList.contains("psec-hero"); }) : [];
        // Each section is revealed once, as its top comes a little into view.
        var reveal = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("seen");
                reveal.unobserve(entry.target);
            });
        }, { rootMargin: "0px 0px -12% 0px" });
        list.filter(function (el) { return pops.indexOf(el) < 0; }).forEach(function (el) { reveal.observe(el); });

        if (pops.length) popReveal(pops);
    }

    /* ---------- card tilt ---------- */
    function initTilt() {
        var card = $("card");
        if (!card || reducedMotion || !window.matchMedia || !window.matchMedia("(hover: hover)").matches) return;
        var deg = 8;
        // The card always keeps a 3D transform and its own layer (removing it would drop the layer and snap text).
        var REST = "perspective(900px) rotateX(0deg) rotateY(0deg)";
        card.style.setProperty("will-change", "transform");
        card.style.setProperty("transform", REST);
        var frame = 0;
        // Sections mode: the card tilts only while it is on screen.
        var onScreen = true;
        if ("IntersectionObserver" in window) {
            new IntersectionObserver(function (entries) {
                onScreen = entries[0].isIntersecting;
                if (onScreen) return;
                window.cancelAnimationFrame(frame);
                card.style.setProperty("transform", REST);
            }).observe(card);
        }
        var tilted = false;
        window.addEventListener("mousemove", function (e) {
            if (!onScreen) return;
            window.cancelAnimationFrame(frame);
            frame = window.requestAnimationFrame(function () {
                // Relative to the card itself (−1 … 1 at its edges), so the tilt is felt while hovering the card.
                var r = card.getBoundingClientRect();
                if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
                    if (tilted) card.style.setProperty("transform", REST);
                    tilted = false;
                    return;
                }
                tilted = true;
                var clamp = function (v) { return Math.max(-1, Math.min(1, v)); };
                var dx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
                var dy = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
                // The side under the cursor comes toward the viewer.
                card.style.setProperty("transform", "perspective(900px) rotateX(" + (dy * deg).toFixed(2) + "deg) rotateY(" + (-dx * deg).toFixed(2) + "deg)");
            });
        });
        docEl.addEventListener("mouseleave", function () {
            window.cancelAnimationFrame(frame);
            card.style.setProperty("transform", REST);
        });
    }

    /* ---------- boot ---------- */
    fillFingerprint();
    startLyricAnimation();
    loadActiveUsers();
    window.setInterval(loadActiveUsers, 60 * 1000);
    loadReleases();
    loadRepoStars();
    initSections();
    cascadePull();
    initTilt();
    startTargetCursor();

    var nebula = initNebula();
    initEnter(function () {
        cascadePull();
        if (nebula) nebula.start();
    });
})();
