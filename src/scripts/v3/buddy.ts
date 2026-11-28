import { sendLead, streamChat, type ChatTurn } from "./chat";
import { isDark, narrowQuery, world } from "./world";
import { AVATAR, AVATAR_PAL as AC } from "./sprites";

/** The pixel me as a profile-picture button: always in the corner, answers questions. */


type Lang = "en" | "id";
type Line = string | string[];

// Varied lines in the visitor's language; replies follow the language of each question.
const COPY = {
	en: {
		hello: ["Hi, I'm mini-me. Click me if you want to ask something.", "Psst. Questions about my work? I'm right here."],
		working: "Looking it up...",
		pending: ["Opening my laptop", "Checking my notes", "Digging through my projects"],
		polite: "One sec, I'm still looking it up.",
		polite2: "Almost there, promise.",
		angry: "Hey! Let me finish first!",
		idle: "Still there? Take your time.",
		dark: "Lights off. Prime coding hours.",
		light: "Morning already? Okay.",
		greet: "Hi! I'm {name}, well, the pixel version. Ask me about my projects, my stack, or whether I'm free for work.",
		limited: "Lots of questions today. Give me a minute and try again?",
		error: "My laptop just froze. Try again in a bit, or scroll down to my projects and notes.",
		contactAsk: "That one I'd rather answer myself, properly. Leave your name and email and I'll reply within a day.",
		name: "Your name",
		email: "Email",
		send: "Send",
		sending: "Sending...",
		sent: "Got it. I'll get back to you by email soon.",
		failed: "That didn't go through. Try once more?",
		invalid: "Need a name and a valid email.",
		placeholder: "Ask about my work, stack or availability",
		chips: ["What have you built?", "Are you available?", "What's your stack?"],
	},
	id: {
		hello: ["Hai, aku mini-me. Klik aku kalau mau tanya-tanya.", "Psst, mau tanya soal kerjaanku? Aku di sini."],
		working: "Lagi nyari dulu...",
		pending: ["Buka laptop dulu", "Cek catatan dulu", "Lagi bongkar project lama"],
		polite: "Sebentar ya, lagi aku cariin.",
		polite2: "Dikit lagi kok, sabar ya.",
		angry: "Tunggu bentar dong!",
		idle: "Masih di sini? Santai aja.",
		dark: "Lampu mati. Waktunya ngoding.",
		light: "Udah pagi aja nih.",
		greet: "Hai! Aku {name}, versi pixel-nya. Tanya aja soal project, stack, atau apakah aku lagi open buat kerja.",
		limited: "Hari ini banyak yang nanya. Tunggu semenit terus coba lagi ya?",
		error: "Laptopku nge-hang. Coba lagi bentar lagi, atau scroll ke project dan catatanku dulu.",
		contactAsk: "Yang ini mending aku jawab langsung. Tinggalin nama sama email ya, nanti aku balas dalam sehari.",
		name: "Nama kamu",
		email: "Email",
		send: "Kirim",
		sending: "Mengirim...",
		sent: "Sip, udah masuk. Nanti aku balas lewat email ya.",
		failed: "Gagal kirim. Coba sekali lagi?",
		invalid: "Isi nama dan email yang valid ya.",
		placeholder: "Tanya soal project, stack, atau kerja bareng",
		chips: ["Kamu pernah bikin apa aja?", "Lagi open kerja nggak?", "Stack kamu apa?"],
	},
} satisfies Record<Lang, Record<string, Line>>;

type Copy = (typeof COPY)["en"];
type State = "idle" | "laptop" | "talk" | "angry";

const LANG: Lang = (navigator.language || "en").toLowerCase().startsWith("id") ? "id" : "en";
const isIndo = (s: string) =>
	/\b(apa|kamu|gimana|bagaimana|bisa|siapa|yang|ada|nggak|gak|aja|dong|sih|kerja|udah|sudah|lagi|mau|boleh)\b/i.test(s);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const lastPick = new Map<readonly string[], string>();
function pickLine(line: Line): string {
	if (!Array.isArray(line)) return line;
	let s: string;
	do s = line[Math.floor(Math.random() * line.length)];
	while (line.length > 1 && s === lastPick.get(line));
	lastPick.set(line, s);
	return s;
}

const buddy = {
	state: "idle" as State,
	clicks: 0,
	lastClick: 0,
	angryUntil: 0,
	busy: false,
	lang: LANG,
};
const C = (): Copy => COPY[buddy.lang];

let bubbleTimer = 0;
const history: ChatTurn[] = [];

let btn: HTMLButtonElement;
let bctx: CanvasRenderingContext2D;
let bubble: HTMLElement;
let chat: HTMLElement;
let log: HTMLElement;
let input: HTMLInputElement;

