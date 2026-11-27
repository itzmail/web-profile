export type RGB = [number, number, number];

export interface Light {
	p: [number, number, number];
	r: number;
	c: RGB;
	s: number;
}

const DAY_HEX = {
	line: "#2a2440", hi: "#e4532c",
	wallL: "#c3cde3", wallL2: "#b9c4dc", wallR: "#d4dcec", wallR2: "#cbd4e7", wallTop: "#eef2f9", base: "#8f9abb",
	slab: "#7f6a5a", slab2: "#6a5749", slabTop: "#a38770",
	floorA: "#c49163", floorB: "#b98757", floorLine: "#94683f", patch: "#ffe9b8",
	frame: "#f4f6fb", skyTop: "#7fb6ef", skyMid: "#a9cff5", skyLow: "#d7e9fb", city: "#8d9cc2", city2: "#a6b3d4", lit: "#dbe6f7",
	monas: "#f3f1ea", gold: "#ffc23d", sun: "#fff4c2",
	wood: "#a86f45", woodD: "#8b5634", woodL: "#c4895c",
	mon: "#242838", screen: "#1b2034", c1: "#7ff0d0", c2: "#ff9a74", c3: "#a6b9ff", c4: "#e9e9f3", dim: "#4b5372",
	shelfBack: "#6e4a33", rack: "#2b2f45", rackL: "#3a3f5c", led: "#48ef93", led2: "#ffb347",
	hood: "#3157f0", hair: "#2a2238", skin: "#f1c09a", phones: "#e4532c",
	chair: "#3a3e55", rug: "#b9465f", rugB: "#7d2e44", rugC: "#e7a24a",
	pot: "#c8643c", leaf: "#3f9c5a", leaf2: "#2f7a45", cat: "#e8923a", cat2: "#c56f24",
	wb: "#fbfcff", wbF: "#9aa3bf", ink1: "#2f55e8", ink2: "#e4532c", ink3: "#2a2440",
	cert: "#fff8e6", certF: "#c9a24a", seal: "#d9443a", clock: "#fbfcff", clockF: "#2a2440",
	lamp: "#ffb347", steam: "#ffffff",
	glass: "#e3edfa", glassLit: "#e3edfa", road: "#59607c", grass: "#7cbf7a", homeLit: "#ffd27a",
};

export type ColorKey = keyof typeof DAY_HEX;

const NIGHT_HEX: Record<ColorKey, string> = {
	line: "#0b0b18", hi: "#ffb347",
	wallL: "#3a3f6b", wallL2: "#363b65", wallR: "#444a7a", wallR2: "#3f4573", wallTop: "#5b6197", base: "#262a4a",
	slab: "#3b2f3a", slab2: "#2f2530", slabTop: "#57465a",
	floorA: "#6e4f45", floorB: "#654840", floorLine: "#4a3430", patch: "#8ea3e0",
	frame: "#5b6197", skyTop: "#0b0e26", skyMid: "#1b1d4a", skyLow: "#3a2f63", city: "#151834", city2: "#20244a", lit: "#ffd27a",
	monas: "#cfd0e6", gold: "#ffc23d", sun: "#f3f0d8",
	wood: "#a86f45", woodD: "#8b5634", woodL: "#c4895c",
	mon: "#1c1f2e", screen: "#0d1222", c1: "#6ee7c8", c2: "#ff8f6b", c3: "#9db4ff", c4: "#e6e6f0", dim: "#3a4262",
	shelfBack: "#4a3022", rack: "#1f2236", rackL: "#2e3250", led: "#4dff9a", led2: "#ffb347",
	hood: "#3a5cff", hair: "#2a2238", skin: "#f1c09a", phones: "#ff6a3d",
	chair: "#2c2f45", rug: "#a5435a", rugB: "#6e2638", rugC: "#e09a45",
	pot: "#c2643f", leaf: "#3f9c5a", leaf2: "#2f7a45", cat: "#e8923a", cat2: "#c56f24",
	wb: "#e9ecf7", wbF: "#7c84a8", ink1: "#2f55e8", ink2: "#e4532c", ink3: "#2a2440",
	cert: "#f3ead2", certF: "#c9a24a", seal: "#d9443a", clock: "#e9ecf7", clockF: "#1b1d33",
	lamp: "#ffc46b", steam: "#c9cde6",
	glass: "#1a1d3a", glassLit: "#ffd27a", road: "#1a1c30", grass: "#24402f", homeLit: "#ffb347",
};

export type Palette = Record<ColorKey, RGB> & {
	dark: boolean;
	/** Ambient multiplier applied before point lights. */
	amb: number;
	lights: Light[];
	/** Building base colors for the footer city. */
	bld: RGB[];
};

export const hex = (h: string): RGB => [
	parseInt(h.slice(1, 3), 16),
	parseInt(h.slice(3, 5), 16),
	parseInt(h.slice(5, 7), 16),
];

function build(src: Record<ColorKey, string>, rest: Omit<Palette, ColorKey | "bld"> & { bld: string[] }): Palette {
	const colors = Object.fromEntries(Object.entries(src).map(([k, v]) => [k, hex(v)])) as Record<ColorKey, RGB>;
	return { ...colors, ...rest, bld: rest.bld.map(hex) };
}

export const DAY = build(DAY_HEX, {
	dark: false,
	amb: 1,
	lights: [{ p: [2, 36, 50], r: 90, c: [255, 240, 205], s: 0.28 }],
	bld: ["#b8c2dc", "#c9b8d6", "#a9bfd8", "#d3c4b5"],
});

export const NIGHT = build(NIGHT_HEX, {
	dark: true,
	amb: 0.58,
	lights: [
		{ p: [57, 16, 45], r: 70, c: [255, 186, 104], s: 0.75 },
		{ p: [76, 16, 46], r: 38, c: [110, 190, 255], s: 0.45 },
	],
	bld: ["#232850", "#2b2752", "#1f2a4f", "#2e2a48"],
});

/** 4x4 ordered-dither thresholds in (0, 1). */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** Deterministic pseudo-random in [0, 1) so the art is stable between frames. */
export const hash = (a: number, b = 0): number => {
	const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return s - Math.floor(s);
};

export const mix = (a: RGB, b: RGB, t: number): RGB => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t,
];

export const mul = (a: RGB, f: number): RGB => [a[0] * f, a[1] * f, a[2] * f];
