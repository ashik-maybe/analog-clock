/** Clock shell powered by Blood Wasm core (surface.wasm).
 *  Visual markup & CSS stay verbatim from the original app (fallback rule for exact UI/UX parity);
 *  Blood Wasm owns civil-time hand angles, cumulative second-hand stepping, and theme resolution.
 */
(() => {
    const $ = (id) => document.getElementById(id);
    const root = document.documentElement;
    const hSec = $("hSec"),
        hMin = $("hMin"),
        hHour = $("hHour"),
        metaTheme = $("metaTheme"),
        a11yTime = $("a11yTime");

    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const store = (k, v) => {
        try {
            localStorage.setItem(k, v);
        } catch {}
    };
    const read = (k) => {
        try {
            return localStorage.getItem(k);
        } catch {
            return null;
        }
    };
    const storedCode = () => {
        const v = read("clock-theme");
        if (v === "light") return 1;
        if (v === "dark") return 2;
        return 0;
    };

    let wasm = null;
    let secHandle = 0n;

    function resolveTheme() {
        if (wasm) {
            return wasm.clock_resolve_theme(storedCode(), mq.matches ? 1 : 0) === 1 ? "dark" : "light";
        }
        const v = read("clock-theme");
        if (v === "dark") return "dark";
        if (v === "light") return "light";
        return mq.matches ? "dark" : "light";
    }

    function setTheme(t, save) {
        root.dataset.theme = t;
        if (save) store("clock-theme", t);
        metaTheme.content = t === "dark" ? "#0a0b0d" : "#e4e7ec";
        $("themeBtn").setAttribute("aria-pressed", String(t === "dark"));
    }
    function toggleTheme() {
        setTheme(root.dataset.theme === "dark" ? "light" : "dark", true);
    }
    setTheme(resolveTheme(), false);
    $("themeBtn").addEventListener("click", toggleTheme);
    document.addEventListener("keydown", (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target;
        const tag = target && target.tagName;
        if (
            tag === "INPUT" ||
            tag === "TEXTAREA" ||
            tag === "SELECT" ||
            (target && target.isContentEditable)
        )
            return;
        if (e.key === "t" || e.key === "T") {
            e.preventDefault();
            toggleTheme();
        }
    });
    mq.addEventListener("change", () => {
        if (storedCode() === 0) setTheme(resolveTheme(), false);
    });

    /* ================= dial furniture ================= */
    const ticks = $("ticks");
    for (let i = 0; i < 60; i++) {
        const major = i % 5 === 0;
        const len = major ? 3 : 2.6,
            w = major ? 3.2 : 0.8,
            rout = 43;
        const t = document.createElement("div");
        t.className = "tick " + (major ? "major" : "minor");
        t.style.height = len + "cqw";
        if (major) t.style.width = w + "cqw";
        t.style.transform = `translate(-50%,-50%) rotate(${i * 6}deg) translateY(-${(rout - len / 2).toFixed(2)}cqw)`;
        ticks.appendChild(t);
    }
    const nums = $("numerals");
    for (let i = 1; i <= 12; i++) {
        const a = (i * 30 * Math.PI) / 180;
        const n = document.createElement("div");
        n.className = "numeral";
        n.textContent = i;
        n.style.transform = `translate(calc(-50% + ${(Math.sin(a) * 33.5).toFixed(2)}cqw), calc(-50% + ${(-Math.cos(a) * 33.5).toFixed(2)}cqw))`;
        nums.appendChild(n);
    }

    /* ================= movement: quartz step (1Hz) via Blood Wasm ================= */
    let booting = !RM;
    let secAngle = 0;
    let prevSec = null;
    function snapSecondTo(targetDeg) {
        const prev = hSec.style.transition;
        hSec.style.transition = "none";
        hSec.style.transform = `rotate(${targetDeg.toFixed(2)}deg)`;
        void hSec.offsetHeight;
        hSec.style.transition = prev;
    }
    function setHands(now) {
        const epochMs = BigInt(now.getTime());
        const tzOffsetMin = -now.getTimezoneOffset();
        const s = now.getSeconds();
        let hDeg, mDeg, targetSecDeg, snapped = false;

        if (wasm && secHandle !== 0n) {
            hDeg = wasm.clock_hour_deg(epochMs, tzOffsetMin);
            mDeg = wasm.clock_minute_deg(epochMs, tzOffsetMin);
            const first = prevSec === null;
            targetSecDeg = wasm.clock_step(secHandle, BigInt(s));
            snapped = !first && wasm.clock_was_snapped(secHandle) && s !== prevSec;
            prevSec = s;
        } else {
            const m = now.getMinutes() + s / 60;
            const h = (now.getHours() % 12) + m / 60;
            hDeg = h * 30;
            mDeg = m * 6;
            if (prevSec === null) {
                secAngle = s * 6;
            } else {
                const delta = (s - prevSec + 60) % 60;
                if (delta === 1) secAngle += 6;
                else if (delta !== 0) {
                    secAngle = s * 6;
                    snapped = true;
                }
            }
            prevSec = s;
            targetSecDeg = secAngle;
        }

        hHour.style.transform = `rotate(${hDeg.toFixed(3)}deg)`;
        hMin.style.transform = `rotate(${mDeg.toFixed(3)}deg)`;
        if (snapped) {
            snapSecondTo(targetSecDeg);
            return;
        }
        hSec.style.transform = `rotate(${targetSecDeg.toFixed(2)}deg)`;
    }

    /* ================= formatters ================= */
    const fTime = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
    const fWd = new Intl.DateTimeFormat(undefined, { weekday: "short" });
    const fMd = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

    let lastMinuteKey = "";
    function updateTimeText(now) {
        const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
        if (key === lastMinuteKey) return;
        lastMinuteKey = key;
        const text = `${fWd.format(now)} · ${fMd.format(now)} · ${fTime.format(now)}`;
        document.title = text;
        a11yTime.textContent = text;
        a11yTime.dateTime = now.toISOString();
    }

    function sync() {
        const now = new Date();
        if (!booting) setHands(now);
        updateTimeText(now);
    }

    function startClock() {
        if (booting) {
            [hHour, hMin, hSec].forEach((el) => el.classList.add("boot"));
            requestAnimationFrame(() => requestAnimationFrame(() => setHands(new Date())));
            setTimeout(() => {
                booting = false;
                [hHour, hMin, hSec].forEach((el) => el.classList.remove("boot"));
                sync();
            }, 1250);
        }
        function tick() {
            sync();
            scheduleTick();
        }
        function scheduleTick() {
            setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
        }
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) sync();
        });
        sync();
        scheduleTick();
    }

    async function initWasm() {
        try {
            const url = new URL("./surface.wasm", import.meta.url);
            const res = await fetch(url);
            const mod = WebAssembly.instantiateStreaming
                ? await WebAssembly.instantiateStreaming(res, {}).catch(async () => {
                      const bytes = await (await fetch(url)).arrayBuffer();
                      return WebAssembly.instantiate(bytes, {});
                  })
                : await WebAssembly.instantiate(await res.arrayBuffer(), {});
            wasm = mod.instance.exports;
            secHandle = wasm.clock_step_open();
            root.dataset.engine = "blood-wasm";
            setTheme(resolveTheme(), false);
        } catch (err) {
            console.warn("Blood Wasm fallback to JS:", err);
        }
        startClock();
    }

    initWasm();
})();

// Service worker: skip on localhost/127.0.0.1, register on real hosts.
if ("serviceWorker" in navigator) {
    const host = location.hostname;
    const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    if (!isLocal) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("./sw.js").catch(() => {});
        });
    }
}
