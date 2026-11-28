import { hash, hex, mix, type RGB } from "./palette";
import { createRenderer, type Box, type Light, type Lighting, type Renderer, type Shader } from "./voxel";
import { isDark, narrowQuery, reduceMotion } from "./world";

/**
 * Footer room: a long voxel diorama of my day. Pixel me moves between the desk, the dumbbells,
 * the sofa, the bed and the cat corner, and now and then heads out the door and comes back with
 * something. Most objects answer a click with a small easter egg; arrow keys take over the walk.
 */

const W = 392;
const H = 104;
const OX = 28;
const OY = 70;
const LANE = 43; // y of the walkway in front of the furniture
const DOOR_X = 338;

const ID = { me: 1, pc: 2, tv: 3, cat: 4, bed: 5, gym: 6, door: 7, window: 8 } as const;

const c = hex;
const C = {
	wall: c("#ece6d8"), wallLow: c("#d8ceb9"), trim: c("#b5a68b"), slab: c("#7d5a3f"),
	floor: c("#c99868"), floor2: c("#bb8a5b"), wood: c("#8b5e3c"), wood2: c("#6f4a2f"),
	metal: c("#3a3f55"), dark: c("#22232e"), screen: c("#0f1424"), white: c("#f6f3ec"),
	mat: c("#7a5cd6"), sofa: c("#d0573f"), sofa2: c("#e06b52"), sheet: c("#f4f1ea"), blanket: c("#3a6fd8"),
	blanket2: c("#2f5bc0"), rug: c("#e8b04a"), rug2: c("#d4943a"), catbed: c("#8a6fe0"), rope: c("#d8b98a"),
	door: c("#9a6a45"), knob: c("#f2c14e"), lamp: c("#ffe2a6"), leaf: c("#2f9e5a"), pot: c("#c0603a"),
	hair: c("#1d1b22"), skin: c("#ebbd93"), skin2: c("#cf9a70"), tee: c("#2e7d6b"), pants: c("#2a2d45"),
	shoe: c("#f6f3ec"), mouth: c("#b0604f"), cat: c("#e8933a"), cat2: c("#c46f22"), catW: c("#fff4e6"),
	pink: c("#f28fa0"), green: c("#3ddc84"), red: c("#e4532c"), sky: c("#9fd0ff"), sky2: c("#dcefff"),
	night: c("#121735"), night2: c("#232c5e"), sun: c("#ffd54a"), moon: c("#f4f1d0"),
};
const BOOK_COLORS = ["#e4532c", "#2f55e8", "#16936a", "#f2c14e", "#7a3fc8", "#e8e2d0"].map(hex);
const CODE_COLORS = ["#6ee7c8", "#ffb347", "#8fb8ff", "#f28fa0", "#c9cfdd"].map(hex);
const k = (a: RGB, f: number): RGB => [a[0] * f, a[1] * f, a[2] * f];

// ---------- copy ----------

const QUIPS: Record<string, string[]> = {
	any: [
		"Just slayed nine dragons. Back to work.",
		"Deployed on a Friday. Still alive.",
		"Deleted 2,000 lines today. Best day ever.",
		"It works on my machine. Shipping the machine.",
		"Fixed it with one console.log. Don't ask.",
		"Rewriting it in Rust. In my head, for now.",
	],
	desk: ["Shh, I'm in the zone.", "One more commit, then lunch.", "Reading logs like a novel."],
	gym: ["Rep 13. Lost count again.", "Lifting weights, and production traffic."],
	game: ["One more round. Promise.", "Boss fight. Do not disturb."],
	bed: ["Chapter 12. Just one more.", "Not napping. Thinking horizontally."],
	nap: ["zzz... merge conflict... zzz"],
	cat: ["The cat runs this house. I just pay rent."],
};
const BOOKS = [
	"Designing Data-Intensive Applications",
	"The Pragmatic Programmer",
	"A Philosophy of Software Design",
	"The Rust Programming Language",
	"Clean Architecture",
];
const MEOWS = ["meow.", "mrrp?", "*purrs in production*"];
const ERRANDS = {
	coffee: { out: "Out on a coffee run. Back soon.", back: "Coffee acquired. Systems are go." },
	groceries: { out: "Grocery run. Back in a bit.", back: "Groceries in. Dinner is a side project." },
	box: { out: "Picking up a package. Brb.", back: "New package. Probably more cables." },
} as const;
type Item = keyof typeof ERRANDS;

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

// ---------- stations ----------

type Act = "desk" | "gym" | "game" | "bed" | "cat" | "out";
const STATIONS: Record<Act, { at: number; anchor: [number, number]; secs: [number, number]; weight: number }> = {
	desk: { at: 34, anchor: [34, 25], secs: [11, 16], weight: 3 },
	gym: { at: 90, anchor: [90, 30], secs: [6, 9], weight: 1 },
	game: { at: 155, anchor: [155, 31], secs: [8, 12], weight: 1.5 },
	bed: { at: 232, anchor: [203, 17], secs: [10, 14], weight: 1.5 },
	cat: { at: 292, anchor: [292, 33], secs: [6, 9], weight: 1.5 },
	out: { at: DOOR_X, anchor: [DOOR_X, 6], secs: [6, 10], weight: 1 },
};
const range = ([a, b]: [number, number]) => a + Math.random() * (b - a);

// ---------- static shaders ----------

