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

    fillFingerprint();
    startLyricAnimation();
    loadActiveUsers();
    window.setInterval(loadActiveUsers, 60 * 1000);
    loadReleases();
    initSectionDots();
    initTilt();
})();
