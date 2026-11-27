import { DAY, NIGHT, type Palette } from "./palette";

/** State shared by the room, the city, the sky and the buddy. */
export const world = {
	/** The pixel me left the room (hero out of view or chat open). */
	roomAway: false,
	/** The pixel me is on the roof of the footer city. */
	cityHome: false,
	chatOpen: false,
};

export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const darkQuery = matchMedia("(prefers-color-scheme: dark)");
export const narrowQuery = matchMedia("(max-width: 720px)");

export function isDark(): boolean {
	const t = document.documentElement.dataset.theme;
	return t ? t === "dark" : darkQuery.matches;
}

export const palette = (): Palette => (isDark() ? NIGHT : DAY);

/** Wall-clock time in WIB (Asia/Jakarta, also Yogyakarta). */
export const localTime = (): string =>
	new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });

// Footer city canvas geometry (see scenes.ts drawCity).
const CITY_W = 320;
const CITY_H = 160;
export const CITY_ORIGIN = { x: 112, y: 90 };
/** Raised hand of the rooftop me, in city world units. */
export const HAND: [number, number, number] = [63.5, 11.5, 90];

/** Convert a city world point to viewport pixels, or null when the city is not on the page. */
export function cityPoint(X: number, Y: number, Z: number): { x: number; y: number } | null {
	const el = document.getElementById("city");
	if (!el) return null;
	const r = el.getBoundingClientRect();
	return {
		x: r.left + ((CITY_ORIGIN.x + X - Y) * r.width) / CITY_W,
		y: r.top + ((CITY_ORIGIN.y + (X + Y) / 2 - Z) * r.height) / CITY_H,
	};
}
