/** Clock shell powered by Blood Wasm core (surface.wasm).
 *  Visual markup & CSS stay verbatim from the original app (fallback rule for exact UI/UX parity);
 *  Blood Wasm owns civil-time hand angles, cumulative second-hand stepping, theme resolution,
 *  tick/numeral geometry, next-tick delay, and minute cache key.
 *  JS is pure browser glue: load wasm, read browser state, call exports, update DOM.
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
        return wasm.clock_resolve_theme(storedCode(), mq.matches ? 1 : 0) === 1 ? "dark" : "light";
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
    // Inline script in index.html sets theme before paint; sync aria-pressed only.
    $("themeBtn").setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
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
        if (storedCode() === 0 && wasm) setTheme(resolveTheme(), false);
    });

    /* ================= dial furniture (geometry from Blood) ================= */
    function buildDial() {
        const ticks = $("ticks");
        for (let i = 0n; i < 60n; i++) {
            const major = wasm.clock_tick_is_major(i);
            const len = wasm.clock_tick_len_cqw(i);
            const w = wasm.clock_tick_width_cqw(i);
            const angle = wasm.clock_tick_angle_deg(i);
            const ty = wasm.clock_tick_translate_y_cqw(i);
            const t = document.createElement("div");
            t.className = "tick " + (major ? "major" : "minor");
            t.style.height = len + "cqw";
            if (major) t.style.width = w + "cqw";
            t.style.transform = `translate(-50%,-50%) rotate(${angle}deg) translateY(-${ty.toFixed(2)}cqw)`;
            ticks.appendChild(t);
        }
        const nums = $("numerals");
        for (let i = 1n; i <= 12n; i++) {
            const x = wasm.clock_numeral_x_cqw(i);
            const y = wasm.clock_numeral_y_cqw(i);
            const n = document.createElement("div");
            n.className = "numeral";
            n.textContent = String(i);
            n.style.transform = `translate(calc(-50% + ${x.toFixed(2)}cqw), calc(-50% + ${y.toFixed(2)}cqw))`;
            nums.appendChild(n);
        }
    }

    /* ================= movement: quartz step (1Hz) via Blood Wasm ================= */
    let booting = !RM;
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
        const hDeg = wasm.clock_hour_deg(epochMs, tzOffsetMin);
        const mDeg = wasm.clock_minute_deg(epochMs, tzOffsetMin);
        const first = prevSec === null;
        const targetSecDeg = wasm.clock_step(secHandle, BigInt(s));
        const snapped = !first && wasm.clock_was_snapped(secHandle) && s !== prevSec;
        prevSec = s;

        hHour.style.transform = `rotate(${hDeg.toFixed(3)}deg)`;
        hMin.style.transform = `rotate(${mDeg.toFixed(3)}deg)`;
        if (snapped) {
            snapSecondTo(targetSecDeg);
            return;
        }
        hSec.style.transform = `rotate(${targetSecDeg.toFixed(2)}deg)`;
    }

    /* ================= formatters ================= */
    // Locale-specific 12/24h and month/weekday names come from Intl (browser locale);
    // Blood provides the minute cache key so JS does no date/time math.
    const fTime = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
    const fWd = new Intl.DateTimeFormat(undefined, { weekday: "short" });
    const fMd = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

    let lastMinuteKey = null;
    function updateTimeText(now) {
        const key = wasm.clock_minute_key(BigInt(now.getTime()), -now.getTimezoneOffset());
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
            setTimeout(tick, Number(wasm.clock_next_tick_delay_ms(BigInt(Date.now()))));
        }
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) sync();
        });
        sync();
        scheduleTick();
    }

    async function initWasm() {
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
        buildDial();
        startClock();
    }

    initWasm().catch((err) => {
        console.error("Blood Wasm failed to load:", err);
    });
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