const floorTop: Shader = (u, v) => {
	const row = Math.floor(v / 6);
	if (v % 6 < 0.5 || (u + row * 13) % 30 < 0.6) return k(C.floor2, 0.9);
	return row % 2 ? C.floor : C.floor2;
};
const wallFront: Shader = (u, v) => {
	if (v < 1.5 || (v >= 16 && v < 17) || v > 62.5) return C.trim;
	if (v < 16) return C.wallLow;
	return u % 8 < 0.5 ? k(C.wall, 0.97) : C.wall;
};
const clockFace: Shader = (u, v) => {
	const d = Math.hypot(u - 5, v - 5);
	if (d > 5) return null;
	if (d > 4 || (Math.abs(u - 5) < 0.6 && v > 5 && v < 8.5) || (Math.abs(v - 5) < 0.6 && u > 5 && u < 7.5)) return C.dark;
	return C.white;
};
const INVADER = ["..#...#..", "...###...", "..#####..", ".##.#.##.", "#########", "#.#####.#", "#.#...#.#", "...#.#..."];
const posterFace: Shader = (u, v, um, vm) => {
	if (u < 0.5 || v < 0.5 || u > um - 0.5 || v > vm - 0.5) return C.white;
	const row = INVADER[Math.floor(vm - 4 - v)];
	const ch = row?.[Math.floor(u - 0.5)];
	return ch === "#" ? C.green : C.night2;
};
const blanketTop: Shader = (_u, v) => (Math.floor(v / 4) % 2 ? C.blanket : C.blanket2);
const rugTop: Shader = (u) => (Math.floor(u / 4) % 2 ? C.rug : C.rug2);

function windowFace(dark: boolean): Shader {
	return (u, v, um, vm) => {
		if (u < 1.5 || v < 1.5 || u > um - 1.5 || v > vm - 1.5 || Math.abs(u - um / 2) < 0.6 || Math.abs(v - vm / 2) < 0.6) return C.white;
		if (dark) {
			if (Math.hypot(u - 9, v - 19) < 3 && Math.hypot(u - 10.5, v - 20) > 2.4) return C.moon;
			if (hash(Math.floor(u), Math.floor(v)) > 0.94) return C.moon;
			return mix(C.night2, C.night, v / vm);
		}
		if (Math.hypot(u - 29, v - 19) < 3.5) return C.sun;
		if ((v > 6 && v < 9 && u > 5 && u < 15) || (v > 8.5 && v < 11 && u > 7 && u < 12)) return C.white;
		return mix(C.sky2, C.sky, v / vm);
	};
}

// ---------- the room ----------

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	col: RGB;
	kind: "dot" | "heart" | "z";
}

const ZED = ["###", "..#", ".#.", "###"];
const HEART = ["#.#", "###", ".#."];

