import { navigate } from "astro:transitions/client";
import { WALK, WC } from "./notes";
import { reduceMotion } from "./world";

/**
 * Projects pages: the cartridge grid (type filter, loading screen on open),
 * the screenshot gallery, and the copy buttons on the demo cheat codes.
 */

// ---------- grid + loading screen ----------

/** Draw one 8x12 walker frame from the notes sprite. */
function paintWalker(g: CanvasRenderingContext2D, f: number): void {
	g.clearRect(0, 0, 8, 12);
	WALK[f].forEach((row, y) =>
		[...row].forEach((ch, x) => {
			if (ch === ".") return;
			g.fillStyle = WC[ch];
			g.fillRect(x, y, 1, 1);
		})
	);
}

const LOAD_MS = 700;

function mountGrid(signal: AbortSignal): void {
	const cards = [...document.querySelectorAll<HTMLAnchorElement>(".pcard")];
	const loader = document.querySelector<HTMLElement>(".loader");
	if (!cards.length) return;
	// Coming back through the router: the old page may still show the loader.
	if (loader) loader.hidden = true;

	cards.forEach((card) =>
		card.addEventListener("click", (e) => {
			// Let new-tab clicks through untouched.
			if (!loader || reduceMotion || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			const canvas = loader.querySelector("canvas");
			const g = canvas?.getContext("2d");
			loader.querySelector<HTMLElement>("[data-loader-name]")!.textContent = card.dataset.title ?? "";
			loader.style.setProperty("--c", card.style.getPropertyValue("--c") || "var(--accent)");
			loader.hidden = false;
			// Keep walking until the router swaps the page in; a slow server just means a longer walk.
			let f = 0;
			const walk = g ? setInterval(() => paintWalker(g, (f = f ? 0 : 1)), 120) : 0;
			signal.addEventListener("abort", () => clearInterval(walk), { once: true });
			if (g) paintWalker(g, 0);
			setTimeout(() => void navigate(card.href).catch(() => location.assign(card.href)), LOAD_MS);
		}, { signal })
	);

	// Sticky-note type filter, kept in the URL.
	const buttons = [...document.querySelectorAll<HTMLButtonElement>(".arcade .sticky")];
	const items = [...document.querySelectorAll<HTMLElement>(".pgrid li")];
	function apply(type: string): void {
		buttons.forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.type ?? "") === type)));
		items.forEach((li) => (li.hidden = !!type && li.dataset.type !== type));
	}
	buttons.forEach((b) =>
		b.addEventListener("click", () => {
			const type = b.dataset.type ?? "";
			apply(type);
			const url = new URL(location.href);
			if (type) url.searchParams.set("type", type);
			else url.searchParams.delete("type");
			history.replaceState(history.state, "", url);
		}, { signal })
	);
	const start = new URL(location.href).searchParams.get("type") ?? "";
	if (start && buttons.some((b) => b.dataset.type === start)) apply(start);
}

// ---------- screenshot gallery ----------

function mountGallery(signal: AbortSignal): void {
	const gallery = document.querySelector<HTMLElement>(".gallery");
	const imgs = gallery ? [...gallery.querySelectorAll<HTMLImageElement>(".frame-view img")] : [];
	const count = gallery?.querySelector<HTMLElement>(".gallery-count");
	if (!gallery || imgs.length < 2 || !count) return;
	let at = 0;

	function go(step: number): void {
		at = (at + step + imgs.length) % imgs.length;
		imgs.forEach((img, i) => (img.hidden = i !== at));
		count!.textContent = `${at + 1} / ${imgs.length}`;
	}
	gallery.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((b) =>
		b.addEventListener("click", () => go(Number(b.dataset.step)), { signal })
	);
	gallery.tabIndex = 0;
	gallery.addEventListener("keydown", (e) => {
		if (e.key === "ArrowLeft") go(-1);
		else if (e.key === "ArrowRight") go(1);
	}, { signal });
	// Swipe on touch screens.
	let x0 = 0;
	gallery.addEventListener("pointerdown", (e) => (x0 = e.clientX), { signal });
	gallery.addEventListener("pointerup", (e) => {
		const dx = e.clientX - x0;
		if (e.pointerType !== "mouse" && Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
	}, { signal });
}

// ---------- cheat-code copy buttons ----------

function mountCopy(signal: AbortSignal): void {
	document.querySelectorAll<HTMLButtonElement>("[data-copy-text]").forEach((b) =>
		b.addEventListener("click", async () => {
			try {
				await navigator.clipboard.writeText(b.dataset.copyText ?? "");
				b.textContent = "copied ✓";
			} catch {
				// Clipboard refused: select the code next to the button instead.
				const code = b.previousElementSibling;
				if (code) getSelection()?.selectAllChildren(code);
				return;
			}
			setTimeout(() => (b.textContent = "copy"), 1400);
		}, { signal })
	);
}

/** Mount whatever projects pieces the current page has. */
export function mountProjects(signal: AbortSignal): void {
	mountGrid(signal);
	mountGallery(signal);
	mountCopy(signal);
}