function avatarRows(t: number): string[] {
	const r = AVATAR.slice();
	const st = buddy.state;
	const tick = Math.floor(t * 6);
	if (st === "laptop") {
		// Reading: eyes drift left and right behind the glasses.
		r[8] = tick % 4 < 2 ? ".sSGSESSGGGGSESSGSs." : ".sSGSSSEGGGGSSSEGSs.";
	} else if (st !== "angry" && Math.floor(t * 10) % 37 === 0) r[8] = ".sSGSSsSGGGGSsSSGSs."; // blink
	if (st === "talk" && tick % 2) {
		r[12] = "..sSSSSSMMMMSSSSSs..";
		r[13] = "...sSSSSMMMMSSSSs...";
	} else if (st === "angry") {
		r[6] = "..HSSGGSSSSGGSSSSH.."; // frown
		r[11] = "..SAASSSSSSSSSSAAS..";
		r[12] = "..sSSSSSSMMSSSSSSs..";
	}
	return r;
}

/** Repaint the portrait; called about 10 times a second. */
export function renderBuddy(now: number): void {
	const t = now / 1000;
	if (buddy.state === "angry" && now > buddy.angryUntil) buddy.state = buddy.busy ? "laptop" : "idle";
	bctx.clearRect(0, 0, 24, 24);
	avatarRows(t).forEach((row, y) =>
		[...row].forEach((ch, x) => {
			if (ch === ".") return;
			bctx.fillStyle = AC[ch];
			bctx.fillRect(x + 2, y + 4, 1, 1);
		})
	);
	btn.classList.toggle("busy", buddy.busy);
}

/** Keep the speech bubble just above the button. */
function placeBubble(): void {
	if (bubble.hidden) return;
	const a = btn.getBoundingClientRect();
	const bw = bubble.offsetWidth;
	const bh = bubble.offsetHeight;
	const left = Math.max(8, Math.min(innerWidth - bw - 8, a.right - bw));
	const top = Math.max(8, a.top - bh - 12);
	bubble.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function say(text: string, ms = 3000, angry = false): void {
	clearTimeout(bubbleTimer);
	bubble.textContent = text;
	bubble.classList.toggle("angry", angry);
	bubble.hidden = false;
	placeBubble();
	bubbleTimer = window.setTimeout(() => {
		if (buddy.busy) say(C().working, 1e9);
		else bubble.hidden = true;
	}, ms);
}

function syncBuddy(): void {
	// On phones the chat is a bottom sheet that covers the corner, so the button steps aside.
	btn.classList.toggle("tucked", world.chatOpen && narrowQuery.matches);
	if (world.chatOpen) bubble.hidden = true;
}

/** Called after the theme flips. */
export function reactToTheme(): void {
	if (!world.chatOpen) say(isDark() ? C().dark : C().light, 2600);
}

function addMsg(text: string, cls: string): HTMLElement {
	const p = document.createElement("p");
	p.className = `msg ${cls}`;
	p.textContent = text;
	log.appendChild(p);
	log.scrollTop = log.scrollHeight;
	return p;
}

export function openChat(): void {
	world.chatOpen = true;
	chat.hidden = false;
	syncBuddy();
	if (!log.children.length) addMsg(COPY[LANG].greet.replace("{name}", btn.dataset.name || "me"), "bot");
	input.focus();
}

function closeChat(): void {
	world.chatOpen = false;
	chat.hidden = true;
	syncBuddy();
	btn.focus();
}

function leadForm(question: string): void {
	const copy = C();
	const form = document.createElement("form");
	form.className = "lead";
	form.innerHTML =
		`<input name="name" autocomplete="name" maxlength="100" required>` +
		`<input name="email" type="email" autocomplete="email" maxlength="200" required>` +
		`<button type="submit"></button><p class="lead-err" hidden></p>`;
	const [nameEl, emailEl] = form.querySelectorAll("input");
	const submit = form.querySelector("button")!;
	const err = form.querySelector<HTMLElement>(".lead-err")!;
	nameEl.placeholder = copy.name;
	emailEl.placeholder = copy.email;
	submit.textContent = copy.send;
	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		const name = nameEl.value.trim();
		const email = emailEl.value.trim();
		if (!name || !EMAIL_PATTERN.test(email)) {
			err.textContent = copy.invalid;
			err.hidden = false;
			return;
		}
		submit.disabled = true;
		submit.textContent = copy.sending;
		if (await sendLead(name, email, question)) {
			form.replaceWith(addMsg(copy.sent, "bot"));
		} else {
			err.textContent = copy.failed;
			err.hidden = false;
			submit.disabled = false;
			submit.textContent = copy.send;
		}
	});
	log.appendChild(form);
	log.scrollTop = log.scrollHeight;
}