/** Mount the room on its canvas. Returns a per-frame step, or null when there is no canvas. */
export function mountRoom(canvas: HTMLCanvasElement, signal: AbortSignal): ((now: number) => void) | null {
	const made = createRenderer(canvas, OX, OY);
	if (!made) return null;
	const r: Renderer = made;
	const view = canvas.closest<HTMLElement>(".room");
	const say = view?.querySelector<HTMLElement>(".room-say") ?? null;

	const me = {
		x: STATIONS.desk.anchor[0],
		y: STATIONS.desk.anchor[1],
		act: "desk" as Act,
		path: [] as [number, number][],
		timer: range(STATIONS.desk.secs),
		total: 1,
		/** Which way he is facing: R/L walking sideways, B away from the viewer, F toward them. */
		face: "F" as "R" | "L" | "B" | "F",
		hidden: false,
		carry: null as Item | null,
		errand: "coffee" as Item,
		hop: 0,
		manualUntil: 0,
		forceNext: null as Act | null,
	};
	me.total = me.timer;
	const cat = { x: 306, y: 10, dir: -1, mode: "sleep" as "sleep" | "sit" | "walk" | "play", follow: false, hop: 0 };
	const egg = { pc: 0, tv: 0 };
	const keys = { left: false, right: false };
	const parts: Particle[] = [];
	let t = 0;
	let last = performance.now();
	let hover = 0;
	let visible = false;
	let staticKey = "";
	let sayTimer = 0;
	let lastUserScroll = 0;

	const walking = () => me.path.length > 0 || performance.now() < me.manualUntil;
	const posed = (a: Act) => !walking() && !me.hidden && me.act === a;
	const napping = () => posed("bed") && me.timer < me.total * 0.45;

	// ---------- lighting ----------

	function lighting(dark: boolean): Lighting {
		if (!dark) return { amb: 1, lights: [] };
		const lights: Light[] = [
			{ x: 50, y: 8, z: 22, r: 40, c: [255, 200, 120] },
			{ x: 269, y: 9, z: 17, r: 52, c: [255, 190, 110] },
			{ x: 231, y: 6, z: 38, r: 28, c: [120, 140, 230] },
		];
		if (posed("desk") || egg.pc) lights.push({ x: 33, y: 10, z: 24, r: 38, c: [110, 231, 200] });
		if (posed("game") || egg.tv) lights.push({ x: 155, y: 12, z: 22, r: 64, c: [140, 170, 255] });
		return { amb: 0.42, lights };
	}

	// ---------- static furniture ----------

	function furniture(dark: boolean, doorOpen: boolean): Box[] {
		const b: Box[] = [
			{ x: 0, y: -5, z: 0, w: 360, d: 5, h: 64, c: C.wall, f: wallFront, t: C.trim },
			{ x: 0, y: 0, z: -6, w: 360, d: 48, h: 6, c: C.slab, t: floorTop },
			// plant in the corner
			{ x: 2, y: 3, z: 0, w: 7, d: 7, h: 7, c: C.pot, line: true },
			{ x: 1, y: 2, z: 7, w: 9, d: 9, h: 5, c: C.leaf, line: true },
			{ x: 3, y: 4, z: 12, w: 5, d: 5, h: 4, c: k(C.leaf, 1.15) },
			// desk, monitor, keyboard, mug, lamp, stool, shelf
			{ x: 12, y: 2, z: 13, w: 44, d: 14, h: 2, c: C.wood, line: true },
			{ x: 13, y: 14, z: 0, w: 2, d: 2, h: 13, c: C.wood2 },
			{ x: 44, y: 4, z: 0, w: 11, d: 12, h: 13, c: C.wood, line: true, id: ID.pc },
			{ x: 31, y: 4, z: 15, w: 4, d: 3, h: 3, c: C.metal },
			{ x: 22, y: 3, z: 18, w: 22, d: 2, h: 14, c: C.metal, line: true, id: ID.pc },
			{ x: 26, y: 9, z: 15, w: 12, d: 3, h: 1, c: C.dark, id: ID.pc },
			{ x: 46, y: 9, z: 15, w: 3, d: 3, h: 3, c: C.white, t: C.wood2 },
			{ x: 50, y: 3, z: 15, w: 3, d: 3, h: 1, c: C.dark },
			{ x: 51, y: 4, z: 16, w: 1, d: 1, h: 8, c: C.dark },
			{ x: 48, y: 3, z: 23, w: 5, d: 3, h: 2, c: dark ? C.lamp : C.knob, emit: dark },
			{ x: 29, y: 21, z: 8, w: 10, d: 7, h: 2, c: C.dark, line: true },
			{ x: 33, y: 23, z: 0, w: 2, d: 2, h: 8, c: C.metal },
			{ x: 14, y: 0, z: 40, w: 38, d: 5, h: 1.5, c: C.wood, line: true },
			// dumbbell rack, mat, wall clock
			{ x: 72, y: 18, z: 0, w: 36, d: 22, h: 0.6, c: C.mat, id: ID.gym },
			{ x: 80, y: 2, z: 0, w: 24, d: 5, h: 2, c: C.metal, id: ID.gym },
			{ x: 80, y: 2, z: 2, w: 1.5, d: 5, h: 10, c: C.metal, id: ID.gym },
			{ x: 102.5, y: 2, z: 2, w: 1.5, d: 5, h: 10, c: C.metal, id: ID.gym },
			{ x: 80, y: 3, z: 11, w: 24, d: 2, h: 1, c: C.metal, id: ID.gym },
			{ x: 87, y: 0, z: 36, w: 10, d: 1, h: 10, c: C.white, f: clockFace },
			// tv cabinet, tv, console, sofa, poster
			{ x: 130, y: 2, z: 0, w: 50, d: 9, h: 9, c: C.wood, line: true },
			{ x: 166, y: 5, z: 9, w: 8, d: 5, h: 2, c: C.dark, id: ID.tv },
			{ x: 136, y: 3, z: 11, w: 38, d: 2, h: 24, c: C.dark, line: true, id: ID.tv },
			{ x: 130, y: 26, z: 0, w: 50, d: 12, h: 6, c: C.sofa, line: true },
			{ x: 132, y: 26, z: 6, w: 46, d: 10, h: 2, c: C.sofa2 },
			{ x: 130, y: 36, z: 0, w: 50, d: 4, h: 13, c: C.sofa, line: true },
			{ x: 127, y: 25, z: 0, w: 4, d: 15, h: 10, c: C.sofa, line: true },
			{ x: 179, y: 25, z: 0, w: 4, d: 15, h: 10, c: C.sofa, line: true },
			{ x: 186, y: 0, z: 28, w: 10, d: 1, h: 16, c: C.white, f: posterFace },
			// bed, window, nightstand, lamp
			{ x: 196, y: 2, z: 0, w: 4, d: 28, h: 20, c: C.wood, line: true, id: ID.bed },
			{ x: 200, y: 2, z: 0, w: 62, d: 28, h: 7, c: C.wood, line: true, id: ID.bed },
			{ x: 200, y: 2.5, z: 7, w: 61, d: 27, h: 4, c: C.sheet, id: ID.bed },
			{ x: 222, y: 2, z: 11, w: 40, d: 28, h: 1.2, c: C.blanket, t: blanketTop, id: ID.bed },
			{ x: 202, y: 6, z: 11, w: 12, d: 20, h: 3, c: C.white, id: ID.bed },
			{ x: 210, y: 0, z: 24, w: 42, d: 4, h: 1.5, c: C.white },
			{ x: 212, y: 0, z: 26, w: 38, d: 0.6, h: 26, c: C.white, f: windowFace(dark), emit: true, id: ID.window },
			{ x: 264, y: 2, z: 0, w: 11, d: 10, h: 10, c: C.wood, line: true },
			{ x: 267, y: 5, z: 10, w: 4, d: 4, h: 2, c: C.dark },
			{ x: 265.5, y: 4, z: 12, w: 7, d: 6, h: 6, c: C.lamp, emit: dark },
			// cat tree, cat bed, rug
			{ x: 278, y: 18, z: 0, w: 38, d: 24, h: 0.5, c: C.rug, t: rugTop },
			{ x: 280, y: 2, z: 0, w: 13, d: 10, h: 2, c: C.catbed, line: true },
			{ x: 284, y: 4, z: 2, w: 5, d: 5, h: 20, c: C.rope },
			{ x: 280, y: 2, z: 22, w: 13, d: 10, h: 2, c: C.catbed, line: true },
			{ x: 298, y: 4, z: 0, w: 16, d: 12, h: 3, c: C.catbed, line: true },
			// door
			{ x: 324, y: 0, z: 0, w: 28, d: 1, h: 45, c: C.trim, line: true },
			{ x: 328, y: 4, z: 0, w: 20, d: 8, h: 0.5, c: C.wood2 },
		];
		BOOK_COLORS.forEach((col, i) => b.push({ x: 16 + i * 3.5, y: 0.5, z: 41.5, w: 2.5, d: 4, h: 6 + (i % 3), c: col }));
		if (doorOpen) {
			b.push(
				{ x: 326, y: 0.5, z: 0, w: 24, d: 1, h: 42, c: dark ? C.night : C.sky2, emit: true, id: ID.door },
				{ x: 326, y: 1.5, z: 0, w: 1.5, d: 20, h: 42, c: C.door, line: true, id: ID.door }
			);
		} else {
			b.push(
				{ x: 326, y: 0.5, z: 0, w: 24, d: 1.5, h: 42, c: C.door, line: true, id: ID.door },
				{ x: 345, y: 2, z: 19, w: 2, d: 1, h: 2, c: C.knob, id: ID.door }
			);
		}
		return b;
	}

	// ---------- dynamic screens ----------

	function monitorFace(): Shader {
		const tick = Math.floor(t * 5);
		return (u, v, um, vm) => {
			if (u < 0.5 || v < 0.5 || u > um - 0.5 || v > vm - 0.5) return C.dark;
			const row = Math.floor((vm - v) / 2);
			const text = Math.floor(vm - v) % 2 === 0;
			if (egg.pc) {
				// Terminal: lines appear one by one, the last one is a green "shipped".
				const shown = Math.floor((t - (egg.pc - 3.2)) * 3);
				if (!text || row > shown) return C.screen;
				const len = row >= 4 ? um - 3 : 3 + hash(row, 9) * (um - 6);
				return u > 1.5 && u < 1.5 + len ? (row >= 4 ? C.green : k(C.green, 0.6)) : C.screen;
			}
			if (!posed("desk")) return (u + v) % 9 < 1 && u < um / 2 ? k(C.screen, 2.2) : C.screen;
			const page = Math.floor(tick / 30);
			const typed = Math.floor((tick % 30) / 5);
			if (!text || row > typed) return C.screen;
			const indent = 1.5 + Math.floor(hash(row, page) * 3) * 2;
			const len = 3 + hash(page, row) * (um - indent - 3);
			const cur = row === typed ? Math.min(len, (tick % 5) * 3) : len;
			return u > indent && u < indent + cur ? CODE_COLORS[Math.floor(hash(row + page, 3) * CODE_COLORS.length)] : C.screen;
		};
	}

	function tvFace(): Shader {
		return (u, v, um, vm) => {
			if (egg.tv) {
				const flash = Math.floor(t * 6) % 2;
				const word = v > vm / 2 - 2 && v < vm / 2 + 2 && u > 4 && u < um - 4 && Math.floor(u) % 4 !== 3;
				return word ? C.white : flash ? C.red : k(C.red, 0.55);
			}
			if (!posed("game")) return (u + v) % 11 < 1 && u < um / 3 ? k(C.screen, 2.2) : C.screen;
			// A tiny platformer: the hero hops over blocks scrolling in from the right.
			if (v < 4) return Math.floor(u + t * 20) % 4 < 2 ? C.leaf : k(C.leaf, 0.8);
			const jump = 4 + Math.abs(Math.sin(t * 3.2)) * 9;
			if (u > 7 && u < 10 && v >= jump && v < jump + 3) return C.knob;
			const bx = um - ((t * 18) % (um + 6));
			if (u > bx && u < bx + 3 && v < 8) return C.red;
			if (Math.floor(u + t * 4) % 14 === 0 && v > vm - 6 && v < vm - 4) return C.white;
			return mix(c("#6bb6ff"), c("#b8dcff"), v / vm);
		};
	}

	// ---------- pixel me ----------

	function headFront(back: boolean, look: number): Shader {
		const blink = Math.floor(t * 10) % 37 === 0;
		return (u, v) => {
			const row = Math.floor(v);
			const col = Math.floor(u);
			if (back) return v > 1.5 ? C.hair : C.skin;
			if (v > 6.5 || ((u < 0.75 || u > 8.25) && v > 4)) return C.hair;
			if (row === 5 && col >= 1 && col <= 8) return C.dark; // glasses frame
			if (row === 4 && (col === 2 + look || col === 6 + look)) return blink ? C.skin2 : C.hair;
			if (row === 4 && (col === 1 || col === 4 || col === 5 || col === 8)) return C.dark;
			if (row === 2 && (col === 4 || col === 5)) return C.mouth;
			return C.skin;
		};
	}
	const headSide: Shader = (j, kk, dm) => (kk > 6 || (j < dm - 4 && kk > 2) ? C.hair : C.skin);
	/** Right side of the head when he faces away: ear and nape, face hidden. */
	const headSideBack: Shader = (j, kk) => (kk > 6 || (j > 4 && kk > 2) ? C.hair : C.skin);
	/** Profile view on the front face, nose pointing right (or left when mirrored). */
	function headProfile(right: boolean): Shader {
		return (u, v, um) => {
			const p = right ? u : um - u; // distance from the back of the head
			const row = Math.floor(v);
			if (v > 6.5 || (p < 3 && v > 2)) return C.hair;
			if (row === 5 && p >= 3) return C.dark; // glasses arm and frame
			if (row === 4 && p >= 4.5 && p < 5.5) return C.hair; // eye behind the lens
			if (row === 4 && p >= 5.5) return C.dark;
			if (row === 2 && p >= 5.5) return C.mouth;
			return C.skin;
		};
	}
	const legFront: Shader = (_u, v) => (v < 1.5 ? C.shoe : C.pants);
	const armFront: Shader = (_u, v, _um, vm) => (v > vm - 3 ? C.tee : C.skin);

	function drawMe(): void {
		if (me.hidden) return;
		const id = ID.me;
		const { x, y } = me;
		const tick = Math.floor(t * 8);
		const bx: Box[] = [];
		const add = (o: Omit<Box, "id">) => bx.push({ ...o, id });
		const pose = walking() ? "walk" : me.act;

		if (pose === "desk" || pose === "game") {
			const s = pose === "desk" ? 10 : 8;
			add({ x: x - 4.5, y: y - 6, z: s, w: 9, d: 6, h: 3, c: C.pants });
			add({ x: x - 4.5, y: y - 8, z: 0, w: 9, d: 2, h: s, c: C.pants });
			add({ x: x - 5.5, y: y - 2, z: s + 2, w: 11, d: 6, h: 9, c: C.tee });
			if (pose === "desk") {
				add({ x: x - 7.5, y: y - 7, z: s + 5 + (tick % 2), w: 2, d: 8, h: 2, c: C.skin, t: C.skin });
				add({ x: x + 5.5, y: y - 7, z: s + 5 + ((tick + 1) % 2), w: 2, d: 8, h: 2, c: C.skin });
			} else {
				const jit = Math.floor(t * 12) % 2 * 0.5;
				add({ x: x - 6, y: y - 6, z: s + 6, w: 2, d: 7, h: 2, c: C.skin });
				add({ x: x + 4, y: y - 6, z: s + 6, w: 2, d: 7, h: 2, c: C.skin });
				add({ x: x - 3, y: y - 7, z: s + 6 + jit, w: 6, d: 2, h: 1.5, c: C.dark });
			}
			add({ x: x - 4.5, y: y - 1.5, z: s + 11, w: 9, d: 7, h: 8, c: C.skin, f: headFront(true, 0), s: headSide, t: C.hair });
		} else if (pose === "bed") {
			const hx = 203;
			const cy = y;
			const asleep = napping();
			const breathe = Math.floor(t * 1.2) % 2 ? 0.5 : 0;
			add({ x: hx, y: cy - 4.5, z: 13, w: 8, d: 9, h: 6, c: C.skin, t: lyingFace(asleep), f: (u) => (u < 2.5 ? C.hair : C.skin), s: C.skin });
			add({ x: hx + 8, y: cy - 5.5, z: 11, w: 12, d: 11, h: 5 + breathe, c: C.tee });
			add({ x: hx + 20, y: cy - 5, z: 11, w: 22, d: 10, h: 3.5, c: C.blanket, t: blanketTop });
			if (asleep) {
				add({ x: hx + 10, y: cy - 4, z: 16 + breathe, w: 8, d: 8, h: 1.2, c: BOOK_COLORS[0] });
			} else {
				add({ x: hx + 10, y: cy - 7, z: 14, w: 2, d: 2, h: 6, c: C.skin });
				add({ x: hx + 10, y: cy + 5, z: 14, w: 2, d: 2, h: 6, c: C.skin });
				const flip = t % 4 < 0.3;
				add({ x: hx + 8, y: cy - 6, z: 20, w: 7, d: 12, h: 1.2, c: BOOK_COLORS[0], t: flip ? C.white : BOOK_COLORS[0] });
			}
		} else {
			if (pose === "walk" && (me.face === "R" || me.face === "L")) {
				walkSide(x, y, tick, me.face === "R");
				bx.forEach(r.box);
				return;
			}
			// Standing poses face the viewer (or away when walking to the back wall): walk, gym, cat play, or idle.
			const away = pose === "walk" && me.face === "B";
			const step = pose === "walk" ? (tick % 2 ? 1 : -1) : 0;
			let drop = 0;
			let legH = 7;
			if (pose === "cat") {
				drop = 3;
				legH = 4;
			} else if (pose === "gym" && Math.floor(t / 4) % 2 && Math.floor(t * 2) % 2) {
				drop = 3; // squat
				legH = 4;
			}
			const z0 = me.hop;
			add({ x: x - 4.5, y: y - 1.5 + step, z: z0, w: 3, d: 3, h: legH, c: C.pants, f: legFront });
			add({ x: x + 1.5, y: y - 1.5 - step, z: z0, w: 3, d: 3, h: legH, c: C.pants, f: legFront });
			const tz = z0 + 7 - drop;
			add({ x: x - 5.5, y: y - 2.5, z: tz, w: 11, d: 6, h: 9, c: C.tee });
			if (pose === "gym" && !(Math.floor(t / 4) % 2)) {
				// Curls: one dumbbell up, one down.
				const up = Math.floor(t * 2) % 2;
				for (const [ax, isUp] of [[x - 7.5, up], [x + 5.5, 1 - up]] as const) {
					add({ x: ax, y: y - 1.5, z: tz + (isUp ? 5 : 1), w: 2, d: 3, h: 7, c: C.skin, f: armFront });
					add({ x: ax - 1, y: y - 2, z: tz + (isUp ? 12 : -1), w: 4, d: 4, h: 2, c: C.dark });
				}
			} else if (pose === "cat") {
				add({ x: x - 7.5, y: y - 1.5, z: tz + 1, w: 2, d: 3, h: 7, c: C.skin, f: armFront });
				add({ x: x + 5.5, y: y - 1, z: tz + 6, w: 7, d: 2, h: 2, c: C.skin });
				const sway = Math.sin(t * 5) * 3;
				add({ x: x + 12, y: y, z: tz + 2, w: 1, d: 1, h: 6, c: C.rope });
				add({ x: x + 11 + sway, y: y - 0.5, z: tz - 1, w: 2, d: 2, h: 2, c: C.pink });
			} else {
				const swing = pose === "walk" ? step : 0;
				add({ x: x - 7.5, y: y - 1.5 - swing, z: tz + 1, w: 2, d: 3, h: 8, c: C.skin, f: armFront });
				add({ x: x + 5.5, y: y - 1.5 + swing, z: tz + 1, w: 2, d: 3, h: 8, c: C.skin, f: armFront });
				if (pose === "gym") add({ x: x - 9, y: y + 1, z: tz + 9, w: 18, d: 2, h: 2, c: C.dark }); // squat: arms forward
			}
			add({ x: x - 4.5, y: y - 3.5, z: tz + 9, w: 9, d: 7, h: 8, c: C.skin, f: headFront(away, 1), s: away ? headSideBack : headSide, t: C.hair });
			if (me.carry) carried(x + 7, y - 1, tz + 1);
		}
		bx.forEach(r.box);
	}

	/** Walking along the room in profile: legs and arms swing along x, near limbs in front of far ones. */
	function walkSide(x: number, y: number, tick: number, right: boolean): void {
		const id = ID.me;
		const dir = right ? 1 : -1;
		const step = (tick % 2 ? 1.5 : -1.5) * dir;
		const z0 = me.hop;
		const tz = z0 + 7;
		const boxes: Box[] = [
			// far limbs first, near ones after so they read in front
			{ x: x - 1.5 - step, y: y - 4, z: z0, w: 3, d: 3, h: 7, c: C.pants, s: legFront },
			{ x: x - 1 + step, y: y - 6, z: tz + 1, w: 2, d: 2, h: 8, c: C.skin, f: armFront, s: armFront },
			{ x: x - 1.5 + step, y: y - 1, z: z0, w: 3, d: 3, h: 7, c: C.pants, f: legFront, s: legFront },
			{ x: x - 3, y: y - 5, z: tz, w: 6, d: 10, h: 9, c: C.tee },
			{ x: x - 1 - step, y: y + 5, z: tz + 1, w: 2, d: 2, h: 8, c: C.skin, f: armFront, s: armFront },
			{ x: x - 3.5, y: y - 4.5, z: tz + 9, w: 7, d: 9, h: 8, c: C.skin, f: headProfile(right), s: right ? headFront(false, 1) : headFront(true, 0), t: C.hair },
		];
		boxes.forEach((b) => r.box({ ...b, id }));
		if (me.carry) carried(right ? x + 2 : x - 6, y + 5, tz + 1);
	}

	function lyingFace(asleep: boolean): Shader {
		return (u, v) => {
			const row = Math.floor(u);
			const col = Math.floor(v);
			if (u < 2.5) return C.hair;
			if (row === 3 && col >= 1 && col <= 8) return C.dark;
			if (row === 4 && (col === 2 || col === 6)) return asleep ? C.skin2 : C.hair;
			if (row === 6 && (col === 4 || col === 5)) return C.mouth;
			return C.skin;
		};
	}

	function carried(x: number, y: number, z: number): void {
		if (me.carry === "coffee") r.box({ x, y, z, w: 3, d: 3, h: 4, c: C.white, t: C.wood2, id: ID.me });
		else if (me.carry === "groceries") {
			r.box({ x, y: y - 1, z: z - 2, w: 5, d: 4, h: 6, c: C.rope, id: ID.me });
			r.box({ x: x + 1, y, z: z + 4, w: 2, d: 2, h: 2, c: C.leaf, id: ID.me });
		} else r.box({ x, y: y - 1, z: z - 1, w: 6, d: 5, h: 5, c: C.rope, line: true, id: ID.me });
	}

	// ---------- the cat ----------

	const catFace: Shader = (u, v) => {
		const row = Math.floor(v);
		const col = Math.floor(u);
		if (row === 2 && (col === 1 || col === 3)) return cat.mode === "sleep" ? C.cat2 : C.dark;
		if (row === 1 && col === 2) return C.pink;
		if (row === 0) return C.catW;
		return C.cat;
	};
	const tabby: Shader = (u) => (Math.floor(u) % 3 === 0 ? C.cat2 : C.cat);

	function drawCat(): void {
		const id = ID.cat;
		const { x, y, dir } = cat;
		if (cat.mode === "sleep") {
			// Curled up in its bed.
			r.box({ x: x - 4, y: y - 3, z: 3, w: 8, d: 6, h: 3, c: C.cat, t: tabby, id });
			r.box({ x: x + 2, y: y - 1, z: 3, w: 4, d: 4, h: 3, c: C.cat, f: catFace, id });
			return;
		}
		const z = cat.hop;
		const sitting = cat.mode !== "walk";
		const step = cat.mode === "walk" ? Math.floor(t * 10) % 2 : 0;
		const hx = dir > 0 ? x + 3 : x - 7;
		if (sitting) {
			r.box({ x: x - 2.5, y: y - 2, z, w: 5, d: 4, h: 6, c: C.cat, t: tabby, id });
			r.box({ x: x - 2.5 + dir * 0.5, y: y - 2.5, z: z + 6, w: 5, d: 5, h: 4, c: C.cat, f: catFace, id });
			r.box({ x: dir > 0 ? x - 6 : x + 2.5, y: y + 0.5, z, w: 4, d: 1.5, h: 1.5, c: C.cat2, id });
			r.box({ x: x - 2, y: y - 1.5, z: z + 10, w: 1.5, d: 1.5, h: 1.5, c: C.cat2, id });
			r.box({ x: x + 1, y: y - 1.5, z: z + 10, w: 1.5, d: 1.5, h: 1.5, c: C.cat2, id });
			return;
		}
		for (const [lx, ly, s] of [[x - 3.5, y - 2, step], [x + 2, y - 2, 1 - step], [x - 3.5, y + 0.5, 1 - step], [x + 2, y + 0.5, step]] as const)
			r.box({ x: lx, y: ly, z: s * 0.5, w: 1.5, d: 1.5, h: 2, c: C.cat2, id });
		r.box({ x: x - 4, y: y - 2, z: 2, w: 8, d: 4, h: 4, c: C.cat, t: tabby, id });
		r.box({ x: hx, y: y - 2.5, z: 4, w: 4, d: 5, h: 4, c: C.cat, f: catFace, id });
		r.box({ x: hx + 0.5, y: y - 2, z: 8, w: 1.5, d: 1.5, h: 1.5, c: C.cat2, id });
		r.box({ x: hx + 0.5, y: y + 1, z: 8, w: 1.5, d: 1.5, h: 1.5, c: C.cat2, id });
		r.box({ x: dir > 0 ? x - 5.5 : x + 4, y: y - 0.5, z: 5, w: 1.5, d: 1.5, h: 6, c: C.cat2, id });
	}

	// ---------- behaviour ----------

	function nextAct(): Act {
		if (me.forceNext) {
			const a = me.forceNext;
			me.forceNext = null;
			return a;
		}
		const options = (Object.keys(STATIONS) as Act[]).filter((a) => a !== me.act);
		let roll = Math.random() * options.reduce((s, a) => s + STATIONS[a].weight, 0);
		for (const a of options) if ((roll -= STATIONS[a].weight) <= 0) return a;
		return "desk";
	}

	/** Leave the current spot and walk to the next activity. */
	function leave(): void {
		if (me.hidden) {
			// Back from the errand, with something in hand.
			me.hidden = false;
			me.carry = me.errand;
			me.x = DOOR_X;
			me.y = 6;
		} else if (!walking()) {
			me.x = me.act === "bed" ? STATIONS.bed.at : me.x;
			me.y = Math.max(me.y, 30);
		}
		me.act = nextAct();
		const st = STATIONS[me.act];
		me.path = [[me.x, LANE], [st.at, LANE]];
		if (me.act === "out") me.path.push(st.anchor);
		cat.follow = me.act !== "out" && Math.random() < 0.35;
	}

	function arrive(): void {
		const st = STATIONS[me.act];
		me.timer = me.total = range(st.secs);
		if (me.act === "out") {
			me.hidden = true;
			me.carry = null;
			me.errand = pick(Object.keys(ERRANDS) as Item[]);
			return;
		}
		[me.x, me.y] = st.anchor;
		if (me.act !== "desk") me.carry = null;
	}

	function update(dt: number, now: number): void {
		t += dt;
		const speed = 26 * dt;
		if (now < me.manualUntil) {
			const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
			if (dir) me.face = dir > 0 ? "R" : "L";
			me.x = Math.max(6, Math.min(352, me.x + dir * speed * 1.4));
			me.y = LANE;
		} else if (me.manualUntil) {
			me.manualUntil = 0;
			leave();
		} else if (me.path.length) {
			const [tx, ty] = me.path[0];
			const dx = tx - me.x;
			const dy = ty - me.y;
			const d = Math.hypot(dx, dy);
			if (Math.abs(dx) >= Math.abs(dy)) me.face = dx > 0 ? "R" : "L";
			else me.face = dy < 0 ? "B" : "F";
			if (d <= speed) {
				me.x = tx;
				me.y = ty;
				me.path.shift();
				if (!me.path.length) arrive();
			} else {
				me.x += (dx / d) * speed;
				me.y += (dy / d) * speed;
			}
		} else if ((me.timer -= dt) <= 0) leave();
		me.hop = Math.max(0, me.hop - dt * 30);

		// The cat: plays during cat time, sometimes tags along, otherwise sleeps in its bed.
		let goal: [number, number, typeof cat.mode];
		if (posed("cat")) goal = [me.x + 13, 32, "play"];
		else if (cat.follow && !me.hidden) goal = [Math.min(316, Math.max(10, me.x + (me.x > 300 ? -14 : 14))), 38, "sit"];
		else goal = [306, 10, "sleep"];
		const cdx = goal[0] - cat.x;
		const cdy = goal[1] - cat.y;
		const cd = Math.hypot(cdx, cdy);
		if (cd > 1.5) {
			cat.mode = "walk";
			cat.dir = cdx >= 0 ? 1 : -1;
			const s = Math.min(cd, 30 * dt);
			cat.x += (cdx / cd) * s;
			cat.y += (cdy / cd) * s;
		} else cat.mode = goal[2];
		cat.hop = cat.mode === "play" ? Math.abs(Math.sin(t * 5)) * 5 : Math.max(0, cat.hop - dt * 30);

		// Ambient particles.
		if (posed("gym") && Math.random() < dt * 2) emit(me.x + 4, me.y, 26, [120, 190, 255], "dot", 1);
		if (posed("cat") && Math.random() < dt * 1.2) emit(cat.x, cat.y, 14 + cat.hop, C.pink, "heart", 1);
		if (napping() && Math.random() < dt * 0.8) emit(206, 17, 22, C.white, "z", 1);
		if (cat.mode === "sleep" && Math.random() < dt * 0.4) emit(cat.x + 3, cat.y, 8, C.white, "z", 1);
		for (const p of parts) {
			p.x += p.vx * dt;
			p.y += p.vy * dt;
			p.life -= dt;
			if (p.kind === "dot") p.vy += 60 * dt;
		}
		for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
		if (egg.pc && t > egg.pc) egg.pc = 0;
		if (egg.tv && t > egg.tv) egg.tv = 0;
	}

	function emit(x: number, y: number, z: number, col: RGB, kind: Particle["kind"], n: number): void {
		const [sx, sy] = r.project(x, y, z);
		for (let i = 0; i < n; i++) {
			const spread = kind === "dot" && n > 1;
			parts.push({
				x: sx,
				y: sy,
				vx: spread ? (Math.random() - 0.5) * 70 : (Math.random() - 0.5) * 6,
				vy: spread ? -30 - Math.random() * 40 : kind === "dot" ? 10 : -9,
				life: kind === "dot" ? 1.2 : 2.2,
				col: spread ? CODE_COLORS[i % CODE_COLORS.length] : col,
				kind,
			});
		}
	}

	// ---------- drawing ----------

	function draw(): void {
		const dark = isDark();
		const doorOpen = me.act === "out" && (me.hidden || (me.y < 30 && me.x > 320));
		const L = lighting(dark);
		const key = `${dark}|${doorOpen}|${L.lights.length}|${posed("desk") || !!egg.pc}`;
		if (key !== staticKey) {
			staticKey = key;
			r.clear(L);
			furniture(dark, doorOpen).forEach(r.box);
			r.snapshot();
		}
		r.restore(L);
		r.box({ x: 23, y: 5.2, z: 19, w: 20, d: 0, h: 12, c: C.screen, f: monitorFace(), emit: true, id: ID.pc });
		r.box({ x: 137.5, y: 5.2, z: 12.5, w: 35, d: 0, h: 21, c: C.screen, f: tvFace(), emit: true, id: ID.tv });
		drawCat();
		drawMe();
		for (const p of parts) {
			const glyph = p.kind === "heart" ? HEART : p.kind === "z" ? ZED : ["#"];
			glyph.forEach((row, gy) => [...row].forEach((ch, gx) => ch === "#" && r.pixel(p.x + gx, p.y + gy, p.col)));
		}
		r.present(hover, dark ? [236, 234, 246] : [22, 26, 46]);
	}

	// ---------- easter eggs ----------

	function bubble(text: string, x: number, y: number, z: number): void {
		if (!say) return;
		const [sx, sy] = r.project(x, y, z);
		say.textContent = text;
		say.hidden = false;
		say.style.left = `${Math.min(88, Math.max(12, (sx / W) * 100))}%`;
		say.style.top = `${(sy / H) * 100}%`;
		say.classList.toggle("below", sy < H * 0.45);
		clearTimeout(sayTimer);
		sayTimer = window.setTimeout(() => (say.hidden = true), 2800);
	}

	function meQuip(): void {
		if (me.hidden) return bubble(ERRANDS[me.errand].out, DOOR_X, 2, 46);
		if (me.carry && walking()) return bubble(ERRANDS[me.carry].back, me.x, me.y, 28);
		const pool = napping() ? QUIPS.nap : walking() ? QUIPS.any : [...QUIPS[me.act] ?? [], ...QUIPS.any];
		const head = me.act === "bed" && !walking() ? [206, 17, 24] : [me.x, me.y, me.act === "desk" && !walking() ? 32 : 28];
		bubble(pick(pool), head[0], head[1], head[2]);
		if (!walking() && ["gym", "cat", "out"].includes(me.act)) me.hop = 5;
		else if (walking()) me.hop = 5;
	}

	function poke(id: number): void {
		switch (id) {
			case ID.me:
				return meQuip();
			case ID.pc:
				egg.pc = t + 3.2;
				bubble("$ git push  →  ✓ shipped to prod", 33, 4, 36);
				window.setTimeout(() => emit(33, 6, 30, C.green, "dot", 24), reduceMotion ? 0 : 1800);
				return;
			case ID.tv:
				egg.tv = t + 2;
				return bubble("GAME OVER. One more round?", 155, 4, 38);
			case ID.cat:
				cat.hop = 6;
				emit(cat.x, cat.y, 12, C.pink, "heart", 1);
				return bubble(pick(MEOWS), cat.x, cat.y, 16);
			case ID.bed:
				return bubble(`Reading: ${pick(BOOKS)}`, 230, 10, 24);
			case ID.gym:
				return bubble("Two dumbbells, zero leg days.", 92, 4, 16);
			case ID.window:
				return bubble(isDark() ? "Moon's up. Good time to ship." : "Nice weather for staying indoors.", 231, 0, 52);
			case ID.door:
				if (me.hidden) return bubble(ERRANDS[me.errand].out, DOOR_X, 2, 46);
				if (me.act !== "out") {
					me.forceNext = "out";
					if (!walking()) me.timer = Math.min(me.timer, 0.6);
				}
				return bubble("Where to? Coffee, probably.", DOOR_X, 2, 46);
		}
	}

	const toCanvas = (e: PointerEvent | MouseEvent): [number, number] => {
		const b = canvas.getBoundingClientRect();
		return [((e.clientX - b.left) * W) / b.width, ((e.clientY - b.top) * H) / b.height];
	};
	canvas.addEventListener("click", (e) => {
		const id = r.idAt(...toCanvas(e));
		if (id) poke(id);
		if (reduceMotion) draw();
	}, { signal });
	canvas.addEventListener("pointermove", (e) => {
		hover = r.idAt(...toCanvas(e));
		canvas.style.cursor = hover ? "pointer" : "default";
	}, { signal });
	canvas.addEventListener("pointerleave", () => (hover = 0), { signal });

	view?.addEventListener("keydown", (e) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			return meQuip();
		}
		const dir = e.key === "ArrowLeft" ? "left" : e.key === "ArrowRight" ? "right" : null;
		if (!dir || reduceMotion || me.hidden) return;
		e.preventDefault();
		keys[dir] = true;
		if (!me.manualUntil) {
			me.path = [];
			me.y = LANE;
			if (me.act === "bed") me.x = STATIONS.bed.at;
		}
		me.manualUntil = performance.now() + 4000;
	}, { signal });
	view?.addEventListener("keyup", (e) => {
		if (e.key === "ArrowLeft") keys.left = false;
		if (e.key === "ArrowRight") keys.right = false;
	}, { signal });
	view?.addEventListener("blur", () => Object.assign(keys, { left: false, right: false }), { signal });
	for (const ev of ["pointerdown", "wheel", "touchstart"] as const)
		view?.addEventListener(ev, () => (lastUserScroll = performance.now()), { passive: true, signal });

	// Only animate while the footer is on screen.
	const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
	io.observe(canvas);
	signal.addEventListener("abort", () => {
		io.disconnect();
		clearTimeout(sayTimer);
	});

	draw();
	return (now: number) => {
		const dt = Math.min(0.05, (now - last) / 1000);
		last = now;
		if (!visible) return;
		if (!reduceMotion) update(dt, now);
		draw();
		// On phones the room scrolls sideways; keep me in view unless the visitor is scrolling it.
		if (view && narrowQuery.matches && now - lastUserScroll > 3000 && !me.hidden) {
			const [sx] = r.project(me.x, me.y, 0);
			const goal = (sx / W) * canvas.clientWidth - view.clientWidth / 2;
			view.scrollLeft += (goal - view.scrollLeft) * 0.08;
		}
	};
}
