import type { ApiProject } from "../types/index";

/** Shelf order on /projects, with the label each shelf and detail page shows. */
export const PROJECT_TYPES = [
	["production", "production"],
	["client_work", "client work"],
	["side_project", "side projects"],
	["open_source", "open source"],
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number][0];

const MOBILE_STACKS = /flutter|react native|kotlin|swift|dart/i;

/** Mobile apps get a phone frame, everything else a browser window. */
export function frameOf(stack: string[]): "phone" | "browser" {
	return stack.some((s) => MOBILE_STACKS.test(s)) ? "phone" : "browser";
}

/** Two letters for a cartridge label: "Bunda Mulia School" → "BM", "clario" → "CL". */
export function initialsOf(title: string): string {
	const words = title.trim().split(/\s+/).filter(Boolean);
	const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "").slice(0, 2);
	return s.toUpperCase();
}

/** The fields the v3 project pages use, with the API's optional bits filled in. */
export function projectOf(p: ApiProject) {
	const d = p.web_profile?.data;
	const stack = Array.isArray(d?.stack) ? d.stack : [];
	const cover = d?.cover_image || "";
	const images = [...(cover ? [cover] : []), ...(Array.isArray(d?.images) ? d.images : []).filter((i) => i && i !== cover)];
	return {
		title: p.title,
		desc: p.description ?? "",
		slug: d?.slug || p.id,
		stack,
		accent: /^#[0-9a-f]{6}$/i.test(d?.accent ?? "") ? d.accent : "",
		images,
		links: (Array.isArray(d?.links) ? d.links : []).filter((l) => /^https?:\/\//i.test(l.url)),
		content: d?.content ?? "",
		type: (d?.project_type ?? "side_project") as ProjectType,
		frame: frameOf(stack),
		demo: d?.demo_access,
	};
}
