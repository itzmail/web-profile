import { isDark, reduceMotion } from "./world";

/**
 * Footer scene: my name in pixel blocks, and a chubby pixel me hanging out on the grass in front of it
 * (strolling, coding, scrolling his phone, napping). Sun or moon, a plane and birds pass by.
 * Click to say hi; arrow keys move him while the scene is focused (an unannounced easter egg).
 */

const W = 320;
const H = 128;
const FEET = 120; // y of the grass line

const FONT: Record<string, string[]> = {
	I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
	S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
	M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
	A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
	L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
};

// Poses. C = rosy cheeks, G = screen glow, e = closed eye.
const STAND = [
	"..HHHHHH..", ".HHHHHHHH.", "HHSSSSSSHH", "HSSESSESSH", "SCSSSSSSCS", ".SSSMMSSS.", "..SSSSSS..",
	".JJJJJJJJ.", "JJJJJJJJJJ", "SJJJJJJJJS", "SJJJJJJJJS", ".JJJJJJJJ.", ".PPP..PPP.", ".BBB..BBB.",
];
const WALK_LEGS = ["..PPPPPP..", "..BB..BB.."];
const CODE = [
	"..HHHHHH....", ".HHHHHHHH...", "HHSSSSSSHH..", "HSSSESSESH..", "SCSSSSSSCS..", ".SSSMMSSS...", "..SSSSSS..KK",
	".JJJJJJJ..KG", "JJJJJJJJ..KG", "SJJJJJJSSSKG", ".PPPPPPPLLLL", ".PPPPPPPPPBB",
];
const PHONE = [
	"..HHHHHH..", ".HHHHHHHH.", "HHSSSSSSHH", "HSSSSSSSSH", "SCSESSESCS", ".SSSMMSSS.", "..SSSSSS..",
	".JJJJJJJJ.", "JJJJKKJJJJ", "JJJSGGSJJJ", ".JJJJJJJJ.", ".JJJJJJJJ.", ".PPP..PPP.", ".BBB..BBB.",
];
const NAP = [".HHHHH............", "HHSSSSS..JJJJJ....", "HSSeSSeSJJJJJJJPPB", "HSCSSSCSJJJJJJJPPB", ".SSSMSS..SJJJS...."];
const PAL: Record<string, string> = {
	H: "#2a2238", S: "#f1c09a", E: "#1b2033", e: "#7a4a3a", M: "#a8574a", C: "#f08a7a", J: "#3157f0",
	P: "#2a2d45", B: "#1b1d2b", K: "#2a2d45", L: "#9aa3bd", G: "#6ee7c8",
};
const HI = [["#..", "#..", "###", "#.#", "#.#"], ["#", ".", "#", "#", "#"], ["#", "#", "#", ".", "#"]];
const ZED = ["###", "..#", ".#.", "#..", "###"];
const PLANE = ["......WW....", ".....WWW....", "WWWWWWWWWWWR", ".WWWWWWWWWW.", ".....WW....."];
const BIRD = [["#...#", ".#.#.", "..#.."], [".....", "#####", "..#.."]];

type Act = "walk" | "code" | "phone" | "nap" | "idle";
const ACT_SECONDS: Record<Exclude<Act, "walk">, [number, number]> = { code: [6, 9], phone: [5, 7], nap: [7, 10], idle: [1.5, 3] };

const DAY = { sky: "#dfe6f5", cloud: "#ffffff", tile: "#161a2e", tileHi: "#3a4166", tileLo: "#0b0d18", ground: "#9aa3bd", grass: "#19b37a", ink: "#161a2e" };
const NIGHT = { sky: "#141832", cloud: "#1f2440", tile: "#3a3f6a", tileHi: "#5a609a", tileLo: "#262a4c", ground: "#2a2f4c", grass: "#4b8f6e", ink: "#eceaf6" };

interface Particle { x: number; y: number; vx: number; vy: number; g: number; life: number; color: string; heart?: boolean }

const KEYMAP: Record<string, "left" | "right" | "jump"> = {
	ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", " ": "jump", ArrowUp: "jump", w: "jump", W: "jump",
};

