import { BAYER, hash, hex, mix, type RGB } from "./palette";
import { renderer, type Renderer } from "./voxel";
import { activity, drawCity, drawIcon, drawRoom, ID, type IconKind } from "./scenes";
import { createSky } from "./sky";
import { initBuddy, mountBuddyPage, openChat, reactToTheme, renderBuddy, stepBuddy } from "./buddy";
import { darkQuery, isDark, localTime, palette, reduceMotion, world } from "./world";

interface RoomInfo {
	name: string;
	text: string;
	go?: string;
	chat?: boolean;
	k: string;
}

interface Scenes {
	room: Renderer | null;
	city: Renderer | null;
	icons: { r: Renderer; draw: ReturnType<typeof drawIcon> }[];
	hover: number;
	info: Record<number, RoomInfo>;
}

let scenes: Scenes = { room: null, city: null, icons: [], hover: 0, info: {} };
const t0 = performance.now();
const sceneTime = () => (reduceMotion ? 0 : (performance.now() - t0) / 1000);

function drawScenes(): void {
	const t = sceneTime();
	const p = palette();
	scenes.room?.frame(t, p, drawRoom, scenes.hover);
	// The room's lamp and monitor should not light the city or the icons.
	const flat = { ...p, lights: [] };
	scenes.city?.frame(t, flat, drawCity, 0);
	for (const i of scenes.icons) i.r.frame(t, flat, i.draw, 0);
	const clock = document.getElementById("clock");
	if (clock) clock.textContent = localTime();
	const now = document.getElementById("now");
	if (now) now.textContent = world.cityHome ? "flying a kite on the roof" : world.roomAway ? "out walking the page with you" : activity(t).label;
}

// ---------- theme ----------

function applyStoredTheme(): void {
	try {
		const t = localStorage.getItem("theme");
		if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
	} catch {
		// Storage blocked: follow the OS setting.
	}
}

function syncLightsLabel(): void {
	const label = document.getElementById("lightsLabel");
	if (label) label.textContent = isDark() ? "Lights on" : "Lights off";
}

function onThemeChange(): void {
	syncLightsLabel();
	paintThumbs();
	drawScenes();
	if (reduceMotion) sky.frame(performance.now());
}

// ---------- project thumbnails and language bars ----------

const FALLBACK_ACCENTS = ["#2f55e8", "#16936a", "#e4532c", "#7a3fc8"];

