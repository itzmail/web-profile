import { BAYER, mul, type Palette, type RGB } from "./palette";

/** Per-pixel face shader: (u, v) along the face, (um, vm) its size. */
export type Shader = (u: number, v: number, um: number, vm: number) => RGB;
export type Face = RGB | Shader;

export interface BoxSpec {
	x: number;
	y: number;
	z: number;
	w: number;
	d: number;
	h: number;
	/** Base color for every face; t/l/r override per face. */
	c?: Face;
	t?: Face;
	l?: Face;
	r?: Face;
	id?: number;
	/** Edge color, or false for no outline. Defaults to the palette line color. */
	line?: RGB | false;
	step?: number;
}

/** Mutable shading flags a shader may set for the pixel it returns. */
export interface ShadeState {
	id: number;
	emit: boolean;
}

export type BoxFn = (o: BoxSpec) => void;
export type PlotFn = (X: number, Y: number, Z: number, c: RGB, id: number, emit: boolean) => void;
export type DrawFn = (box: BoxFn, plot: PlotFn, S: ShadeState, t: number, p: Palette) => void;

export interface Renderer {
	frame: (time: number, p: Palette, draw: DrawFn, hover: number) => void;
	idAt: (x: number, y: number) => number;
	W: number;
	H: number;
}

/**
 * Tiny isometric voxel renderer. World axes: x and y on the floor, z up.
 * The viewer looks along (-1,-1,-1), so depth = x+y+z.
 */
export function renderer(canvas: HTMLCanvasElement, OX: number, OY: number): Renderer {
	const W = canvas.width;
	const H = canvas.height;
	const ctx = canvas.getContext("2d")!;
	const img = ctx.createImageData(W, H);
	const buf = new Uint32Array(img.data.buffer);
	const depth = new Float32Array(W * H);
	const ids = new Uint8Array(W * H);
	const S: ShadeState = { id: 0, emit: false };
	let pal: Palette;

	const plot: PlotFn = (X, Y, Z, c, id, emit) => {
		const sx = Math.round(OX + X - Y);
		const sy = Math.round(OY + (X + Y) / 2 - Z);
		if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
		const i = sy * W + sx;
		const d = X + Y + Z;
		if (d < depth[i] - 0.01) return;
		depth[i] = d;
		ids[i] = id;
		let r = c[0];
		let g = c[1];
		let b = c[2];
		if (!emit) {
			r *= pal.amb;
			g *= pal.amb;
			b *= pal.amb;
			for (const L of pal.lights) {
				const dx = X - L.p[0];
				const dy = Y - L.p[1];
				const dz = Z - L.p[2];
				const f = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / L.r;
				if (f <= 0) continue;
				// Ordered dithering keeps the falloff in crisp pixel bands.
				const q = Math.floor(f * 4 + BAYER[(sy & 3) * 4 + (sx & 3)]) / 4;
				r += L.c[0] * L.s * q * 0.55;
				g += L.c[1] * L.s * q * 0.55;
				b += L.c[2] * L.s * q * 0.55;
			}
		}
		buf[i] = 0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r);
	};

	function faceColor(spec: Face, k: "t" | "l" | "r", u: number, v: number, um: number, vm: number, line: RGB | null): RGB {
		S.emit = false;
		const c = typeof spec === "function" ? spec(u, v, um, vm) : k === "t" ? mul(spec, 1.12) : k === "r" ? mul(spec, 0.8) : spec;
		if (line && (u === 0 || v === 0 || u === um || v === vm)) {
			S.emit = false;
			return line;
		}
		return c;
	}

	const box: BoxFn = (o) => {
		const { x, y, z, w, d, h } = o;
		const id = o.id ?? 0;
		const line = o.line === false ? null : o.line ?? pal.line;
		const fallback = o.c ?? pal.line;
		const T = o.t ?? fallback;
		const Lf = o.l ?? fallback;
		const R = o.r ?? fallback;
		const st = o.step ?? 0.5;
		for (let i = 0; i <= w; i += st)
			for (let k = 0; k <= h; k += st) {
				// face y = y+d
				S.id = id;
				const c = faceColor(Lf, "l", i, k, w, h, line);
				plot(x + i, y + d, z + k, c, S.id, S.emit);
			}
		for (let j = 0; j <= d; j += st)
			for (let k = 0; k <= h; k += st) {
				// face x = x+w
				S.id = id;
				const c = faceColor(R, "r", j, k, d, h, line);
				plot(x + w, y + j, z + k, c, S.id, S.emit);
			}
		for (let i = 0; i <= w; i += st)
			for (let j = 0; j <= d; j += st) {
				// top
				S.id = id;
				const c = faceColor(T, "t", i, j, w, d, line);
				plot(x + i, y + j, z + h, c, S.id, S.emit);
			}
	};

	function frame(time: number, p: Palette, draw: DrawFn, hover: number): void {
		pal = p;
		buf.fill(0);
		depth.fill(-1e9);
		ids.fill(0);
		draw(box, plot, S, time, p);
		if (hover) {
			// Outline the hovered object.
			const hc = p.hi;
			const col = 0xff000000 | (hc[2] << 16) | (hc[1] << 8) | hc[0];
			for (let y = 1; y < H - 1; y++)
				for (let x = 1; x < W - 1; x++) {
					const i = y * W + x;
					if (ids[i] === hover && (ids[i - 1] !== hover || ids[i + 1] !== hover || ids[i - W] !== hover || ids[i + W] !== hover))
						buf[i] = col;
				}
		}
		ctx.putImageData(img, 0, 0);
	}

	return { frame, idAt: (x, y) => ids[y * W + x], W, H };
}
