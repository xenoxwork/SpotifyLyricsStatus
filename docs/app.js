/* SpotifyLyricsStatus — landing page script
   © 2026 kutsalxenox · GPL-3.0-or-later */

(function () {
    "use strict";

    // Replaced at build time by tools/build-site.mjs — matches the "parmak izi" in the plugin settings.
    var FINGERPRINT = "E78AD558C8E431F4";
    var REPO = "xenoxwork/SpotifyLyricsStatus";
    var COUNTER_NS = "spotifylyricsstatus";
    var ATTRIBUTION = "\n\n— SpotifyLyricsStatus · © 2026 kutsalxenox · https://github.com/" + REPO;

    var $ = function (id) { return document.getElementById(id); };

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

        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) { line.textContent = LYRICS[0]; return; }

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
                    empty.className = "release release-empty";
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
                    li.className = "release";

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
                    link.className = "btn btn-small btn-ghost";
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
                li.className = "release release-empty";
                li.textContent = "Sürüm listesi yüklenemedi — GitHub Releases sayfasına bakabilirsin.";
                list.appendChild(li);
            });
    }

    /* ---------- copy keeps attribution ---------- */
    document.addEventListener("copy", function (event) {
        var selection = window.getSelection && window.getSelection();
        var text = selection ? selection.toString() : "";
        if (!text || !event.clipboardData) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", text + ATTRIBUTION);
    });

    /* ---------- section dots ---------- */
    function initSectionDots() {
        var dots = Array.prototype.slice.call(document.querySelectorAll(".dots a[data-dot]"));
        if (!dots.length || !("IntersectionObserver" in window)) return;

        var byId = {};
        dots.forEach(function (dot) { byId[dot.getAttribute("data-dot")] = dot; });

        var setActive = function (id) {
            dots.forEach(function (dot) {
                if (dot.getAttribute("data-dot") === id) dot.setAttribute("aria-current", "true");
                else dot.removeAttribute("aria-current");
            });
        };

        var targets = dots
            .map(function (dot) { return document.getElementById(dot.getAttribute("data-dot")); })
            .filter(Boolean);

        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) setActive(entry.target.id);
            });
        }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });

        targets.forEach(function (el) { observer.observe(el); });
    }

    /* ---------- liquid glass tilt ---------- */
    function initTilt() {
        var stage = $("tilt");
        var card = stage && stage.querySelector(".profile-card");
        if (!stage || !card) return;

        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
        if (reduce || coarse) return;

        var MAX_DEG = 6;
        var frame = 0;

        stage.addEventListener("pointermove", function (event) {
            if (frame) return;
            frame = window.requestAnimationFrame(function () {
                frame = 0;
                var rect = stage.getBoundingClientRect();
                var px = (event.clientX - rect.left) / rect.width - 0.5;
                var py = (event.clientY - rect.top) / rect.height - 0.5;
                card.style.setProperty("--ry", (px * MAX_DEG * 2).toFixed(2) + "deg");
                card.style.setProperty("--rx", (-py * MAX_DEG * 2).toFixed(2) + "deg");
            });
        });

        stage.addEventListener("pointerleave", function () {
            card.style.setProperty("--ry", "0deg");
            card.style.setProperty("--rx", "0deg");
        });
    }

    /* ---------- intro overlay ---------- */
    function initIntro() {
        var intro = $("intro");
        if (!intro) return;
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var hide = function () {
            intro.classList.add("hide");
            window.setTimeout(function () { if (intro.parentNode) intro.parentNode.removeChild(intro); }, 800);
        };
        if (reduce) { hide(); return; }
        window.setTimeout(hide, 950);
    }

    /* ---------- custom cursor: corner brackets + dot + click ring ---------- */
    function initCustomCursor() {
        var fine = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!fine || reduce) return;

        var root = document.createElement("div");
        root.className = "tc on";
        ["tl", "tr", "br", "bl"].forEach(function (pos) {
            var corner = document.createElement("span");
            corner.className = "tc-c tc-" + pos;
            root.appendChild(corner);
        });
        var dot = document.createElement("span");
        dot.className = "tc-dot on";
        document.body.appendChild(root);
        document.body.appendChild(dot);
        document.body.classList.add("cursor-on");

        var x = window.innerWidth / 2, y = window.innerHeight / 2;
        var cx = x, cy = y, dx = x, dy = y;

        document.addEventListener("pointermove", function (event) {
            x = event.clientX;
            y = event.clientY;
            var target = event.target;
            var hot = target && target.closest && target.closest("a, button, summary, .btn, .badge");
            root.classList.toggle("hot", !!hot);
        }, { passive: true });

        document.addEventListener("pointerdown", function (event) {
            root.classList.add("down");

            var ring = document.createElement("span");
            ring.className = "click-ring";
            ring.style.left = event.clientX + "px";
            ring.style.top = event.clientY + "px";
            document.body.appendChild(ring);
            window.setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 600);
        });
        document.addEventListener("pointerup", function () { root.classList.remove("down"); });
        document.addEventListener("mouseleave", function () { root.classList.remove("on"); dot.classList.remove("on"); });
        document.addEventListener("mouseenter", function () { root.classList.add("on"); dot.classList.add("on"); });

        (function loop() {
            cx += (x - cx) * 0.22;
            cy += (y - cy) * 0.22;
            dx += (x - dx) * 0.55;
            dy += (y - dy) * 0.55;
            root.style.transform = "translate3d(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px,0)";
            dot.style.transform = "translate3d(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px,0)";
            window.requestAnimationFrame(loop);
        })();
    }

    /* ---------- particle canvas (soft constellation behind the glass) ---------- */
    function initParticles() {
        var canvas = $("fx");
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!canvas || !canvas.getContext || reduce) return;

        var ctx = canvas.getContext("2d");
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var W = 0, H = 0, parts = [];
        var pointer = { x: -9999, y: -9999 };
        var COUNT = 64;

        function resize() {
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = Math.floor(W * dpr);
            canvas.height = Math.floor(H * dpr);
            canvas.style.width = W + "px";
            canvas.style.height = H + "px";
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        function seed() {
            parts = [];
            for (var i = 0; i < COUNT; i++) {
                parts.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: (Math.random() - 0.5) * 0.22,
                    vy: -0.08 - Math.random() * 0.28,
                    r: 0.8 + Math.random() * 1.8,
                    hue: Math.random() < 0.55 ? "30,215,96" : (Math.random() < 0.5 ? "88,101,242" : "168,85,247"),
                    a: 0.25 + Math.random() * 0.35
                });
            }
        }

        window.addEventListener("pointermove", function (event) { pointer.x = event.clientX; pointer.y = event.clientY; }, { passive: true });

        function frame() {
            window.requestAnimationFrame(frame);
            if (document.hidden) return;

            ctx.clearRect(0, 0, W, H);
            for (var i = 0; i < parts.length; i++) {
                var p = parts[i];
                p.x += p.vx;
                p.y += p.vy;
                if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
                if (p.x < -10) p.x = W + 10;
                if (p.x > W + 10) p.x = -10;

                var ddx = p.x - pointer.x, ddy = p.y - pointer.y;
                var d2 = ddx * ddx + ddy * ddy;
                if (d2 < 14000) {
                    var push = (1 - d2 / 14000) * 0.6;
                    p.x += ddx * push * 0.04;
                    p.y += ddy * push * 0.04;
                }

                ctx.beginPath();
                ctx.fillStyle = "rgba(" + p.hue + "," + p.a + ")";
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();

                for (var j = i + 1; j < parts.length; j++) {
                    var q = parts[j];
                    var lx = p.x - q.x, ly = p.y - q.y;
                    var l2 = lx * lx + ly * ly;
                    if (l2 < 9000) {
                        ctx.strokeStyle = "rgba(255,255,255," + (0.06 * (1 - l2 / 9000)).toFixed(3) + ")";
                        ctx.lineWidth = 0.6;
                        ctx.beginPath();
                        ctx.moveTo(p.x, p.y);
                        ctx.lineTo(q.x, q.y);
                        ctx.stroke();
                    }
                }
            }
        }

        resize();
        seed();
        window.addEventListener("resize", function () { resize(); seed(); });
        window.requestAnimationFrame(frame);
    }

    /* ---------- spotlight following the pointer over glass cards ---------- */
    function initSpotlight() {
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) return;

        document.addEventListener("pointermove", function (event) {
            var target = event.target;
            var card = target && target.closest && target.closest(".card, .profile-card, .stat, .flow-step, .release");
            if (!card) return;
            var rect = card.getBoundingClientRect();
            card.style.setProperty("--mx", ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + "%");
            card.style.setProperty("--my", ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + "%");
        }, { passive: true });
    }

    /* ---------- scroll reveal ---------- */
    function initScrollReveal() {
        if (!("IntersectionObserver" in window)) return;
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) return;

        var list = Array.prototype.slice.call(document.querySelectorAll(".section-head, .card, .flow-step, .stat, .steps, .terminal, details, .footer-row"));
        list.forEach(function (el) { el.classList.add("reveal"); });

        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("in");
                    io.unobserve(entry.target);
                }
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });

        list.forEach(function (el) { io.observe(el); });
    }

    fillFingerprint();
    initIntro();
    startLyricAnimation();
    loadActiveUsers();
    window.setInterval(loadActiveUsers, 60 * 1000);
    loadReleases();
    initSectionDots();
    initTilt();
    initCustomCursor();
    initParticles();
    initSpotlight();
    initScrollReveal();
})();
