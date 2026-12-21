/* SpotifyLyricsStatus — landing page script
   © 2026 kutsalxenox · GPL-3.0-or-later
   Motion systems follow the btw.bio profile page: click-to-enter (katana), corners cursor, WebGL nebula,
   cascade entrance, spring pop sections, snap pager, and music-reactive effects (analyser, card beat,
   edge beat, beat shake, viz bars). Music: 30 s iTunes previews; lyrics: LRCLIB. */

(function () {
    "use strict";

    // Replaced at build time by tools/build-site.mjs — matches the "parmak izi" in the plugin settings.
    var FINGERPRINT = "CD78E13D1CD0FFD2";
    var REPO = "xenoxwork/SpotifyLyricsStatus";
    var COUNTER_NS = "spotifylyricsstatus";
    var ATTRIBUTION = "\n\n— SpotifyLyricsStatus · © 2026 kutsalxenox · https://github.com/" + REPO;

    var $ = function (id) { return document.getElementById(id); };
    var docEl = document.documentElement;
    var body = document.body;
    var reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

    var audio = $("audio");
    /** Set by initDemoVideo: re-checks whether the demo video is on screen (after the enter screen opens). */
    var demoKick = null;

    /* ---------- fingerprint ---------- */
    function fillFingerprint() {
        var value = /^[0-9A-F]{16}$/.test(FINGERPRINT) ? FINGERPRINT : "integrity.json";
        var ids = ["stat-fp", "fp-inline", "fp-footer"];
        for (var i = 0; i < ids.length; i++) {
            var el = $(ids[i]);
            if (el) el.textContent = value;
        }
    }

    /* ---------- hero widget: animated lyric line ---------- */
    var DEMO_LYRICS = [
        "Never gonna give you up, never gonna let you down",
        "Şehrin ışıkları sönüyor, biz hâlâ yoldayız",
        "Sadece orda bi dur",
        "Tengo solo una mentalité",
        "Benim tek bir düşünce yapım var."
    ];
    var lyricLines = DEMO_LYRICS;
    var lyricIdx = 0;

    function swapLyric(text) {
        var line = $("lyric-line");
        var bar = $("lyric-progress");
        if (!line) return;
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
    }

    function setLyricLines(lines) {
        lyricLines = lines && lines.length ? lines : DEMO_LYRICS;
        lyricIdx = 0;
        swapLyric(lyricLines[0]);
    }

    function initLyrics() {
        if (reducedMotion) {
            var line = $("lyric-line");
            if (line) line.textContent = DEMO_LYRICS[0];
            return;
        }
        swapLyric(lyricLines[0]);
        window.setInterval(function () {
            lyricIdx = (lyricIdx + 1) % lyricLines.length;
            swapLyric(lyricLines[lyricIdx]);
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

    /* ---------- releases + repo stars ---------- */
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

    var releasesTries = 0;

    /** Writes the latest release (tag + date) into the hero badge and the "Son sürüm" stat. */
    function paintLatestVersion(tag, iso) {
        if (!tag) return;
        var versionEl = $("stat-version");
        var heroEl = $("hero-version");
        var dateEl = $("stat-date");
        if (versionEl) versionEl.textContent = tag;
        if (heroEl) heroEl.textContent = tag;
        if (dateEl && iso) dateEl.textContent = formatDate(iso);
    }

    /** Shows the last version the API reported before the network answers (or when it is rate-limited). */
    function loadLatestFromCache() {
        try {
            var tag = window.localStorage.getItem("sls-latest-version");
            var iso = window.localStorage.getItem("sls-latest-date");
            if (tag) paintLatestVersion(tag, iso);
        } catch (e) { /* ignore */ }
    }

    function loadReleases() {
        var list = $("release-list");
        if (!list) return;

        fetch("https://api.github.com/repos/" + REPO + "/releases?per_page=6", { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)); })
            .then(function (releases) {
                releasesTries = 0;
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
                var latestTag = latest.tag_name || latest.name || "";
                paintLatestVersion(latestTag, latest.published_at);
                try {
                    window.localStorage.setItem("sls-latest-version", latestTag);
                    window.localStorage.setItem("sls-latest-date", latest.published_at || "");
                } catch (e) { /* ignore */ }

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
                // GitHub's API can be rate-limited: try again shortly (the cached/static version stays visible).
                if (releasesTries < 2) {
                    releasesTries++;
                    window.setTimeout(loadReleases, 8000);
                }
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

    /* ---------- audio engine: one analyser for the whole track (btw.bio visualizer.js) ----------
       48 log bands, each against its own recent peak, a kick when the bass jumps above the last moments.
       Without a live track (before the music starts, or if the analyser cannot hear it) a calm made-up beat
       drives the same outputs, so the background is never still. */
    function createEngine(el) {
        var BANDS = 48;
        var st = {
            bands: new Float32Array(BANDS),
            bass: 0, mid: 0, high: 0, kick: 0, kickStrength: 0.5,
            dt: 16, time: 0, playing: false, live: false
        };
        var subs = [];
        var kickSubs = [];
        var running = false;
        var raf = 0;
        var last = 0;

        // audio graph (made on the first play: the browser allows it after a click)
        var actx = null, srcNode = null, gainNode = null, analyser = null, freq = null;
        var edges = [], top = new Float32Array(BANDS).fill(0.3);
        var avgBass = 0, lastKick = 0;
        var volume = 0.6, muted = false;
        var liveSince = 0, livePeak = 0, dead = false;

        // made-up beat (btw.bio demo beat)
        var demoT = 0, demoLastKick = 0, demoNext = 0;

        var applyGain = function () {
            if (gainNode) gainNode.gain.value = muted ? 0 : volume;
            else if (el) el.volume = muted ? 0 : volume;
        };

        var attach = function () {
            if (analyser) return true;
            if (!el) return false;
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return false;
            try {
                actx = new AC();
                srcNode = actx.createMediaElementSource(el);
                gainNode = actx.createGain();
                gainNode.gain.value = muted ? 0 : volume;
                srcNode.connect(gainNode);
                gainNode.connect(actx.destination);
                analyser = actx.createAnalyser();
                analyser.fftSize = 4096;
                analyser.smoothingTimeConstant = 0.5;
                // The element plays at full volume and the gain carries the listener's volume, so the analyser
                // hears the whole track (same headroom as btw.bio's fullLevel).
                analyser.maxDecibels = -16;
                analyser.minDecibels = -88;
                srcNode.connect(analyser);
                freq = new Uint8Array(analyser.frequencyBinCount);
                var binHz = actx.sampleRate / analyser.fftSize;
                var lo = 40;
                var hi = Math.min(16000, actx.sampleRate / 2 - 500);
                edges = [];
                for (var i = 0; i < BANDS; i++) {
                    var a = Math.max(1, Math.floor((lo * Math.pow(hi / lo, i / BANDS)) / binHz));
                    var b = Math.max(a + 1, Math.ceil((lo * Math.pow(hi / lo, (i + 1) / BANDS)) / binHz));
                    edges.push([a, Math.min(b, freq.length)]);
                }
                el.volume = 1;
                return true;
            } catch (e) {
                analyser = null;
                return false;
            }
        };

        var analyse = function (now, k) {
            analyser.getByteFrequencyData(freq);
            var kickE = 0, i, j;
            for (i = 0; i < BANDS; i++) {
                var e = edges[i];
                var m = 0;
                for (j = e[0]; j < e[1]; j++) if (freq[j] > m) m = freq[j];
                var v = m / 255;
                if (i >= 2 && i <= 10) kickE += v / 9;
                if (v > livePeak) livePeak = v;
                // Each band against its own loudest recent value (falls back slowly, never below a floor).
                top[i] = Math.max(v, top[i] * Math.pow(0.9965, k), 0.28);
                var n = Math.pow(clamp01((v - 0.15) / (top[i] - 0.15)), 2);
                var cur = st.bands[i];
                st.bands[i] = cur + (n - cur) * (n > cur ? Math.min(1, 0.6 * k) : Math.min(1, 0.13 * k));
            }
            if (kickE > 0.42 && kickE > avgBass * 1.16 + 0.02 && now - lastKick > 170) {
                lastKick = now;
                st.kickStrength = clamp01(0.45 + (kickE - avgBass) * 3.2);
                st.kick = 1;
                for (i = 0; i < kickSubs.length; i++) kickSubs[i](st.kickStrength, st);
            }
            avgBass = avgBass * Math.pow(0.92, k) + kickE * (1 - Math.pow(0.92, k));
        };

        var demoBeat = function (now, k) {
            demoT += st.dt / 1000;
            var hit = Math.max(0, 1 - (now - demoLastKick) / 320);
            for (var i = 0; i < BANDS; i++) {
                var x = i / BANDS;
                var v = (0.24 + 0.14 * Math.sin(demoT * 1.6 + x * 9) + 0.09 * Math.sin(demoT * 2.7 - x * 17) + (1 - x) * 0.28 * hit) * (0.95 - x * 0.35);
                st.bands[i] += (clamp01(v) - st.bands[i]) * Math.min(1, 0.3 * k);
            }
            if (now >= demoNext) {
                demoNext = now + 700 + Math.random() * 300;
                demoLastKick = now;
                st.kickStrength = 0.5;
                st.kick = 1;
            }
        };

        var groups = function () {
            var b = 0, m = 0, h = 0, i;
            for (i = 0; i < 12; i++) b += st.bands[i];
            for (i = 12; i < 32; i++) m += st.bands[i];
            for (i = 32; i < BANDS; i++) h += st.bands[i];
            st.bass = b / 12;
            st.mid = m / 20;
            st.high = h / 16;
        };

        var frame = function (now) {
            raf = 0;
            if (!running) return;
            var dt = last ? Math.min(100, now - last) : 16;
            last = now;
            var k = dt / 16.67;
            st.dt = dt;
            st.time += dt / 1000;
            var live = !!(st.playing && analyser && !dead);
            if (live) {
                analyse(now, k);
                // A moment of playing decides whether the analyser really hears the track (CORS).
                if (liveSince && now - liveSince > 1200) {
                    if (livePeak < 0.03) { dead = true; live = false; }
                    else st.live = true;
                }
            }
            if (!live) {
                st.live = false;
                demoBeat(now, k);
            }
            st.kick *= Math.pow(0.86, k);
            groups();
            for (var i = 0; i < subs.length; i++) subs[i](st, now);
            raf = window.requestAnimationFrame(frame);
        };

        return {
            st: st,
            start: function () {
                if (running) return;
                running = true;
                last = 0;
                raf = window.requestAnimationFrame(frame);
            },
            add: function (fn) { subs.push(fn); },
            onKick: function (fn) { kickSubs.push(fn); },
            audioStarted: function () {
                st.playing = true;
                st.live = false;
                liveSince = performance.now();
                livePeak = 0;
                dead = false;
                if (attach()) {
                    if (actx.state === "suspended") actx.resume().catch(function () {});
                }
            },
            audioStopped: function () {
                st.playing = false;
                st.live = false;
                liveSince = 0;
                livePeak = 0;
            },
            setVolume: function (v) { volume = clamp01(v); applyGain(); },
            setMuted: function (m) { muted = !!m; applyGain(); },
            getVolume: function () { return volume; },
            isMuted: function () { return muted; }
        };
    }

    /* ---------- WebGL nebula (btw.bio page visualizer) ----------
       Slow coloured smoke; the bass makes it brighter and folds it more, a kick lights it for a moment. */
    function initNebula(engine) {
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
        var phase = 0, fade = 0, active = false;

        engine.add(function (st) {
            if (lost) return;
            var k = st.dt / 16.67;
            var want = active ? 1 : 0;
            fade += (want - fade) * (want > fade ? 0.04 : 0.05) * k;
            // Kept small, so the float stays precise after hours of play.
            phase = (phase + (st.dt / 1000) * (0.035 + st.mid * 0.09)) % 1000;
            gl.uniform2f(u.r, canvas.width, canvas.height);
            gl.uniform1f(u.t, phase);
            gl.uniform1f(u.bass, st.bass);
            gl.uniform1f(u.mid, st.mid);
            gl.uniform1f(u.high, st.high);
            gl.uniform1f(u.kick, st.kick * st.kickStrength);
            gl.uniform1f(u.fade, fade);
            gl.uniform3fv(u.c1, C1);
            gl.uniform3fv(u.c2, C2);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (fade > 0.003) gl.drawArrays(gl.TRIANGLES, 0, 3);
        });

        return { start: function () { active = true; } };
    }

    /* ---------- viz bars under the player (btw.bio barsStyle) ---------- */
    function initVizStrip(engine) {
        var canvas = $("viz-strip");
        if (!canvas || reducedMotion) return;
        var ctx = canvas.getContext("2d");
        if (!ctx) return;
        var W = 0, H = 0;
        var size = function () {
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = canvas.clientWidth;
            H = canvas.clientHeight;
            canvas.width = Math.max(1, Math.floor(W * dpr));
            canvas.height = Math.max(1, Math.floor(H * dpr));
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        size();
        window.addEventListener("resize", size);

        var C1 = [30, 215, 96], C2 = [88, 101, 242];
        var roundBar = function (x, y, w, h, r) {
            if (ctx.roundRect) {
                ctx.beginPath();
                ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
                ctx.fill();
            } else ctx.fillRect(x, y, w, h);
        };

        engine.add(function (st) {
            if (!W || !H) return;
            ctx.clearRect(0, 0, W, H);
            // Thin rounded bars from the middle out (bass in the middle, highs at the ends).
            var half = Math.max(10, Math.min(40, Math.floor(W / 2 / 7)));
            var v = new Array(half);
            var i, j;
            for (i = 0; i < half; i++) {
                var x = (i / Math.max(1, half - 1)) * (st.bands.length - 1);
                var a = Math.floor(x), b = Math.min(st.bands.length - 1, a + 1);
                v[i] = st.bands[a] + (st.bands[b] - st.bands[a]) * (x - a);
            }
            // A light blur across neighbours, so the shape is round instead of spiky.
            var c = v.slice();
            for (j = 0; j < half; j++) v[j] = (c[Math.max(0, j - 1)] + c[j] * 2 + c[Math.min(half - 1, j + 1)]) / 4;
            var gap = 3;
            var bw = Math.max(2, W / 2 / half - gap);
            for (var n = 0; n < half; n++) {
                var val = v[n];
                var bh = Math.max(3, val * (H - 2));
                var t = n / half;
                var r = Math.round(C2[0] + (C1[0] - C2[0]) * t);
                var g = Math.round(C2[1] + (C1[1] - C2[1]) * t);
                var bl = Math.round(C2[2] + (C1[2] - C2[2]) * t);
                ctx.fillStyle = "rgba(" + r + "," + g + "," + bl + "," + (0.45 + val * 0.55).toFixed(3) + ")";
                for (var side = -1; side <= 1; side += 2) {
                    var px = W / 2 + side * (n * (bw + gap) + gap / 2) - (side < 0 ? bw : 0);
                    roundBar(px, (H - bh) / 2, bw, bh, bw / 2);
                }
            }
        });
    }

    /* ---------- card effect to the music: the light running around the card edge speeds up on loud parts ---------- */
    function startCardBeat(engine, card, amount) {
        if (reducedMotion || !card) return;
        var a = Math.max(0, Math.min(10, Number(amount) || 0)) / 10;
        if (!a) return;
        var anim = null, rate = 1;
        var find = function () {
            if (anim && anim.playState !== "idle") return anim;
            var fx = card.querySelector(".card-fx");
            var list = fx && fx.getAnimations ? fx.getAnimations({ subtree: true }) : [];
            anim = null;
            for (var i = 0; i < list.length; i++) if (list[i].animationName === "cfx-turn") { anim = list[i]; break; }
            return anim;
        };
        engine.add(function (st) {
            var level = st.bass * 0.6 + st.mid * 0.4;
            var target = st.live ? Math.max(0.3, Math.min(5, 1 + a * ((level - 0.35) * 2.6 + st.kick * st.kickStrength * 1.8))) : 1;
            // Frame-rate independent easing: up quickly, down gently.
            var k = st.dt / 16.67;
            rate += (target - rate) * (1 - Math.pow(target > rate ? 0.7 : 0.92, k));
            if (Math.abs(rate - 1) < 0.01 && !st.live) rate = 1;
            var x = find();
            if (x) x.playbackRate = Number(rate.toFixed(3));
        });
    }

    /* ---------- the same light lines on every panel and widget (gentler) ---------- */
    function startEdgeBeat(engine, amount) {
        if (reducedMotion) return;
        var a = Math.max(0, Math.min(10, Number(amount) || 0)) / 10;
        if (!a) return;
        var anims = [];
        var at = -1e9;
        var rate = 1;
        engine.add(function (st, now) {
            var level = st.bass * 0.6 + st.mid * 0.4;
            var target = st.live ? Math.max(0.4, Math.min(3.5, 1 + a * ((level - 0.35) * 2.4 + st.kick * st.kickStrength * 1.6))) : 1;
            var k = st.dt / 16.67;
            rate += (target - rate) * (1 - Math.pow(target > rate ? 0.7 : 0.92, k));
            if (Math.abs(rate - 1) < 0.01 && !st.live) rate = 1;
            if (now - at > 1500) {
                at = now;
                anims = [];
                var all = document.getAnimations ? document.getAnimations() : [];
                for (var i = 0; i < all.length; i++) if (all[i].animationName === "wfx-turn") anims.push(all[i]);
            }
            for (var j = 0; j < anims.length; j++) anims[j].playbackRate = Number(rate.toFixed(3));
        });
    }

    /* ---------- beat shake (btw.bio startBeatShake): on each kick the card jumps a few pixels and settles ---------- */
    function startBeatShake(engine, el, sens) {
        if (reducedMotion || !el) return;
        var s = Math.max(1, Math.min(10, Number(sens) || 5));
        var amp = 1.2 + s * 0.48, turnBy = 0.25 + s * 0.065, grow = 0.004 + s * 0.0012;
        var SWAY_PX = 1 + s * 0.3, SWAY_DEG = 0.1 + s * 0.04, SWAY_ROUND = 6000 - s * 200;
        var kick = 0, dir = [0, 0, 1], sway = 0, phase = 0, lastKick = 0, pulse = 0;

        engine.onKick(function (strength) {
            kick = Math.min(1, 0.45 + s * 0.03 + Math.max(0, strength - 0.45) * 1.4);
            var ang = Math.random() * Math.PI * 2;
            dir = [Math.cos(ang), Math.sin(ang), Math.random() < 0.5 ? -1 : 1];
            lastKick = performance.now();
        });

        engine.add(function (st, now) {
            kick *= st.live ? (0.84 + s * 0.006) : 0.8;
            pulse += (Math.max(0, st.kick * st.kickStrength) * 1.6 - pulse) * 0.3;
            phase = (phase + (st.dt / SWAY_ROUND) * Math.PI * 2) % (Math.PI * 2);
            // Calm parts: with no kick for a moment the card drifts in a slow circle instead of freezing flat.
            var calm = st.live && now - lastKick > 500;
            sway += ((calm ? 1 : 0) - sway) * (calm ? 0.02 : 0.08);
            if (kick < 0.01 && pulse < 0.01 && sway < 0.01) {
                kick = 0;
                sway = 0;
                el.style.removeProperty("translate");
                el.style.removeProperty("rotate");
                el.style.removeProperty("scale");
                return;
            }
            var sx = Math.sin(phase) * SWAY_PX * sway;
            var sy = -Math.cos(phase) * SWAY_PX * sway;
            el.style.setProperty("translate", (dir[0] * kick * amp + sx).toFixed(2) + "px " + (dir[1] * kick * amp + sy).toFixed(2) + "px");
            el.style.setProperty("rotate", (dir[2] * kick * turnBy + Math.sin(phase) * SWAY_DEG * sway).toFixed(3) + "deg");
            el.style.setProperty("scale", String((1 + kick * grow + Math.min(1, pulse) * s * 0.0008).toFixed(4)));
        });
    }

    /* ---------- music: full tracks from Audius + LRCLIB lyrics ----------
       Each entry streams the whole song from Audius (https://api.audius.co/v1/tracks/<id>/stream, CORS open, so the
       analyser hears it). If a track is gone, the 30 s iTunes preview of the same song takes over. */
    var PLAYLIST = [
        { title: "HAVHAVHAV", artist: "Lvbel C5", audius: "5z41PqV", q: "Lvbel C5 HAVHAVHAV" },
        { title: "ATM", artist: "Batuflex & Lvbel C5", audius: "wYvZ5", q: "Batuflex Lvbel C5 ATM" },
        { title: "Geceler", artist: "Ezhel", audius: "7lxNg", q: "Ezhel Geceler" },
        { title: "PAPARAZZI", artist: "UZI", audius: "jEaj1", q: "UZI PAPARAZZI" },
        { title: "Hanımefendi", artist: "Motive", audius: "dGJk1j2", q: "Motive Hanımefendi" },
        { title: "Vur", artist: "Blok3", audius: "KdE6orO", q: "Blok3 Vur" },
        { title: "İmdat", artist: "Çakal", audius: "jl374", q: "Çakal İmdat" },
        { title: "Antidepresan", artist: "Mert Demir & Mabel Matiz", audius: "g4N28W9", q: "Mert Demir Antidepresan" },
        { title: "Galiba", artist: "Sagopa Kajmer", audius: "32oGk", q: "Sagopa Kajmer Galiba" },
        { title: "TRALALA", artist: "manifest", audius: "wEpZz1", q: "manifest TRALALA" }
    ];
    var AUDIUS_APP = "SpotifyLyricsStatus";
    var tracks = [];
    var trackIndex = 0;
    var draggingSeek = false;

    function audiusStream(t) {
        return "https://api.audius.co/v1/tracks/" + t.audius + "/stream?app_name=" + AUDIUS_APP;
    }

    function normText(s) {
        return String(s || "").toLowerCase().replace(/\u0307/g, "").replace(/[^a-z0-9çğıöşü]+/g, " ").trim();
    }
    function tokensOf(s) { return normText(s).split(" ").filter(Boolean); }

    /** The result whose artist and title match the wanted ones (the first hit is often another track). */
    function pickResult(results, artist, track) {
        var at = tokensOf(artist);
        var tt = tokensOf(track);
        var best = null;
        for (var i = 0; i < results.length; i++) {
            var p = results[i];
            if (!p || !p.previewUrl) continue;
            var a = normText(p.artistName);
            var t = normText(p.trackName);
            var artistHit = false;
            for (var j = 0; j < at.length; j++) if (a.indexOf(at[j]) >= 0) { artistHit = true; break; }
            var trackHit = t.indexOf(tt[0]) >= 0;
            if (trackHit && tt.length > 1) {
                for (var n = 0; n < tt.length; n++) if (t.indexOf(tt[n]) < 0) { trackHit = false; break; }
            }
            if (!artistHit || !trackHit) continue;
            var score = (t === normText(track) ? 2 : 0) + (a === normText(artist) ? 1 : 0);
            if (!best || score > best.score) best = { score: score, p: p };
        }
        return best ? best.p : null;
    }

    /** The 30 s iTunes preview of a song: only a fallback when the full track cannot be played. */
    function resolvePreview(t) {
        var key = "sls-trk:" + t.q;
        try {
            var cached = JSON.parse(window.localStorage.getItem(key) || "null");
            if (cached && cached.preview && Date.now() - cached.at < 7 * 864e5) return Promise.resolve(cached);
        } catch (e) { /* ignore */ }
        var url = "https://itunes.apple.com/search?term=" + encodeURIComponent(t.q) + "&media=music&entity=song&limit=15&country=TR";
        return fetch(url, { cache: "force-cache" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                var p = j && pickResult(j.results || [], t.artist, t.title);
                if (!p) return null;
                var out = { preview: p.previewUrl, art: p.artworkUrl100 ? p.artworkUrl100.replace("100x100bb", "300x300bb") : "", at: Date.now() };
                try { window.localStorage.setItem(key, JSON.stringify(out)); } catch (e) { /* ignore */ }
                return out;
            })
            .catch(function () { return null; });
    }

    /** Cover art of the full track (Audius artwork, cached a week). */
    function loadArt(i) {
        var t = tracks[i];
        if (!t || t.art || t.artTried) return;
        t.artTried = true;
        var key = "sls-art:" + t.audius;
        try {
            var cached = window.localStorage.getItem(key);
            if (cached) { t.art = cached; if (i === trackIndex) paintTrack(); return; }
        } catch (e) { /* ignore */ }
        fetch("https://api.audius.co/v1/tracks/" + t.audius + "?app_name=" + AUDIUS_APP)
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                var d = j && j.data;
                var art = d && d.artwork && (d.artwork["480x480"] || d.artwork["1000x1000"] || d.artwork["150x150"]);
                if (!art) return;
                t.art = art;
                try { window.localStorage.setItem(key, art); } catch (e) { /* ignore */ }
                if (i === trackIndex) paintTrack();
            })
            .catch(function () { /* no art: the gradient note stays */ });
    }

    function fmtTime(sec) {
        var s = Math.max(0, Math.floor(sec || 0));
        return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }

    function paintTrack() {
        var t = tracks[trackIndex];
        if (!t) return;
        var trackEl = $("mp-track"), artistEl = $("mp-artist");
        if (trackEl) trackEl.textContent = t.title;
        if (artistEl) artistEl.textContent = t.artist;
        var cover = $("mp-cover"), note = document.querySelector("#mp-art .mp-note");
        if (cover && t.art) {
            if (cover.getAttribute("src") !== t.art) cover.src = t.art;
            cover.hidden = false;
            if (note) note.style.display = "none";
        }
        // The hero widget follows the playing track too.
        var sub = $("spot-sub");
        if (sub) sub.textContent = t.artist + " — " + t.title;
        var spotCover = $("spot-cover"), spotNote = $("spot-note");
        if (spotCover && t.art) {
            if (spotCover.getAttribute("src") !== t.art) spotCover.src = t.art;
            spotCover.hidden = false;
            if (spotNote) spotNote.style.display = "none";
        }
        var rows = document.querySelectorAll("#track-list .track");
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("now", Number(rows[i].getAttribute("data-i")) === trackIndex);
    }

    function renderTracks() {
        var list = $("track-list");
        if (!list) return;
        list.innerHTML = "";
        PLAYLIST.forEach(function (entry, i) {
            var t = tracks[i];
            var li = document.createElement("li");
            li.className = "panel track" + (i === trackIndex ? " now" : "");
            li.setAttribute("data-i", String(i));
            var btn = document.createElement("button");
            btn.className = "track-btn";
            btn.type = "button";
            btn.setAttribute("aria-label", t.title + " — " + t.artist + " çal");
            var num = document.createElement("span");
            num.className = "track-num";
            num.textContent = String(i + 1).padStart(2, "0");
            var meta = document.createElement("span");
            meta.className = "track-meta";
            var b = document.createElement("b");
            b.textContent = t.title;
            var sp = document.createElement("span");
            sp.textContent = t.artist;
            meta.appendChild(b);
            meta.appendChild(sp);
            var eq = document.createElement("span");
            eq.className = "track-eq";
            eq.setAttribute("aria-hidden", "true");
            eq.innerHTML = "<i></i><i></i><i></i>";
            btn.appendChild(num);
            btn.appendChild(meta);
            btn.appendChild(eq);
            btn.addEventListener("click", function () { goto(i, true); });
            li.appendChild(btn);
            list.appendChild(li);
        });
    }

    /** The full track is gone: the 30 s iTunes preview of the same song takes over. */
    function fallbackToPreview(i, play) {
        var t = tracks[i];
        if (!t) return;
        t.dead = true;
        if (t.preview) {
            if (play && i === trackIndex) {
                audio.src = t.preview;
                audio.play().catch(function () {});
            }
            return;
        }
        if (t.resolving) return;
        t.resolving = true;
        resolvePreview(t).then(function (p) {
            t.resolving = false;
            if (!p) return;
            t.preview = p.preview;
            if (!t.art && p.art) { t.art = p.art; paintTrack(); }
            if (i === trackIndex && play) {
                audio.src = t.preview;
                audio.play().catch(function () {});
            }
        });
    }

    function playTrack(i) {
        var t = tracks[i];
        if (!t || !audio) return;
        trackIndex = i;
        if (!t.dead) {
            var src = audiusStream(t);
            if (audio.src !== src) audio.src = src;
        } else if (t.preview) {
            if (audio.src !== t.preview) audio.src = t.preview;
        } else {
            paintTrack();
            fallbackToPreview(i, true);
            return;
        }
        paintTrack();
        loadLyrics(t, i);
        loadArt(i);
        audio.play().catch(function () { /* autoplay blocked: the play button still works */ });
    }

    function goto(i, play) {
        var n = tracks.length;
        i = ((i % n) + n) % n;
        if (play) playTrack(i);
        else { trackIndex = i; paintTrack(); }
    }

    /** Called once the page opens (the enter click lets the browser start the sound). */
    function startMusic() {
        if (!audio) return;
        playTrack(trackIndex);
    }

    function loadLyrics(t, index) {
        var key = "sls-lyr:" + t.artist + "|" + t.title;
        var cached = null;
        try { cached = JSON.parse(window.localStorage.getItem(key) || "null"); } catch (e) { cached = null; }
        if (cached) {
            setLyricLines(cached.lines && cached.lines.length ? cached.lines : null);
            return;
        }
        var url = "https://lrclib.net/api/search?artist_name=" + encodeURIComponent(t.artist) + "&track_name=" + encodeURIComponent(t.title);
        fetch(url)
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (list) {
                var lines = null;
                if (Array.isArray(list)) {
                    for (var i = 0; i < list.length; i++) {
                        if (list[i] && list[i].plainLyrics) {
                            lines = String(list[i].plainLyrics).split(/\r?\n/)
                                .map(function (s) { return s.trim(); })
                                .filter(function (s) { return s && !/^\[.*\]$/.test(s); })
                                .slice(0, 80);
                            break;
                        }
                    }
                }
                try { window.localStorage.setItem(key, JSON.stringify({ lines: lines || [] })); } catch (e) { /* ignore */ }
                if (trackIndex === index) setLyricLines(lines);
            })
            .catch(function () { if (trackIndex === index) setLyricLines(null); });
    }

    function initPlayer(engine) {
        if (!audio) return;
        var mp = $("mp"), playBtn = $("mp-play"), seek = $("mp-seek"), cur = $("mp-cur"), dur = $("mp-dur");

        // The list is ready at once: the full tracks stream straight from Audius.
        tracks = PLAYLIST.map(function (e) {
            return { title: e.title, artist: e.artist, audius: e.audius, q: e.q, art: "", preview: "", dead: false, artTried: false, resolving: false };
        });
        renderTracks();
        paintTrack();
        loadArt(0);
        // Covers of the rest, a moment apart (one small request each).
        var artChain = Promise.resolve();
        tracks.forEach(function (_, i) {
            if (i === 0) return;
            artChain = artChain
                .then(function () { return new Promise(function (r) { window.setTimeout(r, 220); }); })
                .then(function () { loadArt(i); });
        });

        if (!mp || !playBtn) return;

        var bar = { max: "", value: "", fill: "", cur: "", dur: "" };
        var raf = 0;
        var paint = function () {
            var d = Number.isFinite(audio.duration) ? audio.duration : 0;
            var pos = audio.currentTime || 0;
            if (seek && !draggingSeek) {
                var mx = String(Math.round(d * 10) / 10);
                var vl = String(Math.round(pos * 10) / 10);
                if (mx !== bar.max) seek.max = bar.max = mx;
                if (vl !== bar.value) seek.value = bar.value = vl;
            }
            var fill = (d ? Math.round((pos / d) * 1000) / 10 : 0) + "%";
            if (seek && fill !== bar.fill) seek.style.setProperty("--fill", (bar.fill = fill));
            var p = fmtTime(pos), l = fmtTime(d);
            if (cur && p !== bar.cur) cur.textContent = bar.cur = p;
            if (dur && l !== bar.dur) dur.textContent = bar.dur = l;
        };
        var loop = function () { paint(); raf = window.requestAnimationFrame(loop); };
        var run = function () {
            window.cancelAnimationFrame(raf);
            raf = 0;
            if (!audio.paused) loop();
            else paint();
        };
        var paintState = function () {
            var playing = !audio.paused;
            mp.classList.toggle("playing", playing);
            playBtn.setAttribute("aria-label", playing ? "Duraklat" : "Çal");
            run();
        };

        playBtn.addEventListener("click", function () {
            if (audio.paused) audio.play().catch(function () {});
            else audio.pause();
        });
        var prev = $("mp-prev"), next = $("mp-next");
        if (prev) prev.addEventListener("click", function () { goto(trackIndex - 1, true); });
        if (next) next.addEventListener("click", function () { goto(trackIndex + 1, true); });

        if (seek) {
            seek.addEventListener("pointerdown", function () { draggingSeek = true; });
            seek.addEventListener("input", function () {
                if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(Math.max(0, audio.duration - 0.05), Number(seek.value));
                paint();
            });
            var release = function () { draggingSeek = false; paint(); };
            seek.addEventListener("change", release);
            seek.addEventListener("pointerup", release);
            seek.addEventListener("pointercancel", release);
        }

        ["play", "pause", "ended"].forEach(function (ev) { audio.addEventListener(ev, paintState); });
        ["loadedmetadata", "durationchange", "seeked"].forEach(function (ev) { audio.addEventListener(ev, paint); });
        audio.addEventListener("timeupdate", function () { if (!raf) paint(); });

        audio.addEventListener("play", function () { engine.audioStarted(); });
        audio.addEventListener("pause", function () { engine.audioStopped(); });
        audio.addEventListener("ended", function () { goto(trackIndex + 1, true); });
        var lastErrorAt = 0;
        audio.addEventListener("error", function () {
            var now = Date.now();
            if (now - lastErrorAt < 500) return;
            lastErrorAt = now;
            var t = tracks[trackIndex];
            if (!t) return;
            var curSrc = audio.currentSrc || audio.src || "";
            if (!t.dead && curSrc.indexOf("audius.co") >= 0) {
                // Full track unavailable: the 30 s iTunes preview takes over.
                fallbackToPreview(trackIndex, true);
                return;
            }
            // If the anonymous request is refused, retry plain: the sound plays and the analyser stays on the beat.
            if (audio.getAttribute("crossorigin")) {
                audio.removeAttribute("crossorigin");
                var src = audio.src;
                audio.src = src;
                audio.play().catch(function () {});
                return;
            }
            if (t.preview && curSrc !== t.preview) {
                audio.src = t.preview;
                audio.play().catch(function () {});
            }
        });
        paintState();
    }

    /* ---------- sound pill (top-left, like btw.bio) ---------- */
    function initSound(engine) {
        var box = $("sound"), toggle = $("sound-toggle"), vol = $("sound-vol");
        if (!box || !toggle || !audio) return;
        var paint = function () {
            var silent = audio.paused || engine.isMuted() || engine.getVolume() === 0;
            box.classList.toggle("muted", silent);
            toggle.setAttribute("aria-label", silent ? "Sesi aç" : "Sesi kapat");
            if (vol) {
                var v = String(Math.round(engine.getVolume() * 100));
                if (vol.value !== v) vol.value = v;
                vol.style.setProperty("--fill", v + "%");
            }
        };
        toggle.addEventListener("click", function () {
            if (audio.paused || engine.isMuted() || engine.getVolume() === 0) {
                engine.setMuted(false);
                if (engine.getVolume() === 0) engine.setVolume(0.6);
                audio.play().catch(function () {});
            } else engine.setMuted(true);
            paint();
        });
        if (vol) {
            vol.addEventListener("input", function () {
                var v = Number(vol.value) / 100;
                engine.setVolume(v);
                engine.setMuted(v === 0);
                if (v > 0 && audio.paused) audio.play().catch(function () {});
                paint();
            });
        }
        ["play", "pause", "volumechange"].forEach(function (ev) { audio.addEventListener(ev, paint); });
        paint();
    }

    /* ---------- demo video: sound on when its section is reached, one owner at a time with the page music ---------- */
    function initDemoVideo() {
        var video = $("demo-video");
        if (!video) return;
        var box = $("demo");
        var soundBtn = $("demo-sound");
        /** We paused the page's music because the video took the sound; resume it when the video lets go. */
        var ducked = false;
        /** The browser refused unmuted autoplay: the next click / key press turns the sound on (a gesture allows it). */
        var soundBlocked = false;

        var play = function () {
            var p = video.play();
            if (p && p.catch) p.catch(function () { /* autoplay blocked until the first click */ });
        };

        /** The video is playing with sound on: it owns the speakers while it does. */
        var videoHasSound = function () {
            return !video.paused && !video.muted;
        };

        /** One owner at a time: the video's sound pauses the page music; mute, pause or scrolling away resumes it. */
        var syncMusic = function () {
            if (!audio) return;
            if (videoHasSound()) {
                if (!audio.paused) {
                    ducked = true;
                    audio.pause();
                }
            } else if (ducked) {
                ducked = false;
                audio.play().catch(function () { /* the play button still works */ });
            }
        };

        /** Changes the muted flag and the button look only — no music sync (callers decide when that runs). */
        var paintMuted = function (muted) {
            video.muted = muted;
            if (box) box.classList.toggle("sound-on", !muted);
            if (soundBtn) soundBtn.setAttribute("aria-label", muted ? "Demoya sesi aç" : "Demoyu sessize al");
        };

        var setMuted = function (muted) {
            paintMuted(muted);
            syncMusic();
        };

        /** Arriving at the video: its sound is on by default and the page music steps aside at once.
         *  The video is unmuted directly (not via setMuted): syncMusic must not hand the sound back before it plays.
         *  If the browser refuses sound without a gesture, it falls back to muted autoplay (and the music returns). */
        var enterSection = function () {
            if (document.hidden || reducedMotion || body.classList.contains("locked")) return;
            if (audio && !audio.paused) {
                ducked = true;
                audio.pause();
            }
            soundBlocked = false;
            paintMuted(false);
            var p = video.play();
            if (p && p.catch) p.catch(function () {
                soundBlocked = true;
                setMuted(true);
                play();
            });
        };

        var leaveSection = function () {
            soundBlocked = false;
            video.pause();
            if (!video.muted) paintMuted(true);
            syncMusic();
        };

        if ("IntersectionObserver" in window) {
            new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) enterSection();
                    else leaveSection();
                });
            }, { threshold: 0.35 }).observe(video);
        } else if (!reducedMotion) {
            play();
        }

        // After the enter screen opens (or the tab comes back) the observer does not fire again: check by hand.
        var inView = function () {
            var r = video.getBoundingClientRect();
            var vh = window.innerHeight || 1;
            return r.bottom > vh * 0.2 && r.top < vh * 0.8;
        };
        demoKick = function () {
            if (body.classList.contains("locked") || document.hidden) return;
            if (inView() && video.paused) enterSection();
        };

        document.addEventListener("visibilitychange", function () {
            if (document.hidden) { video.pause(); syncMusic(); }
            else if (demoKick) demoKick();
        });

        video.addEventListener("click", function () {
            if (video.muted) {
                // A click is a gesture: it can always turn the sound on.
                soundBlocked = false;
                setMuted(false);
                if (video.paused) play();
                return;
            }
            if (video.paused) play();
            else video.pause();
        });
        ["play", "pause", "ended", "volumechange"].forEach(function (ev) { video.addEventListener(ev, syncMusic); });

        if (soundBtn) {
            soundBtn.addEventListener("click", function () {
                soundBlocked = false;
                setMuted(!video.muted);
                if (video.paused) play();
            });
        }

        // The browser refused unmuted autoplay: the first click / key press anywhere turns the sound on.
        var unlockSound = function (e) {
            if (!soundBlocked) return;
            var t = e.target;
            if (t && t.closest && t.closest("#demo-video, #demo-sound")) return; // their own click handlers do it
            soundBlocked = false;
            if (body.classList.contains("locked") || document.hidden || !inView()) return;
            paintMuted(false);
            var p = video.play();
            if (p && p.catch) p.catch(function () { soundBlocked = true; setMuted(true); });
        };
        document.addEventListener("pointerdown", unlockSound, true);
        document.addEventListener("keydown", unlockSound, true);

        // If the page music is started (player button, next track) while the video has sound, the video goes quiet.
        if (audio) {
            audio.addEventListener("play", function () {
                if (videoHasSound()) setMuted(true);
            });
        }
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
        card.style.setProperty("will-change", "transform, translate, rotate, scale");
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
    var engine = createEngine(audio);

    fillFingerprint();
    initLyrics();
    loadActiveUsers();
    window.setInterval(loadActiveUsers, 60 * 1000);
    loadLatestFromCache();
    loadReleases();
    loadRepoStars();
    initSections();
    cascadePull();
    initTilt();
    startTargetCursor();
    initPlayer(engine);
    initSound(engine);
    initDemoVideo();
    initVizStrip(engine);
    var nebula = initNebula(engine);
    startCardBeat(engine, $("card"), 8);
    startEdgeBeat(engine, 6);
    startBeatShake(engine, $("card"), 7);
    initEnter(function () {
        cascadePull();
        engine.start();
        if (nebula) nebula.start();
        startMusic();
        if (demoKick) demoKick();
    });
})();