function paintThumbs(): void {
	document.querySelectorAll<HTMLCanvasElement>(".card canvas").forEach((c, n) => {
		const g = c.getContext("2d")!;
		const raw = c.dataset.accent ?? "";
		const A = hex(/^#[0-9a-f]{6}$/i.test(raw) ? raw : FALLBACK_ACCENTS[n % FALLBACK_ACCENTS.length]);
		const B = mix(A, [255, 255, 255], 0.5);
		const bg: RGB = isDark() ? [22, 26, 48] : [248, 249, 252];
		const phone = c.dataset.frame === "phone";
		const im = g.createImageData(80, 60);
		const d = im.data;
		for (let y = 0; y < 60; y++)
			for (let x = 0; x < 80; x++) {
				// Dithered radial blob with a little phone or browser frame on top.
				const f = 1 - Math.hypot(x - 40 - n * 4, y - 34) / 48 + BAYER[(y & 3) * 4 + (x & 3)] * 0.35;
				let c3: RGB = f > 0.78 ? B : f > 0.45 ? A : bg;
				const fx0 = phone ? 30 : 14;
				const fx1 = phone ? 50 : 66;
				const fy0 = phone ? 8 : 12;
				if (x >= fx0 && x <= fx1 && y >= fy0) {
					const edge = x === fx0 || x === fx1 || y === fy0 || (!phone && y === fy0 + 4);
					c3 = edge ? [22, 26, 46] : (y - fy0) % 6 < 2 && x > fx0 + 3 && x < fx0 + 6 + hash(y, n) * (fx1 - fx0 - 8) ? A : [248, 249, 252];
				}
				const i = (y * 80 + x) * 4;
				d[i] = c3[0];
				d[i + 1] = c3[1];
				d[i + 2] = c3[2];
				d[i + 3] = 255;
			}
		g.putImageData(im, 0, 0);
	});
}

const LANG_COLORS = ["#2f55e8", "#e4532c", "#16936a", "#7a3fc8", "#8a90a8"];

interface WakatimeResponse {
	languages?: { name: string; percent: number }[];
	human_readable_total_including_other_language?: string;
	human_readable_daily_average?: string;
}

async function loadWakatime(signal: AbortSignal): Promise<void> {
	const langs = document.getElementById("langs");
	if (!langs) return;
	let data: WakatimeResponse;
	try {
		const res = await fetch("/api/wakatime", { signal });
		if (!res.ok) throw new Error(String(res.status));
		data = (await res.json()) as WakatimeResponse;
	} catch {
		if (!signal.aborted) langs.querySelector(".lang-empty")?.removeAttribute("hidden");
		return;
	}
	const short = (s?: string) => (s ? s.replace(/ hrs?/, "h").replace(/ mins?/, "m") : "--");
	const total = document.getElementById("wkTotal");
	const avg = document.getElementById("wkAvg");
	if (total) total.textContent = short(data.human_readable_total_including_other_language);
	if (avg) avg.textContent = short(data.human_readable_daily_average);

	const top = (data.languages ?? []).filter((l) => l.percent >= 1).slice(0, 5);
	if (!top.length) {
		langs.querySelector(".lang-empty")?.removeAttribute("hidden");
		return;
	}
	const max = top[0].percent;
	top.forEach((l, n) => {
		const row = document.createElement("div");
		row.className = "lang";
		const name = document.createElement("span");
		name.textContent = l.name;
		const c = document.createElement("canvas");
		c.width = 100;
		c.height = 7;
		const pct = document.createElement("span");
		pct.textContent = `${Math.round(l.percent)}%`;
		for (const el of [name, c, pct]) row.appendChild(el);
		langs.appendChild(row);
		const g = c.getContext("2d")!;
		const v = (l.percent / max) * 100;
		g.fillStyle = LANG_COLORS[n % LANG_COLORS.length];
		for (let y = 0; y < 7; y++)
			for (let x = 0; x < 100; x++) {
				const edge = x < v ? 1 : 1 - (x - v) / 6;
				if (edge > BAYER[(y & 3) * 4 + (x & 3)]) g.fillRect(x, y, 1, 1);
			}
	});
}

// ---------- hero room interaction ----------

function mountRoom(canvas: HTMLCanvasElement, signal: AbortSignal): Renderer {
	const room = renderer(canvas, 160, 96);
	const place = canvas.dataset.location || "my city";
	scenes.info = {
		[ID.monitor]: { name: "Monitor", text: "Selected work, shipped.", go: "#projects", k: "#6ee7c8" },
		[ID.shelf]: { name: "Bookshelf", text: "Notes on AI, edge infra and shipping.", go: "#writing", k: "#f2b84b" },
		[ID.rack]: { name: "Homelab rack", text: "Live coding stats from WakaTime.", go: "#stats", k: "#4dff9a" },
		[ID.board]: { name: "Whiteboard", text: "The stack I build with.", go: "#stack", k: "#9db4ff" },
		[ID.window]: { name: "Window", text: `${place}, out there. Say hello.`, go: "#contact", k: "#ffc23d" },
		[ID.me]: { name: "Ismail", text: "That's me. Ask me anything.", chat: true, k: "#3a5cff" },
		[ID.cat]: { name: "The cat", text: "Head of QA. Sleeps through every deploy.", k: "#e8923a" },
		[ID.clock]: { name: "Wall clock", text: "", k: "#e9ecf7" },
		[ID.certs]: { name: "Certificates", text: "Courses and certifications.", go: "/certificates", k: "#c9a24a" },
	};
	const info = scenes.info;
	const tip = document.getElementById("tip")!;
	const stage = document.getElementById("stage")!;
	const go = (dest: string) => {
		if (dest.startsWith("#")) document.querySelector(dest)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
		else location.href = dest;
	};
	const act = (id: number) => {
		const i = info[id];
		if (i?.chat) openChat();
		else if (i?.go) go(i.go);
	};
	const pick = (e: PointerEvent | MouseEvent) => {
		const r = canvas.getBoundingClientRect();
		const x = Math.floor(((e.clientX - r.left) / r.width) * room.W);
		const y = Math.floor(((e.clientY - r.top) / r.height) * room.H);
		return x >= 0 && y >= 0 && x < room.W && y < room.H ? room.idAt(x, y) : 0;
	};
	const setHover = (id: number) => {
		if (id === scenes.hover) return;
		scenes.hover = id;
		drawScenes();
	};
	const showTip = (id: number, x: number, y: number) => {
		const i = info[id];
		if (!i) {
			tip.hidden = true;
			return;
		}
		tip.replaceChildren();
		const strong = document.createElement("strong");
		strong.textContent = i.name;
		const text = id === ID.clock ? `It is ${localTime()} here.` : i.text;
		tip.appendChild(strong);
		tip.appendChild(document.createTextNode(text + (i.go ? " Click to open →" : i.chat ? " Click to chat →" : "")));
		const s = stage.getBoundingClientRect();
		tip.style.left = `${Math.min(x - s.left, s.width - 250)}px`;
		tip.style.top = `${y - s.top}px`;
		tip.hidden = false;
	};
	canvas.addEventListener("pointermove", (e) => {
		const hit = pick(e);
		const id = info[hit] ? hit : 0;
		canvas.style.cursor = info[id]?.go || info[id]?.chat ? "pointer" : "default";
		showTip(id, e.clientX, e.clientY);
		setHover(id);
	}, { signal });
	canvas.addEventListener("pointerleave", () => {
		tip.hidden = true;
		setHover(0);
	}, { signal });
	canvas.addEventListener("click", (e) => act(pick(e)), { signal });

	const keys = document.getElementById("keys");
	if (keys)
		for (const id of [ID.monitor, ID.rack, ID.shelf, ID.board, ID.window, ID.me]) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "key";
			b.textContent = info[id].name;
			b.style.setProperty("--k", info[id].k);
			b.addEventListener("mouseenter", () => setHover(id));
			b.addEventListener("focus", () => setHover(id));
			b.addEventListener("mouseleave", () => setHover(0));
			b.addEventListener("blur", () => setHover(0));
			b.addEventListener("click", () => act(id));
			keys.appendChild(b);
		}
	return room;
}

