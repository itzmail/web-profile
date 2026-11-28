/** State shared by the buddy and the page. */
export const world = {
	chatOpen: false,
};

export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const darkQuery = matchMedia("(prefers-color-scheme: dark)");
export const narrowQuery = matchMedia("(max-width: 720px)");

export function isDark(): boolean {
	const t = document.documentElement.dataset.theme;
	return t ? t === "dark" : darkQuery.matches;
}
