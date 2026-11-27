export interface ChatTurn {
	role: "user" | "assistant";
	content: string;
}

export type ChatResult =
	| { kind: "answer"; text: string }
	| { kind: "contact" }
	| { kind: "limited" }
	| { kind: "error" };

/** Server trims older turns anyway; keep the request small. */
const MAX_TURNS = 6;

/** Stream an answer from /api/chat; onText receives the full text so far. */
export async function streamChat(messages: ChatTurn[], onText: (full: string) => void): Promise<ChatResult> {
	try {
		const res = await fetch("/api/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ messages: messages.slice(-MAX_TURNS), voice: "first-person" }),
		});
		if (res.status === 429) return { kind: "limited" };
		if (!res.ok || !res.body) return { kind: "error" };
		// Recruiter / business questions are routed to a human instead of the LLM.
		if (res.headers.get("X-Chat-Action") === "collect-contact") return { kind: "contact" };

		const reader = res.body.getReader();
		const decoder = new TextDecoder();
		let full = "";
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			full += decoder.decode(value, { stream: true });
			onText(full);
		}
		return full.trim() ? { kind: "answer", text: full } : { kind: "error" };
	} catch {
		return { kind: "error" };
	}
}

/** Forward a lead to Ismail (Telegram) through /api/chat/contact. */
export async function sendLead(name: string, email: string, question: string): Promise<boolean> {
	try {
		const res = await fetch("/api/chat/contact", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ name, email, question }),
		});
		return res.ok;
	} catch {
		return false;
	}
}
