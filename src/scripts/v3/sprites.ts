/** Small 2D pixel sprites for the hero: one char per pixel, "." is transparent. */
interface Sprite {
	pal: Record<string, string>;
	rows: string[];
}

// 20x20 head-and-shoulders portrait of me: the corner buddy animates it, the hero shows it still.
export const AVATAR = [
	"......HHHHHHHH......",
	"....HHHhhhHHHHHH....",
	"...HHHHHHhhHHHHHH...",
	"...HHHHHHHHHHHHHH...",
	"..HHHHHHHHHHHHHHHH..",
	"..HHSSSSSSSSSSSSHH..",
	"..HSSSSSSSSSSSSSSH..",
	"..SGGGGGGSSGGGGGGS..",
	".sSGSSESGGGGSESSGSs.",
	".sSGGGGGGSSGGGGGGSs.",
	"..SSSSSSSssSSSSSSS..",
	"..SSSSSSSSSSSSSSSS..",
	"..sSSSSSMMMMSSSSSs..",
	"...sSSSSSSSSSSSSs...",
	"....ssSSSSSSSSss....",
	".......ssssss.......",
	"....TTTTssssTTTT....",
	"..TTTTTTTTTTTTTTTT..",
	".TTTTTTTTTTTTTTTTTT.",
	"TTTtTTTTTTTTTTTTtTTT",
];
export const AVATAR_PAL: Record<string, string> = {
	H: "#1d1b22", h: "#3b3744", S: "#ebbd93", s: "#cf9a70", G: "#24222b", E: "#1d1b22", M: "#b0604f",
	T: "#2e7d6b", t: "#215e50", A: "#e4532c",
};

export const SPRITES: Record<string, Sprite> = {
	laptop: {
		pal: { K: "#2a2d45", b: "#1b2033", G: "#6ee7c8", L: "#c9cfdd", l: "#8a90a8" },
		rows: [
			"..KKKKKKKKKKKK..", "..KbbbbbbbbbbK..", "..KbGGGbbbbbbK..", "..KbbbbGGGbbbK..", "..KbGGbbbbbbbK..",
			"..KbbbbbbGGbbK..", "..KbbbbbbbbbbK..", "..KKKKKKKKKKKK..", ".LLLLLLLLLLLLLL.", "LLLLLLLllLLLLLLL",
		],
	},
	mug: {
		pal: { M: "#e4532c", m: "#6b3a2a", W: "#c9cfdd" },
		rows: [
			"..W..W......", "...W..W.....", "............", ".MMMMMMM....", ".MmmmmmM.MM.", ".MMMMMMMM..M",
			".MMMMMMMM..M", ".MMMMMMMM.M.", ".MMMMMMMMM..", "..MMMMMM....",
		],
	},
	cat: {
		pal: { O: "#e8923a", e: "#1b2033", p: "#f0a0a0", o: "#c46f22" },
		rows: [
			".O.....O....", ".OO...OO....", ".OOOOOOO....", ".OeOOOeO....", ".OOOpOOO....", "..OOOOO.....",
			".OOOOOOO..O.", ".OoOOOoO.O..", ".OOOOOOOO...", ".OO.OO.O....",
		],
	},
	floppy: {
		pal: { B: "#3157f0", w: "#c9cfdd", K: "#1b2033", l: "#f8f9fc" },
		rows: [
			"BBBBBBBBBBBB", "BBBwwwwwwBBB", "BBBwwwwKwBBB", "BBBwwwwwwBBB", "BBBBBBBBBBBB", "BBllllllllBB",
			"BBllllllllBB", "BBlKKKKKllBB", "BBllllllllBB", "BBBBBBBBBBBB",
		],
	},
	key: {
		pal: { k: "#9b9dbb", t: "#f8f9fc", K: "#161a2e" },
		rows: [
			".kkkkkkkkkk.", "kttttttttttk", "kttKttKttttk", "kttKtKtttttk", "kttKKttttttk", "kttKtKtttttk",
			"kttKttKttttk", "kttttttttttk", "kkkkkkkkkkkk", ".kkkkkkkkkk.",
		],
	},
	plant: {
		pal: { G: "#16936a", g: "#0f6e4f", T: "#c9785a", t: "#a85a3a" },
		rows: ["....G..G....", "...GG.GG....", "..GgG.GgG...", "...GGGGG....", "....GgG.....", ".....G......", "...TTTTT....", "...TtttT....", "....TTT....."],
	},
	head: { pal: AVATAR_PAL, rows: AVATAR },
};

/** Paint every canvas[data-sprite] at 1:1; CSS scales it up with crisp pixels. */
export function paintSprites(root: ParentNode = document): void {
	root.querySelectorAll<HTMLCanvasElement>("canvas[data-sprite]").forEach((c) => {
		const sp = SPRITES[c.dataset.sprite ?? ""];
		if (!sp) return;
		c.width = sp.rows[0].length;
		c.height = sp.rows.length;
		const g = c.getContext("2d");
		if (!g) return;
		sp.rows.forEach((row, y) =>
			[...row].forEach((ch, x) => {
				if (ch === ".") return;
				g.fillStyle = sp.pal[ch];
				g.fillRect(x, y, 1, 1);
			})
		);
	});
}
