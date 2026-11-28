/**
 * Smaller screenshots through Cloudflare Image Transformations on the assets domain.
 * Until Transformations is switched on for the zone, /cdn-cgi/image/ answers 404, so we
 * probe once per isolate and fall back to the original URL; flipping the toggle needs no deploy.
 */

const ASSETS = "https://assets.itsmail.dev/";
const RECHECK_MS = 10 * 60 * 1000;

let ready = false;
let checkedAt = 0;

function transformed(src: string, width: number): string {
	return `${ASSETS}cdn-cgi/image/width=${width},fit=scale-down,format=auto,quality=80/${src.slice(ASSETS.length)}`;
}

/**
 * Returns a function that maps an image URL to a resized one when the zone supports it.
 * `probe` is any asset URL to test against; non-asset URLs always pass through unchanged.
 */
export async function imageResizer(probe?: string): Promise<(src: string, width: number) => string> {
	if (!ready && probe?.startsWith(ASSETS) && Date.now() - checkedAt > RECHECK_MS) {
		checkedAt = Date.now();
		try {
			const res = await fetch(transformed(probe, 16), { method: "HEAD", signal: AbortSignal.timeout(800) });
			ready = res.ok;
		} catch {
			ready = false;
		}
	}
	return (src, width) => (ready && src.startsWith(ASSETS) ? transformed(src, width) : src);
}

/**
 * v3 article pass over rendered Markdown: shrink and lazy-load asset images, and swap
 * YouTube iframes for a click-to-play thumbnail so the player only loads when wanted.
 */
export function lightenArticle(html: string, sized: (src: string, width: number) => string): string {
	return html
		.replace(/<img\b[^>]*>/gi, (tag) => {
			const t = tag.replace(/\ssrc="([^"]+)"/i, (_m, src: string) => ` src="${sized(src, 1200)}"`);
			return /\sloading=/i.test(t) ? t : t.replace(/<img\b/i, '<img loading="lazy"');
		})
		.replace(
			/<iframe src="https:\/\/www\.youtube\.com\/embed\/([\w-]+)"[^>]*><\/iframe>/g,
			(_m, id: string) =>
				`<button type="button" class="yt-facade" data-yt="${id}" aria-label="Play video"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy" decoding="async"><span aria-hidden="true">▶</span></button>`
		);
}
