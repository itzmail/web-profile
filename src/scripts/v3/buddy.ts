import { sendLead, streamChat, type ChatTurn } from "./chat";
import { cityPoint, isDark, narrowQuery, reduceMotion, world } from "./world";

/** The pixel me that follows the visitor, perches on cards and answers questions. */

// 16x21 sprite on a 20x26 canvas, scaled 4x in CSS.
const SPR = [
	"....HHHHHHHH....",
	"...HHhhhhHHHH...",
	"..HHHHHHHHHHHH..",
	"..HHSSSSSSSSHH..",
	".RHSSSSSSSSSSHR.",
	".RSSEESSSSEESSR.",
	".RSSEESSSSEESSR.",
	"..SsSSSSSSSSsS..",
	"..SSSSSMMSSSSS..",
	"...SSSSSSSSSS...",
	".....ssssss.....",
	"...JJJJJJJJJJ...",
	"..JJJJJjJJJJJJ..",
	".JJJJJJjJJJJJJJ.",
	".JjJJJJjJJJJjJ..",
	".SjJJJJjJJJJjS..",
	"..jJJJJJJJJJj...",
	"...PPPPPPPPPP...",
	"...PPPP..PPPP...",
	"...PPPP..PPPP...",
	"..BBBBB..BBBBB..",
];
const BC: Record<string, string> = {
	H: "#2a2238", h: "#55466e", S: "#f1c09a", s: "#d99c76", E: "#1b2033", M: "#a8574a", J: "#3157f0", j: "#1f3fc2",
	P: "#2a2d45", B: "#1b1d2b", R: "#e4532c", L: "#c9cfdd", l: "#6b7390", W: "#ffffff", A: "#f0604a", b: "#d9443a",
	m: "#ffb347", G: "#6ee7c8", K: "#ffc23d",
};

type Lang = "en" | "id";
type Line = string | string[];

