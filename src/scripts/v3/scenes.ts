import { BAYER, hash, mix, mul, type ColorKey, type Palette, type RGB } from "./palette";
import type { BoxFn, DrawFn, PlotFn, ShadeState } from "./voxel";
import { localTime, reduceMotion, world } from "./world";

export const ID = { monitor: 10, shelf: 11, rack: 12, board: 13, window: 14, me: 15, cat: 16, clock: 17, certs: 18 } as const;

// ---------- the daily loop inside the room (floor coordinates) ----------

type Facing = "front" | "side";

export interface Activity {
	sit?: boolean;
	walk?: boolean;
	x?: number;
	y?: number;
	z?: number;
	facing?: Facing;
	kite?: boolean;
	label: string;
}

const SPOTS: Record<string, [number, number]> = { chair: [74, 50], window: [10, 30], shelf: [22, 84], cat: [62, 66] };

type Step =
	| { kind: "sit"; dur: number; label: string }
	| { kind: "walk"; dur: number; from: string; to: string }
	| { kind: "stay"; dur: number; at: string; facing: Facing; label: string };

const PLAN: Step[] = [
	{ kind: "sit", dur: 14, label: "writing code" },
	{ kind: "walk", dur: 3, from: "chair", to: "window" },
	{ kind: "stay", dur: 5, at: "window", facing: "side", label: "looking out the window" },
	{ kind: "walk", dur: 2.5, from: "window", to: "shelf" },
	{ kind: "stay", dur: 4, at: "shelf", facing: "side", label: "picking a book" },
	{ kind: "walk", dur: 2.5, from: "shelf", to: "cat" },
	{ kind: "stay", dur: 4, at: "cat", facing: "front", label: "petting the cat" },
	{ kind: "walk", dur: 2.5, from: "cat", to: "chair" },
];
const CYCLE = PLAN.reduce((s, x) => s + x.dur, 0);

export function activity(t: number): Activity {
	if (reduceMotion) return { sit: true, label: "writing code" };
	let r = t % CYCLE;
	for (const s of PLAN) {
		if (r < s.dur) {
			if (s.kind === "sit") return { sit: true, label: s.label };
			if (s.kind === "walk") {
				const a = SPOTS[s.from];
				const b = SPOTS[s.to];
				const k = r / s.dur;
				return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, walk: true, facing: "front", label: "walking around" };
			}
			return { x: SPOTS[s.at][0], y: SPOTS[s.at][1], facing: s.facing, label: s.label };
		}
		r -= s.dur;
	}
	return { sit: true, label: "writing code" };
}

function standMe(box: BoxFn, a: Activity, t: number, p: Palette): void {
	const x = a.x ?? 0;
	const y = a.y ?? 0;
	const z = a.z ?? 0;
	const id = ID.me;
	const step = a.walk ? Math.floor(t * 6) % 2 : -1;
	box({ x: x + 1, y: y + 1, z: z + (step === 1 ? 1 : 0), w: 3.5, d: 4, h: 11, c: p.chair, id });
	box({ x: x + 5.5, y: y + 1, z: z + (step === 0 ? 1 : 0), w: 3.5, d: 4, h: 11, c: p.chair, id });
	box({ x, y, z: z + 11, w: 10, d: 6, h: 13, c: p.hood, id });
	box({ x: x - 2.5, y: y + 1, z: z + 13, w: 2.5, d: 4, h: 10, c: p.hood, id });
	// Arm up when holding the kite string.
	if (a.kite) box({ x: x + 10, y: y + 1, z: z + 21, w: 2.5, d: 3, h: 11, c: p.hood, id });
	else box({ x: x + 10, y: y + 1, z: z + 13, w: 2.5, d: 4, h: 10, c: p.hood, id });
	const face =
		a.facing === "front"
			? (u: number, v: number): RGB =>
					v > 6.5
						? p.hair
						: v > 3.8 && v < 5.2 && (Math.abs(u - 2.5) < 0.8 || Math.abs(u - 6.5) < 0.8)
							? p.line
							: v > 1.8 && v < 2.6 && u > 3.5 && u < 5.5
								? p.c2
								: p.skin
			: p.hair;
	box({ x: x + 0.5, y: y - 0.5, z: z + 24, w: 9, d: 7, h: 9, id, t: p.hair, r: p.hair, l: face });
	box({ x: x - 0.5, y: y + 1.5, z: z + 26, w: 1, d: 3, h: 4, c: p.phones, id });
	box({ x: x + 9.5, y: y + 1.5, z: z + 26, w: 1, d: 3, h: 4, c: p.phones, id });
}

