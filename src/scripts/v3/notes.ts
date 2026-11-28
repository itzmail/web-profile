import { AVATAR_PAL } from "./sprites";
import { isDark, reduceMotion } from "./world";

/**
 * Notes pages: pixel me typing at the desk (with the monitor typing a note title),
 * sticky-note tag filters, and the reading-progress walker on an article.
 */

const P = {
	hair: AVATAR_PAL.H,
	skin: AVATAR_PAL.S,
	skin2: AVATAR_PAL.s,
	tee: AVATAR_PAL.T,
	tee2: AVATAR_PAL.t,
	wood: "#9a6a43",
	wood2: "#7a5032",
	chair: "#3b3f5c",
	chair2: "#2a2d45",
	key: "#c9cfdd",
	key2: "#8a90a8",
	stand: "#2a2d45",
	mug: "#e4532c",
	steam: "#c9cfdd",
	leaf: "#16936a",
	pot: "#c9785a",
};

// ---------- the desk ----------

function drawDesk(g: CanvasRenderingContext2D, t: number, typing: boolean): void {
	const R = (x: number, y: number, w: number, h: number, c: string) => {
		g.fillStyle = c;
		g.fillRect(x, y, w, h);
	};
	g.clearRect(0, 0, 96, 44);
	// monitor stand, desk, legs
	R(45, 0, 6, 8, P.stand);
	R(40, 7, 16, 2, P.stand);
	R(2, 14, 92, 3, P.wood);
	R(2, 17, 92, 2, P.wood2);
	R(6, 19, 3, 25, P.wood2);
	R(87, 19, 3, 25, P.wood2);
	// keyboard
	R(32, 11, 24, 3, P.key);
	for (let i = 0; i < 7; i++) R(33 + i * 3, 12, 2, 1, P.key2);
	// plant and mug, with steam that drifts up
	R(10, 9, 5, 5, P.pot);
	R(9, 5, 3, 4, P.leaf);
	R(12, 3, 3, 6, P.leaf);
	R(14, 6, 2, 3, P.leaf);
	R(70, 8, 5, 6, P.mug);
	R(75, 9, 1, 3, P.mug);
	const s = Math.floor(t * 3) % 3;
	R(71 + (s % 2), 5 - s, 1, 1, P.steam);
	R(73 - (s % 2), 3 - (s % 2), 1, 1, P.steam);
	// me from behind: head, shoulders, arms reaching the keyboard
	const tap = typing ? Math.floor(t * 9) % 2 : 0;
	const nod = typing ? 0 : Math.floor(t * 0.8) % 2;
	R(42, 2 + nod, 12, 10, P.hair);
	R(41, 5 + nod, 1, 3, P.skin2); // ears
	R(54, 5 + nod, 1, 3, P.skin2);
	R(44, 12, 8, 2, P.skin);
	R(38, 14, 20, 14, P.tee);
	R(38, 14, 2, 14, P.tee2);
	R(35, 12 - tap, 3, 9, P.tee);
	R(58, 12 - (1 - tap), 3, 9, P.tee);
	R(35, 11 - tap, 3, 2, P.skin);
	R(58, 11 - (1 - tap), 3, 2, P.skin);
	// chair back in front of him
	R(36, 24, 24, 12, P.chair);
	R(36, 24, 24, 2, P.chair2);
	R(46, 36, 4, 8, P.chair2);
}

// ---------- the typing monitor ----------

interface Entry {
	title: string;
	file: string;
	meta: string;
}

function mountMonitor(signal: AbortSignal): ((now: number) => void) | null {
	const mon = document.querySelector<HTMLElement>(".mon");
	const canvas = document.getElementById("desk") as HTMLCanvasElement | null;
	const items = [...document.querySelectorAll<HTMLElement>(".note-list li")];
	if (!mon || !canvas || !items.length) return null;
	const g = canvas.getContext("2d");
	if (!g) return null;
	const ctx: CanvasRenderingContext2D = g;
	const titleEl = mon.querySelector<HTMLElement>("[data-mon-title]")!;
	const fileEl = mon.querySelector<HTMLElement>("[data-mon-file]")!;
	const metaEl = mon.querySelector<HTMLElement>("[data-mon-meta]")!;
	const entries: Entry[] = items.map((li) => ({ title: li.dataset.title ?? "", file: li.dataset.file ?? "", meta: li.dataset.meta ?? "" }));

	let idx = 0;
	let shown = 0;
	let holdUntil = 0;
	let pinned = false;
	let lastType = 0;

	function show(i: number): void {
		idx = i;
		shown = reduceMotion ? entries[i].title.length : 0;
		holdUntil = 0;
		fileEl.textContent = entries[i].file;
		metaEl.textContent = "";
		titleEl.textContent = entries[i].title.slice(0, shown);
		if (reduceMotion) metaEl.textContent = entries[i].meta;
	}

	items.forEach((li, i) => {
		const pick = () => {
			pinned = true;
			if (idx !== i) show(i);
		};
		li.addEventListener("pointerenter", pick, { signal });
		li.addEventListener("focusin", pick, { signal });
		li.addEventListener("pointerleave", () => (pinned = false), { signal });
		li.addEventListener("focusout", () => (pinned = false), { signal });
	});
	show(0);

	return (now) => {
		const e = entries[idx];
		const typing = shown < e.title.length;
		if (typing && now - lastType > 55) {
			lastType = now;
			shown++;
			titleEl.textContent = e.title.slice(0, shown);
			if (shown === e.title.length) {
				metaEl.textContent = e.meta;
				holdUntil = now + 3200;
			}
		} else if (!typing && !pinned && !reduceMotion && holdUntil && now > holdUntil) {
			// Next note in the visible list.
			const visible = items.map((li, i) => (li.hidden ? -1 : i)).filter((i) => i >= 0);
			const next = visible[(visible.indexOf(idx) + 1) % visible.length] ?? 0;
			show(next);
		}
		mon.classList.toggle("glow", isDark());
		drawDesk(ctx, now / 1000, typing);
	};
}