async function ask(q: string): Promise<void> {
	q = q.trim();
	if (buddy.busy || !q) return;
	addMsg(q, "me");
	buddy.lang = isIndo(q) ? "id" : "en";
	buddy.busy = true;
	buddy.state = "laptop";
	buddy.clicks = 0;
	say(C().working, 1e9);
	const pending = addMsg(pickLine(C().pending), "bot pending");
	let answerEl: HTMLElement | null = null;

	const result = await streamChat([...history, { role: "user", content: q }], (full) => {
		if (!answerEl) {
			// First words in: he closes the laptop and starts talking.
			pending.remove();
			answerEl = addMsg("", "bot");
			// Let an angry outburst finish before he starts talking.
			if (buddy.state !== "angry") {
				buddy.state = "talk";
				clearTimeout(bubbleTimer);
				bubble.hidden = true;
			}
		}
		answerEl.textContent = full;
		log.scrollTop = log.scrollHeight;
	});

	pending.remove();
	if (result.kind === "answer") {
		history.push({ role: "user", content: q }, { role: "assistant", content: result.text });
	} else if (result.kind === "contact") {
		addMsg(C().contactAsk, "bot");
		leadForm(q);
	} else {
		if (!answerEl) addMsg(result.kind === "limited" ? C().limited : C().error, "bot");
	}
	buddy.busy = false;
	// The state may have flipped to "angry" while awaiting; TS cannot see that.
	if ((buddy.state as State) !== "angry") {
		buddy.state = "idle";
		clearTimeout(bubbleTimer);
		bubble.hidden = true;
	}
}

function onBuddyClick(): void {
	const now = performance.now();
	if (!buddy.busy) return world.chatOpen ? closeChat() : openChat();
	// Clicking while he works: polite at first, grumpy on the third click in a row.
	buddy.clicks = now - buddy.lastClick < 1500 ? buddy.clicks + 1 : 1;
	buddy.lastClick = now;
	if (buddy.clicks >= 3) {
		buddy.state = "angry";
		buddy.angryUntil = now + 2200;
		buddy.clicks = 0;
		btn.classList.remove("shake");
		void btn.offsetWidth; // restart the animation
		btn.classList.add("shake");
		say(C().angry, 2200, true);
	} else say(buddy.clicks === 2 ? C().polite2 : C().polite, 1800);
}

const typingTarget = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** One-time setup of the persisted buddy, bubble and chat elements. */
export function initBuddy(): void {
	btn = document.getElementById("buddy") as HTMLButtonElement;
	bctx = (document.getElementById("buddyC") as HTMLCanvasElement).getContext("2d")!;
	bubble = document.getElementById("bubble")!;
	chat = document.getElementById("chat")!;
	log = document.getElementById("log")!;
	input = document.getElementById("chatInput") as HTMLInputElement;
	input.placeholder = COPY[LANG].placeholder;

	btn.addEventListener("click", onBuddyClick);
	document.getElementById("chatClose")!.addEventListener("click", closeChat);
	document.getElementById("chatForm")!.addEventListener("submit", (e) => {
		e.preventDefault();
		void ask(input.value);
		input.value = "";
	});
	const sugg = document.getElementById("sugg")!;
	for (const q of COPY[LANG].chips) {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = q;
		b.addEventListener("click", () => void ask(q));
		sugg.appendChild(b);
	}

	document.addEventListener("click", (e) => {
		if (e.target instanceof Element && e.target.closest("[data-open-chat]")) {
			e.preventDefault();
			openChat();
		}
	});
	addEventListener("keydown", (e) => {
		if (e.key === "Escape" && world.chatOpen) closeChat();
		else if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typingTarget(e.target))) {
			e.preventDefault();
			if (world.chatOpen) closeChat();
			else openChat();
		}
	});

	addEventListener("resize", placeBubble, { passive: true });
	setTimeout(() => !world.chatOpen && say(pickLine(C().hello), 3600), 4000);

	let lastActive = performance.now();
	let idleSaid = false;
	const active = () => {
		lastActive = performance.now();
		idleSaid = false;
	};
	addEventListener(
		"scroll",
		active,
		{ passive: true }
	);
	addEventListener("pointermove", active, { passive: true });
	setInterval(() => {
		if (document.hidden || idleSaid || buddy.busy) return;
		if (performance.now() - lastActive > 25000 && !world.chatOpen) {
			idleSaid = true;
			say(C().idle, 3500);
		}
	}, 5000);
}
