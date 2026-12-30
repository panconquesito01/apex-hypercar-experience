// Generado por tools/multiplayer/build-api.mjs: no editar a mano.
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { WebSocketServer } from "ws";
/** Milisegundos del reloj del servidor, recortados para que quepan en pocos dígitos. */
const CLOCK_WRAP = 1e9;
const validState = (v) => Array.isArray(v) && v.length === 20 && v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e10);
const validCrowd = (v, max = 640) => Array.isArray(v) && v.length <= max && v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e7);
const WEATHERS = [
	"clear",
	"cloudy",
	"rain",
	"storm",
	"fog"
];
const defaultConfig = () => ({
	mode: "race",
	event: "vuelta-meridian",
	hour: 17,
	weather: "clear",
	equal: true,
	collisions: true,
	open: true,
	live: false
});
const text = (v, max) => typeof v === "string" ? v.replace(/[\p{C}<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const cleanName = (v) => text(v, 16) || "Piloto";
const cleanChat = (v) => text(v, 120);
const cleanCode = (v) => typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5) : "";
function mergeConfig(c, p) {
	const q = p && typeof p === "object" ? p : {}, out = { ...c };
	if (q.mode === "roam" || q.mode === "race") out.mode = q.mode;
	if (typeof q.event === "string" && /^[a-z0-9-]{1,40}$/.test(q.event)) out.event = q.event;
	if (typeof q.hour === "number" && q.hour >= 0 && q.hour < 24) out.hour = q.hour;
	if (WEATHERS.includes(q.weather)) out.weather = q.weather;
	for (const k of [
		"equal",
		"collisions",
		"open",
		"live"
	]) if (typeof q[k] === "boolean") out[k] = q[k];
	if (out.live) {
		out.mode = "roam";
		out.equal = false;
	}
	return out;
}
/** El identificador del auto se vuelve a comprobar en cada cliente contra su propio catálogo. */
function cleanBuild(v) {
	const b = v && typeof v === "object" ? v : {}, u = b.upgrades && typeof b.upgrades === "object" ? b.upgrades : {}, t = b.setup && typeof b.setup === "object" ? b.setup : {};
	const hex = (x, d) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x : d, num = (x, a, z, d) => typeof x === "number" && Number.isFinite(x) ? Math.min(z, Math.max(a, x)) : d, lv = (x) => Math.floor(num(x, 0, 3, 0));
	return {
		paint: hex(b.paint, "#8d9196"),
		finish: [
			"gloss",
			"metallic",
			"matte",
			"satin"
		].find((f) => f === b.finish) ?? "gloss",
		clearcoat: num(b.clearcoat, 0, 1, 1),
		rims: hex(b.rims, "#2a2c2e"),
		calipers: hex(b.calipers, "#ffb224"),
		rideHeight: num(b.rideHeight, -1, 1, 0),
		upgrades: {
			engine: lv(u.engine),
			transmission: lv(u.transmission),
			tires: lv(u.tires),
			brakes: lv(u.brakes),
			suspension: lv(u.suspension),
			nitro: lv(u.nitro)
		},
		setup: {
			steering: num(t.steering, -1, 1, 0),
			response: num(t.response, -1, 1, 0),
			brakes: num(t.brakes, -1, 1, 0),
			drift: num(t.drift, -1, 1, 0),
			suspension: num(t.suspension, -1, 1, 0),
			gearing: num(t.gearing, -1, 1, 0),
			aero: num(t.aero, -1, 1, 0),
			nitro: num(t.nitro, -1, 1, 0),
			turbo: num(t.turbo, -1, 1, 0)
		},
		handling: b.handling === "drift" ? "drift" : "grip"
	};
}
// src/net/Hub.ts
/** Salas de juego. Lógica pura: recibe mensajes y responde por `send`; los sockets y el reloj los pone quien la usa. */
const /** 3 s de cuenta regresiva y medio segundo de red. */ START_SLACK = 3.5;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", RATE = 60, BURST = 120;
const vehicleId = (v) => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v) ? v : "ccx";
var Hub = class {
	now;
	random;
	urls;
	ttl;
	conns = /* @__PURE__ */ new Map();
	players = /* @__PURE__ */ new Map();
	rooms = /* @__PURE__ */ new Map();
	nextId = 1;
	constructor(now = Date.now, random = Math.random, urls = () => [], ttl = 0) {
		this.now = now;
		this.random = random;
		this.urls = urls;
		this.ttl = ttl;
	}
	connect(send, close) {
		const id = this.nextId++, c = {
			peer: {
				id,
				send,
				close
			},
			conn: id,
			key: globalThis.crypto.randomUUID(),
			who: "",
			heard: this.now(),
			lostAt: 0,
			room: null,
			tokens: BURST,
			refill: this.now(),
			greeted: false,
			last: null,
			member: {
				id,
				name: "Piloto",
				vehicle: "ccx",
				build: cleanBuild(null),
				ready: false,
				host: false,
				where: "room"
			}
		};
		this.conns.set(id, c);
		this.players.set(id, c);
		return id;
	}
	/** `lost`: se cortó sin despedirse; se le guarda el lugar un momento. */
	disconnect(conn, lost = false) {
		const c = this.conns.get(conn);
		this.conns.delete(conn);
		if (!c || c.conn !== conn) return;
		if (lost && c.room) {
			c.lostAt = this.now();
			c.peer.send = c.peer.close = () => void 0;
		} else this.drop(c);
	}
	drop(c) {
		this.leave(c);
		this.players.delete(c.member.id);
	}
	resume(conn, fresh, r) {
		const q = r && typeof r === "object" ? r : {}, old = this.players.get(q.id);
		if (!old || old === fresh || old.key !== q.key) return null;
		const last = old.peer;
		this.players.delete(fresh.member.id);
		this.conns.set(conn, old);
		old.peer = fresh.peer;
		old.conn = conn;
		old.lostAt = 0;
		last.close();
		return old;
	}
	receive(conn, raw) {
		const c = this.conns.get(conn);
		if (!c) return;
		const id = c.member.id;
		const n = this.now();
		c.tokens = Math.min(BURST, c.tokens + (n - c.refill) / 1e3 * RATE);
		c.refill = c.heard = n;
		if (--c.tokens < 0) {
			c.peer.send({
				t: "out",
				reason: "Demasiados mensajes seguidos."
			});
			c.peer.close();
			this.disconnect(conn);
			return;
		}
		if (!raw || typeof raw !== "object") return;
		const m = raw;
		if (m.t === "hello") {
			if (m.v !== 5) {
				c.peer.send({
					t: "out",
					reason: "Tu versión del juego es distinta a la del servidor. Actualicen los dos."
				});
				c.peer.close();
				this.disconnect(conn);
				return;
			}
			if (c.greeted) return;
			c.who = typeof m.who === "string" && /^[\w-]{8,40}$/.test(m.who) ? m.who : "";
			const back = this.resume(conn, c, m.resume);
			if (back) {
				this.welcome(back);
				if (back.room) this.publish(back.room);
				return;
			}
			const found = this.rooms.get(cleanCode(m.find));
			if (m.soft === true && !found) {
				c.peer.send({ t: "miss" });
				c.peer.close();
				this.disconnect(conn);
				return;
			}
			c.greeted = true;
			c.member.name = cleanName(m.name);
			this.car(c, m);
			this.welcome(c);
			if (found) {
				if (!this.full(c, found)) this.join(c, found);
				else {
					c.peer.send({
						t: "error",
						text: "La sala está llena."
					});
					this.list(c);
				}
				return;
			}
			const code = cleanCode(m.restore?.code);
			if (code.length === 5) {
				const r = this.rooms.get(code) ?? this.open(code, mergeConfig(defaultConfig(), m.restore?.config));
				if (!this.full(c, r)) {
					this.join(c, r);
					return;
				}
			}
			this.list(c);
			return;
		}
		if (!c.greeted) return;
		if (m.t === "ping") {
			c.peer.send({
				t: "pong",
				at: Number(m.at) || 0,
				now: n % CLOCK_WRAP
			});
			return;
		}
		if (m.t === "list") {
			this.list(c);
			return;
		}
		if (m.t === "create") {
			if (c.room) return;
			const live = m.live && typeof m.live === "object" ? m.live : null;
			this.join(c, this.open(this.code(), live ? mergeConfig(defaultConfig(), {
				open: false,
				...live,
				live: true
			}) : defaultConfig()));
			return;
		}
		if (m.t === "join") {
			if (c.room) return;
			const r = this.rooms.get(cleanCode(m.code));
			if (!r) c.peer.send({ t: "miss" });
			else if (this.full(c, r)) c.peer.send({
				t: "error",
				text: "La sala está llena."
			});
			else this.join(c, r);
			return;
		}
		const r = c.room;
		if (!r) return;
		const me = c.member, host = me.host, lobby = r.phase === "lobby", live = r.config.live;
		if (live && !LIVE.has(m.t)) return;
		switch (m.t) {
			case "s":
				if (me.where === "track" && validState(m.s)) {
					c.last = m.s;
					for (const o of r.clients) if (o !== c && o.member.where !== "room") o.peer.send({
						t: "s",
						id,
						s: m.s
					});
				}
				return;
			case "w":
				if (live && me.where === "track" && validCrowd(m.w)) {
					for (const o of r.clients) if (o !== c && o.member.where === "track" && near(c, o)) o.peer.send({
						t: "w",
						id,
						w: m.w,
						...Number.isFinite(m.at) && { at: m.at }
					});
				}
				return;
			case "hit": {
				const o = r.clients.find((q) => q.member.id === m.to);
				if (live && o && o !== c && me.where === "track" && validCrowd(m.a, 4)) o.peer.send({
					t: "hit",
					a: m.a
				});
				return;
			}
			case "here":
				if (!live) return;
				me.where = m.on === true ? "track" : "room";
				if (m.on === true) this.car(c, m);
				else c.last = null;
				break;
			case "leave":
				this.leave(c);
				c.peer.send({
					t: "out",
					reason: ""
				});
				this.list(c);
				return;
			case "ready":
				me.ready = m.on === true;
				break;
			case "car":
				if (me.where !== "room") return;
				this.car(c, m);
				break;
			case "config":
				if (!host || !lobby && !live) return;
				r.config = mergeConfig(r.config, {
					...m.patch,
					live
				});
				for (const o of r.clients) if (!o.member.host) o.member.ready = false;
				break;
			case "kick": {
				const o = r.clients.find((q) => q.member.id === m.id);
				if (!host || !o || o === c) return;
				this.leave(o);
				o.peer.send({
					t: "out",
					reason: "Te sacaron de la sala."
				});
				this.list(o);
				return;
			}
			case "chat": {
				const s = cleanChat(m.text);
				if (s) for (const o of r.clients) o.peer.send({
					t: "chat",
					from: me.name,
					text: s
				});
				return;
			}
			case "start":
				if (!host || !lobby || !this.start(c, r)) return;
				break;
			case "enter":
				if (r.phase !== "roam" || me.where !== "room") return;
				me.where = "loading";
				r.racers.add(id);
				c.peer.send({
					t: "launch",
					grid: [...r.racers]
				});
				break;
			case "loaded":
				if (me.where !== "loading") return;
				me.where = "track";
				this.maybeGo(r);
				break;
			case "finish": {
				const row = r.results.find((q) => q.id === id);
				if (r.phase !== "race" || !row || row.time !== null || me.where !== "track" || typeof m.time !== "number" || !(m.time > 5)) return;
				const real = (n - r.since) / 1e3;
				row.time = Math.min(real, Math.max(real - START_SLACK, m.time));
				r.firstFinish ||= n;
				r.results.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9));
				this.maybeEnd(r);
				break;
			}
			case "back":
				if (me.where === "room") return;
				me.where = "room";
				me.ready = false;
				this.maybeGo(r);
				this.maybeEnd(r);
				break;
			case "end":
				if (!host || lobby) return;
				this.finish(r, "El anfitrión terminó la partida.");
				break;
			default: return;
		}
		this.publish(r);
	}
	/** Vence esperas: nadie puede dejar colgada a la sala. Llamar cada segundo, más o menos. */
	tick() {
		const n = this.now();
		for (const c of [...this.players.values()]) if (c.lostAt && n - c.lostAt > 2e4) this.drop(c);
		for (const r of this.rooms.values()) if (r.phase === "loading" && n - r.since > 6e4) {
			for (const c of r.clients) if (c.member.where === "loading") {
				c.member.where = "room";
				c.member.ready = false;
				c.peer.send({
					t: "end",
					reason: "Tu equipo tardó demasiado en cargar."
				});
			}
			this.maybeGo(r);
			this.publish(r);
		} else if (r.phase === "race" && r.firstFinish && n - r.firstFinish > 6e4) {
			this.finish(r, "Se acabó el tiempo de espera.");
			this.publish(r);
		}
	}
	car(c, m) {
		c.member.vehicle = vehicleId(m.vehicle);
		c.member.build = cleanBuild(m.build);
	}
	welcome(c) {
		c.peer.send({
			t: "welcome",
			id: c.member.id,
			key: c.key,
			urls: this.urls(),
			ttl: this.ttl
		});
	}
	open(code, config) {
		const r = {
			code,
			phase: config.live ? "roam" : "lobby",
			clients: [],
			config,
			results: [],
			racers: /* @__PURE__ */ new Set(),
			since: this.now(),
			firstFinish: 0,
			rounds: 0
		};
		this.rooms.set(code, r);
		return r;
	}
	code() {
		for (;;) {
			let s = "";
			for (let i = 0; i < 5; i++) s += LETTERS[Math.floor(this.random() * 32)];
			if (!this.rooms.has(s)) return s;
		}
	}
	join(c, r) {
		const old = this.ghost(c, r), was = old?.member.host ?? false, taken = new Set(r.clients.filter((o) => o !== old).map((o) => o.member.name)), base = c.member.name;
		for (let k = 2; taken.has(c.member.name); k++) c.member.name = `${base.slice(0, 13)} ${k}`;
		Object.assign(c.member, {
			host: was || r.clients.length === 0,
			ready: false,
			where: "room"
		});
		if (old) {
			const close = old.peer.close;
			old.room = null;
			this.players.delete(old.member.id);
			this.conns.delete(old.conn);
			r.clients[r.clients.indexOf(old)] = c;
			close();
		}
		for (const o of r.clients) if (r.config.live && o !== c && o.last) c.peer.send({
			t: "s",
			id: o.member.id,
			s: o.last
		});
		c.last = null;
		if (!old) r.clients.push(c);
		c.room = r;
		if (old) {
			this.maybeGo(r);
			this.maybeEnd(r);
		}
		this.publish(r);
	}
	/** Conexión caída de este mismo navegador (recargó, se cerró o cambió de red). Dos pestañas vivas siguen siendo dos jugadores. */
	ghost(c, r) {
		const n = this.now();
		return c.who ? r.clients.find((o) => o !== c && o.who === c.who && (o.lostAt > 0 || n - o.heard > 8e3)) : void 0;
	}
	full(c, r) {
		return r.clients.length >= 8 && !this.ghost(c, r);
	}
	leave(c) {
		const r = c.room;
		if (!r) return;
		c.room = null;
		c.last = null;
		r.clients.splice(r.clients.indexOf(c), 1);
		const host = c.member.host;
		Object.assign(c.member, {
			host: false,
			ready: false,
			where: "room"
		});
		if (!r.clients.length) {
			this.rooms.delete(r.code);
			return;
		}
		if (host) r.clients[0].member.host = true;
		this.maybeGo(r);
		this.maybeEnd(r);
		this.publish(r);
	}
	start(c, r) {
		const race = r.config.mode === "race", others = r.clients.filter((o) => o !== c);
		if (race && !others.length) {
			c.peer.send({
				t: "error",
				text: "Una carrera necesita al menos dos jugadores."
			});
			return false;
		}
		if (race && others.some((o) => !o.member.ready)) {
			c.peer.send({
				t: "error",
				text: "Todavía hay jugadores sin marcar «Listo»."
			});
			return false;
		}
		const go = r.clients.filter((o) => o === c || o.member.ready), k = r.rounds++ % go.length, grid = [...go.slice(k), ...go.slice(0, k)].map((o) => o.member.id);
		r.racers = new Set(grid);
		r.since = this.now();
		r.firstFinish = 0;
		r.phase = race ? "loading" : "roam";
		r.results = race ? go.map((o) => ({
			id: o.member.id,
			name: o.member.name,
			vehicle: o.member.vehicle,
			time: null
		})) : [];
		for (const o of go) {
			o.member.where = "loading";
			o.peer.send({
				t: "launch",
				grid
			});
		}
		return true;
	}
	maybeGo(r) {
		if (r.phase !== "loading" || r.clients.some((c) => c.member.where === "loading")) return;
		const on = r.clients.filter((c) => c.member.where === "track");
		if (!on.length) {
			this.finish(r, "");
			return;
		}
		r.phase = "race";
		r.since = this.now();
		for (const c of on) c.peer.send({ t: "go" });
	}
	maybeEnd(r) {
		if (r.config.live) return;
		if (r.phase === "roam") {
			if (r.clients.every((c) => c.member.where === "room")) this.finish(r, "");
			return;
		}
		if (r.phase !== "race") return;
		if (!r.clients.some((c) => c.member.where === "track" && r.results.some((q) => q.id === c.member.id && q.time === null))) {
			r.phase = "lobby";
			for (const c of r.clients) c.member.ready = false;
		}
	}
	/** Quien ya cruzó la meta no recibe el aviso: su pantalla de llegada ya lo devuelve a la sala. */
	finish(r, reason) {
		for (const c of r.clients) {
			c.member.ready = false;
			if (c.member.where === "room") continue;
			if (!r.results.some((q) => q.id === c.member.id && q.time !== null)) {
				c.member.where = "room";
				c.peer.send({
					t: "end",
					reason
				});
			}
		}
		r.phase = "lobby";
	}
	state(r) {
		return {
			code: r.code,
			phase: r.phase,
			members: r.clients.map((c) => c.member),
			config: r.config,
			results: r.results
		};
	}
	publish(r) {
		const room = this.state(r);
		for (const c of r.clients) c.peer.send({
			t: "room",
			room
		});
	}
	list(c) {
		const rooms = [];
		for (const r of this.rooms.values()) if (r.config.open) rooms.push({
			code: r.code,
			host: r.clients.find((o) => o.member.host).member.name,
			players: r.clients.length,
			phase: r.phase,
			mode: r.config.mode,
			event: r.config.event,
			live: r.config.live
		});
		c.peer.send({
			t: "rooms",
			rooms
		});
	}
};
/** Lo único que vale en una partida abierta: no hay salida, meta ni sala a la que volver. */
const LIVE = /* @__PURE__ */ new Set([
	"s",
	"w",
	"hit",
	"here",
	"leave",
	"config",
	"kick",
	"chat"
]);
const near = (a, b) => !a.last || !b.last || Math.hypot(a.last[1] - b.last[1], a.last[3] - b.last[3]) < 650;
// tools/multiplayer/rooms-server.ts
const LAN = process.env.APEX_LAN === "1";
const MAX_CLIENTS = 64, BEAT = 15e3;
/** La página debe venir de este mismo servidor, abierto por IP: descarta otras webs y dominios que apunten aquí. */
function sameSite(h) {
	return /^(localhost|\d{1,3}(\.\d{1,3}){3}):\d+$/.test(h.host ?? "") && h.origin === `http://${h.host}`;
}
/** Prefijos de VirtualBox, VMware y Hyper-V: redes internas del equipo a las que nadie más llega. */
const virtual = (mac) => Number(/^(0a:00:27|08:00:27|00:50:56|00:0c:29|00:15:5d)/.test(mac));
/** En internet: la página y las salas comparten dominio, siempre por https. */
const sameDomain = (h) => {
	const host = String(h["x-forwarded-host"] ?? h.host ?? "");
	return host !== "" && h.origin === `https://${host}`;
};
/** Direcciones privadas de esta máquina, para invitar; primero las de adaptadores reales. */
const lanUrls = (port) => Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).sort((a, b) => virtual(a.mac) - virtual(b.mac)).map((a) => `http://${a.address}:${port}/`);
function attachRooms(http, lan = LAN, /** Vercel corta cada conexión a los 300 s: se renueva antes. */ web = false) {
	const port = () => {
		const a = http.address();
		return a && typeof a === "object" && "port" in a ? Number(a.port) : 0;
	};
	const hub = new Hub(Date.now, Math.random, () => lan ? lanUrls(port()) : [], web ? 230 : 0), wss = new WebSocketServer({
		noServer: true,
		maxPayload: 8192,
		perMessageDeflate: false
	}), alive = /* @__PURE__ */ new WeakSet();
	http.on("upgrade", (q, s, head) => {
		if (q.url?.split("?")[0] !== "/api/salas") return;
		if (!(web ? sameDomain : sameSite)(q.headers) || wss.clients.size >= MAX_CLIENTS) {
			s.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
			return;
		}
		wss.handleUpgrade(q, s, head, (w) => {
			const id = hub.connect((m) => {
				if (w.readyState === w.OPEN && (m.t !== "s" && m.t !== "w" || w.bufferedAmount < 65536)) w.send(JSON.stringify(m));
			}, () => w.close());
			alive.add(w);
			w.on("pong", () => alive.add(w));
			w.on("close", (code) => hub.disconnect(id, code !== 1e3 && code !== 1001));
			w.on("error", () => w.terminate());
			w.on("message", (d, bin) => {
				if (bin) {
					w.close();
					return;
				}
				let m;
				try {
					m = JSON.parse(d.toString("utf8"));
				} catch {
					w.close();
					return;
				}
				hub.receive(id, m);
			});
		});
	});
	const tick = setInterval(() => hub.tick(), 1e3), beat = setInterval(() => {
		for (const w of wss.clients) {
			if (!alive.has(w)) {
				w.terminate();
				continue;
			}
			alive.delete(w);
			w.ping();
		}
	}, BEAT);
	http.on("close", () => {
		clearInterval(tick);
		clearInterval(beat);
		for (const w of wss.clients) w.terminate();
	});
}
// tools/multiplayer/vercel.ts
const server = createServer((_q, r) => {
	r.writeHead(426, { "content-type": "text/plain; charset=utf-8" });
	r.end("Salas de APEX: esta ruta solo atiende conexiones del juego.");
});
attachRooms(server, false, true);
export { server as default };
