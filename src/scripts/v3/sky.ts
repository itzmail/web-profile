import { BAYER, hash, hex, mix, type RGB } from "./palette";
import { cityPoint, HAND, isDark, reduceMotion, world } from "./world";

/** Live pixel sky behind the page: clouds you can make rain, birds or meteors on click, a draggable kite. */

const SC = 4; // CSS pixels per sky pixel
const SKY = {
	day: ["#e3eefa", "#c4dcf6", "#a3c9f2", "#83b5ec"].map(hex),
	night: ["#2b2858", "#1c1d4a", "#121438", "#090b22"].map(hex),
};
const BLOBS: [number, number, number][] = [[0.28, 0.62, 0.5], [0.55, 0.42, 0.68], [0.8, 0.66, 0.42]];
// Anything the visitor reads or clicks is not sky.
const NOT_SKY = ".sheet, a, button, input, textarea, canvas.room, .intro, .bar, .foot, .legal, .tip, .city, .chat, .bubble";

interface Cloud { x: number; y: number; w: number; v: number; depth: number; rain: number }
interface Mover { x: number; y: number; vx: number; vy: number }
interface Bird extends Mover { ph: number }
interface Meteor extends Mover { life: number }
interface Drop { x: number; y: number; end: number }
interface Spark { x: number; y: number; life: number }

const clamp8 = (v: number) => Math.max(0, Math.min(255, v | 0));
const rgb32 = (c: RGB) => 0xff000000 | (clamp8(c[2]) << 16) | (clamp8(c[1]) << 8) | clamp8(c[0]);

