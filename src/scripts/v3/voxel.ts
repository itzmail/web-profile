import { BAYER, type RGB } from "./palette";

/**
 * Tiny software voxel renderer for a long, shallow diorama.
 * World axes: x runs along the room, y toward the viewer (0 = back wall), z up.
 * Projection: screen x = x - y/2, screen y = y/2 - z, so a box shows its top, front (+y) and right (+x) faces.
 */

/** Per-pixel face shader: (u, v) along the face, (um, vm) its size; null leaves the pixel to whatever is behind. */
export type Shader = (u: number, v: number, um: number, vm: number) => RGB | null;
export type Face = RGB | Shader;

export interface Box {
	x: number;
	y: number;
	z: number;
	w: number;
	d: number;
	h: number;
	/** Base color for every face; t (top), f (front), s (side) override per face. */
	c: Face;
	t?: Face;
	f?: Face;
	s?: Face;
	/** Click target id, 0 for none. */
	id?: number;
	/** Glowing surfaces ignore the room's lighting. */
	emit?: boolean;
	/** Darken the box's edges. */
	line?: boolean;
}

export interface Light {
	x: number;
	y: number;
	z: number;
	r: number;
	c: RGB;
}

export interface Lighting {
	amb: number;
	lights: Light[];
}

export interface Renderer {
	W: number;
	H: number;
	/** Start a frame from scratch. */
	clear: (l: Lighting) => void;
	/** Save the current frame as the static background. */
	snapshot: () => void;
	/** Start a frame from the saved background. */
	restore: (l: Lighting) => void;
	box: (b: Box) => void;
	/** Paint a screen-space pixel on top of everything (particles, glyphs). */
	pixel: (x: number, y: number, c: RGB) => void;
	project: (x: number, y: number, z: number) => [number, number];
	present: (hover: number, hi: RGB) => void;
	idAt: (x: number, y: number) => number;
}

const pack = (r: number, g: number, b: number) =>
	(0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)) >>> 0;

export function createRenderer(canvas: HTMLCanvasElement, OX: number, OY: number): Renderer | null {
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	const g: CanvasRenderingContext2D = ctx;
	const W = canvas.width;
	const H = canvas.height;
	const img = g.createImageData(W, H);
	const buf = new Uint32Array(img.data.buffer);
	const depth = new Float32Array(W * H);
	const ids = new Uint8Array(W * H);
	const baseBuf = new Uint32Array(W * H);
	const baseDepth = new Float32Array(W * H);
	const baseIds = new Uint8Array(W * H);
	let lit: Lighting = { amb: 1, lights: [] };

	function plot(X: number, Y: number, Z: number, c: RGB, id: number, emit: boolean): void {
		const sx = Math.round(OX + X - Y / 2);
		const sy = Math.round(OY + Y / 2 - Z);
		if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
		const i = sy * W + sx;
		const d = X / 2 + Y + Z / 2;
		if (d < depth[i] - 0.01) return;
		depth[i] = d;
		ids[i] = id;
		let [r, gg, b] = c;
		if (!emit && (lit.amb !== 1 || lit.lights.length)) {
			r *= lit.amb;
			gg *= lit.amb;
			b *= lit.amb;
			for (const L of lit.lights) {
				const f = 1 - Math.hypot(X - L.x, Y - L.y, Z - L.z) / L.r;
				if (f <= 0) continue;
				// Ordered dithering keeps the falloff in crisp pixel bands.
				const q = Math.max(0, Math.floor(f * 4 + BAYER[(sy & 3) * 4 + (sx & 3)] - 0.5) / 4) * 0.6;
				r += c[0] * L.c[0] / 255 * q;
				gg += c[1] * L.c[1] / 255 * q;
				b += c[2] * L.c[2] / 255 * q;
			}
		}
		buf[i] = pack(r, gg, b);
	}

	function faceColor(spec: Face, k: number, u: number, v: number, um: number, vm: number, line: boolean): RGB | null {
		let c: RGB | null;
		if (typeof spec === "function") c = spec(u, v, um, vm);
		else c = [spec[0] * k, spec[1] * k, spec[2] * k];
		if (c && line && (u < 0.5 || v < 0.5 || u > um - 0.5 || v > vm - 0.5)) c = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72];
		return c;
	}

	function box(o: Box): void {
		const { x, y, z, w, d, h } = o;
		const id = o.id ?? 0;
		const emit = !!o.emit;
		const line = !!o.line;
		const F = o.f ?? o.c;
		const S = o.s ?? o.c;
		const T = o.t ?? o.c;
		const st = 0.5;
		for (let i = 0; i <= w; i += st)
			for (let k = 0; k <= h; k += st) {
				const c = faceColor(F, 1, i, k, w, h, line);
				if (c) plot(x + i, y + d, z + k, c, id, emit);
			}
		for (let j = 0; j <= d; j += st)
			for (let k = 0; k <= h; k += st) {
				const c = faceColor(S, 0.82, j, k, d, h, line);
				if (c) plot(x + w, y + j, z + k, c, id, emit);
			}
		for (let i = 0; i <= w; i += st)
			for (let j = 0; j <= d; j += st) {
				const c = faceColor(T, 1.1, i, j, w, d, line);
				if (c) plot(x + i, y + j, z + h, c, id, emit);
			}
	}

	function hl(hover: number, hi: RGB): void {
		const col = pack(...hi);
		for (let y = 1; y < H - 1; y++)
			for (let x = 1; x < W - 1; x++) {
				const i = y * W + x;
				if (ids[i] === hover && (ids[i - 1] !== hover || ids[i + 1] !== hover || ids[i - W] !== hover || ids[i + W] !== hover))
					buf[i] = col;
			}
	}

	return {
		W,
		H,
		clear(l) {
			lit = l;
			buf.fill(0);
			depth.fill(-1e9);
			ids.fill(0);
		},
		snapshot() {
			baseBuf.set(buf);
			baseDepth.set(depth);
			baseIds.set(ids);
		},
		restore(l) {
			lit = l;
			buf.set(baseBuf);
			depth.set(baseDepth);
			ids.set(baseIds);
		},
		box,
		pixel(x, y, c) {
			x = Math.round(x);
			y = Math.round(y);
			if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = pack(...c);
		},
		project: (x, y, z) => [OX + x - y / 2, OY + y / 2 - z],
		present(hover, hi) {
			if (hover) hl(hover, hi);
			g.putImageData(img, 0, 0);
		},
		idAt: (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? ids[Math.floor(y) * W + Math.floor(x)] : 0),
	};
}
