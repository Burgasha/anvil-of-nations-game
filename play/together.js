"use strict";
// Playing with friends. The browsers talk straight to each other (WebRTC); there is no server of ours. The host makes an invite, a long text that goes
// to a friend by chat, and the friend's answer comes back the same way. In a match every browser runs the whole game by itself in equal steps, and only
// orders travel: guests send theirs to the host, who puts everybody's into numbered turns, ten a second. See AnvilTogether.h.
// Whatever comes in was written by somebody else's computer, so it is checked before it is used, and names are only ever shown as text.
const Together = (() => {
	const tr = Tongue.say;
	const $ = id => document.getElementById(id), box = $("meet"), open = $("friends");
	const Leave = 11, Turn = 100, Silent = 12000, Slow = 90000, Behind = 30, Version = 1;
	const Matches = [[0, "1 vs 1"], [3, "2 vs 2"], [4, "Free for all"]], Levels = ["Easy", "Normal", "Hard"];
	// These only tell each of us our own address on the internet. The match doesn't pass through them
	const Servers = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
	let choices = null, build = "", rush = false;
	let role = "";					// host, guest, or nobody yet
	let set = { match: 0, kind: 0, climate: 3, size: 1, level: 1 };
	let me = { name: "", nation: -1 };
	let seats = [];					// as host: who sits where, the first is us. Null is a computer
	let room = null, line = null;	// as guest: what the host told us, and the way to the host
	let match = null;				// the match that runs: { leads, turn, pending, prints, words, names, seat, went, since, own }

	// ---------------------------------------------------------------- small things
	const el = (tag, more, ...inside) => { const e = Object.assign(document.createElement(tag), more || {}); e.append(...inside); return e; };
	const tidy = name => String(name || "").replace(/[^\p{L}\p{N} _.\-]/gu, "").replace(/[\u{10000}-\u{10ffff}]/gu, "").trim().slice(0, 16);
	const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
	const words = w => Array.isArray(w) && w.length <= 20000 && w.every(v => whole(v, -2147483648, 2147483647));
	function ints(call, w, ...before) { const at = Module._malloc(Math.max(4, w.length * 4)); new Int32Array(Module.HEAPU8.buffer, at, w.length).set(w); const r = call(...before, at, w.length); Module._free(at); return r; }
	const letters = t => Array.from(t).map(c => c.codePointAt(0)).filter(c => c < 0x10000);
	const tell = t => ints(Module._web_tell, letters(t));
	const curtain = t => { wait.style.display = t ? "flex" : "none"; if (t) { note.textContent = t; bar.style.width = "100%"; } };
	const strip = async (way, data) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(way)).arrayBuffer());
	async function wrap(what) {
		const b = await strip(new CompressionStream("deflate-raw"), new TextEncoder().encode(JSON.stringify(what)));
		return "ANVIL1-" + btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
	}
	async function unwrap(text) {
		const code = /ANVIL1-([\w-]{20,8000})/.exec(String(text).replace(/\s+/g, ""));
		if (!code) throw new Error(tr("That isn't an invite or an answer. Copy the whole text."));
		try { return JSON.parse(new TextDecoder().decode(await strip(new DecompressionStream("deflate-raw"), Uint8Array.from(atob(code[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))))); }
		catch (e) { throw new Error(tr("A part of that text is missing. Copy the whole text.")); }
	}
	/** Two versions of the game would not stay in step. */
	async function version() {
		if (!build) { const b = await (await fetch("game.wasm", { cache: "force-cache" })).arrayBuffer(); build = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)).slice(0, 6), v => v.toString(16).padStart(2, "0")).join(""); }
		return build;
	}

	// ---------------------------------------------------------------- the way to one other browser
	function connect(heard, gone) {
		const pc = new RTCPeerConnection({ iceServers: Servers }), way = { pc, channel: null, last: performance.now(), closed: false };
		way.send = m => { if (way.channel && way.channel.readyState === "open") { try { way.channel.send(JSON.stringify(m)); } catch (e) {} } };
		way.close = () => { if (way.closed) return; way.closed = true; clearInterval(way.beat); pc.close(); gone(); };
		way.use = channel => {
			way.channel = channel;
			// A friend may take minutes to answer. Silence counts from here on
			way.last = performance.now(); channel.addEventListener("open", () => { way.last = performance.now(); });
			channel.onmessage = e => { way.last = performance.now(); if (typeof e.data !== "string" || e.data.length > 250000) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m === "object" && typeof m.t === "string") heard(m); };
			channel.onclose = () => way.close();
		};
		// Before anybody has answered this only says that no one was there yet
		pc.onconnectionstatechange = () => { if (pc.connectionState === "closed" || (pc.connectionState === "failed" && way.channel && way.channel.readyState === "open")) way.close(); };
		return way;
	}
	/** All of our addresses belong in the one text, so it waits for them. */
	const gathered = pc => new Promise(done => {
		if (pc.iceGatheringState === "complete") return done();
		pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") done(); });
		setTimeout(done, 4000);
	});

	// ---------------------------------------------------------------- as host
	const count = () => set.match === 0 ? 2 : 4;
	const here = () => seats.filter(s => s && s.here);
	function host() {
		role = "host";
		seats = [{ name: me.name, nation: me.nation, here: true, us: true }, null, null, null];
		draw();
	}
	async function invite(at) {
		const id = Array.from(crypto.getRandomValues(new Uint32Array(2)), v => v.toString(36)).join("");
		const s = { name: "", nation: -1, here: false, id, text: "", away: false };
		s.way = connect(m => heard(s, m), () => lost(s));
		s.way.use(s.way.pc.createDataChannel("anvil"));
		seats[at] = s; draw();
		try {
			const b = await version();
			await s.way.pc.setLocalDescription(await s.way.pc.createOffer());
			await gathered(s.way.pc);
			s.text = location.origin + location.pathname + "#" + await wrap({ v: Version, b, id, name: me.name, sdp: s.way.pc.localDescription.sdp });
		} catch (e) { s.way.close(); say(tr("The invite could not be made: {}", e.message)); }
		draw();
	}
	async function accept(text) {
		const a = await unwrap(text);
		if (a.answer !== true) throw new Error(tr("That is an invite. Here belongs the answer your friend sends back."));
		const s = seats.find(x => x && !x.here && x.id === a.id);
		if (!s) throw new Error(tr("That answer belongs to another invite."));
		if (a.b !== build) throw new Error(tr("Your friend has another version of the game. Both of you should reload the page."));
		if (s.way.pc.signalingState !== "have-local-offer") throw new Error(tr("That answer has been used already."));
		s.name = tidy(a.name) || tr("Friend"); s.joining = true;
		await s.way.pc.setRemoteDescription({ type: "answer", sdp: String(a.sdp) });
		draw();
	}
	function lost(s) {
		const at = seats.indexOf(s);
		if (at < 0) return;
		seats[at] = null;
		if (match && match.leads) away(s);
		tellRoom(); draw();
	}
	/** Somebody no longer plays along: the computer takes their nation, on every screen in the same turn. */
	function away(s) {
		if (!match || !s.playing) return;
		s.playing = false;
		match.pending.push([Leave, match.team.get(s), 0, 0, 1, 0, 0, 0, 0, 0, 0]);
	}
	function heard(s, m) {
		if (m.t === "hi") {
			if (m.b !== build) { s.way.send({ t: "no", why: "Your version of the game is another one. Reload the page, both of you." }); setTimeout(() => s.way.close(), 500); return; }
			s.name = tidy(m.name) || s.name || tr("Friend"); s.here = true; s.joining = false;
			if (match) s.away = true; else pick(s, m.nation);
			tellRoom(); draw();
		}
		else if (!s.here) return;
		else if (m.t === "pick") { if (!match) pick(s, m.nation); tellRoom(); draw(); }
		else if (m.t === "back") { s.away = false; away(s); tellRoom(); draw(); }
		else if (!match || !match.leads || !s.playing) return;
		else if (m.t === "ready") { if (whole(m.p, 0, 4294967295)) { s.ready = m.p; begin(); } }
		else if (m.t === "ack") { if (whole(m.n, 0, match.turn)) s.ack = Math.max(s.ack, m.n); }
		else if (m.t === "order") {
			// Everybody orders only their own people, and nobody sends somebody else away
			if (words(m.w) && m.w.length <= 4000 && m.w[0] !== Leave && m.w[1] === match.team.get(s) && s.waiting < 200) { s.waiting++; match.pending.push(m.w); match.of.push([m.w, s]); }
		}
		else if (m.t === "print") { if (whole(m.n, 0, 1e9) && whole(m.p, 0, 4294967295)) { s.prints.set(m.n, m.p); compare(s); } }
	}
	function pick(s, nation) { s.nation = whole(nation, 0, 7) && !seats.some(o => o && o !== s && o.nation === nation) ? nation : seats.some(o => o && o !== s && o.nation === s.nation && s.nation >= 0) ? -1 : nation === -1 ? -1 : s.nation; }
	function tellRoom() {
		if (role !== "host") return;
		const list = seats.slice(0, count()).map(s => s && s.here ? { name: s.name, nation: s.nation } : null);
		seats.forEach((s, i) => { if (s && s.way && s.here) s.way.send({ t: "room", you: i, seats: list, set, busy: !!match }); });
	}
	function start() {
		if (match || here().some(s => s.away) || here().length < 2 || seats.slice(count()).some(s => s && s.here)) return;
		const taken = new Set(here().map(s => s.nation).filter(n => n >= 0)), free = [0, 1, 2, 3, 4, 5, 6, 7].filter(n => !taken.has(n));
		for (let i = free.length - 1; i > 0; --i) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
		// Invites nobody has answered end here
		seats.forEach(s => { if (s && !s.here) s.way.close(); });
		const team = new Map(), rows = [], names = [];
		for (let i = 0; i < count(); ++i) { const s = seats[i], n = s && s.nation >= 0 ? s.nation : free.pop(); if (s) team.set(s, n); rows.push(n, s ? 1 : 0); names.push(s ? s.name : ""); }
		const seed = 1 + Math.floor(Math.random() * 99999), w = [seed, set.match, set.kind, set.climate, set.size, set.level, 1, 0, count(), ...rows];
		match = { leads: true, turn: 0, pending: [], of: [], prints: new Map(), team, seat: 0, words: w, names, since: performance.now(), went: false, own: null };
		seats.forEach((s, i) => {
			if (!s || s.us) return;
			Object.assign(s, { playing: true, away: true, ready: null, ack: 0, prints: new Map(), waiting: 0 });
			s.way.send({ t: "start", w: w.map((v, k) => k === 7 ? i : v), names });
		});
		play(w, names);
	}
	/** Everybody has loaded: the first turn. */
	function begin() {
		if (!match || !match.leads || match.went || match.own === null) return;
		const slow = performance.now() - match.since > Slow, guests = seats.filter(s => s && s.playing);
		for (const s of guests) {
			if (s.ready !== null && s.ready !== match.own) { s.way.send({ t: "apart" }); away(s); console.error("ANVIL: " + "another map at the start"); }
			else if (s.ready === null && slow) { s.way.send({ t: "apart" }); away(s); }
		}
		const late = seats.filter(s => s && s.playing && s.ready === null);
		if (late.length) return curtain(tr("Waiting for {} to load the map…", late.map(s => s.name).join(tr(" and "))));
		match.went = true; curtain(""); canvas.focus();
		for (let i = 0; i < 3; ++i) turn();
	}
	function turn() {
		const w = []; let size = 0;
		while (match.pending.length && size + match.pending[0].length < 6000) { const o = match.pending.shift(); size += o.length + 1; w.push(o.length, ...o); const at = match.of.findIndex(p => p[0] === o); if (at >= 0) { match.of[at][1].waiting--; match.of.splice(at, 1); } }
		++match.turn;
		if (role === "host") for (const s of seats) if (s && s.playing) s.way.send({ t: "turn", n: match.turn, w });
		ints(Module._web_turn, w);
	}
	function compare(s) {
		for (const [n, p] of s.prints) {
			if (!match.prints.has(n)) continue;
			s.prints.delete(n); match.compared = (match.compared || 0) + 1;
			if (match.prints.get(n) === p || !s.playing) continue;
			console.error("ANVIL: out of step with a guest at turn " + n);
			s.way.send({ t: "apart" }); away(s); tell(tr("{}'s game took another turn, and goes on without you", s.name));
		}
		if (s.prints.size > 100) s.prints.clear();
	}

	// ---------------------------------------------------------------- as guest
	async function join(text) {
		const i = await unwrap(text);
		if (i.answer) throw new Error(tr("That is an answer. It belongs to whoever sent you the invite."));
		if (i.v !== Version || i.b !== await version()) throw new Error(tr("Your friend has another version of the game. Both of you should reload the page."));
		if (line) line.close();
		role = "guest"; room = null;
		const way = connect(m => { if (line === way) told(m); }, () => { if (line === way) dropped(); });
		line = way; way.host = tidy(i.name) || tr("Your friend"); way.text = "";
		way.pc.ondatachannel = e => { way.use(e.channel); const hi = () => { way.send({ t: "hi", b: build, name: me.name, nation: me.nation }); draw(); }; if (e.channel.readyState === "open") hi(); else e.channel.onopen = hi; };
		draw();
		await way.pc.setRemoteDescription({ type: "offer", sdp: String(i.sdp) });
		await way.pc.setLocalDescription(await way.pc.createAnswer());
		await gathered(way.pc);
		way.text = await wrap({ v: Version, b: build, id: i.id, answer: true, name: me.name, sdp: way.pc.localDescription.sdp });
		draw();
	}
	function told(m) {
		if (m.t === "no") { say(tr(String(m.why).slice(0, 200))); return; }
		if (m.t === "room") {
			const s = m.set || {};
			if (!Array.isArray(m.seats) || m.seats.length > 4 || !whole(m.you, 0, 3) || ![0, 3, 4].includes(s.match) || !whole(s.kind, 0, 9) || !whole(s.climate, 0, 3) || !whole(s.size, 0, 3) || !whole(s.level, 0, 2)) return;
			room = { you: m.you, busy: !!m.busy, seats: m.seats.map(x => x && { name: tidy(x.name), nation: whole(x.nation, -1, 7) ? x.nation : -1 }), set: s };
			draw();
		}
		else if (m.t === "start") {
			if (match || !words(m.w) || m.w.length > 20 || !Array.isArray(m.names)) return;
			match = { leads: false, turn: 0, pending: [], of: [], prints: new Map(), words: m.w, names: m.names.slice(0, 4).map(tidy), seat: m.w[7], went: false, since: performance.now(), own: null };
			if (!play(match.words, match.names)) { match = null; line.send({ t: "back" }); }
		}
		else if (!match || match.leads) return;
		else if (m.t === "turn") {
			// They come in order. A hole would mean that we no longer play the same match
			if (!words(m.w) || m.n !== match.turn + 1) return alone("The connection lost a part of the match. You go on against the computer");
			if (!match.went) { match.went = true; curtain(""); canvas.focus(); }
			match.turn = m.n; ints(Module._web_turn, m.w);
			if (m.n % 5 === 0) line.send({ t: "ack", n: m.n - Module._web_waiting() });
		}
		else if (m.t === "apart") alone("Your game took another turn than your friends'. You go on against the computer");
		else if (m.t === "end") alone("{} has left. You go on against the computer", line.host);
	}
	function dropped() {
		const name = line.host; line = null; room = null;
		if (match && !match.leads) alone("The connection to {} is lost. You go on against the computer", name);
		else if (!match) { role = ""; say(tr("The connection to {} is gone.", name)); }
		draw();
	}
	/** Without the others the match goes on against computers, on this browser alone. */
	function alone(why, who) {
		if (!match || match.leads) return;
		match.leads = true;
		for (let i = 0; i < match.words[8]; ++i) if (i !== match.seat && match.words[10 + i * 2]) match.pending.push([Leave, match.words[9 + i * 2], 0, 0, 1, 0, 0, 0, 0, 0, 0]);
		if (match.own !== null && !match.went) { match.went = true; curtain(""); }
		tell(tr(why, who));
	}

	// ---------------------------------------------------------------- the match
	function play(w, names) {
		if (!ints(Module._web_agree, w)) { say(tr("That match makes no sense.")); return false; }
		names.forEach((n, i) => ints(Module._web_name, letters(n), i));
		hide(); curtain(tr("Loading the map…"));
		return true;
	}
	const clock = () => {
		if (document.hidden && files) Module._web_beat();
		const now = performance.now();
		for (const s of [...seats, line && { way: line, here: !!line.channel }]) {
			if (!s || !s.way || !s.way.channel || s.way.channel.readyState !== "open") continue;
			if (now - (s.way.pinged || 0) > 2000) { s.way.pinged = now; s.way.send({ t: "ping" }); }
			if (now - s.way.last > (match && !match.went ? Slow : Silent)) s.way.close();
		}
		if (!match || !match.leads) return;
		if (!match.went) return role === "host" ? begin() : undefined;
		if (rush) { while (Module._web_waiting() < 50 && seats.every(s => !s || !s.playing || match.turn - s.ack < 90)) turn(); return; }
		if (now - (match.last || 0) < Turn - 8 || Module._web_waiting() > 3) return;
		// Whoever is far behind gets time to catch up
		const slow = role === "host" ? seats.filter(s => s && s.playing && match.turn - s.ack > Behind) : [];
		if (slow.length) { if (now - (match.told || 0) > 4000) { match.told = now; tell(tr("Waiting for {}", slow.map(s => s.name).join(tr(" and ")))); } return; }
		match.last = Math.max((match.last || now) + Turn, now - Turn);
		turn();
	};
	// A page in the background gets no pictures and slow timers. A worker keeps time all the same, so the others don't have to wait
	const timer = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 25)"])));
	timer.onmessage = clock;

	// ---------------------------------------------------------------- the window
	let trouble = "";
	function say(text) { trouble = text; draw(); }
	const attempt = work => async () => { trouble = ""; try { await work(); } catch (e) { say(e.message); } };
	const button = (text, work, more) => el("button", Object.assign({ type: "button", textContent: tr(text), onclick: attempt(work) }, more));
	function choose(label, list, now, work, more) {
		const s = el("select", Object.assign({ onchange: () => work(+s.value) }, more));
		for (const [v, t] of list) s.append(el("option", { value: v, textContent: t, selected: v === now }));
		return el("label", {}, label && tr(label), s);
	}
	const nations = taken => [[-1, tr("Any nation")], ...choices.nations.map((n, i) => [i, n]).filter(([i]) => !taken.includes(i))];
	function copy(text, label) {
		const t = el("textarea", { readOnly: true, value: text, rows: 3, onfocus: () => t.select() }); t.setAttribute("aria-label", tr(label));
		const b = button("Copy", async () => { try { await navigator.clipboard.writeText(text); } catch (e) { t.select(); document.execCommand("copy"); } b.textContent = tr("Copied"); });
		return el("div", { className: "line" }, t, b);
	}
	function paste(label, text, work) {
		const t = el("textarea", { rows: 2, placeholder: tr(label), id: "paste" }); t.setAttribute("aria-label", tr(label));
		return el("div", { className: "line" }, t, button(text, () => work(t.value)));
	}
	const place = i => set.match === 3 ? (i < 2 ? tr("Your side") : tr("Other side")) : set.match === 4 ? tr("Everyone for themselves") : i ? tr("Opponent") : tr("You");
	function draw() {
		if (!box.open) return;
		const p = $("meetbody"), at = document.activeElement && document.activeElement.id === "paste" ? $("paste").value : null, typed = $("paste") ? $("paste").value : "";
		p.replaceChildren();
		if (trouble) p.append(el("p", { className: "trouble", role: "alert", textContent: trouble }));
		if (!role) {
			const n = el("input", { value: me.name, maxLength: 16, id: "myname", autocomplete: "off", oninput: () => { me.name = tidy(n.value); try { localStorage.setItem("anvil.name", me.name); } catch (e) {} } });
			const named = work => async v => { if (!me.name) { n.focus(); throw new Error(tr("Tell the others your name first.")); } await work(v); };
			p.append(el("label", {}, tr("Your name"), n));
			const text = /ANVIL1-/.test(location.hash) ? location.hash.slice(1) : "";
			if (text) p.append(el("p", { textContent: tr("You have been invited to a match.") }), el("div", { className: "line" }, button("Join", () => named(join)(text), { className: "main" })));
			p.append(el("h3", { textContent: tr("Host a match") }), el("p", { textContent: tr("You choose the map and invite up to three friends.") }), el("div", { className: "line" }, button("Host a match", named(host), { className: text ? "" : "main" })));
			if (!text) p.append(el("h3", { textContent: tr("Join a friend") }), paste("Paste the invite here", "Join", named(join)));
			p.append(el("p", { className: "small", textContent: tr("Nobody needs an account. The browsers connect straight to each other, so everyone in a match can find out the others' internet address. Play with people you know.") }));
		}
		else if (role === "host") {
			const change = (key, v) => { set[key] = v; if (key === "match") seats.slice(count()).forEach(s => { if (s) s.way.close(); }); tellRoom(); draw(); };
			const list = l => l.map((t, i) => [i, t]);
			p.append(el("div", { className: "grid" }, choose("Match", Matches.map(([v, n]) => [v, tr(n)]), set.match, v => change("match", v), { id: "setmatch" }), choose("Map", list(choices.kinds), set.kind, v => change("kind", v)), choose("Size", list(choices.sizes), set.size, v => change("size", v)),
				choose("Climate", list(choices.climates), set.climate, v => change("climate", v)), choose("Computers", list(Levels.map(l => tr(l))), set.level, v => change("level", v))));
			for (let i = 0; i < count(); ++i) {
				const s = seats[i], row = el("div", { className: "seat" }, el("span", { className: "where", textContent: place(i) }));
				if (s && s.us) row.append(el("b", { textContent: s.name }), choose("", nations(seats.filter(o => o && o !== s).map(o => o.nation)), s.nation, v => { s.nation = me.nation = v; tellRoom(); draw(); }, { ariaLabel: tr("Your nation") }));
				else if (s && s.here) row.append(el("b", { textContent: s.name }), el("span", { textContent: s.away ? tr("still in a match") : s.nation < 0 ? tr("Any nation") : choices.nations[s.nation] }), button("Remove", () => s.way.close()));
				else if (s) {
					row.append(el("span", { textContent: s.joining ? tr("Connecting to {}…", s.name) : s.text ? tr("1. Send this invite to your friend, by chat or mail") : tr("Making the invite…") }), button("Cancel", () => s.way.close()));
					if (s.text && !s.joining) row.append(copy(s.text, "The invite"), el("span", { textContent: tr("2. Paste the answer that comes back. Keep this page open") }), paste("Paste the answer here", "Connect", accept));
				}
				else row.append(el("span", { textContent: i === 1 && set.match === 0 ? tr("Nobody yet") : tr("A computer") }), button("Invite a friend", () => invite(i), { disabled: seats.some(o => o && !o.here) }));
				p.append(row);
			}
			const wait = here().filter(s => s.away).map(s => s.name), many = here().length;
			p.append(el("div", { className: "line end" }, el("span", { className: "small", textContent: many < 2 ? tr("Invite at least one friend.") : wait.length ? tr("Still in the last match: {}", wait.join(", ")) : "" }), button("Start the match", start, { className: "main", id: "begin", disabled: many < 2 || wait.length > 0 })));
		}
		else if (!room) {
			if (line && line.text) p.append(el("p", { textContent: tr("Send this answer back to {}. Keep this page open: you are connected as soon as they paste it.", line.host) }), copy(line.text, "The answer"));
			else p.append(el("p", { textContent: tr("Reading the invite…") }));
			p.append(el("p", { className: "small", textContent: tr("If nothing happens within a minute after that, one of your networks doesn't allow a direct connection. Another network, such as a phone's hotspot, may help.") }));
		}
		else {
			const t = (l, i) => l[i], mine = room.seats[room.you];
			p.append(el("p", { textContent: [tr(Matches.find(m => m[0] === room.set.match)[1]), t(choices.kinds, room.set.kind), t(choices.sizes, room.set.size), tr("climate: {}", t(choices.climates, room.set.climate)), tr("computers: {}", tr(Levels[room.set.level]))].join(" · ") }));
			room.seats.forEach((s, i) => {
				const side = room.set.match === 3 ? ((i < 2) === (room.you < 2) ? tr("Your side") : tr("Other side")) : i === room.you ? tr("You") : tr("Opponent");
				const row = el("div", { className: "seat" }, el("span", { className: "where", textContent: side }), el("b", { textContent: s ? s.name : tr("A computer") }));
				if (s && i === room.you) row.append(choose("", nations(room.seats.filter((o, k) => o && k !== i).map(o => o.nation)), s.nation, v => { me.nation = v; line.send({ t: "pick", nation: v }); }, { ariaLabel: tr("Your nation"), id: "mynation" }));
				else if (s) row.append(el("span", { textContent: s.nation < 0 ? tr("Any nation") : choices.nations[s.nation] }));
				p.append(row);
			});
			p.append(el("p", { textContent: room.busy ? tr("The others are still in a match.") : tr("{} starts the match.", line.host) }));
		}
		if (role) p.append(el("div", { className: "line" }, button("Leave the group", () => { quit(); })));
		if (typed && $("paste")) { $("paste").value = typed; if (at !== null) $("paste").focus(); }
	}
	function quit() {
		role = ""; const all = seats; seats = [];
		for (const s of all) if (s && s.way) s.way.close();
		if (line) { const l = line; line = null; l.close(); }
		room = null; trouble = ""; draw();
	}
	function show() {
		choices = JSON.parse(Module.UTF8ToString(Module._web_choices()));		// each time, the language may have changed
		if (!me.name) { try { me.name = tidy(localStorage.getItem("anvil.name")); } catch (e) {} }
		Module._web_release(); if (!box.open) box.showModal(); draw();
		if (!window.RTCPeerConnection || !window.CompressionStream || !crypto.subtle) say(tr("This browser can't play with friends. A current Chrome, Edge or Firefox can."));
	}
	function hide() { if (box.open) box.close(); }
	open.addEventListener("click", show);
	window.addEventListener("hashchange", () => { if (files && !role && !match && /ANVIL1-/.test(location.hash)) show(); });
	$("meetclose").addEventListener("click", hide);
	box.addEventListener("close", () => canvas.focus());
	setInterval(() => { open.hidden = !files || wait.style.display !== "none" || !!match || Module._web_phase() !== 0; }, 300);

	return {
		show, busy: () => box.open, playing: () => !!match,
		/** Called once the menu is there: whoever came by an invite goes straight to it. */
		ready() { if (/ANVIL1-/.test(location.hash)) show(); },
		// The program calls these
		order(w) { if (!match || !match.went) return; if (match.leads) { if (match.pending.length < 500) match.pending.push(w); } else line.send({ t: "order", w }); },
		begun(print) {
			if (!match) return;
			match.own = print;
			if (role === "host") return begin();
			if (match.leads) { match.went = true; return curtain(""); }
			curtain(tr("Waiting for the others…")); line.send({ t: "ready", p: print });
		},
		print(n, p) {
			if (!match) return;
			if (role === "host") { match.prints.set(n, p); if (match.prints.size > 60) match.prints.delete(match.prints.keys().next().value); for (const s of seats) if (s && s.playing) compare(s); }
			else if (!match.leads && line) line.send({ t: "print", n, p });
		},
		left() {
			if (!match) return;
			match = null; curtain("");
			if (role === "host") { for (const s of seats) if (s && s.playing) { s.playing = false; s.way.send({ t: "end" }); } tellRoom(); }
			else if (line) line.send({ t: "back" });
			else role = "";
			if (role && (line || here().length > 1)) show();
		},
		// For testing
		test: { host: async name => { show(); me.name = name; host(); }, set: s => { Object.assign(set, s); draw(); }, invite: async at => { await invite(at); return seats[at].text; }, accept, join: async (text, name) => { show(); me.name = name; await join(text); return line.text; }, start,
			pick: n => role === "host" ? (seats[0].nation = n, tellRoom()) : line.send({ t: "pick", nation: n }), state: () => ({ role, here: here().length, playing: !!match, went: !!match && match.went, leads: !!match && match.leads, room: !!room, turn: match ? match.turn : 0, compared: match ? match.compared || 0 : 0, trouble }),
			cut: () => { if (line) line.close(); }, raw: m => line.send(m), rush: on => { rush = on; } },
	};
})();