// Varied lines in the visitor's language; replies follow the language of each question.
const COPY = {
	en: {
		hello: ["Psst. I followed you. Click me if you want to ask something.", "Hey, mind if I tag along? Click me anytime."],
		projects: ["This one took me months. Worth it.", "I'll keep coding here while you look around.", "Still fixing one last bug in this. Kidding. Mostly."],
		stats: ["Yes, I really coded that much. Coffee helped.", "Don't show these numbers to my sleep schedule."],
		writing: ["Drafting the next post. Don't peek.", "Short reads, I promise."],
		stack: ["Adding one more tool to the list...", "Roughly my favorites, in order."],
		roof: ["Up here on the roof. Good kite wind tonight.", "Best view in town, from my roof."],
		working: "Looking it up...",
		pending: ["Opening my laptop", "Checking my notes", "Digging through my projects"],
		polite: "One sec, I'm still looking it up.",
		polite2: "Almost there, promise.",
		angry: "Hey! Let me finish first!",
		idle: "Still there? Take your time.",
		dark: "Lights off. Prime coding hours.",
		light: "Morning already? Okay.",
		greet: "Hi! I'm Ismail, well, the pixel version. Ask me about my projects, my stack, or whether I'm free for work.",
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
		hello: ["Psst, aku ikut ya. Klik aku kalau mau tanya-tanya.", "Hai, aku temenin scroll-nya. Klik aku kapan aja."],
		projects: ["Yang ini ngerjainnya berbulan-bulan, tapi worth it.", "Aku ngoding di sini dulu ya, kamu lihat-lihat aja.", "Masih ada satu bug di sini. Bercanda. Kayaknya."],
		stats: ["Iya, beneran segitu ngodingnya. Berkat kopi.", "Jangan bilang-bilang jam tidurku soal angka ini."],
		writing: ["Lagi nulis draft buat post berikutnya. Jangan ngintip.", "Bacaannya pendek-pendek kok."],
		stack: ["Bentar, nambah satu tool lagi...", "Kurang lebih ini favoritku, urut."],
		roof: ["Lagi main layangan di atap. Anginnya lagi enak.", "View kota paling oke ya dari atap sini."],
		working: "Lagi nyari dulu...",
		pending: ["Buka laptop dulu", "Cek catatan dulu", "Lagi bongkar project lama"],
		polite: "Sebentar ya, lagi aku cariin.",
		polite2: "Dikit lagi kok, sabar ya.",
		angry: "Tunggu bentar dong!",
		idle: "Masih di sini? Santai aja.",
		dark: "Lampu mati. Waktunya ngoding.",
		light: "Udah pagi aja nih.",
		greet: "Hai! Aku Ismail, versi pixel-nya. Tanya aja soal project, stack, atau apakah aku lagi open buat kerja.",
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
type Section = "projects" | "stats" | "writing" | "stack";
type Pose = "stand" | "sit-laptop" | "sit-mug" | "sit-write";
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

// Where he perches: a card in the section being read, and what he does there.
const PERCH: Record<Section, [string, Pose]> = {
	projects: [".card", "sit-laptop"],
	stats: [".stat, .langs", "sit-mug"],
	writing: [".notes li", "sit-write"],
	stack: [".col", "sit-write"],
};
const isSection = (id: string): id is Section => id in PERCH;

const buddy = {
	state: "idle" as State,
	pose: "stand" as Pose,
	walking: false,
	clicks: 0,
	lastClick: 0,
	angryUntil: 0,
	busy: false,
	lang: LANG,
};
const C = (): Copy => COPY[buddy.lang];

let heroVisible = false;
let footerVisible = false;
let greeted = false;
let scrolling = false;
let curSec: Section | null = null;
let bubbleTimer = 0;
const history: ChatTurn[] = [];
const pos = { x: innerWidth - 96, y: innerHeight - 116 };

let btn: HTMLButtonElement;
let bctx: CanvasRenderingContext2D;
let bubble: HTMLElement;
let chat: HTMLElement;
let log: HTMLElement;
let input: HTMLInputElement;

const put = (row: string, x: number, ch: string) => row.slice(0, x) + ch + row.slice(x + 1);

function spriteRows(t: number): string[] {
	const r = SPR.slice();
	const st = buddy.state;
	const pose = buddy.pose;
	const tick = Math.floor(t * 6);
	const sitting = pose !== "stand" && !buddy.walking;
	if (st !== "angry" && Math.floor(t * 10) % 37 === 0) r[5] = ".RSSSSSSSSSSSSR."; // blink
	if (buddy.walking) {
		if (tick % 2) {
			r[18] = "...PPPP...PPP..."; r[19] = "..PPPP....PPP..."; r[20] = ".BBBBB....BBBB..";
		} else {
			r[18] = "...PPP...PPPP..."; r[19] = "...PPP....PPPP.."; r[20] = "..BBBB....BBBBB.";
		}
	}
	if (sitting) {
		// Legs hang over the card's edge and swing a little.
		const swing = pose === "sit-mug" && Math.floor(t * 2) % 2;
		r[17] = "..PPPPPPPPPPPP.."; r[18] = "...PPP....PPP...";
		r[19] = swing ? "....BBB..BBB...." : "...BBB....BBB..."; r[20] = "................";
	}
	const laptop = st === "laptop" || (st === "idle" && sitting && pose === "sit-laptop");
	if (st === "talk" && tick % 2) r[8] = "..SSSSMMMMSSSS..";
	if (laptop) {
		// Eyes down, lid open toward the visitor, hands typing.
		r[5] = ".RSSSSSSSSSSSSR.";
		r[12] = "...LLLLLLLLLL..."; r[13] = "...LLLLWLLLLL..."; r[14] = "...LLLLLLLLLL...";
		r[15] = tick % 2 ? "..SLLLLLLLLLL..." : "...LLLLLLLLLLS..";
		r[16] = "..llllllllllll..";
	} else if (st === "angry") {
		r[3] = "..HHESSSSSSEHH.."; r[4] = ".RHSSESSSSESSHR.";
		r[7] = "..SASSSSSSSSAS.."; r[8] = "..SSSSMMMMSSSS..";
	} else if (sitting && pose === "sit-mug") {
		if (t % 4 < 1.2) {
			r[5] = ".RSSSSSSSSSSSSR."; r[8] = "..SSSSSSmmSSSS.."; r[9] = "...SSSSSmmSSS...";
		} else r[14] = ".JjJJJJjJJJJjmm.";
	} else if (sitting && pose === "sit-write") {
		r[5] = ".RSSSSSSSSSSSSR.";
		r[15] = ".SjWWWWWWWWWjS.."; r[16] = "..jbbbbbbbbbj...";
		const n = Math.floor(t * 3) % 8;
		for (let k = 0; k < n; k++) r[15] = put(r[15], 4 + k, k % 3 === 2 ? "W" : "E");
		r[14] = put(r[14], 4 + n, "K");
	}
	return r;
}

/** Repaint the sprite; called about 10 times a second. */
export function renderBuddy(now: number): void {
	const t = now / 1000;
	const tick = Math.floor(t * 6);
	if (buddy.state === "angry" && now > buddy.angryUntil) buddy.state = buddy.busy ? "laptop" : "idle";
	const sitting = buddy.pose !== "stand" && !buddy.walking;
	const bob = reduceMotion || sitting ? 0 : buddy.walking ? tick % 2 : Math.floor(t * 1.5) % 2;
	bctx.clearRect(0, 0, 20, 26);
	spriteRows(t).forEach((row, y) =>
		[...row].forEach((ch, x) => {
			if (ch === ".") return;
			bctx.fillStyle = BC[ch];
			bctx.fillRect(x + 2, y + 4 + bob, 1, 1);
		})
	);
	if (buddy.state === "angry") {
		// steam puffs
		bctx.fillStyle = BC.W;
		const o = tick % 2;
		for (const [x, y] of [[2, 3 - o], [1, 2 - o], [17, 3 - o], [18, 2 - o]]) bctx.fillRect(x, y + bob, 1, 1);
	}
	if (buddy.state !== "angry" && buddy.pose === "sit-mug" && !buddy.walking && t % 4 >= 1.2 && tick % 3 === 0) {
		// coffee steam
		bctx.fillStyle = BC.W;
		bctx.fillRect(15 + (tick % 2), 15, 1, 1);
	}
}

function target(): { x: number; y: number; pose: Pose } {
	let corner = { x: innerWidth - 96, y: innerHeight - 116, pose: "stand" as Pose };
	if (world.chatOpen && narrowQuery.matches) {
		// Mobile: the chat is a bottom sheet, so stand on top of it.
		corner = { ...corner, y: chat.getBoundingClientRect().top - 100 };
	}
	if (world.chatOpen || buddy.busy || !curSec || narrowQuery.matches) return corner;
	const [selector, pose] = PERCH[curSec];
	let best: DOMRect | null = null;
	let bd = 1e9;
	document.querySelectorAll(`#${curSec} :is(${selector})`).forEach((el) => {
		const r = el.getBoundingClientRect();
		if (r.top < 96 || r.top > innerHeight - 150 || r.width < 120) return;
		const d = Math.abs(r.top + r.height / 2 - innerHeight * 0.5);
		if (d < bd) {
			bd = d;
			best = r;
		}
	});
	if (!best) return corner;
	const b: DOMRect = best;
	const x = curSec === "writing" ? b.right - 220 : b.left + b.width * 0.6 - 40;
	// Hips on the card's top edge.
	return { x: Math.max(8, Math.min(innerWidth - 88, x)), y: b.top - 84, pose };
}

function placeBubble(): void {
	if (bubble.hidden) return;
	const head = world.cityHome ? cityPoint(57, 12, 94) : null;
	const a = head ?? { x: pos.x + 40, y: pos.y + 6 };
	const bw = bubble.offsetWidth;
	const bh = bubble.offsetHeight;
	const left = Math.max(8, Math.min(innerWidth - bw - 8, a.x - bw + 24));
	let top = a.y - bh - 8;
	if (top < 8) top = a.y + 100;
	bubble.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

let lastStep = performance.now();
/** Move toward the current perch; called every animation frame. */
export function stepBuddy(now: number): void {
	const dt = Math.min(0.05, (now - lastStep) / 1000);
	lastStep = now;
	const tg = target();
	const dx = tg.x - pos.x;
	const dy = tg.y - pos.y;
	const d = Math.hypot(dx, dy);
	if (reduceMotion || d > innerHeight * 1.2 || !btn.classList.contains("out")) {
		pos.x = tg.x;
		pos.y = tg.y;
	} else {
		const k = Math.min(1, dt * 4.5);
		pos.x += dx * k;
		pos.y += dy * k;
	}
	buddy.walking = !reduceMotion && (d > 5 || (scrolling && tg.pose === "stand"));
	buddy.pose = d > 5 ? "stand" : tg.pose;
	if (Math.abs(dx) > 3) btn.classList.toggle("flip", dx < 0);
	btn.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`;
	placeBubble();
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
	const wasCity = world.cityHome;
	world.cityHome = footerVisible && !world.chatOpen;
	const out = world.chatOpen || (!heroVisible && !world.cityHome);
	if (out && !btn.classList.contains("out") && !greeted && !world.chatOpen) {
		greeted = true;
		setTimeout(() => !world.chatOpen && !world.cityHome && say(pickLine(C().hello), 3600), 500);
	}
	btn.classList.toggle("out", out);
	world.roomAway = world.chatOpen || !heroVisible;
	if (world.cityHome && !wasCity) say(pickLine(C().roof), 3600);
	else if (!out && !world.cityHome) bubble.hidden = true;
}

/** Called after the theme flips. */
export function reactToTheme(): void {
	if (btn.classList.contains("out") || world.cityHome) say(isDark() ? C().dark : C().light, 2600);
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
	if (!log.children.length) addMsg(COPY[LANG].greet, "bot");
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

	let walkTimer = 0;
	let lastActive = performance.now();
	let idleSaid = false;
	const active = () => {
		lastActive = performance.now();
		idleSaid = false;
	};
	addEventListener(
		"scroll",
		() => {
			scrolling = true;
			active();
			clearTimeout(walkTimer);
			walkTimer = window.setTimeout(() => (scrolling = false), 220);
		},
		{ passive: true }
	);
	addEventListener("pointermove", active, { passive: true });
	setInterval(() => {
		if (document.hidden || idleSaid || buddy.busy) return;
		if (performance.now() - lastActive > 25000 && (btn.classList.contains("out") || world.cityHome)) {
			idleSaid = true;
			say(C().idle, 3500);
		}
	}, 5000);
}

/** Per-page wiring: what is visible decides where the buddy goes. Torn down by the signal on navigation. */
export function mountBuddyPage(signal: AbortSignal): void {
	const hero = document.querySelector(".hero");
	const footer = document.getElementById("contact");
	heroVisible = !!hero;
	footerVisible = false;
	curSec = null;
	syncBuddy();

	const observers: IntersectionObserver[] = [];
	if (hero) {
		const o = new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; syncBuddy(); }, { threshold: 0.3 });
		o.observe(hero);
		observers.push(o);
	}
	if (footer) {
		const o = new IntersectionObserver(([e]) => { footerVisible = e.isIntersecting; syncBuddy(); }, { threshold: 0.3 });
		o.observe(footer);
		observers.push(o);
	}
	const so = new IntersectionObserver(
		(entries) =>
			entries.forEach((e) => {
				const id = e.target.id;
				if (!e.isIntersecting || id === curSec || !isSection(id)) return;
				curSec = id;
				if (!buddy.busy && !world.chatOpen && !heroVisible && !world.cityHome) setTimeout(() => say(pickLine(C()[id]), 3200), 700);
			}),
		{ threshold: 0.35 }
	);
	for (const id of Object.keys(PERCH)) {
		const el = document.getElementById(id);
		if (el) so.observe(el);
	}
	observers.push(so);
	signal.addEventListener("abort", () => observers.forEach((o) => o.disconnect()));
}