export function createSky(canvas: HTMLCanvasElement): { frame: (now: number) => void } {
	const sg = canvas.getContext("2d")!;
	let SW = 0;
	let SH = 0;
	let simg: ImageData;
	let sbuf: Uint32Array;

	function size(): void {
		SW = Math.ceil(innerWidth / SC);
		SH = Math.ceil(innerHeight / SC);
		canvas.width = SW;
		canvas.height = SH;
		simg = sg.createImageData(SW, SH);
		sbuf = new Uint32Array(simg.data.buffer);
	}
	const sp = (x: number, y: number, c: RGB) => {
		x = Math.round(x);
		y = Math.round(y);
		if (x >= 0 && y >= 0 && x < SW && y < SH) sbuf[y * SW + x] = rgb32(c);
	};

	const clouds: Cloud[] = Array.from({ length: 7 }, (_, i) => ({
		x: hash(i, 1) * 600, y: 0.06 + hash(i, 2) * 0.55, w: 18 + Math.floor(hash(i, 3) * 22), v: 2 + hash(i, 4) * 4, depth: 0.4 + hash(i, 5) * 0.6, rain: 0,
	}));
	const stars = Array.from({ length: 140 }, (_, i) => [hash(i, 11), hash(i, 12) * 0.85, hash(i, 13)]);
	const flies: Mover[] = Array.from({ length: 16 }, (_, i) => ({ x: hash(i, 21) * 400, y: hash(i, 22) * 220, vx: 0, vy: 0 }));
	let birds: Bird[] = [];
	let meteors: Meteor[] = [];
	let drops: Drop[] = [];
	let sparks: Spark[] = [];
	const kite = { ax: 0, ay: 0, x: 0, y: 0, drag: false, placed: false };
	const ptr = { x: -99, y: -99, sky: false };

	const cloudPos = (c: Cloud): [number, number] => {
		const span = SW + c.w * 2;
		const x = (((c.x % span) + span) % span) - c.w;
		const ys = SH + 30;
		const y = ((((c.y * SH - (scrollY / SC) * c.depth * 0.35) % ys) + ys) % ys) - 15;
		return [x, y];
	};
	const inCloud = (c: Cloud, px: number, py: number) => {
		const [cx, cy] = cloudPos(c);
		const h = c.w * 0.45;
		const lx = px - cx;
		const ly = py - cy;
		if (lx < 0 || lx > c.w || ly > h) return false;
		return BLOBS.some(([a, b, r]) => Math.hypot(lx - c.w * a, ly - h * b) < h * r);
	};
	const nearKite = () => Math.abs(ptr.x - kite.x) < 9 && Math.abs(ptr.y - kite.y) < 10;
	const isSky = (el: EventTarget | null) => el instanceof Element && !el.closest(NOT_SKY);

	let prev = performance.now();
	function frame(now: number): void {
		const dt = reduceMotion ? 0 : Math.min(0.05, (now - prev) / 1000);
		prev = now;
		const t = now / 1000;
		const dark = isDark();
		const band = (dark ? SKY.night : SKY.day).map(rgb32);
		// dithered gradient bands
		for (let y = 0; y < SH; y++) {
			const g = (1 - y / SH) * 3.2;
			for (let x = 0; x < SW; x++) sbuf[y * SW + x] = band[Math.min(3, Math.max(0, Math.floor(g + BAYER[(y & 3) * 4 + (x & 3)] - 0.5)))];
		}
		if (dark) {
			stars.forEach((s, i) => {
				if (hash(i, Math.floor(t * 1.5 + s[2] * 10)) < 0.12) return;
				const x = s[0] * SW;
				const y = s[1] * SH;
				const c: RGB = [230, 232, 255];
				sp(x, y, c);
				if (s[2] > 0.9) {
					const halo = mix(c, SKY.night[3], 0.5);
					sp(x - 1, y, halo); sp(x + 1, y, halo); sp(x, y - 1, halo); sp(x, y + 1, halo);
				}
			});
			const mx = SW - 38;
			const my = 24;
			for (let y = -9; y <= 9; y++)
				for (let x = -9; x <= 9; x++) if (Math.hypot(x, y) <= 8 && Math.hypot(x - 4, y + 3) > 7) sp(mx + x, my + y, [243, 240, 216]);
		} else {
			const sx = SW - 38;
			const sy = 26;
			for (let y = -16; y <= 16; y++)
				for (let x = -16; x <= 16; x++) {
					const d = Math.hypot(x, y);
					if (d <= 9) sp(sx + x, sy + y, [255, 243, 196]);
					else if (d <= 15 && BAYER[((y + 32) & 3) * 4 + ((x + 32) & 3)] > (d - 9) / 6) sp(sx + x, sy + y, [255, 236, 170]);
				}
		}

		// clouds
		const CL: RGB[] = dark ? [[110, 112, 168], [78, 80, 135], [58, 60, 116]] : [[255, 255, 255], [241, 246, 252], [204, 219, 239]];
		for (const c of clouds) {
			c.x += c.v * dt;
			const [cx, cy] = cloudPos(c);
			const h = c.w * 0.45;
			const rainy = c.rain > 0;
			for (let ly = -2; ly <= h; ly++)
				for (let lx = 0; lx <= c.w; lx++) {
					if (!inCloud(c, cx + lx, cy + ly)) continue;
					let col = !inCloud(c, cx + lx, cy + ly - 1) ? CL[0] : ly > h * 0.7 && BAYER[(ly & 3) * 4 + (lx & 3)] > 0.35 ? CL[2] : CL[1];
					if (rainy) col = mix(col, dark ? [40, 42, 80] : [150, 160, 182], 0.45);
					sp(cx + lx, cy + ly, col);
				}
			if (rainy) {
				c.rain -= dt;
				for (let k = 0; k < 2; k++) drops.push({ x: cx + c.w * (0.15 + Math.random() * 0.7), y: cy + h, end: cy + h + 50 });
			}
		}
		drops = drops.filter((d) => (d.y += 90 * dt) < Math.min(SH, d.end));
		for (const d of drops) {
			sp(d.x, d.y, dark ? [150, 170, 240] : [96, 140, 210]);
			sp(d.x, d.y - 1, dark ? [110, 125, 200] : [140, 175, 228]);
		}

		// birds (day) and meteors (night) spawned by clicks
		birds = birds.filter((b) => ((b.x += b.vx * dt), (b.y += b.vy * dt), b.x < SW + 5 && b.y > -5));
		for (const b of birds) {
			const up = Math.floor(t * 8 + b.ph) % 2;
			const c: RGB = dark ? [200, 205, 240] : [40, 44, 70];
			sp(b.x, b.y, c); sp(b.x - 1, b.y, c); sp(b.x + 1, b.y, c);
			sp(b.x - 2, b.y + (up ? -1 : 1), c); sp(b.x + 2, b.y + (up ? -1 : 1), c);
		}
		meteors = meteors.filter((m) => (m.life -= dt) > 0);
		for (const m of meteors) {
			m.x += m.vx * dt;
			m.y += m.vy * dt;
			for (let k = 0; k < 12; k++) {
				if (k > 4 && k % 2) continue;
				sp(m.x - m.vx * k * 0.012, m.y - m.vy * k * 0.012, mix([255, 250, 225], SKY.night[2], k / 12));
			}
		}

		// fireflies drift toward the cursor at night
		if (dark)
			flies.forEach((f, i) => {
				if (ptr.sky && Math.hypot(ptr.x - f.x, ptr.y - f.y) < 70) {
					f.vx += (ptr.x - f.x) * 0.9 * dt;
					f.vy += (ptr.y - f.y) * 0.9 * dt;
				}
				f.vx += (hash(i, Math.floor(t * 2)) - 0.5) * 20 * dt;
				f.vy += (hash(i + 50, Math.floor(t * 2)) - 0.5) * 20 * dt;
				f.vx *= 0.96;
				f.vy *= 0.96;
				f.x = (f.x + f.vx * dt + SW) % SW;
				f.y = Math.max(SH * 0.3, Math.min(SH - 2, f.y + f.vy * dt));
				if (hash(i, Math.floor(t * 3)) < 0.25) return;
				sp(f.x, f.y, [255, 222, 130]);
				for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sp(f.x + a, f.y + b, mix([255, 196, 90], SKY.night[1], 0.55));
			});

		// cursor trail
		sparks = sparks.filter((s) => (s.life -= dt * 1.8) > 0);
		for (const s of sparks) {
			s.y -= 6 * dt;
			if (s.life > 0.3 || Math.floor(t * 20) % 2) sp(s.x, s.y, dark ? [255, 200, 110] : [255, 255, 255]);
		}

		// kite: the string runs to my hand on the roof, or off the bottom right
		let ox = SW + 4;
		let oy = SH + 4;
		const hand = world.cityHome ? cityPoint(HAND[0], HAND[1], HAND[2]) : null;
		if (hand) {
			ox = hand.x / SC;
			oy = hand.y / SC;
		}
		if (!kite.placed) {
			// On phones keep the kite and its string near the right edge, off the text.
			kite.ax = hand ? Math.max(14, ox - 28) : SW * (innerWidth < 720 ? 0.84 : 0.5);
			kite.ay = hand ? Math.max(12, oy - 50) : SH * 0.16;
		}
		const tx = kite.drag ? ptr.x : kite.ax + Math.sin(t * 0.9) * 4;
		const ty = kite.drag ? ptr.y : kite.ay + Math.cos(t * 1.3) * 2.5;
		if (!kite.x && !kite.y) {
			kite.x = tx;
			kite.y = ty;
		}
		kite.x += (tx - kite.x) * Math.min(1, (dt || 1) * 5);
		kite.y += (ty - kite.y) * Math.min(1, (dt || 1) * 5);
		const kx = kite.x;
		const ky = kite.y;
		const cx2 = (kx + ox) / 2;
		const cy2 = (ky + oy) / 2 + 22;
		const sc: RGB = dark ? [150, 150, 195] : [92, 100, 132];
		const n = Math.ceil(Math.hypot(ox - kx, oy - ky) * 1.3);
		for (let i = 0; i <= n; i++) {
			const u = i / n;
			const a = (1 - u) * (1 - u);
			const b = 2 * u * (1 - u);
			const c = u * u;
			sp(a * kx + b * cx2 + c * ox, a * (ky + 7) + b * cy2 + c * oy, sc);
		}
		for (let k = 1; k <= 14; k++) sp(kx + Math.sin(t * 6 - k * 0.6) * k * 0.25, ky + 7 + k, Math.floor(k / 2) % 2 ? [245, 245, 245] : [214, 40, 52]);
		for (let dy = -7; dy <= 7; dy++) {
			const hw = Math.round(6 - (Math.abs(dy) * 6) / 7);
			for (let dx = -hw; dx <= hw; dx++) {
				const edge = Math.abs(dx) === hw || Math.abs(dy) === 7;
				const spar = dx === 0 || dy === 0;
				sp(kx + dx, ky + dy, edge ? [40, 30, 40] : spar ? [120, 82, 52] : dy < 0 ? [214, 40, 52] : [245, 245, 245]);
			}
		}
		sg.putImageData(simg, 0, 0);
	}

	document.addEventListener("pointermove", (e) => {
		ptr.x = e.clientX / SC;
		ptr.y = e.clientY / SC;
		ptr.sky = isSky(e.target);
		if (kite.drag) return;
		if (ptr.sky && !reduceMotion && Math.random() < 0.6) sparks.push({ x: ptr.x + (Math.random() - 0.5) * 3, y: ptr.y + (Math.random() - 0.5) * 3, life: 1 });
		document.body.style.cursor = ptr.sky && nearKite() ? "grab" : "";
	});
	document.addEventListener("pointerdown", (e) => {
		ptr.x = e.clientX / SC;
		ptr.y = e.clientY / SC;
		if (isSky(e.target) && nearKite()) {
			kite.drag = true;
			document.body.style.cursor = "grabbing";
			e.preventDefault();
		}
	});
	document.addEventListener("pointerup", () => {
		if (!kite.drag) return;
		kite.drag = false;
		kite.ax = kite.x;
		kite.ay = kite.y;
		kite.placed = true;
		document.body.style.cursor = "";
		if (reduceMotion) frame(performance.now());
	});
	document.addEventListener("click", (e) => {
		if (!isSky(e.target) || nearKite()) return;
		const px = e.clientX / SC;
		const py = e.clientY / SC;
		const c = clouds.find((c) => inCloud(c, px, py));
		if (c) c.rain = 3;
		else if (isDark()) meteors.push({ x: px, y: py, vx: -70 - Math.random() * 40, vy: 38 + Math.random() * 20, life: 1.4 });
		else
			for (let k = 0; k < 5; k++)
				birds.push({ x: px - k * 5, y: py + Math.abs(k - 2) * 3, vx: 30 + Math.random() * 8, vy: -9 - Math.random() * 6, ph: Math.random() * 2 });
	});
	size();
	addEventListener("resize", () => {
		size();
		frame(performance.now());
	});
	return { frame };
}
