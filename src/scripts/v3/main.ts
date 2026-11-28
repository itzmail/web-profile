import { BAYER, hash, hex, mix, type RGB } from "./palette";
import { paintSprites } from "./sprites";
import { mountRoom } from "./room";
import { mountNotes } from "./notes";
import { mountProjects } from "./projects";
import { initBuddy, reactToTheme, renderBuddy } from "./buddy";
import { darkQuery, isDark, reduceMotion } from "./world";

// ---------- theme ----------

function applyStoredTheme(): void {
	try {
		const t = localStorage.getItem("theme");
		if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
	} catch {
		// Storage blocked: follow the OS setting.
	}
}

/** The light switch: lever up means the lights are on (light theme). */
function syncLights(): void {
	const sw = document.querySelector<HTMLButtonElement>("[data-lights]");
	if (!sw) return;
	sw.setAttribute("aria-checked", String(!isDark()));
	sw.title = isDark() ? "Turn the lights on" : "Turn the lights off";
}

function onThemeChange(): void {
	syncLights();
	paintThumbs();
}

// ---------- project thumbnails ----------

const FALLBACK_ACCENTS = ["#2f55e8", "#16936a", "#e4532c", "#7a3fc8"];

function paintThumbs(): void {
	document.querySelectorAll<HTMLCanvasElement>(".card canvas, canvas[data-thumb]").forEach((c, n) => {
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

interface WakatimeResponse {
	human_readable_total_including_other_language?: string;
}

/** Put this week's WakaTime total on the laptop's tooltip. */
async function loadWakatime(signal: AbortSignal): Promise<void> {
	const tip = document.querySelector<HTMLElement>("[data-wakatime]");
	if (!tip) return;
	try {
		const res = await fetch("/api/wakatime", { signal });
		if (!res.ok) return;
		const total = ((await res.json()) as WakatimeResponse).human_readable_total_including_other_language;
		if (total) tip.textContent = `I've been coding ${total.replace(/ hrs?/, "h").replace(/ mins?/, "m")} this week.`;
	} catch {
		// Offline or blocked: the laptop keeps its default line.
	}
}

// ---------- hero floats and chips ----------

function mountHero(signal: AbortSignal): void {
	document.querySelectorAll<HTMLElement>(".float").forEach((el) => {
		let timer = 0;
		el.addEventListener("click", () => {
			// Pop, and keep the tooltip open for touch screens that have no hover.
			el.classList.remove("pop");
			void el.offsetWidth; // restart the animation
			el.classList.add("pop", "open");
			clearTimeout(timer);
			timer = window.setTimeout(() => el.classList.remove("open"), 2200);
		}, { signal });
	});
	document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) => {
		b.addEventListener("click", async () => {
			try {
				await navigator.clipboard.writeText(b.dataset.copy ?? "");
				b.textContent = "Copied ✓";
			} catch {
				location.href = `mailto:${b.dataset.copy}`;
				return;
			}
			setTimeout(() => (b.textContent = "Copy email"), 1600);
		}, { signal });
	});
}

// ---------- page lifecycle ----------

let pageAbort: AbortController | null = null;
let footerStep: ((now: number) => void) | null = null;
let deskStep: ((now: number) => void) | null = null;

function mountPage(): void {
	pageAbort?.abort();
	pageAbort = new AbortController();
	const { signal } = pageAbort;

	paintSprites();
	syncLights();
	paintThumbs();
	mountHero(signal);
	const room = document.getElementById("room") as HTMLCanvasElement | null;
	footerStep = room ? mountRoom(room, signal) : null;
	deskStep = mountNotes(signal);
	mountProjects(signal);
	void loadWakatime(signal);
}

// ---------- boot (once per full page load) ----------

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
let lastSprite = 0;
let lastFooter = 0;
let lastDesk = 0;
function loop(now: number): void {
	// The footer room is pixel art; 30 fps is plenty, and a still frame with reduced motion.
	if (footerStep && now - lastFooter > (reduceMotion ? 1000 : 33)) {
		lastFooter = now;
		footerStep(now);
	}
	if (deskStep && now - lastDesk > (reduceMotion ? 1000 : 33)) {
		lastDesk = now;
		deskStep(now);
	}
	if (now - lastSprite > 100) {
		lastSprite = now;
		renderBuddy(now);
	}
	requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
