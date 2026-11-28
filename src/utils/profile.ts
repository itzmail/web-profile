import type { ApiSettings } from "../types/index";

/** Identity fields for the page, all from /settings; empty strings when the API is down. */
export function profileOf(s: ApiSettings | null | undefined) {
	const fullName = s?.profile_name ?? "";
	const name = s?.profile_display_name || fullName;
	return {
		name,
		fullName,
		firstName: name.split(" ")[0] ?? "",
		title: s?.profile_title ?? "",
		bio: s?.profile_bio ?? "",
		email: s?.profile_email ?? "",
		site: (s?.profile_website ?? "").replace(/\/+$/, ""),
	};
}