// ---------- page lifecycle ----------

let pageAbort: AbortController | null = null;

function mountPage(): void {
	pageAbort?.abort();
	pageAbort = new AbortController();
	const { signal } = pageAbort;

	const roomEl = document.getElementById("room") as HTMLCanvasElement | null;
	const cityEl = document.getElementById("city") as HTMLCanvasElement | null;
	scenes = {
		room: null,
		city: cityEl ? renderer(cityEl, 112, 90) : null,
		icons: [...document.querySelectorAll<HTMLCanvasElement>("canvas[data-icon]")].map((c) => ({
			r: renderer(c, 46, 34),
			draw: drawIcon(c.dataset.icon as IconKind),
		})),
		hover: 0,
		info: {},
	};
	if (roomEl) scenes.room = mountRoom(roomEl, signal);

	// The rooftop me in the footer opens the chat too.
	if (cityEl && scenes.city) {
		const city = scenes.city;
		const cityId = (e: MouseEvent) => {
			const r = cityEl.getBoundingClientRect();
			return city.idAt(Math.floor(((e.clientX - r.left) / r.width) * city.W), Math.floor(((e.clientY - r.top) / r.height) * city.H));
		};
		cityEl.addEventListener("pointermove", (e) => (cityEl.style.cursor = cityId(e) === ID.me ? "pointer" : "default"), { signal });
		cityEl.addEventListener("click", (e) => cityId(e) === ID.me && openChat(), { signal });
	}

	syncLightsLabel();
	paintThumbs();
	mountBuddyPage(signal);
	void loadWakatime(signal);
	drawScenes();
}

// ---------- boot (once per full page load) ----------

const sky = createSky(document.getElementById("sky") as HTMLCanvasElement);
initBuddy();

document.addEventListener("click", (e) => {
	if (!(e.target instanceof Element) || !e.target.closest("[data-lights]")) return;
	const next = isDark() ? "light" : "dark";
	document.documentElement.dataset.theme = next;
	try {
		localStorage.setItem("theme", next);
	} catch {
		// Storage blocked: the choice lasts for this page only.
	}
	onThemeChange();
	reactToTheme();
});
darkQuery.addEventListener("change", onThemeChange);
// The router swaps <html> attributes on navigation; restore the theme before paint.
document.addEventListener("astro:after-swap", applyStoredTheme);
document.addEventListener("astro:page-load", mountPage);

// One loop for everything. rAF pauses on its own while the tab is hidden.
let lastSky = 0;
let lastScenes = 0;
let lastSprite = 0;
function loop(now: number): void {
	if (!reduceMotion && now - lastSky > 33) {
		lastSky = now;
		sky.frame(now);
	}
	if (now - lastScenes > (reduceMotion ? 30000 : 250)) {
		lastScenes = now;
		drawScenes();
	}
	if (now - lastSprite > 100) {
		lastSprite = now;
		renderBuddy(now);
	}
	stepBuddy(now);
	requestAnimationFrame(loop);
}
if (reduceMotion) {
	addEventListener("scroll", () => sky.frame(performance.now()), { passive: true });
	sky.frame(performance.now());
}
requestAnimationFrame(loop);