// ---------- sticky-note tag filter ----------

function mountStickies(signal: AbortSignal): void {
	const group = document.querySelector<HTMLElement>(".notes .stickies");
	if (!group) return;
	const buttons = [...group.querySelectorAll<HTMLButtonElement>(".sticky")];
	const items = [...document.querySelectorAll<HTMLElement>(".note-list li")];
	const none = document.querySelector<HTMLElement>("[data-no-match]");

	function apply(tag: string): void {
		buttons.forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.tag ?? "") === tag)));
		let count = 0;
		items.forEach((li) => {
			li.hidden = !!tag && !(li.dataset.tags ?? "").split("|").includes(tag);
			if (!li.hidden) count++;
		});
		if (none) none.hidden = count > 0;
	}

	buttons.forEach((b) =>
		b.addEventListener("click", () => {
			const tag = b.dataset.tag ?? "";
			apply(tag);
			// Keep the filter in the URL so a tag link from an article lands filtered.
			const url = new URL(location.href);
			if (tag) url.searchParams.set("tag", tag);
			else url.searchParams.delete("tag");
			history.replaceState(history.state, "", url);
		}, { signal })
	);
	const start = new URL(location.href).searchParams.get("tag") ?? "";
	if (start && buttons.some((b) => b.dataset.tag === start)) apply(start);
}

// ---------- reading progress walker ----------

// 8x12 pixel me in profile: two walking frames and a cheer.
export const WALK = [
	["..HHHH..", ".HHHHHH.", ".HHSSGS.", ".HSSSSS.", "..SSSS..", "..TTTT..", ".TTTTTS.", ".STTTT..", "..PPPP..", "..P..P..", ".P....P.", "BB....BB"],
	["..HHHH..", ".HHHHHH.", ".HHSSGS.", ".HSSSSS.", "..SSSS..", "..TTTT..", "..TTTS..", "..STTT..", "..PPPP..", "...PP...", "...PP...", "..BBB..."],
	["S.HHHH.S", "SHHHHHHS", "SHHSSGSS", ".HSSSSS.", "..SSSS..", "..TTTT..", "..TTTT..", "..TTTT..", "..PPPP..", "..P..P..", "..P..P..", ".BB..BB."],
];
export const WC: Record<string, string> = { H: P.hair, S: P.skin, G: AVATAR_PAL.G, T: P.tee, P: "#2a2d45", B: "#161a2e" };

function mountReadbar(signal: AbortSignal): void {
	const bar = document.getElementById("readbar");
	const article = document.getElementById("article");
	const canvas = bar?.querySelector("canvas");
	const g = canvas?.getContext("2d");
	if (!bar || !article || !canvas || !g) return;
	const fill = bar.querySelector<HTMLElement>(".readbar-fill")!;
	let frame = -1;
	let lastStep = 0;

	function paint(f: number): void {
		if (f === frame) return;
		frame = f;
		g!.clearRect(0, 0, 8, 12);
		WALK[f].forEach((row, y) =>
			[...row].forEach((ch, x) => {
				if (ch === ".") return;
				g!.fillStyle = WC[ch];
				g!.fillRect(x, y, 1, 1);
			})
		);
	}

	function update(): void {
		const top = article!.getBoundingClientRect().top + scrollY;
		const span = Math.max(1, article!.offsetHeight - innerHeight * 0.6);
		const p = Math.min(1, Math.max(0, (scrollY - top + innerHeight * 0.4) / span));
		bar!.classList.toggle("on", scrollY > 120);
		bar!.classList.toggle("done", p >= 0.995);
		fill.style.width = `${p * 100}%`;
		canvas!.style.left = `calc(${p} * (100% - 24px))`;
		if (p >= 0.995) paint(2);
		else {
			// A new stride every 16px of scroll.
			const step = Math.floor(scrollY / 16);
			if (step !== lastStep) {
				lastStep = step;
				paint(frame === 0 ? 1 : 0);
			} else if (frame < 0 || frame === 2) paint(0);
		}
	}
	addEventListener("scroll", update, { passive: true, signal });
	addEventListener("resize", update, { signal });
	update();
}

// ---------- click-to-play YouTube ----------

function mountVideoFacades(signal: AbortSignal): void {
	document.querySelectorAll<HTMLButtonElement>(".yt-facade").forEach((b) =>
		b.addEventListener("click", () => {
			const f = document.createElement("iframe");
			f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1`;
			f.title = "YouTube video";
			f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
			f.allowFullscreen = true;
			b.replaceWith(f);
		}, { signal, once: true })
	);
}

/** Mount whatever notes pieces the current page has. Returns the desk's per-frame step, if any. */
export function mountNotes(signal: AbortSignal): ((now: number) => void) | null {
	mountStickies(signal);
	mountReadbar(signal);
	mountVideoFacades(signal);
	return mountMonitor(signal);
}
