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
	const hex = (x, d) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x : d, num = (x, a, z, d) => typeof x === "number" && Number.isFinite(x) ? Math.min(z, Math.max(a, x)) : d, lv = (x) => Math.floor(num(x, 0, 4, 0));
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
			ecu: lv(u.ecu),
			intake: lv(u.intake),
			exhaust: lv(u.exhaust),
			turbo: lv(u.turbo),
			transmission: lv(u.transmission),
			clutch: lv(u.clutch),
			tires: lv(u.tires),
			brakes: lv(u.brakes),
			suspension: lv(u.suspension),
			weight: lv(u.weight),
			differential: lv(u.differential),
			nitro: lv(u.nitro),
			aero: lv(u.aero)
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
// src/net/challenge.ts
const COUNT_MS = 4500;
const GAP_S = 4, PER_MINUTE = 6, /** 612 km/h: más que el auto más rápido con nitro y de bajada. */ TOP = 170, KEEP_S = 120, PAY_WINDOW = 36e5, PAY_STEPS = [
	1,
	.5,
	.25
];
const over = (p) => p === "FINISHED" || p === "CANCELLED" || p === "EXPIRED" || p === "DISCONNECTED", fin = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e5;
/** Lo que llega de un cliente, comprobado campo por campo. null = no sirve. */
function cleanSpec(v) {
	const q = v && typeof v === "object" ? v : {}, list = (x, n, lo, hi) => Array.isArray(x) && x.length >= lo && x.length <= hi && x.every((p) => Array.isArray(p) && p.length === n && p.every(fin)) ? x.map((p) => p.map((k) => Math.round(k * 100) / 100)) : null;
	const pts = list(q.pts, 2, 2, 8), cps = list(q.cps, 4, 1, 150), who = Array.isArray(q.who) ? [...new Set(q.who.filter((n) => Number.isInteger(n)))].slice(0, 7) : [];
	if (!pts || !cps || !who.length || !fin(q.length)) return null;
	const loop = q.loop === true, laps = loop ? Math.min(5, Math.max(1, Math.floor(fin(q.laps) ? q.laps : 1))) : 1;
	let d = 0, a = pts[0];
	for (const c of cps) {
		d += Math.hypot(c[0] - a[0], c[1] - a[1]);
		a = c;
	}
	const end = cps.at(-1), goal = loop ? end : pts.at(-1);
	if (q.length < d * .98 - 20 || q.length * laps < 500 || q.length * laps > 3e4 || Math.hypot(end[0] - goal[0], end[1] - goal[1]) > 80) return null;
	return {
		pts,
		cps,
		who,
		loop,
		laps,
		length: q.length,
		rule: q.rule === "free" ? "free" : "fixed",
		maxPi: Math.min(999, Math.max(100, Math.floor(fin(q.maxPi) ? q.maxPi : 999))),
		nitro: q.nitro !== false,
		traffic: q.traffic === true,
		collisions: q.collisions !== false
	};
}
/** Momento (0..1) del tramo a→b en que se cruza el control; null = no lo cruzó. */
function crossing(a, b, c) {
	const [x, z, hx, hz] = c;
	if (!hx && !hz) {
		const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, u = l ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 1;
		return Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z) < 18 ? u : null;
	}
	const ra = (a[0] - x) * hx + (a[1] - z) * hz, rb = (b[0] - x) * hx + (b[1] - z) * hz;
	if (rb < 0 || ra > 30) return null;
	const u = ra >= 0 ? 0 : ra / (ra - rb), px = a[0] + (b[0] - a[0]) * u, pz = a[1] + (b[1] - a[1]) * u;
	return Math.abs((pz - z) * hx - (px - x) * hz) < 30 && rb < 60 ? u : null;
}
/** Premio por carrera: crece con la distancia y cae al repetir con la misma gente. */
const duelPay = (meters, place, paid) => Math.round(Math.min(6e3, 1500 + meters / 1e3 * 700) * (place === 1 ? 1 : .4) * (PAY_STEPS[paid] ?? 0) / 50) * 50;
/** Los retos de una sala. */
var Duels = class {
	d;
	purse;
	all = /* @__PURE__ */ new Map();
	asked = /* @__PURE__ */ new Map();
	n = 0;
	constructor(d, /** Compartido entre salas: cambiar de sala no reinicia los premios. */ purse = /* @__PURE__ */ new Map()) {
		this.d = d;
		this.purse = purse;
	}
	of(id) {
		for (const l of this.all.values()) if (!over(l.view.phase) && l.view.racers.some((r) => r.id === id && r.answer !== "no" && !r.out)) return l;
	}
	/** ¿Está corriendo o por correr un reto? */ busy(id) {
		return !!this.of(id);
	}
	tell(l, m, only) {
		for (const r of l.view.racers) if (r.answer !== "no" && (!only || only(r))) this.d.send(r.id, m);
	}
	show(l) {
		l.view.left = l.view.phase === "INVITED" || l.view.phase === "ACCEPTED" ? Math.max(0, 30 - Math.floor((this.d.now() - l.since) / 1e3)) : 0;
		this.tell(l, {
			t: "challenge:state",
			c: l.view
		});
	}
	no(id, text) {
		this.d.send(id, {
			t: "challenge:error",
			text
		});
	}
	fits(s, max) {
		const pi = this.d.rate(s.vehicle, s.build);
		return pi !== null && pi > max ? `El auto de ${s.name} tiene ${pi} de desempeño y el límite es ${max}.` : null;
	}
	/** Pedido de un jugador. Repetir el mismo mensaje no cambia nada. */
	ask(id, m) {
		if (m.t === "challenge:create") {
			const s = cleanSpec(m.spec);
			if (!s) {
				this.no(id, "Esa ruta no sirve: muy corta, muy larga o incompleta.");
				return;
			}
			this.create(id, s);
			return;
		}
		const l = typeof m.id === "string" ? this.all.get(m.id) : void 0, me = l?.view.racers.find((r) => r.id === id);
		if (!l || !me) {
			this.no(id, "Ese reto ya no existe.");
			return;
		}
		const v = l.view;
		switch (m.t) {
			case "challenge:accept": {
				if (v.phase !== "INVITED" && v.phase !== "ACCEPTED" || me.answer !== "wait") return;
				const s = this.d.seat(id);
				if (!s) return;
				const bad = this.fits(s, v.spec.maxPi);
				if (bad) {
					this.no(id, bad);
					return;
				}
				me.answer = "yes";
				me.vehicle = s.vehicle;
				me.pi = this.d.rate(s.vehicle, s.build);
				v.phase = "ACCEPTED";
				this.settle(l);
				return;
			}
			case "challenge:decline":
				if (v.phase !== "INVITED" && v.phase !== "ACCEPTED" || me.answer !== "wait") return;
				this.refuse(l, me, m.change === true ? `${me.name} pide otra ruta.` : `${me.name} no aceptó.`);
				return;
			case "challenge:cancel":
				if (over(v.phase)) return;
				if (v.phase === "INVITED" || v.phase === "ACCEPTED") {
					if (id === v.by) this.close(l, "CANCELLED", `${me.name} canceló el reto.`);
					else this.refuse(l, me, `${me.name} se retiró.`);
				} else this.retire(l, me, "abandono");
				return;
			case "challenge:ready": {
				if (v.phase !== "PREPARING" || me.ready || me.out) return;
				const s = this.d.seat(id);
				if (!s) return;
				if (this.fits(s, v.spec.maxPi)) {
					this.retire(l, me, "auto");
					return;
				}
				me.vehicle = s.vehicle;
				me.ready = true;
				this.maybeStart(l);
				return;
			}
			case "challenge:rematch":
				if (v.phase !== "FINISHED") return;
				this.create(id, {
					...v.spec,
					who: v.racers.filter((r) => r.id !== id && r.answer === "yes").map((r) => r.id)
				}, [...v.racers].sort((a, b) => b.place - a.place).map((r) => r.id));
				return;
		}
	}
	create(id, s, grid) {
		const n = this.d.now(), log = (this.asked.get(id) ?? []).filter((t) => n - t < 6e4), me = this.d.seat(id);
		if (!me) return;
		if (this.of(id)) {
			this.no(id, "Ya tienes un reto en curso.");
			return;
		}
		if (log.length && n - log.at(-1) < GAP_S * 1e3) {
			this.no(id, "Espera unos segundos antes de retar otra vez.");
			return;
		}
		if (log.length >= PER_MINUTE) {
			this.no(id, "Demasiados retos seguidos. Espera un minuto.");
			return;
		}
		if (!me.onTrack) {
			this.no(id, "Tienes que estar en la calle para retar.");
			return;
		}
		const bad = this.fits(me, s.maxPi);
		if (bad) {
			this.no(id, bad);
			return;
		}
		s.who = s.who.filter((w) => w !== id);
		const rivals = [];
		for (const w of s.who) {
			const q = this.d.seat(w);
			if (!q?.onTrack) {
				this.no(id, `${q?.name ?? "Ese jugador"} no está en la calle.`);
				return;
			}
			if (this.of(w)) {
				this.no(id, `${q.name} ya tiene un reto en curso.`);
				return;
			}
			rivals.push(q);
		}
		if (!rivals.length) {
			this.no(id, "Elige a quién retar.");
			return;
		}
		log.push(n);
		this.asked.set(id, log);
		const all = [me, ...rivals], row = (q) => ({
			id: q.id,
			name: q.name,
			vehicle: q.vehicle,
			pi: this.d.rate(q.vehicle, q.build),
			answer: q.id === id ? "yes" : "wait",
			ready: false,
			cp: 0,
			time: null,
			out: "",
			reward: 0,
			place: 0
		}), names = all.map((q) => q.who || `#${q.id}`).sort().join("|");
		if (grid) all.sort((a, b) => grid.indexOf(a.id) - grid.indexOf(b.id));
		const l = {
			view: {
				id: `${++this.n}-${Math.floor(this.d.random() * 1e9).toString(36)}`,
				phase: "INVITED",
				by: id,
				spec: s,
				racers: all.map(row),
				at: 0,
				left: 30,
				reason: "",
				paid: this.paid(names)
			},
			since: n,
			first: 0,
			track: /* @__PURE__ */ new Map(),
			names
		};
		this.all.set(l.view.id, l);
		this.show(l);
		this.tell(l, {
			t: "challenge:invite",
			c: l.view
		}, (r) => r.id !== id);
	}
	paid(k) {
		const n = this.d.now(), L = (this.purse.get(k) ?? []).filter((t) => n - t < PAY_WINDOW);
		if (L.length) this.purse.set(k, L);
		else this.purse.delete(k);
		return L.length;
	}
	refuse(l, r, why) {
		l.view.reason = why;
		this.show(l);
		r.answer = "no";
		if (l.view.racers.filter((q) => q.answer !== "no").length < 2) this.close(l, "CANCELLED", why);
		else this.settle(l);
	}
	/** Con todas las respuestas, a preparar la salida. */
	settle(l) {
		const v = l.view;
		if (v.racers.every((r) => r.answer !== "wait")) {
			v.racers = v.racers.filter((r) => r.answer === "yes");
			v.phase = "PREPARING";
			v.reason = "";
			l.since = this.d.now();
		}
		this.show(l);
	}
	maybeStart(l) {
		const v = l.view, on = v.racers.filter((r) => !r.out);
		if (v.phase !== "PREPARING") return;
		if (on.length < 2) {
			this.close(l, "CANCELLED", v.reason || "No quedó nadie contra quien correr.");
			return;
		}
		if (on.some((r) => !r.ready)) {
			this.show(l);
			return;
		}
		v.phase = "READY";
		this.show(l);
		v.phase = "COUNTDOWN";
		l.since = this.d.now() + COUNT_MS;
		v.at = l.since % CLOCK_WRAP;
		this.show(l);
		this.tell(l, {
			t: "challenge:countdown",
			id: v.id,
			at: v.at
		});
	}
	close(l, phase, reason) {
		l.view.phase = phase;
		l.view.reason = reason;
		l.since = this.d.now();
		this.show(l);
	}
	retire(l, r, why) {
		if (r.out || r.time !== null) return;
		r.out = why;
		const v = l.view, text = `${r.name} ${why === "auto" ? "cambió a un auto que no cumple" : why === "posiciones" ? "quedó descalificado" : why === "tiempo" ? "no llegó a tiempo" : "abandonó"}.`;
		v.reason = text;
		if (v.phase === "PREPARING") {
			this.maybeStart(l);
			return;
		}
		if (v.phase === "COUNTDOWN" && v.racers.filter((q) => !q.out).length < 2) {
			this.close(l, "DISCONNECTED", text);
			return;
		}
		this.show(l);
		this.maybeEnd(l);
	}
	/** El jugador se fue de la sala, de la calle o no volvió a tiempo. */
	gone(id) {
		const l = this.of(id);
		this.asked.delete(id);
		if (!l) return;
		const v = l.view, r = v.racers.find((q) => q.id === id);
		if (v.phase === "INVITED" || v.phase === "ACCEPTED") {
			if (id === v.by) this.close(l, "DISCONNECTED", `${r.name} se desconectó.`);
			else this.refuse(l, r, `${r.name} se desconectó.`);
		} else this.retire(l, r, "abandono");
	}
	/** Salió a menús: mientras se prepara es normal (está cargando); en carrera es abandonar. */
	away(id) {
		const l = this.of(id);
		if (l && (l.view.phase === "COUNTDOWN" || l.view.phase === "RACING")) this.retire(l, l.view.racers.find((r) => r.id === id), "abandono");
	}
	/** Un jugador que volvió a conectarse recibe el estado tal como va. */
	again(id) {
		const l = this.of(id);
		if (!l) return;
		this.d.send(id, {
			t: "challenge:state",
			c: l.view
		});
		if (l.view.phase === "COUNTDOWN") this.d.send(id, {
			t: "challenge:countdown",
			id: l.view.id,
			at: l.view.at
		});
	}
	/** Cada estado que manda un auto: aquí, y no en el cliente, se decide por dónde pasó. */
	moved(id, s) {
		const l = this.of(id);
		if (!l) return;
		const v = l.view, r = v.racers.find((q) => q.id === id), now = this.d.now(), x = s[1], z = s[3];
		if (v.phase === "COUNTDOWN" && now >= l.since) this.go(l);
		const at = now - wrap(now % CLOCK_WRAP, s[0]), t = Math.abs(now - at) < 500 ? at : now, was = l.track.get(id);
		if (!was) {
			l.track.set(id, {
				x,
				z,
				t,
				bad: 0,
				from: [x, z]
			});
			return;
		}
		const dt = Math.max(0, t - was.t) / 1e3, jump = Math.hypot(x - was.x, z - was.z) > TOP * dt + 12, a = [was.x, was.z], b = [x, z], t0 = was.t;
		was.x = x;
		was.z = z;
		was.t = Math.max(was.t, t);
		if (v.phase !== "RACING" || r.time !== null || r.out) return;
		const cps = v.spec.cps, next = cps[r.cp % cps.length], gap = (p) => Math.hypot(p[0] - next[0], p[1] - next[1]);
		const back = r.cp ? cps[(r.cp - 1) % cps.length] : was.from;
		if (jump) {
			if (gap(a) - gap(b) > 40 && Math.hypot(x - back[0], z - back[1]) > 45 && ++was.bad >= 2) this.retire(l, r, "posiciones");
			return;
		}
		for (let k = 0; k < 3; k++) {
			const u = crossing(a, b, cps[r.cp % cps.length]);
			if (u === null) return;
			r.cp++;
			const time = Math.round(Math.max(0, t0 + (Math.max(t, t0) - t0) * u - l.since)) / 1e3, last = r.cp >= cps.length * v.spec.laps;
			if (last) {
				if (time < v.spec.length * v.spec.laps / TOP / 1.1 && v.spec.rule === "fixed") {
					this.retire(l, r, "posiciones");
					return;
				}
				r.time = time;
				l.first ||= now;
			}
			this.tell(l, {
				t: last ? "challenge:finish" : "challenge:checkpoint",
				id: v.id,
				who: id,
				cp: r.cp,
				time
			});
			if (last) {
				this.show(l);
				this.maybeEnd(l);
				return;
			}
		}
	}
	go(l) {
		l.view.phase = "RACING";
		l.track.clear();
		this.tell(l, {
			t: "challenge:start",
			id: l.view.id
		});
		this.show(l);
	}
	maybeEnd(l) {
		const v = l.view;
		if (v.phase !== "RACING") return;
		const left = v.racers.filter((r) => r.time === null && !r.out), done = v.racers.filter((r) => r.time !== null);
		if (left.length > 1 || left.length === 1 && done.length > 0) return;
		const need = v.spec.cps.length * v.spec.laps, meters = v.spec.length * v.spec.laps, n = this.d.now();
		const order = [...v.racers].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || Number(!!a.out) - Number(!!b.out) || b.cp - a.cp);
		order.forEach((r, i) => {
			r.place = i + 1;
		});
		const win = order[0], earned = n - l.since > 25e3 && (win.time !== null || win.cp >= need / 2), paid = this.paid(l.names);
		if (earned) {
			for (const r of order) if (r.time !== null || r === win) r.reward = duelPay(meters, r.place, paid);
			if (win.reward) this.purse.set(l.names, [...this.purse.get(l.names) ?? [], n]);
		}
		v.paid = paid;
		v.racers = order;
		l.view.phase = "FINISHED";
		l.since = n;
		this.show(l);
		this.tell(l, {
			t: "challenge:results",
			c: v
		});
	}
	/** Una vez por segundo: vence lo que nadie contestó, cargó o terminó. */
	tick() {
		const n = this.d.now();
		for (const [id, l] of this.all) {
			const v = l.view, age = (n - l.since) / 1e3;
			if ((v.phase === "INVITED" || v.phase === "ACCEPTED") && age > 30) {
				const late = v.racers.filter((r) => r.answer === "wait");
				if (v.racers.length - late.length < 2) {
					this.close(l, "EXPIRED", "Nadie contestó a tiempo.");
					continue;
				}
				for (const r of late) r.answer = "no";
				this.settle(l);
			} else if (v.phase === "PREPARING" && age > 60) {
				for (const r of v.racers) if (!r.ready && !r.out) r.out = "tiempo";
				v.reason = "Un equipo tardó demasiado en cargar.";
				this.maybeStart(l);
			} else if (v.phase === "COUNTDOWN" && age >= 0) this.go(l);
			else if (v.phase === "RACING" && (l.first && (n - l.first) / 1e3 > 45 || age > Math.max(240, v.spec.length * v.spec.laps / 7))) {
				for (const r of v.racers) if (r.time === null && !r.out) r.out = "tiempo";
				this.maybeEnd(l);
			} else if (over(v.phase) && age > KEEP_S) this.all.delete(id);
		}
	}
};
/** Diferencia entre dos horas del reloj recortado, por el camino corto. */
const wrap = (a, b) => {
	const d = a - b;
	return d - Math.round(d / CLOCK_WRAP) * CLOCK_WRAP;
}, 
// src/net/Hub.ts
/** Salas de juego. Lógica pura: recibe mensajes y responde por `send`; los sockets y el reloj los pone quien la usa. */
/** 3 s de cuenta regresiva y medio segundo de red. */ START_SLACK = 3.5;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", RATE = 60, BURST = 120;
const vehicleId = (v) => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v) ? v : "ccx";
var Hub = class {
	now;
	random;
	urls;
	ttl;
	rate;
	conns = /* @__PURE__ */ new Map();
	players = /* @__PURE__ */ new Map();
	rooms = /* @__PURE__ */ new Map();
	nextId = 1;
	/** Premios de retos ya pagados, por grupo de jugadores. */ purse = /* @__PURE__ */ new Map();
	constructor(now = Date.now, random = Math.random, urls = () => [], ttl = 0, /** Desempeño de un auto con sus piezas, para hacer valer el límite de los retos. */ rate = () => null) {
		this.now = now;
		this.random = random;
		this.urls = urls;
		this.ttl = ttl;
		this.rate = rate;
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
			if (m.v !== 7) {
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
				if (back.room) {
					this.publish(back.room);
					back.room.duels.again(back.member.id);
				}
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
		if (live && !LIVE.has(m.t) && !String(m.t).startsWith("challenge:")) return;
		if (typeof m.t === "string" && m.t.startsWith("challenge:")) {
			if (live) r.duels.ask(id, m);
			return;
		}
		switch (m.t) {
			case "s":
				if (me.where === "track" && validState(m.s)) {
					c.last = m.s;
					if (live) r.duels.moved(id, m.s);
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
				else {
					c.last = null;
					r.duels.away(id);
				}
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
		for (const r of this.rooms.values()) {
			r.duels.tick();
			if (r.phase === "loading" && n - r.since > 6e4) {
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
			rounds: 0,
			duels: new Duels({
				now: this.now,
				random: this.random,
				rate: this.rate,
				send: (id, m) => this.players.get(id)?.peer.send(m),
				seat: (id) => {
					const c = this.players.get(id);
					return c?.room === r ? {
						id,
						who: c.who,
						name: c.member.name,
						vehicle: c.member.vehicle,
						build: c.member.build,
						onTrack: c.member.where === "track"
					} : null;
				}
			}, this.purse)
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
			r.duels.gone(old.member.id);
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
		r.duels.gone(c.member.id);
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
// src/vehicles/config/character.ts
const f = (response, steer, coast, brakeFront, driftAngle, driftRate, driftPush, spring, damping, comHeight, torquePeak, first) => ({
	response,
	steer,
	coast,
	brakeFront,
	driftAngle,
	driftRate,
	driftPush,
	spring,
	damping,
	comHeight,
	torquePeak,
	first
});
/** Encendidos por colector, en orden. */
const CROSS = "01101001", ALT = "01", ONE = "0", QUAD = "0123";
const v = (cylinders, bank, formant, o = {}) => ({
	cylinders,
	bank,
	formant,
	turbo: 0,
	spool: 1,
	brightness: .7,
	pipe: 1,
	growl: 1,
	rasp: 1,
	pops: 1,
	whine: 0,
	whineRatio: 8,
	merge: .35,
	spread: .15,
	intake: .5,
	lope: 1,
	level: 1,
	...o
});
const CHARACTER = {
	ccx: {
		trait: "Cola inquieta y dirección directa",
		engine: "V8 con doble compresor",
		feel: f(1.05, .62, 1.5, .61, .6, 4.4, .42, .95, .95, .4, .66, 96),
		voice: v(8, CROSS, 760, {
			turbo: .12,
			spool: .8,
			brightness: .68,
			pipe: 1.15,
			growl: 1.4,
			rasp: 1,
			pops: 1.2,
			whine: .9,
			whineRatio: 9.2,
			merge: .15,
			spread: .35,
			lope: 1.5,
			level: 1.14
		})
	},
	"agera-rs": {
		trait: "Equilibrado, noble en apoyo",
		engine: "V8 biturbo",
		feel: f(1.06, .6, 1.3, .62, .54, 4.2, .43, 1.05, 1.02, .39, .62, 98),
		voice: v(8, CROSS, 820, {
			turbo: .85,
			brightness: .66,
			growl: 1.25,
			rasp: .95,
			pops: 1.1,
			merge: .3,
			spread: .25,
			lope: 1.2,
			level: 1
		})
	},
	"one-1": {
		trait: "Pegado al suelo, poco derrape",
		engine: "V8 biturbo de alta presión",
		feel: f(1.14, .6, 1.4, .63, .48, 4.6, .45, 1.16, 1.1, .37, .64, 100),
		voice: v(8, CROSS, 960, {
			turbo: .85,
			spool: 1.18,
			brightness: .8,
			pipe: .86,
			growl: 1,
			rasp: 1.3,
			pops: 1.4,
			merge: .45,
			spread: .2,
			lope: 1.2,
			level: .9
		})
	},
	regera: {
		trait: "Empuje continuo, fuerte retención eléctrica",
		engine: "V8 biturbo con motores eléctricos",
		feel: f(.94, .58, 2.1, .6, .55, 3.7, .42, .94, 1, .4, .3, 98),
		voice: v(8, CROSS, 640, {
			turbo: .8,
			spool: .86,
			brightness: .5,
			pipe: 1.25,
			growl: 1.15,
			rasp: .6,
			pops: .4,
			whine: .8,
			whineRatio: 17.5,
			merge: .6,
			spread: .18,
			level: 1.17
		})
	},
	cc850: {
		trait: "Suave y ágil, derrapa con elegancia",
		engine: "V8 biturbo de cigüeñal plano",
		feel: f(1.08, .63, 1.55, .61, .6, 4, .44, .92, .96, .39, .62, 90),
		voice: v(8, ALT, 900, {
			turbo: .75,
			spool: .92,
			brightness: .66,
			pipe: 1.1,
			growl: 1,
			rasp: .8,
			pops: .9,
			merge: .5,
			spread: .12,
			level: 1.16
		})
	},
	gemera: {
		trait: "Pesado y estable, tracción en las cuatro",
		engine: "V8 biturbo híbrido",
		feel: f(.9, .59, 1.8, .63, .5, 3.5, .4, 1.02, 1.05, .42, .5, 92),
		voice: v(8, ALT, 680, {
			turbo: .95,
			spool: .78,
			brightness: .48,
			pipe: 1.32,
			growl: 1.2,
			rasp: .5,
			pops: .4,
			whine: .6,
			whineRatio: 14,
			merge: .7,
			spread: .22,
			level: 1.17
		})
	},
	"jesko-attack": {
		trait: "Dirección afilada y muchísimo apoyo",
		engine: "V8 biturbo de cigüeñal plano, 8.500 rpm",
		feel: f(1.22, .62, 1.35, .63, .5, 5, .47, 1.2, 1.14, .36, .68, 94),
		voice: v(8, ALT, 1180, {
			turbo: .7,
			spool: 1.28,
			brightness: .88,
			pipe: .82,
			growl: .75,
			rasp: 1.35,
			pops: 1.6,
			merge: .25,
			spread: .08,
			lope: 1.2,
			level: .85
		})
	},
	"jesko-absolut": {
		trait: "Largo y sereno, hecho para la recta",
		engine: "V8 biturbo de cigüeñal plano, escape largo",
		feel: f(.96, .56, .95, .64, .52, 3.8, .4, 1.08, 1.12, .36, .7, 104),
		voice: v(8, ALT, 1050, {
			turbo: .8,
			spool: 1.12,
			brightness: .76,
			pipe: .96,
			growl: .9,
			rasp: 1.05,
			pops: .8,
			merge: .75,
			spread: .08,
			level: .91
		})
	},
	"bmw-m3-e30": {
		trait: "Ligero y juguetón, se corrige con dos dedos",
		engine: "Cuatro cilindros atmosférico",
		feel: f(1.12, .66, 1.6, .6, .62, 5, .44, .84, .86, .45, .76, 62),
		voice: v(4, ONE, 980, {
			brightness: .82,
			pipe: .92,
			growl: .8,
			rasp: 1.2,
			pops: .7,
			spread: .09,
			intake: 1.35,
			lope: 1.4,
			level: .91
		})
	},
	"bmw-m1": {
		trait: "Clásico, avisa antes de irse de cola",
		engine: "Seis en línea atmosférico",
		feel: f(.92, .6, 1.5, .59, .58, 3.8, .41, .86, .88, .42, .72, 72),
		voice: v(6, ALT, 860, {
			brightness: .76,
			pipe: 1.12,
			growl: .9,
			rasp: .95,
			pops: .8,
			merge: .8,
			spread: .12,
			intake: 1.3,
			lope: 1.2,
			level: 1.06
		})
	},
	"lamborghini-miura": {
		trait: "Blando y traicionero, cola pesada",
		engine: "V12 transversal con carburadores",
		feel: f(.86, .58, 1.75, .56, .64, 3.4, .4, .76, .8, .43, .7, 84),
		voice: v(12, ALT, 740, {
			brightness: .72,
			pipe: 1.3,
			growl: 1.05,
			rasp: .75,
			pops: 1.7,
			merge: .15,
			spread: .32,
			intake: 1.6,
			lope: 1.8,
			level: .87
		})
	},
	"lamborghini-countach": {
		trait: "Dirección pesada, mucho agarre atrás",
		engine: "V12 longitudinal con carburadores",
		feel: f(.84, .54, 1.7, .58, .53, 3.5, .41, .94, .9, .38, .72, 82),
		voice: v(12, ALT, 940, {
			brightness: .9,
			pipe: 1.06,
			growl: 1.25,
			rasp: 1.1,
			pops: 1.9,
			merge: .1,
			spread: .28,
			intake: 1.5,
			lope: 1.6,
			level: .76
		})
	},
	"bmw-i8": {
		trait: "Dócil, regenera al soltar",
		engine: "Tres cilindros turbo híbrido",
		feel: f(1, .6, 2.2, .62, .46, 3.8, .4, .96, 1.02, .4, .4, 66),
		voice: v(3, ONE, 620, {
			turbo: .6,
			spool: 1.35,
			brightness: .5,
			pipe: .9,
			growl: 1.1,
			rasp: .5,
			pops: .15,
			whine: .75,
			whineRatio: 21,
			spread: .05,
			intake: .7,
			level: 1.32
		})
	},
	"bmw-m4-csl": {
		trait: "Le encanta ir de costado",
		engine: "Seis en línea biturbo",
		feel: f(1.15, .66, 1.35, .62, .66, 4.8, .47, 1.08, 1.06, .43, .55, 74),
		voice: v(6, ALT, 1040, {
			turbo: .75,
			spool: 1.15,
			brightness: .72,
			pipe: .88,
			growl: .95,
			rasp: 1.35,
			pops: 1.9,
			merge: .55,
			spread: .18,
			level: 1.19
		})
	},
	"bmw-m3-gtr": {
		trait: "Auto de circuito: muerde al entrar y sale cruzado",
		engine: "V8 atmosférico de carreras, engranajes rectos",
		feel: f(1.24, .64, 1.75, .6, .6, 5.2, .46, 1.14, 1.08, .4, .74, 78),
		voice: v(8, ALT, 1350, {
			brightness: 1.05,
			pipe: .78,
			growl: .85,
			rasp: 1.45,
			pops: 1.8,
			whine: .95,
			whineRatio: 12.5,
			merge: .2,
			spread: .06,
			intake: 1.1,
			lope: 1.7,
			level: .83
		})
	},
	"ferrari-f40": {
		trait: "Espera el turbo; luego, agárrate",
		engine: "V8 biturbo de los ochenta, soplido tardío",
		feel: f(1.1, .61, 1.45, .59, .64, 5.1, .42, 1.02, .92, .38, .78, 88),
		voice: v(8, ALT, 1080, {
			turbo: .65,
			spool: .72,
			brightness: .78,
			pipe: .94,
			growl: .8,
			rasp: 1.3,
			pops: 2,
			merge: .9,
			spread: .1,
			lope: 1.3,
			level: .9
		})
	},
	"bmw-m5-cs": {
		trait: "Grande, firme y muy seguro",
		engine: "V8 biturbo de cigüeñal cruzado",
		feel: f(.93, .6, 1.4, .64, .54, 3.7, .41, 1, 1.04, .46, .48, 70),
		voice: v(8, ALT, 700, {
			turbo: .9,
			spool: .95,
			brightness: .55,
			pipe: 1.25,
			growl: 1.45,
			rasp: .8,
			pops: 1.4,
			merge: .2,
			spread: .42,
			level: 1.23
		})
	},
	"ferrari-f50": {
		trait: "Preciso y nervioso, casi un F1",
		engine: "V12 atmosférico de competición",
		feel: f(1.2, .6, 1.95, .6, .52, 5.1, .43, 1.18, 1.05, .37, .8, 90),
		voice: v(12, ALT, 1560, {
			brightness: 1.08,
			pipe: .76,
			growl: .6,
			rasp: 1.3,
			pops: 1.1,
			merge: .55,
			spread: .05,
			intake: 1.2,
			lope: 1.2,
			level: .7
		})
	},
	"bugatti-eb110": {
		trait: "Tracción total, imperturbable",
		engine: "V12 con cuatro turbos",
		feel: f(.97, .57, 1.35, .62, .47, 3.7, .4, 1, .98, .39, .66, 94),
		voice: v(12, QUAD, 880, {
			turbo: .85,
			spool: .82,
			brightness: .66,
			pipe: 1.08,
			growl: 1,
			rasp: .8,
			pops: .9,
			merge: .7,
			spread: .2,
			level: 1.04
		})
	},
	"lamborghini-murcielago": {
		trait: "Musculoso, pide manos firmes",
		engine: "V12 atmosférico 6.5",
		feel: f(.95, .57, 1.7, .61, .56, 3.9, .43, 1.06, 1, .39, .72, 92),
		voice: v(12, ALT, 900, {
			brightness: .86,
			pipe: 1.16,
			growl: 1.4,
			rasp: 1,
			pops: 1.6,
			merge: .2,
			spread: .2,
			intake: .8,
			level: .76
		})
	},
	"ferrari-enzo": {
		trait: "Entra en la curva sin dudar",
		engine: "V12 atmosférico a 65°",
		feel: f(1.16, .6, 1.75, .61, .52, 4.6, .44, 1.12, 1.05, .37, .76, 92),
		voice: v(12, ALT, 1380, {
			brightness: .98,
			pipe: .98,
			growl: .7,
			rasp: 1,
			pops: .9,
			merge: .75,
			spread: .05,
			intake: .9,
			level: .82
		})
	},
	"lamborghini-aventador-svj": {
		trait: "Feroz, gira más de lo que parece",
		engine: "V12 atmosférico, escape corto",
		feel: f(1.1, .62, 1.6, .62, .56, 4.5, .47, 1.14, 1.08, .37, .76, 94),
		voice: v(12, ALT, 1120, {
			brightness: .98,
			pipe: .82,
			growl: 1.3,
			rasp: 1.45,
			pops: 2.2,
			merge: .35,
			spread: .18,
			intake: .7,
			level: .6
		})
	},
	"ferrari-daytona-sp3": {
		trait: "Vuela de vueltas y cambia de apoyo rápido",
		engine: "V12 atmosférico, 9.500 rpm",
		feel: f(1.18, .62, 1.8, .6, .57, 4.8, .45, 1.1, 1.04, .37, .82, 96),
		voice: v(12, ALT, 1650, {
			brightness: 1.12,
			pipe: .8,
			growl: .6,
			rasp: 1.15,
			pops: 1.2,
			merge: 1,
			spread: .03,
			intake: 1,
			level: .62
		})
	},
	"lamborghini-veneno": {
		trait: "Rígido como un prototipo",
		engine: "V12 atmosférico de carreras",
		feel: f(1.14, .58, 1.65, .63, .47, 4.4, .45, 1.24, 1.14, .35, .74, 96),
		voice: v(12, ALT, 1240, {
			brightness: .9,
			pipe: .92,
			growl: 1.05,
			rasp: 1.6,
			pops: 1.5,
			merge: .6,
			spread: .14,
			intake: .6,
			level: .61
		})
	},
	"ferrari-laferrari": {
		trait: "Respuesta instantánea",
		engine: "V12 híbrido de 9.250 rpm",
		feel: f(1.2, .61, 2, .6, .55, 4.9, .44, 1.12, 1.08, .36, .55, 96),
		voice: v(12, ALT, 1480, {
			brightness: 1,
			pipe: .88,
			growl: .85,
			rasp: .95,
			pops: .9,
			whine: .8,
			whineRatio: 15.5,
			merge: .95,
			spread: .04,
			intake: .8,
			level: .79
		})
	},
	"bugatti-divo": {
		trait: "Un gigante que aprendió a girar",
		engine: "W16 con cuatro turbos",
		feel: f(1.02, .59, 1.3, .63, .51, 3.9, .45, 1.12, 1.1, .38, .45, 102),
		voice: v(16, QUAD, 720, {
			turbo: .95,
			spool: .68,
			brightness: .56,
			pipe: 1.12,
			growl: 1.3,
			rasp: .8,
			pops: .9,
			merge: .6,
			spread: .3,
			level: .98
		})
	},
	"bugatti-chiron": {
		trait: "Imponente, frena y gira con inercia",
		engine: "W16 con cuatro turbos, 8.0",
		feel: f(.88, .56, 1.1, .64, .49, 3.3, .39, .98, 1.06, .4, .42, 106),
		voice: v(16, QUAD, 560, {
			turbo: 1,
			spool: .6,
			brightness: .46,
			pipe: 1.34,
			growl: 1.5,
			rasp: .5,
			pops: .5,
			merge: .75,
			spread: .3,
			level: 1.35
		})
	},
	"bugatti-centodieci": {
		trait: "Firme y contundente",
		engine: "W16 con cuatro turbos, 1.600 hp",
		feel: f(.98, .58, 1.2, .63, .53, 3.7, .43, 1.08, 1.08, .38, .46, 104),
		voice: v(16, QUAD, 840, {
			turbo: .95,
			spool: .76,
			brightness: .62,
			pipe: .98,
			growl: 1.15,
			rasp: 1.05,
			pops: 1.2,
			merge: .45,
			spread: .25,
			level: .91
		})
	},
	"bugatti-tourbillon": {
		trait: "Fino y elástico, sin turbos",
		engine: "V16 atmosférico híbrido",
		feel: f(1.1, .6, 1.85, .62, .53, 4.1, .44, 1.08, 1.1, .37, .7, 100),
		voice: v(16, ALT, 1420, {
			brightness: 1,
			pipe: .86,
			growl: .85,
			rasp: 1,
			pops: .8,
			whine: .5,
			whineRatio: 13,
			merge: .8,
			spread: .04,
			intake: .9,
			level: .65
		})
	},
	"bmw-m3-csl-e46": {
		trait: "Afilado y liviano, pide que lo exprimas",
		engine: "Seis en línea atmosférico, admisión de carbono",
		feel: f(1.17, .64, 1.75, .61, .6, 4.7, .45, 1.06, 1, .43, .78, 72),
		voice: v(6, ALT, 1120, {
			brightness: .92,
			pipe: .96,
			growl: .8,
			rasp: 1.4,
			pops: 1.1,
			merge: .6,
			spread: .08,
			intake: 1.7,
			lope: 1.3,
			level: .8
		})
	},
	"bmw-m3-gtr-race": {
		trait: "Purasangre de resistencia, ágil y seco",
		engine: "V8 atmosférico de competición, escape lateral",
		feel: f(1.26, .63, 1.9, .6, .56, 5.3, .46, 1.2, 1.12, .38, .79, 82),
		voice: v(8, ALT, 1500, {
			brightness: 1.12,
			pipe: .72,
			growl: .95,
			rasp: 1.6,
			pops: 2,
			whine: 1.2,
			whineRatio: 11.3,
			merge: .12,
			spread: .08,
			intake: 1.3,
			lope: 1.9,
			level: .67
		})
	},
	"bmw-m5-e60": {
		trait: "Sedán de familia con alma de circuito",
		engine: "V10 atmosférico de 8.250 rpm",
		feel: f(.96, .61, 1.7, .62, .58, 3.9, .42, .97, .97, .46, .8, 74),
		voice: v(10, ALT, 1240, {
			brightness: .9,
			pipe: 1,
			growl: 1,
			rasp: 1.1,
			pops: 1,
			merge: .45,
			spread: .14,
			intake: 1,
			level: .82
		})
	},
	"bmw-m4-gts": {
		trait: "Tenso, con alerón y trompa pegada",
		engine: "Seis en línea biturbo con inyección de agua",
		feel: f(1.18, .63, 1.4, .62, .57, 4.7, .46, 1.15, 1.1, .42, .6, 76),
		voice: v(6, ALT, 1180, {
			turbo: .7,
			spool: 1.25,
			brightness: .8,
			pipe: .84,
			growl: .8,
			rasp: 1.55,
			pops: 2.1,
			merge: .4,
			spread: .12,
			level: 1.16
		})
	},
	"bmw-m3-e92": {
		trait: "Bajo y duro, le gusta ir cruzado",
		engine: "V8 atmosférico de 8.300 rpm",
		feel: f(1.08, .67, 1.65, .61, .65, 4.6, .46, 1.25, .95, .41, .79, 74),
		voice: v(8, ALT, 1080, {
			brightness: .88,
			pipe: .96,
			growl: 1.05,
			rasp: 1.15,
			pops: 1.3,
			merge: .5,
			spread: .2,
			intake: .95,
			level: .88
		})
	},
	"bugatti-atlantic": {
		trait: "Una joya de museo: suave y muy delicada",
		engine: "Ocho en línea con compresor mecánico",
		feel: f(.84, .6, 1.85, .55, .63, 3.3, .39, .72, .76, .47, .66, 80),
		voice: v(8, ONE, 520, {
			brightness: .46,
			pipe: 1.4,
			growl: .8,
			rasp: .55,
			pops: .6,
			whine: .7,
			whineRatio: 6.5,
			merge: .8,
			spread: .28,
			intake: 1.2,
			lope: 1.9,
			level: .98
		})
	},
	"bugatti-veyron": {
		trait: "Pesado y sereno, empuja sin fin",
		engine: "W16 con cuatro turbos, 1.001 CV",
		feel: f(.86, .55, 1.15, .64, .47, 3.4, .38, .95, 1.03, .41, .4, 104),
		voice: v(16, QUAD, 500, {
			turbo: 1,
			spool: .54,
			brightness: .42,
			pipe: 1.42,
			growl: 1.35,
			rasp: .42,
			pops: .4,
			merge: .85,
			spread: .22,
			level: 1.35
		})
	},
	"bugatti-voiture-noire": {
		trait: "Elegancia larga, aplomo de gran turismo",
		engine: "W16 con cuatro turbos y seis salidas de escape",
		feel: f(.92, .57, 1.15, .64, .5, 3.5, .41, 1.03, 1.09, .39, .44, 107),
		voice: v(16, QUAD, 660, {
			turbo: .85,
			spool: .64,
			brightness: .52,
			pipe: 1.24,
			growl: 1.4,
			rasp: .62,
			pops: .7,
			merge: .95,
			spread: .36,
			level: 1.03
		})
	},
	"bugatti-bolide": {
		trait: "Solo pista: brutal, plano y sin perdón",
		engine: "W16 de circuito con escape directo",
		feel: f(1.2, .58, 1.5, .63, .46, 4.7, .46, 1.28, 1.18, .35, .5, 104),
		voice: v(16, QUAD, 980, {
			turbo: .8,
			spool: .88,
			brightness: .74,
			pipe: .9,
			growl: 1.45,
			rasp: 1.4,
			pops: 1.8,
			merge: .25,
			spread: .26,
			level: .75
		})
	},
	"ferrari-250-gto": {
		trait: "Se conduce con el acelerador, a la antigua",
		engine: "V12 Colombo de tres litros con seis carburadores",
		feel: f(.98, .63, 1.7, .57, .65, 4, .42, .8, .84, .42, .74, 82),
		voice: v(12, ALT, 1160, {
			brightness: .84,
			pipe: 1.14,
			growl: .75,
			rasp: .9,
			pops: 1.5,
			merge: .3,
			spread: .22,
			intake: 1.7,
			lope: 1.7,
			level: .74
		})
	},
	"ferrari-testarossa": {
		trait: "Ancha de caderas, gira con calma",
		engine: "Doce cilindros planos",
		feel: f(.88, .56, 1.55, .58, .55, 3.6, .4, .9, .9, .37, .72, 86),
		voice: v(12, ALT, 800, {
			brightness: .74,
			pipe: 1.24,
			growl: .9,
			rasp: .7,
			pops: 1,
			merge: .9,
			spread: .14,
			intake: 1.1,
			lope: 1.2,
			level: .87
		})
	},
	"ferrari-458-speciale": {
		trait: "Baila de apoyo en apoyo, muy comunicativo",
		engine: "V8 atmosférico de 9.000 rpm",
		feel: f(1.21, .63, 1.85, .6, .61, 5, .46, 1.09, 1.03, .38, .84, 84),
		voice: v(8, ALT, 1460, {
			brightness: 1.08,
			pipe: .84,
			growl: .7,
			rasp: 1.1,
			pops: 1.3,
			merge: .85,
			spread: .05,
			intake: 1.15,
			level: .82
		})
	},
	"ferrari-488-pista": {
		trait: "Obediente hasta cuando va de lado",
		engine: "V8 biturbo de 720 CV",
		feel: f(1.19, .62, 1.45, .61, .6, 4.9, .47, 1.13, 1.09, .37, .6, 88),
		voice: v(8, ALT, 1260, {
			turbo: .6,
			spool: 1.32,
			brightness: .86,
			pipe: .86,
			growl: .75,
			rasp: 1.25,
			pops: 1.7,
			merge: .7,
			spread: .12,
			level: .93
		})
	},
	"ferrari-sf90": {
		trait: "Sale disparado, tres motores jalan adelante y atrás",
		engine: "V8 biturbo híbrido enchufable",
		feel: f(1.12, .61, 2.05, .61, .52, 4.5, .43, 1.07, 1.09, .38, .48, 90),
		voice: v(8, ALT, 1020, {
			turbo: .7,
			spool: 1.2,
			brightness: .7,
			pipe: .98,
			growl: .75,
			rasp: .85,
			pops: .8,
			whine: .7,
			whineRatio: 18.5,
			merge: .9,
			spread: .1,
			level: 1.06
		})
	},
	"ferrari-f80": {
		trait: "Quirúrgico: donde apuntas, va",
		engine: "V6 biturbo híbrido derivado de Le Mans",
		feel: f(1.25, .61, 2.1, .6, .49, 5.1, .46, 1.23, 1.16, .35, .52, 94),
		voice: v(6, ALT, 1420, {
			turbo: .75,
			spool: 1.4,
			brightness: .86,
			pipe: .8,
			growl: .7,
			rasp: 1,
			pops: 1,
			whine: .85,
			whineRatio: 16.2,
			merge: .3,
			spread: .06,
			level: 1.21
		})
	},
	"lamborghini-diablo-gt": {
		trait: "Ancho y salvaje, exige respeto",
		engine: "V12 atmosférico de seis litros, admisión en el techo",
		feel: f(.93, .57, 1.75, .59, .61, 4.1, .42, 1.08, .96, .38, .74, 90),
		voice: v(12, ALT, 1010, {
			brightness: .92,
			pipe: 1.02,
			growl: 1.35,
			rasp: 1.25,
			pops: 1.9,
			merge: .15,
			spread: .24,
			intake: 1.15,
			lope: 1.4,
			level: .65
		})
	},
	"lamborghini-gallardo": {
		trait: "Compacto, tracciona como un gato",
		engine: "V10 atmosférico con tracción integral",
		feel: f(1.11, .6, 1.7, .61, .5, 4.6, .43, 1.09, 1.01, .38, .77, 86),
		voice: v(10, ALT, 1090, {
			brightness: .96,
			pipe: .9,
			growl: 1.25,
			rasp: 1.35,
			pops: 1.7,
			merge: .25,
			spread: .22,
			intake: .9,
			level: .71
		})
	},
	"lamborghini-sesto-elemento": {
		trait: "Pluma de carbono, cambia de idea al instante",
		engine: "V10 atmosférico en un chasis de menos de una tonelada",
		feel: f(1.27, .62, 1.6, .61, .48, 5.4, .46, 1.22, 1.1, .35, .75, 84),
		voice: v(10, ALT, 1340, {
			brightness: 1.06,
			pipe: .78,
			growl: 1.1,
			rasp: 1.65,
			pops: 2.2,
			merge: .1,
			spread: .16,
			intake: .8,
			level: .62
		})
	},
	"lamborghini-sian": {
		trait: "Relámpago verde, empujón eléctrico al salir",
		engine: "V12 atmosférico con supercondensador",
		feel: f(1.09, .6, 1.95, .62, .53, 4.3, .45, 1.1, 1.09, .37, .68, 95),
		voice: v(12, ALT, 1060, {
			brightness: .94,
			pipe: .9,
			growl: 1.15,
			rasp: 1.2,
			pops: 1.7,
			whine: .55,
			whineRatio: 19.5,
			merge: .5,
			spread: .16,
			intake: .6,
			level: .66
		})
	},
	"lamborghini-huracan-sto": {
		trait: "Carreras con patente, clava la trompa",
		engine: "V10 atmosférico heredado del Super Trofeo",
		feel: f(1.23, .61, 1.75, .62, .53, 4.9, .47, 1.19, 1.13, .36, .79, 82),
		voice: v(10, ALT, 1460, {
			brightness: 1.02,
			pipe: .84,
			growl: .9,
			rasp: 1.5,
			pops: 2.1,
			merge: .35,
			spread: .1,
			intake: .85,
			level: .63
		})
	},
	"lamborghini-aventador-sdc": {
		trait: "Preparado de taller: más ancho y rabioso",
		engine: "V12 atmosférico con escape abierto",
		feel: f(1.12, .63, 1.5, .61, .6, 4.7, .47, 1.21, 1.05, .36, .77, 92),
		voice: v(12, ALT, 1200, {
			brightness: 1.02,
			pipe: .76,
			growl: 1.45,
			rasp: 1.65,
			pops: 2.6,
			merge: .05,
			spread: .25,
			intake: .55,
			lope: 1.2,
			level: .66
		})
	},
	"lamborghini-centenario": {
		trait: "Dirección en las cuatro ruedas, gira cerrado",
		engine: "V12 atmosférico de 770 CV",
		feel: f(1.16, .66, 1.65, .62, .51, 4.4, .46, 1.13, 1.07, .37, .76, 95),
		voice: v(12, ALT, 1300, {
			brightness: .96,
			pipe: .86,
			growl: 1.1,
			rasp: 1.3,
			pops: 1.9,
			merge: .45,
			spread: .11,
			intake: .75,
			level: .62
		})
	},
	"lamborghini-revuelto": {
		trait: "Moderno y preciso pese a su tamaño",
		engine: "V12 atmosférico con tres motores eléctricos",
		feel: f(1.13, .61, 2.05, .61, .54, 4.4, .45, 1.08, 1.1, .37, .66, 94),
		voice: v(12, ALT, 1580, {
			brightness: 1,
			pipe: .84,
			growl: .95,
			rasp: 1.2,
			pops: 1.4,
			whine: .65,
			whineRatio: 17,
			merge: .7,
			spread: .09,
			intake: .7,
			level: .72
		})
	},
	"mclaren-f1": {
		trait: "Puesto central, sin ayudas y muy veloz",
		engine: "V12 atmosférico de BMW, bahía forrada en oro",
		feel: f(1.07, .6, 1.8, .6, .6, 4.4, .42, .99, .95, .38, .73, 100),
		voice: v(12, ALT, 1260, {
			brightness: .88,
			pipe: 1.02,
			growl: .95,
			rasp: .85,
			pops: 1,
			merge: .4,
			spread: .12,
			intake: 1.6,
			lope: 1.1,
			level: .76
		})
	},
	"mclaren-720s": {
		trait: "Flota sobre el asfalto, muy intuitivo",
		engine: "V8 biturbo de cuatro litros",
		feel: f(1.16, .62, 1.35, .61, .58, 4.6, .44, .93, 1.02, .37, .56, 88),
		voice: v(8, ALT, 960, {
			turbo: .9,
			spool: 1.22,
			brightness: .7,
			pipe: .92,
			growl: .85,
			rasp: 1.1,
			pops: 1.3,
			merge: .65,
			spread: .16,
			level: .96
		})
	},
	"mclaren-speedtail": {
		trait: "Gota de agua: corre recto como una flecha",
		engine: "V8 biturbo híbrido, carrocería alargada",
		feel: f(.97, .56, 1.05, .63, .53, 3.8, .4, 1.02, 1.08, .37, .55, 104),
		voice: v(8, ALT, 780, {
			turbo: .85,
			spool: 1.08,
			brightness: .6,
			pipe: 1.06,
			growl: .7,
			rasp: .7,
			pops: .5,
			whine: .75,
			whineRatio: 15,
			merge: .9,
			spread: .08,
			level: 1.03
		})
	},
	"mclaren-solus-gt": {
		trait: "Monoplaza con techo, apoyo descomunal",
		engine: "V10 atmosférico de más de 10.000 rpm",
		feel: f(1.3, .61, 2.15, .59, .47, 5.5, .47, 1.3, 1.2, .34, .86, 92),
		voice: v(10, ALT, 1720, {
			brightness: 1.18,
			pipe: .72,
			growl: .65,
			rasp: 1.35,
			pops: 1.5,
			whine: .6,
			whineRatio: 10.4,
			merge: .8,
			spread: .04,
			intake: 1.2,
			level: .6
		})
	},
	"mclaren-w1": {
		trait: "Todo a las ruedas traseras, sin red",
		engine: "V8 biturbo híbrido de 1.275 CV",
		feel: f(1.22, .62, 1.9, .6, .56, 5, .47, 1.21, 1.15, .35, .54, 98),
		voice: v(8, ALT, 1140, {
			turbo: .8,
			spool: 1.34,
			brightness: .84,
			pipe: .84,
			growl: .8,
			rasp: 1.2,
			pops: 1.1,
			whine: .8,
			whineRatio: 13.6,
			merge: .55,
			spread: .14,
			level: .89
		})
	},
	"mclaren-p1": {
		trait: "Batería y turbo juntos, patada seca",
		engine: "V8 biturbo con motor eléctrico",
		feel: f(1.18, .61, 1.8, .61, .53, 4.8, .42, 1.16, 1.11, .36, .5, 92),
		voice: v(8, ALT, 760, {
			turbo: 1,
			spool: 1.05,
			brightness: .74,
			pipe: .9,
			growl: .95,
			rasp: 1.2,
			pops: 1.5,
			whine: .65,
			whineRatio: 20.5,
			merge: .35,
			spread: .26,
			level: .93
		})
	},
	"mclaren-675lt": {
		trait: "Cola larga: firme atrás, vivo adelante",
		engine: "V8 biturbo de 3,8 litros",
		feel: f(1.2, .62, 1.5, .61, .59, 4.8, .45, 1.17, 1.07, .37, .58, 86),
		voice: v(8, ALT, 1100, {
			turbo: .8,
			spool: 1.1,
			brightness: .82,
			pipe: .88,
			growl: 1,
			rasp: 1.45,
			pops: 1.9,
			merge: .2,
			spread: .14,
			level: .86
		})
	},
	"mclaren-765lt": {
		trait: "Nervio puro, reacciona al pensamiento",
		engine: "V8 biturbo con cuatro salidas de titanio",
		feel: f(1.24, .62, 1.4, .61, .57, 5.1, .46, 1.2, 1.12, .36, .59, 84),
		voice: v(8, ALT, 1220, {
			turbo: .85,
			spool: 1.38,
			brightness: .9,
			pipe: .82,
			growl: .95,
			rasp: 1.6,
			pops: 2.2,
			merge: .3,
			spread: .18,
			level: .81
		})
	},
	"mclaren-senna": {
		trait: "Frena tarde, gira plano, sin adornos",
		engine: "V8 biturbo para tiempo de vuelta",
		feel: f(1.26, .61, 1.55, .62, .5, 5.2, .47, 1.26, 1.17, .35, .6, 86),
		voice: v(8, ALT, 1450, {
			turbo: 1,
			spool: 1.16,
			brightness: .92,
			pipe: .72,
			growl: 1.15,
			rasp: 1.7,
			pops: 1.6,
			merge: .8,
			spread: .1,
			level: .77
		})
	},
	"nissan-240z": {
		trait: "Morro largo y cola alegre",
		engine: "Seis en línea con dos carburadores",
		feel: f(.97, .64, 1.6, .57, .63, 4.2, .42, .79, .82, .44, .7, 64),
		voice: v(6, ALT, 700, {
			brightness: .66,
			pipe: 1.2,
			growl: .85,
			rasp: .8,
			pops: 1.1,
			merge: .7,
			spread: .2,
			intake: 1.5,
			lope: 1.6,
			level: 1.19
		})
	},
	"nissan-gtr-r32": {
		trait: "Godzilla: entra neutro y sale jalando",
		engine: "Seis en línea biturbo RB26",
		feel: f(1.05, .62, 1.45, .61, .54, 4.4, .43, .98, .97, .43, .68, 68),
		voice: v(6, ALT, 900, {
			turbo: .75,
			spool: .84,
			brightness: .72,
			pipe: 1.04,
			growl: .95,
			rasp: 1,
			pops: 1.2,
			merge: .75,
			spread: .12,
			intake: .8,
			lope: 1.1,
			level: 1.17
		})
	},
	"nissan-gtr-r33": {
		trait: "Largo y aplomado, seguro en lo rápido",
		engine: "Seis en línea biturbo RB26 con diferencial activo",
		feel: f(.99, .6, 1.4, .62, .52, 4, .42, 1.01, 1, .42, .67, 70),
		voice: v(6, ALT, 720, {
			turbo: .85,
			spool: .9,
			brightness: .68,
			pipe: 1.12,
			growl: 1.05,
			rasp: .85,
			pops: 1,
			merge: .6,
			spread: .22,
			intake: .75,
			level: 1.15
		})
	},
	"nissan-gtr-r34": {
		trait: "Compacto y firme, todo electrónica útil",
		engine: "Seis en línea biturbo RB26, caja de seis",
		feel: f(1.09, .62, 1.5, .62, .55, 4.5, .44, 1.07, 1.05, .42, .66, 70),
		voice: v(6, ALT, 1e3, {
			turbo: .95,
			spool: 1,
			brightness: .8,
			pipe: .98,
			growl: 1.1,
			rasp: 1.25,
			pops: 1.7,
			merge: .45,
			spread: .14,
			intake: .7,
			level: .99
		})
	},
	"nissan-silvia-s15": {
		trait: "Nacida para derrapar, equilibrio perfecto",
		engine: "Cuatro cilindros dos litros, SR20",
		feel: f(1.14, .69, 1.45, .6, .655, 4.95, .47, .95, .94, .43, .72, 62),
		voice: v(4, ONE, 820, {
			turbo: .35,
			spool: 1.1,
			brightness: .74,
			pipe: 1.02,
			growl: .95,
			rasp: 1.1,
			pops: 1.2,
			spread: .12,
			intake: 1,
			lope: 1.1,
			level: .86
		})
	},
	"nissan-350z": {
		trait: "Robusto, cómodo de costado",
		engine: "V6 atmosférico de 3,5 litros",
		feel: f(1.02, .66, 1.5, .61, .64, 4.3, .45, 1, .96, .42, .66, 66),
		voice: v(6, ALT, 780, {
			brightness: .7,
			pipe: 1.08,
			growl: 1.2,
			rasp: 1.3,
			pops: 1,
			merge: .2,
			spread: .3,
			intake: .9,
			level: 1.07
		})
	},
	"nissan-370z": {
		trait: "Corto entre ejes, muy rápido de reacciones",
		engine: "V6 atmosférico de 3,7 litros",
		feel: f(1.1, .65, 1.55, .61, .63, 4.7, .45, 1.05, 1.01, .42, .71, 68),
		voice: v(6, ALT, 880, {
			brightness: .78,
			pipe: 1,
			growl: 1.15,
			rasp: 1.45,
			pops: 1.2,
			merge: .3,
			spread: .26,
			intake: 1,
			level: .92
		})
	},
	"nissan-gtr-nismo": {
		trait: "Computadora con turbos: imposible fallar",
		engine: "V6 biturbo VR38 armado a mano",
		feel: f(1.08, .6, 1.35, .63, .5, 4.2, .44, 1.14, 1.12, .41, .5, 76),
		voice: v(6, ALT, 740, {
			turbo: 1,
			spool: 1.18,
			brightness: .62,
			pipe: 1.02,
			growl: 1.35,
			rasp: 1,
			pops: 1.3,
			whine: .35,
			whineRatio: 9.8,
			merge: .5,
			spread: .24,
			level: 1.19
		})
	},
	"nissan-300zx": {
		trait: "Gran turismo de los noventa, estable",
		engine: "V6 biturbo de tres litros",
		feel: f(.95, .62, 1.4, .6, .57, 4, .42, .92, .93, .41, .62, 68),
		voice: v(6, ALT, 660, {
			turbo: .7,
			spool: .88,
			brightness: .6,
			pipe: 1.16,
			growl: 1.1,
			rasp: .9,
			pops: .8,
			merge: .55,
			spread: .22,
			level: 1.31
		})
	},
	"pagani-zonda-c12": {
		trait: "Artesanal y noble, avisa todo",
		engine: "V12 AMG de seis litros",
		feel: f(1.04, .61, 1.7, .6, .59, 4.3, .42, 1, .97, .38, .7, 88),
		voice: v(12, ALT, 980, {
			brightness: .8,
			pipe: 1.18,
			growl: 1.2,
			rasp: .8,
			pops: 1.2,
			merge: .35,
			spread: .18,
			intake: 1,
			lope: 1.1,
			level: .94
		})
	},
	"pagani-zonda-cinque": {
		trait: "Ligera y tensa, muerde en curva",
		engine: "V12 AMG de 7,3 litros con caja secuencial",
		feel: f(1.2, .61, 1.8, .6, .55, 4.8, .46, 1.18, 1.09, .36, .73, 90),
		voice: v(12, ALT, 1100, {
			brightness: .94,
			pipe: .96,
			growl: 1.1,
			rasp: 1.15,
			pops: 1.6,
			merge: .6,
			spread: .14,
			intake: .9,
			level: .66
		})
	},
	"pagani-zonda-r": {
		trait: "Sin matrícula ni modales, puro circuito",
		engine: "V12 AMG de carreras, escape cerámico",
		feel: f(1.27, .6, 2, .6, .49, 5.3, .47, 1.27, 1.18, .35, .78, 90),
		voice: v(12, ALT, 1430, {
			brightness: 1.1,
			pipe: .8,
			growl: 1,
			rasp: 1.5,
			pops: 2,
			whine: .9,
			whineRatio: 12,
			merge: .3,
			spread: .06,
			intake: .9,
			level: .69
		})
	},
	"pagani-zonda-revolucion": {
		trait: "Alerón activo y reflejos de insecto",
		engine: "V12 AMG de carreras, 800 CV",
		feel: f(1.29, .6, 2.05, .6, .5, 5.4, .47, 1.29, 1.19, .34, .8, 92),
		voice: v(12, ALT, 1540, {
			brightness: 1.16,
			pipe: .74,
			growl: .9,
			rasp: 1.6,
			pops: 2.3,
			whine: 1.1,
			whineRatio: 13.4,
			merge: .5,
			spread: .05,
			intake: .8,
			level: .5
		})
	},
	"pagani-huayra-bc": {
		trait: "Aletas que se mueven solas, tacto fino",
		engine: "V12 biturbo de AMG",
		feel: f(1.15, .61, 1.5, .61, .56, 4.5, .45, 1.12, 1.1, .36, .46, 92),
		voice: v(12, ALT, 720, {
			turbo: .95,
			spool: .78,
			brightness: .62,
			pipe: 1.2,
			growl: 1.05,
			rasp: .75,
			pops: 1.3,
			merge: .55,
			spread: .18,
			level: .96
		})
	},
	"pagani-huayra-r": {
		trait: "Carga aerodinámica y grito de los ochenta",
		engine: "V12 atmosférico HWA de 9.000 rpm",
		feel: f(1.28, .61, 2.1, .59, .5, 5.3, .47, 1.29, 1.2, .34, .83, 94),
		voice: v(12, ALT, 1700, {
			brightness: 1.16,
			pipe: .78,
			growl: .7,
			rasp: 1.4,
			pops: 1.7,
			whine: .45,
			whineRatio: 14.4,
			merge: .65,
			spread: .05,
			intake: 1.3,
			level: .56
		})
	},
	"pagani-utopia": {
		trait: "Elegante, con palanca manual y mucho par",
		engine: "V12 biturbo de AMG con caja manual",
		feel: f(.98, .62, 1.6, .61, .63, 4.2, .41, 1.01, 1.04, .37, .47, 94),
		voice: v(12, ALT, 620, {
			turbo: .8,
			spool: .7,
			brightness: .54,
			pipe: 1.3,
			growl: 1.15,
			rasp: .6,
			pops: .9,
			merge: .75,
			spread: .24,
			intake: .6,
			level: 1.04
		})
	},
	"porsche-911-rs-72": {
		trait: "Motor colgado atrás: suelta gas y verás",
		engine: "Bóxer de seis cilindros refrigerado por aire",
		feel: f(1.06, .63, 1.65, .56, .64, 4.8, .41, .85, .87, .43, .75, 66),
		voice: v(6, ALT, 1040, {
			brightness: .86,
			pipe: .94,
			growl: .7,
			rasp: 1.25,
			pops: 1.2,
			merge: .25,
			spread: .3,
			intake: 1.4,
			lope: 1.7,
			level: 1.09
		})
	},
	"porsche-959": {
		trait: "Adelantado a su época, sereno en todo",
		engine: "Bóxer biturbo secuencial con tracción integral",
		feel: f(1.01, .59, 1.35, .6, .5, 4, .41, .97, 1, .4, .64, 84),
		voice: v(6, ALT, 760, {
			turbo: .8,
			spool: .8,
			brightness: .68,
			pipe: 1.1,
			growl: .85,
			rasp: .85,
			pops: .9,
			merge: .4,
			spread: .26,
			intake: .6,
			lope: 1.2,
			level: 1.35
		})
	},
	"porsche-911-gt1": {
		trait: "De Le Mans a la calle, casi sin cambios",
		engine: "Bóxer biturbo central de carreras",
		feel: f(1.17, .57, 1.55, .61, .5, 4.5, .44, 1.2, 1.12, .35, .63, 88),
		voice: v(6, ALT, 1240, {
			turbo: .9,
			spool: .96,
			brightness: .84,
			pipe: .88,
			growl: .9,
			rasp: 1.35,
			pops: 1.6,
			whine: .4,
			whineRatio: 10.8,
			merge: .2,
			spread: .16,
			level: 1.26
		})
	},
	"porsche-carrera-gt": {
		trait: "Sin control de tracción: respeto absoluto",
		engine: "V10 atmosférico pensado para Le Mans",
		feel: f(1.17, .6, 1.95, .6, .58, 5, .43, 1.11, 1.02, .36, .8, 94),
		voice: v(10, ALT, 1600, {
			brightness: 1.1,
			pipe: .86,
			growl: .65,
			rasp: .95,
			pops: .9,
			merge: .95,
			spread: .04,
			intake: 1.35,
			level: .83
		})
	},
	"porsche-911-gt2-rs": {
		trait: "Empuje bestial desde el eje trasero",
		engine: "Bóxer biturbo de 700 CV",
		feel: f(1.17, .61, 1.4, .61, .5, 4.6, .43, 1.22, 1.15, .39, .55, 86),
		voice: v(6, ALT, 1180, {
			turbo: 1,
			spool: 1.12,
			brightness: .76,
			pipe: .9,
			growl: .9,
			rasp: 1.2,
			pops: 1.6,
			merge: .15,
			spread: .34,
			level: 1.24
		})
	},
	"porsche-918": {
		trait: "Tracciona en silencio, luego ruge",
		engine: "V8 atmosférico híbrido con escapes arriba",
		feel: f(1.14, .62, 2.15, .61, .55, 4.7, .47, 1.13, 1.13, .37, .6, 90),
		voice: v(8, ALT, 1540, {
			brightness: 1.02,
			pipe: .9,
			growl: .8,
			rasp: 1.05,
			pops: 1,
			whine: .7,
			whineRatio: 16.8,
			merge: .45,
			spread: .1,
			intake: .9,
			level: .9
		})
	},
	"porsche-911-gt3-rs": {
		trait: "Alerón enorme, adherencia de prototipo",
		engine: "Bóxer atmosférico de 9.000 rpm",
		feel: f(1.25, .62, 1.8, .61, .52, 5.1, .47, 1.24, 1.17, .38, .83, 80),
		voice: v(6, ALT, 1500, {
			brightness: 1.06,
			pipe: .82,
			growl: .75,
			rasp: 1.5,
			pops: 1.3,
			merge: .35,
			spread: .12,
			intake: 1.4,
			level: .83
		})
	},
	"toyota-ae86": {
		trait: "Liviano como hoja, danza en la montaña",
		engine: "Cuatro cilindros 4A-GE de 16 válvulas",
		feel: f(1.16, .7, 1.7, .59, .65, 4.95, .45, .82, .85, .44, .8, 58),
		voice: v(4, ONE, 1140, {
			brightness: .94,
			pipe: .84,
			growl: .6,
			rasp: 1.4,
			pops: .9,
			spread: .06,
			intake: 1.6,
			lope: 1.2,
			level: .89
		})
	},
	"toyota-supra-mk4": {
		trait: "Noble y musculosa, aguanta de todo",
		engine: "Seis en línea 2JZ de tres litros",
		feel: f(1, .64, 1.5, .61, .62, 4.2, .45, .98, .98, .42, .68, 70),
		voice: v(6, ALT, 1160, {
			turbo: .25,
			spool: .95,
			brightness: .76,
			pipe: .92,
			growl: .8,
			rasp: 1.4,
			pops: 1.4,
			merge: .08,
			spread: .2,
			intake: 1.2,
			level: 1.15
		})
	},
	"toyota-gr-supra": {
		trait: "Corto y ancho, rota sobre su eje",
		engine: "Seis en línea turbo de tres litros",
		feel: f(1.13, .65, 1.35, .62, .63, 4.8, .46, 1.07, 1.06, .41, .48, 72),
		voice: v(6, ALT, 860, {
			turbo: .65,
			spool: 1.06,
			brightness: .66,
			pipe: 1.06,
			growl: .9,
			rasp: 1.15,
			pops: 2,
			merge: .95,
			spread: .12,
			level: 1.24
		})
	},
	"toyota-gr-yaris": {
		trait: "Cohete de bolsillo, tracción de rally",
		engine: "Tres cilindros turbo de 1,6 litros",
		feel: f(1.18, .66, 1.5, .62, .53, 4.9, .44, 1.05, 1.03, .47, .52, 60),
		voice: v(3, ONE, 900, {
			turbo: .8,
			spool: 1.45,
			brightness: .78,
			pipe: .82,
			growl: 1.05,
			rasp: 1.1,
			pops: 1.5,
			spread: .1,
			intake: .8,
			level: 1.13
		})
	},
	"toyota-gr-corolla": {
		trait: "Familiar por fuera, rally por dentro",
		engine: "Tres cilindros turbo con triple escape",
		feel: f(1.07, .65, 1.45, .62, .56, 4.5, .43, 1.02, 1.02, .46, .53, 62),
		voice: v(3, ONE, 740, {
			turbo: .9,
			spool: 1.24,
			brightness: .66,
			pipe: .96,
			growl: 1.35,
			rasp: .95,
			pops: 1.8,
			spread: .16,
			intake: .6,
			level: 1.12
		})
	},
	"toyota-celica-gt4": {
		trait: "De tramo en tramo, nunca pierde pie",
		engine: "Cuatro cilindros turbo 3S-GTE",
		feel: f(1.03, .63, 1.45, .61, .55, 4.3, .42, .94, .95, .45, .58, 62),
		voice: v(4, ONE, 700, {
			turbo: .85,
			spool: .92,
			brightness: .62,
			pipe: 1.12,
			growl: 1.15,
			rasp: .9,
			pops: 1.5,
			spread: .14,
			intake: .6,
			lope: 1.1,
			level: .98
		})
	},
	"toyota-mr2": {
		trait: "Motor central: ágil y con mal genio",
		engine: "Cuatro cilindros turbo central",
		feel: f(1.15, .62, 1.5, .58, .61, 5, .42, .93, .91, .4, .62, 64),
		voice: v(4, ONE, 900, {
			turbo: .7,
			spool: 1.08,
			brightness: .7,
			pipe: .94,
			growl: .9,
			rasp: 1.25,
			pops: 1.6,
			spread: .18,
			intake: .85,
			lope: 1.3,
			level: 1.01
		})
	},
	"aston-db5": {
		trait: "Caballero de cuello blanco, se balancea con gracia",
		engine: "Seis en línea de cuatro litros con carburadores Weber",
		feel: f(.89, .61, 1.65, .57, .6, 3.5, .41, .77, .81, .44, .65, 72),
		voice: v(6, ALT, 620, {
			turbo: 0,
			spool: 1,
			brightness: .6,
			pipe: 1.28,
			growl: 1,
			rasp: .7,
			pops: 1.2,
			whine: 0,
			whineRatio: 8,
			merge: .5,
			spread: .28,
			intake: 1.6,
			lope: 1.6,
			level: 1.05
		})
	},
	"aston-dbs": {
		trait: "Elegante y firme, se acuesta parejo en la curva",
		engine: "V12 atmosférico de 5,9 litros",
		feel: f(.98, .6, 1.55, .61, .57, 3.9, .42, 1.01, 1.02, .42, .71, 82),
		voice: v(12, ALT, 820, {
			turbo: 0,
			spool: 1,
			brightness: .76,
			pipe: 1.18,
			growl: 1.15,
			rasp: .9,
			pops: 1.2,
			whine: 0,
			whineRatio: 8,
			merge: .45,
			spread: .16,
			intake: .9,
			lope: 1,
			level: .72
		})
	},
	"aston-one-77": {
		trait: "Escultura musculosa, exige manos finas",
		engine: "V12 atmosférico de 7,3 litros hecho por Cosworth",
		feel: f(1.05, .6, 1.7, .61, .58, 4.2, .43, 1.09, 1.05, .39, .73, 90),
		voice: v(12, ALT, 1214, {
			turbo: 0,
			spool: 1,
			brightness: .77,
			pipe: 1.15,
			growl: 1.32,
			rasp: 1.04,
			pops: 1.4,
			whine: 0,
			whineRatio: 7.46,
			merge: .54,
			spread: .22,
			intake: .97,
			lope: 1,
			level: .59
		})
	},
	"aston-victor": {
		trait: "Bruto de otra época con agarre de hoy",
		engine: "V12 atmosférico de 848 CV con caja manual",
		feel: f(1.07, .61, 1.85, .61, .61, 4.4, .44, 1.15, 1.1, .38, .75, 92),
		voice: v(12, ALT, 1299, {
			turbo: 0,
			spool: 1,
			brightness: .97,
			pipe: 1.17,
			growl: 1.36,
			rasp: 1.07,
			pops: 1.8,
			whine: 0,
			whineRatio: 7.8,
			merge: .42,
			spread: .05,
			intake: 1.13,
			lope: 1.25,
			level: .59
		})
	},
	"aston-v12-vantage": {
		trait: "Corto, ancho y con ganas de pelear",
		engine: "V12 biturbo de 5,2 litros",
		feel: f(1.11, .62, 1.4, .62, .61, 4.5, .46, 1.1, 1.07, .41, .47, 80),
		voice: v(12, ALT, 770, {
			turbo: .8,
			spool: .92,
			brightness: .7,
			pipe: 1.06,
			growl: 1.3,
			rasp: 1.1,
			pops: 1.9,
			whine: 0,
			whineRatio: 8,
			merge: .4,
			spread: .22,
			intake: .5,
			lope: 1,
			level: .68
		})
	},
	"aston-valkyrie": {
		trait: "Ala con ruedas: mientras más rápido, más pega",
		engine: "V12 Cosworth atmosférico de 11.000 rpm con ayuda eléctrica",
		feel: f(1.27, .6, 2.15, .6, .46, 5.15, .47, 1.3, 1.2, .33, .87, 98),
		voice: v(12, ALT, 1820, {
			turbo: 0,
			spool: 1,
			brightness: 1.2,
			pipe: .7,
			growl: .55,
			rasp: 1.25,
			pops: 1.3,
			whine: .75,
			whineRatio: 11.8,
			merge: 1,
			spread: .03,
			intake: 1.4,
			lope: 1,
			level: .43
		})
	},
	"aston-vulcan": {
		trait: "Bestia de pista, directo como un golpe",
		engine: "V12 atmosférico de siete litros, escapes laterales",
		feel: f(1.25, .6, 1.95, .61, .52, 5, .46, 1.25, 1.15, .36, .76, 88),
		voice: v(12, ALT, 1360, {
			turbo: 0,
			spool: 1,
			brightness: 1.08,
			pipe: .88,
			growl: 1.5,
			rasp: 1.55,
			pops: 2.4,
			whine: .7,
			whineRatio: 12.9,
			merge: 0,
			spread: .16,
			intake: .9,
			lope: 1,
			level: .49
		})
	},
	"audi-quattro-s1": {
		trait: "Corto y explosivo, sale de lado y jala",
		engine: "Cinco cilindros turbo de Grupo B",
		feel: f(1.22, .66, 1.6, .61, .6, 5.1, .46, 1.1, 1.04, .44, .74, 64),
		voice: v(5, ONE, 1080, {
			turbo: .95,
			spool: .76,
			brightness: .9,
			pipe: .86,
			growl: 1.1,
			rasp: 1.5,
			pops: 2.6,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .16,
			intake: .8,
			lope: 1.4,
			level: .56
		})
	},
	"audi-rs2": {
		trait: "Camioneta pícara, estable y muy tragona de curvas",
		engine: "Cinco cilindros turbo afinado con Porsche",
		feel: f(.98, .61, 1.4, .62, .52, 3.9, .41, .95, .96, .46, .64, 64),
		voice: v(5, ONE, 820, {
			turbo: .85,
			spool: .86,
			brightness: .68,
			pipe: 1.08,
			growl: 1,
			rasp: .95,
			pops: 1.2,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .12,
			intake: .7,
			lope: 1.1,
			level: .81
		})
	},
	"audi-rs4": {
		trait: "Sobrio, aplomado y parejo de las cuatro ruedas",
		engine: "V8 atmosférico de 4,2 litros a 7.800 rpm",
		feel: f(1.01, .61, 1.6, .62, .52, 4.1, .42, 1.04, 1.03, .44, .77, 72),
		voice: v(8, ALT, 970, {
			turbo: 0,
			spool: 1,
			brightness: .84,
			pipe: 1.04,
			growl: 1.15,
			rasp: 1.05,
			pops: 1,
			whine: 0,
			whineRatio: 8,
			merge: .7,
			spread: .28,
			intake: .8,
			lope: 1,
			level: .75
		})
	},
	"audi-r8": {
		trait: "Amable a diario, filoso cuando aprietas",
		engine: "V10 atmosférico de 5,2 litros y 550 CV",
		feel: f(1.12, .6, 1.75, .62, .5, 4.5, .43, 1.11, 1.07, .38, .8, 84),
		voice: v(10, ALT, 1190, {
			turbo: 0,
			spool: 1,
			brightness: .98,
			pipe: .94,
			growl: 1.05,
			rasp: 1.2,
			pops: 1.5,
			whine: 0,
			whineRatio: 8,
			merge: .55,
			spread: .18,
			intake: 1.05,
			lope: 1,
			level: .59
		})
	},
	"audi-rs6": {
		trait: "Mole rapidísima, pesa pero no se mueve",
		engine: "V8 biturbo de cuatro litros con respaldo eléctrico",
		feel: f(.95, .61, 1.35, .64, .49, 3.6, .41, 1.04, 1.08, .46, .42, 74),
		voice: v(8, ALT, 741, {
			turbo: .9,
			spool: 1.02,
			brightness: .53,
			pipe: 1.18,
			growl: 1.38,
			rasp: .64,
			pops: 1.8,
			whine: 0,
			whineRatio: 7.2,
			merge: .46,
			spread: .43,
			intake: .56,
			lope: 1.02,
			level: 1
		})
	},
	"audi-rs7": {
		trait: "Largo y bajo, devora autopistas",
		engine: "V8 biturbo de 600 CV en carrocería fastback",
		feel: f(.99, .6, 1.25, .64, .51, 3.8, .42, 1.06, 1.1, .43, .44, 76),
		voice: v(8, ALT, 730, {
			turbo: .75,
			spool: 1.1,
			brightness: .6,
			pipe: 1.12,
			growl: 1.25,
			rasp: .95,
			pops: 2.1,
			whine: 0,
			whineRatio: 8,
			merge: .55,
			spread: .4,
			intake: .5,
			lope: 1,
			level: .85
		})
	},
	"audi-tt-rs": {
		trait: "Compacto como un kart con tracción total",
		engine: "Cinco cilindros turbo de 2,5 litros",
		feel: f(1.14, .62, 1.45, .63, .51, 4.6, .43, 1.1, 1.08, .41, .5, 70),
		voice: v(5, ONE, 940, {
			turbo: .7,
			spool: 1.2,
			brightness: .78,
			pipe: .92,
			growl: 1.25,
			rasp: 1.25,
			pops: 2,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .2,
			intake: .6,
			lope: 1,
			level: .71
		})
	},
	"corvette-c2": {
		trait: "Raya venenosa: cola suelta y pocos frenos",
		engine: "V8 427 con tres carburadores dobles",
		feel: f(.91, .62, 1.8, .56, .64, 3.9, .43, .8, .8, .43, .6, 88),
		voice: v(8, CROSS, 620, {
			turbo: 0,
			spool: 1,
			brightness: .72,
			pipe: 1.16,
			growl: 1.55,
			rasp: 1.1,
			pops: 1.9,
			whine: 0,
			whineRatio: 8,
			merge: .05,
			spread: .34,
			intake: 1.5,
			lope: 2.3,
			level: .78
		})
	},
	"camaro-ss-69": {
		trait: "Musculoso de barrio, patea al salir",
		engine: "V8 de bloque grande con escape doble",
		feel: f(.82, .631, 1.7, .57, .66, 3.936, .455, .766, .808, .45, .52, 82),
		voice: v(8, CROSS, 540, {
			turbo: 0,
			spool: 1,
			brightness: .6,
			pipe: 1.24,
			growl: 1.7,
			rasp: .9,
			pops: 1.5,
			whine: 0,
			whineRatio: 8,
			merge: .3,
			spread: .3,
			intake: 1.3,
			lope: 2.1,
			level: .8
		})
	},
	"chevelle-ss": {
		trait: "Barcaza furiosa: mucho par, poca prisa por girar",
		engine: "V8 454 LS6 de siete litros y medio",
		feel: f(.85, .615, 1.724, .57, .615, 3.24, .42, .717, .77, .47, .48, 86),
		voice: v(8, CROSS, 460, {
			turbo: 0,
			spool: 1,
			brightness: .5,
			pipe: 1.36,
			growl: 1.85,
			rasp: .75,
			pops: 1.3,
			whine: 0,
			whineRatio: 8,
			merge: .45,
			spread: .22,
			intake: 1.4,
			lope: 2.6,
			level: .81
		})
	},
	"corvette-c6-zr1": {
		trait: "Diablo azul: cadera ancha y mucho empuje",
		engine: "V8 LS9 con compresor",
		feel: f(1.04, .62, 1.5, .61, .6, 4.3, .45, 1.06, 1.03, .39, .52, 96),
		voice: v(8, CROSS, 780, {
			turbo: 0,
			spool: 1,
			brightness: .74,
			pipe: 1.02,
			growl: 1.35,
			rasp: 1.05,
			pops: 1.5,
			whine: .6,
			whineRatio: 9.66,
			merge: .34,
			spread: .28,
			intake: .8,
			lope: 1.56,
			level: .88
		})
	},
	"camaro-zl1": {
		trait: "Fortachón con gimnasio: ya sabe dar curvas",
		engine: "V8 LT4 con compresor de 1,7 litros",
		feel: f(1.09, .62, 1.5, .63, .6, 4.4, .45, 1.17, 1.11, .42, .5, 84),
		voice: v(8, CROSS, 700, {
			turbo: 0,
			spool: 1,
			brightness: .68,
			pipe: 1.08,
			growl: 1.6,
			rasp: 1.25,
			pops: 2,
			whine: .75,
			whineRatio: 7.6,
			merge: .2,
			spread: .28,
			intake: .7,
			lope: 1.6,
			level: .8
		})
	},
	"corvette-c7-zr1": {
		trait: "El último con motor adelante, bronco y veloz",
		engine: "V8 LT5 con compresor de 2,6 litros",
		feel: f(1.104, .61, 1.401, .62, .608, 4.5, .458, 1.15, 1.095, .38, .5, 94),
		voice: v(8, CROSS, 860, {
			turbo: 0,
			spool: 1,
			brightness: .82,
			pipe: .96,
			growl: 1.45,
			rasp: 1.35,
			pops: 2.2,
			whine: .9,
			whineRatio: 8.4,
			merge: .3,
			spread: .18,
			intake: .6,
			lope: 1.4,
			level: .75
		})
	},
	"corvette-c8-z06": {
		trait: "Motor al centro, pide revoluciones",
		engine: "V8 atmosférico LT6 de cigüeñal plano",
		feel: f(1.19, .61, 1.85, .61, .55, 4.9, .45, 1.16, 1.1, .37, .85, 82),
		voice: v(8, ALT, 1400, {
			turbo: 0,
			spool: 1,
			brightness: 1.04,
			pipe: .9,
			growl: 1.05,
			rasp: 1.3,
			pops: 1.6,
			whine: 0,
			whineRatio: 8,
			merge: .6,
			spread: .14,
			intake: 1.2,
			lope: 1.2,
			level: .66
		})
	},
	"corvette-c8-zr1": {
		trait: "Mil caballos atrás de tu nuca",
		engine: "V8 LT7 biturbo de cigüeñal plano",
		feel: f(1.17, .61, 1.55, .61, .54, 4.7, .45, 1.2, 1.13, .37, .63, 96),
		voice: v(8, ALT, 1200, {
			turbo: .95,
			spool: 1.24,
			brightness: .88,
			pipe: .92,
			growl: 1.1,
			rasp: 1.3,
			pops: 1.9,
			whine: 0,
			whineRatio: 8,
			merge: .5,
			spread: .2,
			intake: .5,
			lope: 1,
			level: .71
		})
	},
	"mustang-boss-429": {
		trait: "Morro cargado, cola inquieta",
		engine: "V8 429 de culatas semihemisféricas",
		feel: f(.88, .6, 1.75, .56, .65, 3.6, .43, .76, .78, .46, .58, 84),
		voice: v(8, CROSS, 500, {
			turbo: 0,
			spool: 1,
			brightness: .66,
			pipe: 1.3,
			growl: 1.65,
			rasp: 1.05,
			pops: 1.7,
			whine: 0,
			whineRatio: 8,
			merge: .15,
			spread: .4,
			intake: 1.6,
			lope: 2.4,
			level: .79
		})
	},
	"mustang-gt350r": {
		trait: "Serpiente fina: gira más de lo que un Mustang debería",
		engine: "V8 Voodoo de cigüeñal plano",
		feel: f(1.13, .64, 1.75, .62, .61, 4.6, .46, 1.13, 1.08, .41, .82, 76),
		voice: v(8, ALT, 880, {
			turbo: 0,
			spool: 1,
			brightness: .96,
			pipe: 1,
			growl: 1.45,
			rasp: 1.5,
			pops: 1.8,
			whine: 0,
			whineRatio: 8,
			merge: .25,
			spread: .36,
			intake: 1.05,
			lope: 1.6,
			level: .58
		})
	},
	"ford-gt": {
		trait: "Cuerpo de avión: baja la panza y se clava",
		engine: "V6 EcoBoost biturbo de 3,5 litros",
		feel: f(1.23, .605, 1.37, .61, .53, 4.942, .442, 1.219, 1.148, .35, .55, 86),
		voice: v(6, ALT, 980, {
			turbo: .95,
			spool: 1.34,
			brightness: .74,
			pipe: .9,
			growl: 1.2,
			rasp: 1.3,
			pops: 1.6,
			whine: 0,
			whineRatio: 8,
			merge: .4,
			spread: .28,
			intake: .5,
			lope: 1,
			level: .94
		})
	},
	"focus-rs": {
		trait: "Travieso, manda la fuerza a la rueda que gira",
		engine: "Cuatro cilindros EcoBoost de 2,3 litros",
		feel: f(1.12, .65, 1.4, .62, .59, 4.6, .45, 1.08, 1.04, .45, .5, 62),
		voice: v(4, ONE, 760, {
			turbo: .9,
			spool: 1.16,
			brightness: .66,
			pipe: 1.04,
			growl: 1.3,
			rasp: 1.15,
			pops: 2.4,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .2,
			intake: .5,
			lope: 1,
			level: .8
		})
	},
	"mustang-gt500": {
		trait: "Cobra pesada: quema goma en cualquier marcha",
		engine: "V8 Predator con compresor",
		feel: f(1.02, .63, 1.45, .63, .62, 4.1, .46, 1.08, 1.06, .43, .56, 86),
		voice: v(8, CROSS, 920, {
			turbo: 0,
			spool: 1,
			brightness: .8,
			pipe: 1.12,
			growl: 1.75,
			rasp: 1.45,
			pops: 2.3,
			whine: 1,
			whineRatio: 6.9,
			merge: .1,
			spread: .2,
			intake: .7,
			lope: 1.7,
			level: .64
		})
	},
	"mustang-gtd": {
		trait: "Mustang de circuito, plano y despiadado",
		engine: "V8 con compresor, cárter seco y 815 hp",
		feel: f(1.16, .63, 1.55, .62, .57, 4.5, .46, 1.23, 1.16, .39, .57, 88),
		voice: v(8, CROSS, 1100, {
			turbo: 0,
			spool: 1,
			brightness: .94,
			pipe: .98,
			growl: 1.5,
			rasp: 1.6,
			pops: 2.5,
			whine: .8,
			whineRatio: 7.3,
			merge: .35,
			spread: .14,
			intake: .8,
			lope: 1.5,
			level: .61
		})
	},
	"ford-gt40": {
		trait: "Bajito y bravo, de los que no perdonan",
		engine: "V8 427 central de Le Mans",
		feel: f(1.06, .59, 1.8, .57, .59, 4.4, .42, .96, .9, .36, .62, 104),
		voice: v(8, CROSS, 1010, {
			turbo: 0,
			spool: 1,
			brightness: .92,
			pipe: 1.06,
			growl: 1.3,
			rasp: 1.3,
			pops: 1.8,
			whine: 0,
			whineRatio: 8,
			merge: .85,
			spread: .1,
			intake: 1.7,
			lope: 2,
			level: .64
		})
	},
	"ford-rs200": {
		trait: "Chiquito y nervioso, equilibrado en el aire",
		engine: "Cuatro cilindros BDT turbo de Grupo B",
		feel: f(1.24, .65, 1.55, .59, .59, 5.2, .45, 1.03, .98, .42, .73, 62),
		voice: v(4, ONE, 1040, {
			turbo: 1,
			spool: .8,
			brightness: .86,
			pipe: .88,
			growl: 1,
			rasp: 1.55,
			pops: 2.8,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .14,
			intake: .9,
			lope: 1.7,
			level: .59
		})
	},
	"honda-nsx-r": {
		trait: "Transparente: dice todo por el volante",
		engine: "V6 VTEC de tres litros y aluminio",
		feel: f(1.17, .61, 1.75, .59, .56, 4.8, .43, 1.08, 1.02, .38, .8, 74),
		voice: v(6, ALT, 1191, {
			turbo: 0,
			spool: 1,
			brightness: .89,
			pipe: .91,
			growl: .79,
			rasp: 1.15,
			pops: .9,
			whine: 0,
			whineRatio: 8.53,
			merge: .81,
			spread: .21,
			intake: 1.48,
			lope: .96,
			level: .79
		})
	},
	"honda-integra-dc2": {
		trait: "Tira de adelante y nunca se cansa",
		engine: "Cuatro cilindros VTEC de 1,8 litros, 200 PS",
		feel: f(1.19, .65, 1.8, .62, .5, 4.7, .4, 1.06, 1, .44, .84, 58),
		voice: v(4, ONE, 1260, {
			turbo: 0,
			spool: 1,
			brightness: .98,
			pipe: .86,
			growl: .75,
			rasp: 1.3,
			pops: .8,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .05,
			intake: 1.8,
			lope: 1.1,
			level: .6
		})
	},
	"honda-civic-ek9": {
		trait: "Pulga de ciudad que chilla en cada túnel",
		engine: "Cuatro cilindros B16B de 1,6 litros",
		feel: f(1.21, .67, 1.85, .62, .51, 4.9, .4, 1.01, .96, .45, .87, 54),
		voice: v(4, ONE, 1420, {
			turbo: 0,
			spool: 1,
			brightness: 1.06,
			pipe: .8,
			growl: .6,
			rasp: 1.5,
			pops: .7,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .08,
			intake: 1.9,
			lope: 1.3,
			level: .48
		})
	},
	"honda-s2000": {
		trait: "Vive arriba de seis mil; abajo, dormido",
		engine: "Cuatro cilindros F20C de 9.000 rpm",
		feel: f(1.217, .65, 1.75, .6, .617, 4.887, .44, 1.023, .99, .41, .88, 62),
		voice: v(4, ONE, 1580, {
			turbo: 0,
			spool: 1,
			brightness: 1.1,
			pipe: .84,
			growl: .7,
			rasp: 1.2,
			pops: 1,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .04,
			intake: 1.65,
			lope: 1,
			level: .74
		})
	},
	"acura-nsx-type-s": {
		trait: "Reparte par rueda por rueda, gira sobre rieles",
		engine: "V6 biturbo híbrido de tres motores eléctricos",
		feel: f(1.15, .61, 2, .62, .49, 4.6, .44, 1.14, 1.12, .38, .46, 80),
		voice: v(6, ALT, 1070, {
			turbo: .65,
			spool: 1.3,
			brightness: .72,
			pipe: 1.11,
			growl: .85,
			rasp: .9,
			pops: .9,
			whine: .8,
			whineRatio: 18.42,
			merge: .71,
			spread: .1,
			intake: .52,
			lope: 1,
			level: 1.09
		})
	},
	"honda-civic-fl5": {
		trait: "Preciso, clava la nariz y sale limpio",
		engine: "Cuatro cilindros K20C1 turbo",
		feel: f(1.16, .63, 1.5, .63, .48, 4.6, .41, 1.12, 1.09, .43, .52, 62),
		voice: v(4, ONE, 660, {
			turbo: .75,
			spool: 1.26,
			brightness: .7,
			pipe: .98,
			growl: 1.05,
			rasp: .85,
			pops: 1,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .24,
			intake: .9,
			lope: 1,
			level: .81
		})
	},
	"lexus-lfa": {
		trait: "Afinado como un instrumento",
		engine: "V10 atmosférico afinado con Yamaha",
		feel: f(1.18, .61, 1.9, .61, .55, 4.7, .44, 1.1, 1.07, .38, .86, 82),
		voice: v(10, ALT, 1660, {
			turbo: 0,
			spool: 1,
			brightness: 1.14,
			pipe: .92,
			growl: .6,
			rasp: .85,
			pops: .8,
			whine: 0,
			whineRatio: 8,
			merge: 1,
			spread: .03,
			intake: 1.5,
			lope: 1,
			level: .62
		})
	},
	"lexus-lfa-nurburgring": {
		trait: "El mismo instrumento, tocado más fuerte",
		engine: "V10 atmosférico de 570 PS para el Infierno Verde",
		feel: f(1.23, .6, 1.95, .61, .52, 4.9, .45, 1.21, 1.13, .37, .87, 80),
		voice: v(10, ALT, 1780, {
			turbo: 0,
			spool: 1,
			brightness: 1.18,
			pipe: .82,
			growl: .75,
			rasp: 1.1,
			pops: 1.2,
			whine: 0,
			whineRatio: 8,
			merge: .9,
			spread: .06,
			intake: 1.3,
			lope: 1,
			level: .56
		})
	},
	"lexus-is-f": {
		trait: "Tranquilo hasta que abre la segunda admisión",
		engine: "V8 atmosférico de cinco litros",
		feel: f(1.03, .62, 1.55, .62, .59, 4.2, .43, 1.06, 1.02, .44, .7, 72),
		voice: v(8, CROSS, 1060, {
			turbo: 0,
			spool: 1,
			brightness: .82,
			pipe: 1.14,
			growl: 1.1,
			rasp: .9,
			pops: .9,
			whine: 0,
			whineRatio: 8,
			merge: .65,
			spread: .12,
			intake: 1.3,
			lope: 1.1,
			level: .82
		})
	},
	"lexus-lc-500": {
		trait: "Salón rodante, fluye sin sobresaltos",
		engine: "V8 atmosférico de 471 hp con diez marchas",
		feel: f(.96, .61, 1.5, .62, .56, 3.7, .42, .96, 1.01, .42, .73, 68),
		voice: v(8, CROSS, 1240, {
			turbo: 0,
			spool: 1,
			brightness: .88,
			pipe: 1.18,
			growl: 1,
			rasp: .75,
			pops: 1.3,
			whine: 0,
			whineRatio: 8,
			merge: .8,
			spread: .18,
			intake: 1.1,
			lope: 1.1,
			level: .81
		})
	},
	"lexus-rc-f": {
		trait: "Espalda ancha, le gusta abrirse de atrás",
		engine: "V8 de cinco litros con techo de carbono",
		feel: f(1.06, .63, 1.6, .62, .62, 4.4, .44, 1.1, 1.06, .42, .74, 70),
		voice: v(8, CROSS, 1380, {
			turbo: 0,
			spool: 1,
			brightness: .96,
			pipe: 1.02,
			growl: 1.2,
			rasp: 1.15,
			pops: 1.4,
			whine: 0,
			whineRatio: 8,
			merge: .5,
			spread: .08,
			intake: 1.25,
			lope: 1.2,
			level: .76
		})
	},
	"maserati-mc12": {
		trait: "Larguísimo, corre como barco en agua quieta",
		engine: "V12 atmosférico de seis litros, 630 CV",
		feel: f(1.09, .58, 1.8, .61, .54, 4.3, .42, 1.12, 1.06, .35, .77, 90),
		voice: v(12, ALT, 1420, {
			turbo: 0,
			spool: 1,
			brightness: .92,
			pipe: 1.1,
			growl: .9,
			rasp: .95,
			pops: 1.1,
			whine: 0,
			whineRatio: 8,
			merge: .2,
			spread: .1,
			intake: 1.1,
			lope: 1,
			level: .66
		})
	},
	"maserati-granturismo": {
		trait: "Lírico y largo, baila despacio",
		engine: "V8 atmosférico de 4,7 litros, voz de tenor",
		feel: f(1, .61, 1.65, .61, .6, 4.1, .43, 1.05, 1.01, .41, .76, 76),
		voice: v(8, CROSS, 1540, {
			turbo: 0,
			spool: 1,
			brightness: 1,
			pipe: 1.1,
			growl: .8,
			rasp: 1.1,
			pops: 2,
			whine: 0,
			whineRatio: 8,
			merge: .9,
			spread: .1,
			intake: 1,
			lope: 1.2,
			level: .78
		})
	},
	"maserati-mc20": {
		trait: "Liviano de manos, se deja llevar",
		engine: "V6 Nettuno biturbo de precámara",
		feel: f(1.18, .62, 1.4, .61, .58, 4.7, .44, 1.07, 1.06, .36, .54, 84),
		voice: v(6, ALT, 1365, {
			turbo: .85,
			spool: 1.28,
			brightness: .84,
			pipe: 1.04,
			growl: .85,
			rasp: 1,
			pops: 1.4,
			whine: 0,
			whineRatio: 7.66,
			merge: .65,
			spread: .04,
			intake: .4,
			lope: 1.05,
			level: 1.05
		})
	},
	"mazda-rx7-fc": {
		trait: "Cincuenta y cincuenta: gira por el centro",
		engine: "Dos rotores con turbo, 13B-T",
		feel: f(1.13, .67, 1.55, .6, .64, 4.85, .46, .97, .93, .41, .73, 64),
		voice: v(4, ONE, 1340, {
			turbo: .75,
			spool: 1.12,
			brightness: .86,
			pipe: 1.04,
			growl: .45,
			rasp: 1.75,
			pops: 2.3,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .02,
			intake: .8,
			lope: 2.2,
			level: .64
		})
	},
	"mazda-mx5-na": {
		trait: "Una sonrisa con ruedas, imposible enojarse",
		engine: "Cuatro cilindros de 1,6 litros bien sencillo",
		feel: f(1.2, .68, 1.6, .59, .62, 4.9, .43, .8, .84, .42, .78, 56),
		voice: v(4, ONE, 720, {
			turbo: 0,
			spool: 1,
			brightness: .72,
			pipe: 1.1,
			growl: .65,
			rasp: 1,
			pops: .6,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .1,
			intake: 1.3,
			lope: 1.2,
			level: .69
		})
	},
	"mazda-787b": {
		trait: "Prototipo de resistencia, vuela bajo y grita",
		engine: "Cuatro rotores R26B sin turbo",
		feel: f(1.281, .58, 2.1, .6, .458, 5.5, .472, 1.297, 1.187, .33, .89, 94),
		voice: v(8, ONE, 1880, {
			turbo: 0,
			spool: 1,
			brightness: 1.2,
			pipe: .74,
			growl: .4,
			rasp: 2,
			pops: 2.6,
			whine: .5,
			whineRatio: 11,
			merge: .6,
			spread: .02,
			intake: 1.7,
			lope: 2.4,
			level: .35
		})
	},
	"mazda-rx7-fd": {
		trait: "Fluida como agua, cambia de lado sin pensar",
		engine: "Dos rotores con turbos secuenciales, 13B-REW",
		feel: f(1.19, .66, 1.5, .6, .65, 4.95, .46, 1.03, .99, .39, .75, 68),
		voice: v(4, ONE, 1500, {
			turbo: .9,
			spool: 1.02,
			brightness: .94,
			pipe: .96,
			growl: .5,
			rasp: 1.9,
			pops: 2.8,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .03,
			intake: .6,
			lope: 2.4,
			level: .67
		})
	},
	"mazda-rx8": {
		trait: "Balance de bailarina, le falta fuerza y no le importa",
		engine: "Dos rotores Renesis sin turbo",
		feel: f(1.14, .65, 1.7, .6, .61, 4.7, .44, 1, .98, .4, .86, 60),
		voice: v(4, ONE, 1180, {
			turbo: 0,
			spool: 1,
			brightness: .92,
			pipe: 1.12,
			growl: .35,
			rasp: 1.45,
			pops: 1.2,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .02,
			intake: 1.5,
			lope: 1.8,
			level: .68
		})
	},
	"mercedes-slr": {
		trait: "Flecha de plata: morro eterno y mucho aplomo",
		engine: "V8 AMG con compresor y escape lateral",
		feel: f(.95, .58, 1.45, .63, .55, 3.8, .42, 1.07, 1.05, .39, .45, 96),
		voice: v(8, CROSS, 660, {
			turbo: 0,
			spool: 1,
			brightness: .78,
			pipe: 1,
			growl: 1.5,
			rasp: 1.2,
			pops: 1.6,
			whine: .85,
			whineRatio: 10.2,
			merge: 0,
			spread: .12,
			intake: .6,
			lope: 1.3,
			level: .78
		})
	},
	"mercedes-c63-bs": {
		trait: "Mal educado a propósito, cola siempre lista",
		engine: "V8 atmosférico AMG de 6,2 litros",
		feel: f(1.08, .64, 1.6, .61, .64, 4.5, .46, 1.14, 1.05, .42, .68, 76),
		voice: v(8, CROSS, 820, {
			turbo: 0,
			spool: 1,
			brightness: .86,
			pipe: 1.2,
			growl: 1.7,
			rasp: 1.3,
			pops: 2.1,
			whine: 0,
			whineRatio: 8,
			merge: .55,
			spread: .26,
			intake: .9,
			lope: 1.5,
			level: .68
		})
	},
	"mercedes-sls-bs": {
		trait: "Alas arriba, trasero abajo: va pegado y rugiendo",
		engine: "V8 AMG atmosférico de 8.000 rpm",
		feel: f(1.14, .6, 1.75, .61, .58, 4.6, .44, 1.2, 1.12, .38, .79, 82),
		voice: v(8, CROSS, 1160, {
			turbo: 0,
			spool: 1,
			brightness: 1,
			pipe: 1.06,
			growl: 1.45,
			rasp: 1.4,
			pops: 2.4,
			whine: 0,
			whineRatio: 8,
			merge: .7,
			spread: .16,
			intake: .95,
			lope: 1.4,
			level: .58
		})
	},
	"mercedes-gt-bs": {
		trait: "Garra de GT3, no regala ni un metro",
		engine: "V8 biturbo AMG de cigüeñal plano",
		feel: f(1.21, .61, 1.55, .62, .53, 4.8, .46, 1.24, 1.16, .37, .62, 84),
		voice: v(8, ALT, 820, {
			turbo: .85,
			spool: 1.16,
			brightness: .78,
			pipe: 1.02,
			growl: 1.35,
			rasp: 1.4,
			pops: 2,
			whine: 0,
			whineRatio: 8,
			merge: .3,
			spread: .22,
			intake: .5,
			lope: 1,
			level: .72
		})
	},
	"mercedes-amg-one": {
		trait: "Laboratorio rodante: gira, regenera y desaparece",
		engine: "V6 turbo de Fórmula 1 con cuatro motores eléctricos",
		feel: f(1.26, .6, 2.2, .61, .47, 5.1, .46, 1.27, 1.19, .34, .84, 96),
		voice: v(6, ALT, 1700, {
			turbo: .55,
			spool: 1.5,
			brightness: 1.08,
			pipe: .76,
			growl: .65,
			rasp: 1.3,
			pops: 1.1,
			whine: 1,
			whineRatio: 14.2,
			merge: 1,
			spread: .04,
			intake: .5,
			lope: 1,
			level: .75
		})
	},
	"mercedes-300sl": {
		trait: "Señorial y tramposo de atrás, suelta con cuidado",
		engine: "Seis en línea inclinado con inyección mecánica",
		feel: f(.86, .6, 1.8, .55, .62, 3.4, .4, .75, .78, .42, .69, 76),
		voice: v(6, ALT, 560, {
			turbo: 0,
			spool: 1,
			brightness: .56,
			pipe: 1.36,
			growl: .75,
			rasp: .6,
			pops: 1.4,
			whine: 0,
			whineRatio: 8,
			merge: .85,
			spread: .34,
			intake: 1.4,
			lope: 1.9,
			level: 1.05
		})
	},
	"mercedes-clk-gtr": {
		trait: "Prototipo con placas, rígido y ancho",
		engine: "V12 atmosférico de 6,9 litros de competición",
		feel: f(1.19, .57, 1.85, .61, .5, 4.6, .43, 1.25, 1.15, .35, .72, 90),
		voice: v(12, ALT, 1094, {
			turbo: 0,
			spool: 1,
			brightness: 1.01,
			pipe: .93,
			growl: 1.24,
			rasp: 1.42,
			pops: 1.5,
			whine: .95,
			whineRatio: 11.04,
			merge: .25,
			spread: .09,
			intake: 1,
			lope: 1,
			level: .51
		})
	},
	"mercedes-190e": {
		trait: "Sedán de turismo, corrige con elegancia",
		engine: "Cuatro cilindros de 16 válvulas con culata Cosworth",
		feel: f(1.05, .64, 1.65, .6, .61, 4.4, .43, .99, .97, .44, .79, 62),
		voice: v(4, ONE, 1080, {
			turbo: 0,
			spool: 1,
			brightness: .88,
			pipe: 1.02,
			growl: .9,
			rasp: 1.05,
			pops: .9,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .16,
			intake: 1.5,
			lope: 1.5,
			level: .71
		})
	},
	"mitsubishi-3000gt": {
		trait: "Gordito tecnológico, sólido en lluvia",
		engine: "V6 biturbo transversal de tres litros",
		feel: f(.94, .6, 1.4, .62, .51, 3.7, .41, .94, .97, .42, .55, 66),
		voice: v(6, ALT, 573, {
			turbo: .8,
			spool: .94,
			brightness: .54,
			pipe: 1.25,
			growl: 1.31,
			rasp: .76,
			pops: 1.1,
			whine: 0,
			whineRatio: 8.13,
			merge: .35,
			spread: .16,
			intake: .57,
			lope: 1.05,
			level: 1.04
		})
	},
	"mitsubishi-eclipse": {
		trait: "Callejero noventero, se presta para todo",
		engine: "Cuatro cilindros 4G63 turbo con tracción integral",
		feel: f(1.04, .64, 1.45, .61, .55, 4.3, .42, .91, .91, .44, .57, 60),
		voice: v(4, ONE, 600, {
			turbo: .8,
			spool: .98,
			brightness: .58,
			pipe: 1.14,
			growl: 1.1,
			rasp: .95,
			pops: 1.7,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .08,
			intake: .75,
			lope: 1.2,
			level: .71
		})
	},
	"mitsubishi-evo-6": {
		trait: "Rally en estado puro, se acomoda en el aire",
		engine: "4G63 turbo de respuesta rápida, edición Mäkinen",
		feel: f(1.179, .645, 1.433, .61, .56, 4.617, .426, 1.062, 1.032, .44, .59, 60),
		voice: v(4, ONE, 919, {
			turbo: .9,
			spool: 1.18,
			brightness: .67,
			pipe: .87,
			growl: 1.04,
			rasp: 1.33,
			pops: 2.2,
			whine: 0,
			whineRatio: 7.49,
			merge: .31,
			spread: .16,
			intake: .7,
			lope: 1.27,
			level: .8
		})
	},
	"mitsubishi-evo-10": {
		trait: "El más maduro de la familia, difícil de descolocar",
		engine: "Cuatro cilindros 4B11 turbo de aluminio",
		feel: f(1.09, .63, 1.4, .63, .52, 4.4, .43, 1.09, 1.07, .44, .54, 62),
		voice: v(4, ONE, 680, {
			turbo: .85,
			spool: 1.3,
			brightness: .64,
			pipe: 1.02,
			growl: 1.2,
			rasp: 1.05,
			pops: 1.4,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .06,
			intake: .55,
			lope: 1,
			level: .82
		})
	},
	"mitsubishi-evo-8": {
		trait: "Pandillero ágil, muerde la línea de adentro",
		engine: "4G63 turbo preparado para la calle",
		feel: f(1.145, .668, 1.433, .62, .57, 4.729, .424, 1.092, .996, .45, .56, 61),
		voice: v(4, ONE, 960, {
			turbo: 1,
			spool: .96,
			brightness: .8,
			pipe: .9,
			growl: 1.35,
			rasp: 1.45,
			pops: 2.7,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .22,
			intake: .6,
			lope: 1.4,
			level: .72
		})
	},
	"mitsubishi-evo-9": {
		trait: "Bisturí japonés, corrige antes que tú",
		engine: "4G63 turbo con distribución variable MIVEC",
		feel: f(1.139, .655, 1.418, .62, .543, 4.707, .445, 1.058, 1.07, .44, .61, 63),
		voice: v(4, ONE, 1057, {
			turbo: .95,
			spool: 1.1,
			brightness: .89,
			pipe: .96,
			growl: .95,
			rasp: 1.24,
			pops: 1.9,
			whine: 0,
			whineRatio: 8.84,
			merge: .34,
			spread: .07,
			intake: .62,
			lope: 1.25,
			level: .74
		})
	},
	"subaru-22b": {
		trait: "Caderón y noble, ama el camino suelto",
		engine: "Bóxer turbo de 2,2 litros, colectores desiguales",
		feel: f(1.13, .65, 1.5, .61, .57, 4.6, .44, 1, .98, .43, .58, 60),
		voice: v(4, "0011", 560, {
			turbo: .85,
			spool: .94,
			brightness: .66,
			pipe: 1.2,
			growl: 1.6,
			rasp: 1,
			pops: 1.8,
			whine: 0,
			whineRatio: 8,
			merge: .5,
			spread: .5,
			intake: .7,
			lope: 2.2,
			level: .93
		})
	},
	"subaru-wrx-sti-06": {
		trait: "Terco de ruedas, suelta tierra en la salida",
		engine: "Bóxer turbo de 2,5 litros",
		feel: f(1.083, .656, 1.488, .61, .541, 4.702, .417, 1.054, .978, .44, .53, 62),
		voice: v(4, "0011", 700, {
			turbo: .8,
			spool: 1.06,
			brightness: .62,
			pipe: 1.12,
			growl: 1.45,
			rasp: 1.15,
			pops: 1.6,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .42,
			intake: .6,
			lope: 1.9,
			level: 1.07
		})
	},
	"subaru-wrx-rowen": {
		trait: "De exposición y de pelea, bien plantado",
		engine: "Bóxer turbo con escape Rowen de cuatro salidas",
		feel: f(1.11, .63, 1.4, .62, .54, 4.5, .44, 1.13, 1.09, .43, .54, 63),
		voice: v(4, "0011", 900, {
			turbo: .9,
			spool: 1.14,
			brightness: .74,
			pipe: 1,
			growl: 1.5,
			rasp: 1.4,
			pops: 2.3,
			whine: 0,
			whineRatio: 8,
			merge: .2,
			spread: .36,
			intake: .5,
			lope: 1.7,
			level: 1.21
		})
	},
	"subaru-brz": {
		trait: "Centro de gravedad por el piso, dócil de costado",
		engine: "Bóxer atmosférico de 2,4 litros",
		feel: f(1.17, .66, 1.6, .6, .63, 4.8, .45, 1.02, 1.03, .38, .72, 60),
		voice: v(4, "01", 1e3, {
			turbo: 0,
			spool: 1,
			brightness: .82,
			pipe: 1.04,
			growl: .95,
			rasp: 1.1,
			pops: .8,
			whine: 0,
			whineRatio: 8,
			merge: .7,
			spread: .2,
			intake: 1.4,
			lope: 1.2,
			level: 1.02
		})
	},
	"vw-beetle": {
		trait: "Saltarín y simpático, con el peso atrás",
		engine: "Bóxer de cuatro cilindros enfriado por aire",
		feel: f(.92, .66, 1.9, .54, .61, 3.8, .4, .7, .74, .48, .45, 48),
		voice: v(4, "01", 480, {
			turbo: 0,
			spool: 1,
			brightness: .52,
			pipe: 1.18,
			growl: .8,
			rasp: 1.3,
			pops: 1,
			whine: 0,
			whineRatio: 8,
			merge: .1,
			spread: .45,
			intake: 1.1,
			lope: 2.5,
			level: 1.15
		})
	},
	"vw-golf-mk1": {
		trait: "Cajita ligera, levanta la patita en curva",
		engine: "Cuatro cilindros de 1,6 litros con inyección K-Jetronic",
		feel: f(1.14, .68, 1.75, .6, .53, 4.5, .4, .81, .83, .46, .74, 54),
		voice: v(4, ONE, 860, {
			turbo: 0,
			spool: 1,
			brightness: .76,
			pipe: 1,
			growl: .7,
			rasp: 1.15,
			pops: .7,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .18,
			intake: 1.4,
			lope: 1.4,
			level: .78
		})
	},
	"vw-golf-r32": {
		trait: "Macizo y calmado, con voz de tenor",
		engine: "VR6 de 3,2 litros en un solo bloque",
		feel: f(1, .63, 1.5, .62, .52, 4, .42, .98, .99, .45, .63, 62),
		voice: v(6, ONE, 740, {
			turbo: 0,
			spool: 1,
			brightness: .74,
			pipe: 1.14,
			growl: .95,
			rasp: 1.05,
			pops: .9,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .38,
			intake: 1.3,
			lope: 1.3,
			level: .7
		})
	},
	"vw-scirocco": {
		trait: "Chaparro y ancho, tira parejo de adelante",
		engine: "Dos litros turbo EA113 de 280 PS",
		feel: f(1.1, .63, 1.45, .63, .49, 4.3, .4, 1.05, 1.05, .42, .51, 62),
		voice: v(4, ONE, 560, {
			turbo: .7,
			spool: 1.22,
			brightness: .56,
			pipe: 1.08,
			growl: 1.15,
			rasp: .8,
			pops: 2,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .26,
			intake: .65,
			lope: 1,
			level: .8
		})
	},
	"vw-golf-r": {
		trait: "Serio de lunes a viernes, vivo el sábado",
		engine: "Dos litros turbo EA888 con reparto de par trasero",
		feel: f(1.06, .62, 1.3, .63, .53, 4.4, .44, 1.07, 1.1, .43, .45, 64),
		voice: v(4, ONE, 500, {
			turbo: .85,
			spool: 1.4,
			brightness: .62,
			pipe: .92,
			growl: 1.4,
			rasp: 1,
			pops: 2.1,
			whine: 0,
			whineRatio: 8,
			merge: .35,
			spread: .12,
			intake: .45,
			lope: 1,
			level: .77
		})
	}
};
v(8, CROSS, 800);
// src/vehicles/config/mechanics.ts
const M = (layout, liters, aspiration = "na", bar = 0, hybrid = false) => Object.freeze({
	layout,
	liters,
	aspiration,
	hybrid,
	bar
});
/** Arquitectura, cilindrada y aspiración son datos de fábrica; la presión es una estimación. */
const MECHANICS = Object.freeze({
	"vw-beetle": M("F4", 1.5),
	"vw-golf-mk1": M("I4", 1.6),
	"vw-golf-r32": M("VR6", 3.2),
	"vw-scirocco": M("I4", 2, "turbo", 1.1),
	"vw-golf-r": M("I4", 2, "turbo", 1.5),
	"mazda-mx5-na": M("I4", 1.6),
	"mazda-rx7-fc": M("R2", 1.3, "turbo", .6),
	"mazda-rx7-fd": M("R2", 1.3, "biturbo", .7),
	"mazda-rx8": M("R2", 1.3),
	"mazda-787b": M("R4", 2.6),
	"toyota-ae86": M("I4", 1.6),
	"toyota-celica-gt4": M("I4", 2, "turbo", .9),
	"toyota-mr2": M("I4", 2, "turbo", .8),
	"toyota-supra-mk4": M("I6", 3),
	"toyota-gr-supra": M("I6", 3, "turbo", 1.1),
	"toyota-gr-yaris": M("I3", 1.6, "turbo", 1.6),
	"toyota-gr-corolla": M("I3", 1.6, "turbo", 1.8),
	"nissan-240z": M("I6", 2.4),
	"nissan-silvia-s15": M("I4", 2),
	"nissan-300zx": M("V6", 3, "biturbo", .7),
	"nissan-350z": M("V6", 3.5),
	"nissan-370z": M("V6", 3.7),
	"nissan-gtr-r32": M("I6", 2.6, "biturbo", .8),
	"nissan-gtr-r33": M("I6", 2.6, "biturbo", .8),
	"nissan-gtr-r34": M("I6", 2.6, "biturbo", .9),
	"nissan-gtr-nismo": M("V6", 3.8, "biturbo", 1.3),
	"mitsubishi-eclipse": M("I4", 2, "turbo", .8),
	"mitsubishi-3000gt": M("V6", 3, "biturbo", .7),
	"mitsubishi-evo-6": M("I4", 2, "turbo", 1.2),
	"mitsubishi-evo-8": M("I4", 2, "turbo", 1.3),
	"mitsubishi-evo-9": M("I4", 2, "turbo", 1.3),
	"mitsubishi-evo-10": M("I4", 2, "turbo", 1.4),
	"subaru-brz": M("F4", 2.4),
	"subaru-22b": M("F4", 2.2, "turbo", 1),
	"subaru-wrx-sti-06": M("F4", 2.5, "turbo", 1),
	"subaru-wrx-rowen": M("F4", 2, "turbo", 1.3),
	"honda-civic-ek9": M("I4", 1.6),
	"honda-integra-dc2": M("I4", 1.8),
	"honda-s2000": M("I4", 2),
	"honda-nsx-r": M("V6", 3),
	"honda-civic-fl5": M("I4", 2, "turbo", 1.5),
	"acura-nsx-type-s": M("V6", 3.5, "biturbo", 1.1, true),
	"lexus-is-f": M("V8", 5),
	"lexus-lc-500": M("V8", 5),
	"lexus-rc-f": M("V8", 5),
	"lexus-lfa": M("V10", 4.8),
	"lexus-lfa-nurburgring": M("V10", 4.8),
	"bmw-m1": M("I6", 3.5),
	"bmw-m3-e30": M("I4", 2.5),
	"bmw-m3-csl-e46": M("I6", 3.2),
	"bmw-m3-gtr": M("V8", 4),
	"bmw-m3-gtr-race": M("V8", 4),
	"bmw-m3-e92": M("V8", 4),
	"bmw-m5-e60": M("V10", 5),
	"bmw-m4-csl": M("I6", 3, "biturbo", 1.7),
	"bmw-m4-gts": M("I6", 3, "biturbo", 1.5),
	"bmw-m5-cs": M("V8", 4.4, "biturbo", 1.5),
	"bmw-i8": M("I3", 1.5, "turbo", 1.5, true),
	"audi-quattro-s1": M("I5", 2.1, "turbo", 1.8),
	"audi-rs2": M("I5", 2.2, "turbo", 1.3),
	"audi-rs4": M("V8", 4.2),
	"audi-r8": M("V10", 5.2),
	"audi-rs6": M("V8", 4, "biturbo", 1.4),
	"audi-rs7": M("V8", 4, "biturbo", 1.4),
	"audi-tt-rs": M("I5", 2.5, "turbo", 1.35),
	"mercedes-300sl": M("I6", 3),
	"mercedes-190e": M("I4", 2.5),
	"mercedes-slr": M("V8", 5.4, "super", .9),
	"mercedes-c63-bs": M("V8", 6.2),
	"mercedes-sls-bs": M("V8", 6.2),
	"mercedes-clk-gtr": M("V12", 6.9),
	"mercedes-gt-bs": M("V8", 4, "biturbo", 1.7),
	"mercedes-amg-one": M("V6", 1.6, "turbo", 3.5, true),
	"porsche-911-rs-72": M("F6", 2.7),
	"porsche-959": M("F6", 2.8, "biturbo", 1),
	"porsche-911-gt1": M("F6", 3.2, "biturbo", 1.1),
	"porsche-carrera-gt": M("V10", 5.7),
	"porsche-918": M("V8", 4.6, "na", 0, true),
	"porsche-911-gt2-rs": M("F6", 3.8, "biturbo", 1.55),
	"porsche-911-gt3-rs": M("F6", 4),
	"ferrari-250-gto": M("V12", 3),
	"ferrari-testarossa": M("F12", 4.9),
	"ferrari-f40": M("V8", 2.9, "biturbo", 1.1),
	"ferrari-f50": M("V12", 4.7),
	"ferrari-enzo": M("V12", 6),
	"ferrari-laferrari": M("V12", 6.3, "na", 0, true),
	"ferrari-daytona-sp3": M("V12", 6.5),
	"ferrari-458-speciale": M("V8", 4.5),
	"ferrari-488-pista": M("V8", 3.9, "biturbo", 1.4),
	"ferrari-sf90": M("V8", 4, "biturbo", 1.5, true),
	"ferrari-f80": M("V6", 3, "biturbo", 2.5, true),
	"lamborghini-miura": M("V12", 3.9),
	"lamborghini-countach": M("V12", 3.9),
	"lamborghini-diablo-gt": M("V12", 6),
	"lamborghini-murcielago": M("V12", 6.5),
	"lamborghini-gallardo": M("V10", 5.2),
	"lamborghini-aventador-svj": M("V12", 6.5),
	"lamborghini-aventador-sdc": M("V12", 6.5),
	"lamborghini-veneno": M("V12", 6.5),
	"lamborghini-centenario": M("V12", 6.5),
	"lamborghini-sesto-elemento": M("V10", 5.2),
	"lamborghini-huracan-sto": M("V10", 5.2),
	"lamborghini-sian": M("V12", 6.5, "na", 0, true),
	"lamborghini-revuelto": M("V12", 6.5, "na", 0, true),
	"mclaren-f1": M("V12", 6.1),
	"mclaren-p1": M("V8", 3.8, "biturbo", 1.4, true),
	"mclaren-675lt": M("V8", 3.8, "biturbo", 1.3),
	"mclaren-720s": M("V8", 4, "biturbo", 1.3),
	"mclaren-765lt": M("V8", 4, "biturbo", 1.45),
	"mclaren-senna": M("V8", 4, "biturbo", 1.5),
	"mclaren-speedtail": M("V8", 4, "biturbo", 1.5, true),
	"mclaren-solus-gt": M("V10", 5.2),
	"mclaren-w1": M("V8", 4, "biturbo", 1.8, true),
	"pagani-zonda-c12": M("V12", 6),
	"pagani-zonda-cinque": M("V12", 7.3),
	"pagani-zonda-r": M("V12", 6),
	"pagani-zonda-revolucion": M("V12", 6),
	"pagani-huayra-bc": M("V12", 6, "biturbo", 1.1),
	"pagani-huayra-r": M("V12", 6),
	"pagani-utopia": M("V12", 6, "biturbo", 1.2),
	"aston-db5": M("I6", 4),
	"aston-dbs": M("V12", 5.9),
	"aston-one-77": M("V12", 7.3),
	"aston-victor": M("V12", 7.3),
	"aston-v12-vantage": M("V12", 5.2, "biturbo", 1.1),
	"aston-vulcan": M("V12", 7),
	"aston-valkyrie": M("V12", 6.5, "na", 0, true),
	"maserati-mc12": M("V12", 6),
	"maserati-granturismo": M("V8", 4.7),
	"maserati-mc20": M("V6", 3, "biturbo", 1.6),
	"corvette-c2": M("V8", 7),
	"camaro-ss-69": M("V8", 6.5),
	"chevelle-ss": M("V8", 7.4),
	"corvette-c6-zr1": M("V8", 6.2, "super", .7),
	"camaro-zl1": M("V8", 6.2, "super", .65),
	"corvette-c7-zr1": M("V8", 6.2, "super", .95),
	"corvette-c8-z06": M("V8", 5.5),
	"corvette-c8-zr1": M("V8", 5.5, "biturbo", 1.4),
	"mustang-boss-429": M("V8", 7),
	"mustang-gt350r": M("V8", 5.2),
	"mustang-gt500": M("V8", 5.2, "super", .8),
	"mustang-gtd": M("V8", 5.2, "super", .9),
	"ford-gt40": M("V8", 7),
	"ford-gt": M("V6", 3.5, "biturbo", 1.7),
	"focus-rs": M("I4", 2.3, "turbo", 1.4),
	"ford-rs200": M("I4", 1.8, "turbo", 1.7),
	"bugatti-atlantic": M("I8", 3.3, "super", .4),
	"bugatti-eb110": M("V12", 3.5, "quad", 1.1),
	"bugatti-veyron": M("W16", 8, "quad", 1.2),
	"bugatti-chiron": M("W16", 8, "quad", 1.6),
	"bugatti-divo": M("W16", 8, "quad", 1.6),
	"bugatti-centodieci": M("W16", 8, "quad", 1.7),
	"bugatti-voiture-noire": M("W16", 8, "quad", 1.6),
	"bugatti-bolide": M("W16", 8, "quad", 1.7),
	"bugatti-tourbillon": M("V16", 8.3, "na", 0, true),
	ccx: M("V8", 4.7, "super", 1.2),
	"agera-rs": M("V8", 5, "biturbo", 1.4),
	"one-1": M("V8", 5, "biturbo", 1.8),
	regera: M("V8", 5, "biturbo", 1.4, true),
	cc850: M("V8", 5, "biturbo", 1.4),
	gemera: M("V8", 5, "biturbo", 1.5, true),
	"jesko-attack": M("V8", 5, "biturbo", 1.7),
	"jesko-absolut": M("V8", 5, "biturbo", 1.7)
});
const NO_BOOST = Object.freeze({
	kind: "na",
	gain: 0,
	rate: 0,
	from: 0,
	bar: 0,
	kit: false
});
function factoryInduction(m, year) {
	if (m.aspiration === "na") return NO_BOOST;
	if (m.aspiration === "super") return Object.freeze({
		kind: "super",
		gain: .3,
		rate: 14,
		from: .08,
		bar: m.bar,
		kit: false
	});
	const old = year < 1996, one = m.aspiration === "turbo";
	return Object.freeze({
		kind: "turbo",
		gain: (one ? .36 : .32) * (m.hybrid ? .5 : 1),
		rate: old ? 2 : one ? 2.9 : m.aspiration === "quad" ? 2.6 : 3.4,
		from: old ? .3 : one ? .22 : .18,
		bar: m.bar,
		kit: false
	});
}
M("V8", 5);
// src/vehicles/config/proving.ts
/** Circuitos de referencia para medir autos: velocidad de paso / √(μg), en décimas, a paso fijo. Generado desde el mapa con `tools/career/bake-proving.mts`. */
const PROVING = {
	city: {
		name: "Vuelta Meridian",
		step: 14.005,
		r: [
			418,
			410,
			396,
			246,
			255,
			158,
			96,
			72,
			58,
			57,
			68,
			99,
			145,
			240,
			336,
			145,
			92,
			59,
			54,
			58,
			87,
			137,
			296,
			288,
			294,
			391,
			650,
			925,
			754,
			606,
			792,
			881,
			889,
			947,
			1200,
			1200,
			1200,
			987,
			556,
			381,
			509,
			330,
			216,
			211,
			183,
			102,
			75,
			59,
			57,
			66,
			94,
			143,
			390,
			315,
			358,
			770,
			702,
			630,
			435,
			430,
			541,
			286,
			240,
			318,
			123,
			83,
			61,
			55,
			58,
			77,
			109,
			188,
			314,
			301,
			410,
			579,
			428,
			532,
			755,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			974,
			892,
			828,
			778,
			737,
			702,
			679,
			669,
			494,
			445,
			593,
			640,
			617,
			601,
			589,
			583,
			585,
			596,
			398,
			296,
			382,
			1200,
			730,
			287,
			208,
			212,
			171,
			98,
			69,
			56,
			55,
			65,
			93,
			144,
			359,
			267,
			286,
			409,
			772,
			475,
			258,
			344,
			746,
			749,
			757,
			770,
			804,
			805,
			741,
			753,
			1200,
			759,
			493,
			248,
			221,
			317,
			119,
			81,
			60,
			56,
			60,
			81,
			115,
			210,
			341,
			342,
			574,
			465,
			383,
			452
		]
	},
	twisty: {
		name: "Alto Dorado",
		step: 14.003,
		r: [
			59,
			82,
			118,
			226,
			266,
			250,
			258,
			246,
			210,
			191,
			192,
			206,
			254,
			617,
			432,
			344,
			261,
			188,
			221,
			206,
			150,
			119,
			103,
			98,
			98,
			111,
			169,
			137,
			110,
			115,
			143,
			64,
			57,
			61,
			86,
			123,
			193,
			149,
			155,
			163,
			140,
			134,
			138,
			163,
			221,
			144,
			96,
			101,
			136,
			158,
			187,
			237,
			312,
			407,
			521,
			646,
			783,
			452,
			203,
			155,
			173,
			254,
			309,
			261,
			301,
			145,
			94,
			64,
			52,
			53,
			70,
			105,
			168,
			409,
			340,
			392,
			467,
			356,
			313,
			306,
			330,
			440,
			393,
			323,
			281,
			254,
			233,
			123,
			111,
			177,
			251,
			306,
			393,
			587,
			426,
			274,
			222,
			205,
			205,
			217,
			245,
			247,
			145,
			104,
			111,
			205,
			1200,
			234,
			212,
			438,
			478,
			392,
			201,
			124,
			113,
			118,
			132,
			151,
			142,
			107,
			83,
			68,
			66,
			75,
			97,
			124,
			151,
			159,
			160,
			167,
			149,
			140,
			153,
			169,
			144,
			131,
			134,
			214,
			109,
			71,
			55,
			54,
			69,
			97,
			127,
			166,
			193,
			212,
			180,
			150,
			145,
			166,
			162,
			79,
			48,
			45,
			54,
			98,
			182,
			283,
			269,
			394,
			205,
			173,
			170,
			181,
			207,
			248,
			360,
			291,
			249,
			320,
			135,
			83,
			53,
			50,
			59,
			100,
			172,
			397,
			367,
			298,
			190,
			164,
			161,
			172,
			204,
			262,
			350,
			539,
			292,
			138,
			137,
			190,
			153,
			151,
			160,
			141,
			127,
			121,
			120,
			125,
			136,
			154,
			202,
			172,
			103,
			80,
			57,
			45,
			46,
			65,
			132,
			170,
			143,
			142,
			140,
			133,
			128,
			130,
			139,
			157,
			188,
			187,
			114,
			79,
			52,
			47,
			53,
			91,
			186,
			209,
			195,
			229,
			403,
			450,
			371,
			309,
			246,
			207,
			191,
			190,
			184,
			159,
			138,
			126,
			118,
			126,
			113,
			207,
			174,
			155,
			154,
			167,
			194,
			170,
			147,
			145,
			191,
			129,
			64,
			46,
			45,
			64,
			120,
			258,
			262,
			287,
			285,
			189,
			169,
			169,
			187,
			237,
			344,
			303,
			235,
			245,
			166,
			99,
			73,
			57,
			56
		]
	},
	fast: {
		name: "Anillo Total",
		step: 13.997,
		r: [
			470,
			665,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			576,
			408,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			802,
			558,
			557,
			714,
			538,
			302,
			225,
			198,
			171,
			151,
			145,
			145,
			147,
			149,
			150,
			152,
			152,
			151,
			151,
			152,
			151,
			151,
			152,
			151,
			152,
			152,
			151,
			148,
			146,
			146,
			149,
			159,
			184,
			214,
			241,
			355,
			964,
			647,
			541,
			564,
			891,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			876,
			575,
			569,
			678,
			604,
			324,
			235,
			203,
			177,
			154,
			145,
			145,
			147,
			149,
			151,
			152,
			151,
			151,
			152,
			151,
			151,
			152,
			151,
			152,
			152,
			152,
			151,
			148,
			146,
			146,
			148,
			155,
			177,
			210,
			234,
			325,
			758,
			668,
			518,
			524,
			780,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			880,
			586,
			582,
			726,
			536,
			302,
			226,
			199,
			172,
			150,
			145,
			146,
			148,
			150,
			151,
			152,
			152,
			152,
			152,
			152,
			152,
			152,
			152,
			152,
			152,
			152,
			151,
			148,
			146,
			146,
			148,
			159,
			184,
			214,
			241,
			354,
			952,
			650,
			537,
			560,
			853,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			882,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			936,
			664,
			1200,
			1200,
			1200,
			1200,
			1200,
			820,
			555,
			548,
			679,
			604,
			322,
			233,
			202,
			177,
			153,
			145,
			145,
			147,
			149,
			150,
			152,
			151,
			151,
			151,
			151,
			151,
			151,
			151,
			151,
			151,
			152,
			150,
			147,
			145,
			145,
			147,
			154,
			177,
			209,
			233,
			325,
			750,
			671,
			571,
			579,
			995,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200,
			1200
		]
	}
};
// src/vehicles/config/performance.ts
const G = 9.81, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => {
	const t = clamp((x - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** Empuje neto (m/s²) a fondo, con resistencia del aire, tope de adherencia y respuesta del motor. */
function thrust(d, v) {
	const m = d.mass, late = d.induction.kind === "turbo" ? 1 - d.induction.gain * .22 * (3.4 / Math.max(1.4, d.induction.rate)) * (1 - smooth(8, 40, v)) : 1, curve = d.gears.length === 1 ? 1 : .985 - d.shiftTime * .32 * (1 - smooth(30, 80, v));
	const p = d.power * late * curve, grip = d.grip * (d.traction ?? 1) * (G + .75 * d.downforce * v * v / m), share = d.frontDrive > .1 && d.frontDrive < .6 ? 1 : d.frontDrive >= .6 ? .54 : .6;
	return (v > d.topSpeed ? 0 : Math.min(p / Math.max(v, 9) / m, 14, grip * share)) - d.power * .92 * v * v / d.topSpeed ** 3 / m;
}
const brakes = (d, v) => Math.min(d.brake * 1.1 * G, d.grip * (G + .75 * d.downforce * v * v / d.mass)) * 1.62 + d.power * .92 * v * v / d.topSpeed ** 3 / d.mass;
/** Velocidad máxima de paso por una curva cuya velocidad a μg = 1 es `r`. */
function corner(d, r) {
	const k = r * r * d.grip * 1.02, a = 1 - k * .75 * d.downforce / d.mass;
	return a < .08 ? 1e3 : Math.sqrt(k * G / a) * (1 + .04 * (d.turn - 1.25));
}
function lap(d, c) {
	const n = c.r.length, v = new Float64Array(n);
	for (let i = 0; i < n; i++) v[i] = Math.min(corner(d, c.r[i] / 10), d.topSpeed);
	for (let pass = 0; pass < 2; pass++) {
		for (let i = 0; i < n * 1; i++) {
			const j = (i + 1) % n, a = thrust(d, v[i]);
			v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * a * c.step)));
		}
		for (let i = n - 1; i >= 0; i--) {
			const j = (i + 1) % n;
			v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * brakes(d, v[j]) * c.step));
		}
	}
	let t = 0;
	for (let i = 0; i < n; i++) t += c.step / Math.max(3, (v[i] + v[(i + 1) % n]) / 2);
	return t;
}
/** Ritmo en los tres circuitos (ciudad, curvas y autopista) → 100..999. La escala está calibrada con el catálogo completo. */
const SCALE = [
	[27, 100],
	[34, 200],
	[37.8, 300],
	[40.2, 450],
	[45, 600],
	[48.5, 750],
	[51.2, 850],
	[54.8, 950],
	[61, 999]
];
function indexOf(pace) {
	const S = SCALE;
	if (pace <= S[0][0]) return 100;
	for (let i = 1; i < S.length; i++) {
		const [a, x] = S[i - 1], [b, y] = S[i];
		if (pace <= b) return Math.round(x + (y - x) * (pace - a) / (b - a));
	}
	return 999;
}
const laps = (d) => ({
	city: lap(d, PROVING.city),
	twisty: lap(d, PROVING.twisty),
	fast: lap(d, PROVING.fast)
});
/** Velocidad media ponderada (m/s). */
const pace = (t) => {
	const s = (k) => PROVING[k].step * PROVING[k].r.length / t[k];
	return .36 * s("city") + .34 * s("twisty") + .3 * s("fast") * .72;
};
const memo = /* @__PURE__ */ new WeakMap();
/** Índice de desempeño 100..999, medido en pista y no por fórmula de ficha. */
function performanceOf(d) {
	let n = memo.get(d);
	if (n === void 0) {
		n = indexOf(pace(laps(d)));
		memo.set(d, n);
	}
	return n;
}
const CLASSES = [
	{
		id: "X",
		min: 950,
		max: 999
	},
	{
		id: "S+",
		min: 850,
		max: 949
	},
	{
		id: "S",
		min: 750,
		max: 849
	},
	{
		id: "A",
		min: 600,
		max: 749
	},
	{
		id: "B",
		min: 450,
		max: 599
	},
	{
		id: "C",
		min: 300,
		max: 449
	},
	{
		id: "D",
		min: 100,
		max: 299
	}
];
const classOf = (pi) => CLASSES.find((c) => pi >= c.min)?.id ?? "D";
// src/shared/model.ts
/** Modelo de un auto propio: el segundo ejemplar se guarda como `modelo#2`. */
const modelOf = (key) => {
	const i = key.indexOf("#");
	return i < 0 ? key : key.slice(0, i);
};
// src/vehicles/config/upgrades.ts
const UPGRADE_IDS = [
	"ecu",
	"intake",
	"exhaust",
	"turbo",
	"transmission",
	"clutch",
	"tires",
	"brakes",
	"suspension",
	"weight",
	"differential",
	"nitro",
	"aero"
];
/** Motivo por el que una familia no existe para este auto; null = compatible. */
function incompatible(f, u) {
	if (f.gears === 1 && (u === "transmission" || u === "clutch")) return "Transmisión directa: no hay caja que cambiar";
	if (u === "turbo") {
		if (f.mech.aspiration === "super") return "Ya respira con un compresor mecánico";
		if (f.mech.aspiration === "na" && f.mech.hybrid) return "El sistema híbrido ocupa ese lugar";
	}
	return null;
}
const at = (t, n) => t[n] ?? 0;
const T = {
	ecu: [
		0,
		.025,
		.05,
		.075,
		.105
	],
	intake: [
		0,
		.015,
		.03,
		.045,
		.06
	],
	exhaust: [
		0,
		.02,
		.035,
		.055,
		.075
	],
	bigger: [
		0,
		.07,
		.13,
		.2,
		.28
	],
	kit: [
		0,
		.18,
		.3,
		.44,
		.6
	],
	kitBar: [
		0,
		.45,
		.7,
		1,
		1.35
	],
	grip: [
		0,
		.028,
		.055,
		.085,
		.12
	],
	brake: [
		0,
		.07,
		.13,
		.2,
		.28
	],
	weight: [
		0,
		.03,
		.06,
		.095,
		.13
	],
	clutch: [
		1.3,
		1.5,
		1.8,
		2.2,
		3
	],
	down: [
		0,
		.24,
		.48,
		.76,
		1.1
	],
	traction: [
		1,
		1.05,
		1.1,
		1.15,
		1.2
	],
	bottle: [
		0,
		.65,
		.85,
		1.1,
		1.35
	],
	push: [
		0,
		.8,
		.95,
		1.12,
		1.3
	]
};
/** Aplica las piezas sobre una copia. `room`: margen de mejora del auto (mucho en uno modesto, poco en un hiperauto). */
function install(base, b, room) {
	const u = b.upgrades, fit = {
		mech: base.mech,
		gears: base.gears.length
	}, lv = (id) => incompatible(fit, id) ? 0 : u[id], stock = UPGRADE_IDS.every((k) => lv(k) === 0), blown = base.induction.kind === "turbo", t = lv("turbo");
	if (stock) return {
		...base,
		nitro: 0
	};
	const breathe = (at(T.ecu, lv("ecu")) * (blown ? 1.5 : 1) + at(T.intake, lv("intake")) + at(T.exhaust, lv("exhaust"))) * room, press = t ? blown ? at(T.bigger, t) * Math.sqrt(room) : at(T.kit, t) * Math.sqrt(room) : 0, want = 1 + breathe + press, hold = base.gears.length === 1 ? 9 : at(T.clutch, lv("clutch")), gain = want > hold ? hold + (want - hold) * .35 : want;
	const slim = at(T.weight, lv("weight")) * (base.mass < 1100 ? .7 : 1), mass = Math.round(base.mass * (1 - slim) + (t && !blown ? 14 + t * 5 : t * 3) + lv("nitro") * 6), aero = lv("aero"), top = base.topSpeed * Math.cbrt(gain) * (1 - .006 * aero) * (1 + .004 * lv("transmission")), g = top / base.topSpeed, s = lv("suspension"), W = lv("tires");
	const induction = !t ? base.induction : blown ? {
		...base.induction,
		gain: base.induction.gain + .035 * t,
		rate: base.induction.rate * (1 - .09 * t),
		from: base.induction.from + .025 * t,
		bar: base.induction.bar * (1 + .14 * t)
	} : {
		...NO_BOOST,
		kind: "turbo",
		gain: press / want,
		rate: 3.1 - .3 * t,
		from: .2 + .03 * t,
		bar: at(T.kitBar, t),
		kit: true
	};
	const a = base.audio, audio = {
		...a,
		turbo: induction.kind === "turbo" ? Math.min(1, (a.turbo || .35) + .13 * t) : a.turbo,
		spool: t ? Math.max(.5, a.spool * (1 - .06 * t)) : a.spool,
		brightness: Math.min(1, a.brightness + .035 * lv("exhaust")),
		rasp: a.rasp * (1 + .07 * lv("exhaust")),
		pops: a.pops * (1 + .14 * lv("exhaust") + .06 * lv("ecu")),
		intake: a.intake * (1 + .14 * lv("intake")),
		level: a.level * (1 + .02 * lv("exhaust"))
	};
	return {
		...base,
		mass,
		power: base.power * gain,
		topSpeed: top,
		gears: base.gears.map((v) => v * g),
		shiftTime: base.shiftTime * (1 - .13 * lv("transmission")) * (1 - .05 * lv("clutch")),
		torquePeak: Math.min(.92, base.torquePeak + .008 * lv("ecu") + .006 * lv("exhaust")),
		coast: base.coast * (1 + .03 * lv("clutch")),
		grip: base.grip * (1 + at(T.grip, W) * Math.sqrt(room)),
		rough: base.rough * (1 + [
			0,
			0,
			.06,
			.16,
			.3
		][W] + .05 * s),
		brake: base.brake * (1 + at(T.brake, lv("brakes")) * Math.sqrt(room)),
		spring: base.spring * (1 + .08 * s),
		damping: base.damping * (1 + .095 * s),
		comHeight: base.comHeight - .014 * s,
		turn: base.turn * (1 + .012 * s),
		downforce: base.downforce + at(T.down, aero) * Math.sqrt(room),
		traction: at(T.traction, lv("differential")),
		driftPush: base.driftPush * (1 + .03 * lv("differential")),
		nitro: at(T.bottle, lv("nitro")),
		nitroPush: at(T.push, lv("nitro")) || 1,
		induction,
		audio
	};
}
// src/vehicles/config/specs.ts
/** Parámetros de manejo arcade: parten de cifras reales y se ajustan para jugar. */
/** Cuánto más agarra de lado que al acelerar: el giro arcade. No toca el derrape. */
const TURN = 1.25;
const K = "https://www.koenigsegg.com/technical-specifications-";
const HP = 745.7, unit = (x) => Math.max(0, Math.min(1, x));
/** Marcas cuyo nombre no es la primera palabra; Acura es la marca de Honda en Norteamérica. */
const BRANDS = {
	Aston: "Aston Martin",
	Acura: "Honda",
	"Mercedes-AMG": "Mercedes-Benz"
};
/** Parte del empuje que va adelante. */
const FRONT = {
	RWD: 0,
	AWD: .42,
	FWD: .68
};
function row(id, name, year, price, rep, specs, tune, blurb, license, source, drivetrain = "RWD", author = "Ddiaz Design") {
	const c = CHARACTER[id], n = specs.gears, top = tune.top / 3.6, first = c.feel.first / 3.6, maxRpm = tune.maxRpm ?? 8250, idle = Math.round((480 + maxRpm * .05) / 10) * 10, last = top * 1.04;
	const gears = Array.from({ length: n }, (_, i) => first * Math.pow(last / first, n === 1 ? 1 : Math.pow(i / (n - 1), .86)));
	const drive = {
		...c.feel,
		driftAngle: Math.max(.36, .56 + (c.feel.driftAngle - .56) * 1.6),
		idle,
		turn: TURN,
		rough: 1,
		grip: 1.55,
		downforce: 2.4,
		brake: 1.5,
		frontDrive: FRONT[drivetrain],
		travel: .13,
		nitro: 0,
		mech: MECHANICS[id],
		induction: factoryInduction(MECHANICS[id], year),
		shiftTime: .13,
		...tune,
		maxRpm,
		audio: {
			...c.voice,
			idleRpm: idle,
			maxRpm
		},
		gears,
		topSpeed: top,
		power: tune.power * HP
	};
	const r = (v, a, b) => Math.max(.1, Math.min(1, (v - a) / (b - a)));
	for (const q of [
		drive,
		drive.audio,
		drive.gears
	]) Object.freeze(q);
	const performance = performanceOf(drive);
	return {
		drive,
		info: {
			id,
			name,
			performance,
			cls: classOf(performance),
			brand: BRANDS[name.split(" ")[0]] ?? name.split(" ")[0],
			year,
			price,
			requiredReputation: rep,
			drivetrain,
			specs,
			blurb,
			author,
			license,
			sourceUrl: source,
			ratings: {
				speed: r(tune.top, 110, 485),
				acceleration: Math.sqrt(r(tune.power / tune.mass, .05, 1.05)),
				handling: r(drive.grip + drive.downforce * .05 - tune.mass * 12e-5, 1.1, 1.72),
				braking: r(drive.brake, .95, 1.75),
				drift: r(drive.driftAngle + drive.driftRate * .05 + drive.driftPush * .4, .72, 1.12)
			},
			trait: c.trait,
			engine: c.engine
		}
	};
}
const A = "CC-BY-4.0", N = "CC-BY-NC-SA-4.0", NC = "CC-BY-NC-4.0", sk = (s) => `https://sketchfab.com/${s}`;
const ROWS = [
	row("ccx", "Koenigsegg CCX", 2006, 86500, 310, {
		powerHp: 806,
		torqueNm: 920,
		massKg: null,
		topSpeedKmh: 395,
		gears: 6
	}, {
		mass: 1350,
		power: 720,
		top: 372,
		grip: 1.42,
		downforce: 1.5,
		brake: 1.32,
		maxRpm: 7600,
		shiftTime: .2
	}, "Doble compresor, caja de seis marchas y muy pocas ayudas. El punto de partida de toda leyenda.", N, sk("3d-models/2006-koenigsegg-ccx-10efe5c94dd747b4a5157cfd229a8049")),
	row("agera-rs", "Koenigsegg Agera RS", 2015, 25e4, 650, {
		powerHp: 1160,
		torqueNm: 1280,
		massKg: 1395,
		topSpeedKmh: 447,
		gears: 7
	}, {
		mass: 1395,
		power: 1060,
		top: 432,
		grip: 1.5,
		downforce: 2.6,
		brake: 1.45
	}, "Récord en carretera pública de 2017. Equilibrio entre carga aerodinámica y velocidad punta.", A, sk("3d-models/2015-koenigsegg-agera-rs-1909b03f6f5041aba88426a4bde560b9")),
	row("one-1", "Koenigsegg One:1", 2014, 351e3, 770, {
		powerHp: 1360,
		torqueNm: 1371,
		massKg: 1360,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1360,
		power: 1150,
		top: 434,
		grip: 1.58,
		downforce: 2.9,
		brake: 1.56
	}, "Un caballo por kilogramo. Pegado al asfalto cuanto más rápido vas.", N, sk("3d-models/2014-koenigsegg-one-1-d21c0d3ee5094938889a26d7215b91e5")),
	row("regera", "Koenigsegg Regera", 2016, 184e3, 540, {
		powerHp: 1500,
		torqueNm: 2e3,
		massKg: 1590,
		topSpeedKmh: null,
		gears: 1
	}, {
		mass: 1590,
		power: 1130,
		top: 412,
		grip: 1.48,
		downforce: 2.1,
		brake: 1.42
	}, "Transmisión directa sin cambios: empuje eléctrico continuo desde cero.", A, sk("3d-models/2015-koenigsegg-regera-da2a656bf0714c1caac0863786764729")),
	row("cc850", "Koenigsegg CC850", 2023, 260500, 660, {
		powerHp: 1385,
		torqueNm: 1385,
		massKg: 1385,
		topSpeedKmh: null,
		gears: 9
	}, {
		mass: 1385,
		power: 1110,
		top: 428,
		grip: 1.52,
		downforce: 2,
		brake: 1.5,
		shiftTime: .09,
		maxRpm: 8500
	}, "Homenaje al primer CC con mecánica moderna. Suave, ligero y sorprendentemente ágil.", A, sk("3d-models/2023-koenigsegg-cc850-c4f872da033944bfa3c4e44d07728806")),
	row("gemera", "Koenigsegg Gemera", 2024, 209500, 590, {
		powerHp: 2300,
		torqueNm: 2750,
		massKg: 2022,
		topSpeedKmh: null,
		gears: 9
	}, {
		mass: 2022,
		power: 1680,
		top: 404,
		grip: 1.5,
		downforce: 2.2,
		brake: 1.4,
		shiftTime: .08
	}, "Cuatro plazas y tracción total. La mejor salida de la parrilla, también bajo la lluvia.", N, sk("3d-models/2021-koenigsegg-gemera-d4cfb0e550e1495ba60c5275d3ce03d7"), "AWD"),
	row("jesko-attack", "Koenigsegg Jesko Attack", 2021, 454500, 870, {
		powerHp: 1600,
		torqueNm: 1500,
		massKg: 1420,
		topSpeedKmh: null,
		gears: 9
	}, {
		mass: 1420,
		power: 1260,
		top: 430,
		grip: 1.66,
		downforce: 3.1,
		brake: 1.7,
		shiftTime: .06,
		maxRpm: 8500
	}, "Hasta 1.400 kg de carga aerodinámica declarada. Nada gira como el Attack.", N, sk("3d-models/2023-koenigsegg-jesko-attack-18240b21b4d747c7b7e86a404c3a195a")),
	row("jesko-absolut", "Koenigsegg Jesko Absolut", 2021, 448e3, 870, {
		powerHp: 1600,
		torqueNm: 1500,
		massKg: 1390,
		topSpeedKmh: null,
		gears: 9
	}, {
		mass: 1390,
		power: 1290,
		top: 482,
		grip: 1.5,
		downforce: 1.6,
		brake: 1.6,
		shiftTime: .06,
		maxRpm: 8500
	}, "Sin alerón y con Cd 0,278: hecho para la recta más larga que encuentres.", A, sk("3d-models/2021-koenigsegg-jesko-absolut-f93822254a23482e9113df079b6d6475")),
	row("bmw-m3-e30", "BMW M3 Sport Evolution", 1990, 14e3, 0, {
		powerHp: 235,
		torqueNm: 240,
		massKg: null,
		topSpeedKmh: 250,
		gears: 5
	}, {
		mass: 1200,
		power: 238,
		top: 250,
		grip: 1.36,
		downforce: .7,
		brake: 1.18,
		shiftTime: .24,
		maxRpm: 7400
	}, "Cuatro cilindros, tracción trasera y un peso mínimo. Lento en la recta, honesto en cada curva.", N, sk("3d-models/1990-bmw-e30-m3-sport-evolution-ab2574c2d1414062bedc6a5457443757")),
	row("bmw-m1", "BMW M1", 1979, 15500, 0, {
		powerHp: 273,
		torqueNm: 330,
		massKg: 1300,
		topSpeedKmh: 265,
		gears: 5
	}, {
		mass: 1300,
		power: 280,
		top: 264,
		grip: 1.34,
		downforce: .8,
		brake: 1.14,
		shiftTime: .26,
		maxRpm: 7e3
	}, "Seis en línea central con carrocería italiana. El primer auto de la división M.", N, sk("3d-models/1979-bmw-m1-381d36aaa42e4a3a88502971f385334f")),
	row("lamborghini-miura", "Lamborghini Miura SV", 1971, 18500, 10, {
		powerHp: 380,
		torqueNm: 400,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1298,
		power: 370,
		top: 284,
		grip: 1.3,
		downforce: .5,
		brake: 1.08,
		shiftTime: .28,
		maxRpm: 7900
	}, "Doce cilindros atravesados detrás de los asientos. Hermoso y un poco traicionero.", N, sk("3d-models/1971-lamborghini-miura-sv-6f6a421c3c6e4454aa625072d454edab")),
	row("lamborghini-countach", "Lamborghini Countach LP400 S", 1978, 21500, 20, {
		powerHp: 345,
		torqueNm: 356,
		massKg: 1351,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1351,
		power: 352,
		top: 288,
		grip: 1.36,
		downforce: .9,
		brake: 1.14,
		shiftTime: .27,
		maxRpm: 7600
	}, "La cuña que colgó en todas las paredes. Neumáticos enormes y modales de otra época.", N, sk("3d-models/1978-lamborghini-countach-lp400s-7bb3704a15a84ce4a9d704ee393d3e20")),
	row("bmw-i8", "BMW i8", 2015, 19e3, 10, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 250,
		gears: 6
	}, {
		mass: 1535,
		power: 360,
		top: 256,
		grip: 1.42,
		downforce: 1,
		brake: 1.28,
		shiftTime: .1,
		maxRpm: 6500
	}, "Híbrido de tracción integral: sale con decisión y perdona casi todo.", N, sk("3d-models/2015-bmw-i8-16a133ad9a0644e6a6ed834fdab962e8"), "AWD"),
	row("bmw-m4-csl", "BMW M4 CSL", 2022, 49e3, 170, {
		powerHp: 543,
		torqueNm: 650,
		massKg: 1625,
		topSpeedKmh: 307,
		gears: 8
	}, {
		mass: 1625,
		power: 548,
		top: 320,
		grip: 1.48,
		downforce: 1.6,
		brake: 1.42,
		shiftTime: .1,
		maxRpm: 7200
	}, "Más liviano que un M4 y con el eje trasero siempre dispuesto a jugar.", N, sk("3d-models/2022-bmw-m4-csl-cbd90adb3b2c4af28da1ede516d55b79")),
	row("bmw-m3-gtr", "BMW M3 GTR (E46)", 2005, 67500, 240, {
		powerHp: 444,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1180,
		power: 480,
		top: 318,
		grip: 1.54,
		downforce: 2.1,
		brake: 1.52,
		shiftTime: .09,
		maxRpm: 8e3
	}, "V8 de carreras en una carrocería de calle, con su librea plateada y azul. El color que elijas cambia el plateado.", N, sk("3d-models/2005-bmw-m3-e46-gtr-nfs-most-wanted-2999936a393340c0a389c6bd31961a63")),
	row("ferrari-f40", "Ferrari F40", 1987, 49e3, 170, {
		powerHp: 471,
		torqueNm: 577,
		massKg: 1254,
		topSpeedKmh: 321,
		gears: 5
	}, {
		mass: 1254,
		power: 505,
		top: 332,
		grip: 1.42,
		downforce: 1.5,
		brake: 1.24,
		shiftTime: .23,
		maxRpm: 7750
	}, "Dos turbos, nada de ayudas. Espera el soplido y ten las manos listas.", A, sk("3d-models/1987-ferrari-f40-80b0cdeb364b4223a006f3be12f16dc4")),
	row("bmw-m5-cs", "BMW M5 CS", 2022, 47500, 160, {
		powerHp: 626,
		torqueNm: null,
		massKg: 1866,
		topSpeedKmh: 305,
		gears: 8
	}, {
		mass: 1825,
		power: 640,
		top: 322,
		grip: 1.46,
		downforce: 1.3,
		brake: 1.4,
		shiftTime: .1,
		maxRpm: 7200
	}, "Cuatro puertas, tracción integral y ritmo de superdeportivo.", N, sk("3d-models/2022-bmw-m5-cs-dc34c3fd9056460da48317ce0ff6b998"), "AWD"),
	row("ferrari-f50", "Ferrari F50", 1995, 63500, 230, {
		powerHp: 513,
		torqueNm: 471,
		massKg: 1230,
		topSpeedKmh: 325,
		gears: 6
	}, {
		mass: 1230,
		power: 535,
		top: 336,
		grip: 1.47,
		downforce: 1.8,
		brake: 1.34,
		shiftTime: .2,
		maxRpm: 8700
	}, "Doce cilindros emparentados con la Fórmula 1 y un cambio manual que exige precisión.", A, sk("3d-models/1995-ferrari-f50-9d7ec096be3546e3967ebdb5e4a87e31")),
	row("bugatti-eb110", "Bugatti EB110 Super Sport", 1992, 69500, 250, {
		powerHp: 603,
		torqueNm: 650,
		massKg: 1418,
		topSpeedKmh: 355,
		gears: 6
	}, {
		mass: 1418,
		power: 615,
		top: 358,
		grip: 1.45,
		downforce: 1.5,
		brake: 1.32,
		shiftTime: .2,
		maxRpm: 8250
	}, "Cuatro turbos y tracción integral en plena década de 1990. Estable como pocos.", N, sk("3d-models/1992-bugatti-eb110-super-sport-caf6332013dd4b8aaaaf0eeeeceee6c0"), "AWD"),
	row("lamborghini-murcielago", "Lamborghini Murciélago LP 670-4 SV", 2010, 70500, 260, {
		powerHp: 661,
		torqueNm: 660,
		massKg: 1746,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1640,
		power: 668,
		top: 350,
		grip: 1.48,
		downforce: 1.9,
		brake: 1.4,
		shiftTime: .15,
		maxRpm: 8e3
	}, "El último gran doce cilindros de su estirpe, con alerón fijo y carácter de sobra.", A, sk("3d-models/2010-lamborghini-murcielago-lp670-4-superveloce-4d95ec9f7cff4763a893ab5d18d84063"), "AWD"),
	row("ferrari-enzo", "Ferrari Enzo", 2002, 91e3, 320, {
		powerHp: 651,
		torqueNm: 657,
		massKg: 1480,
		topSpeedKmh: 355,
		gears: 6
	}, {
		mass: 1430,
		power: 665,
		top: 360,
		grip: 1.5,
		downforce: 2.1,
		brake: 1.44,
		shiftTime: .15,
		maxRpm: 8200
	}, "Aerodinámica activa y doce cilindros atmosféricos. Se vuelve más firme cuanto más corres.", N, sk("3d-models/2002-ferrari-enzo-9e790860a49d4594a6eef87cab190bba")),
	row("lamborghini-aventador-svj", "Lamborghini Aventador SVJ", 2019, 112e3, 390, {
		powerHp: 759,
		torqueNm: 720,
		massKg: 1525,
		topSpeedKmh: 350,
		gears: 7
	}, {
		mass: 1590,
		power: 768,
		top: 358,
		grip: 1.56,
		downforce: 2.7,
		brake: 1.52,
		shiftTime: .1,
		maxRpm: 8700
	}, "Carga aerodinámica que cambia de lado en cada curva. Brusco, ruidoso y muy rápido.", A, sk("3d-models/2019-lamborghini-aventador-svj-1910d24bbad34fdda0c4fe30f01b3cc1"), "AWD"),
	row("ferrari-daytona-sp3", "Ferrari Daytona SP3", 2022, 119500, 400, {
		powerHp: 829,
		torqueNm: 697,
		massKg: 1485,
		topSpeedKmh: 340,
		gears: 7
	}, {
		mass: 1485,
		power: 815,
		top: 358,
		grip: 1.55,
		downforce: 2.3,
		brake: 1.52,
		shiftTime: .08,
		maxRpm: 9500
	}, "Homenaje a los prototipos de los sesenta: 9.500 rpm sin turbos ni baterías.", N, sk("3d-models/2022-ferrari-daytona-sp3-36f271240bfd47d9aca48c2903703d6e")),
	row("lamborghini-veneno", "Lamborghini Veneno", 2013, 130500, 430, {
		powerHp: 740,
		torqueNm: 690,
		massKg: 1450,
		topSpeedKmh: 356,
		gears: 7
	}, {
		mass: 1490,
		power: 775,
		top: 362,
		grip: 1.58,
		downforce: 2.9,
		brake: 1.54,
		shiftTime: .11,
		maxRpm: 8400
	}, "Un prototipo de carreras con patente. Casi todo en él sirve para pegarse al suelo.", A, sk("3d-models/2013-lamborghini-veneno-d0cb32a70c3d4aa6b6036122f4924667"), "AWD"),
	row("ferrari-laferrari", "Ferrari LaFerrari", 2014, 155500, 490, {
		powerHp: 950,
		torqueNm: 900,
		massKg: 1585,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1480,
		power: 905,
		top: 372,
		grip: 1.57,
		downforce: 2.5,
		brake: 1.56,
		shiftTime: .08,
		maxRpm: 9250
	}, "El motor eléctrico rellena cada hueco del doce cilindros. Respuesta inmediata a cualquier régimen.", N, sk("3d-models/2014-ferrari-laferrari-8b46fa49718647de846387ef4c1e95b3")),
	row("bugatti-divo", "Bugatti Divo", 2019, 184e3, 540, {
		powerHp: 1479,
		torqueNm: 1600,
		massKg: null,
		topSpeedKmh: 380,
		gears: 7
	}, {
		mass: 1950,
		power: 1240,
		top: 396,
		grip: 1.55,
		downforce: 2.7,
		brake: 1.52,
		shiftTime: .09,
		maxRpm: 6900
	}, "Un Chiron afinado para curvas: cede velocidad punta a cambio de apoyo.", N, sk("3d-models/2019-bugatti-divo-7849e9f9cf2347c28fb5e41b1629991c"), "AWD"),
	row("bugatti-chiron", "Bugatti Chiron", 2016, 188e3, 550, {
		powerHp: 1479,
		torqueNm: 1600,
		massKg: 1995,
		topSpeedKmh: 420,
		gears: 7
	}, {
		mass: 1985,
		power: 1250,
		top: 428,
		grip: 1.48,
		downforce: 2,
		brake: 1.46,
		shiftTime: .09,
		maxRpm: 6900
	}, "Dieciséis cilindros y cuatro turbos. Pasa de 300 km/h como quien cambia de carril.", N, sk("3d-models/2016-bugatti-chiron-065129f73f2849029909d8beeea760ff"), "AWD"),
	row("bugatti-centodieci", "Bugatti Centodieci", 2020, 196e3, 560, {
		powerHp: 1578,
		torqueNm: 1600,
		massKg: 1976,
		topSpeedKmh: 380,
		gears: 7
	}, {
		mass: 1965,
		power: 1320,
		top: 400,
		grip: 1.54,
		downforce: 2.6,
		brake: 1.52,
		shiftTime: .09,
		maxRpm: 7e3
	}, "Guiño al EB110 con toda la fuerza del W16. Solo existen diez.", N, sk("3d-models/2020-bugatti-centodieci-8cadea870c3d483fab074c37432c2625"), "AWD"),
	row("bugatti-tourbillon", "Bugatti Tourbillon", 2026, 353500, 780, {
		powerHp: 1775,
		torqueNm: 2300,
		massKg: 1995,
		topSpeedKmh: 445,
		gears: 8
	}, {
		mass: 1940,
		power: 1540,
		top: 450,
		grip: 1.56,
		downforce: 2.4,
		brake: 1.6,
		shiftTime: .07,
		maxRpm: 9e3
	}, "V16 atmosférico y tres motores eléctricos. La única amenaza seria para el Absolut en la recta.", N, sk("3d-models/2026-bugatti-tourbillon-4f63f5a74611477989cefd9861b9784a"), "AWD"),
	row("bmw-m3-csl-e46", "BMW M3 CSL (E46)", 2003, 25e3, 40, {
		powerHp: null,
		torqueNm: null,
		massKg: 1385,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1385,
		power: 358,
		top: 272,
		grip: 1.45,
		downforce: 1.1,
		brake: 1.34,
		shiftTime: .12,
		maxRpm: 8e3
	}, "Techo de carbono, caja robotizada y un seis cilindros que canta hasta el corte.", N, sk("3d-models/2003-bmw-m3-csl-e46-9a44382562e243a78badb5c080714508"), "RWD"),
	row("bmw-m3-gtr-race", "BMW M3 GTR n.º 2 (E46)", 2005, 74e3, 270, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1120,
		power: 500,
		top: 308,
		grip: 1.57,
		downforce: 2.4,
		brake: 1.56,
		shiftTime: .08,
		maxRpm: 8200
	}, "El M3 de las carreras de resistencia, con la librea del equipo oficial. El color elegido cambia solo el blanco.", N, sk("3d-models/2005-bmw-m3-gtr-2-team-bmw-motorsport-63766f009bcb457ca9fdeed93e152f17"), "RWD", "OUTPISTON"),
	row("bmw-m5-e60", "BMW M5 (E60)", 2009, 36500, 100, {
		powerHp: 500,
		torqueNm: 520,
		massKg: null,
		topSpeedKmh: 250,
		gears: 7
	}, {
		mass: 1755,
		power: 525,
		top: 314,
		grip: 1.43,
		downforce: 1,
		brake: 1.34,
		shiftTime: .13,
		maxRpm: 8250
	}, "Cuatro puertas y diez cilindros. De lejos parece tranquilo; al arrancar, no.", N, sk("3d-models/2009-bmw-m5-e60-cf06f6e9cdd74b1687e313c12ef8b529"), "RWD", "OUTPISTON"),
	row("bmw-m4-gts", "BMW M4 GTS", 2016, 51500, 180, {
		powerHp: 493,
		torqueNm: 600,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1510,
		power: 512,
		top: 314,
		grip: 1.51,
		downforce: 1.9,
		brake: 1.46,
		shiftTime: .1,
		maxRpm: 7600
	}, "Alerón ajustable, jaula y neumáticos semilisos: un M4 que duerme en el circuito.", N, sk("3d-models/2016-bmw-m4-gts-8d8a6c753daa4cfd98fdf84f374c9c76"), "RWD", "OUTPISTON"),
	row("bmw-m3-e92", "BMW M3 (E92) Stance", 2008, 27e3, 50, {
		powerHp: 414,
		torqueNm: 400,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1600,
		power: 416,
		top: 286,
		grip: 1.43,
		downforce: 1,
		brake: 1.33,
		shiftTime: .12,
		maxRpm: 8300
	}, "Suspensión al piso y llantas doradas. Hecho para lucirse, pero corre en serio.", A, sk("3d-models/bmw-m3-e92-stance-c35a14d811b042d792a6da69381f7f80"), "RWD", "Black Snow"),
	row("bugatti-atlantic", "Bugatti Type 57SC Atlantic", 1936, 8500, 0, {
		powerHp: 200,
		torqueNm: null,
		massKg: 950,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 960,
		power: 208,
		top: 202,
		grip: 1.28,
		downforce: .4,
		brake: 1.06,
		shiftTime: .3,
		maxRpm: 6e3
	}, "Una de las piezas más valiosas de la historia del automóvil. Trátala con cariño.", A, sk("3d-models/1936-bugatti-type-57sc-atlantic-4d40726e8183405188b333189e235f3d"), "RWD", "Res1n"),
	row("bugatti-veyron", "Bugatti Veyron 16.4", 2009, 127500, 420, {
		powerHp: 987,
		torqueNm: 1250,
		massKg: 1888,
		topSpeedKmh: 407,
		gears: 7
	}, {
		mass: 1888,
		power: 1010,
		top: 408,
		grip: 1.45,
		downforce: 1.7,
		brake: 1.42,
		shiftTime: .1,
		maxRpm: 6500
	}, "El auto que hizo cotidianos los 400 km/h. Dos tonos y una calma que engaña.", N, sk("3d-models/2009-bugatti-veyron-164-33da16dacdb34d8088324a24645a1802"), "AWD"),
	row("bugatti-voiture-noire", "Bugatti La Voiture Noire", 2019, 198500, 570, {
		powerHp: 1479,
		torqueNm: 1600,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1990,
		power: 1300,
		top: 422,
		grip: 1.5,
		downforce: 2.1,
		brake: 1.5,
		shiftTime: .09,
		maxRpm: 6800
	}, "Pieza única, homenaje al Atlantic perdido. Negra, larga y carísima.", N, sk("3d-models/2019-bugatti-la-voiture-noire-5a4f0bad5ecb4fccafa2ea36f9bfaeea"), "AWD"),
	row("bugatti-bolide", "Bugatti Bolide", 2024, 479500, 890, {
		powerHp: 1578,
		torqueNm: 1600,
		massKg: 1450,
		topSpeedKmh: 380,
		gears: 7
	}, {
		mass: 1450,
		power: 1500,
		top: 408,
		grip: 1.67,
		downforce: 3.3,
		brake: 1.72,
		shiftTime: .07,
		maxRpm: 7100
	}, "El W16 sin concesiones: jaula, alerón y poco más. Para quien ya lo probó todo.", "CC-BY-NC-4.0", sk("3d-models/bugatti-bolide-2024-b5d4d4ea676540ebbf9fdcd5d63e7e1d"), "AWD", "SavinoWorks"),
	row("ferrari-250-gto", "Ferrari 250 GTO", 1962, 19e3, 10, {
		powerHp: 296,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 980,
		power: 300,
		top: 276,
		grip: 1.3,
		downforce: .6,
		brake: 1.1,
		shiftTime: .24,
		maxRpm: 7800
	}, "Leyenda de los sesenta. Derrapa con dulzura y suena como nada más en la calle.", N, sk("3d-models/1962-ferrari-250-gto-0d2a7ee6ace246c0b545280ca5cc4031"), "RWD"),
	row("ferrari-testarossa", "Ferrari Testarossa", 1984, 23500, 30, {
		powerHp: 385,
		torqueNm: 490,
		massKg: null,
		topSpeedKmh: 290,
		gears: 5
	}, {
		mass: 1506,
		power: 388,
		top: 290,
		grip: 1.39,
		downforce: .9,
		brake: 1.2,
		shiftTime: .24,
		maxRpm: 6900
	}, "Las branquias laterales más famosas de los ochenta y un doce cilindros bóxer detrás.", A, sk("3d-models/1984-ferrari-testarossa-f110-16b3c7c010b742acb3f18d0e1be64ac7"), "RWD"),
	row("ferrari-458-speciale", "Ferrari 458 Speciale", 2014, 79e3, 280, {
		powerHp: 597,
		torqueNm: 540,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1395,
		power: 612,
		top: 334,
		grip: 1.54,
		downforce: 2,
		brake: 1.5,
		shiftTime: .08,
		maxRpm: 9e3
	}, "El último V8 Ferrari sin turbos. Nueve mil vueltas de pura alegría.", N, sk("3d-models/2014-ferrari-458-speciale-dd0b0a79ec7e4a44906cd54a43d0b364"), "RWD"),
	row("ferrari-488-pista", "Ferrari 488 Pista", 2019, 109e3, 380, {
		powerHp: 710,
		torqueNm: 770,
		massKg: null,
		topSpeedKmh: 340,
		gears: 7
	}, {
		mass: 1385,
		power: 730,
		top: 346,
		grip: 1.56,
		downforce: 2.4,
		brake: 1.54,
		shiftTime: .07,
		maxRpm: 8e3
	}, "Turbos que casi no se notan y una franja que cruza el auto de punta a punta.", A, sk("3d-models/2019-ferrari-488-pista-1d1344847d8540e9a6a7f21184ab7769"), "RWD"),
	row("ferrari-sf90", "Ferrari SF90 Stradale", 2020, 128500, 430, {
		powerHp: 986,
		torqueNm: 800,
		massKg: 1570,
		topSpeedKmh: 340,
		gears: 8
	}, {
		mass: 1570,
		power: 985,
		top: 350,
		grip: 1.55,
		downforce: 2.3,
		brake: 1.55,
		shiftTime: .06,
		maxRpm: 8e3
	}, "Mil caballos entre gasolina y electricidad, repartidos a las cuatro ruedas.", N, sk("3d-models/2020-ferrari-sf90-stradale-b98147fea0da42d29a2e41a4aba0fc20"), "AWD"),
	row("ferrari-f80", "Ferrari F80", 2025, 235e3, 630, {
		powerHp: 1184,
		torqueNm: null,
		massKg: 1525,
		topSpeedKmh: 350,
		gears: 8
	}, {
		mass: 1525,
		power: 1190,
		top: 362,
		grip: 1.65,
		downforce: 3.1,
		brake: 1.68,
		shiftTime: .06,
		maxRpm: 9e3
	}, "El heredero de LaFerrari, con motor de resistencia y tres motores eléctricos.", A, sk("3d-models/ferrari-f80-35addb4868e341f6a90e9ebe4f4aaab1"), "AWD", "kjxws"),
	row("lamborghini-diablo-gt", "Lamborghini Diablo GT", 2e3, 59500, 210, {
		powerHp: 567,
		torqueNm: 630,
		massKg: 1460,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1460,
		power: 590,
		top: 344,
		grip: 1.45,
		downforce: 1.7,
		brake: 1.3,
		shiftTime: .22,
		maxRpm: 7500
	}, "Ochenta unidades, tracción trasera y ninguna red de seguridad.", N, sk("3d-models/2000-lamborghini-diablo-gt-adf40447a32c49e9a382a56bc5c89797"), "RWD"),
	row("lamborghini-gallardo", "Lamborghini Gallardo LP 570-4 Superleggera", 2011, 66e3, 240, {
		powerHp: 562,
		torqueNm: 540,
		massKg: 1340,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1340,
		power: 575,
		top: 332,
		grip: 1.5,
		downforce: 1.6,
		brake: 1.42,
		shiftTime: .11,
		maxRpm: 8300
	}, "Fibra de carbono por todos lados y un V10 gritón a la espalda.", N, sk("3d-models/2011-lamborghini-gallardo-lp570-4-superleggera-d87095db289f405bb43aa086bb4321d0"), "AWD"),
	row("lamborghini-sesto-elemento", "Lamborghini Sesto Elemento", 2012, 145e3, 470, {
		powerHp: 562,
		torqueNm: 540,
		massKg: 999,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1010,
		power: 580,
		top: 346,
		grip: 1.65,
		downforce: 2.5,
		brake: 1.64,
		shiftTime: .1,
		maxRpm: 8300
	}, "Casi todo es carbono, hasta los ejes. Pesa menos que muchos compactos.", N, sk("3d-models/2012-lamborghini-sesto-elemento-3afda9b41a6747ad848b783306df9d20"), "AWD"),
	row("lamborghini-sian", "Lamborghini Sián FKP 37", 2020, 114500, 390, {
		powerHp: 808,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 355,
		gears: 7
	}, {
		mass: 1590,
		power: 835,
		top: 358,
		grip: 1.55,
		downforce: 2.3,
		brake: 1.52,
		shiftTime: .09,
		maxRpm: 8700
	}, "El primer Lamborghini híbrido guarda energía en un supercondensador, no en una batería.", A, sk("3d-models/2020-lamborghini-sian-fkp-37-texture-reupload-f59fafa2f66841988cd35a089c3067ca"), "AWD", "Hari Prasath R"),
	row("lamborghini-huracan-sto", "Lamborghini Huracán STO", 2021, 94e3, 330, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1339,
		power: 645,
		top: 318,
		grip: 1.6,
		downforce: 2.8,
		brake: 1.6,
		shiftTime: .08,
		maxRpm: 8500
	}, "Capó de una pieza, aleta de tiburón y casi todo su apoyo en las curvas.", A, sk("3d-models/2021-lamborghini-huracan-sto-711ebe61062646508dc6cf4deeff0c97"), "RWD", "DisneyCars"),
	row("lamborghini-aventador-sdc", "Lamborghini Aventador SVJ SDC", 2019, 113e3, 390, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1575,
		power: 785,
		top: 356,
		grip: 1.57,
		downforce: 2.6,
		brake: 1.5,
		shiftTime: .1,
		maxRpm: 8600
	}, "El SVJ pasado por un preparador: llantas nuevas, postura baja y escape libre.", A, sk("3d-models/lamborghini-aventador-svj-sdc-free-784e4656aca649cca55d6b18740a19b2"), "AWD", "SDC PERFORMANCE™️"),
	row("lamborghini-centenario", "Lamborghini Centenario LP 770-4", 2016, 113e3, 390, {
		powerHp: 759,
		torqueNm: 690,
		massKg: 1520,
		topSpeedKmh: 350,
		gears: 7
	}, {
		mass: 1520,
		power: 775,
		top: 352,
		grip: 1.57,
		downforce: 2.5,
		brake: 1.53,
		shiftTime: .1,
		maxRpm: 8600
	}, "Hecho para el centenario del fundador. Carbono a la vista y filos por todas partes.", A, sk("3d-models/lamborghini-centenario-lp-770-interior-sdc-d679af35b5694301a185c7454a700c73"), "AWD", "SDC PERFORMANCE™️"),
	row("lamborghini-revuelto", "Lamborghini Revuelto", 2023, 127500, 420, {
		powerHp: 1001,
		torqueNm: 725,
		massKg: 1772,
		topSpeedKmh: null,
		gears: 8
	}, {
		mass: 1772,
		power: 1005,
		top: 356,
		grip: 1.56,
		downforce: 2.4,
		brake: 1.57,
		shiftTime: .06,
		maxRpm: 9500
	}, "El V12 sigue vivo, ahora con ayuda eléctrica y nueve mil quinientas vueltas.", A, sk("3d-models/lamborghini-revuelto-099b60042519463ead19ce054d479724"), "AWD", "Anatolian Studios"),
	row("mclaren-f1", "McLaren F1", 1993, 109e3, 380, {
		powerHp: 618,
		torqueNm: 650,
		massKg: null,
		topSpeedKmh: 386,
		gears: 6
	}, {
		mass: 1138,
		power: 640,
		top: 388,
		grip: 1.47,
		downforce: 1.4,
		brake: 1.32,
		shiftTime: .19,
		maxRpm: 7600
	}, "Asiento al centro y récord de velocidad durante años. Un clásico que aún asusta.", A, sk("3d-models/1993-mclaren-f1-e65078da5526496e958e0556917961a9"), "RWD"),
	row("mclaren-720s", "McLaren 720S", 2017, 102500, 360, {
		powerHp: 710,
		torqueNm: 770,
		massKg: 1419,
		topSpeedKmh: 341,
		gears: 7
	}, {
		mass: 1419,
		power: 735,
		top: 348,
		grip: 1.54,
		downforce: 2.1,
		brake: 1.53,
		shiftTime: .07,
		maxRpm: 8100
	}, "Cabina de cristal y suspensión hidráulica: rapidísimo y nada brusco.", A, sk("3d-models/2017-mclaren-720s-738727995dd7489086975659fe852637"), "RWD"),
	row("mclaren-speedtail", "McLaren Speedtail", 2020, 179e3, 530, {
		powerHp: 1036,
		torqueNm: 1150,
		massKg: 1430,
		topSpeedKmh: 403,
		gears: 7
	}, {
		mass: 1430,
		power: 1070,
		top: 408,
		grip: 1.47,
		downforce: 1.3,
		brake: 1.46,
		shiftTime: .07,
		maxRpm: 8e3
	}, "Tres asientos y ruedas delanteras carenadas. Nació para una sola cosa: la recta.", A, sk("3d-models/2020-mclaren-speedtail-f2364571602342e798b98f8fee14e2ed"), "RWD"),
	row("mclaren-solus-gt", "McLaren Solus GT", 2023, 243500, 640, {
		powerHp: 829,
		torqueNm: 650,
		massKg: 1e3,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1010,
		power: 840,
		top: 338,
		grip: 1.7,
		downforce: 3.5,
		brake: 1.74,
		shiftTime: .05,
		maxRpm: 1e4
	}, "Salió de un videojuego y terminó en la pista: un asiento y cúpula deslizante.", A, sk("3d-models/2023-mclaren-solus-gt-452421d5d503479bb6e75e4a627b5490"), "RWD"),
	row("mclaren-w1", "McLaren W1", 2025, 278500, 690, {
		powerHp: 1258,
		torqueNm: 1340,
		massKg: 1399,
		topSpeedKmh: 350,
		gears: 8
	}, {
		mass: 1399,
		power: 1265,
		top: 362,
		grip: 1.66,
		downforce: 3.1,
		brake: 1.68,
		shiftTime: .06,
		maxRpm: 9200
	}, "Sucesor del F1 y del P1. Más de mil doscientos caballos y solo dos ruedas motrices.", N, sk("3d-models/2025-mclaren-w1-519ee6f9089b4d548cd4384ef159f62e"), "RWD"),
	row("mclaren-p1", "McLaren P1 MSO", 2013, 162e3, 500, {
		powerHp: 903,
		torqueNm: 900,
		massKg: 1395,
		topSpeedKmh: 350,
		gears: 7
	}, {
		mass: 1395,
		power: 925,
		top: 358,
		grip: 1.59,
		downforce: 2.8,
		brake: 1.58,
		shiftTime: .07,
		maxRpm: 8200
	}, "Uno de los tres híbridos que cambiaron la década pasada, en acabado MSO.", N, sk("3d-models/free-mclaren-p1-mso-c7687064e08c4be9a0af88e98bcf0a8e"), "RWD", "bohmerang"),
	row("mclaren-675lt", "McLaren 675LT", 2015, 96e3, 340, {
		powerHp: 666,
		torqueNm: 700,
		massKg: 1230,
		topSpeedKmh: 330,
		gears: 7
	}, {
		mass: 1328,
		power: 690,
		top: 336,
		grip: 1.55,
		downforce: 2.2,
		brake: 1.52,
		shiftTime: .08,
		maxRpm: 8100
	}, "«LT» viene de cola larga. Menos kilos, más apoyo y un escape de titanio.", A, sk("3d-models/mclaren-675lt-f6e0921650fb4ebbb21554251479cf26"), "RWD", "tdh082"),
	row("mclaren-765lt", "McLaren 765LT", 2020, 122500, 410, {
		powerHp: 755,
		torqueNm: null,
		massKg: 1339,
		topSpeedKmh: 330,
		gears: 7
	}, {
		mass: 1339,
		power: 778,
		top: 338,
		grip: 1.59,
		downforce: 2.6,
		brake: 1.58,
		shiftTime: .06,
		maxRpm: 8200
	}, "Ochenta kilos menos que un 720S y marchas más cortas. Se nota.", N, sk("3d-models/mclaren-765lt-wwwvecarzcom-2c9a88b5c2c845509cc18b2cfe631954"), "RWD", "vecarz"),
	row("mclaren-senna", "McLaren Senna", 2018, 186500, 550, {
		powerHp: 789,
		torqueNm: 800,
		massKg: 1198,
		topSpeedKmh: 335,
		gears: 7
	}, {
		mass: 1198,
		power: 805,
		top: 340,
		grip: 1.68,
		downforce: 3.3,
		brake: 1.7,
		shiftTime: .06,
		maxRpm: 8200
	}, "Feo para algunos, imbatible para el cronómetro. Lleva el nombre de Ayrton Senna.", A, sk("3d-models/mclaren-senna-free-ea3e43a6eb004853a87fe9c58422eb96"), "RWD", "Black Snow"),
	row("nissan-240z", "Nissan 240Z", 1971, 7500, 0, {
		powerHp: 151,
		torqueNm: 198,
		massKg: 1044,
		topSpeedKmh: 201,
		gears: 5
	}, {
		mass: 1044,
		power: 165,
		top: 204,
		grip: 1.32,
		downforce: .5,
		brake: 1.08,
		shiftTime: .25,
		maxRpm: 7e3
	}, "El deportivo japonés que conquistó al mundo. Sencillo, liviano y bonito.", N, sk("3d-models/1971-datsun-240z-8bec65df05a842778d82befff836984d"), "RWD"),
	row("nissan-gtr-r32", "Nissan Skyline GT-R (R32)", 1989, 17500, 0, {
		powerHp: 276,
		torqueNm: null,
		massKg: 1430,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1430,
		power: 300,
		top: 252,
		grip: 1.43,
		downforce: .9,
		brake: 1.28,
		shiftTime: .2,
		maxRpm: 8e3
	}, "El que ganó tanto que cambió el reglamento. Tracción integral inteligente.", N, sk("3d-models/1989-nissan-skyline-gt-r-r32-ba48a6529b8e47eeb43a6e19c227abfd"), "AWD"),
	row("nissan-gtr-r33", "Nissan Skyline GT-R V-Spec (R33)", 1997, 19500, 10, {
		powerHp: 276,
		torqueNm: null,
		massKg: 1540,
		topSpeedKmh: 250,
		gears: 5
	}, {
		mass: 1500,
		power: 312,
		top: 256,
		grip: 1.45,
		downforce: 1.1,
		brake: 1.31,
		shiftTime: .19,
		maxRpm: 8e3
	}, "Más distancia entre ejes, más estabilidad. El GT-R subestimado.", N, sk("3d-models/1997-nissan-skyline-gt-r-v-spec-r33-ecabd8dec591401495b5ec511e0f82e0"), "AWD"),
	row("nissan-gtr-r34", "Nissan Skyline GT-R (R34)", 2002, 23e3, 30, {
		powerHp: 276,
		torqueNm: null,
		massKg: 1560,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1530,
		power: 336,
		top: 264,
		grip: 1.48,
		downforce: 1.3,
		brake: 1.36,
		shiftTime: .17,
		maxRpm: 8e3
	}, "El Skyline de los pósters. Corto, musculoso y con pantalla de datos a bordo.", N, sk("3d-models/2002-nissan-skyline-r34-gt-r-bb7b67852aee412eacc9c97270886a50"), "AWD"),
	row("nissan-silvia-s15", "Nissan Silvia S15 Spec-S Aero", 1999, 1e4, 0, {
		powerHp: 163,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1200,
		power: 182,
		top: 220,
		grip: 1.38,
		downforce: .8,
		brake: 1.2,
		shiftTime: .18,
		maxRpm: 7200
	}, "La favorita de los driftistas: liviana, tracción trasera y mucho volante.", N, sk("3d-models/1999-nissan-silvia-s15-spec-s-aero-b520fe10c0374d168ab349dc6528e5af"), "RWD"),
	row("nissan-350z", "Nissan 350Z", 2006, 16500, 0, {
		powerHp: 300,
		torqueNm: 353,
		massKg: 1450,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1450,
		power: 300,
		top: 252,
		grip: 1.41,
		downforce: .8,
		brake: 1.26,
		shiftTime: .17,
		maxRpm: 7e3
	}, "Un Z moderno, honesto y barato de poner de lado.", N, sk("3d-models/2006-nissan-350z-adec36540a4b42faa2a2f8c09ac73652"), "RWD"),
	row("nissan-370z", "Nissan 370Z Sport Touring", 2020, 2e4, 10, {
		powerHp: 332,
		torqueNm: 366,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1496,
		power: 332,
		top: 260,
		grip: 1.44,
		downforce: 1,
		brake: 1.31,
		shiftTime: .15,
		maxRpm: 7500
	}, "Más corto y potente que su hermano mayor. Rápido para meterse en problemas.", N, sk("3d-models/2020-nissan-370z-sport-touring-16a10e686dcd4fe3942f904a1879c0e3"), "RWD"),
	row("nissan-gtr-nismo", "Nissan GT-R Nismo", 2024, 7e4, 250, {
		powerHp: 600,
		torqueNm: 652,
		massKg: 1720,
		topSpeedKmh: 315,
		gears: 6
	}, {
		mass: 1720,
		power: 640,
		top: 326,
		grip: 1.56,
		downforce: 2.1,
		brake: 1.54,
		shiftTime: .07,
		maxRpm: 7100
	}, "Años de evolución en un solo auto. Capó y techo de carbono.", N, sk("3d-models/2024-nissan-gt-r-nismo-20a14338df064c06a3606bab6894adbc"), "AWD"),
	row("nissan-300zx", "Nissan 300ZX Twin Turbo (Z32)", 1990, 16e3, 0, {
		powerHp: 300,
		torqueNm: 384,
		massKg: null,
		topSpeedKmh: 250,
		gears: 5
	}, {
		mass: 1520,
		power: 302,
		top: 252,
		grip: 1.4,
		downforce: .9,
		brake: 1.25,
		shiftTime: .21,
		maxRpm: 7e3
	}, "Líneas limpias, faros bajos y dos turbos. Diseño que no envejeció.", A, sk("3d-models/nissan-300zx-twin-turbo-2seater-z32-034c5cffb20a41b18581664cc9064b4b"), "RWD", "GT Cars: Hyperspeed"),
	row("pagani-zonda-c12", "Pagani Zonda C12", 1999, 50500, 170, {
		powerHp: null,
		torqueNm: null,
		massKg: 1250,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1250,
		power: 480,
		top: 324,
		grip: 1.47,
		downforce: 1.5,
		brake: 1.32,
		shiftTime: .2,
		maxRpm: 7e3
	}, "El primer Pagani. Cuatro escapes en círculo y detalles de relojería.", A, sk("3d-models/1999-pagani-zonda-c12-f43e61098c4646d9941be59729ac6fa8"), "RWD", "Dave Love SketchFab"),
	row("pagani-zonda-cinque", "Pagani Zonda Cinque", 2009, 134e3, 440, {
		powerHp: 669,
		torqueNm: 780,
		massKg: 1210,
		topSpeedKmh: 350,
		gears: 6
	}, {
		mass: 1210,
		power: 685,
		top: 352,
		grip: 1.6,
		downforce: 2.5,
		brake: 1.58,
		shiftTime: .09,
		maxRpm: 7600
	}, "Cinco unidades, carbono con titanio y una franja roja de punta a punta.", N, sk("3d-models/2009-pagani-zonda-cinque-4f1b029b380f48c097dc294b8a98fe96"), "RWD"),
	row("pagani-zonda-r", "Pagani Zonda R", 2009, 205500, 580, {
		powerHp: null,
		torqueNm: null,
		massKg: 1070,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1070,
		power: 760,
		top: 348,
		grip: 1.68,
		downforce: 3.2,
		brake: 1.69,
		shiftTime: .05,
		maxRpm: 8e3
	}, "Comparte poquísimas piezas con el Zonda de calle. Solo existe para la pista.", N, sk("3d-models/2009-pagani-zonda-r-b1e2c8b352904dc49be196b65b57f1b1"), "RWD"),
	row("pagani-zonda-revolucion", "Pagani Zonda Revolución", 2013, 238500, 630, {
		powerHp: null,
		torqueNm: null,
		massKg: 1070,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1070,
		power: 810,
		top: 354,
		grip: 1.69,
		downforce: 3.4,
		brake: 1.71,
		shiftTime: .05,
		maxRpm: 8e3
	}, "La despedida del Zonda R: más potencia y un alerón que se mueve solo.", N, sk("3d-models/2013-pagani-zonda-revolucion-1ca0266a0a8748a5a6e0cf5170988f15"), "RWD"),
	row("pagani-huayra-bc", "Pagani Huayra BC", 2016, 162e3, 500, {
		powerHp: 754,
		torqueNm: 1e3,
		massKg: 1218,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1218,
		power: 765,
		top: 360,
		grip: 1.61,
		downforce: 2.7,
		brake: 1.6,
		shiftTime: .08,
		maxRpm: 6500
	}, "Lleva las iniciales de Benny Caiola, primer cliente de la marca.", N, sk("3d-models/2016-pagani-huayra-bc-013a102992cb4dda9035e018b7a6addb"), "RWD"),
	row("pagani-huayra-r", "Pagani Huayra R", 2021, 260500, 660, {
		powerHp: 838,
		torqueNm: 750,
		massKg: 1050,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1050,
		power: 860,
		top: 350,
		grip: 1.7,
		downforce: 3.5,
		brake: 1.73,
		shiftTime: .05,
		maxRpm: 9e3
	}, "Un motor nuevo, sin turbos ni filtros, para escucharlo desde el otro lado del circuito.", A, sk("3d-models/pagani-huayra-r-special-thanks-for-300-followers-760fd19891d34f4aa93bed041f696eb4"), "RWD", "kevin (ケビン)"),
	row("pagani-utopia", "Pagani Utopia", 2023, 148e3, 470, {
		powerHp: 852,
		torqueNm: 1100,
		massKg: 1280,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1280,
		power: 875,
		top: 358,
		grip: 1.56,
		downforce: 2.1,
		brake: 1.55,
		shiftTime: .12,
		maxRpm: 6700
	}, "En plena era digital, una palanca de cambios a la vista y relojes de aguja.", N, sk("3d-models/2023-pagani-utopia-75e0102fbaf1424bb53f5357ee49bc73"), "RWD"),
	row("porsche-911-rs-72", "Porsche 911 Carrera RS 2.7", 1972, 13500, 0, {
		powerHp: 207,
		torqueNm: 255,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 980,
		power: 214,
		top: 243,
		grip: 1.35,
		downforce: .7,
		brake: 1.15,
		shiftTime: .22,
		maxRpm: 7300
	}, "Cola de pato y letras en el costado. La raíz de todos los RS.", N, sk("3d-models/1972-porsche-911-carrera-rs-7b8685a3bfc746c3ab64753346a36332"), "RWD", "OUTPISTON"),
	row("porsche-959", "Porsche 959", 1987, 43e3, 140, {
		powerHp: 444,
		torqueNm: 500,
		massKg: 1450,
		topSpeedKmh: 317,
		gears: 6
	}, {
		mass: 1450,
		power: 470,
		top: 320,
		grip: 1.46,
		downforce: 1.4,
		brake: 1.33,
		shiftTime: .19,
		maxRpm: 7500
	}, "En los ochenta ya tenía tracción integral electrónica y dos turbos en secuencia.", A, sk("3d-models/1987-porsche-959-678ed0b096bd4b99839888eef6075666"), "AWD", "valvetin"),
	row("porsche-911-gt1", "Porsche 911 GT1 Straßenversion", 1998, 98e3, 350, {
		powerHp: 537,
		torqueNm: 600,
		massKg: 1150,
		topSpeedKmh: 308,
		gears: 6
	}, {
		mass: 1150,
		power: 560,
		top: 324,
		grip: 1.61,
		downforce: 2.7,
		brake: 1.56,
		shiftTime: .15,
		maxRpm: 7400
	}, "Un auto de Le Mans con luces y placas. Hubo que hacer unos cuantos para poder correr.", N, sk("3d-models/1998-porsche-911-gt1-straenversion-de18411fee0d455fab2168930642cb01"), "RWD"),
	row("porsche-carrera-gt", "Porsche Carrera GT", 2004, 85500, 310, {
		powerHp: 603,
		torqueNm: 590,
		massKg: 1380,
		topSpeedKmh: 330,
		gears: 6
	}, {
		mass: 1380,
		power: 625,
		top: 340,
		grip: 1.55,
		downforce: 2,
		brake: 1.5,
		shiftTime: .13,
		maxRpm: 8400
	}, "Embrague de cerámica, pomo de madera y uno de los mejores sonidos de la historia.", N, sk("3d-models/2004-porsche-carrera-gt-a43be10ac0174dc0a35984c2d41d4058"), "RWD"),
	row("porsche-911-gt2-rs", "Porsche 911 GT2 RS Weissach", 2018, 117500, 400, {
		powerHp: 691,
		torqueNm: 750,
		massKg: 1470,
		topSpeedKmh: 340,
		gears: 7
	}, {
		mass: 1470,
		power: 715,
		top: 348,
		grip: 1.6,
		downforce: 2.6,
		brake: 1.62,
		shiftTime: .06,
		maxRpm: 7200
	}, "El 911 de calle más bruto de su generación, con el paquete Weissach.", N, sk("3d-models/2018-porsche-911-gt2-rs-weissach-package-3d84bed1c5794403a80580eebc2a4c72"), "RWD"),
	row("porsche-918", "Porsche 918 Spyder", 2015, 117e3, 400, {
		powerHp: 875,
		torqueNm: 1280,
		massKg: null,
		topSpeedKmh: 345,
		gears: 7
	}, {
		mass: 1674,
		power: 895,
		top: 350,
		grip: 1.57,
		downforce: 2.4,
		brake: 1.56,
		shiftTime: .06,
		maxRpm: 9150
	}, "Los escapes salen junto a los reposacabezas. Híbrido, integral y rapidísimo en Nürburgring.", A, sk("3d-models/porsche-918-spyder-2015-wwwvecarzcom-9fb9a088d0704a06ba69a8a6de100f10"), "AWD", "vecarz"),
	row("porsche-911-gt3-rs", "Porsche 911 GT3 RS (992)", 2023, 83e3, 300, {
		powerHp: 518,
		torqueNm: 465,
		massKg: 1450,
		topSpeedKmh: 296,
		gears: 7
	}, {
		mass: 1450,
		power: 540,
		top: 306,
		grip: 1.66,
		downforce: 3.2,
		brake: 1.66,
		shiftTime: .06,
		maxRpm: 9e3
	}, "Más apoyo que muchos autos de carreras y un bóxer que vive arriba de las ocho mil.", A, sk("3d-models/porsche-gt3-rs-e738eae819c34d19a31dd066c45e0f3d"), "RWD", "Black Snow"),
	row("toyota-ae86", "Toyota Sprinter Trueno AE86", 1985, 7500, 0, {
		powerHp: 128,
		torqueNm: 149,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 930,
		power: 142,
		top: 198,
		grip: 1.33,
		downforce: .5,
		brake: 1.12,
		shiftTime: .2,
		maxRpm: 7800
	}, "El rey de los pasos de montaña. Poca potencia y toda la diversión.", N, sk("3d-models/1985-toyota-sprinter-trueno-ae86-1840242586ba4c72a153f983ee100542"), "RWD"),
	row("toyota-supra-mk4", "Toyota Supra SZ-R (A80)", 1994, 14500, 0, {
		powerHp: 222,
		torqueNm: 284,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1450,
		power: 250,
		top: 242,
		grip: 1.42,
		downforce: 1,
		brake: 1.28,
		shiftTime: .18,
		maxRpm: 7e3
	}, "El motor más querido por los preparadores, en la carrocería más reconocible.", N, sk("3d-models/1994-toyota-supra-sz-r-mk-iv-6d7c991bd14542de85ea31b6233b859d"), "RWD"),
	row("toyota-gr-supra", "Toyota GR Supra", 2020, 23e3, 30, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 250,
		gears: 8
	}, {
		mass: 1542,
		power: 340,
		top: 264,
		grip: 1.47,
		downforce: 1.2,
		brake: 1.38,
		shiftTime: .1,
		maxRpm: 6500
	}, "Regresa el nombre. Batalla corta, reparto parejo y un turbo muy dispuesto.", N, sk("3d-models/2020-toyota-gr-supra-4b829105275f4e06a824fad6d1eaf259"), "RWD"),
	row("toyota-gr-yaris", "Toyota GR Yaris", 2021, 16e3, 0, {
		powerHp: null,
		torqueNm: null,
		massKg: 1280,
		topSpeedKmh: 230,
		gears: 6
	}, {
		mass: 1280,
		power: 262,
		top: 232,
		grip: 1.45,
		downforce: .9,
		brake: 1.34,
		shiftTime: .15,
		maxRpm: 7e3
	}, "Un homologado de rally con placas. Chiquito, tosco y adictivo.", N, sk("3d-models/2021-toyota-gr-yaris-98e6611ad034451982b6a9908c63fc47"), "AWD"),
	row("toyota-gr-corolla", "Toyota GR Corolla", 2023, 16e3, 0, {
		powerHp: 300,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1474,
		power: 300,
		top: 236,
		grip: 1.44,
		downforce: .9,
		brake: 1.33,
		shiftTime: .15,
		maxRpm: 7e3
	}, "Cinco puertas, tres cilindros, tres escapes y tracción a las cuatro.", A, sk("3d-models/2023-toyota-gr-corolla-4571be42b9e64986901b360329625269"), "AWD", "tonielpro520"),
	row("toyota-celica-gt4", "Toyota Celica GT-Four (ST205)", 1994, 14e3, 0, {
		powerHp: 252,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1380,
		power: 254,
		top: 240,
		grip: 1.41,
		downforce: .8,
		brake: 1.24,
		shiftTime: .2,
		maxRpm: 7200
	}, "Homologada para el Mundial de Rally. Cuatro faros redondos y tracción total.", A, sk("3d-models/toyota-celica-st205-gt4-af4fec1626f047339857d98b4f0f7273"), "AWD", "Rtag63"),
	row("toyota-mr2", "Toyota MR2 (SW20)", 1993, 14500, 0, {
		powerHp: 242,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1270,
		power: 244,
		top: 242,
		grip: 1.4,
		downforce: .8,
		brake: 1.24,
		shiftTime: .19,
		maxRpm: 7200
	}, "Un pequeño exótico al alcance de muchos. Si lo provocas, contesta.", A, sk("3d-models/toyota-mr2-sw20-rev-2-1993-2f371671ca984abea31e0f851e62918b"), "RWD", "Nominous"),
	row("aston-db5", "Aston Martin DB5 Vantage", 1964, 11e3, 0, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1500,
		power: 286,
		top: 236,
		grip: 1.31,
		downforce: .6,
		brake: 1.12,
		shiftTime: .26,
		maxRpm: 6200
	}, "Traje a la medida y modales impecables. Que no te engañe: también sabe correr.", N, sk("3d-models/1964-aston-martin-db5-vantage-dc926ee59c5b4556a7a0c05e39e22077"), "RWD"),
	row("aston-dbs", "Aston Martin DBS V12", 2009, 39e3, 120, {
		powerHp: 510,
		torqueNm: 570,
		massKg: 1695,
		topSpeedKmh: 307,
		gears: 6
	}, {
		mass: 1695,
		power: 528,
		top: 314,
		grip: 1.45,
		downforce: 1.1,
		brake: 1.36,
		shiftTime: .15,
		maxRpm: 6800
	}, "El gran turismo del agente secreto: carbono, doce cilindros y mucha clase.", N, sk("3d-models/2009-aston-martin-dbs-f3bc617a1f384ed284d9f8bad12f1db1"), "RWD", "OUTPISTON"),
	row("aston-one-77", "Aston Martin One-77", 2011, 98e3, 350, {
		powerHp: 750,
		torqueNm: 750,
		massKg: 1630,
		topSpeedKmh: 354,
		gears: 6
	}, {
		mass: 1630,
		power: 770,
		top: 358,
		grip: 1.54,
		downforce: 1.8,
		brake: 1.5,
		shiftTime: .13,
		maxRpm: 7500
	}, "Solo se armaron setenta y siete. Aluminio martillado a mano sobre un casco de carbono.", N, sk("3d-models/2011-aston-martin-one-77-f93cdfb6406f4f4dbc9f7b2dcb0f0ebd"), "RWD"),
	row("aston-victor", "Aston Martin Victor", 2020, 121e3, 410, {
		powerHp: 836,
		torqueNm: 821,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1600,
		power: 850,
		top: 350,
		grip: 1.58,
		downforce: 2.5,
		brake: 1.58,
		shiftTime: .17,
		maxRpm: 7500
	}, "Pieza única. Cara de los setenta, corazón de hiperauto y palanca de seis marchas.", N, sk("3d-models/2020-aston-martin-victor-c46e1668332d4de092eef421fd234662"), "RWD"),
	row("aston-v12-vantage", "Aston Martin V12 Vantage", 2023, 69e3, 250, {
		powerHp: 690,
		torqueNm: 753,
		massKg: null,
		topSpeedKmh: 322,
		gears: 8
	}, {
		mass: 1795,
		power: 705,
		top: 326,
		grip: 1.53,
		downforce: 2.1,
		brake: 1.52,
		shiftTime: .09,
		maxRpm: 6700
	}, "La despedida del doce cilindros en el Vantage más chico. 333 ejemplares y mucho ruido.", N, sk("3d-models/2023-aston-martin-v12-vantage-66e1c58da9db4247ad08a8f69d84bf96"), "RWD"),
	row("aston-valkyrie", "Aston Martin Valkyrie", 2022, 358500, 780, {
		powerHp: 1160,
		torqueNm: 900,
		massKg: null,
		topSpeedKmh: null,
		gears: 7
	}, {
		mass: 1270,
		power: 1130,
		top: 378,
		grip: 1.71,
		downforce: 3.6,
		brake: 1.74,
		shiftTime: .06,
		maxRpm: 11e3
	}, "Pensado por gente de Fórmula 1. Más aire que carrocería y once mil vueltas.", A, sk("3d-models/aston-martin-valkyrie-f8a34830d25a4cfba38ae9694773a386"), "RWD", "Res1n"),
	row("aston-vulcan", "Aston Martin Vulcan", 2016, 173500, 520, {
		powerHp: 820,
		torqueNm: 780,
		massKg: 1350,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1350,
		power: 835,
		top: 344,
		grip: 1.67,
		downforce: 3.2,
		brake: 1.7,
		shiftTime: .07,
		maxRpm: 7800
	}, "Solo para pista: veinticuatro ejemplares, escapes laterales y un bramido volcánico.", NC, sk("3d-models/aston-martin-vulcan-f84e8f459edb480490fb997db192b473"), "RWD", "temich"),
	row("audi-quattro-s1", "Audi Sport quattro S1", 1986, 42e3, 130, {
		powerHp: null,
		torqueNm: 480,
		massKg: 1090,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1090,
		power: 480,
		top: 254,
		grip: 1.52,
		downforce: 2.2,
		brake: 1.44,
		shiftTime: .15,
		maxRpm: 8e3
	}, "Alerones sobre alerones. El Grupo B en su forma más salvaje.", N, sk("3d-models/1986-audi-quattro-s1-2-hb-audi-team-sport-dad631d4a4674953beb03640dbc448cd"), "AWD", "OUTPISTON"),
	row("audi-rs2", "Audi RS2 Avant", 1995, 17500, 0, {
		powerHp: 311,
		torqueNm: 410,
		massKg: 1595,
		topSpeedKmh: 262,
		gears: 6
	}, {
		mass: 1595,
		power: 316,
		top: 262,
		grip: 1.41,
		downforce: .8,
		brake: 1.27,
		shiftTime: .2,
		maxRpm: 7e3
	}, "La camioneta que inventó la receta: familia atrás, turbo adelante.", N, sk("3d-models/1995-audi-rs2-avant-a36e8d20554c4af1bea5170e43528aa3"), "AWD", "OUTPISTON"),
	row("audi-rs4", "Audi RS4 (B7)", 2006, 27e3, 50, {
		powerHp: 414,
		torqueNm: 430,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1650,
		power: 416,
		top: 284,
		grip: 1.45,
		downforce: 1,
		brake: 1.36,
		shiftTime: .16,
		maxRpm: 8250
	}, "Sedán discreto hasta que pasa de cuatro mil vueltas.", N, sk("3d-models/2006-audi-rs4-336c9c8858aa4557935c663046fce36b"), "AWD", "OUTPISTON"),
	row("audi-r8", "Audi R8 V10 plus", 2014, 59500, 210, {
		powerHp: 542,
		torqueNm: 540,
		massKg: 1570,
		topSpeedKmh: 317,
		gears: 7
	}, {
		mass: 1570,
		power: 560,
		top: 322,
		grip: 1.53,
		downforce: 1.8,
		brake: 1.49,
		shiftTime: .08,
		maxRpm: 8700
	}, "Un exótico que arranca todos los días sin quejarse.", N, sk("3d-models/2014-audi-r8-v10-plus-coupe-19b92d11ac1e4f6fb772243b60f3f32b"), "AWD"),
	row("audi-rs6", "Audi RS6 Avant (C8)", 2020, 46e3, 150, {
		powerHp: 592,
		torqueNm: 800,
		massKg: null,
		topSpeedKmh: null,
		gears: 8
	}, {
		mass: 2075,
		power: 625,
		top: 318,
		grip: 1.48,
		downforce: 1.3,
		brake: 1.5,
		shiftTime: .09,
		maxRpm: 6750
	}, "Cinco puestos, maletero enorme y la fuerza de un tren.", N, sk("3d-models/2020-audi-rs6-avant-980dbda2cbbb4bae8decaed2fa80aa0c"), "AWD"),
	row("audi-rs7", "Audi RS7 Sportback", 2020, 49e3, 170, {
		powerHp: 592,
		torqueNm: 800,
		massKg: null,
		topSpeedKmh: null,
		gears: 8
	}, {
		mass: 2065,
		power: 630,
		top: 322,
		grip: 1.49,
		downforce: 1.4,
		brake: 1.5,
		shiftTime: .09,
		maxRpm: 6750
	}, "La misma furia del RS6 con silueta de cupé.", N, sk("3d-models/2020-audi-rs7-sportback-172b9cb92b704c31b9212ab0dc649bb5"), "AWD"),
	row("audi-tt-rs", "Audi TT RS Iconic Edition", 2023, 34500, 90, {
		powerHp: 394,
		torqueNm: 480,
		massKg: null,
		topSpeedKmh: 280,
		gears: 7
	}, {
		mass: 1450,
		power: 398,
		top: 284,
		grip: 1.51,
		downforce: 1.4,
		brake: 1.45,
		shiftTime: .08,
		maxRpm: 7200
	}, "El adiós del TT, con el cinco cilindros que todos querían.", N, sk("3d-models/2023-audi-tt-rs-iconic-edition-025d11be16154a33afd60b39e104183c"), "AWD"),
	row("corvette-c2", "Chevrolet Corvette Sting Ray 427", 1967, 13500, 0, {
		powerHp: 435,
		torqueNm: 624,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1500,
		power: 400,
		top: 238,
		grip: 1.32,
		downforce: .6,
		brake: 1.1,
		shiftTime: .25,
		maxRpm: 6200
	}, "Cromo, escapes laterales y un bloque grande bajo un capó larguísimo.", N, sk("3d-models/1967-chevrolet-corvette-sting-ray-427-e714490b01094f2e99b84ef37b2061e9"), "RWD", "OUTPISTON"),
	row("camaro-ss-69", "Chevrolet Camaro SS", 1969, 10500, 0, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1520,
		power: 348,
		top: 220,
		grip: 1.31,
		downforce: .5,
		brake: 1.09,
		shiftTime: .26,
		maxRpm: 6e3
	}, "El muscle car de las películas. Techo de vinil y arrancones de semáforo.", N, sk("3d-models/1969-chevrolet-camaro-ss-coupe-54110818552c43a5b7ce66fe82571226"), "RWD", "OUTPISTON"),
	row("chevelle-ss", "Chevrolet Chevelle SS 454", 1970, 11e3, 0, {
		powerHp: 450,
		torqueNm: 678,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1740,
		power: 420,
		top: 224,
		grip: 1.3,
		downforce: .5,
		brake: 1.08,
		shiftTime: .27,
		maxRpm: 5800
	}, "Más motor que auto. Se levanta de la trompa y no pide permiso.", N, sk("3d-models/1970-chevrolet-chevelle-ss-454-a27a86ba9e4b43dcaf9cb5806775dd7e"), "RWD"),
	row("corvette-c6-zr1", "Chevrolet Corvette ZR1 (C6)", 2012, 69500, 250, {
		powerHp: 638,
		torqueNm: 819,
		massKg: 1521,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1521,
		power: 650,
		top: 334,
		grip: 1.49,
		downforce: 1.6,
		brake: 1.5,
		shiftTime: .16,
		maxRpm: 6600
	}, "El Diablo Azul. Compresor a la vista y récords en pista.", N, sk("3d-models/2012-chevrolet-corvette-c6-zr1-149cab111ae341b890f2250121741b75"), "RWD", "OUTPISTON"),
	row("camaro-zl1", "Chevrolet Camaro ZL1 1LE", 2019, 64e3, 230, {
		powerHp: 650,
		torqueNm: 881,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1700,
		power: 665,
		top: 314,
		grip: 1.53,
		downforce: 2.3,
		brake: 1.52,
		shiftTime: .14,
		maxRpm: 6600
	}, "Alerón, aletas y goma pegajosa. Un muscle car que aprendió a frenar.", A, sk("3d-models/2019-chevrolet-camaro-zl1-1le-4c0be95d245f40fa87ddc71f8a6588c8"), "RWD", "Galaxy Car Showroom"),
	row("corvette-c7-zr1", "Chevrolet Corvette ZR1 (C7)", 2019, 99500, 350, {
		powerHp: 755,
		torqueNm: 969,
		massKg: 1625,
		topSpeedKmh: 341,
		gears: 7
	}, {
		mass: 1625,
		power: 765,
		top: 346,
		grip: 1.55,
		downforce: 2.5,
		brake: 1.55,
		shiftTime: .12,
		maxRpm: 6600
	}, "El último y más bestial Corvette con motor adelante.", A, sk("3d-models/2019-chevrolet-corvette-zr1-92b1b185b0d44847b0d099a787f8ed12"), "RWD"),
	row("corvette-c8-z06", "Chevrolet Corvette Z06 (C8)", 2023, 8e4, 290, {
		powerHp: 670,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 8
	}, {
		mass: 1600,
		power: 685,
		top: 318,
		grip: 1.59,
		downforce: 2.4,
		brake: 1.56,
		shiftTime: .07,
		maxRpm: 8600
	}, "Motor al centro y ocho mil quinientas vueltas. Suena a Europa, habla en inglés.", N, sk("3d-models/2023-chevrolet-corvette-z06-d2a8b148b1824f338d762ad3f101a906"), "RWD"),
	row("corvette-c8-zr1", "Chevrolet Corvette ZR1 (C8)", 2025, 184e3, 540, {
		powerHp: 1064,
		torqueNm: 1123,
		massKg: null,
		topSpeedKmh: 375,
		gears: 8
	}, {
		mass: 1760,
		power: 1060,
		top: 378,
		grip: 1.61,
		downforce: 3,
		brake: 1.62,
		shiftTime: .07,
		maxRpm: 8e3
	}, "Más de mil caballos y precio de otra liga. Detroit perdió la cabeza.", N, sk("3d-models/2025-chevrolet-corvette-zr1-9df7e489a49c4820b09d3fdde7271e78"), "RWD"),
	row("mustang-boss-429", "Ford Mustang Boss 429", 1969, 1e4, 0, {
		powerHp: 375,
		torqueNm: 610,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1650,
		power: 378,
		top: 216,
		grip: 1.31,
		downforce: .5,
		brake: 1.09,
		shiftTime: .26,
		maxRpm: 6200
	}, "Nacido para homologar un motor de NASCAR. Casi no cabía bajo el capó.", A, sk("3d-models/1969-ford-mustang-boss-429-d5f65553eec0435aa25a1f649c1dde8b"), "RWD", "Kryox Shade"),
	row("mustang-gt350r", "Ford Mustang Shelby GT350R", 2016, 41500, 130, {
		powerHp: 526,
		torqueNm: 582,
		massKg: 1658,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1658,
		power: 526,
		top: 286,
		grip: 1.52,
		downforce: 1.8,
		brake: 1.48,
		shiftTime: .14,
		maxRpm: 8250
	}, "Rines de carbono y un V8 que grita hasta ocho mil doscientas cincuenta.", N, sk("3d-models/2016-ford-mustang-shelby-gt350r-1d03bb121b6e4371b0978dc584b788d8"), "RWD"),
	row("ford-gt", "Ford GT", 2017, 122500, 410, {
		powerHp: 647,
		torqueNm: 746,
		massKg: 1385,
		topSpeedKmh: 347,
		gears: 7
	}, {
		mass: 1385,
		power: 665,
		top: 350,
		grip: 1.62,
		downforce: 2.8,
		brake: 1.6,
		shiftTime: .07,
		maxRpm: 7e3
	}, "Hecho para volver a ganar en Le Mans, y ganó.", N, sk("3d-models/2017-ford-gt-7eb9c5aca1e84d428898bf88fa9ab8b7"), "RWD"),
	row("focus-rs", "Ford Focus RS", 2018, 23e3, 30, {
		powerHp: 345,
		torqueNm: 440,
		massKg: 1524,
		topSpeedKmh: 266,
		gears: 6
	}, {
		mass: 1524,
		power: 346,
		top: 266,
		grip: 1.46,
		downforce: 1,
		brake: 1.38,
		shiftTime: .15,
		maxRpm: 6800
	}, "Compacto con modo derrape de fábrica. Vecinos avisados.", N, sk("3d-models/2018-ford-focus-rs-cfc8156424454f69a4c1bbe86e318e85"), "AWD"),
	row("mustang-gt500", "Ford Mustang Shelby GT500", 2020, 59500, 210, {
		powerHp: 760,
		torqueNm: 847,
		massKg: null,
		topSpeedKmh: 290,
		gears: 7
	}, {
		mass: 1890,
		power: 775,
		top: 312,
		grip: 1.5,
		downforce: 1.9,
		brake: 1.5,
		shiftTime: .08,
		maxRpm: 7500
	}, "El Mustang más potente de su tiempo, con una cobra inflada en la parrilla.", N, sk("3d-models/2020-ford-mustang-shelby-gt500-5e864cfc33294b34b7a43c96646bc9f4"), "RWD"),
	row("mustang-gtd", "Ford Mustang GTD", 2025, 95500, 340, {
		powerHp: 815,
		torqueNm: 900,
		massKg: null,
		topSpeedKmh: 325,
		gears: 8
	}, {
		mass: 1970,
		power: 830,
		top: 332,
		grip: 1.6,
		downforce: 3,
		brake: 1.6,
		shiftTime: .08,
		maxRpm: 7650
	}, "Un auto de GT3 con placas. Suspensión de carreras y alerón que se mueve.", N, sk("3d-models/2025-ford-mustang-gtd-754d0865531a4ce6a5872afa9bac74ec"), "RWD"),
	row("ford-gt40", "Ford GT40 Mk II", 1966, 53e3, 180, {
		powerHp: 485,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1080,
		power: 500,
		top: 334,
		grip: 1.42,
		downforce: 1,
		brake: 1.22,
		shiftTime: .22,
		maxRpm: 6500
	}, "El que le ganó a Ferrari en Le Mans del 66. Apenas un metro de alto.", A, sk("3d-models/ford-gt40-mark-ii-wwwvecarzcom-16e6376958604b3d83b541ee67f4b4c9"), "RWD", "vecarz"),
	row("ford-rs200", "Ford RS200 Grupo B", 1986, 32e3, 80, {
		powerHp: null,
		torqueNm: null,
		massKg: 1080,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1080,
		power: 440,
		top: 240,
		grip: 1.5,
		downforce: 1.6,
		brake: 1.4,
		shiftTime: .16,
		maxRpm: 8e3
	}, "Motor al centro, caja adelante y barro por todos lados.", A, sk("3d-models/ford-rs200-grb-dba7fdc60c794c299926b4869cea470c"), "AWD", "Dave Love SketchFab"),
	row("honda-nsx-r", "Honda NSX-R (NA1)", 1992, 26e3, 50, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1230,
		power: 284,
		top: 270,
		grip: 1.5,
		downforce: 1.1,
		brake: 1.4,
		shiftTime: .16,
		maxRpm: 8e3
	}, "El superauto que obligó a los demás a hacer las cosas bien.", N, sk("3d-models/1992-honda-nsx-r-a21edb35a7714774a10b74642e815ca2"), "RWD"),
	row("honda-integra-dc2", "Honda Integra Type R (DC2)", 1998, 14e3, 0, {
		powerHp: 197,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1100,
		power: 204,
		top: 232,
		grip: 1.43,
		downforce: .8,
		brake: 1.3,
		shiftTime: .16,
		maxRpm: 8600
	}, "Uno de los mejores tracción delantera que se han hecho. Punto.", N, sk("3d-models/1998-honda-integra-type-r-dc2-db88d2cc21654a4eb73ec9f0c2a7e113"), "FWD"),
	row("honda-civic-ek9", "Honda Civic Type R (EK9)", 2e3, 12500, 0, {
		powerHp: 182,
		torqueNm: 160,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1050,
		power: 190,
		top: 224,
		grip: 1.41,
		downforce: .6,
		brake: 1.27,
		shiftTime: .17,
		maxRpm: 8800
	}, "Un Civic con asientos rojos y ciento quince caballos por litro.", N, sk("3d-models/2000-honda-civic-type-r-ek9-4012706636b843d49ad3974af8fba593"), "FWD"),
	row("honda-s2000", "Honda S2000 (AP1)", 2001, 16e3, 0, {
		powerHp: 240,
		torqueNm: 207,
		massKg: 1274,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1274,
		power: 244,
		top: 242,
		grip: 1.44,
		downforce: .8,
		brake: 1.31,
		shiftTime: .15,
		maxRpm: 9e3
	}, "Nueve mil vueltas y techo de lona. Aire libre a gritos.", N, sk("3d-models/2001-honda-s2000-f4db212b0ee24337bb6f3170fac1efd9"), "RWD"),
	row("acura-nsx-type-s", "Acura NSX Type S", 2022, 60500, 220, {
		powerHp: 600,
		torqueNm: 667,
		massKg: 1796,
		topSpeedKmh: 307,
		gears: 9
	}, {
		mass: 1780,
		power: 620,
		top: 314,
		grip: 1.56,
		downforce: 2,
		brake: 1.53,
		shiftTime: .06,
		maxRpm: 7500
	}, "Tres motores eléctricos y uno de gasolina trabajando en equipo.", N, sk("3d-models/2022-acura-nsx-type-s-1cf01c6ecb8e4b6c92ddd33b45190f17"), "AWD"),
	row("honda-civic-fl5", "Honda Civic Type R (FL5)", 2023, 28e3, 60, {
		powerHp: 324,
		torqueNm: 420,
		massKg: null,
		topSpeedKmh: 275,
		gears: 6
	}, {
		mass: 1429,
		power: 326,
		top: 275,
		grip: 1.5,
		downforce: 1.4,
		brake: 1.43,
		shiftTime: .14,
		maxRpm: 7e3
	}, "El tracción delantera que incomoda a autos del doble de precio.", N, sk("3d-models/2023-honda-civic-type-r-8c9484184a2b4254aafd67418b8c18db"), "FWD"),
	row("lexus-lfa", "Lexus LFA", 2011, 72e3, 260, {
		powerHp: 552,
		torqueNm: 480,
		massKg: 1480,
		topSpeedKmh: 325,
		gears: 6
	}, {
		mass: 1480,
		power: 572,
		top: 330,
		grip: 1.56,
		downforce: 1.8,
		brake: 1.53,
		shiftTime: .13,
		maxRpm: 9e3
	}, "Diez años de desarrollo para que un V10 cantara así.", N, sk("3d-models/2011-lexus-lfa-83d062d1cd144e6a944c7415ef864889"), "RWD"),
	row("lexus-lfa-nurburgring", "Lexus LFA Nürburgring Package", 2012, 88e3, 310, {
		powerHp: 562,
		torqueNm: 480,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1470,
		power: 590,
		top: 328,
		grip: 1.61,
		downforce: 2.6,
		brake: 1.6,
		shiftTime: .11,
		maxRpm: 9e3
	}, "Unas cincuenta unidades con alerón fijo y sed de vueltas rápidas.", N, sk("3d-models/2012-lexus-lfa-nurburgring-package-c9d725a16ea6424fa74403b5138808b2"), "RWD"),
	row("lexus-is-f", "Lexus IS F", 2013, 23500, 30, {
		powerHp: 417,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 270,
		gears: 8
	}, {
		mass: 1690,
		power: 418,
		top: 272,
		grip: 1.43,
		downforce: 1,
		brake: 1.35,
		shiftTime: .11,
		maxRpm: 6800
	}, "Escapes apilados y cero alardes. El sedán que nadie ve venir.", N, sk("3d-models/2013-lexus-is-f-9da178e523944b37bf70e2594e430c6d"), "RWD"),
	row("lexus-lc-500", "Lexus LC 500", 2017, 25e3, 40, {
		powerHp: 471,
		torqueNm: 540,
		massKg: null,
		topSpeedKmh: 270,
		gears: 10
	}, {
		mass: 1935,
		power: 472,
		top: 274,
		grip: 1.44,
		downforce: 1.1,
		brake: 1.38,
		shiftTime: .09,
		maxRpm: 7300
	}, "Diseño de concepto que llegó a la calle casi sin retoques.", N, sk("3d-models/2017-lexus-lc-500-06f7ccfdf2aa4ef7afce64da59cacb16"), "RWD"),
	row("lexus-rc-f", "Lexus RC F Performance Package", 2015, 28500, 60, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 8
	}, {
		mass: 1750,
		power: 468,
		top: 274,
		grip: 1.47,
		downforce: 1.2,
		brake: 1.42,
		shiftTime: .1,
		maxRpm: 7300
	}, "Capó, techo y alerón de carbono. Ancho de espaldas.", A, sk("3d-models/lexus-rc-f-performance-package-usc10-a27e4cd9b4114860a83f2b91afedcb64"), "RWD", "Mona x Supercars"),
	row("maserati-mc12", "Maserati MC12 Stradale", 2004, 96500, 340, {
		powerHp: 621,
		torqueNm: 652,
		massKg: 1335,
		topSpeedKmh: 330,
		gears: 6
	}, {
		mass: 1335,
		power: 645,
		top: 338,
		grip: 1.57,
		downforce: 2.6,
		brake: 1.5,
		shiftTime: .14,
		maxRpm: 7700
	}, "Primo del Enzo, más largo y más raro de ver.", N, sk("3d-models/2004-maserati-mc12-stradale-a801759b1a2447869f1186372eb320f0"), "RWD"),
	row("maserati-granturismo", "Maserati GranTurismo MC Stradale", 2014, 35500, 100, {
		powerHp: 454,
		torqueNm: 520,
		massKg: null,
		topSpeedKmh: 303,
		gears: 6
	}, {
		mass: 1770,
		power: 475,
		top: 304,
		grip: 1.46,
		downforce: 1.3,
		brake: 1.42,
		shiftTime: .13,
		maxRpm: 7200
	}, "Gran turismo italiano con alma de copa de marca.", N, sk("3d-models/2014-maserati-granturismo-mc-stradale-26675911273943969b14ef6df1f6b225"), "RWD"),
	row("maserati-mc20", "Maserati MC20", 2021, 81e3, 290, {
		powerHp: 621,
		torqueNm: 730,
		massKg: null,
		topSpeedKmh: 325,
		gears: 8
	}, {
		mass: 1500,
		power: 645,
		top: 330,
		grip: 1.57,
		downforce: 1.9,
		brake: 1.55,
		shiftTime: .07,
		maxRpm: 8e3
	}, "Puertas de mariposa y un motor con truco de Fórmula 1 en las bujías.", N, sk("3d-models/2021-maserati-mc20-6811b291cda74d468fab04298029135f"), "RWD"),
	row("mazda-rx7-fc", "Mazda Savanna RX-7 Infini III (FC3S)", 1989, 13500, 0, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1230,
		power: 212,
		top: 238,
		grip: 1.41,
		downforce: .8,
		brake: 1.25,
		shiftTime: .18,
		maxRpm: 7500
	}, "El favorito de los que bajan la montaña de noche.", N, sk("3d-models/1989-mazda-savanna-rx-7-infini-iii-fc3s-3d2746f5446344628ce1559044ca3572"), "RWD"),
	row("mazda-mx5-na", "Mazda MX-5 Miata (NA)", 1990, 7500, 0, {
		powerHp: 116,
		torqueNm: 136,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 955,
		power: 132,
		top: 194,
		grip: 1.36,
		downforce: .5,
		brake: 1.16,
		shiftTime: .18,
		maxRpm: 7200
	}, "La respuesta siempre es Miata. Faros que se levantan y sonrisa incluida.", A, sk("3d-models/1990-mazda-miata-na-7acee5044310499f85df631b203227b5"), "RWD", "Ricy"),
	row("mazda-787b", "Mazda 787B n.º 55", 1991, 224500, 610, {
		powerHp: 690,
		torqueNm: 608,
		massKg: 830,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1010,
		power: 720,
		top: 356,
		grip: 1.69,
		downforce: 3.4,
		brake: 1.68,
		shiftTime: .12,
		maxRpm: 9e3
	}, "Le Mans 1991. El rotativo que ganó y al que luego le cambiaron las reglas.", A, sk("3d-models/1991-mazda-787b-50c0cac35c2144e887e60953c3b7d575"), "RWD", "Dave Love SketchFab"),
	row("mazda-rx7-fd", "Mazda RX-7 (FD3S)", 1993, 19500, 10, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1260,
		power: 262,
		top: 251,
		grip: 1.47,
		downforce: 1,
		brake: 1.34,
		shiftTime: .17,
		maxRpm: 8e3
	}, "Curvas por todos lados y un motor que no se parece a ningún otro.", N, sk("3d-models/1993-mazda-rx-7-0921f5c673cf45cdb737ee999f6d213e"), "RWD"),
	row("mazda-rx8", "Mazda RX-8", 2008, 14e3, 0, {
		powerHp: 232,
		torqueNm: 216,
		massKg: 1385,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1385,
		power: 234,
		top: 236,
		grip: 1.43,
		downforce: .8,
		brake: 1.3,
		shiftTime: .15,
		maxRpm: 9e3
	}, "Cuatro puertas escondidas y nueve mil vueltas de línea roja.", N, sk("3d-models/2008-mazda-rx-8-480dea16c0fa4291b6b1133ddfa9af76"), "RWD"),
	row("mercedes-slr", "Mercedes-Benz SLR McLaren", 2004, 62e3, 220, {
		powerHp: 617,
		torqueNm: 780,
		massKg: null,
		topSpeedKmh: 334,
		gears: 5
	}, {
		mass: 1768,
		power: 635,
		top: 340,
		grip: 1.48,
		downforce: 1.7,
		brake: 1.48,
		shiftTime: .13,
		maxRpm: 7e3
	}, "Morro de flecha, freno aéreo atrás y escapes a los costados.", N, sk("3d-models/2004-mercedes-benz-slr-mclaren-6dd3f12d311d4d1f8a55ce0e1596a442"), "RWD"),
	row("mercedes-c63-bs", "Mercedes-Benz C63 AMG Black Series", 2013, 45500, 150, {
		powerHp: 510,
		torqueNm: 620,
		massKg: 1710,
		topSpeedKmh: 300,
		gears: 7
	}, {
		mass: 1710,
		power: 530,
		top: 306,
		grip: 1.5,
		downforce: 1.9,
		brake: 1.47,
		shiftTime: .1,
		maxRpm: 7200
	}, "Salpicaderas infladas y el motor que todos extrañan.", N, sk("3d-models/2013-mercedes-benz-c63-amg-coupe-black-series-1e043f59cf2545c88ba6c72fff1701ac"), "RWD"),
	row("mercedes-sls-bs", "Mercedes-Benz SLS AMG Black Series", 2014, 76500, 280, {
		powerHp: 622,
		torqueNm: 635,
		massKg: 1550,
		topSpeedKmh: 315,
		gears: 7
	}, {
		mass: 1550,
		power: 640,
		top: 322,
		grip: 1.57,
		downforce: 2.3,
		brake: 1.56,
		shiftTime: .08,
		maxRpm: 8e3
	}, "Alas de gaviota, dieta estricta y ocho mil vueltas.", N, sk("3d-models/2014-mercedes-benz-sls-amg-black-series-0df7c77c207f49dcb372d4762169378a"), "RWD"),
	row("mercedes-gt-bs", "Mercedes-AMG GT Black Series", 2021, 111500, 380, {
		powerHp: 720,
		torqueNm: 800,
		massKg: null,
		topSpeedKmh: 325,
		gears: 7
	}, {
		mass: 1615,
		power: 735,
		top: 332,
		grip: 1.64,
		downforce: 3.1,
		brake: 1.64,
		shiftTime: .07,
		maxRpm: 7200
	}, "Alerón doble y tiempos de vuelta de escándalo.", N, sk("3d-models/2021-mercedes-benz-amg-gt-black-series-df992f65277e4865a2531408a6f7c096"), "RWD"),
	row("mercedes-amg-one", "Mercedes-AMG ONE", 2023, 214e3, 590, {
		powerHp: 1049,
		torqueNm: null,
		massKg: 1695,
		topSpeedKmh: 352,
		gears: 7
	}, {
		mass: 1695,
		power: 1070,
		top: 366,
		grip: 1.68,
		downforce: 3.4,
		brake: 1.7,
		shiftTime: .06,
		maxRpm: 11e3
	}, "Un motor de Fórmula 1 de verdad, con placas y manual de usuario.", N, sk("3d-models/2023-mercedes-benz-amg-one-0f75e0705a1f455585813859d901458a"), "AWD"),
	row("mercedes-300sl", "Mercedes-Benz 300 SL Gullwing", 1955, 9500, 0, {
		powerHp: 212,
		torqueNm: 275,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 1295,
		power: 220,
		top: 232,
		grip: 1.3,
		downforce: .5,
		brake: 1.08,
		shiftTime: .27,
		maxRpm: 6400
	}, "Las primeras alas de gaviota. Inyección directa cuando casi nadie sabía qué era.", A, sk("3d-models/mercedes-benz-300sl-gullwing-wwwvecarzcom-65edd5814c9842bb9c769388d13fa27f"), "RWD", "Nic Cheung"),
	row("mercedes-clk-gtr", "Mercedes-Benz CLK GTR", 1998, 100500, 350, {
		powerHp: 604,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 320,
		gears: 6
	}, {
		mass: 1440,
		power: 625,
		top: 336,
		grip: 1.62,
		downforce: 2.9,
		brake: 1.56,
		shiftTime: .1,
		maxRpm: 7400
	}, "Campeón de GT vestido apenas lo justo para salir a la calle.", A, sk("3d-models/mercedes-benz-clk-gtr-fa5a62f49dff495fae5223762ca80553"), "RWD", "Dave Bored SketchFab"),
	row("mercedes-190e", "Mercedes-Benz 190 E 2.5-16 Evolution II", 1990, 16e3, 0, {
		powerHp: 232,
		torqueNm: 245,
		massKg: 1340,
		topSpeedKmh: 250,
		gears: 5
	}, {
		mass: 1340,
		power: 236,
		top: 250,
		grip: 1.42,
		downforce: 1.2,
		brake: 1.28,
		shiftTime: .2,
		maxRpm: 7700
	}, "Dicen que ese alerón asustó a todo el viento de Stuttgart.", A, sk("3d-models/mercedes-190e-evo-1982-3d-model-free-15e5576f4b724f2db357165caed3492b"), "RWD", "Betier Models"),
	row("mitsubishi-3000gt", "Mitsubishi 3000GT VR-4", 1999, 16500, 0, {
		powerHp: 320,
		torqueNm: 427,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1700,
		power: 322,
		top: 252,
		grip: 1.42,
		downforce: 1,
		brake: 1.3,
		shiftTime: .18,
		maxRpm: 7e3
	}, "Tecnología de los noventa por todos lados y alerón de repisa.", N, sk("3d-models/1999-mitsubishi-3000gt-vr4-7706b25bee564c2bbff5dd445e64ee1e"), "AWD"),
	row("mitsubishi-eclipse", "Mitsubishi Eclipse GSX", 1999, 11e3, 0, {
		powerHp: 210,
		torqueNm: 290,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1430,
		power: 214,
		top: 226,
		grip: 1.39,
		downforce: .8,
		brake: 1.22,
		shiftTime: .2,
		maxRpm: 7e3
	}, "Estrella de las noches de los dos mil. Pide neón y nitro.", N, sk("3d-models/1999-mitsubishi-eclipse-gsx-38ea726a6aae496981069cdfdb140adc"), "AWD"),
	row("mitsubishi-evo-6", "Mitsubishi Lancer Evolution VI Tommi Mäkinen", 1999, 19500, 10, {
		powerHp: 276,
		torqueNm: 373,
		massKg: 1360,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1360,
		power: 290,
		top: 246,
		grip: 1.47,
		downforce: 1.1,
		brake: 1.36,
		shiftTime: .16,
		maxRpm: 7200
	}, "Homenaje a cuatro títulos mundiales de rally, franjas incluidas.", N, sk("3d-models/1999-mitsubishi-lancer-evolution-6-tommi-makinen-7e79b3c0e62d43b0b59d1ad80016ddcc"), "AWD"),
	row("mitsubishi-evo-10", "Mitsubishi Lancer Evolution X Final Edition", 2015, 18500, 10, {
		powerHp: 303,
		torqueNm: 414,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1600,
		power: 306,
		top: 246,
		grip: 1.47,
		downforce: 1.1,
		brake: 1.4,
		shiftTime: .14,
		maxRpm: 7e3
	}, "El último de la estirpe. Fin de una era con número de serie.", N, sk("3d-models/2015-mitsubishi-lancer-evolution-final-edition-a31a821037c94684bbbd3312cd4d5896"), "AWD"),
	row("mitsubishi-evo-8", "Mitsubishi Lancer Evolution VIII", 2004, 18500, 10, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1410,
		power: 284,
		top: 246,
		grip: 1.46,
		downforce: 1,
		brake: 1.37,
		shiftTime: .16,
		maxRpm: 7e3
	}, "Con vinilos de carrera callejera y el diferencial haciendo magia.", NC, sk("3d-models/mitsubishi-lancer-evo8-6beaf46d972648a6bd368da1d7e8c0be"), "AWD", "ᗩᒪE᙭. Kᗩ."),
	row("mitsubishi-evo-9", "Mitsubishi Lancer Evolution IX MR", 2006, 20500, 20, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1400,
		power: 294,
		top: 250,
		grip: 1.48,
		downforce: 1.1,
		brake: 1.39,
		shiftTime: .15,
		maxRpm: 7200
	}, "Para muchos, el mejor Evo: MIVEC, Bilstein y Brembo.", A, sk("3d-models/mitsubishi-lancer-evolution-ix-mr-gsr-06-cac5584656b54560bf111d0a792a2458"), "AWD", "Asadawut.Kaewma"),
	row("subaru-22b", "Subaru Impreza 22B STi", 1998, 19500, 10, {
		powerHp: 276,
		torqueNm: 363,
		massKg: null,
		topSpeedKmh: null,
		gears: 5
	}, {
		mass: 1270,
		power: 290,
		top: 248,
		grip: 1.46,
		downforce: 1,
		brake: 1.33,
		shiftTime: .17,
		maxRpm: 7900
	}, "Cuatrocientos y tantos, caderas anchas y rines dorados. Leyenda azul.", N, sk("3d-models/1998-subaru-impreza-22b-sti-69fcc7e96cc74acc90daa03b0c133ea4"), "AWD"),
	row("subaru-wrx-sti-06", "Subaru Impreza WRX STI", 2006, 17500, 0, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1490,
		power: 294,
		top: 250,
		grip: 1.44,
		downforce: .9,
		brake: 1.34,
		shiftTime: .16,
		maxRpm: 7e3
	}, "Toma de aire en el capó y burbujeo inconfundible.", N, sk("3d-models/2006-subaru-impreza-wrx-sti-d5fb1b03ae724f7ba9dbbbaf0c16cdf8"), "AWD"),
	row("subaru-wrx-rowen", "Subaru WRX STI Rowen RR", 2019, 20500, 20, {
		powerHp: null,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1530,
		power: 308,
		top: 254,
		grip: 1.47,
		downforce: 1.3,
		brake: 1.4,
		shiftTime: .14,
		maxRpm: 7e3
	}, "Kit japonés completo, escapes enormes y actitud de exposición.", N, sk("3d-models/2019-rowen-subaru-wrx-sti-rr-6ae6a4dda8b0426b87dbdf3e7a5fa485"), "AWD"),
	row("subaru-brz", "Subaru BRZ tS", 2024, 14e3, 0, {
		powerHp: 228,
		torqueNm: 249,
		massKg: null,
		topSpeedKmh: null,
		gears: 6
	}, {
		mass: 1290,
		power: 230,
		top: 228,
		grip: 1.44,
		downforce: .9,
		brake: 1.33,
		shiftTime: .14,
		maxRpm: 7500
	}, "Bajo, liviano y sin turbo. Diversión de manual.", N, sk("3d-models/2024-subaru-brz-ts-7bccb635920343d9b03823bf09cb0f43"), "RWD"),
	row("vw-beetle", "Volkswagen Beetle 1500", 1968, 4e3, 0, {
		powerHp: 53,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: null,
		gears: 4
	}, {
		mass: 840,
		power: 74,
		top: 143,
		grip: 1.36,
		downforce: .3,
		brake: 1.03,
		shiftTime: .24,
		maxRpm: 5600
	}, "El Vocho. Lo tuvo tu abuelo, tu vecino y medio continente.", N, sk("3d-models/1968-volkswagen-beetle-969a477451ee40bb8e715ec0907d187e"), "RWD"),
	row("vw-golf-mk1", "Volkswagen Golf GTI (Mk1)", 1976, 7e3, 0, {
		powerHp: 108,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 182,
		gears: 4
	}, {
		mass: 860,
		power: 122,
		top: 186,
		grip: 1.36,
		downforce: .4,
		brake: 1.14,
		shiftTime: .21,
		maxRpm: 6800
	}, "El primer GTI. Pelota de golf en la palanca y ganas de sobra.", N, sk("3d-models/1976-volkswagen-golf-gti-mk1-1fc46cb37bd748e3bb9355fcedaf3817"), "FWD"),
	row("vw-golf-r32", "Volkswagen Golf R32 (Mk4)", 2002, 14500, 0, {
		powerHp: 238,
		torqueNm: null,
		massKg: null,
		topSpeedKmh: 247,
		gears: 6
	}, {
		mass: 1477,
		power: 242,
		top: 247,
		grip: 1.42,
		downforce: .8,
		brake: 1.3,
		shiftTime: .15,
		maxRpm: 6800
	}, "Compacto con seis cilindros y voz de auto mucho más caro.", N, sk("3d-models/2002-volkswagen-golf-r32-mk4-57fa4f06ba3e4eb09572796a4d76f546"), "AWD"),
	row("vw-scirocco", "Volkswagen Scirocco R", 2015, 17500, 0, {
		powerHp: 276,
		torqueNm: 350,
		massKg: null,
		topSpeedKmh: 250,
		gears: 6
	}, {
		mass: 1426,
		power: 276,
		top: 250,
		grip: 1.44,
		downforce: .9,
		brake: 1.35,
		shiftTime: .1,
		maxRpm: 6800
	}, "Un Golf que se puso el saco entallado.", N, sk("3d-models/2015-volkswagen-scirocco-r-65a3bacfe328426baaff2843c1884bf1"), "FWD"),
	row("vw-golf-r", "Volkswagen Golf R (Mk8.5)", 2025, 24e3, 30, {
		powerHp: 328,
		torqueNm: 420,
		massKg: null,
		topSpeedKmh: 270,
		gears: 7
	}, {
		mass: 1545,
		power: 330,
		top: 268,
		grip: 1.48,
		downforce: 1.1,
		brake: 1.41,
		shiftTime: .08,
		maxRpm: 6800
	}, "Rápido, cómodo y con modo derrape escondido en un menú.", N, sk("3d-models/2025-volkswagen-golf-r-d1a0e38cbb2b4cb3b0da13c2ccdcf730"), "AWD")
];
[
	"ccx",
	"agera-rs",
	"one1",
	"regera",
	"cc850",
	"gemera-2023",
	"jesko-attack",
	"jesko-absolut"
].map((s) => K + s);
[
	"BMW_M1",
	"BMW_M3",
	"BMW_i8",
	"BMW_M4",
	"BMW_M5",
	"Bugatti_EB_110",
	"Bugatti_Chiron",
	"Bugatti_Divo",
	"Bugatti_Centodieci",
	"Bugatti_Tourbillon",
	"Ferrari_F40",
	"Ferrari_F50",
	"Ferrari_Enzo",
	"LaFerrari",
	"Ferrari_Daytona_SP3",
	"Lamborghini_Miura",
	"Lamborghini_Countach",
	"Lamborghini_Murciélago",
	"Lamborghini_Aventador",
	"Lamborghini_Veneno",
	"Bugatti_Bolide",
	"Bugatti_Type_57",
	"Bugatti_Veyron",
	"Ferrari_250_GTO",
	"Ferrari_458",
	"Ferrari_488",
	"Ferrari_F80",
	"Ferrari_SF90_Stradale",
	"Ferrari_Testarossa",
	"Lamborghini_Centenario",
	"Lamborghini_Diablo",
	"Lamborghini_Gallardo",
	"Lamborghini_Huracán",
	"Lamborghini_Revuelto",
	"Lamborghini_Sesto_Elemento",
	"Lamborghini_Sián_FKP_37",
	"McLaren_650S",
	"McLaren_720S",
	"McLaren_F1",
	"McLaren_P1",
	"McLaren_Senna",
	"McLaren_Solus_GT",
	"McLaren_Speedtail",
	"McLaren_W1",
	"Nissan_300ZX",
	"Nissan_350Z",
	"Nissan_370Z",
	"Nissan_Fairlady_Z_(S30)",
	"Nissan_GT-R",
	"Nissan_Silvia",
	"Nissan_Skyline_GT-R",
	"Pagani_Huayra",
	"Pagani_Utopia",
	"Pagani_Zonda",
	"Porsche_911_(classic)",
	"Porsche_911_GT1",
	"Porsche_911_GT2",
	"Porsche_918_Spyder",
	"Porsche_959",
	"Porsche_911_(992)",
	"Porsche_Carrera_GT",
	"Toyota_AE86",
	"Toyota_Celica_GT-Four",
	"Toyota_GR_Corolla",
	"Toyota_GR_Yaris",
	"Toyota_MR2",
	"Toyota_Supra"
].map((s) => `https://en.wikipedia.org/wiki/${s}`);
ROWS.map((r) => r.info).sort((a, b) => a.performance - b.performance);
/** Acepta tanto el modelo como la clave de un auto propio. */
var ByModel = class extends Map {
	get(k) {
		return super.get(modelOf(k));
	}
	has(k) {
		return super.has(modelOf(k));
	}
};
const DRIVE = new ByModel(ROWS.map((r) => [r.info.id, r.drive]));
/** Ajustes del jugador: mueven el carácter del auto a cambio de algo, nunca son una mejora gratis. */
function withSetup(d, s) {
	return {
		...d,
		power: d.power * (1 - .17 * s.gearing),
		topSpeed: d.topSpeed * (1 + .07 * s.gearing - .04 * s.aero),
		downforce: d.downforce * (1 + .8 * s.aero),
		nitro: d.nitro * (1 - .45 * s.nitro),
		...s.nitro && d.nitro ? { nitroPush: (d.nitroPush ?? 1) * (1 + .6 * s.nitro) } : {},
		torquePeak: d.torquePeak + (d.induction.kind === "turbo" ? .18 * s.turbo : 0),
		turn: d.turn * (1 + .22 * s.steering),
		response: d.response * (1 + .5 * s.response) * (1 + .12 * s.suspension),
		brakeFront: d.brakeFront + .09 * s.brakes,
		driftAngle: d.driftAngle * (1 + .3 * s.drift),
		driftRate: d.driftRate * (1 + .2 * s.drift),
		spring: d.spring * (1 + .42 * s.suspension),
		damping: d.damping * (1 + .28 * s.suspension),
		comHeight: d.comHeight - .02 * s.suspension,
		rough: d.rough * (1 + .45 * s.suspension),
		gears: d.gears.map((v) => v * (1 + .07 * s.gearing))
	};
}
/** Aplica mejoras: cada nivel aporta un porcentaje fijo y acotado. */
function tuned(base, b) {
	return b.handling === "drift" ? drifting(prepared(base, b)) : prepared(base, b);
}
/** Preparación de drift: tracción atrás, más giro de ruedas, cola suelta y marchas cortas. A cambio agarra menos, frena más largo y corre menos. */
function drifting(d) {
	return {
		...d,
		drifter: true,
		frontDrive: 0,
		steer: Math.max(.86, d.steer * 1.3),
		driftAngle: Math.min(1, d.driftAngle * 1.42),
		driftRate: d.driftRate * 1.18,
		driftPush: d.driftPush * 1.2,
		response: d.response * 1.08,
		grip: d.grip * .92,
		downforce: d.downforce * .7,
		brakeFront: d.brakeFront - .02,
		comHeight: d.comHeight * .72,
		topSpeed: d.topSpeed * .94,
		gears: d.gears.map((v) => v * .94)
	};
}
const rooms = /* @__PURE__ */ new WeakMap();
/** A un auto modesto le queda mucho por ganar; a un hiperauto, poco. */
const roomOf = (d) => {
	let r = rooms.get(d);
	if (r === void 0) {
		r = 1.7 - 1.3 * unit((performanceOf(d) - 180) / 700);
		rooms.set(d, r);
	}
	return r;
};
function prepared(base, b) {
	return withSetup(install(base, b, roomOf(base)), b.setup);
}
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
	const hub = new Hub(Date.now, Math.random, () => lan ? lanUrls(port()) : [], web ? 230 : 0, (id, b) => {
		const d = DRIVE.get(id);
		return d ? performanceOf(tuned(d, b)) : null;
	}), wss = new WebSocketServer({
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
