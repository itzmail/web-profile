export type ProfileVersion = "v1" | "v2" | "v3";

const DEFAULT_VERSION: ProfileVersion = "v2";

// Module-level cache: lives for the isolate, so the KV lookup is paid at most once per minute.
// Flipping ACTIVE_PROFILE_VERSION in KV takes effect within VERSION_CACHE_TTL_MS.
const VERSION_CACHE_TTL_MS = 60_000;
const versionCache: { value?: ProfileVersion; expiresAt: number } = { expiresAt: 0 };

interface VersionEnv {
	SESSION?: KVNamespace;
	PROFILE_VERSION?: string;
}

/** Accepts "1", "v1", "2", "v2", "3", "v3"; anything else is null. */
export function parseProfileVersion(raw: string | null | undefined): ProfileVersion | null {
	if (!raw) return null;
	const v = raw.startsWith("v") ? raw : `v${raw}`;
	return v === "v1" || v === "v2" || v === "v3" ? v : null;
}

/**
 * Resolution order: ?v= query param → KV ACTIVE_PROFILE_VERSION → PROFILE_VERSION var → v2.
 */
export async function resolveProfileVersion(url: URL, env: VersionEnv | undefined): Promise<ProfileVersion> {
	const fromQuery = parseProfileVersion(url.searchParams.get("v"));
	if (fromQuery) return fromQuery;

	if (versionCache.value && versionCache.expiresAt > Date.now()) return versionCache.value;

	let resolved: ProfileVersion = parseProfileVersion(env?.PROFILE_VERSION) ?? DEFAULT_VERSION;
	try {
		const fromKv = parseProfileVersion(await env?.SESSION?.get("ACTIVE_PROFILE_VERSION"));
		if (fromKv) resolved = fromKv;
	} catch {
		// KV unavailable: keep the var/default value.
	}

	versionCache.value = resolved;
	versionCache.expiresAt = Date.now() + VERSION_CACHE_TTL_MS;
	return resolved;
}