// ---------- wall details ----------

function windowView(a: number, b: number, p: Palette, t: number): RGB {
	// a: 0..44 along the window, b: 0..36 up
	const h1 = Math.floor(a / 3.5);
	const hb = 5 + hash(h1, 1) * 13;
	if (a >= 18 && a <= 28 && b < 3) return p.monas; // monument base
	if (a >= 21 && a <= 25 && b < 6) return p.monas;
	if (a >= 22.5 && a <= 23.5 && b < 26) return p.monas; // obelisk
	if (a >= 21.5 && a <= 24.5 && b >= 26 && b < 29.5) return p.gold; // flame
	if (b < hb) {
		const win = a % 3.5 > 1 && a % 3.5 < 2.2 && b % 3 < 1.2 && b > 1;
		if (win && hash(Math.floor(a), Math.floor(b) + Math.floor(t / 3)) > (p.dark ? 0.45 : 0.7)) return p.lit;
		return hash(h1, 4) > 0.5 ? p.city : p.city2;
	}
	if (Math.hypot(a - 36, b - 28) < 3.2) return p.sun;
	if (p.dark && hash(Math.floor(a * 2), Math.floor(b * 2)) > 0.985) return p.c4;
	const th = BAYER[(Math.floor(b * 2) & 3) * 4 + (Math.floor(a * 2) & 3)];
	const g = b / 36 + th * 0.25 - 0.12;
	return g > 0.66 ? p.skyTop : g > 0.33 ? p.skyMid : p.skyLow;
}

function whiteboard(a: number, b: number, p: Palette): RGB {
	if (a < 1.5 || a > 32.5 || b < 1.5 || b > 28.5) return p.wbF;
	// A tiny architecture sketch: client -> api -> db.
	const boxAt = (x0: number, y0: number, w: number, h: number, c: RGB): RGB | null =>
		a >= x0 && a <= x0 + w && b >= y0 && b <= y0 + h && (a < x0 + 0.8 || a > x0 + w - 0.8 || b < y0 + 0.8 || b > y0 + h - 0.8) ? c : null;
	const c = boxAt(3, 18, 7, 6, p.ink1) ?? boxAt(14, 18, 7, 6, p.ink2) ?? boxAt(25, 18, 6, 6, p.ink3);
	if (c) return c;
	if (Math.abs(b - 21) < 0.5 && ((a > 10 && a < 14) || (a > 21 && a < 25))) return p.ink3;
	if (b > 7 && b < 8 && a > 3 && a < 26) return p.dim;
	if (b > 10.5 && b < 11.5 && a > 3 && a < 18) return p.dim;
	if (b > 3.5 && b < 4.5 && a > 3 && a < 13) return p.ink2;
	return p.wb;
}