/** Mount the scene on the footer canvas. Returns a per-frame step, or null when there is no canvas. */
export function mountFooterScene(canvas: HTMLCanvasElement, signal: AbortSignal): ((now: number) => void) | null {
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	const g: CanvasRenderingContext2D = ctx; // keeps the narrowing inside the nested functions

	// The name is scenery only (no collision), so mini-me can never get stuck inside a letter.
	const grid = Array.from({ length: 32 }, (_, r) => new Array<number>(80).fill(r >= 30 ? 2 : 0));
	let lx = 36;
	for (const ch of "ISMAIL ALAM") {
		if (ch === " ") {
			lx += 16;
			continue;
		}
		FONT[ch].forEach((row, r) => [...row].forEach((v, c) => v === "#" && (grid[23 + r][lx / 4 + c] = 1)));
		lx += 24;
	}

	const p = { x: 10, y: 0, vy: 0, face: 1, anim: 0 };
	const s = {
		act: "walk" as Act, actT: 0, goal: 160, hiUntil: 0, t: 0, last: performance.now(), visible: false,
		parts: [] as Particle[], zs: [] as { x: number; y: number; life: number }[],
		clouds: [{ x: 30, y: 14, w: 24 }, { x: 150, y: 26, w: 16 }, { x: 250, y: 10, w: 20 }],
		plane: { x: 400, wait: 4 }, birds: { x: -40, wait: 9 },
	};
	const keys = { left: false, right: false, jump: false };
	let keyAt = -Infinity;

	const setAct = (act: Act) => {
		s.act = act;
		if (act === "walk") {
			s.actT = 0;
			s.goal = 16 + Math.random() * 288;
		} else {
			const [a, b] = ACT_SECONDS[act];
			s.actT = a + Math.random() * (b - a);
		}
	};
	const burst = (x: number, y: number, n: number) => {
		for (let i = 0; i < n; i++)
			s.parts.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 40, g: 300, life: 0.4 + Math.random() * 0.3, color: "#c9cfdd" });
	};
	const hop = () => {
		if (p.y < 0) return;
		p.vy = -120;
		burst(p.x + 5, FEET, 4);
	};

	function update(dt: number, now: number): void {
		s.t += dt;
		let dir = 0;
		if (now - keyAt < 4000) {
			s.act = "walk";
			dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
			s.goal = p.x + 5;
			if (keys.jump) hop();
		} else if (s.act === "walk") {
			const dx = s.goal - (p.x + 5);
			if (Math.abs(dx) > 1) dir = Math.sign(dx);
			else setAct((["code", "phone", "nap", "idle"] as const)[Math.floor(Math.random() * 4)]);
		} else if ((s.actT -= dt) <= 0) setAct("walk");

		p.x = Math.min(Math.max(p.x + dir * 30 * dt, 2), 300);
		if (dir) p.face = dir;
		p.anim = dir ? p.anim + dt * 7 : 0;
		if (p.y < 0 || p.vy) {
			p.vy += 480 * dt;
			p.y += p.vy * dt;
			if (p.y >= 0) {
				p.y = 0;
				p.vy = 0;
				burst(p.x + 5, FEET, 3);
			}
		}

		const r = Math.random();
		if (s.act === "code" && r < dt * 3)
			s.parts.push({ x: p.x + (p.face > 0 ? 11 : 0), y: FEET - 6, vx: 0, vy: -14, g: 0, life: 0.8, color: "#6ee7c8" });
		if (s.act === "phone" && r < dt * 0.8)
			s.parts.push({ x: p.x + 5, y: FEET - 16, vx: (Math.random() - 0.5) * 6, vy: -12, g: 0, life: 1.2, color: "#f06a8a", heart: true });
		if (s.act === "nap" && r < dt * 0.7) s.zs.push({ x: p.x + 4, y: FEET - 9, life: 2.2 });
		s.zs = s.zs.filter((z) => (z.life -= dt) > 0);
		for (const z of s.zs) {
			z.y -= 6 * dt;
			z.x += Math.sin(z.life * 3) * 4 * dt;
		}
		s.parts = s.parts.filter((q) => (q.life -= dt) > 0);
		for (const q of s.parts) {
			q.vy += q.g * dt;
			q.x += q.vx * dt;
			q.y += q.vy * dt;
		}
		for (const c of s.clouds) if ((c.x += dt * 4) > 330) c.x = -c.w - 4;
		const pl = s.plane;
		if (pl.wait > 0) pl.wait -= dt;
		else if ((pl.x -= 22 * dt) < -60) {
			pl.x = 360;
			pl.wait = 14 + Math.random() * 10;
		}
		const bd = s.birds;
		if (bd.wait > 0) bd.wait -= dt;
		else if ((bd.x += 16 * dt) > 340) {
			bd.x = -40;
			bd.wait = 10 + Math.random() * 10;
		}
	}

	const sprite = (rows: string[], x: number, y: number, flip: boolean, pal: Record<string, string>) => {
		const w = rows[0].length;
		rows.forEach((row, ry) =>
			[...row].forEach((ch, rx) => {
				if (ch === ".") return;
				g.fillStyle = pal[ch];
				g.fillRect(flip ? x + w - 1 - rx : x + rx, y + ry, 1, 1);
			})
		);
	};
	const glyph = (rows: string[], x: number, y: number) =>
		rows.forEach((row, ry) => [...row].forEach((v, rx) => v === "#" && g.fillRect(x + rx, y + ry, 1, 1)));

	function draw(now: number): void {
		const dark = isDark();
		const T = dark ? NIGHT : DAY;
		g.fillStyle = T.sky;
		g.fillRect(0, 0, W, H);
		if (dark) {
			g.fillStyle = "#eceaf6";
			for (let i = 0; i < 24; i++) if ((i * 7 + Math.floor(s.t * 2)) % 9) g.fillRect((i * 53) % W, (i * 29) % 70, 1, 1);
			// crescent moon
			g.fillStyle = "#f4e7b8";
			g.fillRect(282, 10, 8, 12);
			g.fillRect(280, 12, 12, 8);
			g.fillStyle = T.sky;
			g.fillRect(286, 9, 8, 10);
			g.fillRect(285, 11, 9, 6);
		} else {
			g.fillStyle = "#ffc23d";
			g.fillRect(282, 10, 8, 12);
			g.fillRect(280, 12, 12, 8);
			g.fillStyle = "#ffe28a";
			g.fillRect(283, 12, 2, 2);
			if (Math.floor(s.t * 1.5) % 2) {
				g.fillStyle = "#ffc23d";
				for (const [x, y, w, h] of [[285, 5, 2, 3], [285, 24, 2, 3], [275, 15, 3, 2], [294, 15, 3, 2], [277, 7, 2, 2], [293, 7, 2, 2], [277, 23, 2, 2], [293, 23, 2, 2]])
					g.fillRect(x, y, w, h);
			}
		}
		g.fillStyle = T.cloud;
		for (const c of s.clouds) {
			const x = Math.round(c.x);
			g.fillRect(x + 4, c.y, c.w - 8, 2);
			g.fillRect(x, c.y + 2, c.w, 4);
		}
		if (s.plane.wait <= 0) {
			const x = Math.round(s.plane.x);
			g.fillStyle = dark ? "#3a3f6a" : "#ffffff";
			for (let i = 1; i < 6; i++) g.fillRect(x + 12 + i * 4, 20, 2, 1);
			sprite(PLANE, x, 16, true, { W: dark ? "#9b9dbb" : "#c9cfdd", R: Math.floor(s.t * 3) % 2 ? "#e4532c" : "#9b9dbb" });
		}
		if (!dark && s.birds.wait <= 0) {
			g.fillStyle = "#586079";
			[[0, 0], [9, 4], [17, -2]].forEach(([dx, dy], i) => glyph(BIRD[(Math.floor(s.t * 4) + i) % 2], Math.round(s.birds.x) + dx, 40 + dy));
		}
		for (let r = 0; r < 32; r++)
			for (let c = 0; c < 80; c++) {
				const v = grid[r][c];
				if (!v) continue;
				const x = c * 4;
				const y = r * 4;
				if (v === 2) {
					g.fillStyle = r === 30 ? T.grass : T.ground;
					g.fillRect(x, y, 4, 4);
					continue;
				}
				g.fillStyle = T.tile;
				g.fillRect(x, y, 4, 4);
				g.fillStyle = T.tileLo;
				g.fillRect(x + 3, y, 1, 4);
				g.fillRect(x, y + 3, 4, 1);
				if (r === 0 || !grid[r - 1][c]) {
					g.fillStyle = T.tileHi;
					g.fillRect(x, y, 4, 1);
				}
			}

		const px = Math.round(p.x);
		const lift = Math.round(p.y);
		const flip = p.face < 0;
		const blink = s.t % 3.2 < 0.12;
		const breathe = Math.floor(s.t * 1.5) % 2;
		const pal = { ...PAL, G: Math.floor(s.t * 6) % 3 ? "#6ee7c8" : "#3fbf9f" };
		if (s.act === "code" && !lift) {
			const rows = CODE.slice();
			if (Math.floor(s.t * 8) % 2) rows[9] = "SJJJJJJJSSKG"; // typing
			if (blink) rows[3] = "HSSSSSSSSH..";
			sprite(rows, px, FEET - rows.length, flip, pal);
		} else if (s.act === "phone" && !lift) {
			sprite(PHONE, px, FEET - PHONE.length, flip, pal);
		} else if (s.act === "nap" && !lift) {
			const rows = NAP.slice();
			if (breathe) rows[1] = "HHSSSSS.JJJJJJ....";
			sprite(rows, px - 4, FEET - rows.length, flip, pal);
		} else {
			const rows = STAND.slice();
			if (p.anim && Math.floor(p.anim) % 2) [rows[12], rows[13]] = WALK_LEGS;
			if (blink) rows[3] = "HSSSSSSSSH";
			const bob = !p.anim && !lift && breathe ? 1 : 0;
			sprite(rows.slice(0, 12), px, FEET - 14 + lift + bob, flip, pal);
			sprite(rows.slice(12), px, FEET - 2 + lift, flip, pal);
		}

		g.fillStyle = dark ? "#c9cfdd" : "#586079";
		for (const z of s.zs) glyph(ZED, Math.round(z.x), Math.round(z.y));
		for (const q of s.parts) {
			g.fillStyle = q.color;
			const x = Math.round(q.x);
			const y = Math.round(q.y);
			if (q.heart) {
				g.fillRect(x, y, 1, 1);
				g.fillRect(x + 2, y, 1, 1);
				g.fillRect(x, y + 1, 3, 1);
				g.fillRect(x + 1, y + 2, 1, 1);
			} else g.fillRect(x, y, 1, 1);
		}

		if (now < s.hiUntil) {
			const top = s.act === "nap" ? FEET - 8 : FEET - 14 + lift;
			const bx = Math.min(Math.max(px - 3, 1), 302);
			const by = top - 12;
			g.fillStyle = T.ink;
			g.fillRect(bx, by, 17, 9);
			g.fillRect(bx + 4, by + 9, 2, 1);
			g.fillRect(bx + 4, by + 10, 1, 1);
			g.fillStyle = "#ffffff";
			g.fillRect(bx + 1, by + 1, 15, 7);
			g.fillStyle = "#e4532c";
			let gx = bx + 4;
			for (const gl of HI) {
				glyph(gl, gx, by + 2);
				gx += gl[0].length + 1;
			}
		}
	}

	const sayHi = () => {
		s.hiUntil = performance.now() + 1600;
		s.act = "idle";
		s.actT = 1.8;
		s.zs = [];
		hop();
		if (reduceMotion) draw(performance.now());
	};
	canvas.addEventListener("click", sayHi, { signal });
	const box = canvas.parentElement;
	box?.addEventListener("keydown", (e) => {
		if (e.key === "Enter") return sayHi();
		const k = KEYMAP[e.key];
		if (!k || reduceMotion) return;
		e.preventDefault();
		keys[k] = true;
		keyAt = performance.now();
	}, { signal });
	box?.addEventListener("keyup", (e) => {
		const k = KEYMAP[e.key];
		if (k) keys[k] = false;
	}, { signal });
	box?.addEventListener("blur", () => Object.assign(keys, { left: false, right: false, jump: false }), { signal });

	// Only animate while the footer is on screen.
	const io = new IntersectionObserver(([e]) => (s.visible = e.isIntersecting));
	io.observe(canvas);
	signal.addEventListener("abort", () => io.disconnect());

	draw(performance.now());
	return (now: number) => {
		const dt = Math.min(0.033, (now - s.last) / 1000);
		s.last = now;
		if (!s.visible) return;
		if (!reduceMotion) update(dt, now);
		draw(now);
	};
}