function clockFace(dx: number, dz: number, d: number, p: Palette, hh: number, mm: number): RGB {
	if (d > 5.4) return p.clockF;
	const ang = Math.atan2(dx, dz); // 0 at 12 o'clock, clockwise
	const close = (target: number, len: number) =>
		d < len && Math.abs(((ang - target + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.45 / Math.max(d, 1);
	if (close((mm / 60) * Math.PI * 2, 4.8)) return p.ink3;
	if (close(((hh % 12) / 12 + mm / 720) * Math.PI * 2, 3.2)) return p.ink2;
	return p.clock;
}

function screen(u: number, v: number, p: Palette, t: number, S: ShadeState): RGB {
	if (u < 1.5 || u > 32.5 || v < 1.5 || v > 20.5) return p.mon;
	S.emit = true;
	const fromTop = 20.5 - v;
	const row = Math.floor(fromTop / 2);
	const inRow = fromTop % 2;
	const r = row + Math.floor(t * 1.5);
	if (inRow > 1.05) return p.screen;
	if (u < 4) return row % 2 ? p.dim : p.screen;
	const indent = 5 + Math.floor(hash(r, 2) * 3) * 2;
	const len = 6 + hash(r, 5) * 18;
	if (row === 9) {
		// cursor line
		if (u >= indent && u < indent + 6) return p.c1;
		return u >= indent + 7 && u < indent + 8 && Math.floor(t * 2) % 2 ? p.c4 : p.screen;
	}
	if (u < indent || u > indent + len) return p.screen;
	const seg = Math.floor((u - indent) / 5 + hash(r, 8) * 3) % 4;
	return [p.c3, p.c4, p.c2, p.c1][seg];
}

function rackFace(u: number, v: number, um: number, vm: number, p: Palette, t: number, S: ShadeState, twoLeds: boolean): RGB {
	if (u < 1 || u > um - 1 || v < 1 || v > vm - 1) return p.rackL;
	const unit = Math.floor((v - 1) / 7);
	const lv = (v - 1) % 7;
	if (lv < 0.6) return p.line;
	if (lv > 2.5 && lv < 4 && u > 1.5 && u < 3) {
		const on = hash(unit, Math.floor(t * (2 + unit))) > 0.35;
		S.emit = on;
		return on ? (twoLeds && unit % 3 === 0 ? p.led2 : p.led) : p.dim;
	}
	if (twoLeds && u > 5 && lv > 2 && lv < 5 && u % 1.5 < 0.6) return p.line;
	return p.rack;
}

const BOOK_COLORS: ColorKey[] = ["c2", "lamp", "c3", "led", "rug", "c4", "hood"];

// ---------- the room ----------

export const drawRoom: DrawFn = (box, plot, S, t, p) => {
	const [hh, mm] = localTime().split(":").map(Number);

	// floating floor slab
	box({
		x: 0, y: 0, z: -10, w: 120, d: 120, h: 10, line: false,
		l: (u, v) => (v > 8.5 ? p.slabTop : u % 10 < 0.6 ? p.slab2 : p.slab),
		r: (u, v) => (v > 8.5 ? p.slabTop : u % 10 < 0.6 ? p.slab2 : mul(p.slab, 0.85)),
		t: (u, v) => {
			const plank = Math.floor(v / 8);
			const seam = (u + plank * 23) % 40 < 0.6;
			const edge = v % 8 < 0.6;
			let c = plank % 2 ? p.floorA : p.floorB;
			if (edge || seam) c = p.floorLine;
			// Window light lands on the floor as a slanted patch with mullion shadows.
			const y0 = 12 + u * 0.45;
			const y1 = 60 + u * 0.45;
			if (u < 44 && v > y0 && v < y1 && Math.abs(v - (y0 + y1) / 2) > 1 && Math.abs(u - 22) > 1) c = mix(c, p.patch, p.dark ? 0.22 : 0.38);
			return c;
		},
	});

	// left wall (x = 0 plane) with the window
	box({
		x: -6, y: 0, z: -10, w: 6, d: 120, h: 90, line: false, t: p.wallTop, l: p.wallL,
		r: (u, v) => {
			const z = v - 10;
			if (z < 0) return mul(p.slab, 0.9);
			if (z < 3) return p.base;
			if (u >= 12 && u <= 60 && z >= 30 && z <= 70) {
				S.id = ID.window;
				const a = u - 12;
				const b = z - 30;
				if (a < 2 || a > 46 || b < 2 || b > 38 || Math.abs(a - 24) < 1) return p.frame;
				S.emit = true;
				return windowView(a - 2, b - 2, p, t);
			}
			return Math.floor(u / 12) % 2 ? p.wallL : p.wallL2;
		},
	});

	// back wall (y = 0 plane): whiteboard, certificates, clock
	box({
		x: -6, y: -6, z: -10, w: 126, d: 6, h: 90, line: false, t: p.wallTop, r: p.wallR,
		l: (u, v) => {
			const X = u - 6;
			const z = v - 10;
			if (z < 0) return mul(p.slab, 0.95);
			if (z < 3) return p.base;
			if (X >= 12 && X <= 46 && z >= 34 && z <= 64) {
				S.id = ID.board;
				return whiteboard(X - 12, z - 34, p);
			}
			for (const cx of [58, 74])
				if (X >= cx && X <= cx + 12 && z >= 58 && z <= 70) {
					S.id = ID.certs;
					const a = X - cx;
					const b = z - 58;
					if (a < 1.5 || a > 10.5 || b < 1.5 || b > 10.5) return p.certF;
					if (Math.hypot(a - 8, b - 4) < 1.6) return p.seal;
					if (b > 6 && b < 8.5 && a > 3 && a < 9 && a % 2 < 1.2) return p.dim;
					return p.cert;
				}
			const dc = Math.hypot(X - 102, z - 64);
			if (dc <= 6.5) {
				S.id = ID.clock;
				return clockFace(X - 102, z - 64, dc, p, hh, mm);
			}
			return Math.floor(X / 12) % 2 ? p.wallR : p.wallR2;
		},
	});

	// rug with a parang-style diagonal pattern
	box({
		x: 36, y: 56, z: 0, w: 58, d: 40, h: 0.5, line: false, l: p.rugB, r: p.rugB,
		t: (u, v) => {
			if (u < 2 || v < 2 || u > 56 || v > 38) return p.rugB;
			const s = (u + v) % 10;
			return s < 2 ? p.rugC : s < 3.5 ? p.rugB : p.rug;
		},
	});

	// desk
	for (const [lx, ly] of [[52, 4], [102, 4], [52, 28], [102, 28]]) box({ x: lx, y: ly, z: 0, w: 2, d: 2, h: 28, c: p.woodD });
	box({ x: 88, y: 6, z: 10, w: 14, d: 22, h: 18, c: p.wood, l: (u, v) => (Math.abs(v - 9) < 0.6 ? p.woodD : u > 6 && u < 8 && Math.abs(v - 13) < 1 ? p.woodL : p.wood) });
	box({ x: 50, y: 2, z: 28, w: 56, d: 30, h: 3, c: p.woodL });

	// lamp
	box({ x: 53, y: 8, z: 31, w: 5, d: 5, h: 1, c: p.mon });
	box({ x: 55, y: 10, z: 32, w: 1, d: 1, h: 14, c: p.mon, line: false });
	box({
		x: 52, y: 8, z: 45, w: 7, d: 8, h: 4, t: p.lamp, r: mul(p.lamp, 0.8),
		l: (_u, v) => {
			S.emit = p.dark;
			return v < 1.5 && p.dark ? [255, 236, 190] : p.lamp;
		},
	});

	// monitor, keyboard, mug
	box({ x: 74, y: 7, z: 31, w: 6, d: 4, h: 1, c: p.mon, id: ID.monitor });
	box({ x: 76, y: 8, z: 32, w: 2, d: 2, h: 5, c: p.mon, id: ID.monitor });
	box({ x: 60, y: 8, z: 37, w: 34, d: 3, h: 22, id: ID.monitor, t: p.mon, r: p.mon, l: (u, v) => screen(u, v, p, t, S) });
	box({ x: 66, y: 17, z: 31, w: 22, d: 6, h: 1, c: p.dim, id: ID.monitor, t: (u, v) => (u % 2 < 1 && v % 2 < 1 ? p.c4 : p.dim) });
	box({ x: 96, y: 18, z: 31, w: 4, d: 4, h: 5, c: p.c2 });
	if (!reduceMotion)
		for (let k = 0; k < 4; k++) {
			const ph = (t * 3 + k * 2.5) % 10;
			plot(98 + Math.sin(t * 2 + k) * 0.8, 20, 37 + ph, p.steam, 0, true);
		}

	// chair
	box({ x: 72, y: 38, z: 2, w: 12, d: 10, h: 2, c: p.chair });
	box({ x: 77, y: 42, z: 4, w: 2, d: 2, h: 12, c: p.chair });
	box({ x: 70, y: 34, z: 16, w: 16, d: 14, h: 3, c: p.chair });

	// me: seated at the desk (seen from behind) or up and about; gone while the buddy is out
	const act = activity(t);
	if (!world.roomAway && !act.sit) standMe(box, act, t, p);
	if (!world.roomAway && act.sit) {
		box({ x: 72, y: 38, z: 19, w: 12, d: 8, h: 14, c: p.hood, id: ID.me, l: (u, v) => (Math.abs(u - 6) < 0.6 && v > 4 ? mul(p.hood, 0.8) : p.hood) });
		box({ x: 69, y: 26, z: 26, w: 3, d: 14, h: 4, c: p.hood, id: ID.me });
		box({ x: 84, y: 26, z: 26, w: 3, d: 14, h: 4, c: p.hood, id: ID.me });
		box({ x: 74, y: 39, z: 33, w: 8, d: 7, h: 2, c: p.skin, id: ID.me });
		box({ x: 73, y: 38, z: 35, w: 10, d: 9, h: 9, c: p.hair, id: ID.me, r: (u, v) => (u > 3 && u < 6 && v > 2 && v < 5 ? p.skin : mul(p.hair, 0.8)) });
		box({ x: 72, y: 41, z: 37, w: 1.5, d: 3, h: 4, c: p.phones, id: ID.me });
		box({ x: 82.5, y: 41, z: 37, w: 1.5, d: 3, h: 4, c: p.phones, id: ID.me });
		box({ x: 72, y: 41.5, z: 44, w: 12, d: 2, h: 1.5, c: p.phones, id: ID.me });
	}

	// homelab rack
	box({ x: 106, y: 4, z: 0, w: 12, d: 14, h: 44, id: ID.rack, t: p.rackL, r: p.rack, l: (u, v, um, vm) => rackFace(u, v, um, vm, p, t, S, true) });

	// bookshelf
	box({
		x: 2, y: 66, z: 0, w: 14, d: 46, h: 64, id: ID.shelf, t: p.woodL, l: p.wood,
		r: (u, v) => {
			if (u < 2 || u > 44 || v < 2 || v > 62) return p.wood;
			const row = Math.floor((v - 2) / 15);
			const lv = (v - 2) % 15;
			if (lv > 13.5) return p.woodL;
			const slot = Math.floor((u - 2) / 2.5);
			const hb = 8 + hash(slot, row) * 4.5;
			if (hash(slot + 9, row) < 0.14 || lv > hb) return p.shelfBack;
			if ((u - 2) % 2.5 < 0.5) return p.shelfBack;
			const c = p[BOOK_COLORS[Math.floor(hash(slot, row + 3) * BOOK_COLORS.length)]];
			return lv > hb - 3 && lv < hb - 2 ? mul(c, 1.2) : c;
		},
	});
	box({ x: 6, y: 96, z: 64, w: 6, d: 6, h: 5, c: p.pot });
	for (let k = 0; k < 5; k++) box({ x: 5 + hash(k) * 4, y: 94 + hash(k, 2) * 6, z: 68 + k * 1.6, w: 3, d: 3, h: 2, c: k % 2 ? p.leaf : p.leaf2 });

	// big plant in the corner
	box({ x: 104, y: 98, z: 0, w: 12, d: 12, h: 10, c: p.pot });
	for (let k = 0; k < 9; k++) box({ x: 102 + hash(k, 5) * 12, y: 95 + hash(k, 7) * 13, z: 10 + k * 2.4, w: 5, d: 5, h: 3, c: k % 2 ? p.leaf : p.leaf2 });

	// the cat, asleep on the rug
	const br = reduceMotion ? 0 : Math.round((Math.sin(t * 2.2) + 1) / 2) * 0.5;
	box({ x: 54, y: 78, z: 0.5, w: 11, d: 6, h: 4 + br, c: p.cat, id: ID.cat, t: (u) => (Math.floor(u / 2.5) % 2 ? p.cat2 : p.cat) });
	box({ x: 64, y: 77, z: 0.5, w: 5, d: 6, h: 5, c: p.cat, id: ID.cat });
	box({ x: 65, y: 77.5, z: 5.5, w: 1.5, d: 1.5, h: 1.5, c: p.cat2, id: ID.cat });
	box({ x: 65, y: 81, z: 5.5, w: 1.5, d: 1.5, h: 1.5, c: p.cat2, id: ID.cat });
	box({ x: 48, y: 82, z: 0.5, w: 7, d: 2, h: 1.5, c: p.cat2, id: ID.cat });
};

// ---------- footer: the block where I live ----------

export const drawCity: DrawFn = (box, _plot, S, t, p) => {
	box({
		x: 0, y: 0, z: -4, w: 150, d: 46, h: 4, line: false, l: p.slab, r: mul(p.slab, 0.85),
		t: (u, v) => (v > 30 && v < 40 ? (Math.abs(v - 35) < 0.5 && u % 8 < 4 ? p.wb : p.road) : p.grass),
	});
	// monument in the back
	box({ x: 100, y: 2, z: 0, w: 16, d: 16, h: 3, c: p.monas });
	box({ x: 104, y: 6, z: 3, w: 8, d: 8, h: 6, c: p.monas });
	box({ x: 107, y: 9, z: 9, w: 2, d: 2, h: 52, c: p.monas });
	box({ x: 106, y: 8, z: 61, w: 4, d: 4, h: 4, c: p.gold, line: false, t: p.gold });
	const blds: [number, number, number, number, number][] = [
		[4, 4, 18, 16, 46], [26, 6, 16, 14, 30], [46, 4, 20, 18, 58], [70, 8, 14, 12, 26], [124, 4, 18, 16, 40], [8, 22, 12, 8, 14],
	];
	blds.forEach(([x, y, w, d, h], n) => {
		const base = p.bld[n % p.bld.length];
		const home = n === 2;
		const facade = (side: 0 | 1) => (u: number, v: number, um: number, vm: number): RGB => {
			const cu = u % 4;
			const cv = v % 6;
			if (v < 2 || v > vm - 2 || u < 1 || u > um - 1) return mul(base, side ? 0.82 : 1);
			if (cu > 1 && cu < 3 && cv > 2 && cv < 4.5) {
				const wx = Math.floor(u / 4);
				const wy = Math.floor(v / 6);
				if (home && side === 0 && wx === 3 && wy === 6) {
					S.emit = true;
					return p.homeLit;
				}
				const on = hash(wx + n * 7 + side * 31, wy + Math.floor(t / 4)) > 0.62;
				S.emit = p.dark && on;
				return p.dark ? (on ? p.glassLit : p.glass) : p.glass;
			}
			return mul(base, side ? 0.82 : 1);
		};
		box({ x, y, z: 0, w, d, h, t: mul(base, 1.1), l: facade(0), r: facade(1) });
	});
	// me on the roof of my building, flying the kite you see in the sky
	if (world.cityHome) standMe(box, { x: 52, y: 9, z: 58, facing: "front", kite: true, label: "" }, t, p);
	// an ojek doing its rounds
	const ox = ((t * 14) % 170) - 10;
	if (ox > 0 && ox < 140) {
		box({ x: ox, y: 33, z: 1.5, w: 9, d: 3, h: 3, c: p.c2 });
		box({ x: ox + 1, y: 33.5, z: 0, w: 2, d: 2, h: 1.5, c: p.line });
		box({ x: ox + 6, y: 33.5, z: 0, w: 2, d: 2, h: 1.5, c: p.line });
		box({ x: ox + 3, y: 33, z: 4.5, w: 3, d: 3, h: 5, c: p.leaf });
		box({ x: ox + 3, y: 33, z: 9.5, w: 3, d: 3, h: 3, c: p.lamp });
	}
	for (let k = 0; k < 6; k++) {
		const x = 30 + k * 16;
		const y = 42;
		box({ x, y, z: 0, w: 1, d: 1, h: 4, c: p.woodD });
		box({ x: x - 2, y: y - 2, z: 4, w: 5, d: 5, h: 4, c: k % 2 ? p.leaf : p.leaf2 });
	}
};

// ---------- section icons: crops of the same world ----------

export type IconKind = "monitor" | "rack" | "shelf" | "board";

export function drawIcon(kind: IconKind): DrawFn {
	return (box: BoxFn, _plot: PlotFn, S: ShadeState, t: number, p: Palette) => {
		box({ x: 0, y: 0, z: -3, w: 40, d: 30, h: 3, c: p.floorA, line: false });
		if (kind === "monitor") {
			box({ x: 18, y: 10, z: 0, w: 2, d: 2, h: 5, c: p.mon });
			box({ x: 4, y: 9, z: 5, w: 30, d: 3, h: 20, t: p.mon, r: p.mon, l: (u, v) => screen(u * 1.05, v * 1.05, p, t, S) });
		} else if (kind === "rack") {
			box({ x: 12, y: 6, z: 0, w: 14, d: 14, h: 30, t: p.rackL, r: p.rack, l: (u, v, um, vm) => rackFace(u, v, um, vm, p, t, S, false) });
		} else if (kind === "shelf") {
			box({
				x: 10, y: 2, z: 0, w: 10, d: 30, h: 28, t: p.woodL, l: p.wood,
				r: (u, v) => {
					if (u < 1.5 || u > 28.5 || v < 1.5 || v > 26.5) return p.wood;
					const row = Math.floor((v - 1.5) / 13);
					const lv = (v - 1.5) % 13;
					if (lv > 11.5) return p.woodL;
					const slot = Math.floor(u / 2.5);
					const hb = 7 + hash(slot, row) * 4;
					if (lv > hb || u % 2.5 < 0.5) return p.shelfBack;
					return p[BOOK_COLORS[Math.floor(hash(slot, row + 3) * 6)]];
				},
			});
		} else {
			box({ x: 4, y: 12, z: 0, w: 32, d: 2, h: 24, t: p.wbF, r: p.wbF, l: (u, v) => whiteboard(u, v + 2, p) });
		}
	};
}
