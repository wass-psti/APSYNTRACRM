import e, { JsxFragment as t, createRoot as n, flushSync as r, jsx as i, jsxs as a } from "../../../../vendor/react-runtime.js";
// \0rolldown/runtime.js
var o = Object.defineProperty, s = Object.getOwnPropertyDescriptor, c = Object.getOwnPropertyNames, l = Object.prototype.hasOwnProperty, u = (e, t) => {
	let n = {};
	for (var r in e) o(n, r, {
		get: e[r],
		enumerable: !0
	});
	return t || o(n, Symbol.toStringTag, { value: "Module" }), n;
}, d = (e, t, n, r) => {
	if (t && typeof t == "object" || typeof t == "function") for (var i = c(t), a = 0, u = i.length, d; a < u; a++) d = i[a], !l.call(e, d) && d !== n && o(e, d, {
		get: ((e) => t[e]).bind(null, d),
		enumerable: !(r = s(t, d)) || r.enumerable
	});
	return e;
}, f = (e, t, n) => (d(e, t, "default"), n && d(n, t, "default")), p = /* @__PURE__ */ u({ default: () => e });
import * as m from "../../../../vendor/react-runtime.js";
f(p, m);
// node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
var h = (e) => (e.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
// node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
function g(e, t, n = []) {
	if (t == null) throw Error("[lucide]: iconNode is required when icon name is used");
	return {
		name: h(e),
		size: 24,
		node: t,
		...n.length > 0 ? { aliases: n } : {}
	};
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var _ = (e) => {
	let t = "", n = !1;
	for (let r of e) r === "-" || r === "_" || r <= " " ? n = t.length > 0 : (t.length === 0 ? t += r.toLowerCase() : t += n ? r.toUpperCase() : r, n = !1);
	return t;
}, v = (e) => {
	let t = _(e);
	return t.charAt(0).toUpperCase() + t.slice(1);
}, y = (...e) => {
	let t = /* @__PURE__ */ new Set();
	for (let n of e) if (typeof n == "string") for (let e of n.split(/\s+/)) e && t.add(e);
	return [...t].join(" ");
}, b = {
	xmlns: "http://www.w3.org/2000/svg",
	width: 24,
	height: 24,
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	"stroke-width": 2,
	"stroke-linecap": "round",
	"stroke-linejoin": "round"
};
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs
function x(e) {
	return e != null;
}
function S(e, t = {}) {
	let n = t.attributeNames ?? {}, r = (e) => n[e] ?? e, i = e.size ?? e.width ?? b.width, a = e.size ?? e.height ?? b.height, o = e.aliases?.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => `lucide-${e}`) ?? [], s = [...e.name ? [`lucide-${e.name}`] : [], ...o], c = t.className?.split(" ").filter(Boolean) ?? [], l = t.includeDefaultClasses === !1 ? y(...c) : y("lucide", ...s, ...c), u = t.strokeWidth ?? b["stroke-width"];
	if (t.absoluteStrokeWidth) {
		let n = Number(u) * Number(e.size ?? e.width ?? b.width) / Number(t.size ?? t.width ?? b.width);
		Number.isFinite(n) && (u = n);
	}
	return [
		"svg",
		{
			...Object.entries(b).reduce((e, [t, n]) => (e[r(t)] = n, e), {}),
			..."color" in t && t.color && { [r("stroke")]: t.color },
			..."size" in t && x(t.size) && {
				[r("width")]: t.size,
				[r("height")]: t.size
			},
			..."width" in t && x(t.width) && { [r("width")]: t.width },
			..."height" in t && x(t.height) && { [r("height")]: t.height },
			[r("stroke-width")]: u,
			...l && { [r("class")]: l },
			[r("viewBox")]: `0 0 ${i} ${a}`,
			...t.hasA11yProp === !1 ? { [r("aria-hidden")]: "true" } : {},
			..."attributes" in t && t.attributes
		},
		e.node.map((e) => {
			let [n, i, a] = e, o = t.nonScalingStroke ? {
				[r("vector-effect")]: "non-scaling-stroke",
				...i
			} : i;
			return a ? [
				n,
				o,
				a
			] : [n, o];
		})
	];
}
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconForReact.mjs
function C(e, t = {}) {
	return S(e, {
		...t,
		attributeNames: {
			...t.attributeNames,
			class: "className",
			"stroke-width": "strokeWidth",
			"stroke-linecap": "strokeLinecap",
			"stroke-linejoin": "strokeLinejoin",
			"vector-effect": "vectorEffect"
		}
	});
}
// node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
var w = (e) => {
	if (typeof e != "object" || !e) return !1;
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t) && (t.startsWith("aria-") || t === "role" || t === "title") && e[t] != null) return !0;
	return !1;
}, T = (0, p.createContext)({}), E = () => (0, p.useContext)(T), D = (0, p.forwardRef)(({ color: e, size: t, width: n, height: r, strokeWidth: i, absoluteStrokeWidth: a, nonScalingStroke: o, className: s = "", children: c, iconNode: l = [], icon: u = {
	node: l,
	aliases: [],
	size: 24
}, ...d }, f) => {
	let { size: m = 24, strokeWidth: h = 2, absoluteStrokeWidth: g = !1, nonScalingStroke: _ = !1, color: v = "currentColor", className: b = "" } = E() ?? {}, x = w(d), [S, T, D = []] = C(u, {
		color: e ?? v,
		width: n ?? t ?? m,
		height: r ?? t ?? m,
		strokeWidth: i ?? h,
		absoluteStrokeWidth: a ?? g,
		nonScalingStroke: o ?? _,
		className: y(b, s),
		hasA11yProp: x,
		attributes: d
	});
	return (0, p.createElement)(S, {
		ref: f,
		...T
	}, [...D.map(([e, t]) => (0, p.createElement)(e, t)), ...Array.isArray(c) ? c : [c]]);
});
// node_modules/lucide-react/dist/esm/createLucideIcon.mjs
function O(e, t = [], n = []) {
	let r = typeof e == "string" ? g(e, t, n) : e, i = (0, p.forwardRef)(({ className: e, ...t }, n) => (0, p.createElement)(D, {
		ref: n,
		icon: r,
		className: e,
		...t
	}));
	return r.name && (i.displayName = v(r.name)), i;
}
// node_modules/lucide-react/dist/esm/icons/activity.mjs
var k = {
	name: "activity",
	size: 24,
	node: [["path", {
		d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
		key: "169zse"
	}]]
};
k.node;
var A = O(k), j = {
	name: "archive",
	size: 24,
	node: [
		["rect", {
			width: "20",
			height: "5",
			x: "2",
			y: "3",
			rx: "1",
			key: "1wp1u1"
		}],
		["path", {
			d: "M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8",
			key: "1s80jp"
		}],
		["path", {
			d: "M10 12h4",
			key: "a56b0p"
		}]
	]
};
j.node;
var M = O(j), N = {
	name: "arrow-right",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "m12 5 7 7-7 7",
		key: "xquz4c"
	}]]
};
N.node;
var P = O(N), F = {
	name: "arrow-up-right",
	size: 24,
	node: [["path", {
		d: "M7 7h10v10",
		key: "1tivn9"
	}], ["path", {
		d: "M7 17 17 7",
		key: "1vkiza"
	}]]
};
F.node;
var I = O(F), L = {
	name: "at-sign",
	size: 24,
	node: [["circle", {
		cx: "12",
		cy: "12",
		r: "4",
		key: "4exip2"
	}], ["path", {
		d: "M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8",
		key: "7n84p3"
	}]]
};
L.node;
var R = O(L), z = {
	name: "bell-off",
	size: 24,
	node: [
		["path", {
			d: "M10.268 21a2 2 0 0 0 3.464 0",
			key: "vwvbt9"
		}],
		["path", {
			d: "M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742",
			key: "178tsu"
		}],
		["path", {
			d: "m2 2 20 20",
			key: "1ooewy"
		}],
		["path", {
			d: "M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05",
			key: "1hqiys"
		}]
	]
};
z.node;
var B = O(z), V = {
	name: "bell",
	size: 24,
	node: [["path", {
		d: "M10.268 21a2 2 0 0 0 3.464 0",
		key: "vwvbt9"
	}], ["path", {
		d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326",
		key: "11g9vi"
	}]]
};
V.node;
var H = O(V), U = {
	name: "bookmark",
	size: 24,
	node: [["path", {
		d: "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z",
		key: "oz39mx"
	}]]
};
U.node;
var W = O(U), G = {
	name: "box",
	size: 24,
	node: [
		["path", {
			d: "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z",
			key: "hh9hay"
		}],
		["path", {
			d: "m3.3 7 8.7 5 8.7-5",
			key: "g66t2b"
		}],
		["path", {
			d: "M12 22V12",
			key: "d0xqtd"
		}]
	]
};
G.node;
var K = O(G), q = {
	name: "calendar-clock",
	size: 24,
	node: [
		["path", {
			d: "M16 2v3",
			key: "otl347"
		}],
		["path", {
			d: "M17 15.5v1.7l1 .625",
			key: "100ewj"
		}],
		["path", {
			d: "M21 8.936V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.935",
			key: "bb81qd"
		}],
		["path", {
			d: "M3 9h9.873",
			key: "7y8bi6"
		}],
		["path", {
			d: "M8 2v3",
			key: "1ioesn"
		}],
		["circle", {
			cx: "17",
			cy: "17",
			r: "5",
			key: "1op1d2"
		}]
	]
};
q.node;
var ee = O(q), J = {
	name: "check-check",
	size: 24,
	node: [["path", {
		d: "M18 6 7 17l-5-5",
		key: "116fxf"
	}], ["path", {
		d: "m22 10-7.5 7.5L13 16",
		key: "ke71qq"
	}]]
};
J.node;
var Y = O(J), te = {
	name: "check",
	size: 24,
	node: [["path", {
		d: "M20 6 9 17l-5-5",
		key: "1gmf2c"
	}]]
};
te.node;
var ne = O(te), re = {
	name: "chevron-down",
	size: 24,
	node: [["path", {
		d: "m6 9 6 6 6-6",
		key: "qrunsl"
	}]]
};
re.node;
var X = O(re), ie = {
	name: "chevron-left",
	size: 24,
	node: [["path", {
		d: "m15 18-6-6 6-6",
		key: "1wnfg3"
	}]]
};
ie.node;
var ae = O(ie), oe = {
	name: "chevron-right",
	size: 24,
	node: [["path", {
		d: "m9 18 6-6-6-6",
		key: "mthhwq"
	}]]
};
oe.node;
var se = O(oe), ce = {
	name: "clock",
	size: 24,
	node: [["circle", {
		cx: "12",
		cy: "12",
		r: "10",
		key: "1mglay"
	}], ["path", {
		d: "M12 6v6l4 2",
		key: "mmk7yg"
	}]]
};
ce.node;
var le = O(ce), ue = {
	name: "cloud",
	size: 24,
	node: [["path", {
		d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9",
		key: "1dankx"
	}]]
};
ue.node;
var de = O(ue), fe = {
	name: "download",
	size: 24,
	node: [
		["path", {
			d: "M12 15V3",
			key: "m9g1x1"
		}],
		["path", {
			d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
			key: "ih7n3h"
		}],
		["path", {
			d: "m7 10 5 5 5-5",
			key: "brsn70"
		}]
	]
};
fe.node;
var pe = O(fe), me = {
	name: "ellipsis",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "1",
			key: "41hilf"
		}],
		["circle", {
			cx: "19",
			cy: "12",
			r: "1",
			key: "1wjl8i"
		}],
		["circle", {
			cx: "5",
			cy: "12",
			r: "1",
			key: "1pcz8c"
		}]
	],
	aliases: ["more-horizontal"]
};
me.node;
var he = O(me), ge = {
	name: "eye-off",
	size: 24,
	node: [
		["path", {
			d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49",
			key: "sschsj"
		}],
		["path", {
			d: "M14.084 14.158a3 3 0 0 1-4.242-4.242",
			key: "151rxh"
		}],
		["path", {
			d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
			key: "13bj9a"
		}],
		["path", {
			d: "m2 2 20 20",
			key: "1ooewy"
		}]
	]
};
ge.node;
var _e = O(ge), ve = {
	name: "eye",
	size: 24,
	node: [["path", {
		d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
		key: "1nclc0"
	}], ["circle", {
		cx: "12",
		cy: "12",
		r: "3",
		key: "1v7zrd"
	}]]
};
ve.node;
var ye = O(ve), Z = {
	name: "face-slightly-smiling-plus",
	size: 24,
	node: [
		["path", {
			d: "M13.267 2.08a10 10 0 1 0 8.653 8.653",
			key: "1r0c57"
		}],
		["path", {
			d: "M15 10V9",
			key: "4dkmfx"
		}],
		["path", {
			d: "M16 5h6",
			key: "1vod17"
		}],
		["path", {
			d: "M16.472 15a6 6 0 0 1-8.943 0",
			key: "rfp2pa"
		}],
		["path", {
			d: "M19 2v6",
			key: "4bpg5p"
		}],
		["path", {
			d: "M9 10V9",
			key: "1lazqi"
		}]
	],
	aliases: ["smile-plus"]
};
Z.node;
var be = O(Z), xe = {
	name: "file-spreadsheet",
	size: 24,
	node: [
		["path", {
			d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
			key: "1oefj6"
		}],
		["path", {
			d: "M14 2v5a1 1 0 0 0 1 1h5",
			key: "wfsgrz"
		}],
		["path", {
			d: "M8 13h2",
			key: "yr2amv"
		}],
		["path", {
			d: "M14 13h2",
			key: "un5t4a"
		}],
		["path", {
			d: "M8 17h2",
			key: "2yhykz"
		}],
		["path", {
			d: "M14 17h2",
			key: "10kma7"
		}]
	]
};
xe.node;
var Q = O(xe), Se = {
	name: "file-text",
	size: 24,
	node: [
		["path", {
			d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
			key: "1oefj6"
		}],
		["path", {
			d: "M14 2v5a1 1 0 0 0 1 1h5",
			key: "wfsgrz"
		}],
		["path", {
			d: "M10 9H8",
			key: "b1mrlr"
		}],
		["path", {
			d: "M16 13H8",
			key: "t4e002"
		}],
		["path", {
			d: "M16 17H8",
			key: "z1uh3a"
		}]
	]
};
Se.node;
var Ce = O(Se), we = {
	name: "file-up",
	size: 24,
	node: [
		["path", {
			d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
			key: "1oefj6"
		}],
		["path", {
			d: "M14 2v5a1 1 0 0 0 1 1h5",
			key: "wfsgrz"
		}],
		["path", {
			d: "M12 12v6",
			key: "3ahymv"
		}],
		["path", {
			d: "m15 15-3-3-3 3",
			key: "15xj92"
		}]
	]
};
we.node;
var $ = O(we), Te = {
	name: "files",
	size: 24,
	node: [
		["path", {
			d: "M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8",
			key: "14sh0y"
		}],
		["path", {
			d: "M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z",
			key: "1970lx"
		}],
		["path", {
			d: "M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1",
			key: "l4dndm"
		}]
	]
};
Te.node;
var Ee = O(Te), De = {
	name: "grid-2x2",
	size: 24,
	node: [
		["path", {
			d: "M12 3v18",
			key: "108xh3"
		}],
		["path", {
			d: "M3 12h18",
			key: "1i2n21"
		}],
		["rect", {
			x: "3",
			y: "3",
			width: "18",
			height: "18",
			rx: "2",
			key: "h1oib"
		}]
	],
	aliases: ["grid-2-x-2"]
};
De.node;
var Oe = O(De), ke = {
	name: "hand-heart",
	size: 24,
	node: [
		["path", {
			d: "M11 14h2a2 2 0 0 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16",
			key: "1v1a37"
		}],
		["path", {
			d: "m14.45 13.39 5.05-4.694C20.196 8 21 6.85 21 5.75a2.75 2.75 0 0 0-4.797-1.837.276.276 0 0 1-.406 0A2.75 2.75 0 0 0 11 5.75c0 1.2.802 2.248 1.5 2.946L16 11.95",
			key: "fhfbnt"
		}],
		["path", {
			d: "m2 15 6 6",
			key: "10dquu"
		}],
		["path", {
			d: "m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a1 1 0 0 0-2.75-2.91",
			key: "1x6kdw"
		}]
	]
};
ke.node;
var Ae = O(ke), je = {
	name: "hard-drive",
	size: 24,
	node: [
		["path", {
			d: "M10 16h.01",
			key: "1bzywj"
		}],
		["path", {
			d: "M2.212 11.577a2 2 0 0 0-.212.896V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5.527a2 2 0 0 0-.212-.896L18.55 5.11A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
			key: "18tbho"
		}],
		["path", {
			d: "M21.946 12.013H2.054",
			key: "zqlbp7"
		}],
		["path", {
			d: "M6 16h.01",
			key: "1pmjb7"
		}]
	]
};
je.node;
var Me = O(je), Ne = {
	name: "heart",
	size: 24,
	node: [["path", {
		d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
		key: "mvr1a0"
	}]]
};
Ne.node;
var Pe = O(Ne), Fe = {
	name: "image-off",
	size: 24,
	node: [
		["line", {
			x1: "2",
			x2: "22",
			y1: "2",
			y2: "22",
			key: "a6p6uj"
		}],
		["path", {
			d: "M10.41 10.41a2 2 0 1 1-2.83-2.83",
			key: "1bzlo9"
		}],
		["line", {
			x1: "13.5",
			x2: "6",
			y1: "13.5",
			y2: "21",
			key: "1q0aeu"
		}],
		["line", {
			x1: "18",
			x2: "21",
			y1: "12",
			y2: "15",
			key: "5mozeu"
		}],
		["path", {
			d: "M3.59 3.59A2 2 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59",
			key: "1eqs72"
		}],
		["path", {
			d: "M21 15V5a2 2 0 0 0-2-2H9",
			key: "43el77"
		}]
	]
};
Fe.node;
var Ie = O(Fe), Le = {
	name: "image",
	size: 24,
	node: [
		["rect", {
			width: "18",
			height: "18",
			x: "3",
			y: "3",
			rx: "2",
			ry: "2",
			key: "1m3agn"
		}],
		["circle", {
			cx: "9",
			cy: "9",
			r: "2",
			key: "af1f0g"
		}],
		["path", {
			d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21",
			key: "1xmnt7"
		}]
	]
};
Le.node;
var Re = O(Le), ze = {
	name: "layout-list",
	size: 24,
	node: [
		["rect", {
			width: "7",
			height: "7",
			x: "3",
			y: "3",
			rx: "1",
			key: "1g98yp"
		}],
		["rect", {
			width: "7",
			height: "7",
			x: "3",
			y: "14",
			rx: "1",
			key: "1bb6yr"
		}],
		["path", {
			d: "M14 4h7",
			key: "3xa0d5"
		}],
		["path", {
			d: "M14 9h7",
			key: "1icrd9"
		}],
		["path", {
			d: "M14 15h7",
			key: "1mj8o2"
		}],
		["path", {
			d: "M14 20h7",
			key: "11slyb"
		}]
	]
};
ze.node;
var Be = O(ze), Ve = {
	name: "lightbulb",
	size: 24,
	node: [
		["path", {
			d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5",
			key: "1gvzjb"
		}],
		["path", {
			d: "M9 18h6",
			key: "x1upvd"
		}],
		["path", {
			d: "M10 22h4",
			key: "ceow96"
		}]
	]
};
Ve.node;
var He = O(Ve), Ue = {
	name: "link-horizontal",
	size: 24,
	node: [
		["path", {
			d: "M9 17H7A5 5 0 0 1 7 7h2",
			key: "8i5ue5"
		}],
		["path", {
			d: "M15 7h2a5 5 0 1 1 0 10h-2",
			key: "1b9ql8"
		}],
		["line", {
			x1: "8",
			x2: "16",
			y1: "12",
			y2: "12",
			key: "1jonct"
		}]
	],
	aliases: ["link-2"]
};
Ue.node;
var We = O(Ue), Ge = {
	name: "maximize-2",
	size: 24,
	node: [
		["path", {
			d: "M15 3h6v6",
			key: "1q9fwt"
		}],
		["path", {
			d: "m21 3-7 7",
			key: "1l2asr"
		}],
		["path", {
			d: "m3 21 7-7",
			key: "tjx5ai"
		}],
		["path", {
			d: "M9 21H3v-6",
			key: "wtvkvv"
		}]
	]
};
Ge.node;
var Ke = O(Ge), qe = {
	name: "message-circle-plus",
	size: 24,
	node: [
		["path", {
			d: "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
			key: "1sd12s"
		}],
		["path", {
			d: "M8 12h8",
			key: "1wcyev"
		}],
		["path", {
			d: "M12 8v8",
			key: "napkw2"
		}]
	]
};
qe.node;
var Je = O(qe), Ye = {
	name: "message-circle",
	size: 24,
	node: [["path", {
		d: "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
		key: "1sd12s"
	}]]
};
Ye.node;
var Xe = O(Ye), Ze = {
	name: "minimize-2",
	size: 24,
	node: [
		["path", {
			d: "m14 10 7-7",
			key: "oa77jy"
		}],
		["path", {
			d: "M20 10h-6V4",
			key: "mjg0md"
		}],
		["path", {
			d: "m3 21 7-7",
			key: "tjx5ai"
		}],
		["path", {
			d: "M4 14h6v6",
			key: "rmj7iw"
		}]
	]
};
Ze.node;
var Qe = O(Ze), $e = {
	name: "minus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}]]
};
$e.node;
var et = O($e), tt = {
	name: "monitor",
	size: 24,
	node: [
		["rect", {
			width: "20",
			height: "14",
			x: "2",
			y: "3",
			rx: "2",
			key: "48i651"
		}],
		["line", {
			x1: "8",
			x2: "16",
			y1: "21",
			y2: "21",
			key: "1svkeh"
		}],
		["line", {
			x1: "12",
			x2: "12",
			y1: "17",
			y2: "21",
			key: "vw1qmm"
		}]
	]
};
tt.node;
var nt = O(tt), rt = {
	name: "paperclip",
	size: 24,
	node: [["path", {
		d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
		key: "1miecu"
	}]]
};
rt.node;
var it = O(rt), at = {
	name: "party-popper",
	size: 24,
	node: [
		["path", {
			d: "M10 2.015a3 3 0 0 1 .836 3.216",
			key: "s43g51"
		}],
		["path", {
			d: "M14.53 8.849c0-.798.37-1.596 1.755-1.596 1.126 0 1.855-.515 1.855-1.684C18.153 2.948 20.6 2 22 2",
			key: "15ylgo"
		}],
		["path", {
			d: "M15 2h.01",
			key: "1cjtqr"
		}],
		["path", {
			d: "M21 16h.01",
			key: "dumedw"
		}],
		["path", {
			d: "M22 11.764a3 3 0 0 0-4.246.247",
			key: "zqsngl"
		}],
		["path", {
			d: "M22 7h.01",
			key: "itd3qf"
		}],
		["path", {
			d: "M3.828 15.828 8.13 20.13",
			key: "hjnat6"
		}],
		["path", {
			d: "m5.46 11.462 7.001 7",
			key: "1nf3g4"
		}],
		["path", {
			d: "M6 3h.01",
			key: "126srn"
		}],
		["path", {
			d: "M6.591 8.465a1 1 0 0 1 1.585-.249l7.595 7.454a1 1 0 0 1-.341 1.646l-12.134 4.68A1 1 0 0 1 2 20.713L6.54 8.579z",
			key: "1y0181"
		}]
	]
};
at.node;
var ot = O(at), st = {
	name: "pause",
	size: 24,
	node: [["rect", {
		x: "14",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "kaeet6"
	}], ["rect", {
		x: "5",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "1wsw3u"
	}]]
};
st.node;
var ct = O(st), lt = {
	name: "pencil",
	size: 24,
	node: [["path", {
		d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
		key: "1a8usu"
	}], ["path", {
		d: "m15 5 4 4",
		key: "1mk7zo"
	}]]
};
lt.node;
var ut = O(lt), dt = {
	name: "pin-off",
	size: 24,
	node: [
		["path", {
			d: "M12 17v5",
			key: "bb1du9"
		}],
		["path", {
			d: "M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89",
			key: "znwnzq"
		}],
		["path", {
			d: "m2 2 20 20",
			key: "1ooewy"
		}],
		["path", {
			d: "M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11",
			key: "c9qhm2"
		}]
	]
};
dt.node;
var ft = O(dt), pt = {
	name: "pin",
	size: 24,
	node: [["path", {
		d: "M12 17v5",
		key: "bb1du9"
	}], ["path", {
		d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
		key: "1nkz8b"
	}]]
};
pt.node;
var mt = O(pt), ht = {
	name: "play",
	size: 24,
	node: [["path", {
		d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
		key: "10ikf1"
	}]]
};
ht.node;
var gt = O(ht), _t = {
	name: "plus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "M12 5v14",
		key: "s699le"
	}]]
};
_t.node;
var vt = O(_t), yt = {
	name: "refresh-cw",
	size: 24,
	node: [
		["path", {
			d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8",
			key: "v9h5vc"
		}],
		["path", {
			d: "M21 3v5h-5",
			key: "1q7to0"
		}],
		["path", {
			d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16",
			key: "3uifl3"
		}],
		["path", {
			d: "M8 16H3v5",
			key: "1cv678"
		}]
	]
};
yt.node;
var bt = O(yt), xt = {
	name: "reply",
	size: 24,
	node: [["path", {
		d: "M20 18v-2a4 4 0 0 0-4-4H4",
		key: "5vmcpk"
	}], ["path", {
		d: "m9 17-5-5 5-5",
		key: "nvlc11"
	}]]
};
xt.node;
var St = O(xt), Ct = {
	name: "search",
	size: 24,
	node: [["path", {
		d: "m21 21-4.34-4.34",
		key: "14j7rj"
	}], ["circle", {
		cx: "11",
		cy: "11",
		r: "8",
		key: "4ej97u"
	}]]
};
Ct.node;
var wt = O(Ct), Tt = {
	name: "send",
	size: 24,
	node: [["path", {
		d: "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z",
		key: "16rpl6"
	}], ["path", {
		d: "M20.7 3.3 9.34 14.66",
		key: "zlf921"
	}]]
};
Tt.node;
var Et = O(Tt), Dt = {
	name: "settings-2",
	size: 24,
	node: [
		["path", {
			d: "M14 17H5",
			key: "gfn3mx"
		}],
		["path", {
			d: "M19 7h-9",
			key: "6i9tg"
		}],
		["circle", {
			cx: "17",
			cy: "17",
			r: "3",
			key: "18b49y"
		}],
		["circle", {
			cx: "7",
			cy: "7",
			r: "3",
			key: "dfmy0x"
		}]
	]
};
Dt.node;
var Ot = O(Dt), kt = {
	name: "sliders-horizontal",
	size: 24,
	node: [
		["path", {
			d: "M10 5H3",
			key: "1qgfaw"
		}],
		["path", {
			d: "M12 19H3",
			key: "yhmn1j"
		}],
		["path", {
			d: "M14 3v4",
			key: "1sua03"
		}],
		["path", {
			d: "M16 17v4",
			key: "1q0r14"
		}],
		["path", {
			d: "M21 12h-9",
			key: "1o4lsq"
		}],
		["path", {
			d: "M21 19h-5",
			key: "1rlt1p"
		}],
		["path", {
			d: "M21 5h-7",
			key: "1oszz2"
		}],
		["path", {
			d: "M8 10v4",
			key: "tgpxqk"
		}],
		["path", {
			d: "M8 12H3",
			key: "a7s4jb"
		}]
	]
};
kt.node;
var At = O(kt), jt = {
	name: "text-cursor-input",
	size: 24,
	node: [
		["path", {
			d: "M12 20h-1a2 2 0 0 1-2-2 2 2 0 0 1-2 2H6",
			key: "1528k5"
		}],
		["path", {
			d: "M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7",
			key: "13ksps"
		}],
		["path", {
			d: "M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1",
			key: "1n9rhb"
		}],
		["path", {
			d: "M6 4h1a2 2 0 0 1 2 2 2 2 0 0 1 2-2h1",
			key: "1mj8rg"
		}],
		["path", {
			d: "M9 6v12",
			key: "velyjx"
		}]
	]
};
jt.node;
var Mt = O(jt), Nt = {
	name: "thumbs-up",
	size: 24,
	node: [["path", {
		d: "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88",
		key: "txridt"
	}], ["path", {
		d: "M7 10v12",
		key: "1qc93n"
	}]]
};
Nt.node;
var Pt = O(Nt), Ft = {
	name: "trash",
	size: 24,
	node: [
		["path", {
			d: "M10 11v6",
			key: "nco0om"
		}],
		["path", {
			d: "M14 11v6",
			key: "outv1u"
		}],
		["path", {
			d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
			key: "miytrc"
		}],
		["path", {
			d: "M3 6h18",
			key: "d0wm0j"
		}],
		["path", {
			d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
			key: "e791ji"
		}]
	],
	aliases: ["trash-2"]
};
Ft.node;
var It = O(Ft), Lt = {
	name: "type",
	size: 24,
	node: [
		["path", {
			d: "M12 4v16",
			key: "1654pz"
		}],
		["path", {
			d: "M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2",
			key: "e0r10z"
		}],
		["path", {
			d: "M9 20h6",
			key: "s66wpe"
		}]
	]
};
Lt.node;
var Rt = O(Lt), zt = {
	name: "undo-2",
	size: 24,
	node: [["path", {
		d: "M9 14 4 9l5-5",
		key: "102s5s"
	}], ["path", {
		d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11",
		key: "1hiwst"
	}]]
};
zt.node;
var Bt = O(zt), Vt = {
	name: "x",
	size: 24,
	node: [["path", {
		d: "M18 6 6 18",
		key: "1bl5f8"
	}], ["path", {
		d: "m6 6 12 12",
		key: "d8bk6v"
	}]]
};
Vt.node;
var Ht = O(Vt);
// frontend/board/inline/ui/BoardCellEditor.tsx
function Ut(e) {
	(0, p.useLayoutEffect)(() => {
		let t = e.current;
		if (!t) return;
		let n = t.parentElement;
		if (!n) return;
		let r = () => {
			if (!t.isConnected) return;
			let e = n.getBoundingClientRect(), r = Math.min(Math.max(220, e.width), window.innerWidth - 16);
			t.style.width = r + "px", t.style.left = Math.max(8, Math.min(e.left, window.innerWidth - r - 8)) + "px";
			let i = t.offsetHeight;
			t.style.top = Math.max(8, Math.min(e.bottom + 4, window.innerHeight - i - 8)) + "px";
		};
		return t.showPopover(), r(), window.addEventListener("resize", r), window.addEventListener("scroll", r, !0), () => {
			window.removeEventListener("resize", r), window.removeEventListener("scroll", r, !0), t.matches(":popover-open") && t.hidePopover();
		};
	}, [e]);
}
function Wt(e) {
	let { options: t, name: n, value: r, required: o, type: s } = e, c = (0, p.useRef)(null), l = (0, p.useRef)(null), u = (0, p.useRef)(null), [d, f] = (0, p.useState)(""), [m, h] = (0, p.useState)(0), g = t.find((e) => e.id === r), _ = s === "people" || s === "dropdown", v = [...o ? [] : [{
		id: "",
		label: "Clear selection"
	}], ...t].filter((e) => !d || e.label.toLocaleLowerCase().includes(d.toLocaleLowerCase()));
	Ut(l), (0, p.useLayoutEffect)(() => {
		(u.current || l.current?.querySelector("button"))?.focus({ preventScroll: !0 });
	}, []);
	function y(e) {
		let t = c.current;
		t?.form && (t.value = e, t.form.requestSubmit());
	}
	return /* @__PURE__ */ a("div", {
		className: "board-cell-choice-anchor",
		children: [
			/* @__PURE__ */ i("input", {
				ref: c,
				type: "hidden",
				name: "value",
				defaultValue: r
			}),
			/* @__PURE__ */ a("span", {
				className: "board-cell-choice-current",
				children: [/* @__PURE__ */ i("span", { children: g?.label || "—" }), /* @__PURE__ */ i(X, {
					size: 14,
					"aria-hidden": "true"
				})]
			}),
			/* @__PURE__ */ a("div", {
				ref: l,
				popover: "manual",
				className: "board-cell-picker",
				"aria-label": n,
				children: [_ && /* @__PURE__ */ a("div", {
					className: "board-cell-choice-search",
					children: [/* @__PURE__ */ i(wt, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ i("input", {
						ref: u,
						role: "combobox",
						"aria-label": "Find " + n,
						"aria-expanded": "true",
						"aria-controls": "board-cell-options",
						"aria-autocomplete": "list",
						value: d,
						placeholder: "Search",
						onChange: (e) => {
							f(e.target.value), h(0);
						},
						onKeyDown: (e) => {
							e.nativeEvent.isComposing || (e.key === "ArrowDown" || e.key === "ArrowUp" ? (e.preventDefault(), h((t) => Math.max(0, Math.min(v.length - 1, t + (e.key === "ArrowDown" ? 1 : -1))))) : e.key === "Enter" && (e.preventDefault(), v[m] && y(v[m].id)));
						}
					})]
				}), /* @__PURE__ */ a("div", {
					id: "board-cell-options",
					role: "listbox",
					"aria-label": n,
					className: "board-cell-choice-options",
					children: [v.map((e, t) => /* @__PURE__ */ a("button", {
						type: "button",
						role: "option",
						"aria-selected": e.id === r,
						className: "board-cell-choice-option" + (t === m && _ ? " highlighted" : ""),
						onClick: () => y(e.id),
						children: [
							"color" in e && e.color && /^#[0-9a-f]{6}$/i.test(e.color) && /* @__PURE__ */ i("span", {
								className: "board-cell-option-color",
								style: { backgroundColor: e.color },
								"aria-hidden": "true"
							}),
							/* @__PURE__ */ i("span", { children: e.label }),
							e.id === r ? /* @__PURE__ */ i(ne, {
								size: 14,
								"aria-hidden": "true"
							}) : e.id ? null : /* @__PURE__ */ i(Ht, {
								size: 14,
								"aria-hidden": "true"
							})
						]
					}, e.id)), !v.length && /* @__PURE__ */ i("p", {
						role: "status",
						children: "No matching options"
					})]
				})]
			})
		]
	});
}
function Gt(e) {
	let t = (0, p.useRef)(null), n = (0, p.useRef)(null), [r, o] = (0, p.useState)(e.value.length);
	return Ut(t), (0, p.useLayoutEffect)(() => {
		n.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ a("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ i("span", {
			className: "board-cell-choice-current",
			children: e.value || "—"
		}), /* @__PURE__ */ a("div", {
			ref: t,
			popover: "manual",
			className: "board-cell-picker board-cell-long-text",
			"aria-label": e.name,
			children: [/* @__PURE__ */ i("textarea", {
				ref: n,
				name: "value",
				"aria-label": e.name,
				required: e.required,
				defaultValue: e.value,
				maxLength: 5e3,
				rows: 4,
				onInput: (e) => o(e.currentTarget.value.length)
			}), /* @__PURE__ */ a("span", {
				className: "board-cell-character-count",
				"aria-live": "off",
				children: [r, " / 5000"]
			})]
		})]
	});
}
function Kt({ name: e, required: t, start: n, end: r }) {
	let o = (0, p.useRef)(null), s = (0, p.useRef)(null);
	return Ut(o), (0, p.useLayoutEffect)(() => {
		s.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ a("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ i("span", {
			className: "board-cell-choice-current",
			children: n && r ? n + " → " + r : "—"
		}), /* @__PURE__ */ i("div", {
			ref: o,
			popover: "manual",
			className: "board-cell-picker",
			"aria-label": e,
			children: /* @__PURE__ */ a("div", {
				className: "board-inline-range",
				children: [/* @__PURE__ */ a("label", { children: [
					"Start",
					" ",
					/* @__PURE__ */ i("input", {
						ref: s,
						name: "start",
						type: "date",
						"aria-label": e + " start",
						defaultValue: n,
						required: t
					})
				] }), /* @__PURE__ */ a("label", { children: [
					"End",
					" ",
					/* @__PURE__ */ i("input", {
						name: "end",
						type: "date",
						"aria-label": e + " end",
						defaultValue: r,
						required: t
					})
				] })]
			})
		})]
	});
}
function qt(e) {
	let t = String(e ?? "").replace(/[\s,]/g, ""), n = t.startsWith("-");
	t = t.replace(/[^0-9.]/g, "");
	let r = t.indexOf(".");
	return r >= 0 && (t = t.slice(0, r + 1) + t.slice(r + 1).replace(/\./g, "")), (n ? "-" : "") + t;
}
function Jt({ name: e, required: t, value: n }) {
	let r = (0, p.useRef)(null);
	return (0, p.useLayoutEffect)(() => {
		r.current?.focus({ preventScroll: !0 }), r.current?.select();
	}, []), /* @__PURE__ */ i("input", {
		ref: r,
		className: "board-inline-number",
		name: "value",
		type: "text",
		inputMode: "decimal",
		autoComplete: "off",
		"aria-label": e,
		defaultValue: n,
		required: t,
		maxLength: 40,
		onBeforeInput: (e) => {
			let t = e.nativeEvent.data;
			if (t == null) return;
			let n = e.currentTarget, r = n.selectionStart ?? n.value.length, i = n.selectionEnd ?? n.value.length, a = n.value.slice(0, r) + t + n.value.slice(i);
			/^-?\d*\.?\d*$/.test(a) || e.preventDefault();
		},
		onPaste: (e) => {
			e.preventDefault();
			let t = e.currentTarget, n = t.selectionStart ?? t.value.length, r = t.selectionEnd ?? t.value.length, i = qt(t.value.slice(0, n) + e.clipboardData.getData("text") + t.value.slice(r));
			t.value = i, t.setSelectionRange(i.length, i.length);
		}
	});
}
function Yt(e) {
	let { name: t, required: n, value: r, maxLength: o, suggestions: s = [] } = e, c = (0, p.useRef)(null), l = (0, p.useRef)(null), [u, d] = (0, p.useState)(r), [f, m] = (0, p.useState)(-1), h = u.trim().toLocaleLowerCase(), g = s.filter((e) => e.toLocaleLowerCase() !== h && (!h || e.toLocaleLowerCase().includes(h))).slice(0, 6);
	(0, p.useLayoutEffect)(() => {
		c.current?.focus({ preventScroll: !0 }), c.current?.select();
	}, []), (0, p.useLayoutEffect)(() => {
		let e = l.current;
		if (!e) return;
		let t = e.parentElement;
		if (!t) return;
		let n = () => {
			let n = t.getBoundingClientRect(), r = Math.min(Math.max(180, n.width), window.innerWidth - 16);
			e.style.width = r + "px", e.style.left = Math.max(8, Math.min(n.left, window.innerWidth - r - 8)) + "px", e.style.top = Math.min(n.bottom + 4, window.innerHeight - e.offsetHeight - 8) + "px";
		};
		try {
			e.showPopover();
		} catch {}
		return n(), window.addEventListener("resize", n), window.addEventListener("scroll", n, !0), () => {
			window.removeEventListener("resize", n), window.removeEventListener("scroll", n, !0), e.matches(":popover-open") && e.hidePopover();
		};
	}, [g.length > 0]);
	function _(e) {
		let t = c.current;
		t?.form && (t.value = e, t.form.requestSubmit());
	}
	return /* @__PURE__ */ a("div", {
		className: "board-cell-text-anchor",
		children: [/* @__PURE__ */ i("input", {
			ref: c,
			name: "value",
			type: "text",
			"aria-label": t,
			defaultValue: r,
			required: n,
			maxLength: o,
			autoComplete: "off",
			role: g.length ? "combobox" : void 0,
			"aria-expanded": g.length ? !0 : void 0,
			"aria-controls": g.length ? "board-cell-text-suggestions" : void 0,
			"aria-autocomplete": "list",
			onChange: (e) => {
				d(e.target.value), m(-1);
			},
			onKeyDown: (e) => {
				g.length && !e.nativeEvent.isComposing && (e.key === "ArrowDown" || e.key === "ArrowUp" ? (e.preventDefault(), m((t) => Math.max(-1, Math.min(g.length - 1, t + (e.key === "ArrowDown" ? 1 : -1))))) : e.key === "Enter" && f >= 0 && (e.preventDefault(), _(g[f])));
			}
		}), g.length > 0 && /* @__PURE__ */ i("div", {
			ref: l,
			popover: "manual",
			className: "board-cell-picker board-cell-text-suggestions",
			id: "board-cell-text-suggestions",
			role: "listbox",
			"aria-label": "Earlier " + t + " values",
			children: g.map((e, t) => /* @__PURE__ */ i("button", {
				type: "button",
				role: "option",
				"aria-selected": t === f,
				className: "board-cell-choice-option" + (t === f ? " highlighted" : ""),
				onMouseDown: (e) => e.preventDefault(),
				onClick: () => _(e),
				children: /* @__PURE__ */ i("span", { children: e })
			}, e))
		})]
	});
}
function Xt(e) {
	let { name: t, type: n, required: r, value: o, checked: s, maxLength: c, step: l } = e;
	if ([
		"status",
		"dropdown",
		"people",
		"rating"
	].includes(n)) return /* @__PURE__ */ i(Wt, { ...e });
	if (n === "long_text") return /* @__PURE__ */ i(Gt, { ...e });
	if (n === "checkbox") return /* @__PURE__ */ a("label", {
		className: "board-inline-boolean",
		children: [
			/* @__PURE__ */ i("input", {
				autoFocus: !0,
				name: "value",
				type: "checkbox",
				defaultChecked: s,
				"aria-label": t
			}),
			" ",
			"Yes"
		]
	});
	if (n === "timeline") return /* @__PURE__ */ i(Kt, { ...e });
	if (n === "number") return /* @__PURE__ */ i(Jt, { ...e });
	if (n === "text" && e.suggestions?.length) return /* @__PURE__ */ i(Yt, { ...e });
	let u = {
		number: "number",
		date: "date",
		email: "email",
		url: "url",
		phone: "tel",
		percentage: "number"
	}[n] || "text";
	return /* @__PURE__ */ i("input", {
		autoFocus: !0,
		name: "value",
		type: u,
		"aria-label": t,
		defaultValue: o,
		required: r,
		maxLength: c,
		step: l,
		inputMode: ["number", "percentage"].includes(n) ? "decimal" : void 0,
		min: n === "percentage" ? 0 : void 0,
		max: n === "percentage" ? 100 : void 0
	});
}
// frontend/board/collaboration/board-update-limits.js
var Zt = 46e3, Qt = [
	"gray",
	"red",
	"orange",
	"green",
	"blue",
	"purple"
], $t = /* @__PURE__ */ "#000000.#ffffff.#11dd80.#00c875.#00a359.#207245.#ff642e.#ff7575.#f65f7c.#f74875.#df2f4a.#ff3e59.#fb275d.#ff007f.#ff5ac4.#f279f2.#9d50dd.#893dc5.#784bd1.#595ad4.#597bfc.#579bfc.#2ea2e9.#00cff4.#00a9ff.#0085ff.#0071d9.#2a5699.#575c96.#5d6387.#757575.#9699a6.#d8d8d8.#ffcb00.#fcb800.#e4901c.#fdab3d.#cab641".split("."), en = [
	12,
	14,
	16,
	18,
	20,
	24,
	28,
	32
], tn = ["ltr", "rtl"], nn = [
	"left",
	"center",
	"right",
	"justify"
], rn = [
	"bold",
	"italic",
	"underline",
	"strike",
	"code"
], an = (e) => typeof e == "object" && !!e && !Array.isArray(e), on = (e, t) => typeof e == "string" && t.includes(e), sn = (e, t) => {
	if (Object.keys(e).some((e) => !t.includes(e))) throw Error("Unknown rich document property.");
}, cn = (e, t, n) => typeof e == "number" && Number.isInteger(e) && e >= t && e <= n;
function ln(e) {
	if (!an(e)) throw Error("Invalid rich text mark.");
	if (sn(e, ["type", "attrs"]), on(e.type, rn)) {
		if (e.attrs !== void 0 && (!an(e.attrs) || Object.keys(e.attrs).length)) throw Error("Unexpected formatting attributes.");
		return { type: e.type };
	}
	if (!an(e.attrs)) throw Error("Missing rich text attributes.");
	if (e.type === "textColor") {
		if (sn(e.attrs, ["color"]), !on(e.attrs.color, Qt)) throw Error("Unsupported color.");
		return {
			type: e.type,
			attrs: { color: e.attrs.color }
		};
	}
	if (e.type === "highlight") {
		if (sn(e.attrs, ["color"]), !on(e.attrs.color, $t)) throw Error("Unsupported highlight.");
		return {
			type: e.type,
			attrs: { color: e.attrs.color }
		};
	}
	if (e.type === "textSize") {
		if (sn(e.attrs, ["size"]), !en.includes(e.attrs.size)) throw Error("Unsupported font size.");
		return {
			type: e.type,
			attrs: { size: e.attrs.size }
		};
	}
	if (e.type === "link") {
		sn(e.attrs, [
			"href",
			"target",
			"rel",
			"class"
		]);
		let t = e.attrs.href;
		if (typeof t != "string" || t.length > 2048 || /[\u0000-\u0020\u007f]/.test(t)) throw Error("Invalid link.");
		let n;
		try {
			n = new URL(t);
		} catch {
			throw Error("Invalid link.");
		}
		if (!/^(https?:\/\/[^/?#]+|mailto:.+)/i.test(t) || ![
			"https:",
			"http:",
			"mailto:"
		].includes(n.protocol) || n.username || n.password) throw Error("Unsupported link.");
		return {
			type: "link",
			attrs: { href: t }
		};
	}
	throw Error("Unsupported rich text mark.");
}
var un = [
	"paragraph",
	"heading",
	"blockquote",
	"codeBlock",
	"bulletList",
	"orderedList",
	"taskList",
	"horizontalRule"
], dn = [
	"text",
	"hardBreak",
	"attachmentImage"
], fn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, pn = {
	doc: [...un, "table"],
	paragraph: dn,
	heading: dn,
	blockquote: un,
	codeBlock: ["text"],
	bulletList: ["listItem"],
	orderedList: ["listItem"],
	taskList: ["taskItem"],
	listItem: ["paragraph", ...un.filter((e) => e !== "paragraph")],
	taskItem: ["paragraph", ...un.filter((e) => e !== "paragraph")],
	table: ["tableRow"],
	tableRow: ["tableCell", "tableHeader"],
	tableCell: ["paragraph"],
	tableHeader: ["paragraph"]
};
function mn(e, t) {
	if (t ??= {}, !an(t)) throw Error("Invalid node attributes.");
	if (e === "heading" || e === "paragraph") {
		sn(t, e === "heading" ? [
			"level",
			"textAlign",
			"direction"
		] : ["textAlign", "direction"]);
		let n = {};
		if (e === "heading") {
			if (!cn(t.level, 1, 3)) throw Error("Invalid heading level.");
			n.level = t.level;
		}
		if (t.textAlign != null) {
			if (!on(t.textAlign, nn)) throw Error("Invalid alignment.");
			t.textAlign !== "left" && (n.textAlign = t.textAlign);
		}
		if (t.direction != null) {
			if (!on(t.direction, tn)) throw Error("Invalid text direction.");
			n.direction = t.direction;
		}
		return Object.keys(n).length ? n : void 0;
	}
	if (e === "tableCell" || e === "tableHeader") {
		if (sn(t, [
			"colspan",
			"rowspan",
			"colwidth"
		]), t.colspan !== void 0 && t.colspan !== 1 || t.rowspan !== void 0 && t.rowspan !== 1 || t.colwidth != null) throw Error("Only unmerged table cells are supported.");
	} else {
		if (e === "attachmentImage") {
			if (sn(t, [
				"fileKey",
				"width",
				"alt"
			]), typeof t.fileKey != "string" || !fn.test(t.fileKey) || !cn(t.width, 25, 100) || typeof t.alt != "string" || Array.from(t.alt).length > 240 || /[\u0000-\u001f\u007f]/.test(t.alt)) throw Error("Invalid inline image.");
			return {
				fileKey: t.fileKey,
				width: t.width,
				alt: t.alt
			};
		}
		if (e === "taskItem") {
			if (sn(t, ["checked"]), typeof t.checked != "boolean") throw Error("Invalid checklist state.");
			return { checked: t.checked };
		}
		if (e === "orderedList") {
			sn(t, ["start", "type"]);
			let e = t.start ?? 1;
			if (!cn(e, 1, 999999) || t.type != null) throw Error("Invalid ordered list.");
			return { start: e };
		}
		if (e === "codeBlock") {
			if (sn(t, ["language"]), t.language != null) throw Error("Only plain code blocks are supported.");
		} else sn(t, []);
	}
}
function hn(e, t, n, r) {
	if (++r.nodes > 1500 || n > 12 || !an(e) || e.type !== t) throw Error("Invalid or oversized rich document.");
	sn(e, [
		"type",
		"attrs",
		"text",
		"marks",
		"content"
	]);
	let i = mn(t, e.attrs), a = {
		type: t,
		...i ? { attrs: i } : {}
	};
	if (t === "text") {
		if (typeof e.text != "string" || !e.text || e.content !== void 0 || e.text.includes("\0")) throw Error("Invalid rich text.");
		if (a.text = e.text, e.marks !== void 0) {
			if (!Array.isArray(e.marks) || e.marks.length > 9) throw Error("Invalid rich marks.");
			let t = e.marks.map(ln);
			if (new Set(t.map((e) => e.type)).size !== t.length) throw Error("Duplicate rich mark.");
			t.length && (a.marks = t);
		}
		return a;
	}
	if (e.text !== void 0 || e.marks !== void 0) throw Error("Invalid block content.");
	if (t === "hardBreak" || t === "horizontalRule" || t === "attachmentImage") {
		if (e.content !== void 0) throw Error("Invalid break.");
		return a;
	}
	let o = e.content ?? [], s = pn[t];
	if (!s || !Array.isArray(o) || t === "doc" && !o.length) throw Error("Invalid block content.");
	if ([
		"bulletList",
		"orderedList",
		"taskList",
		"blockquote",
		"table",
		"tableRow",
		"tableCell",
		"tableHeader"
	].includes(t) && !o.length) throw Error("Empty list or quote.");
	if (["listItem", "taskItem"].includes(t) && (!an(o[0]) || o[0].type !== "paragraph")) throw Error("List items require a paragraph.");
	if (["table", "tableRow"].includes(t) && o.length > 10) throw Error("Tables support up to 10 rows and 10 columns.");
	if (a.content = o.map((e) => {
		if (!an(e) || !on(e.type, s)) throw Error("Unsupported rich document node.");
		let i = hn(e, e.type, n + 1, r);
		if (t === "codeBlock" && i.marks?.length) throw Error("Code blocks cannot contain inline marks.");
		return i;
	}), t === "table" && a.content.some((e) => e.content?.length !== a.content?.[0]?.content?.length)) throw Error("Table rows must have equal column counts.");
	return a;
}
function gn(e) {
	if (e.type === "text") return e.text ?? "";
	if (e.type === "hardBreak") return "\n";
	if (e.type === "horizontalRule") return "";
	if (e.type === "attachmentImage") return "[Image]";
	let t = [
		"paragraph",
		"heading",
		"codeBlock"
	].includes(e.type);
	return (e.content ?? []).map(gn).join(t ? "" : e.type === "tableRow" ? "	" : "\n");
}
function _n(e, t = Zt) {
	let n = hn(e, "doc", 0, { nodes: 0 }), r = vn(n);
	if (r.length > 20 || new Set(r).size !== r.length) throw Error("Use each inline image once, up to 20.");
	let i = gn(n).trim();
	if (!i || Array.from(i).length > t) throw Error("Update must contain 1–" + t + " characters.");
	let a = {
		version: 1,
		document: n,
		plainText: i
	};
	if (t !== 5e3 && new TextEncoder().encode(JSON.stringify({
		version: 1,
		document: n
	})).length > 3e5 || new TextEncoder().encode(JSON.stringify(a)).length > (t === 5e3 ? 65536 : 409600)) throw Error("Formatted update is too large.");
	return a;
}
function vn(e) {
	return e ? e.type === "attachmentImage" && typeof e.attrs?.fileKey == "string" ? [e.attrs.fileKey] : (e.content ?? []).flatMap(vn) : [];
}
// frontend/board/collaboration/ui/BoardInlineImageDisplay.tsx
var yn = [
	"image/png",
	"image/jpeg",
	"image/webp",
	"image/gif"
];
function bn(e, t, n) {
	let r = (e ?? []).filter((e) => e.storagePath.endsWith("-" + t) && yn.includes(e.mimeType));
	if (r.length !== 1 || !n) return Promise.resolve(null);
	let i = r[0];
	return n(i).then((e) => new Blob([e], { type: i.mimeType }));
}
function xn(e, t) {
	return e.find((e) => e.id === t && yn.includes(e.mimeType))?.file ?? null;
}
function Sn(e, t, n) {
	let [r, i] = (0, p.useState)(null), [a, o] = (0, p.useState)(!1), s = (0, p.useRef)(t);
	return s.current = t, (0, p.useEffect)(() => {
		if (!n || !s.current) return;
		let t = !0, r = null;
		return i(null), o(!1), Promise.resolve().then(() => s.current?.(e)).then((e) => {
			t && (!e || !yn.includes(e.type) ? o(!0) : (r = URL.createObjectURL(e), i(r)));
		}).catch(() => {
			t && o(!0);
		}), () => {
			t = !1, r && URL.revokeObjectURL(r);
		};
	}, [e, n]), {
		url: r,
		failed: a,
		setFailed: o
	};
}
function Cn({ attrs: e, resolve: t }) {
	let n = (0, p.useRef)(null), [r, o] = (0, p.useState)(!1);
	(0, p.useEffect)(() => {
		if (!n.current || !t) return;
		if (typeof IntersectionObserver > "u") {
			o(!0);
			return;
		}
		let e = new IntersectionObserver((t) => {
			t.some((e) => e.isIntersecting) && (o(!0), e.disconnect());
		}, { rootMargin: "80px" });
		return e.observe(n.current), () => e.disconnect();
	}, [!!t, e.fileKey]);
	let { url: s, failed: c, setFailed: l } = Sn(e.fileKey, t, r);
	return /* @__PURE__ */ i("span", {
		ref: n,
		className: "bu-inline-image",
		"data-inline-image": e.fileKey,
		style: { width: e.width + "%" },
		children: s && !c ? /* @__PURE__ */ i("img", {
			src: s,
			alt: e.alt || "Inline image",
			draggable: !1,
			onError: () => l(!0)
		}) : /* @__PURE__ */ a("span", {
			className: "bu-inline-image-placeholder",
			children: [
				/* @__PURE__ */ i(Ie, { size: 17 }),
				c ? "Image unavailable" : "Inline image",
				e.alt ? " · " + e.alt : ""
			]
		})
	});
}
// frontend/board/collaboration/ui/BoardUpdateRichContent.tsx
function wn(e, t) {
	switch (t.type) {
		case "bold": return /* @__PURE__ */ i("strong", { children: e });
		case "italic": return /* @__PURE__ */ i("em", { children: e });
		case "underline": return /* @__PURE__ */ i("u", { children: e });
		case "strike": return /* @__PURE__ */ i("s", { children: e });
		case "code": return /* @__PURE__ */ i("code", { children: e });
		case "textSize": return /* @__PURE__ */ i("span", {
			"data-bu-size": String(t.attrs?.size),
			children: e
		});
		case "highlight": return /* @__PURE__ */ i("span", {
			"data-bu-highlight": String(t.attrs?.color),
			children: e
		});
		case "textColor": return /* @__PURE__ */ i("span", {
			"data-bu-color": String(t.attrs?.color),
			children: e
		});
		case "link": return /* @__PURE__ */ i("a", {
			href: String(t.attrs?.href),
			target: "_blank",
			rel: "noopener noreferrer",
			children: e
		});
		default: return e;
	}
}
function Tn(e, t, n, r, o) {
	let s = e.content?.map((e, t) => Tn(e, t, [...n, t], r, o)), c = typeof e.attrs?.textAlign == "string" ? e.attrs.textAlign : void 0, l = e.attrs?.direction === "ltr" || e.attrs?.direction === "rtl" ? e.attrs.direction : void 0;
	switch (e.type) {
		case "attachmentImage": return /* @__PURE__ */ i(Cn, {
			attrs: e.attrs,
			resolve: o
		}, t);
		case "text": return /* @__PURE__ */ i("span", { children: (e.marks ?? []).reduce(wn, e.text ?? "") }, t);
		case "hardBreak": return /* @__PURE__ */ i("br", {}, t);
		case "horizontalRule": return /* @__PURE__ */ i("hr", {}, t);
		case "paragraph": return /* @__PURE__ */ i("p", {
			"data-bu-align": c,
			dir: l,
			children: s
		}, t);
		case "heading": {
			let n = e.attrs?.level === 1 ? "h3" : e.attrs?.level === 2 ? "h4" : "h5";
			return /* @__PURE__ */ i(n, {
				"data-bu-align": c,
				dir: l,
				children: s
			}, t);
		}
		case "table": return /* @__PURE__ */ i("div", {
			className: "bu-table-scroll",
			children: /* @__PURE__ */ i("table", { children: /* @__PURE__ */ i("tbody", { children: s }) })
		}, t);
		case "tableRow": return /* @__PURE__ */ i("tr", { children: s }, t);
		case "tableCell": return /* @__PURE__ */ i("td", { children: s }, t);
		case "tableHeader": return /* @__PURE__ */ i("th", {
			scope: "col",
			children: s
		}, t);
		case "blockquote": return /* @__PURE__ */ i("blockquote", { children: s }, t);
		case "codeBlock": return /* @__PURE__ */ i("pre", { children: /* @__PURE__ */ i("code", { children: s }) }, t);
		case "bulletList": return /* @__PURE__ */ i("ul", { children: s }, t);
		case "orderedList": return /* @__PURE__ */ i("ol", {
			start: Number(e.attrs?.start ?? 1),
			children: s
		}, t);
		case "taskList": return /* @__PURE__ */ i("ul", {
			className: "bu-rich-checklist",
			children: s
		}, t);
		case "listItem": return /* @__PURE__ */ i("li", { children: s }, t);
		case "taskItem": {
			let o = e.attrs?.checked === !0;
			return /* @__PURE__ */ a("li", {
				className: "bu-rich-task",
				children: [/* @__PURE__ */ i("input", {
					type: "checkbox",
					checked: o,
					disabled: !r,
					onChange: (e) => r?.(n, e.target.checked),
					"aria-label": o ? "Completed task" : "Incomplete task"
				}), /* @__PURE__ */ i("div", { children: s })]
			}, t);
		}
		default: return /* @__PURE__ */ i("div", { children: s }, t);
	}
}
function En({ document: e, body: t, toggle: n, resolveImage: r }) {
	try {
		let a = _n(e);
		if (a.plainText !== t) throw Error("Rich update and plain fallback differ.");
		return /* @__PURE__ */ i("div", {
			className: "bu-rich-content",
			children: a.document.content?.map((e, t) => Tn(e, t, [t], n, r))
		});
	} catch {
		return /* @__PURE__ */ i("p", {
			className: "bu-body",
			children: t
		});
	}
}
// frontend/board/collaboration/ui/BoardUpdateAttachments.tsx
function Dn(e) {
	return e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB";
}
var On = [
	["From Google Drive", Me],
	["From Dropbox", K],
	["From Box", K],
	["From OneDrive & SharePoint", de]
];
function kn({ files: e, busy: t, progress: n, onChoose: r, onRemove: o, inputLabel: s = "Choose update attachments", buttonLabel: c = "Attach files" }) {
	let l = (0, p.useRef)(null), u = (0, p.useRef)(null), [d, f] = (0, p.useState)(!1);
	return (0, p.useEffect)(() => {
		if (!d) return;
		let e = (e) => {
			u.current?.contains(e.target) || f(!1);
		}, t = (e) => {
			e.key === "Escape" && (e.stopPropagation(), f(!1));
		};
		return document.addEventListener("pointerdown", e, !0), document.addEventListener("keydown", t, !0), () => {
			document.removeEventListener("pointerdown", e, !0), document.removeEventListener("keydown", t, !0);
		};
	}, [d]), /* @__PURE__ */ a("div", {
		className: "bu-attachment-picker",
		ref: u,
		children: [
			/* @__PURE__ */ i("input", {
				ref: l,
				type: "file",
				multiple: !0,
				className: "bu-sr",
				"aria-label": s,
				disabled: t,
				tabIndex: -1,
				onChange: (e) => {
					let t = Array.from(e.target.files ?? []);
					t.length && r(t), e.target.value = "";
				}
			}),
			/* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary bu-attach-button",
				disabled: t,
				"aria-haspopup": "menu",
				"aria-expanded": d,
				title: "Add file",
				onClick: () => f((e) => !e),
				children: [/* @__PURE__ */ i(it, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ i("span", {
					className: "bu-tool-label",
					children: c
				})]
			}),
			d && /* @__PURE__ */ a("ul", {
				className: "bu-attach-menu",
				"data-aps-dark-skip": "",
				role: "menu",
				"aria-label": "Add file from",
				children: [/* @__PURE__ */ i("li", {
					role: "none",
					children: /* @__PURE__ */ a("button", {
						type: "button",
						role: "menuitem",
						onClick: () => {
							f(!1), l.current?.click();
						},
						children: [/* @__PURE__ */ i(nt, {
							size: 16,
							"aria-hidden": "true"
						}), "From Computer"]
					})
				}), On.map(([e, t]) => /* @__PURE__ */ i("li", {
					role: "none",
					children: /* @__PURE__ */ a("button", {
						type: "button",
						role: "menuitem",
						"aria-disabled": "true",
						title: e + " needs to be connected first",
						onClick: (e) => e.preventDefault(),
						children: [/* @__PURE__ */ i(t, {
							size: 16,
							"aria-hidden": "true"
						}), e]
					})
				}, e))]
			}),
			!!e.length && /* @__PURE__ */ i("ul", {
				className: "bu-attachment-list",
				"aria-label": "Selected attachments",
				children: e.map((e) => /* @__PURE__ */ a("li", { children: [
					/* @__PURE__ */ i(Ce, {
						size: 17,
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ a("div", {
						className: "bu-attachment-meta",
						children: [/* @__PURE__ */ i("strong", {
							title: e.fileName,
							children: e.fileName
						}), /* @__PURE__ */ i("small", { children: Dn(e.sizeBytes) })]
					}),
					/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-icon bu-attach-action",
						disabled: t,
						onClick: () => o(e.id),
						"aria-label": "Remove " + e.fileName,
						children: /* @__PURE__ */ i(Ht, {
							size: 17,
							"aria-hidden": "true"
						})
					})
				] }, e.id))
			}),
			n && /* @__PURE__ */ a("p", {
				className: "bu-attachment-progress",
				role: "status",
				children: [
					"Verified ",
					n.done,
					" of ",
					n.total,
					" files."
				]
			})
		]
	});
}
function An({ files: e, onDownload: t }) {
	let [n, r] = (0, p.useState)(null), o = (0, p.useRef)(!1), [s, c] = (0, p.useState)(null);
	async function l(e) {
		if (!o.current) {
			o.current = !0, r(e.id), c(null);
			try {
				await t(e);
			} catch {
				c({
					id: e.id,
					message: "The private attachment could not be downloaded and verified. Please try again."
				});
			} finally {
				o.current = !1, r(null);
			}
		}
	}
	return e.length ? /* @__PURE__ */ i("ul", {
		className: "bu-attachment-list",
		"aria-label": "Update attachments",
		children: e.map((e) => /* @__PURE__ */ a("li", { children: [
			/* @__PURE__ */ i(Ce, {
				size: 17,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ a("div", {
				className: "bu-attachment-meta",
				children: [
					/* @__PURE__ */ i("strong", {
						title: e.fileName,
						children: e.fileName
					}),
					/* @__PURE__ */ i("small", { children: Dn(e.sizeBytes) }),
					s?.id === e.id && /* @__PURE__ */ i("p", {
						role: "status",
						className: "bu-feedback",
						children: s.message
					})
				]
			}),
			/* @__PURE__ */ i("button", {
				type: "button",
				className: "bu-icon bu-attach-action",
				disabled: n !== null,
				"aria-label": "Download " + e.fileName,
				onClick: () => void l(e),
				children: /* @__PURE__ */ i(pe, {
					size: 17,
					"aria-hidden": "true"
				})
			})
		] }, e.id))
	}) : null;
}
// frontend/board/collaboration/ui/BoardUpdateEmojiPicker.tsx
var jn = [
	{
		id: "frequent",
		label: "Frequently used",
		entries: [
			["👍", "thumbs up"],
			["❤️", "red heart"],
			["😀", "grinning face"],
			["🎉", "party popper"],
			["🙏", "folded hands"],
			["✅", "check mark"],
			["😂", "face with tears of joy"],
			["🔥", "fire"]
		]
	},
	{
		id: "smileys",
		label: "Smileys & People",
		entries: [
			["😀", "grinning face"],
			["😃", "grinning face with big eyes"],
			["😄", "grinning face with smiling eyes"],
			["😁", "beaming face"],
			["😆", "grinning squinting face"],
			["😅", "grinning face with sweat"],
			["🤣", "rolling on the floor laughing"],
			["😂", "face with tears of joy"],
			["🙂", "slightly smiling face"],
			["😉", "winking face"],
			["😊", "smiling face with smiling eyes"],
			["😇", "smiling face with halo"],
			["🥰", "smiling face with hearts"],
			["😍", "smiling face with heart eyes"],
			["🤩", "star struck"],
			["😘", "face blowing a kiss"],
			["😋", "face savoring food"],
			["😛", "face with tongue"],
			["😜", "winking face with tongue"],
			["🤑", "money mouth face"],
			["🤗", "hugging face"],
			["🤔", "thinking face"],
			["🤐", "zipper mouth face"],
			["😐", "neutral face"],
			["😏", "smirking face"],
			["😒", "unamused face"],
			["🙄", "face with rolling eyes"],
			["😬", "grimacing face"],
			["😌", "relieved face"],
			["😔", "pensive face"],
			["😴", "sleeping face"],
			["😷", "face with medical mask"],
			["🤒", "face with thermometer"],
			["🥳", "partying face"],
			["😎", "smiling face with sunglasses"],
			["🤓", "nerd face"],
			["😕", "confused face"],
			["😟", "worried face"],
			["😮", "face with open mouth"],
			["😲", "astonished face"],
			["🥺", "pleading face"],
			["😢", "crying face"],
			["😭", "loudly crying face"],
			["😱", "face screaming in fear"],
			["😤", "face with steam from nose"],
			["😡", "pouting face"],
			["👋", "waving hand"],
			["👌", "ok hand"],
			["✌️", "victory hand"],
			["🤞", "crossed fingers"],
			["👍", "thumbs up"],
			["👎", "thumbs down"],
			["👏", "clapping hands"],
			["🙌", "raising hands"],
			["🤝", "handshake"],
			["🙏", "folded hands"],
			["💪", "flexed biceps"],
			["👀", "eyes"],
			["🧠", "brain"],
			["🫡", "saluting face"]
		]
	},
	{
		id: "nature",
		label: "Animals & Nature",
		entries: [
			["🐶", "dog face"],
			["🐱", "cat face"],
			["🦊", "fox"],
			["🐻", "bear"],
			["🐼", "panda"],
			["🦁", "lion"],
			["🐯", "tiger face"],
			["🐮", "cow face"],
			["🐵", "monkey face"],
			["🐔", "chicken"],
			["🐧", "penguin"],
			["🐝", "honeybee"],
			["🦋", "butterfly"],
			["🌸", "cherry blossom"],
			["🌻", "sunflower"],
			["🌳", "deciduous tree"],
			["🌵", "cactus"],
			["🍀", "four leaf clover"],
			["🌈", "rainbow"],
			["⭐", "star"],
			["☀️", "sun"],
			["🌙", "crescent moon"],
			["⚡", "high voltage"],
			["❄️", "snowflake"]
		]
	},
	{
		id: "food",
		label: "Food & Drink",
		entries: [
			["🍎", "red apple"],
			["🍌", "banana"],
			["🍇", "grapes"],
			["🍓", "strawberry"],
			["🥭", "mango"],
			["🍍", "pineapple"],
			["🍕", "pizza"],
			["🍔", "hamburger"],
			["🍟", "french fries"],
			["🌮", "taco"],
			["🍜", "steaming bowl"],
			["🍣", "sushi"],
			["🍚", "cooked rice"],
			["🍰", "shortcake"],
			["🎂", "birthday cake"],
			["🍩", "doughnut"],
			["🍪", "cookie"],
			["☕", "hot beverage"],
			["🍵", "teacup"],
			["🧋", "bubble tea"],
			["🥤", "cup with straw"],
			["🍺", "beer mug"],
			["🥂", "clinking glasses"],
			["🍽️", "fork and knife with plate"]
		]
	},
	{
		id: "activity",
		label: "Activities",
		entries: [
			["⚽", "soccer ball"],
			["🏀", "basketball"],
			["🏐", "volleyball"],
			["🎾", "tennis"],
			["🏓", "ping pong"],
			["🏆", "trophy"],
			["🥇", "first place medal"],
			["🎯", "bullseye"],
			["🎮", "video game"],
			["🎲", "game die"],
			["🎨", "artist palette"],
			["🎤", "microphone"],
			["🎧", "headphone"],
			["🎸", "guitar"],
			["🎬", "clapper board"],
			["🎉", "party popper"],
			["🎊", "confetti ball"],
			["🎁", "wrapped gift"]
		]
	},
	{
		id: "travel",
		label: "Travel & Places",
		entries: [
			["🚗", "automobile"],
			["🚕", "taxi"],
			["🚌", "bus"],
			["🚚", "delivery truck"],
			["🚛", "articulated lorry"],
			["⛽", "fuel pump"],
			["🚲", "bicycle"],
			["🛵", "motor scooter"],
			["✈️", "airplane"],
			["🚀", "rocket"],
			["🚢", "ship"],
			["🏠", "house"],
			["🏢", "office building"],
			["🏭", "factory"],
			["🏥", "hospital"],
			["🏫", "school"],
			["🗺️", "world map"],
			["📍", "round pushpin"]
		]
	},
	{
		id: "objects",
		label: "Objects",
		entries: [
			["💡", "light bulb"],
			["📌", "pushpin"],
			["📎", "paperclip"],
			["📝", "memo"],
			["📄", "page facing up"],
			["📁", "file folder"],
			["📅", "calendar"],
			["⏰", "alarm clock"],
			["⌛", "hourglass done"],
			["💻", "laptop"],
			["🖥️", "desktop computer"],
			["📱", "mobile phone"],
			["☎️", "telephone"],
			["📧", "e-mail"],
			["📦", "package"],
			["🔒", "locked"],
			["🔑", "key"],
			["🛠️", "hammer and wrench"],
			["🔧", "wrench"],
			["📊", "bar chart"],
			["📈", "chart increasing"],
			["📉", "chart decreasing"],
			["💰", "money bag"],
			["🧾", "receipt"]
		]
	},
	{
		id: "symbols",
		label: "Symbols",
		entries: [
			["✅", "check mark button"],
			["✔️", "check mark"],
			["❌", "cross mark"],
			["⚠️", "warning"],
			["❗", "exclamation mark"],
			["❓", "question mark"],
			["💯", "hundred points"],
			["🔴", "red circle"],
			["🟠", "orange circle"],
			["🟡", "yellow circle"],
			["🟢", "green circle"],
			["🔵", "blue circle"],
			["⬆️", "up arrow"],
			["⬇️", "down arrow"],
			["➡️", "right arrow"],
			["⬅️", "left arrow"],
			["🔁", "repeat button"],
			["🆕", "new button"],
			["🆗", "ok button"],
			["🔔", "bell"],
			["💬", "speech balloon"],
			["❤️", "red heart"],
			["💙", "blue heart"],
			["💚", "green heart"]
		]
	}
];
function Mn({ disabled: e, label: n, choose: r }) {
	let [o, s] = (0, p.useState)(!1), [c, l] = (0, p.useState)(""), [u, d] = (0, p.useState)(jn[0].id), [f, m] = (0, p.useState)(null), h = (0, p.useRef)(null), g = (0, p.useRef)(null);
	(0, p.useEffect)(() => {
		if (!o) return;
		g.current?.focus({ preventScroll: !0 });
		let e = (e) => {
			h.current?.contains(e.target) || s(!1);
		}, t = (e) => {
			e.key === "Escape" && (e.stopPropagation(), s(!1));
		};
		return document.addEventListener("pointerdown", e, !0), document.addEventListener("keydown", t, !0), () => {
			document.removeEventListener("pointerdown", e, !0), document.removeEventListener("keydown", t, !0);
		};
	}, [o]);
	let _ = c.trim().toLowerCase(), v = (0, p.useMemo)(() => _ ? [{
		id: "search",
		label: "Search results",
		entries: jn.flatMap((e) => e.entries).filter(([, e], t, n) => e.includes(_) && n.findIndex(([, t]) => t === e) === t)
	}] : jn.filter((e) => e.id === u), [_, u]);
	return /* @__PURE__ */ a("div", {
		className: "bu-reply-emoji",
		ref: h,
		children: [/* @__PURE__ */ a("button", {
			type: "button",
			className: "bu-secondary bu-emoji-trigger",
			disabled: e,
			"aria-expanded": o,
			"aria-haspopup": "dialog",
			title: "Emoji",
			onMouseDown: (e) => e.preventDefault(),
			onClick: () => {
				s((e) => !e), l("");
			},
			children: [/* @__PURE__ */ i(be, {
				size: 16,
				"aria-hidden": "true"
			}), /* @__PURE__ */ i("span", {
				className: "bu-tool-label",
				children: "Emoji"
			})]
		}), o && /* @__PURE__ */ a("div", {
			className: "bu-emoji-panel",
			"data-aps-dark-skip": "",
			role: "dialog",
			"aria-label": n,
			children: [
				/* @__PURE__ */ i("div", {
					className: "bu-emoji-tabs",
					role: "tablist",
					"aria-label": "Emoji categories",
					children: jn.map((e) => /* @__PURE__ */ i("button", {
						type: "button",
						role: "tab",
						"aria-selected": !_ && u === e.id,
						title: e.label,
						onMouseDown: (e) => e.preventDefault(),
						onClick: () => {
							d(e.id), l("");
						},
						children: e.entries[0][0]
					}, e.id))
				}),
				/* @__PURE__ */ a("label", {
					className: "bu-emoji-search",
					children: [/* @__PURE__ */ i(wt, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ i("input", {
						ref: g,
						type: "text",
						role: "searchbox",
						placeholder: "Search",
						"aria-label": "Search emojis",
						value: c,
						maxLength: 40,
						onChange: (e) => l(e.target.value)
					})]
				}),
				/* @__PURE__ */ i("div", {
					className: "bu-emoji-body",
					children: v.map((t) => /* @__PURE__ */ a("section", {
						"aria-label": t.label,
						children: [/* @__PURE__ */ i("h4", { children: t.label }), t.entries.length ? /* @__PURE__ */ i("div", {
							className: "bu-emoji-grid",
							children: t.entries.map(([n, a]) => /* @__PURE__ */ i("button", {
								type: "button",
								"aria-label": a,
								disabled: e,
								onMouseEnter: () => m([n, a]),
								onFocus: () => m([n, a]),
								onMouseDown: (e) => e.preventDefault(),
								onClick: () => {
									r(n), s(!1);
								},
								children: n
							}, t.id + n + a))
						}) : /* @__PURE__ */ i("p", {
							className: "bu-emoji-none",
							children: "No emojis match this search."
						})]
					}, t.id))
				}),
				/* @__PURE__ */ i("div", {
					className: "bu-emoji-preview",
					"aria-hidden": "true",
					children: f ? /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("span", { children: f[0] }), f[1].replace(/^./, (e) => e.toUpperCase())] }) : null
				})
			]
		})]
	});
}
var Nn = "2.119.2", Pn = 3e4;
3 * Pn, 2 * Pn, `${Nn}`;
var Fn = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split(""), In = " 	\n\r=".split("");
(() => {
	let e = Array(128);
	for (let t = 0; t < e.length; t += 1) e[t] = -1;
	for (let t = 0; t < In.length; t += 1) e[In[t].charCodeAt(0)] = -2;
	for (let t = 0; t < Fn.length; t += 1) e[Fn[t].charCodeAt(0)] = t;
	return e;
})();
var Ln = () => typeof window < "u" && typeof document < "u", Rn = {
	tested: !1,
	writable: !1
};
globalThis && (() => {
	if (!Ln()) return !1;
	try {
		if (typeof globalThis.localStorage != "object") return !1;
	} catch {
		return !1;
	}
	if (Rn.tested) return Rn.writable;
	let e = `lswt-${Math.random()}${Math.random()}`;
	try {
		globalThis.localStorage.setItem(e, e), globalThis.localStorage.removeItem(e), Rn.tested = !0, Rn.writable = !0;
	} catch {
		Rn.tested = !0, Rn.writable = !1;
	}
	return Rn.writable;
})() && globalThis.localStorage && globalThis.localStorage.getItem("supabase.gotrue-js.locks.debug");
function zn() {
	if (typeof globalThis != "object") try {
		Object.defineProperty(Object.prototype, "__magic__", {
			get: function() {
				return this;
			},
			configurable: !0
		}), __magic__.globalThis = __magic__, delete Object.prototype.__magic__;
	} catch {
		typeof self < "u" && (self.globalThis = self);
	}
}
new class {
	createNewAbortSignal() {
		if (this.controller) {
			let e = /* @__PURE__ */ Error("Cancelling existing WebAuthn API call for new one");
			e.name = "AbortError", this.controller.abort(e);
		}
		let e = new AbortController();
		return this.controller = e, e.signal;
	}
	cancelCeremony() {
		if (this.controller) {
			let e = /* @__PURE__ */ Error("Manually cancelling existing WebAuthn API call");
			e.name = "AbortError", this.controller.abort(e), this.controller = void 0;
		}
	}
}(), zn();
var Bn = "00000000-0000-4000-8000-000000000001";
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var Vn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function Hn(e) {
	return typeof e == "string" && Vn.test(e);
}
// frontend/apps/ProjectLeads/registration.js
var Un = Object.freeze({
	id: "project-leads",
	moduleId: "project-leads",
	name: "Project Leads Pre-Design Engineering",
	route: "#/project-leads",
	ownerWorkspaceId: Bn,
	label: "Project Leads Pre-Design Engineering",
	routeKind: "auxiliary",
	moduleKey: null,
	boardId: null,
	navigationOrder: 190,
	roles: Object.freeze([
		"admin",
		"sales_estimator",
		"engineer",
		"viewer"
	]),
	defaultRole: "viewer"
}), Wn = "daily-department-activity", Gn = Object.freeze({
	id: Wn,
	moduleKey: null,
	name: "WorkTracer Portal",
	label: "WorkTracer Portal",
	routeKind: "auxiliary",
	route: "#/" + Wn,
	navigationOrder: 160,
	boardId: null,
	ownerWorkspaceId: Bn
}), Kn = "#/employee-evaluation";
Object.freeze([
	[
		"directory",
		"Employee Directory",
		"tab-directory"
	],
	[
		"configuration",
		"Configuration",
		"tab-configuration"
	],
	[
		"analytics",
		"HR Analytics",
		"analytics-tab"
	],
	[
		"gm",
		"GM",
		"gm"
	],
	[
		"supervisor",
		"Supervisor",
		"supervisor"
	]
].map(Object.freeze));
// frontend/chatroom-route.js
var qn = "#/chatroom", Jn = [
	"not_started",
	"in_progress",
	"blocked",
	"done"
], Yn = Object.freeze([
	{
		key: "fueltrans",
		name: "FuelTrans Standalone",
		description: "Fuel transfer dispatch and delivery references",
		recordType: "FuelTrans transaction",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Transaction Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Fuel Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Volume Liters",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Dispatch Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Client Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Driver identity", "Client commercial terms"]
	},
	{
		key: "tools",
		name: "Tool Traceability",
		description: "Tool custody, stock and movement references",
		recordType: "Tool",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Tool Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Inventory Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Quantity",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Tool Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Site Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Custodian identity", "Exact tool location"]
	},
	{
		key: "toolbox",
		name: "Toolbox Issues",
		description: "Toolbox incident and resolution records",
		recordType: "Toolbox issue",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Issue Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Reported Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Priority",
				type: "text",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Resolution Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Project Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Injury details", "Reporter identity"]
	},
	{
		key: "frt",
		name: "Fund Released Tracker",
		description: "Funding request and release lifecycle",
		recordType: "Funding request",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Release Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Request Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Release Stage",
				type: "text",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Approval Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Project Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Amounts", "Banking details"]
	},
	{
		key: "fueltrack",
		name: "FuelTrack+ v3",
		description: "Fuel operations and reconciliation records",
		recordType: "Fuel event",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Fuel Event Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Event Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Quantity Liters",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Reconcile Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Pump Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Attendant identity", "Client fuel account"]
	},
	{
		key: "tradelink",
		name: "TradeLink",
		description: "Trading, sourcing and procurement references",
		recordType: "Trade request",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Trade Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Trade Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Request Stage",
				type: "text",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Trade Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Partner Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Negotiated prices", "Partner personal data"]
	},
	{
		key: "timetracker",
		name: "TimeTracker Attendance",
		description: "Attendance summaries under restricted domain authorization",
		recordType: "Attendance summary",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Attendance Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Attendance Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Hours Total",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Attendance Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Shift Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: [
			"Employee name and ID",
			"Clock-in/out timestamps",
			"GPS coordinates and location",
			"Attendance history"
		]
	},
	{
		key: "orders",
		name: "Order Intake",
		description: "Order entry and fulfillment references",
		recordType: "Order",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Order Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Order Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Units",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Order Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Dispatch Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Customer personal data", "Payment terms"]
	},
	{
		key: "evaluation",
		name: "Employee Evaluation",
		description: "Evaluation workflow reference and review periods",
		recordType: "Evaluation",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Evaluation Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Review Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Review Phase",
				type: "text",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Approval Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Period Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: [
			"Employee performance details",
			"Scores",
			"Reviewer comments"
		]
	},
	{
		key: "charter",
		name: "Charter Navigator",
		description: "Charter assignment and operations reference",
		recordType: "Charter",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Charter Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Charter Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Duration Days",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Charter Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Vessel Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Crew identities", "Commercial contract terms"]
	},
	{
		key: "aims",
		name: "APS AIMS",
		description: "Inspection and audit management references",
		recordType: "Inspection",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Inspection Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Inspection Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Finding Count",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Audit Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Site Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Confidential findings", "Personnel evidence"]
	},
	{
		key: "materials",
		name: "Material Request Hub",
		description: "Materials request and inventory movement references",
		recordType: "Material request",
		fields: [
			{
				key: "source_record_id",
				name: "Source Record ID",
				type: "text",
				role: "lineage"
			},
			{
				key: "source_revision",
				name: "Source Revision",
				type: "number",
				role: "lineage"
			},
			{
				key: "sync_state",
				name: "Sync State",
				type: "status",
				role: "lineage"
			},
			{
				key: "domain_ref",
				name: "Request Ref",
				type: "text",
				role: "domain"
			},
			{
				key: "business_date",
				name: "Request Date",
				type: "date",
				role: "domain"
			},
			{
				key: "metric",
				name: "Quantity",
				type: "number",
				role: "domain"
			},
			{
				key: "business_status",
				name: "Approval Status",
				type: "status",
				role: "domain"
			},
			{
				key: "related_ref",
				name: "Stock Ref",
				type: "text",
				role: "domain"
			}
		],
		restricted: ["Requester identity", "Cost and supplier contract"]
	}
]);
Object.freeze(Jn);
// frontend/workspace-application-ownership.js
var Xn = Object.freeze({
	fueltrans: "b520cefe-6abb-446a-abec-ae5589329a99",
	tools: "47df2cdc-503a-4a22-a35c-06f72be5c56b",
	toolbox: "e761b849-f144-4ad2-a418-af9e68b5cc58",
	frt: "f36da8fe-8d9d-4629-9938-12533cb3ca39",
	fueltrack: "7af78b3f-67bf-4600-9aa1-9006d19d486e",
	tradelink: "264ca40d-6e4a-4e4f-97e6-3bd77c97cd88",
	timetracker: "46bf4ee7-368a-4c35-842c-8593ea1f6ac3",
	orders: "d045708b-6e36-4f0a-92fc-f0b8baf93de3",
	evaluation: "d1593528-36a6-4644-82f9-58873d3c136b",
	charter: "8219a2a9-be85-479e-af0c-e4a399495f58",
	aims: "991d8263-fc7d-49f0-9207-387edd51d299",
	materials: "617c4c0f-e343-4b3b-8456-50d47dcbaf99"
}), Zn = Object.freeze({
	fueltrans: {
		label: "FuelTrans Support Portal",
		kind: "native",
		route: "#/fueltrans",
		order: 80
	},
	tools: {
		label: "Tool Traceability",
		kind: "native",
		route: "#/tool-traceability",
		order: 90
	},
	toolbox: {
		label: "Toolbox Issues",
		kind: "board",
		route: "#/boards/:boardId",
		order: 100
	},
	frt: {
		label: "Fund Tracker",
		kind: "native",
		route: "#/fund-tracker",
		order: 30
	},
	fueltrack: {
		label: "FuelTrack+",
		kind: "native",
		route: "#/fueltrack",
		order: 40
	},
	tradelink: {
		label: "TradeLink",
		kind: "native",
		route: "#/tradelink",
		order: 50
	},
	timetracker: {
		label: "TimeTracker",
		kind: "native",
		route: "#/time-tracker",
		order: 20
	},
	orders: {
		label: "Order Intake",
		kind: "native",
		route: "#/order-intake",
		order: 110
	},
	evaluation: {
		label: "Employee Evaluation",
		kind: "native",
		route: Kn,
		order: 120
	},
	charter: {
		label: "Charter Navigator",
		kind: "board",
		route: "#/boards/:boardId",
		order: 130
	},
	aims: {
		label: "APS AIMS",
		kind: "board",
		route: "#/boards/:boardId",
		order: 140
	},
	materials: {
		label: "Material Sourcing",
		kind: "native",
		route: "#/material-sourcing",
		order: 150
	}
}), Qn = Object.freeze(Yn.map((e) => {
	let t = Zn[e.key], n = Xn[e.key];
	if (!t || !Hn(n)) throw Error(`Workspace application ownership is incomplete for ${e.key}.`);
	return Object.freeze({
		id: e.key,
		moduleKey: e.key,
		name: e.name,
		label: t.label,
		routeKind: t.kind,
		route: t.route,
		navigationOrder: t.order,
		boardId: n,
		ownerWorkspaceId: Bn
	});
})), $n = Object.freeze([
	Gn,
	Un,
	Object.freeze({
		id: "inventory",
		moduleKey: null,
		name: "WASS/PSTI Inventory",
		label: "WASS/PSTI Inventory",
		routeKind: "auxiliary",
		route: "#/inventory",
		navigationOrder: 180,
		boardId: null,
		ownerWorkspaceId: Bn
	}),
	Object.freeze({
		id: "intracom",
		moduleKey: null,
		name: "IntraCom Portal",
		label: "IntraCom Portal",
		routeKind: "auxiliary",
		route: "#/intracom",
		navigationOrder: 170,
		boardId: null,
		ownerWorkspaceId: Bn
	}),
	Object.freeze({
		id: "paseo-de-lomboy",
		moduleKey: null,
		name: "Paseo de Lomboy",
		label: "Paseo de Lomboy",
		routeKind: "auxiliary",
		route: "#/paseo",
		navigationOrder: 60,
		boardId: null,
		ownerWorkspaceId: Bn
	}),
	Object.freeze({
		id: "chatroom",
		moduleKey: null,
		name: "Chatroom",
		label: "Chatroom",
		routeKind: "auxiliary",
		route: qn,
		navigationOrder: 75,
		boardId: null,
		ownerWorkspaceId: Bn
	})
]), er = Object.freeze([...Qn, ...$n].sort((e, t) => e.navigationOrder - t.navigationOrder));
Object.freeze([
	"fm1-ticketing",
	"paseo-de-lomboy",
	"chatroom",
	"daily-department-activity",
	"intracom",
	"inventory"
]), new Map(er.map((e) => [e.id, e])), Object.freeze({
	"time-tracker": Object.freeze({
		boardId: Xn.timetracker,
		workspaceId: Bn,
		name: "TimeTracker Attendance",
		marker: "[APSYNTRA:MODULE:timetracker:v1]"
	}),
	"fund-released-tracker": Object.freeze({
		boardId: Xn.frt,
		workspaceId: Bn,
		name: "Fund Released Tracker",
		marker: "[APSYNTRA:MODULE:frt:v1]"
	}),
	"fueltrack-plus": Object.freeze({
		boardId: Xn.fueltrack,
		workspaceId: Bn,
		name: "FuelTrack+ v3",
		marker: "[APSYNTRA:MODULE:fueltrack:v1]"
	}),
	tradelink: Object.freeze({
		boardId: Xn.tradelink,
		workspaceId: Bn,
		name: "TradeLink",
		marker: "[APSYNTRA:MODULE:tradelink:v1]"
	})
}), Object.freeze({
	"time-tracker": "time-tracker",
	"fund-tracker": "fund-released-tracker",
	fueltrack: "fueltrack-plus",
	tradelink: "tradelink"
});
// frontend/board/collaboration/board-update-scheduling.js
function tr(e) {
	let t = typeof e == "number" ? e : Date.parse(e);
	if (!Number.isFinite(t)) throw Error("Invalid schedule time.");
	return new Date(t + 288e5).toISOString().slice(0, 16);
}
function nr(e, t = Date.now()) {
	if (typeof e != "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e)) throw Error("Choose a Manila date and time.");
	let n = Date.parse(e + ":00+08:00");
	if (!Number.isFinite(n) || tr(n) !== e || n <= t) throw Error("Choose a valid future Manila time.");
	return new Date(n).toISOString();
}
// frontend/board/collaboration/ui/BoardUpdateSchedule.tsx
var rr = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), ir = (e) => rr.format(new Date(e)) + " PHT", ar = () => tr(Date.now() + 36e5), or = (e) => e !== "reminder", sr = (e) => e === "reply" ? "reply" : "update";
function cr({ kind: e, disabled: t, build: n, callbacks: r, onReceipt: o, onLock: s }) {
	let [c, l] = (0, p.useState)(!1), [u, d] = (0, p.useState)(ar), [f, m] = (0, p.useState)(""), [h, g] = (0, p.useState)(!1), [_, v] = (0, p.useState)(!1), y = (0, p.useRef)(null), b = (0, p.useRef)(!1), x = (0, p.useRef)(!0);
	(0, p.useEffect)(() => (x.current = !0, () => {
		x.current = !1;
	}), []);
	let S = () => x.current && r.current();
	async function C() {
		if (!b.current && r.current()) {
			if (m(""), !y.current) try {
				y.current = n(crypto.randomUUID(), nr(u));
			} catch (e) {
				m(e instanceof Error ? e.message : "Choose a future Manila time.");
				return;
			}
			b.current = !0, g(!0), s?.(!0);
			try {
				let t = await r.change("create", y.current);
				if (!S()) return;
				y.current = null, v(!1), s?.(!1), l(!1), o?.(t), m(e === "reply" ? "Reply scheduled." : e === "post" ? "Update scheduled." : "Reminder scheduled.");
			} catch (e) {
				if (!S()) return;
				let t = e.status;
				t && t >= 400 && t < 500 && t !== 408 ? (y.current = null, v(!1), s?.(!1), m("Schedule not saved. Check access, the future date, or an existing reminder.")) : (v(!0), m("Schedule not confirmed. Retry the same request to avoid duplicates."));
			} finally {
				b.current = !1, S() && g(!1);
			}
		}
	}
	return /* @__PURE__ */ a("div", {
		className: "bu-schedule-create",
		children: [
			/* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				"aria-label": or(e) ? "Schedule " + sr(e) : "Remind me",
				"aria-expanded": c,
				disabled: t || h,
				onClick: () => {
					l((e) => !e), !c && !_ && (d(ar()), m(""));
				},
				title: or(e) ? "Schedule " + sr(e) : "Remind me",
				children: [or(e) ? /* @__PURE__ */ i(ee, { size: 17 }) : /* @__PURE__ */ i(H, { size: 17 }), /* @__PURE__ */ a("span", {
					className: "bu-tool-label",
					children: [" ", or(e) ? "Schedule" : "Remind me"]
				})]
			}),
			c && /* @__PURE__ */ a("div", {
				role: "group",
				className: "bu-schedule-form",
				"aria-label": or(e) ? "Schedule " + sr(e) : "Set update reminder",
				onKeyDown: (e) => {
					e.key === "Enter" && e.target instanceof HTMLInputElement && (e.preventDefault(), e.stopPropagation(), C());
				},
				children: [/* @__PURE__ */ a("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ i("input", {
					type: "datetime-local",
					value: u,
					onChange: (e) => d(e.target.value),
					disabled: h || _,
					required: !0
				})] }), /* @__PURE__ */ a("div", {
					className: "bu-schedule-actions",
					children: [/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						disabled: h || _,
						onClick: () => {
							y.current = null, l(!1), m("");
						},
						children: "Cancel"
					}), /* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-primary",
						disabled: h,
						onClick: () => void C(),
						children: h ? "Saving…" : _ ? "Retry same schedule" : or(e) ? "Schedule " + sr(e) : "Set reminder"
					})]
				})]
			}),
			f && /* @__PURE__ */ i("p", {
				role: "status",
				className: "bu-feedback",
				children: f
			})
		]
	});
}
function lr({ callbacks: e, openUpdate: n, refreshKey: r = 0 }) {
	let [o, s] = (0, p.useState)([]), [c, l] = (0, p.useState)(!1), [u, d] = (0, p.useState)(!0), [f, m] = (0, p.useState)(""), [h, g] = (0, p.useState)(0), [_, v] = (0, p.useState)(null), [y, b] = (0, p.useState)(""), [x, S] = (0, p.useState)(""), [C, w] = (0, p.useState)(!1), T = (0, p.useRef)(!1), E = (0, p.useRef)(!0), D = (0, p.useRef)(null), [O, k] = (0, p.useState)(!1), [A, j] = (0, p.useState)(null), [M, N] = (0, p.useState)(!1), [P, F] = (0, p.useState)(null), [I, L] = (0, p.useState)(""), [R, z] = (0, p.useState)(!1), [B, V] = (0, p.useState)([]), [U, W] = (0, p.useState)([]), G = (0, p.useRef)(B), K = (0, p.useRef)(U), q = (0, p.useRef)(null);
	G.current = B, K.current = U;
	let J = (0, p.useRef)(null);
	function Y(t) {
		if (T.current || O || !e.selectAttachments) return [];
		try {
			let n = e.selectAttachments(t), r = [...K.current, ...n];
			if (G.current.length + r.length > 20) throw Error("Choose up to 20 files.");
			return K.current = r, W(r), n;
		} catch (e) {
			return m(e instanceof Error ? e.message : "File selection failed."), [];
		}
	}
	(0, p.useEffect)(() => {
		if (!_ || !M || !e.loadRichEditor) return;
		let t = !0;
		z(!0), e.prepareRichStyle?.();
		let n = P?.document ?? _.richContent?.document ?? {
			type: "doc",
			content: (x ?? "").split("\n").map((e) => ({
				type: "paragraph",
				...e ? { content: [{
					type: "text",
					text: e
				}] } : {}
			}))
		};
		return e.loadRichEditor().then((r) => {
			t && E.current && e.current() && q.current && (J.current = r.mountBoardUpdateRichEditor(q.current, {
				initialDocument: n,
				disabled: T.current,
				replyMode: _.kind === "reply",
				resolveInlineImage: (t) => xn(K.current, t) ?? bn(G.current, t, (t) => e.preview(_, t)),
				onInsertImages: e.selectAttachments ? (e) => Y(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				onChange: (n, r) => {
					t && E.current && e.current() && (F(n), L(r));
				}
			}), z(!1));
		}).catch(() => {
			t && (z(!1), L("Formatting editor could not load. Original schedule retained."));
		}), () => {
			t = !1, J.current?.dispose(), J.current = null;
		};
	}, [
		_?.id,
		M,
		e.loadRichEditor
	]), (0, p.useEffect)(() => J.current?.setDisabled(C || O), [C, O]), (0, p.useEffect)(() => (E.current = !0, () => {
		E.current = !1;
	}), []), (0, p.useEffect)(() => {
		let t = !0;
		return d(!0), m(""), e.list().then((n) => {
			t && e.current() && (s(n.items), l(n.hasMore), n.items.some((e) => e.attachments?.length) && e.prepareRichStyle?.());
		}).catch(() => {
			t && e.current() && m("Schedules could not be loaded. Retry.");
		}).finally(() => {
			t && e.current() && d(!1);
		}), () => {
			t = !1;
		};
	}, [
		e,
		h,
		r
	]);
	async function te() {
		if (!T.current && e.current() && c && o.length) {
			T.current = !0, w(!0), m("");
			try {
				let t = await e.list(o.at(-1));
				if (!E.current || !e.current()) return;
				if (t.items.some((e) => o.some((t) => t.id === e.id))) throw Error("Overlapping page.");
				s((e) => [...e, ...t.items]), l(t.hasMore);
			} catch {
				E.current && e.current() && m("Earlier schedules could not be loaded. Retry.");
			} finally {
				T.current = !1, E.current && e.current() && w(!1);
			}
		}
	}
	let ne = (t) => {
		v(t), b(tr(t.dueAt)), S(t.body ?? ""), m(""), D.current = null, k(!1), N(!!t.richContent && !!e.loadRichEditor), F(t.richContent ? _n(t.richContent.document) : null), L(""), G.current = t.attachments ?? [], K.current = [], V(G.current), W([]);
	};
	async function re(t, n) {
		if (T.current || !e.current()) return;
		let r = n;
		if (D.current) t = D.current.action, r = D.current.request;
		else if (t === "edit") try {
			if (M && (I || R)) throw Error("Complete the rich editor before saving.");
			let e = B.length + U.length, t = or(n.kind) ? (M ? P?.plainText ?? "" : x.trim()) || (e ? "Attached files (" + e + ")" : "") : null, i = M && P ? {
				version: 1,
				document: P.document
			} : t === n.body && !M ? n.richContent : null;
			if (r = {
				...n,
				dueAt: nr(y),
				body: t,
				richContent: i,
				...n.attachments !== void 0 || U.length ? {
					attachments: [...B],
					selectedFiles: [...U]
				} : {}
			}, or(n.kind) && !t) throw Error("Enter an update or attach a file.");
			if (t && Array.from(t).length > 46e3) throw Error("Update must contain at most 46,000 characters.");
		} catch (e) {
			m(e instanceof Error ? e.message : "Invalid schedule.");
			return;
		}
		D.current = {
			action: t,
			request: r
		}, T.current = !0, w(!0), m("");
		try {
			let n = await e.change(t, r);
			if (!E.current || !e.current()) return;
			s((e) => e.map((e) => e.id === n.id ? n : e)), t === "edit" && g((e) => e + 1), v(null), D.current = null, k(!1), m(n.cleanupWarning ? "Schedule saved; unused private attachments could not be cleaned up." : t === "edit" ? "Schedule updated." : "Schedule cancelled.");
		} catch (t) {
			if (E.current && e.current()) {
				let e = t.status;
				e && e >= 400 && e < 500 && e !== 408 ? (D.current = null, k(!1), m("Schedule changed or access was denied. Refresh before retrying.")) : (k(!0), m("Action not confirmed. Retry the same request."));
			}
		} finally {
			T.current = !1, E.current && e.current() && w(!1);
		}
	}
	async function X(t) {
		if (!T.current && e.current() && e.publish) {
			T.current = !0, w(!0), m(""), j(t);
			try {
				let n = await e.publish(t);
				if (!E.current || !e.current()) return;
				s((e) => e.map((e) => e.id === n.id ? n : e)), j(null), k(!1), m(n.status === "delivered" ? "Update posted." : n.status === "failed" ? "Delivery failed. Edit the schedule before retrying." : "Delivery not completed. Schedule retained; retry or edit.");
			} catch (t) {
				if (E.current && e.current()) {
					let e = t.status;
					e && e >= 400 && e < 500 && e !== 408 ? (j(null), k(!1), m("Schedule changed or is busy. Refresh before retrying.")) : (k(!0), m("Publication not confirmed. Retry the same request."));
				}
			} finally {
				T.current = !1, E.current && e.current() && w(!1);
			}
		}
	}
	return /* @__PURE__ */ a("section", {
		className: "bu-schedule-list",
		"aria-label": "Scheduled updates and reminders",
		children: [
			/* @__PURE__ */ a("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ i("h3", { children: "Scheduled updates & reminders" }), /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Refresh schedules",
					disabled: C || O || u,
					onClick: () => g((e) => e + 1),
					children: /* @__PURE__ */ i(bt, { size: 17 })
				})]
			}),
			u ? /* @__PURE__ */ i("p", {
				role: "status",
				children: "Loading signed schedules…"
			}) : o.length ? /* @__PURE__ */ i("ul", { children: o.map((r) => /* @__PURE__ */ a("li", { children: [
				/* @__PURE__ */ a("div", {
					className: "bu-schedule-row",
					children: [
						/* @__PURE__ */ i("span", { children: or(r.kind) ? /* @__PURE__ */ i(ee, { size: 18 }) : /* @__PURE__ */ i(H, { size: 18 }) }),
						/* @__PURE__ */ a("div", { children: [
							/* @__PURE__ */ i("strong", { children: r.kind === "reply" ? "Scheduled reply" : r.kind === "post" ? "Scheduled update" : "Update reminder" }),
							/* @__PURE__ */ a("small", { children: [
								r.boardName,
								" · ",
								r.itemTitle
							] }),
							/* @__PURE__ */ i("time", { children: ir(r.dueAt) })
						] }),
						/* @__PURE__ */ i("span", {
							className: "bu-schedule-status",
							"data-status": r.status,
							children: r.status
						})
					]
				}),
				r.body && (r.richContent ? /* @__PURE__ */ i(En, {
					body: r.body,
					document: r.richContent.document,
					resolveImage: (t) => bn(r.attachments, t, e.preview ? (t) => e.preview(r, t) : void 0)
				}) : /* @__PURE__ */ i("p", { children: r.body })),
				!!r.attachments?.length && e.download && r.status !== "cancelled" && /* @__PURE__ */ i(An, {
					files: r.attachments,
					onDownload: (t) => e.download(r, t)
				}),
				r.failure && /* @__PURE__ */ i("p", {
					role: "status",
					children: r.failure
				}),
				r.cleanupWarning && e.cleanup && /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-secondary",
					disabled: C || O,
					onClick: () => void e.cleanup(r).then((e) => {
						e ? s((e) => e.map((e) => e.id === r.id ? {
							...e,
							cleanupWarning: !1
						} : e)) : m("Private cleanup still pending.");
					}),
					children: "Retry attachment cleanup"
				}),
				r.status === "delivered" && n && (r.postedUpdateId || r.targetUpdateId) && /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => n(r.boardId, r.itemId, r.postedUpdateId || r.targetUpdateId),
					children: r.kind === "reply" ? "Open reply thread" : "Open update"
				}),
				(r.status === "pending" || r.status === "failed") && _?.id !== r.id && /* @__PURE__ */ a("div", {
					className: "bu-schedule-actions",
					children: [
						r.kind === "post" && r.status === "pending" && e.publish && /* @__PURE__ */ i("button", {
							type: "button",
							className: "bu-secondary",
							disabled: C || O && A?.id !== r.id,
							onClick: () => void X(A ?? r),
							children: A?.id === r.id && O ? "Retry Post update" : "Post update"
						}),
						/* @__PURE__ */ i("button", {
							type: "button",
							className: "bu-secondary",
							disabled: C || O,
							onClick: () => ne(r),
							children: "Edit schedule"
						}),
						/* @__PURE__ */ i("button", {
							type: "button",
							className: "bu-secondary",
							disabled: C || O,
							onClick: () => {
								ne(r), re("cancel", r);
							},
							children: "Cancel schedule"
						})
					]
				}),
				_?.id === r.id && /* @__PURE__ */ a("form", {
					"aria-label": "Edit scheduled action",
					className: "bu-schedule-form",
					onSubmit: (e) => {
						e.preventDefault(), re("edit", r);
					},
					children: [
						/* @__PURE__ */ a("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ i("input", {
							type: "datetime-local",
							value: y,
							onChange: (e) => b(e.target.value),
							disabled: C || O,
							required: !0
						})] }),
						or(r.kind) && /* @__PURE__ */ a(t, { children: [
							M ? /* @__PURE__ */ a(t, { children: [
								R && /* @__PURE__ */ i("p", {
									role: "status",
									children: "Loading formatting editor…"
								}),
								/* @__PURE__ */ i("div", { ref: q }),
								I && /* @__PURE__ */ i("p", {
									role: "alert",
									children: I
								})
							] }) : /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ a("label", { children: [r.kind === "reply" ? "Scheduled reply" : "Scheduled update", /* @__PURE__ */ i("textarea", {
								value: x,
								readOnly: C || O,
								onChange: (e) => S(e.target.value),
								maxLength: 92e3
							})] }), e.loadRichEditor && /* @__PURE__ */ i("button", {
								className: "bu-secondary",
								type: "button",
								disabled: C || O,
								onClick: () => {
									F(x.trim() ? _n({
										type: "doc",
										content: x.split("\n").map((e) => ({
											type: "paragraph",
											...e ? { content: [{
												type: "text",
												text: e
											}] } : {}
										}))
									}) : null), N(!0);
								},
								children: r.kind === "reply" ? "Format scheduled reply" : "Format scheduled update"
							})] }),
							!!B.length && /* @__PURE__ */ i("ul", {
								className: "bu-attachment-list",
								"aria-label": "Existing scheduled attachments",
								children: B.map((e) => /* @__PURE__ */ a("li", { children: [/* @__PURE__ */ i("span", { children: e.fileName }), /* @__PURE__ */ i("button", {
									type: "button",
									className: "bu-icon",
									"aria-label": "Remove " + e.fileName,
									disabled: C || O,
									onClick: () => {
										vn(P?.document).includes(e.id) ? m("Remove the inline image from the editor first.") : V((t) => t.filter((t) => t.id !== e.id));
									},
									children: /* @__PURE__ */ i(Ht, { size: 16 })
								})] }, e.id))
							}),
							e.mediaEnabled && /* @__PURE__ */ i(kn, {
								files: U,
								busy: C || O,
								onChoose: Y,
								onRemove: (e) => {
									vn(P?.document).includes(e) ? m("Remove the inline image from the editor first.") : W((t) => t.filter((t) => t.id !== e));
								}
							})
						] }),
						/* @__PURE__ */ a("div", {
							className: "bu-schedule-actions",
							children: [/* @__PURE__ */ a("button", {
								type: "button",
								className: "bu-secondary",
								disabled: C || O,
								onClick: () => v(null),
								children: [/* @__PURE__ */ i(Ht, { size: 16 }), " Close"]
							}), /* @__PURE__ */ i("button", {
								type: "submit",
								className: "bu-primary",
								disabled: C,
								children: C ? "Saving…" : O ? "Retry same action" : "Save schedule"
							})]
						})
					]
				})
			] }, r.id)) }) : /* @__PURE__ */ i("p", {
				className: "bu-view-only",
				children: "No scheduled updates or reminders."
			}),
			c && /* @__PURE__ */ i("button", {
				type: "button",
				className: "bu-secondary",
				disabled: C || O || u,
				onClick: () => void te(),
				children: "Load earlier schedules"
			}),
			f && /* @__PURE__ */ i("p", {
				className: "bu-feedback",
				role: "status",
				children: f
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateMentions.tsx
function ur({ people: e }) {
	return e?.length ? /* @__PURE__ */ i("div", {
		className: "bu-mention-labels",
		"aria-label": "Mentioned people",
		children: e.map((e) => /* @__PURE__ */ a("span", { children: ["@", e.label] }, (e.kind ?? "person") + e.id))
	}) : null;
}
function dr({ people: e, onChange: n, find: r, disabled: o, trigger: s = 0 }) {
	let [c, l] = (0, p.useState)(!1), [u, d] = (0, p.useState)(""), [f, m] = (0, p.useState)([]), [h, g] = (0, p.useState)(!1), [_, v] = (0, p.useState)(!1), y = (0, p.useRef)(null), b = (0, p.useRef)(s), x = (0, p.useRef)(0);
	return (0, p.useEffect)(() => {
		b.current !== s && !o && (b.current = s, l(!0), d(""));
	}, [s, o]), (0, p.useEffect)(() => {
		c && y.current?.focus();
	}, [c]), (0, p.useEffect)(() => {
		if (!c || o) return;
		let e = ++x.current;
		g(!0), v(!1);
		let t = setTimeout(() => void r(u).then((t) => {
			x.current === e && (m(t), g(!1));
		}).catch(() => {
			x.current === e && (v(!0), m([]), g(!1));
		}), 180);
		return () => {
			clearTimeout(t), x.current++;
		};
	}, [
		c,
		u,
		o,
		r
	]), /* @__PURE__ */ a("div", {
		className: "bu-mentions",
		children: [
			/* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				title: "Mention",
				"aria-expanded": c,
				disabled: o,
				onClick: () => {
					l((e) => !e), d("");
				},
				children: [/* @__PURE__ */ i(R, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ i("span", {
					className: "bu-tool-label",
					children: "Mention"
				})]
			}),
			!!e.length && /* @__PURE__ */ i("div", {
				className: "bu-mention-labels",
				"aria-label": "Selected mentions",
				children: e.map((t) => /* @__PURE__ */ a("span", { children: [
					"@",
					t.label,
					/* @__PURE__ */ i("button", {
						type: "button",
						"aria-label": "Remove mention " + t.label,
						disabled: o,
						onClick: () => n(e.filter((e) => e.id !== t.id || e.kind !== t.kind)),
						children: /* @__PURE__ */ i(Ht, {
							size: 14,
							"aria-hidden": "true"
						})
					})
				] }, (t.kind ?? "person") + t.id))
			}),
			c && !o && /* @__PURE__ */ a("div", {
				className: "bu-mention-picker",
				role: "group",
				"aria-label": "Mention people",
				children: [
					/* @__PURE__ */ a("label", { children: [/* @__PURE__ */ i(wt, {
						size: 16,
						"aria-hidden": "true"
					}), /* @__PURE__ */ i("input", {
						ref: y,
						type: "search",
						placeholder: "Search people",
						"aria-label": "Search people",
						value: u,
						maxLength: 100,
						onChange: (e) => d(e.target.value)
					})] }),
					h ? /* @__PURE__ */ i("p", {
						role: "status",
						children: "Finding people…"
					}) : _ ? /* @__PURE__ */ i("p", {
						role: "status",
						children: "People could not be loaded. Close and retry."
					}) : f.length === 0 ? /* @__PURE__ */ i("p", { children: "No one matches this search." }) : /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("h4", {
						className: "bu-mention-heading",
						children: "People"
					}), /* @__PURE__ */ i("ul", { children: f.map((t) => /* @__PURE__ */ i("li", { children: /* @__PURE__ */ a("button", {
						type: "button",
						disabled: e.some((e) => e.id === t.id && e.kind === t.kind) || e.length >= 50,
						onClick: () => {
							n([...e, t]), d(""), l(!1);
						},
						children: [
							"@",
							t.label,
							t.kind === "team" ? " (team)" : ""
						]
					}) }, (t.kind ?? "person") + t.id)) })] }),
					/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => l(!1),
						children: "Close mentions"
					})
				]
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateSocial.tsx
var fr = [
	{
		key: "like",
		label: "Like",
		icon: Pt
	},
	{
		key: "love",
		label: "Love",
		icon: Pe
	},
	{
		key: "celebrate",
		label: "Celebrate",
		icon: ot
	},
	{
		key: "support",
		label: "Support",
		icon: Ae
	},
	{
		key: "insightful",
		label: "Insightful",
		icon: He
	},
	{
		key: "eyes",
		label: "Eyes",
		icon: ye
	}
], pr = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function mr({ row: e, download: n, preview: r, current: o }) {
	let [s, c] = (0, p.useState)(null), [l, u] = (0, p.useState)(""), [d, f] = (0, p.useState)(!1), m = (0, p.useRef)(null), h = (0, p.useRef)(!0);
	(0, p.useEffect)(() => (h.current = !0, () => {
		h.current = !1, m.current && URL.revokeObjectURL(m.current);
	}), []);
	async function g(e) {
		if (r && !d && o()) {
			f(!0), u("");
			try {
				let t = await r(e);
				if (!h.current || !o()) return;
				m.current && URL.revokeObjectURL(m.current);
				let n = URL.createObjectURL(new Blob([t], { type: e.mimeType }));
				m.current = n, c({
					id: e.id,
					url: n
				});
			} catch {
				h.current && o() && u("Image could not be verified. Retry or download the file.");
			} finally {
				h.current && o() && f(!1);
			}
		}
	}
	return /* @__PURE__ */ a(t, { children: [
		e.richContent ? /* @__PURE__ */ i(En, {
			document: e.richContent.document,
			body: e.body,
			resolveImage: (t) => bn(e.attachments, t, r)
		}) : /* @__PURE__ */ i("p", { children: e.body }),
		/* @__PURE__ */ i(ur, { people: e.teams?.map((e) => ({
			...e,
			kind: "team"
		})) }),
		/* @__PURE__ */ i(ur, { people: e.mentions }),
		!!e.attachments?.length && /* @__PURE__ */ a(t, { children: [
			/* @__PURE__ */ i(An, {
				files: e.attachments,
				onDownload: n
			}),
			r && e.attachments.filter((t) => [
				"image/png",
				"image/jpeg",
				"image/webp",
				"image/gif"
			].includes(t.mimeType) && !vn(e.richContent?.document).some((e) => t.storagePath.endsWith("-" + e))).map((e) => /* @__PURE__ */ i("div", {
				className: "bu-reply-image",
				children: s?.id === e.id ? /* @__PURE__ */ i("img", {
					src: s.url,
					alt: e.fileName,
					onError: () => {
						u("This image could not be displayed."), c(null);
					}
				}) : /* @__PURE__ */ a("button", {
					className: "bu-secondary",
					type: "button",
					disabled: d,
					onClick: () => void g(e),
					children: ["Preview ", e.fileName]
				})
			}, e.id)),
			l && /* @__PURE__ */ i("p", {
				role: "status",
				children: l
			})
		] })
	] });
}
function hr({ id: e, summary: n, callbacks: r, canPost: o, authorNames: s, actorId: c, current: l, onSummary: u, focusReply: d, loadRichEditor: f, downloadAttachment: m, scheduling: h, boardId: g, itemId: _ }) {
	let [v, y] = (0, p.useState)(!!d), [b, x] = (0, p.useState)(!1), [S, C] = (0, p.useState)(null), [w, T] = (0, p.useState)([]), [E, D] = (0, p.useState)(0), [O, k] = (0, p.useState)(""), [A, j] = (0, p.useState)(""), [M, N] = (0, p.useState)(!1), [P, F] = (0, p.useState)(!1), [I, L] = (0, p.useState)(!1), [R, z] = (0, p.useState)(!1), [B, V] = (0, p.useState)(!1), [H, U] = (0, p.useState)(!1), [W, G] = (0, p.useState)(null), [K, q] = (0, p.useState)(""), [ee, J] = (0, p.useState)(!1), [Y, te] = (0, p.useState)([]), [ne, re] = (0, p.useState)(void 0), [X, ie] = (0, p.useState)(!1), ae = (0, p.useRef)(Y);
	ae.current = Y;
	let [oe, se] = (0, p.useState)(null), [ce, le] = (0, p.useState)(""), ue = (0, p.useRef)(null), de = (0, p.useRef)(null), fe = (0, p.useRef)(void 0), pe = (0, p.useRef)(!1), me = (0, p.useRef)(!1), he = (0, p.useRef)(!1), ge = (0, p.useRef)(!1), _e = (0, p.useRef)(null), ve = (0, p.useRef)(!0);
	(0, p.useEffect)(() => (ve.current = !0, () => {
		ve.current = !1;
	}), []);
	let Z = () => ve.current && l(), xe = S?.richRepliesEnabled === !0 && !!r.richReply, Q = P || R || B, Se = (0, p.useRef)(Q);
	Se.current = Q;
	let Ce = (H ? !!W && !K && !ee : !!O.trim() && Array.from(O.trim()).length <= 46e3) || !K && !ee && !O.trim() && Y.length > 0;
	(0, p.useEffect)(() => {
		if (!v || !H || !o) return;
		let e = !0;
		return J(!0), f().then((t) => {
			e && Z() && ue.current && (de.current = t.mountBoardUpdateRichEditor(ue.current, {
				initialDocument: fe.current,
				disabled: Q,
				autoFocus: !0,
				replyMode: !0,
				onInsertImages: xe ? (e) => we(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => xn(ae.current, e),
				onMentionTrigger: r.mentionDirectory ? () => D((e) => e + 1) : void 0,
				onChange: (t, n) => {
					e && Z() && (G(t), q(n), (t || !n) && k(t?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					le(""), se(() => e);
				}
			}), J(!1));
		}).catch(() => {
			e && Z() && (J(!1), U(!1), j("Formatting could not be loaded. Your text is retained."));
		}), () => {
			e = !1, de.current?.dispose(), de.current = null;
		};
	}, [
		v,
		H,
		o,
		f
	]), (0, p.useEffect)(() => de.current?.setDisabled(Q || !o), [Q, o]), (0, p.useEffect)(() => () => {
		pe.current && _e.current && !me.current && r.cleanupAttachments?.(_e.current).catch(() => {});
	}, []);
	function we(e) {
		if (!xe || Se.current || !r.selectAttachments) return [];
		try {
			let t = r.selectAttachments(e), n = [...ae.current, ...t];
			if (n.length > 20) throw Error("Choose up to 20 files.");
			return ae.current = n, te(n), t;
		} catch (e) {
			return j(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	function $() {
		let e = O.split("\n").map((e) => ({
			type: "paragraph",
			...e ? { content: [{
				type: "text",
				text: e
			}] } : {}
		}));
		if (fe.current = {
			type: "doc",
			content: e
		}, O.trim()) try {
			G(_n(fe.current));
		} catch (e) {
			q(e instanceof Error ? e.message : "Invalid reply.");
		}
		U(!0);
	}
	async function Te(t = !1) {
		if (!(he.current || me.current)) {
			he.current = !0, N(!0), j("");
			try {
				let n = await r.loadThread(e, t ? S?.replies.at(-1) : void 0);
				if (!Z()) return;
				if (t && S) {
					let e = new Set(S.replies.map((e) => e.id));
					if (n.replies.some((t) => e.has(t.id))) throw Error("Overlapping reply page");
					C({
						...n,
						replies: [...S.replies, ...n.replies]
					});
				} else C(n);
				u(n.social, "reply");
			} catch {
				Z() && j("Replies could not be loaded. Try again.");
			} finally {
				he.current = !1, Z() && N(!1);
			}
		}
	}
	async function Ee(t) {
		if (o && l() && !ge.current) {
			ge.current = !0, L(!0), j("");
			try {
				let n = await r.react(e, t);
				Z() && (u(n, "reaction"), x(!1));
			} catch {
				Z() && j("Reaction not confirmed. Try the same selection again.");
			} finally {
				ge.current = !1, Z() && L(!1);
			}
		}
	}
	async function De(t) {
		if (t.preventDefault(), t.stopPropagation(), o && l() && !me.current && !he.current && !B && Ce) {
			me.current = !0, F(!0), j(""), _e.current ||= crypto.randomUUID();
			try {
				let t = w.filter((e) => e.kind !== "team").map((e) => e.id), n = w.filter((e) => e.kind === "team").map((e) => e.id), i;
				if (xe && (H || Y.length || n.length) ? (pe.current = Y.length > 0, i = await r.richReply(e, _e.current, O, H ? W : null, Y, t, n, (e, t) => {
					Z() && re({
						done: e,
						total: t
					});
				})) : i = await r.reply(e, _e.current, O, t), !Z()) return;
				S && !S.hasMore ? C({
					...S,
					replies: [...S.replies.filter((e) => e.id !== i.reply.id), i.reply],
					social: i.social
				}) : C(null), u(i.social, "reply"), k(""), T([]), te([]), G(null), U(!1), re(void 0), se(null), _e.current = null, pe.current = !1, z(!1), j("Reply posted.");
			} catch {
				Z() && (z(!0), j("Reply not confirmed. Retry the same reply; your draft is retained."));
			} finally {
				me.current = !1, Z() && F(!1);
			}
		}
	}
	return /* @__PURE__ */ a("div", {
		className: "bu-social",
		children: [
			/* @__PURE__ */ a("div", {
				className: "bu-social-bar",
				children: [
					o && /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ a("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": n.myReaction === "like" ? "Remove like" : "Like update",
						"aria-pressed": n.myReaction === "like",
						disabled: I,
						onClick: () => void Ee(n.myReaction === "like" ? null : "like"),
						children: [
							/* @__PURE__ */ i(Pt, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Like",
							n.reactions.like ? " " + n.reactions.like : ""
						]
					}), /* @__PURE__ */ i("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": "Choose reaction",
						"aria-expanded": b,
						disabled: I,
						onClick: () => x((e) => !e),
						children: /* @__PURE__ */ i(be, {
							size: 18,
							"aria-hidden": "true"
						})
					})] }),
					/* @__PURE__ */ a("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-expanded": v,
						"aria-label": v ? "Hide replies" : "Show replies",
						disabled: B,
						onClick: () => {
							v && W && (fe.current = W.document), y(!v), !v && !S && Te();
						},
						children: [
							/* @__PURE__ */ i(Xe, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Reply",
							n.replyCount > 0 && /* @__PURE__ */ i("span", {
								className: "bu-reply-count",
								children: n.replyCount
							})
						]
					}),
					/* @__PURE__ */ a("span", {
						className: "bu-seen",
						title: n.seenByMe ? "You have seen this update" : "Read receipts from signed viewers",
						children: [
							/* @__PURE__ */ i(ye, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Seen by ",
							n.seenCount
						]
					})
				]
			}),
			b && o && /* @__PURE__ */ i("div", {
				className: "bu-reaction-picker",
				role: "group",
				"aria-label": "Choose an update reaction",
				children: fr.map(({ key: e, label: t, icon: r }) => /* @__PURE__ */ a("button", {
					className: "bu-secondary bu-social-action",
					type: "button",
					"aria-pressed": n.myReaction === e,
					disabled: I,
					onClick: () => void Ee(n.myReaction === e ? null : e),
					children: [/* @__PURE__ */ i(r, {
						size: 18,
						"aria-hidden": "true"
					}), t]
				}, e))
			}),
			fr.some((e) => n.reactions[e.key]) && /* @__PURE__ */ i("div", {
				className: "bu-reaction-summary",
				"aria-label": "Update reactions",
				children: fr.filter((e) => n.reactions[e.key]).map(({ key: e, label: t, icon: r }) => /* @__PURE__ */ a("span", {
					title: t,
					children: [/* @__PURE__ */ i(r, {
						size: 14,
						"aria-hidden": "true"
					}), n.reactions[e]]
				}, e))
			}),
			v && /* @__PURE__ */ a("section", {
				"aria-label": "Update replies",
				className: "bu-thread",
				children: [
					d && !S?.replies.some((e) => e.id === d.id) && /* @__PURE__ */ a("div", {
						className: "bu-mention-focus",
						children: [/* @__PURE__ */ i("strong", { children: "Mentioned reply" }), /* @__PURE__ */ i(mr, {
							row: d,
							download: m,
							preview: r.previewAttachment,
							current: l
						})]
					}),
					M && !S && /* @__PURE__ */ i("p", {
						role: "status",
						children: "Loading replies…"
					}),
					S && /* @__PURE__ */ i("ol", {
						className: "bu-reply-list",
						children: S.replies.map((e) => /* @__PURE__ */ a("li", { children: [/* @__PURE__ */ a("div", { children: [
							/* @__PURE__ */ i("span", {
								className: "bu-reply-avatar",
								"aria-hidden": "true",
								children: (s[e.authorId] || (e.authorId === c ? "You" : "Board member")).split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
							}),
							/* @__PURE__ */ i("strong", { children: s[e.authorId] || (e.authorId === c ? "You" : "Board member") }),
							/* @__PURE__ */ i("time", {
								dateTime: e.createdAt,
								children: pr.format(new Date(e.createdAt))
							})
						] }), /* @__PURE__ */ i(mr, {
							row: e,
							download: m,
							preview: r.previewAttachment,
							current: l
						})] }, e.id))
					}),
					S && !S.replies.length && /* @__PURE__ */ i("p", {
						className: "bu-view-only",
						children: "No replies yet."
					}),
					S?.hasMore && /* @__PURE__ */ i("button", {
						className: "bu-secondary",
						type: "button",
						disabled: M || P,
						onClick: () => void Te(!0),
						children: "Load more replies"
					}),
					!S && !M && /* @__PURE__ */ i("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => void Te(),
						children: "Load replies"
					}),
					o && /* @__PURE__ */ a("form", {
						className: "bu-reply-composer",
						onSubmit: De,
						onPaste: (e) => {
							let t = Array.from(e.clipboardData.files);
							!e.defaultPrevented && !H && xe && t.length && (e.preventDefault(), we(t));
						},
						children: [
							H ? /* @__PURE__ */ i("div", {
								ref: ue,
								className: "bu-reply-rich-host"
							}) : /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("label", {
								className: "bu-sr",
								htmlFor: "bu-reply-" + e,
								children: "Write a reply"
							}), /* @__PURE__ */ i("textarea", {
								id: "bu-reply-" + e,
								placeholder: "Write a reply…",
								value: O,
								readOnly: Q,
								maxLength: 92e3,
								onChange: (e) => {
									let t = e.target.value;
									r.mentionDirectory && /(^|\s)@$/.test(t) && !O.endsWith("@") ? (k(t.slice(0, -1)), D((e) => e + 1)) : k(t);
								}
							})] }),
							xe && !H && /* @__PURE__ */ a("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ a("button", {
										className: "bu-secondary",
										type: "button",
										disabled: Q,
										onClick: $,
										children: [/* @__PURE__ */ i(Rt, { size: 16 }), " Format reply"]
									}),
									/* @__PURE__ */ a("button", {
										className: "bu-secondary",
										type: "button",
										"aria-expanded": X,
										disabled: Q,
										onClick: () => ie((e) => !e),
										children: [/* @__PURE__ */ i(be, { size: 16 }), " Emoji"]
									}),
									X && /* @__PURE__ */ i("div", {
										role: "group",
										"aria-label": "Reply emojis",
										children: [
											"😀",
											"👍",
											"❤️",
											"🎉",
											"🙏",
											"✅",
											"😊",
											"👀"
										].map((e) => /* @__PURE__ */ i("button", {
											className: "bu-secondary",
											type: "button",
											disabled: Q,
											onClick: () => {
												k((t) => t + e), ie(!1);
											},
											children: e
										}, e))
									})
								]
							}),
							oe && /* @__PURE__ */ a("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ i("input", {
										"aria-label": "Reply link URL",
										value: ce,
										onChange: (e) => le(e.target.value),
										disabled: Q
									}),
									/* @__PURE__ */ i("button", {
										className: "bu-secondary",
										type: "button",
										disabled: Q,
										onClick: () => {
											oe(ce) ? se(null) : j("Enter a valid link.");
										},
										children: "Add link"
									}),
									/* @__PURE__ */ i("button", {
										className: "bu-secondary",
										type: "button",
										onClick: () => se(null),
										children: "Cancel link"
									})
								]
							}),
							xe && /* @__PURE__ */ i(kn, {
								files: Y,
								busy: Q,
								progress: ne,
								onChoose: we,
								onRemove: (e) => {
									vn(W?.document).includes(e) ? j("Remove the inline image in the editor before removing the file.") : te((t) => t.filter((t) => t.id !== e));
								}
							}),
							K && /* @__PURE__ */ i("p", {
								role: "status",
								children: K
							}),
							r.mentionDirectory && /* @__PURE__ */ i(dr, {
								people: w,
								onChange: T,
								find: xe && r.teamDirectory ? r.teamDirectory : r.mentionDirectory,
								disabled: Q,
								trigger: E
							}),
							S?.scheduledRepliesEnabled && h && g && _ && /* @__PURE__ */ i(cr, {
								kind: "reply",
								callbacks: h,
								disabled: P || R || M || !Ce && !B,
								onLock: V,
								build: (t, n) => {
									if (!Ce) throw Error("Enter a valid reply or attach a file.");
									return {
										id: t,
										dueAt: n,
										boardId: g,
										itemId: _,
										kind: "reply",
										targetUpdateId: e,
										body: H && W ? W.plainText : O.trim() || "Attached files (" + Y.length + ")",
										richContent: H && W ? {
											version: 1,
											document: W.document
										} : null,
										recipients: w.filter((e) => e.kind !== "team").map((e) => e.id),
										teamIds: w.filter((e) => e.kind === "team").map((e) => e.id),
										selectedFiles: [...Y]
									};
								},
								onReceipt: () => {
									pe.current && _e.current && r.cleanupAttachments?.(_e.current).catch(() => {}), k(""), T([]), te([]), ae.current = [], G(null), U(!1), q(""), re(void 0), se(null), _e.current = null, pe.current = !1, z(!1), j("");
								}
							}),
							/* @__PURE__ */ a("button", {
								className: "bu-primary",
								type: "submit",
								disabled: P || B || M || !Ce,
								children: [/* @__PURE__ */ i(Et, {
									size: 15,
									"aria-hidden": "true"
								}), P ? "Posting…" : R ? "Retry same reply" : "Reply"]
							})
						]
					})
				]
			}),
			A && /* @__PURE__ */ i("p", {
				className: "bu-feedback",
				role: "status",
				children: A
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateManagement.tsx
function gr({ entry: e, callbacks: n, current: r, canEdit: o, locked: s, loadRichEditor: c, resolveImage: l, onReceipt: u, children: d }) {
	let f = e.management, [m, h] = (0, p.useState)(!1), [g, _] = (0, p.useState)(null), [v, y] = (0, p.useState)(e.body), [b, x] = (0, p.useState)(null), [S, C] = (0, p.useState)(!1), [w, T] = (0, p.useState)(""), [E, D] = (0, p.useState)(!1), [O, k] = (0, p.useState)(""), [A, j] = (0, p.useState)(""), [M, N] = (0, p.useState)(null), [P, F] = (0, p.useState)(""), I = (0, p.useRef)(null), L = (0, p.useRef)(null), R = (0, p.useRef)(null), z = (0, p.useRef)(null), B = (0, p.useRef)(!1), V = (0, p.useRef)(!0), H = (0, p.useRef)(e), U = () => V.current && r();
	(0, p.useEffect)(() => (V.current = !0, () => {
		V.current = !1;
	}), []), (0, p.useEffect)(() => {
		if (!m) return;
		let e = (e) => {
			I.current?.contains(e.target) || h(!1);
		};
		return document.addEventListener("pointerdown", e), () => document.removeEventListener("pointerdown", e);
	}, [m]), (0, p.useEffect)(() => {
		if (g !== "edit" || !H.current.richContent) return;
		let e = !0;
		return C(!0), c().then((t) => {
			e && U() && z.current && (R.current = t.mountBoardUpdateRichEditor(z.current, {
				initialDocument: H.current.richContent.document,
				disabled: B.current,
				resolveInlineImage: l,
				onChange: (t, n) => {
					e && U() && (x(t), T(n));
				},
				onRequestLink: (e) => {
					N(() => e), F("");
				}
			}), C(!1));
		}).catch(() => {
			e && U() && (T("The formatting editor could not load. Your original update is unchanged."), C(!1));
		}), () => {
			e = !1, R.current?.dispose(), R.current = null;
		};
	}, [g, c]), (0, p.useEffect)(() => R.current?.setDisabled(E || s || !o), [
		E,
		s,
		o
	]);
	function G() {
		H.current = e, y(e.body), T(""), N(null), x(e.richContent ? _n(e.richContent.document) : null), h(!1), _("edit"), k("");
	}
	function K() {
		B.current || (_(null), N(null), k(""), L.current?.focus());
	}
	async function q(t, i = {}) {
		if (!(B.current || s || !r() || t !== "bookmark" && !o)) {
			B.current = !0, D(!0), h(!1), k("");
			try {
				let r = await n.manage(t === "edit" ? H.current : e, t, i);
				if (!U()) return;
				_(null), N(null), k(t === "edit" ? "Update saved." : t === "delete" ? "Update deleted." : t === "pin" ? i.desired ? "Update pinned." : "Update unpinned." : i.desired ? "Update bookmarked." : "Bookmark removed."), u(r, t);
			} catch (e) {
				U() && k(e?.code === "40001" ? "This update changed. Your draft is retained; reopen the item to review the latest version." : "Change not confirmed. Retry the same action; your draft is retained.");
			} finally {
				B.current = !1, U() && D(!1);
			}
		}
	}
	async function ee() {
		let t = n.link(e.id);
		h(!1), j(""), k("");
		try {
			await navigator.clipboard.writeText(t), U() && k("Update link copied.");
		} catch {
			U() && (j(t), k("Select and copy the link below."));
		}
	}
	let J = H.current.richContent ? b?.plainText ?? "" : v.trim(), Y = !!J && Array.from(J).length <= 46e3 && !w && !S;
	return /* @__PURE__ */ a(t, { children: [
		/* @__PURE__ */ a("div", {
			className: "bu-management",
			ref: I,
			onKeyDown: (e) => {
				e.key === "Escape" && (m || g) && !E && (e.stopPropagation(), e.preventDefault(), m ? (h(!1), L.current?.focus()) : K());
			},
			children: [
				/* @__PURE__ */ a("div", {
					className: "bu-management-meta",
					children: [f.pinned && /* @__PURE__ */ a("span", {
						title: "Pinned update",
						children: [/* @__PURE__ */ i(mt, {
							size: 15,
							"aria-hidden": "true"
						}), " Pinned"]
					}), f.bookmarked && /* @__PURE__ */ i("span", {
						title: "Bookmarked by you",
						children: /* @__PURE__ */ i(W, {
							size: 15,
							"aria-hidden": "true"
						})
					})]
				}),
				/* @__PURE__ */ i("button", {
					ref: L,
					type: "button",
					className: "bu-icon bu-management-trigger",
					"aria-label": "Update actions",
					"aria-expanded": m,
					disabled: E || s,
					onClick: () => h((e) => !e),
					children: /* @__PURE__ */ i(he, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				m && /* @__PURE__ */ a("div", {
					className: "bu-management-menu",
					role: "group",
					"aria-label": "Update actions",
					children: [
						f.canEdit && o && /* @__PURE__ */ a("button", {
							type: "button",
							onClick: G,
							children: [/* @__PURE__ */ i(ut, {
								size: 16,
								"aria-hidden": "true"
							}), " Edit update"]
						}),
						f.canPin && o && /* @__PURE__ */ a("button", {
							type: "button",
							onClick: () => void q("pin", { desired: !f.pinned }),
							children: [f.pinned ? /* @__PURE__ */ i(ft, {
								size: 16,
								"aria-hidden": "true"
							}) : /* @__PURE__ */ i(mt, {
								size: 16,
								"aria-hidden": "true"
							}), f.pinned ? "Unpin update" : "Pin update"]
						}),
						/* @__PURE__ */ a("button", {
							type: "button",
							onClick: () => void q("bookmark", { desired: !f.bookmarked }),
							children: [/* @__PURE__ */ i(W, {
								size: 16,
								"aria-hidden": "true"
							}), f.bookmarked ? "Remove bookmark" : "Bookmark update"]
						}),
						/* @__PURE__ */ a("button", {
							type: "button",
							onClick: () => void ee(),
							children: [/* @__PURE__ */ i(We, {
								size: 16,
								"aria-hidden": "true"
							}), " Copy update link"]
						}),
						f.canDelete && o && /* @__PURE__ */ a("button", {
							type: "button",
							className: "bu-management-danger",
							onClick: () => {
								h(!1), k(""), _("delete");
							},
							children: [/* @__PURE__ */ i(It, {
								size: 16,
								"aria-hidden": "true"
							}), " Delete update"]
						})
					]
				})
			]
		}),
		g === "edit" ? /* @__PURE__ */ a("form", {
			className: "bu-edit-form",
			"aria-label": "Edit update",
			onSubmit: (e) => {
				e.preventDefault(), e.stopPropagation(), Y && q("edit", {
					body: J,
					draft: H.current.richContent ? b : null
				});
			},
			children: [
				H.current.richContent ? /* @__PURE__ */ a(t, { children: [
					S && /* @__PURE__ */ i("p", {
						role: "status",
						children: "Loading formatting editor…"
					}),
					/* @__PURE__ */ i("div", { ref: z }),
					w && /* @__PURE__ */ i("p", {
						role: "alert",
						children: w
					}),
					M && /* @__PURE__ */ a("div", {
						className: "bu-rich-link",
						children: [
							/* @__PURE__ */ a("label", { children: ["Link address ", /* @__PURE__ */ i("input", {
								type: "url",
								value: P,
								onChange: (e) => F(e.target.value)
							})] }),
							/* @__PURE__ */ i("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => {
									M(P.trim()) ? N(null) : k("Enter a valid link.");
								},
								children: "Apply link"
							}),
							/* @__PURE__ */ i("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => N(null),
								children: "Cancel link"
							})
						]
					})
				] }) : /* @__PURE__ */ i("textarea", {
					"aria-label": "Edit update text",
					value: v,
					onChange: (e) => y(e.target.value),
					readOnly: E || s,
					maxLength: Zt * 2,
					autoFocus: !0
				}),
				/* @__PURE__ */ i("p", {
					className: "bu-view-only",
					children: "Existing mentions, attachments and replies are preserved."
				}),
				/* @__PURE__ */ a("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						disabled: E,
						onClick: K,
						children: "Cancel"
					}), /* @__PURE__ */ i("button", {
						type: "submit",
						className: "bu-primary",
						disabled: !Y || E || s || !o,
						children: E ? "Saving…" : "Save update"
					})]
				})
			]
		}) : d,
		g === "delete" && /* @__PURE__ */ a("div", {
			className: "bu-delete-confirm",
			role: "group",
			"aria-label": "Confirm delete update",
			children: [
				/* @__PURE__ */ i("strong", { children: "Delete this update and its replies?" }),
				/* @__PURE__ */ i("p", { children: "Attached files remain on the Board item. This removes the discussion from Updates." }),
				/* @__PURE__ */ a("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						disabled: E,
						onClick: K,
						children: "Cancel"
					}), /* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary bu-management-danger",
						disabled: E || s || !o,
						onClick: () => void q("delete"),
						children: E ? "Deleting…" : "Delete permanently"
					})]
				})
			]
		}),
		A && /* @__PURE__ */ i("input", {
			className: "bu-copy-link",
			"aria-label": "Update link",
			readOnly: !0,
			value: A,
			onFocus: (e) => e.target.select()
		}),
		O && /* @__PURE__ */ i("p", {
			className: "bu-feedback",
			role: "status",
			children: O
		})
	] });
}
// frontend/board/collaboration/ui/BoardFileCommentComposer.tsx
function _r({ label: e, submitLabel: t, initialBody: n = "", initialDocument: r, locked: o, tools: s, allowFiles: c = !0, allowMentions: l = !0, submit: u, cancel: d, focusRef: f, children: m }) {
	let [h, g] = (0, p.useState)(n), [_, v] = (0, p.useState)(!!r && !!s), [y, b] = (0, p.useState)(null), [x, S] = (0, p.useState)(""), [C, w] = (0, p.useState)(!1), [T, E] = (0, p.useState)([]), [D, O] = (0, p.useState)([]), [k, A] = (0, p.useState)(0), [j, M] = (0, p.useState)(null), [N, P] = (0, p.useState)(""), F = (0, p.useRef)(null), I = (0, p.useRef)(null), L = (0, p.useRef)(r), R = (0, p.useRef)(o);
	R.current = o;
	let z = (0, p.useRef)(s);
	z.current = s, (0, p.useEffect)(() => {
		if (!_ || !z.current) return;
		let e = !0;
		return w(!0), z.current.prepareRichStyle(), z.current.loadRichEditor().then((n) => {
			e && F.current && (I.current = n.mountBoardUpdateRichEditor(F.current, {
				initialDocument: L.current,
				disabled: R.current,
				autoFocus: !0,
				textLimit: 5e3,
				replyMode: t === "Reply",
				onChange: (t, n) => {
					e && (b(t), S(n), t ? g(t.plainText) : n || g(""));
				},
				onMentionTrigger: l ? () => A((e) => e + 1) : void 0,
				onRequestLink: (e) => {
					P(""), M(() => e);
				}
			}), w(!1));
		}).catch(() => {
			e && (w(!1), v(!1), S("Formatting could not load. Your text is retained."));
		}), () => {
			e = !1;
			let t = I.current;
			I.current = null, queueMicrotask(() => t?.dispose());
		};
	}, [
		_,
		l,
		t
	]), (0, p.useEffect)(() => I.current?.setDisabled(o), [o]);
	let B = (e) => {
		if (s && !o) try {
			let t = [...T, ...s.selectAttachments(e)];
			if (t.length > 20) throw Error("Choose up to 20 files.");
			E(t), S("");
		} catch (e) {
			S(e instanceof Error ? e.message : "Files could not be selected.");
		}
	}, V = () => {
		L.current = {
			type: "doc",
			content: h.split("\n").map((e) => ({
				type: "paragraph",
				...e ? { content: [{
					type: "text",
					text: e
				}] } : {}
			}))
		}, S(""), v(!0);
	}, H = !C && (_ ? !!y && !x : !!h.trim() && Array.from(h.trim()).length <= 5e3 || !h.trim() && T.length > 0);
	return /* @__PURE__ */ a("div", {
		className: "bu-file-comment-composer",
		children: [
			_ ? /* @__PURE__ */ i("div", { ref: F }) : /* @__PURE__ */ i("textarea", {
				ref: f,
				"aria-label": e,
				placeholder: e + "…",
				value: h,
				maxLength: 5e3,
				disabled: o,
				onChange: (e) => g(e.target.value)
			}),
			C && /* @__PURE__ */ i("p", {
				role: "status",
				children: "Loading formatting…"
			}),
			x && /* @__PURE__ */ i("p", {
				role: "alert",
				children: x
			}),
			j && /* @__PURE__ */ a("div", { children: [
				/* @__PURE__ */ i("input", {
					"aria-label": "Link URL",
					value: N,
					onChange: (e) => P(e.target.value),
					disabled: o
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					disabled: o,
					onClick: () => {
						j(N) ? M(null) : S("Enter a valid link.");
					},
					children: "Apply link"
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					onClick: () => M(null),
					children: "Cancel link"
				})
			] }),
			s && l && /* @__PURE__ */ i(dr, {
				people: D,
				onChange: O,
				find: s.findMentions,
				disabled: o,
				trigger: k
			}),
			s && c && /* @__PURE__ */ i(kn, {
				files: T,
				busy: o,
				onChoose: B,
				onRemove: (e) => E((t) => t.filter((t) => t.id !== e)),
				inputLabel: "Choose file comment attachments",
				buttonLabel: "Add file"
			}),
			/* @__PURE__ */ a("div", {
				className: "bu-file-comment-compose-actions",
				children: [
					s && !_ && /* @__PURE__ */ a("button", {
						type: "button",
						className: "bu-secondary",
						"aria-label": "Format file comment",
						disabled: o,
						onClick: V,
						children: [/* @__PURE__ */ i(Rt, { size: 16 }), " Format"]
					}),
					!_ && /* @__PURE__ */ i(Mn, {
						label: t === "Reply" ? "Reply emojis" : "Update emojis",
						disabled: o,
						choose: (e) => g((t) => t + e)
					}),
					/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-primary",
						disabled: o || !H,
						onClick: () => u({
							body: _ && y ? y.plainText : h.trim(),
							...s ? {
								richContent: _ && y ? {
									version: 1,
									document: y.document
								} : null,
								mentions: D.map((e) => e.id),
								selected: T
							} : {}
						}),
						children: t
					}),
					d && /* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						disabled: o,
						onClick: d,
						children: "Cancel"
					}),
					m
				]
			})
		]
	});
}
// frontend/apps/Chatroom/ui/pdf-render-visibility.ts
function vr(e, t) {
	return t.aborted ? Promise.reject(/* @__PURE__ */ Error("Preview closed.")) : e.visibilityState === "visible" ? Promise.resolve() : new Promise((n, r) => {
		function i() {
			e.removeEventListener("visibilitychange", a), t.removeEventListener("abort", o);
		}
		function a() {
			e.visibilityState === "visible" && (i(), n());
		}
		function o() {
			i(), r(/* @__PURE__ */ Error("Preview closed."));
		}
		e.addEventListener("visibilitychange", a), t.addEventListener("abort", o, { once: !0 }), t.aborted ? o() : a();
	});
}
async function yr(e, t, n = document) {
	for (; !t.aborted;) {
		await vr(n, t);
		let r = new AbortController(), i = !1, a = () => r.abort(), o = () => {
			n.visibilityState !== "visible" && (i = !0, r.abort());
		};
		t.addEventListener("abort", a, { once: !0 }), n.addEventListener("visibilitychange", o);
		try {
			if (t.aborted && a(), o(), r.signal.aborted || await e(r.signal), t.aborted) throw Error("Preview closed.");
			if (!i) return;
		} catch (e) {
			if (t.aborted) throw Error("Preview closed.");
			if (!i) throw e;
		} finally {
			t.removeEventListener("abort", a), n.removeEventListener("visibilitychange", o);
		}
	}
	throw Error("Preview closed.");
}
// frontend/apps/Chatroom/ui/portable-pdf-preview.ts
var br = 20971520, xr = 24e6, Sr = 16384, Cr = 3e4;
function wr(e, t) {
	let n = () => {}, r = !1, i = new Promise((e, t) => {
		n = t;
	}), a = (e) => {
		r || (r = !0, n(e), t());
	}, o = () => a(/* @__PURE__ */ Error("Preview closed.")), s = setTimeout(() => a(/* @__PURE__ */ Error("PDF preview timed out. Download the original file.")), Cr);
	return e.addEventListener("abort", o, { once: !0 }), e.aborted && o(), {
		promise: i,
		stop: a,
		dispose() {
			clearTimeout(s), e.removeEventListener("abort", o);
		}
	};
}
async function Tr(e, t, n) {
	if (e.size < 1 || e.size > br) throw Error("PDF exceeds the local preview file limit.");
	if (t.aborted) throw Error("Preview closed.");
	let r = n ? new URL(n) : new URL("pdfjs/", new URL(".", "" + import.meta.url)), i = await import(
		/* @vite-ignore */
		new URL("pdf.mjs", r).href
), a = new Uint8Array(await e.arrayBuffer());
	if (t.aborted) throw Error("Preview closed.");
	let o = new Worker(new URL("pdf.worker.mjs", r), { type: "module" }), s = i.PDFWorker.create({ port: o }), c = i.getDocument({
		data: a,
		worker: s,
		cMapUrl: new URL("cmaps/", r).href,
		cMapPacked: !0,
		standardFontDataUrl: new URL("standard_fonts/", r).href,
		iccUrl: new URL("iccs/", r).href,
		disableFontFace: !0,
		useSystemFonts: !1,
		useWasm: !1,
		disableWorkerRendering: !0,
		enableXfa: !1,
		stopAtErrors: !0,
		maxImageSize: xr,
		canvasMaxAreaInBytes: xr * 4
	}), l = !1, u = () => {
		if (l) return;
		l = !0, t.removeEventListener("abort", u);
		let e = setTimeout(() => o.terminate(), 1e3);
		c.destroy().catch(() => {}).finally(() => {
			clearTimeout(e), s.destroy(), o.terminate();
		});
	}, d = wr(t, u);
	c.onPassword = () => d.stop(/* @__PURE__ */ Error("This PDF is password protected. Download the original file."));
	try {
		let e = await Promise.race([c.promise, d.promise]);
		if (t.aborted) throw Error("Preview closed.");
		return t.addEventListener("abort", u, { once: !0 }), {
			document: e,
			close: u
		};
	} catch (e) {
		throw u(), e;
	} finally {
		d.dispose();
	}
}
async function Er(e, t, n, r, i) {
	if (i.aborted) throw Error("Preview closed.");
	let a, o = wr(i, () => a?.cancel());
	try {
		let s = await Promise.race([e.document.getPage(t), o.promise]);
		if (i.aborted) throw Error("Preview closed.");
		let { width: c, height: l } = s.getViewport({ scale: 1 });
		if (!Number.isFinite(c) || !Number.isFinite(l) || c <= 0 || l <= 0) throw Error("Invalid PDF page dimensions.");
		let u = Math.min(n / 100 * 1.5, 16383 / c, 16383 / l, Math.sqrt((xr - Sr * 2) / (c * l))), d = s.getViewport({ scale: u });
		r.width = Math.max(1, Math.ceil(d.width)), r.height = Math.max(1, Math.ceil(d.height));
		let f = r.getContext("2d");
		if (!f) throw Error("PDF canvas unavailable.");
		a = s.render({
			canvas: r,
			canvasContext: f,
			viewport: d
		}), await Promise.race([a.promise, o.promise]);
	} finally {
		o.dispose();
	}
}
function Dr(e, t, n, r, i) {
	return i.aborted ? Promise.reject(/* @__PURE__ */ Error("Preview closed.")) : yr((i) => Er(e, t, n, r, i), i);
}
// frontend/board/collaboration/ui/BoardPdfViewer.tsx
function Or({ pdf: e, page: n, zoom: r, onReady: o }) {
	let s = (0, p.useRef)(null), [c, l] = (0, p.useState)("loading");
	return (0, p.useEffect)(() => {
		let t = s.current;
		if (!t) return;
		let i = new AbortController();
		return o(null), Dr(e, n, r, t, i.signal).then(() => {
			i.signal.aborted || (l("ready"), o({
				page: n,
				zoom: r
			}));
		}).catch(() => {
			i.signal.aborted || (l("failed"), o(null));
		}), () => i.abort();
	}, [
		e,
		n,
		r,
		o
	]), /* @__PURE__ */ a(t, { children: [c !== "ready" && /* @__PURE__ */ i("p", {
		role: "status",
		children: c === "failed" ? "Could not render this PDF page. Download the original file." : "Rendering PDF page…"
	}), /* @__PURE__ */ i("canvas", {
		ref: s,
		role: "img",
		"aria-label": "PDF page " + n + " of " + e.document.numPages,
		"data-rendered-page": c === "ready" ? n : void 0,
		hidden: c !== "ready"
	})] });
}
function kr({ blob: e, assetsBase: t, url: n, fileName: r, page: o, zoom: s, count: c, onCount: l, onPage: u, onZoom: d, onReady: f, onPoint: m, annotate: h, children: g }) {
	let [_, v] = (0, p.useState)(null), [y, b] = (0, p.useState)(""), [x, S] = (0, p.useState)(!1);
	return (0, p.useEffect)(() => {
		let n = new AbortController();
		return l(0), f(null), Tr(e, n.signal, t).then((e) => {
			n.signal.aborted ? e.close() : (v(e), l(e.document.numPages));
		}).catch((e) => {
			n.signal.aborted || b(e instanceof Error ? e.message : "Could not load PDF.");
		}), () => n.abort();
	}, [
		e,
		t,
		l,
		f
	]), /* @__PURE__ */ a("div", {
		className: "bu-pdf-viewer",
		children: [/* @__PURE__ */ a("div", {
			className: "bu-pdf-controls",
			role: "group",
			"aria-label": "PDF page and zoom controls",
			children: [
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Previous PDF page",
					disabled: o <= 1 || !c,
					onClick: () => u(Math.min(c, o - 1)),
					children: /* @__PURE__ */ i(ae, { size: 18 })
				}),
				/* @__PURE__ */ a("span", { children: [
					"Page ",
					c ? o : "–",
					" of ",
					c || "–"
				] }),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Next PDF page",
					disabled: !c || o >= c,
					onClick: () => u(o + 1),
					children: /* @__PURE__ */ i(se, { size: 18 })
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Zoom out PDF",
					disabled: !c || s <= 75,
					onClick: () => d(s - 25),
					children: /* @__PURE__ */ i(et, { size: 17 })
				}),
				/* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "Reset PDF zoom",
					onClick: () => d(100),
					children: [s, "%"]
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Zoom in PDF",
					disabled: !c || s >= 200,
					onClick: () => d(s + 25),
					children: /* @__PURE__ */ i(vt, { size: 17 })
				}),
				n && /* @__PURE__ */ i("a", {
					className: "bu-icon",
					href: n,
					download: r,
					"aria-label": "Download original PDF",
					children: /* @__PURE__ */ i(pe, { size: 18 })
				})
			]
		}), y ? /* @__PURE__ */ a("div", {
			className: "bu-pdf-error",
			role: "status",
			children: [
				/* @__PURE__ */ i(Ce, { size: 30 }),
				/* @__PURE__ */ i("p", { children: y }),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => S((e) => !e),
					children: x ? "Close original PDF preview" : "Open original PDF preview"
				}),
				x && n && /* @__PURE__ */ i("iframe", {
					src: n,
					title: "Original PDF preview",
					sandbox: ""
				})
			]
		}) : _ ? o >= 1 && o <= c ? /* @__PURE__ */ i("div", {
			className: "bu-pdf-page-scroll",
			children: /* @__PURE__ */ a("div", {
				className: "bu-pdf-page" + (h ? " bu-file-annotating" : ""),
				style: { width: s + "%" },
				onClick: m,
				children: [/* @__PURE__ */ i(Or, {
					pdf: _,
					page: o,
					zoom: s,
					onReady: f
				}, o + "-" + s), g]
			})
		}, o) : /* @__PURE__ */ i("p", {
			role: "status",
			children: "This annotation page is unavailable in the PDF."
		}) : /* @__PURE__ */ i("p", {
			role: "status",
			children: "Opening verified PDF…"
		})]
	});
}
// frontend/board/collaboration/ui/BoardFileComments.tsx
var Ar = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), jr = /* @__PURE__ */ new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
]), Mr = /* @__PURE__ */ new Set(["video/mp4", "video/webm"]), Nr = (e) => {
	let t = Math.floor(e / 1e3);
	return Math.floor(t / 60).toString().padStart(2, "0") + ":" + (t % 60).toString().padStart(2, "0");
};
function Pr({ file: e, url: n, text: r, pdfBlob: o, current: s, close: c, callbacks: l, canEdit: u, focusId: d }) {
	let [f, m] = (0, p.useState)(""), [h, g] = (0, p.useState)(1), [_, v] = (0, p.useState)(0), [y, b] = (0, p.useState)(100), [x, S] = (0, p.useState)(null), [C, w] = (0, p.useState)(0), [T, E] = (0, p.useState)(0), [D, O] = (0, p.useState)(!1), [k, A] = (0, p.useState)(null), [j, M] = (0, p.useState)(!0), [N, P] = (0, p.useState)(""), [F, I] = (0, p.useState)(!1), [L, R] = (0, p.useState)(null), [z, B] = (0, p.useState)(0), [V, H] = (0, p.useState)(null), [U, W] = (0, p.useState)(!1), [G, K] = (0, p.useState)(!0), [q, ee] = (0, p.useState)(null), [J, Y] = (0, p.useState)(null), [te, re] = (0, p.useState)(null), [X, ie] = (0, p.useState)(null), ae = (0, p.useRef)(null), oe = (0, p.useRef)(null), se = (0, p.useRef)(null), ce = (0, p.useRef)(null), ue = (0, p.useRef)(null), de = (0, p.useRef)(!0), fe = (0, p.useRef)(!1), pe = (0, p.useRef)(!1), me = (0, p.useRef)(s);
	me.current = s;
	let he = (0, p.useRef)(l);
	he.current = l;
	let ge = () => de.current && me.current(), ve = u && k?.canComment === !0 && !j && !F && !L, Z = j || F || !!L, be = k?.richEnabled ? l.tools : void 0, xe = jr.has(e.mimeType) && !!n, Q = Mr.has(e.mimeType) && !!n, Se = e.mimeType === "application/pdf", Ce = Se && !!l.pdfAssetBase && !!o && k?.pdfAnnotations === !0, we = Ce && x?.page === h && x?.zoom === y, $ = Q && k?.videoAnnotations === !0 && C > 0, Te = (k?.comments ?? []).filter((e) => e.parentId === null).slice().reverse(), Ee = !!k;
	async function De() {
		M(!0), P("");
		try {
			let t = await he.current.load(e.id);
			ge() && A(t);
		} catch {
			ge() && P("File comments could not be loaded. Retry.");
		} finally {
			ge() && M(!1);
		}
	}
	(0, p.useEffect)(() => {
		de.current = !0;
		let e = document.activeElement;
		return oe.current?.focus(), De(), () => {
			de.current = !1, e?.isConnected && e.focus();
		};
	}, [e.id]);
	function Oe(e) {
		let t = ce.current;
		t && C && (t.pause(), t.currentTime = Math.min(C, Math.max(0, e)) / 1e3, E(Math.min(C, Math.max(0, e))));
	}
	function ke(e) {
		ee(e);
		let t = k?.comments.find((t) => t.id === e);
		t?.timestampMs !== void 0 && Oe(t.timestampMs), t?.pageNumber !== void 0 && g(t.pageNumber), document.getElementById("bu-file-comment-" + e)?.scrollIntoView({ block: "nearest" });
	}
	(0, p.useEffect)(() => {
		d && k?.comments.some((e) => e.id === d && e.parentId === null) && ke(d);
	}, [
		d,
		k,
		C,
		_
	]);
	async function Ae(e) {
		if (e.updateId && l.link) try {
			await navigator.clipboard.writeText(l.link(e.updateId)), m(e.id);
		} catch {
			P("Could not copy the comment link.");
		}
	}
	async function je(t) {
		if (!fe.current && ge()) {
			fe.current = !0, I(!0), P("");
			try {
				let n = await he.current.mutate(e.id, t.request, t.type, t.data, t.rich, t.selected);
				if (!ge()) return;
				A(n), R(null), t.done?.(), t.rich && (pe.current = !0);
			} catch {
				ge() && (R(t), P("The signed change was not confirmed. Retry the same request; your draft is retained."));
			} finally {
				fe.current = !1, ge() && I(!1);
			}
		}
	}
	function Me(e, t, n, r) {
		ve && je({
			type: e,
			data: t,
			request: crypto.randomUUID(),
			rich: k?.richEnabled === !0,
			selected: r,
			done: n
		});
	}
	function Ne(e) {
		if (!ve || !U) return;
		let t = xe ? se.current : ce.current;
		if (!t) return;
		let n = t.getBoundingClientRect();
		if (!n.width || !n.height) return;
		let r = (e.clientX - n.left) / n.width, i = (e.clientY - n.top) / n.height;
		r < 0 || r > 1 || i < 0 || i > 1 || (Q ? (ce.current?.pause(), H({
			x: r,
			y: i,
			timestampMs: Math.round((ce.current?.currentTime ?? 0) * 1e3)
		})) : H({
			x: r,
			y: i
		}), ue.current?.focus());
	}
	function Pe(e) {
		if (!ve || !U || !we) return;
		let t = e.currentTarget.querySelector("canvas[data-rendered-page]");
		if (!t) return;
		let n = t.getBoundingClientRect();
		if (!n.width || !n.height) return;
		let r = (e.clientX - n.left) / n.width, i = (e.clientY - n.top) / n.height;
		r < 0 || r > 1 || i < 0 || i > 1 || (H({
			x: r,
			y: i,
			pageNumber: h
		}), ue.current?.focus());
	}
	function Fe() {
		ve && (xe || $ || we) && (W((e) => !e), U ? H(null) : (Q && ce.current?.pause(), H({
			x: .5,
			y: .5,
			...Q ? { timestampMs: Math.round((ce.current?.currentTime ?? 0) * 1e3) } : Se ? { pageNumber: h } : {}
		}), K(!0), ue.current?.focus()));
	}
	function Ie() {
		F || (L?.selected?.length && he.current.cleanup && he.current.cleanup(L.request).catch(() => {}), pe.current && he.current.onChanged?.(), c());
	}
	function Le(e) {
		if (e.key === "Escape") {
			e.preventDefault(), e.stopPropagation(), F || Ie();
			return;
		}
		if (e.key !== "Tab") return;
		let t = [...ae.current?.querySelectorAll("button:not([disabled]),textarea:not([disabled]),[contenteditable=\"true\"],input:not([disabled]),[tabindex=\"0\"]") ?? []].filter((e) => e.getClientRects().length);
		t.length && (e.shiftKey ? document.activeElement === t[0] : document.activeElement === t.at(-1)) && (e.preventDefault(), e.stopPropagation(), (e.shiftKey ? t.at(-1) : t[0])?.focus());
	}
	function Re(e) {
		let { selected: t, ...n } = e;
		Me("post", {
			...n,
			x: V?.x ?? null,
			y: V?.y ?? null,
			...V?.timestampMs === void 0 ? {} : { timestampMs: V.timestampMs },
			...V?.pageNumber === void 0 ? {} : { pageNumber: V.pageNumber }
		}, () => {
			B((e) => e + 1), H(null), W(!1);
		}, t);
	}
	function ze(e) {
		if (!J) return;
		let { selected: t, ...n } = e;
		Me("reply", {
			id: J,
			...n
		}, () => Y(null), t);
	}
	function Be(e) {
		if (!te) return;
		let { selected: t, ...n } = e;
		Me("edit", {
			id: te.id,
			revision: te.revision,
			...te.updatedAt ? { updatedAt: te.updatedAt } : {},
			...n
		}, () => re(null), t);
	}
	let Ve = (e, n) => /* @__PURE__ */ a("div", {
		className: "bu-file-comment-actions",
		children: [
			/* @__PURE__ */ a("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ve,
				"aria-pressed": e.liked,
				onClick: () => Me("like", {
					id: e.id,
					desired: !e.liked
				}),
				children: [
					/* @__PURE__ */ i(Pt, { size: 16 }),
					" ",
					e.likes || "Like"
				]
			}),
			/* @__PURE__ */ a("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ve,
				onClick: () => {
					Y(n.id);
				},
				children: [/* @__PURE__ */ i(St, { size: 16 }), " Reply"]
			}),
			e.parentId === null && /* @__PURE__ */ a("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ve,
				"aria-pressed": e.resolved,
				onClick: () => Me("resolve", {
					id: e.id,
					desired: !e.resolved
				}),
				children: [
					/* @__PURE__ */ i(ne, { size: 16 }),
					" ",
					e.resolved ? "Resolved" : "Resolve"
				]
			}),
			e.parentId === null && e.updateId && l.link && /* @__PURE__ */ i("button", {
				type: "button",
				className: "bu-icon",
				"aria-label": "Copy link to comment",
				onClick: () => void Ae(e),
				children: /* @__PURE__ */ i(We, { size: 16 })
			}),
			f === e.id && /* @__PURE__ */ i("span", {
				role: "status",
				children: "Link copied."
			}),
			e.authorId === k?.actorId && /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("button", {
				className: "bu-icon",
				"aria-label": "Edit comment",
				type: "button",
				disabled: !ve,
				onClick: () => {
					re(e);
				},
				children: /* @__PURE__ */ i(ut, { size: 16 })
			}), /* @__PURE__ */ i("button", {
				className: "bu-icon",
				"aria-label": "Delete comment",
				type: "button",
				disabled: !ve,
				onClick: () => ie(e),
				children: /* @__PURE__ */ i(It, { size: 16 })
			})] })
		]
	}), He = (e, n) => /* @__PURE__ */ a("div", {
		className: "bu-file-comment-content",
		children: [
			/* @__PURE__ */ a("header", { children: [/* @__PURE__ */ i("strong", { children: e.authorName }), /* @__PURE__ */ i("time", {
				dateTime: e.createdAt,
				children: Ar.format(new Date(e.createdAt))
			})] }),
			e.pin !== null && /* @__PURE__ */ i("button", {
				className: "bu-file-comment-number",
				type: "button",
				onClick: () => {
					K(!0), ke(e.id);
				},
				"aria-label": "Select annotation " + e.pin,
				children: e.pin
			}),
			e.timestampMs !== void 0 && /* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary bu-file-time",
				onClick: () => {
					K(!0), ke(e.id);
				},
				"aria-label": "Seek to " + Nr(e.timestampMs),
				children: [
					/* @__PURE__ */ i(le, { size: 14 }),
					" ",
					Nr(e.timestampMs)
				]
			}),
			e.pageNumber !== void 0 && /* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary bu-file-time",
				onClick: () => {
					K(!0), ke(e.id);
				},
				"aria-label": "Go to PDF page " + e.pageNumber,
				children: ["Page ", e.pageNumber]
			}),
			te?.id === e.id ? /* @__PURE__ */ i(_r, {
				label: "Edit file comment",
				submitLabel: "Update",
				initialBody: e.body,
				initialDocument: e.richContent?.document,
				locked: Z,
				tools: e.updateId ? be : void 0,
				allowFiles: !1,
				allowMentions: !1,
				submit: Be,
				cancel: () => re(null)
			}) : /* @__PURE__ */ a(t, { children: [
				e.richContent ? /* @__PURE__ */ i(En, {
					document: e.richContent.document,
					body: e.body
				}) : /* @__PURE__ */ i("p", { children: e.body }),
				/* @__PURE__ */ i(ur, { people: e.mentions }),
				l.download && e.attachments?.length ? /* @__PURE__ */ i(An, {
					files: e.attachments,
					onDownload: l.download
				}) : null
			] }),
			Ve(e, n)
		]
	}, e.id);
	return /* @__PURE__ */ a("section", {
		ref: ae,
		className: "bu-file-annotation-modal",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "File preview",
		onKeyDown: Le,
		children: [/* @__PURE__ */ a("header", {
			className: "bu-file-annotation-header",
			children: [/* @__PURE__ */ i("strong", { children: e.fileName }), /* @__PURE__ */ i("button", {
				ref: oe,
				className: "bu-icon",
				type: "button",
				"aria-label": "Close preview",
				disabled: F,
				onClick: Ie,
				children: /* @__PURE__ */ i(Ht, { size: 20 })
			})]
		}), /* @__PURE__ */ a("div", {
			className: "bu-file-annotation-layout",
			children: [/* @__PURE__ */ a("div", {
				className: "bu-file-annotation-viewer",
				children: [
					r === void 0 ? Se ? Ce && o && l.pdfAssetBase ? /* @__PURE__ */ a(kr, {
						fileName: e.fileName,
						blob: o,
						assetsBase: l.pdfAssetBase,
						url: n,
						page: h,
						zoom: y,
						count: _,
						onCount: v,
						onPage: g,
						onZoom: b,
						onReady: S,
						onPoint: Pe,
						annotate: U,
						children: [we && G && Te.filter((e) => e.pin !== null && e.pageNumber === h).map((e) => /* @__PURE__ */ i("button", {
							type: "button",
							"aria-label": "Annotation " + e.pin,
							"aria-pressed": q === e.id,
							className: "bu-file-pin" + (e.resolved ? " is-resolved" : ""),
							style: {
								left: (e.x ?? 0) * 100 + "%",
								top: (e.y ?? 0) * 100 + "%"
							},
							onClick: (t) => {
								t.stopPropagation(), ke(e.id);
							},
							children: e.pin
						}, e.id)), we && G && V?.pageNumber === h && /* @__PURE__ */ i("span", {
							className: "bu-file-pin bu-file-pending-pin",
							style: {
								left: V.x * 100 + "%",
								top: V.y * 100 + "%"
							},
							"aria-label": "Draft annotation point",
							children: "+"
						})]
					}) : /* @__PURE__ */ i("iframe", {
						src: n,
						title: e.fileName,
						sandbox: ""
					}) : /* @__PURE__ */ a("div", {
						className: "bu-file-annotation-image" + (Q ? " bu-file-annotation-video" : "") + (U ? " bu-file-annotating" : ""),
						onClick: Ne,
						children: [
							Q ? /* @__PURE__ */ i("video", {
								ref: ce,
								src: n,
								playsInline: !0,
								preload: "metadata",
								"aria-label": "Video preview",
								onLoadedMetadata: (e) => {
									let t = e.currentTarget.duration;
									Number.isFinite(t) && t > 0 && w(Math.round(t * 1e3));
								},
								onTimeUpdate: (e) => E(Math.round(e.currentTarget.currentTime * 1e3)),
								onPlay: () => O(!0),
								onPause: () => O(!1),
								onEnded: () => O(!1),
								onError: () => P("This video cannot be played. Download the original file.")
							}) : /* @__PURE__ */ i("img", {
								ref: se,
								src: n,
								alt: e.fileName
							}),
							G && Te.filter((e) => e.pin !== null && (!Q || e.timestampMs !== void 0 && Math.abs(e.timestampMs - T) < 500)).map((e) => /* @__PURE__ */ i("button", {
								type: "button",
								"aria-label": "Annotation " + e.pin,
								"aria-pressed": q === e.id,
								className: "bu-file-pin" + (e.resolved ? " is-resolved" : ""),
								style: {
									left: (e.x ?? 0) * 100 + "%",
									top: (e.y ?? 0) * 100 + "%"
								},
								onClick: (t) => {
									t.stopPropagation(), ke(e.id);
								},
								children: e.pin
							}, e.id)),
							V && G && (!Q || Math.abs((V.timestampMs ?? 0) - T) < 500) && /* @__PURE__ */ i("span", {
								className: "bu-file-pin bu-file-pending-pin",
								style: {
									left: V.x * 100 + "%",
									top: V.y * 100 + "%"
								},
								"aria-label": "Draft annotation point",
								children: "+"
							})
						]
					}) : /* @__PURE__ */ i("pre", { children: r }),
					Q && /* @__PURE__ */ a("div", {
						className: "bu-video-controls",
						"aria-label": "Video controls",
						children: [/* @__PURE__ */ a("div", { children: [
							/* @__PURE__ */ i("button", {
								className: "bu-icon",
								type: "button",
								disabled: !C,
								"aria-label": D ? "Pause video" : "Play video",
								onClick: () => {
									let e = ce.current;
									e && (D ? e.pause() : e.play().catch(() => P("Video playback unavailable.")));
								},
								children: i(D ? ct : gt, { size: 18 })
							}),
							/* @__PURE__ */ a("span", { children: [
								Nr(T),
								" / ",
								Nr(C)
							] }),
							/* @__PURE__ */ i("input", {
								"aria-label": "Seek video",
								type: "range",
								min: 0,
								max: C || 1,
								step: 1,
								value: Math.min(T, C),
								disabled: !C,
								onChange: (e) => Oe(Number(e.target.value))
							})
						] }), C > 0 && G && Te.some((e) => e.timestampMs !== void 0) && /* @__PURE__ */ i("div", {
							className: "bu-video-markers",
							"aria-label": "Video annotation timeline",
							children: Te.filter((e) => e.timestampMs !== void 0).map((e) => /* @__PURE__ */ i("button", {
								type: "button",
								className: "bu-video-marker",
								style: { left: Math.min(100, (e.timestampMs ?? 0) / C * 100) + "%" },
								"aria-label": "Annotation " + e.pin + " at " + Nr(e.timestampMs ?? 0),
								title: Nr(e.timestampMs ?? 0),
								onClick: () => ke(e.id),
								children: e.pin
							}, e.id))
						})]
					}),
					(xe || $ || we) && /* @__PURE__ */ a("div", {
						className: "bu-file-annotation-toolbar",
						children: [/* @__PURE__ */ a("button", {
							className: "bu-secondary",
							type: "button",
							disabled: !ve,
							"aria-pressed": U,
							onClick: Fe,
							children: [/* @__PURE__ */ i(Je, { size: 18 }), " Comment"]
						}), /* @__PURE__ */ i("button", {
							className: "bu-icon",
							type: "button",
							"aria-label": G ? "Hide annotations" : "Show annotations",
							"aria-pressed": G,
							onClick: () => K((e) => !e),
							children: i(G ? _e : ye, { size: 18 })
						})]
					})
				]
			}), /* @__PURE__ */ a("aside", {
				className: "bu-file-comment-sidebar",
				"aria-label": "File comments",
				children: [
					/* @__PURE__ */ a("header", { children: [/* @__PURE__ */ a("h3", { children: [
						/* @__PURE__ */ i(Xe, { size: 20 }),
						" Comments ",
						Te.length ? `(${Te.length})` : ""
					] }), /* @__PURE__ */ i("button", {
						className: "bu-icon",
						type: "button",
						"aria-label": "Refresh comments",
						disabled: Z,
						onClick: () => void De(),
						children: /* @__PURE__ */ i(bt, { size: 17 })
					})] }),
					j && /* @__PURE__ */ i("p", {
						role: "status",
						children: "Loading signed comments…"
					}),
					N && /* @__PURE__ */ i("p", {
						role: "alert",
						children: N
					}),
					L && /* @__PURE__ */ i("button", {
						className: "bu-primary",
						type: "button",
						disabled: F,
						onClick: () => void je(L),
						children: "Retry same change"
					}),
					Ee && k.canComment && u && /* @__PURE__ */ a(_r, {
						focusRef: ue,
						label: V ? Q ? "Write video annotation" : Se ? "Write PDF annotation" : "Write image annotation" : "Write a file comment",
						submitLabel: "Update",
						locked: Z,
						tools: be,
						submit: Re,
						children: [
							V?.pageNumber !== void 0 && /* @__PURE__ */ a("span", { children: ["Page ", V.pageNumber] }),
							V?.timestampMs !== void 0 && /* @__PURE__ */ a("span", { children: ["At ", Nr(V.timestampMs)] }),
							V && /* @__PURE__ */ i("button", {
								className: "bu-secondary",
								type: "button",
								disabled: Z,
								onClick: () => {
									H(null), W(!1);
								},
								children: "Remove point"
							})
						]
					}, z),
					/* @__PURE__ */ a("div", {
						className: "bu-file-comment-list",
						children: [Ee && !Te.length && /* @__PURE__ */ i("p", { children: "No comments yet on this asset." }), Te.map((e) => /* @__PURE__ */ a("article", {
							id: "bu-file-comment-" + e.id,
							className: q === e.id ? "bu-file-thread is-active" : "bu-file-thread",
							children: [
								He(e, e),
								(k?.comments ?? []).filter((t) => t.parentId === e.id).map((t) => He(t, e)),
								J === e.id && /* @__PURE__ */ i(_r, {
									label: "Write a file reply",
									submitLabel: "Reply",
									locked: Z,
									tools: e.updateId ? be : void 0,
									submit: ze,
									cancel: () => Y(null)
								})
							]
						}, e.id))]
					}),
					X && /* @__PURE__ */ a("div", {
						role: "alertdialog",
						"aria-label": "Delete file comment",
						className: "bu-file-comment-confirm",
						children: [
							/* @__PURE__ */ i("p", { children: X.parentId ? "Delete this reply?" : "Delete this entire comment thread?" }),
							/* @__PURE__ */ i("button", {
								className: "bu-secondary",
								type: "button",
								disabled: Z,
								onClick: () => ie(null),
								children: "Cancel"
							}),
							/* @__PURE__ */ i("button", {
								className: "bu-primary",
								type: "button",
								disabled: !ve,
								onClick: () => Me("delete", {
									id: X.id,
									revision: X.revision,
									...X.updatedAt ? { updatedAt: X.updatedAt } : {}
								}, () => ie(null)),
								children: "Delete"
							})
						]
					})
				]
			})]
		})]
	});
}
// node_modules/fflate/esm/browser.js
var Fr = Uint8Array, Ir = Uint16Array, Lr = Int32Array, Rr = new Fr([
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	1,
	1,
	1,
	1,
	2,
	2,
	2,
	2,
	3,
	3,
	3,
	3,
	4,
	4,
	4,
	4,
	5,
	5,
	5,
	5,
	0,
	0,
	0,
	0
]), zr = new Fr([
	0,
	0,
	0,
	0,
	1,
	1,
	2,
	2,
	3,
	3,
	4,
	4,
	5,
	5,
	6,
	6,
	7,
	7,
	8,
	8,
	9,
	9,
	10,
	10,
	11,
	11,
	12,
	12,
	13,
	13,
	0,
	0
]), Br = new Fr([
	16,
	17,
	18,
	0,
	8,
	7,
	9,
	6,
	10,
	5,
	11,
	4,
	12,
	3,
	13,
	2,
	14,
	1,
	15
]), Vr = function(e, t) {
	for (var n = new Ir(31), r = 0; r < 31; ++r) n[r] = t += 1 << e[r - 1];
	for (var i = new Lr(n[30]), r = 1; r < 30; ++r) for (var a = n[r]; a < n[r + 1]; ++a) i[a] = a - n[r] << 5 | r;
	return {
		b: n,
		r: i
	};
}, Hr = Vr(Rr, 2), Ur = Hr.b, Wr = Hr.r;
Ur[28] = 258, Wr[258] = 28;
var Gr = Vr(zr, 0);
Gr.b;
for (var Kr = Gr.r, qr = new Ir(32768), Jr = 0; Jr < 32768; ++Jr) {
	var Yr = (Jr & 43690) >> 1 | (Jr & 21845) << 1;
	Yr = (Yr & 52428) >> 2 | (Yr & 13107) << 2, Yr = (Yr & 61680) >> 4 | (Yr & 3855) << 4, qr[Jr] = ((Yr & 65280) >> 8 | (Yr & 255) << 8) >> 1;
}
for (var Xr = (function(e, t, n) {
	for (var r = e.length, i = 0, a = new Ir(t); i < r; ++i) e[i] && ++a[e[i] - 1];
	var o = new Ir(t);
	for (i = 1; i < t; ++i) o[i] = o[i - 1] + a[i - 1] << 1;
	var s;
	if (n) {
		s = new Ir(1 << t);
		var c = 15 - t;
		for (i = 0; i < r; ++i) if (e[i]) for (var l = i << 4 | e[i], u = t - e[i], d = o[e[i] - 1]++ << u, f = d | (1 << u) - 1; d <= f; ++d) s[qr[d] >> c] = l;
	} else for (s = new Ir(r), i = 0; i < r; ++i) e[i] && (s[i] = qr[o[e[i] - 1]++] >> 15 - e[i]);
	return s;
}), Zr = new Fr(288), Jr = 0; Jr < 144; ++Jr) Zr[Jr] = 8;
for (var Jr = 144; Jr < 256; ++Jr) Zr[Jr] = 9;
for (var Jr = 256; Jr < 280; ++Jr) Zr[Jr] = 7;
for (var Jr = 280; Jr < 288; ++Jr) Zr[Jr] = 8;
for (var Qr = new Fr(32), Jr = 0; Jr < 32; ++Jr) Qr[Jr] = 5;
var $r = /*#__PURE__*/ Xr(Zr, 9, 0), ei = /*#__PURE__*/ Xr(Qr, 5, 0), ti = function(e) {
	return (e + 7) / 8 | 0;
}, ni = function(e, t, n) {
	return (t == null || t < 0) && (t = 0), (n == null || n > e.length) && (n = e.length), new Fr(e.subarray(t, n));
}, ri = [
	"unexpected EOF",
	"invalid block type",
	"invalid length/literal",
	"invalid distance",
	"stream finished",
	"no stream handler",
	,
	"no callback",
	"invalid UTF-8 data",
	"extra field too long",
	"date not in range 1980-2099",
	"filename too long",
	"stream finishing",
	"invalid zip data"
], ii = function(e, t, n) {
	var r = Error(t || ri[e]);
	if (r.code = e, Error.captureStackTrace && Error.captureStackTrace(r, ii), !n) throw r;
	return r;
}, ai = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8;
}, oi = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8, e[r + 2] |= n >> 16;
}, si = function(e, t) {
	for (var n = [], r = 0; r < e.length; ++r) e[r] && n.push({
		s: r,
		f: e[r]
	});
	var i = n.length, a = n.slice();
	if (!i) return {
		t: mi,
		l: 0
	};
	if (i == 1) {
		var o = new Fr(n[0].s + 1);
		return o[n[0].s] = 1, {
			t: o,
			l: 1
		};
	}
	n.sort(function(e, t) {
		return e.f - t.f;
	}), n.push({
		s: -1,
		f: 25001
	});
	var s = n[0], c = n[1], l = 0, u = 1, d = 2;
	for (n[0] = {
		s: -1,
		f: s.f + c.f,
		l: s,
		r: c
	}; u != i - 1;) s = n[n[l].f < n[d].f ? l++ : d++], c = n[l != u && n[l].f < n[d].f ? l++ : d++], n[u++] = {
		s: -1,
		f: s.f + c.f,
		l: s,
		r: c
	};
	for (var f = a[0].s, r = 1; r < i; ++r) a[r].s > f && (f = a[r].s);
	var p = new Ir(f + 1), m = ci(n[u - 1], p, 0);
	if (m > t) {
		var r = 0, h = 0, g = m - t, _ = 1 << g;
		for (a.sort(function(e, t) {
			return p[t.s] - p[e.s] || e.f - t.f;
		}); r < i; ++r) {
			var v = a[r].s;
			if (p[v] > t) h += _ - (1 << m - p[v]), p[v] = t;
			else break;
		}
		for (h >>= g; h > 0;) {
			var y = a[r].s;
			p[y] < t ? h -= 1 << t - p[y]++ - 1 : ++r;
		}
		for (; r >= 0 && h; --r) {
			var b = a[r].s;
			p[b] == t && (--p[b], ++h);
		}
		m = t;
	}
	return {
		t: new Fr(p),
		l: m
	};
}, ci = function(e, t, n) {
	return e.s == -1 ? Math.max(ci(e.l, t, n + 1), ci(e.r, t, n + 1)) : t[e.s] = n;
}, li = function(e) {
	for (var t = e.length; t && !e[--t];);
	for (var n = new Ir(++t), r = 0, i = e[0], a = 1, o = function(e) {
		n[r++] = e;
	}, s = 1; s <= t; ++s) if (e[s] == i && s != t) ++a;
	else {
		if (!i && a > 2) {
			for (; a > 138; a -= 138) o(32754);
			a > 2 && (o(a > 10 ? a - 11 << 5 | 28690 : a - 3 << 5 | 12305), a = 0);
		} else if (a > 3) {
			for (o(i), --a; a > 6; a -= 6) o(8304);
			a > 2 && (o(a - 3 << 5 | 8208), a = 0);
		}
		for (; a--;) o(i);
		a = 1, i = e[s];
	}
	return {
		c: n.subarray(0, r),
		n: t
	};
}, ui = function(e, t) {
	for (var n = 0, r = 0; r < t.length; ++r) n += e[r] * t[r];
	return n;
}, di = function(e, t, n) {
	var r = n.length, i = ti(t + 2);
	e[i] = r & 255, e[i + 1] = r >> 8, e[i + 2] = e[i] ^ 255, e[i + 3] = e[i + 1] ^ 255;
	for (var a = 0; a < r; ++a) e[i + a + 4] = n[a];
	return (i + 4 + r) * 8;
}, fi = function(e, t, n, r, i, a, o, s, c, l, u) {
	ai(t, u++, n), ++i[256];
	for (var d = si(i, 15), f = d.t, p = d.l, m = si(a, 15), h = m.t, g = m.l, _ = li(f), v = _.c, y = _.n, b = li(h), x = b.c, S = b.n, C = new Ir(19), w = 0; w < v.length; ++w) ++C[v[w] & 31];
	for (var w = 0; w < x.length; ++w) ++C[x[w] & 31];
	for (var T = si(C, 7), E = T.t, D = T.l, O = 19; O > 4 && !E[Br[O - 1]]; --O);
	var k = l + 5 << 3, A = ui(i, Zr) + ui(a, Qr) + o, j = ui(i, f) + ui(a, h) + o + 14 + 3 * O + ui(C, E) + 2 * C[16] + 3 * C[17] + 7 * C[18];
	if (c >= 0 && k <= A && k <= j) return di(t, u, e.subarray(c, c + l));
	var M, N, P, F;
	if (ai(t, u, 1 + (j < A)), u += 2, j < A) {
		M = Xr(f, p, 0), N = f, P = Xr(h, g, 0), F = h;
		var I = Xr(E, D, 0);
		ai(t, u, y - 257), ai(t, u + 5, S - 1), ai(t, u + 10, O - 4), u += 14;
		for (var w = 0; w < O; ++w) ai(t, u + 3 * w, E[Br[w]]);
		u += 3 * O;
		for (var L = [v, x], R = 0; R < 2; ++R) for (var z = L[R], w = 0; w < z.length; ++w) {
			var B = z[w] & 31;
			ai(t, u, I[B]), u += E[B], B > 15 && (ai(t, u, z[w] >> 5 & 127), u += z[w] >> 12);
		}
	} else M = $r, N = Zr, P = ei, F = Qr;
	for (var w = 0; w < s; ++w) {
		var V = r[w];
		if (V > 255) {
			var B = V >> 18 & 31;
			oi(t, u, M[B + 257]), u += N[B + 257], B > 7 && (ai(t, u, V >> 23 & 31), u += Rr[B]);
			var H = V & 31;
			oi(t, u, P[H]), u += F[H], H > 3 && (oi(t, u, V >> 5 & 8191), u += zr[H]);
		} else oi(t, u, M[V]), u += N[V];
	}
	return oi(t, u, M[256]), u + N[256];
}, pi = /*#__PURE__*/ new Lr([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]), mi = /*#__PURE__*/ new Fr(0), hi = function(e, t, n, r, i, a) {
	var o = a.z || e.length, s = new Fr(r + o + 5 * (1 + Math.ceil(o / 7e3)) + i), c = s.subarray(r, s.length - i), l = a.l, u = (a.r || 0) & 7;
	if (t) {
		u && (c[0] = a.r >> 3);
		for (var d = pi[t - 1], f = d >> 13, p = d & 8191, m = (1 << n) - 1, h = a.p || new Ir(32768), g = a.h || new Ir(m + 1), _ = Math.ceil(n / 3), v = 2 * _, y = function(t) {
			return (e[t] ^ e[t + 1] << _ ^ e[t + 2] << v) & m;
		}, b = new Lr(25e3), x = new Ir(288), S = new Ir(32), C = 0, w = 0, T = a.i || 0, E = 0, D = a.w || 0, O = 0; T + 2 < o; ++T) {
			var k = y(T), A = T & 32767, j = g[k];
			if (h[A] = j, g[k] = A, D <= T) {
				var M = o - T;
				if ((C > 7e3 || E > 24576) && (M > 423 || !l)) {
					u = fi(e, c, 0, b, x, S, w, E, O, T - O, u), E = C = w = 0, O = T;
					for (var N = 0; N < 286; ++N) x[N] = 0;
					for (var N = 0; N < 30; ++N) S[N] = 0;
				}
				var P = 2, F = 0, I = p, L = A - j & 32767;
				if (M > 2 && k == y(T - L)) for (var R = Math.min(f, M) - 1, z = Math.min(32767, T), B = Math.min(258, M); L <= z && --I && A != j;) {
					if (e[T + P] == e[T + P - L]) {
						for (var V = 0; V < B && e[T + V] == e[T + V - L]; ++V);
						if (V > P) {
							if (P = V, F = L, V > R) break;
							for (var H = Math.min(L, V - 2), U = 0, N = 0; N < H; ++N) {
								var W = T - L + N & 32767, G = W - h[W] & 32767;
								G > U && (U = G, j = W);
							}
						}
					}
					A = j, j = h[A], L += A - j & 32767;
				}
				if (F) {
					b[E++] = 268435456 | Wr[P] << 18 | Kr[F];
					var K = Wr[P] & 31, q = Kr[F] & 31;
					w += Rr[K] + zr[q], ++x[257 + K], ++S[q], D = T + P, ++C;
				} else b[E++] = e[T], ++x[e[T]];
			}
		}
		for (T = Math.max(T, D); T < o; ++T) b[E++] = e[T], ++x[e[T]];
		u = fi(e, c, l, b, x, S, w, E, O, T - O, u), l || (a.r = u & 7 | c[u / 8 | 0] << 3, u -= 7, a.h = g, a.p = h, a.i = T, a.w = D);
	} else {
		for (var T = a.w || 0; T < o + l; T += 65535) {
			var ee = T + 65535;
			ee >= o && (c[u / 8 | 0] = l, ee = o), u = di(c, u + 1, e.subarray(T, ee));
		}
		a.i = o;
	}
	return ni(s, 0, r + ti(u) + i);
}, gi = /*#__PURE__*/ (function() {
	for (var e = /* @__PURE__ */ new Int32Array(256), t = 0; t < 256; ++t) {
		for (var n = t, r = 9; --r;) n = (n & 1 && -306674912) ^ n >>> 1;
		e[t] = n;
	}
	return e;
})(), _i = function() {
	var e = -1;
	return {
		p: function(t) {
			for (var n = e, r = 0; r < t.length; ++r) n = gi[n & 255 ^ t[r]] ^ n >>> 8;
			e = n;
		},
		d: function() {
			return ~e;
		}
	};
}, vi = function(e, t, n, r, i) {
	if (!i && (i = { l: 1 }, t.dictionary)) {
		var a = t.dictionary.subarray(-32768), o = new Fr(a.length + e.length);
		o.set(a), o.set(e, a.length), e = o, i.w = a.length;
	}
	return hi(e, t.level == null ? 6 : t.level, t.mem == null ? i.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(e.length))) * 1.5) : 20 : 12 + t.mem, n, r, i);
}, yi = function(e, t) {
	var n = {};
	for (var r in e) n[r] = e[r];
	for (var r in t) n[r] = t[r];
	return n;
}, bi = function(e, t, n) {
	for (; n; ++t) e[t] = n, n >>>= 8;
};
function xi(e, t) {
	return vi(e, t || {}, 0, 0);
}
var Si = function(e, t, n, r) {
	for (var i in e) {
		var a = e[i], o = t + i, s = r;
		Array.isArray(a) && (s = yi(r, a[1]), a = a[0]), ArrayBuffer.isView(a) ? n[o] = [a, s] : (n[o += "/"] = [new Fr(0), s], Si(a, o, n, r));
	}
}, Ci = typeof TextEncoder < "u" && /*#__PURE__*/ new TextEncoder(), wi = typeof TextDecoder < "u" && /*#__PURE__*/ new TextDecoder();
try {
	wi.decode(mi, { stream: !0 });
} catch {}
function Ti(e, t) {
	if (t) {
		for (var n = new Fr(e.length), r = 0; r < e.length; ++r) n[r] = e.charCodeAt(r);
		return n;
	}
	if (Ci) return Ci.encode(e);
	for (var i = e.length, a = new Fr(e.length + (e.length >> 1)), o = 0, s = function(e) {
		a[o++] = e;
	}, r = 0; r < i; ++r) {
		if (o + 5 > a.length) {
			var c = new Fr(o + 8 + (i - r << 1));
			c.set(a), a = c;
		}
		var l = e.charCodeAt(r);
		l < 128 || t ? s(l) : l < 2048 ? (s(192 | l >> 6), s(128 | l & 63)) : l > 55295 && l < 57344 ? (l = 65536 + (l & 1047552) | e.charCodeAt(++r) & 1023, s(240 | l >> 18), s(128 | l >> 12 & 63), s(128 | l >> 6 & 63), s(128 | l & 63)) : (s(224 | l >> 12), s(128 | l >> 6 & 63), s(128 | l & 63));
	}
	return ni(a, 0, o);
}
var Ei = function(e) {
	var t = 0;
	if (e) for (var n in e) {
		var r = e[n].length;
		r > 65535 && ii(9), t += r + 4;
	}
	return t;
}, Di = function(e, t, n, r, i, a, o, s) {
	var c = r.length, l = n.extra, u = s && s.length, d = Ei(l);
	bi(e, t, o == null ? 67324752 : 33639248), t += 4, o != null && (e[t++] = 20, e[t++] = n.os), e[t] = 20, t += 2, e[t++] = n.flag << 1 | (a < 0 && 8), e[t++] = i && 8, e[t++] = n.compression & 255, e[t++] = n.compression >> 8;
	var f = new Date(n.mtime == null ? Date.now() : n.mtime), p = f.getFullYear() - 1980;
	if ((p < 0 || p > 119) && ii(10), bi(e, t, p << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5 | f.getSeconds() >> 1), t += 4, a != -1 && (bi(e, t, n.crc), bi(e, t + 4, a < 0 ? -a - 2 : a), bi(e, t + 8, n.size)), bi(e, t + 12, c), bi(e, t + 14, d), t += 16, o != null && (bi(e, t, u), bi(e, t + 6, n.attrs), bi(e, t + 10, o), t += 14), e.set(r, t), t += c, d) for (var m in l) {
		var h = l[m], g = h.length;
		bi(e, t, +m), bi(e, t + 2, g), e.set(h, t + 4), t += 4 + g;
	}
	return u && (e.set(s, t), t += u), t;
}, Oi = function(e, t, n, r, i) {
	bi(e, t, 101010256), bi(e, t + 8, n), bi(e, t + 10, n), bi(e, t + 12, r), bi(e, t + 16, i);
};
function ki(e, t) {
	t ||= {};
	var n = {}, r = [];
	Si(e, "", n, t);
	var i = 0, a = 0;
	for (var o in n) {
		var s = n[o], c = s[0], l = s[1], u = l.level == 0 ? 0 : 8, d = Ti(o), f = d.length, p = l.comment, m = p && Ti(p), h = m && m.length, g = Ei(l.extra);
		f > 65535 && ii(11);
		var _ = u ? xi(c, l) : c, v = _.length, y = _i();
		y.p(c), r.push(yi(l, {
			size: c.length,
			crc: y.d(),
			c: _,
			f: d,
			m,
			u: f != o.length || m && p.length != h,
			o: i,
			compression: u
		})), i += 30 + f + g + v, a += 76 + 2 * (f + g) + (h || 0) + v;
	}
	for (var b = new Fr(a + 22), x = i, S = a - i, C = 0; C < r.length; ++C) {
		var d = r[C];
		Di(b, d.o, d, d.f, d.u, d.c.length);
		var w = 30 + d.f.length + Ei(d.extra);
		b.set(d.c, d.o + w), Di(b, i, d, d.f, d.u, d.c.length, d.o, d.m), i += 16 + w + (d.m ? d.m.length : 0);
	}
	return Oi(b, i, r.length, S, x), b;
}
function Ai(e) {
	return e.replace(/[\\/\u0000-\u001f\u007f:]/g, "_").replace(/^\.+/, "").trim() || "attachment";
}
async function ji(e) {
	if (!e.length || e.reduce((e, t) => e + t.blob.size, 0) > 104857600) throw Error("Select a smaller batch (up to 100 MB at a time).");
	let t = Object.create(null), n = /* @__PURE__ */ new Set();
	for (let r of e) {
		let e = Ai(r.fileName), i = e, a = 2;
		for (; n.has(i.toLocaleLowerCase());) i = a++ + "-" + e;
		n.add(i.toLocaleLowerCase()), t[i] = new Uint8Array(await r.blob.arrayBuffer());
	}
	return ki(t, { level: 0 });
}
function Mi(e, t) {
	let n = URL.createObjectURL(e), r = document.createElement("a");
	r.href = n, r.download = Ai(t), r.rel = "noopener";
	try {
		document.body.append(r), r.click();
	} finally {
		r.remove(), setTimeout(() => URL.revokeObjectURL(n), 3e4);
	}
}
// frontend/board/collaboration/ui/BoardItemFiles.tsx
var Ni = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), Pi = (e) => e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB", Fi = /* @__PURE__ */ new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
]), Ii = /* @__PURE__ */ new Set(["video/mp4", "video/webm"]), Li = (e) => e.mimeType === "text/plain" && e.sizeBytes <= 1048576, Ri = (e) => Fi.has(e.mimeType) || Ii.has(e.mimeType) || e.mimeType === "application/pdf" || Li(e), zi = (e, t) => e.toLocaleLowerCase().includes(t.trim().toLocaleLowerCase());
function Bi({ files: e, query: n, canAttach: r, current: o, read: s, upload: c, comments: l, refresh: u, openUpdate: d, target: f }) {
	let [m, h] = (0, p.useState)("grid"), [g, _] = (0, p.useState)(() => /* @__PURE__ */ new Set()), [v, y] = (0, p.useState)(""), [b, x] = (0, p.useState)(""), [S, C] = (0, p.useState)([]), [w, T] = (0, p.useState)(), [E, D] = (0, p.useState)(!1), [O, k] = (0, p.useState)(!1), A = (0, p.useRef)(null), [j, N] = (0, p.useState)(null), P = (0, p.useRef)(!0), F = (0, p.useRef)(!1), I = (0, p.useRef)(null), L = (0, p.useRef)(!1), R = (0, p.useRef)(null), z = (0, p.useRef)(c);
	z.current = c;
	let B = (0, p.useRef)(S);
	B.current = S, (0, p.useEffect)(() => (P.current = !0, () => {
		P.current = !1, R.current && URL.revokeObjectURL(R.current), I.current && L.current && !F.current && z.current?.cleanup(I.current).catch(() => {});
	}), []);
	let V = () => P.current && o(), H = e.filter((e) => zi(e.fileName, n) || zi(e.authorName, n)), U = H.filter((e) => g.has(e.id)), W = H.length > 0, G = W && H.every((e) => g.has(e.id)), K = U.length ? U : H, q = K.reduce((e, t) => e + t.sizeBytes, 0);
	function ee(e) {
		_((t) => {
			let n = new Set(t);
			return n.has(e) ? n.delete(e) : n.add(e), n;
		});
	}
	function J() {
		_((e) => {
			let t = new Set(e);
			for (let e of H) G ? t.delete(e.id) : t.add(e.id);
			return t;
		});
	}
	function Y() {
		R.current && URL.revokeObjectURL(R.current), R.current = null, N(null);
	}
	function te(e) {
		if (!(!r || !c || F.current || E || L.current)) try {
			let t = c.select(e), n = [...B.current, ...t];
			if (n.length > 20) throw Error("Choose up to 20 files per upload.");
			B.current = n, C(n), x(""), I.current ||= crypto.randomUUID();
		} catch (e) {
			x(e instanceof Error ? e.message : "Files could not be selected.");
		}
	}
	async function ne() {
		if (!(F.current || !c || E)) {
			F.current = !0, y("cleanup"), x("");
			try {
				L.current && I.current && await c.cleanup(I.current), V() && (B.current = [], C([]), T(void 0), k(!1), I.current = null, L.current = !1);
			} catch {
				V() && x("Pending files could not be removed. Retry cleanup.");
			} finally {
				F.current = !1, V() && y("");
			}
		}
	}
	async function re() {
		if (F.current || !V() || !r || !c || !I.current || !B.current.length) return;
		let e = I.current;
		F.current = !0, L.current = !0, y("upload"), x(""), T({
			done: 0,
			total: B.current.length
		});
		try {
			await c.upload(e, [...B.current], (e, t) => {
				V() && T({
					done: e,
					total: t
				});
			}), I.current = null, L.current = !1, V() && (B.current = [], C([]), T(void 0), D(!1), k(!1), x("Files uploaded and verified."), u());
		} catch (e) {
			if (V()) {
				let t = e?.attachmentStage === !0;
				k(t), D(!t), x(t ? "File staging was not confirmed. Retry the selected files or remove pending files." : "Registration was not confirmed. Retry the same upload; duplicate files will not be created.");
			}
		} finally {
			F.current = !1, V() && y("");
		}
	}
	async function X(e, t) {
		if (!F.current && V() && e.length) {
			F.current = !0, y(t), x("");
			try {
				let n = await s(e);
				if (!V()) return;
				if (n.length !== e.length || n.some((t, n) => t.fileName !== e[n].fileName || t.blob.size !== e[n].sizeBytes)) throw Error("File receipt differs.");
				if (t === "archive") {
					let e = await ji(n);
					V() && Mi(new Blob([new Uint8Array(e)], { type: "application/zip" }), "board-item-files.zip");
				} else if (t === "download") Mi(n[0].blob, n[0].fileName);
				else {
					let t = e[0], r = n[0].blob;
					if (Y(), Li(t)) {
						let e = await r.text();
						V() && N({
							file: t,
							text: e
						});
					} else if (Fi.has(t.mimeType) || Ii.has(t.mimeType) || t.mimeType === "application/pdf") {
						if (t.mimeType === "application/pdf" && !new TextDecoder().decode(await r.slice(0, 5).arrayBuffer()).startsWith("%PDF-")) throw Error("Invalid PDF.");
						if (!V()) return;
						let e = URL.createObjectURL(new Blob([r], { type: t.mimeType }));
						R.current = e, N({
							file: t,
							url: e,
							...t.mimeType === "application/pdf" ? { pdfBlob: r } : {}
						});
					} else throw Error("Preview unavailable.");
				}
			} catch {
				V() && x("The signed file could not be read or verified. Check access and retry.");
			} finally {
				F.current = !1, V() && y("");
			}
		}
	}
	return (0, p.useEffect)(() => {
		if (!f || A.current === f.serial || !V()) return;
		let t = e.find((e) => e.id === f.fileId);
		!t || !Ri(t) ? x("The linked file is unavailable.") : F.current || (A.current = f.serial, X([t], "preview"));
	}, [f, e]), /* @__PURE__ */ a(t, { children: [
		/* @__PURE__ */ a("div", {
			className: "bu-file-tools",
			children: [/* @__PURE__ */ a("div", {
				role: "group",
				"aria-label": "File presentation",
				children: [/* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "Grid view",
					"aria-pressed": m === "grid",
					onClick: () => h("grid"),
					children: [/* @__PURE__ */ i(Oe, { size: 17 }), /* @__PURE__ */ i("span", { children: "Grid" })]
				}), /* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "List view",
					"aria-pressed": m === "list",
					onClick: () => h("list"),
					children: [/* @__PURE__ */ i(Be, { size: 17 }), /* @__PURE__ */ i("span", { children: "List" })]
				})]
			}), /* @__PURE__ */ a("button", {
				type: "button",
				className: "bu-secondary",
				disabled: !K.length || !!v || q > 104857600,
				onClick: () => void X(K, "archive"),
				children: [
					/* @__PURE__ */ i(M, { size: 17 }),
					" ",
					U.length ? `Download selected (${U.length})` : "Download all as ZIP"
				]
			})]
		}),
		q > 104857600 && /* @__PURE__ */ i("small", {
			className: "bu-file-message",
			children: "Select a smaller batch (up to 100 MB at a time)."
		}),
		r && c && /* @__PURE__ */ a("div", {
			className: "bu-file-upload",
			onDragOver: (e) => e.preventDefault(),
			onDrop: (e) => {
				e.preventDefault(), e.dataTransfer.files.length && te(Array.from(e.dataTransfer.files));
			},
			children: [
				/* @__PURE__ */ a("div", {
					className: "bu-file-message",
					children: [/* @__PURE__ */ i(it, { size: 16 }), " Drag & drop or add files here"]
				}),
				/* @__PURE__ */ i(kn, {
					inputLabel: "Choose item files",
					buttonLabel: "Add file",
					files: S,
					busy: !!v || E || O,
					progress: w,
					onChoose: te,
					onRemove: (e) => {
						if (!L.current && !F.current) {
							let t = B.current.filter((t) => t.id !== e);
							B.current = t, C(t), t.length || (I.current = null);
						}
					}
				}),
				!!S.length && /* @__PURE__ */ a("div", {
					className: "bu-file-tools",
					children: [/* @__PURE__ */ i("button", {
						className: "bu-primary",
						type: "button",
						disabled: !!v,
						onClick: () => void re(),
						children: v === "upload" ? "Uploading…" : E || O ? "Retry same upload" : "Upload files"
					}), /* @__PURE__ */ i("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !!v || E,
						onClick: () => void ne(),
						children: "Remove selected files"
					})]
				})
			]
		}),
		/* @__PURE__ */ a("div", {
			className: "bu-file-count",
			children: [/* @__PURE__ */ a("label", { children: [/* @__PURE__ */ i("input", {
				type: "checkbox",
				checked: G,
				disabled: !W || !!v,
				onChange: J
			}), " Select all"] }), /* @__PURE__ */ a("span", { children: [
				H.length,
				" of ",
				e.length,
				" files"
			] })]
		}),
		H.length ? /* @__PURE__ */ i("ul", {
			className: "bu-workspace-list bu-file-" + m,
			children: H.map((e) => /* @__PURE__ */ a("li", { children: [
				/* @__PURE__ */ i("label", {
					className: "bu-file-check",
					children: /* @__PURE__ */ i("input", {
						type: "checkbox",
						checked: g.has(e.id),
						disabled: !!v,
						onChange: () => ee(e.id),
						"aria-label": "Select " + e.fileName
					})
				}),
				/* @__PURE__ */ i("div", {
					className: "bu-file-type",
					children: Fi.has(e.mimeType) ? /* @__PURE__ */ i(Re, {
						size: 30,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ i(Ce, {
						size: 30,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ a("div", {
					className: "bu-workspace-meta",
					children: [
						/* @__PURE__ */ i("strong", { children: e.fileName }),
						/* @__PURE__ */ a("small", { children: [
							Pi(e.sizeBytes),
							" · ",
							e.authorName
						] }),
						/* @__PURE__ */ i("small", { children: /* @__PURE__ */ i("time", {
							dateTime: e.createdAt,
							children: Ni.format(new Date(e.createdAt))
						}) })
					]
				}),
				/* @__PURE__ */ a("div", {
					className: "bu-file-actions",
					children: [
						Ri(e) && /* @__PURE__ */ i("button", {
							type: "button",
							className: "bu-icon",
							disabled: !!v,
							"aria-label": "Preview " + e.fileName,
							onClick: () => void X([e], "preview"),
							children: /* @__PURE__ */ i(ye, { size: 18 })
						}),
						/* @__PURE__ */ i("button", {
							className: "bu-icon",
							type: "button",
							disabled: !!v,
							"aria-label": "Download " + e.fileName,
							onClick: () => void X([e], "download"),
							children: /* @__PURE__ */ i(pe, { size: 18 })
						}),
						e.updateId && d && /* @__PURE__ */ i("button", {
							className: "bu-secondary",
							type: "button",
							disabled: !!v,
							onClick: () => d(e.updateId),
							children: "Open update"
						})
					]
				})
			] }, e.id))
		}) : /* @__PURE__ */ a("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ i(Ce, { size: 32 }),
				/* @__PURE__ */ i("h3", { children: n ? "No matching files" : "Drag & drop or add files here" }),
				/* @__PURE__ */ i("p", { children: n ? "Try a different search." : "Upload, comment and review all files in this item to easily collaborate in context" })
			]
		}),
		j && l ? /* @__PURE__ */ i(Pr, {
			file: j.file,
			focusId: f?.fileId === j.file.id ? f.commentId : void 0,
			url: j.url,
			text: j.text,
			pdfBlob: j.pdfBlob,
			current: o,
			close: Y,
			callbacks: {
				...l,
				onChanged: () => {
					l.onChanged?.(), u();
				}
			},
			canEdit: r
		}, j.file.id) : j && /* @__PURE__ */ a("section", {
			className: "bu-file-preview",
			"aria-label": "File preview",
			children: [/* @__PURE__ */ a("header", { children: [/* @__PURE__ */ i("strong", { children: j.file.fileName }), /* @__PURE__ */ i("button", {
				className: "bu-icon",
				type: "button",
				"aria-label": "Close preview",
				onClick: Y,
				children: /* @__PURE__ */ i(Ht, { size: 20 })
			})] }), j.text === void 0 ? j.file.mimeType === "application/pdf" ? /* @__PURE__ */ i("iframe", {
				src: j.url,
				title: j.file.fileName,
				sandbox: ""
			}) : Ii.has(j.file.mimeType) ? /* @__PURE__ */ i("video", {
				src: j.url,
				controls: !0,
				playsInline: !0,
				preload: "metadata"
			}) : /* @__PURE__ */ i("img", {
				src: j.url,
				alt: j.file.fileName
			}) : /* @__PURE__ */ i("pre", { children: j.text })]
		}),
		!!v && v !== "upload" && /* @__PURE__ */ i("p", {
			className: "bu-feedback",
			role: "status",
			children: v === "archive" ? "Preparing ZIP…" : v === "cleanup" ? "Removing pending files…" : "Reading signed file…"
		}),
		b && /* @__PURE__ */ i("p", {
			className: "bu-feedback",
			role: "status",
			children: b
		})
	] });
}
// frontend/board/collaboration/ui/board-item-activity-log.ts
var Vi = {
	query: "",
	person: "",
	eventType: "",
	column: "",
	group: "",
	from: "",
	through: ""
};
function Hi(e) {
	return e.actorId ? "id:" + e.actorId : "name:" + e.actorName;
}
function Ui(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) t.has(Hi(n)) || t.set(Hi(n), n.actorName);
	let n = /* @__PURE__ */ new Map();
	for (let e of t.values()) n.set(e, (n.get(e) ?? 0) + 1);
	return [...t].map(([e, t]) => ({
		key: e,
		label: (n.get(t) ?? 0) > 1 ? t + (e.startsWith("id:") ? " · " + e.slice(-8) : " · identity unavailable") : t
	})).sort((e, t) => e.label.localeCompare(t.label) || e.key.localeCompare(t.key));
}
function Wi(e, t) {
	return [...new Set(e.map((e) => e[t] ?? "").filter(Boolean))].sort((e, t) => e.localeCompare(t));
}
function Gi(e) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) return NaN;
	let t = Date.parse(e + "T00:00:00Z");
	return !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== e ? NaN : Date.parse(e + "T00:00:00+08:00");
}
function Ki(e) {
	let t = e.from ? Gi(e.from) : -Infinity, n = e.through ? Gi(e.through) : Infinity;
	return !Number.isNaN(t) && !Number.isNaN(n) && t <= n;
}
function qi(e) {
	return (e.match(/:\d{2}\.(\d+)/)?.[1] ?? "").padEnd(9, "0").slice(3, 9);
}
function Ji(e, t) {
	return Date.parse(t.createdAt) - Date.parse(e.createdAt) || qi(t.createdAt).localeCompare(qi(e.createdAt)) || t.id.length - e.id.length || t.id.localeCompare(e.id);
}
function Yi(e, t = !1) {
	if (!e.change || !Object.hasOwn(e.change, "before") || !Object.hasOwn(e.change, "after")) return null;
	if (Object.hasOwn(e.change, "beforeJson") || Object.hasOwn(e.change, "afterJson")) {
		let t = e.change.beforeJson, n = e.change.afterJson;
		if (typeof t != "string" || typeof n != "string") return null;
		try {
			JSON.parse(t), JSON.parse(n);
		} catch {
			return null;
		}
		return {
			before: t,
			after: n
		};
	}
	try {
		let n = (e) => JSON.stringify(e, (e, t) => {
			if (t === void 0 || typeof t == "function" || typeof t == "symbol" || typeof t == "bigint" || typeof t == "number" && !Number.isFinite(t)) throw Error("Invalid recorded JSON value.");
			return t;
		}, t ? 2 : void 0), r = n(e.change.before), i = n(e.change.after);
		return typeof r == "string" && typeof i == "string" ? {
			before: r,
			after: i
		} : null;
	} catch {
		return null;
	}
}
function Xi(e) {
	let t = e.trim();
	if (t.startsWith("\"")) {
		let e = JSON.parse(t);
		return {
			text: e === "" ? "\"\"" : e,
			kind: e === "" ? "Empty text" : "Text"
		};
	}
	return t === "null" ? {
		text: e,
		kind: "Null"
	} : t === "true" || t === "false" ? {
		text: e,
		kind: "Boolean"
	} : t.startsWith("[") ? {
		text: e,
		kind: "Array"
	} : t.startsWith("{") ? {
		text: e,
		kind: "Object"
	} : {
		text: e,
		kind: "Number"
	};
}
var Zi = [
	"person",
	"eventType",
	"column",
	"group"
], Qi = (e, t) => t === "person" ? Hi(e) : t === "eventType" ? e.eventType : (t === "column" ? e.columnName : e.groupName) ?? "";
function $i(e, t) {
	if (!t) return !0;
	let n = Yi(e);
	return [
		e.message,
		e.eventType,
		e.actorName,
		e.columnName,
		e.groupName,
		n?.before,
		n?.after
	].join(" ").toLocaleLowerCase().includes(t);
}
function ea(e) {
	return {
		from: e.from ? Gi(e.from) : -Infinity,
		through: e.through ? Gi(e.through) + 864e5 : Infinity,
		valid: Ki(e)
	};
}
function ta(e, t) {
	return t.valid && e >= t.from && e < t.through;
}
function na(e, t) {
	let n = ea(t), r = t.query.trim().toLocaleLowerCase();
	return e.filter((e) => ta(Date.parse(e.createdAt), n) && $i(e, r) && Zi.every((n) => !t[n] || Qi(e, n) === t[n])).sort(Ji);
}
function ra(e) {
	return new Date(e + 288e5).toISOString().slice(0, 10);
}
function ia(e = Date.now()) {
	let t = ra(e), n = (t) => ra(e - (t - 1) * 864e5);
	return [
		{
			key: "all",
			label: "All dates",
			from: "",
			through: ""
		},
		{
			key: "today",
			label: "Today",
			from: t,
			through: t
		},
		{
			key: "week",
			label: "Last 7 days",
			from: n(7),
			through: t
		},
		{
			key: "month",
			label: "Last 30 days",
			from: n(30),
			through: t
		}
	];
}
function aa(e, t = Date.now()) {
	return ia(t).find((t) => t.from === e.from && t.through === e.through)?.key ?? "custom";
}
function oa(e, t, n = Date.now()) {
	let r = {
		person: Ui(e),
		eventType: Wi(e, "eventType").map((e) => ({
			key: e,
			label: e
		})),
		column: Wi(e, "columnName").map((e) => ({
			key: e,
			label: e
		})),
		group: Wi(e, "groupName").map((e) => ({
			key: e,
			label: e
		}))
	}, i = {}, a = {};
	for (let e of Zi) {
		let n = t[e];
		n && !r[e].some((e) => e.key === n) && r[e].push({
			key: n,
			label: e === "person" ? "Selected person (unavailable)" : n
		});
		let o = r[e].map((e) => ({
			...e,
			count: 0
		}));
		i[e] = {
			all: 0,
			options: o
		}, a[e] = new Map(o.map((e) => [e.key, e]));
	}
	let o = ia(n).map((e) => ({
		...e,
		count: 0
	})), s = o.map(ea), c = ea(t), l = t.query.trim().toLocaleLowerCase();
	for (let n of e) {
		if (!$i(n, l)) continue;
		let e = Date.parse(n.createdAt), r = Zi.map((e) => Qi(n, e)), u = Zi.map((e, n) => !t[e] || r[n] === t[e]);
		u.every(Boolean) && o.forEach((t, n) => {
			ta(e, s[n]) && t.count++;
		}), ta(e, c) && Zi.forEach((e, t) => {
			if (!u.every((e, n) => n === t || e)) return;
			i[e].all++;
			let n = a[e].get(r[t]);
			n && n.count++;
		});
	}
	return {
		...i,
		periods: o
	};
}
function sa(e) {
	return e.filter((e) => e.eventType === "item.cell_updated");
}
// frontend/board/collaboration/ui/board-item-activity-export.ts
var ca = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", la = (e) => e.replace(/_x[0-9a-f]{4}_/gi, (e) => "_x005F_" + e.slice(1)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, (e) => "_x" + e.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() + "_").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
function ua(e) {
	return [[
		"Timestamp (source)",
		"Person",
		"Column",
		"Change",
		"Event ID",
		"Previous value (JSON)",
		"New value (JSON)",
		"Value recording"
	], ...sa(e).sort(Ji).map((e) => {
		let t = Yi(e);
		return [
			e.createdAt,
			e.actorName,
			e.columnName ?? "",
			e.message || e.eventType,
			e.id,
			t?.before ?? "",
			t?.after ?? "",
			t ? "Recorded" : "Not recorded"
		];
	})];
}
function da(e) {
	let t = ua(e);
	if (t.length > 1048576) throw Error("The activity exceeds Excel's worksheet row limit.");
	if (t.some((e) => e.some((e) => e.length > 32767))) throw Error("An activity value exceeds Excel's cell character limit.");
	let n = t.map((e, t) => {
		let n = t + 1;
		return "<row r=\"" + n + "\">" + e.map((e, t) => "<c r=\"" + String.fromCharCode(65 + t) + n + "\" t=\"inlineStr\"><is><t xml:space=\"preserve\">" + la(e) + "</t></is></c>").join("") + "</row>";
	}).join(""), r = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>", i = r + "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">" + "<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>" + "<cols><col min=\"1\" max=\"1\" width=\"32\" customWidth=\"1\"/><col min=\"2\" max=\"3\" width=\"24\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"44\" customWidth=\"1\"/><col min=\"5\" max=\"5\" width=\"24\" customWidth=\"1\"/><col min=\"6\" max=\"7\" width=\"42\" customWidth=\"1\"/><col min=\"8\" max=\"8\" width=\"20\" customWidth=\"1\"/></cols>" + "<sheetData>" + n + "</sheetData><autoFilter ref=\"A1:H" + t.length + "\"/></worksheet>";
	return ki({
		"[Content_Types].xml": Ti(r + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>"),
		"_rels/.rels": Ti(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"),
		"xl/workbook.xml": Ti(r + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Column changes\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>"),
		"xl/_rels/workbook.xml.rels": Ti(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>"),
		"xl/worksheets/sheet1.xml": Ti(i)
	}, { level: 6 });
}
// frontend/board/collaboration/ui/BoardItemActivityLog.tsx
var fa = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "medium",
	timeZone: "Asia/Manila"
});
function pa({ events: e, query: n, current: r }) {
	let [o, s] = (0, p.useState)(Vi), [c, l] = (0, p.useState)(""), [u, d] = (0, p.useState)(50), f = (0, p.useRef)(!0);
	(0, p.useEffect)(() => (f.current = !0, () => {
		f.current = !1;
	}), []);
	let m = {
		...o,
		query: n
	}, h = Math.floor((Date.now() + 288e5) / 864e5) * 864e5 - 288e5, g = (0, p.useMemo)(() => oa(e, {
		...o,
		query: n
	}, h), [
		e,
		o,
		n,
		h
	]), _ = aa(o, h), v = Ki(m), y = (0, p.useMemo)(() => na(e, {
		...o,
		query: n
	}), [
		e,
		o,
		n
	]);
	(0, p.useEffect)(() => d(50), [
		o,
		n,
		e
	]);
	let b = sa(y).length, x = Object.entries(o).some(([e, t]) => e !== "query" && t !== "");
	function S(e, t) {
		l(""), s((n) => ({
			...n,
			[e]: t
		}));
	}
	function C(e) {
		let t = g.periods.find((t) => t.key === e);
		t && (l(""), s((e) => ({
			...e,
			from: t.from,
			through: t.through
		})));
	}
	function w() {
		s(Vi), l("");
	}
	function T() {
		if (f.current && r() && b) {
			l("");
			try {
				let e = da(y);
				if (!f.current || !r()) return;
				let t = new Blob([new Uint8Array(e)], { type: ca }), n = URL.createObjectURL(t), i = document.createElement("a");
				i.href = n, i.download = "board-item-column-changes.xlsx";
				try {
					document.body.append(i), i.click();
				} finally {
					i.remove(), setTimeout(() => URL.revokeObjectURL(n), 3e4);
				}
			} catch {
				f.current && r() && l("The activity workbook could not be created. Try again after narrowing the filters.");
			}
		}
	}
	let E = (e, t) => e + " (" + t.toLocaleString("en-PH") + ")";
	return /* @__PURE__ */ a(t, { children: [
		/* @__PURE__ */ a("fieldset", {
			className: "bu-activity-filters",
			children: [
				/* @__PURE__ */ a("legend", { children: [/* @__PURE__ */ i(At, {
					size: 15,
					"aria-hidden": "true"
				}), " Filter activity"] }),
				/* @__PURE__ */ a("div", {
					className: "bu-activity-filter-grid",
					children: [
						/* @__PURE__ */ a("label", { children: ["Person", /* @__PURE__ */ a("select", {
							"aria-label": "Person",
							value: o.person,
							onChange: (e) => S("person", e.target.value),
							children: [/* @__PURE__ */ i("option", {
								value: "",
								children: E("Everyone", g.person.all)
							}), g.person.options.map((e) => /* @__PURE__ */ i("option", {
								value: e.key,
								children: E(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ a("label", { children: ["Event", /* @__PURE__ */ a("select", {
							"aria-label": "Event",
							value: o.eventType,
							onChange: (e) => S("eventType", e.target.value),
							children: [/* @__PURE__ */ i("option", {
								value: "",
								children: E("All events", g.eventType.all)
							}), g.eventType.options.map((e) => /* @__PURE__ */ i("option", {
								value: e.key,
								children: E(e.label, e.count)
							}, e.key))]
						})] }),
						g.column.options.length > 0 && /* @__PURE__ */ a("label", { children: ["Column", /* @__PURE__ */ a("select", {
							"aria-label": "Column",
							value: o.column,
							onChange: (e) => S("column", e.target.value),
							children: [/* @__PURE__ */ i("option", {
								value: "",
								children: E("All columns", g.column.all)
							}), g.column.options.map((e) => /* @__PURE__ */ i("option", {
								value: e.key,
								children: E(e.label, e.count)
							}, e.key))]
						})] }),
						g.group.options.length > 0 && /* @__PURE__ */ a("label", { children: ["Group", /* @__PURE__ */ a("select", {
							"aria-label": "Group",
							value: o.group,
							onChange: (e) => S("group", e.target.value),
							children: [/* @__PURE__ */ i("option", {
								value: "",
								children: E("All groups", g.group.all)
							}), g.group.options.map((e) => /* @__PURE__ */ i("option", {
								value: e.key,
								children: E(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ a("label", { children: ["Date range", /* @__PURE__ */ a("select", {
							"aria-label": "Date range",
							value: _,
							onChange: (e) => C(e.target.value),
							children: [g.periods.map((e) => /* @__PURE__ */ i("option", {
								value: e.key,
								children: E(e.label, e.count)
							}, e.key)), _ === "custom" && /* @__PURE__ */ i("option", {
								value: "custom",
								children: E("Custom range", y.length)
							})]
						})] }),
						/* @__PURE__ */ a("label", { children: ["From (Manila)", /* @__PURE__ */ i("input", {
							"aria-label": "From (Manila)",
							type: "date",
							value: o.from,
							max: o.through || void 0,
							onChange: (e) => S("from", e.target.value)
						})] }),
						/* @__PURE__ */ a("label", { children: ["Through (Manila)", /* @__PURE__ */ i("input", {
							"aria-label": "Through (Manila)",
							type: "date",
							value: o.through,
							min: o.from || void 0,
							onChange: (e) => S("through", e.target.value)
						})] })
					]
				}),
				/* @__PURE__ */ a("div", {
					className: "bu-activity-tools",
					children: [/* @__PURE__ */ i("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !x,
						onClick: w,
						children: "Reset filters"
					}), /* @__PURE__ */ a("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !b || !v,
						onClick: T,
						children: [/* @__PURE__ */ i(Q, {
							size: 17,
							"aria-hidden": "true"
						}), " Export to Excel"]
					})]
				}),
				/* @__PURE__ */ a("small", { children: [
					"Excel includes column changes only (",
					b.toLocaleString("en-PH"),
					" matching)."
				] }),
				!v && /* @__PURE__ */ i("p", {
					role: "alert",
					className: "bu-feedback",
					children: "Choose a valid date range."
				})
			]
		}),
		/* @__PURE__ */ a("p", {
			className: "bu-activity-count",
			role: "status",
			children: [
				y.length.toLocaleString("en-PH"),
				" of ",
				e.length.toLocaleString("en-PH"),
				" recorded events · Newest first"
			]
		}),
		y.length > 0 ? /* @__PURE__ */ i("ol", {
			className: "bu-workspace-list bu-activity-list",
			children: y.slice(0, u).map((e) => /* @__PURE__ */ a("li", { children: [/* @__PURE__ */ i(A, {
				size: 18,
				"aria-hidden": "true"
			}), /* @__PURE__ */ a("div", {
				className: "bu-workspace-meta",
				children: [
					/* @__PURE__ */ i("strong", { children: e.actorName }),
					/* @__PURE__ */ i("p", { children: e.message || e.eventType }),
					/* @__PURE__ */ i(ma, { event: e }),
					/* @__PURE__ */ i("small", { children: [
						e.eventType,
						e.columnName,
						e.groupName
					].filter(Boolean).join(" · ") }),
					/* @__PURE__ */ i("small", { children: /* @__PURE__ */ a("time", {
						dateTime: e.createdAt,
						title: e.createdAt,
						children: [fa.format(new Date(e.createdAt)), " PHT"]
					}) })
				]
			})] }, e.id))
		}) : /* @__PURE__ */ a("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ i(A, {
					size: 32,
					"aria-hidden": "true"
				}),
				/* @__PURE__ */ i("h3", { children: x || n.trim() ? "No matching activity" : "No recorded item activity" }),
				/* @__PURE__ */ i("p", { children: x || n.trim() ? "Try different filters or search." : "Signed item changes appear here." })
			]
		}),
		y.length > u && /* @__PURE__ */ i("div", {
			className: "bu-state",
			children: /* @__PURE__ */ i("button", {
				className: "bu-secondary",
				type: "button",
				onClick: () => d((e) => e + 50),
				children: "Load earlier activity"
			})
		}),
		c && /* @__PURE__ */ i("p", {
			className: "bu-feedback",
			role: "status",
			children: c
		})
	] });
}
function ma({ event: e }) {
	let t = Yi(e, !0);
	if (!t) return e.eventType === "item.cell_updated" || e.eventType === "item.updated" ? /* @__PURE__ */ i("small", {
		className: "bu-activity-unrecorded",
		children: "Previous/new value not recorded"
	}) : null;
	let n = Xi(t.before), r = Xi(t.after);
	return /* @__PURE__ */ a("div", {
		className: "bu-activity-change",
		role: "group",
		"aria-label": "Recorded value change",
		children: [
			/* @__PURE__ */ a("div", { children: [/* @__PURE__ */ a("span", { children: ["Previous · ", n.kind] }), /* @__PURE__ */ i("code", { children: n.text })] }),
			/* @__PURE__ */ i(P, {
				size: 16,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ a("div", { children: [/* @__PURE__ */ a("span", { children: ["New · ", r.kind] }), /* @__PURE__ */ i("code", { children: r.text })] })
		]
	});
}
// frontend/board/collaboration/ui/BoardItemWorkspaceTabs.tsx
function ha({ tab: e, visible: n, load: r, read: o, upload: s, comments: c, current: l, canEdit: u, openUpdate: d, target: f }) {
	let m = (0, p.useRef)(n);
	(0, p.useEffect)(() => {
		n && !m.current && v((e) => e + 1), m.current = n;
	}, [n]);
	let [h, g] = (0, p.useState)(null), [_, v] = (0, p.useState)(0), [y, b] = (0, p.useState)(!1), [x, S] = (0, p.useState)(!0), [C, w] = (0, p.useState)(""), [T, E] = (0, p.useState)("");
	(0, p.useEffect)(() => {
		let e = !0;
		return S(!0), b(!1), r().then((t) => {
			e && l() && g(t);
		}).catch(() => {
			e && l() && b(!0);
		}).finally(() => {
			e && l() && S(!1);
		}), () => {
			e = !1;
		};
	}, [
		_,
		r,
		l
	]);
	let D = e === "files";
	return /* @__PURE__ */ a("section", {
		"aria-label": D ? "Item files" : "Item activity log",
		className: "bu-workspace-panel",
		hidden: !n,
		children: [
			/* @__PURE__ */ a("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ i("h3", { children: D ? "Files" : "Activity log" }), /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": D ? "Refresh files" : "Refresh activity",
					disabled: x,
					onClick: () => v((e) => e + 1),
					children: /* @__PURE__ */ i(bt, {
						size: 17,
						"aria-hidden": "true"
					})
				})]
			}),
			/* @__PURE__ */ a("label", {
				className: "bu-workspace-search",
				children: [/* @__PURE__ */ i(wt, {
					size: 17,
					"aria-hidden": "true"
				}), /* @__PURE__ */ i("input", {
					type: "search",
					"aria-label": D ? "Search files" : "Search activity",
					placeholder: D ? "Search files" : "Search activity",
					value: D ? C : T,
					onChange: (e) => (D ? w : E)(e.target.value),
					maxLength: 160
				})]
			}),
			x && /* @__PURE__ */ a("div", {
				className: "bu-state",
				role: "status",
				children: [
					"Loading ",
					D ? "signed files" : "signed activity",
					"…"
				]
			}),
			y && /* @__PURE__ */ a("div", {
				className: "bu-state",
				role: "status",
				children: [/* @__PURE__ */ a("p", { children: [D ? "Files" : "Activity", " could not be loaded."] }), /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => v((e) => e + 1),
					children: "Retry"
				})]
			}),
			h && /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("div", {
				hidden: y || !D,
				children: /* @__PURE__ */ i(Bi, {
					target: f,
					files: h.files,
					query: C,
					canAttach: !y && !x && h.canAttach === !0 && u(),
					current: l,
					read: o,
					upload: s,
					comments: c,
					refresh: () => v((e) => e + 1),
					openUpdate: d
				})
			}), /* @__PURE__ */ i("div", {
				hidden: y || D,
				children: /* @__PURE__ */ i(pa, {
					events: h.activity,
					query: T,
					current: l
				})
			})] })
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdatesDrawer.tsx
var ga = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function _a(e) {
	return e.trim().split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase();
}
function va(e) {
	return e.totalCount ?? (e.paged ? "…" : String(e.updates.length) + (e.hasMore ? "+" : ""));
}
function ya(e) {
	let [n, r] = (0, p.useState)(null), [o, s] = (0, p.useState)(!1), [c, l] = (0, p.useState)(""), u = (0, p.useRef)(!1);
	async function d(t) {
		if (!u.current && e.current() && e.subscribeItem) {
			u.current = !0, s(!0), l("");
			try {
				let n = await e.subscribeItem(t);
				e.current() && (r((e) => e && {
					...e,
					itemSubscription: n
				}), l(n ? "Item followed." : "Item unfollowed."));
			} catch {
				e.current() && l("Subscription not confirmed. Retry.");
			} finally {
				u.current = !1, e.current() && s(!1);
			}
		}
	}
	let [f, m] = (0, p.useState)(!1), [h, g] = (0, p.useState)(0), [_, v] = (0, p.useState)(""), [y, b] = (0, p.useState)([]), [x, S] = (0, p.useState)(0), [C, w] = (0, p.useState)(null), [T, E] = (0, p.useState)(!1), [D, O] = (0, p.useState)(!1), [k, j] = (0, p.useState)(!1), [M, N] = (0, p.useState)(!1), [P, F] = (0, p.useState)(!1), L = (0, p.useRef)(D);
	L.current = D;
	let R = (0, p.useRef)(!1), [z, V] = (0, p.useState)(!1), [U, W] = (0, p.useState)(null), [G, K] = (0, p.useState)([]), q = (0, p.useRef)(G);
	q.current = G;
	let [ee, J] = (0, p.useState)(""), [Y, te] = (0, p.useState)(!1), [ne, re] = (0, p.useState)(void 0), X = (0, p.useRef)(null), ie = (0, p.useRef)(!1), ae = (0, p.useRef)(!1), [oe, se] = (0, p.useState)(""), [ce, le] = (0, p.useState)(!1), [ue, de] = (0, p.useState)(null), [fe, pe] = (0, p.useState)(null), [me, ge] = (0, p.useState)(() => /* @__PURE__ */ new Set()), [_e, ve] = (0, p.useState)(null), [ye, Z] = (0, p.useState)(""), be = (0, p.useRef)(null), xe = (0, p.useRef)(null), Q = (0, p.useRef)(null), Se = (0, p.useRef)(void 0), Ce = (0, p.useRef)(!1), we = (0, p.useRef)(!1), [$, Te] = (0, p.useState)(!1), [De, Oe] = (0, p.useState)(!1), [ke, Ae] = (0, p.useState)(""), [je, Me] = (0, p.useState)(!1), [Ne, Pe] = (0, p.useState)(!1), [Fe, Ie] = (0, p.useState)("updates"), [Le, Re] = (0, p.useState)(null), [ze, Be] = (0, p.useState)(), Ve = (0, p.useCallback)((e) => {
		Be((t) => ({
			...e,
			serial: (t?.serial ?? 0) + 1
		})), Re("files"), Ie("files");
	}, []), [He, Ue] = (0, p.useState)(!1), [We, Ge] = (0, p.useState)(0), [qe, Je] = (0, p.useState)(!1), [Ye, Ze] = (0, p.useState)(null), $e = (0, p.useRef)(null), et = (t) => {
		let n = Math.max(420, Math.floor(Math.min(window.innerWidth - 48, 1100) / 20) * 20), r = Math.max(420, Math.min(n, Math.round(t / 20) * 20));
		Ze(r), e.resize(r);
	}, tt = (0, p.useRef)(!1), nt = (0, p.useRef)(!1), rt = (0, p.useRef)(null), it = (0, p.useRef)(null), at = (0, p.useRef)(/* @__PURE__ */ new Set()), ot = Array.from(_).length, st = n?.status === "VERIFIED_READ", ct = st && n.canPost && e.canEdit();
	we.current = $ || De || He || !ct;
	let lt = z ? !!U && !oe && !ce : !!_.trim() && ot <= 46e3, ut = G.length > 0 && (z ? !U && !oe && !ce : !_.trim()), dt = lt || ut, ft = n?.pinnedUpdate, pt = (0, p.useMemo)(() => n ? [
		...!D && C ? [{
			...n.updates.find((e) => e.id === C.id) || C,
			focusReply: C.focusReply
		}] : [],
		...!D && ft && ft.id !== C?.id ? [n.updates.find((e) => e.id === ft.id) || ft] : [],
		...n.updates.filter((e) => D || e.id !== C?.id && e.id !== ft?.id)
	] : [], [
		n,
		D,
		C,
		ft
	]), mt = (0, p.useCallback)(async (t, n, r) => {
		if (!e.management || R.current || nt.current || tt.current || Ce.current || !e.current()) throw Error("Another update action is in progress.");
		R.current = !0, F(!0);
		try {
			return await e.management.manage(t, n, r);
		} finally {
			R.current = !1, e.current() && F(!1);
		}
	}, [e]), ht = (0, p.useCallback)((t, n) => {
		let i = "deleted" in t, a = (e) => e.id === t.id && !i ? {
			...e,
			...t,
			focusReply: e.focusReply
		} : n === "pin" && !i && t.management?.pinned && e.management ? {
			...e,
			management: {
				...e.management,
				pinned: !1
			}
		} : e;
		r((e) => {
			if (!e) return e;
			let r = e.updates.filter((e) => !(e.id === t.id && (i || D && !i && t.management?.bookmarked === !1))).map(a), o = n === "pin" && !i && t.management?.pinned ? t : e.pinnedUpdate?.id === t.id ? i || !i && !t.management?.pinned ? null : a(e.pinnedUpdate) : e.pinnedUpdate;
			return {
				...e,
				updates: r,
				pinnedUpdate: o,
				totalCount: i ? void 0 : e.totalCount
			};
		}), w((e) => e && (i && e.id === t.id ? null : a(e))), i && (e.onCount("", null), e.load(!1).then((t) => {
			e.current() && L.current === D && t.status === "VERIFIED_READ" && (r((e) => e && {
				...e,
				totalCount: t.totalCount,
				pinnedUpdate: D ? e.pinnedUpdate : t.pinnedUpdate,
				updates: D || e.updates.length ? e.updates : t.updates,
				hasMore: D || e.updates.length ? e.hasMore : t.hasMore
			}), e.onCount(va(t), t.updates[0]?.createdAt ?? null));
		}).catch(() => {
			e.current() && Ae("Update deleted. The total could not be refreshed.");
		}));
	}, [e, D]);
	(0, p.useEffect)(() => {
		n?.attachmentsEnabled && e.prepareAttachmentStyle();
	}, [n?.attachmentsEnabled, e]), (0, p.useEffect)(() => () => {
		X.current && ie.current && !tt.current && e.cleanupAttachments(X.current).catch(() => {});
	}, [e]);
	function gt(t) {
		if (!ct || we.current || Y) return [];
		J("");
		try {
			let n = e.selectAttachments(t), r = [...q.current, ...n];
			if (r.length > 20) throw Error("Choose up to 20 files for this update.");
			return X.current ||= crypto.randomUUID(), q.current = r, K(r), n;
		} catch (e) {
			return J(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	async function _t(t) {
		if (!($ || De || He || Y)) {
			if (J(""), vn(U?.document).includes(t)) J("Remove the inline image in the editor before removing the file.");
			else {
				if (X.current && ie.current) {
					if (!ae.current) return;
					te(!0);
					try {
						await e.cleanupAttachments(X.current, [t]);
					} catch {
						e.current() && J("Pending upload could not be removed. Retry before changing the draft.");
						return;
					} finally {
						e.current() && te(!1);
					}
				}
				e.current() && K((e) => e.filter((e) => e.id !== t));
			}
		}
	}
	(0, p.useEffect)(() => {
		n?.richEnabled && e.prepareRichStyle();
	}, [n?.richEnabled, e]), (0, p.useEffect)(() => {
		if (!z || !ct || D) return;
		let t = !0;
		return le(!0), e.loadRichEditor().then((r) => {
			t && e.current() && be.current && (Q.current = r.mountBoardUpdateRichEditor(be.current, {
				initialDocument: Se.current,
				autoFocus: !0,
				onInsertImages: n?.attachmentsEnabled ? (e) => gt(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => xn(q.current, e),
				onMentionTrigger: n?.mentionsEnabled ? () => S((e) => e + 1) : void 0,
				disabled: we.current,
				onChange: (n, r) => {
					t && e.current() && (W(n), se(r), (n || !r) && v(n?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					Z(""), ve(() => e);
				}
			}), le(!1));
		}).catch(() => {
			t && e.current() && (le(!1), V(!1), Ae("The formatting editor could not load. Your text is still here."));
		}), () => {
			t = !1, Q.current?.dispose(), Q.current = null;
		};
	}, [
		z,
		ct,
		D,
		e
	]), (0, p.useEffect)(() => Q.current?.setDisabled($ || De || He || !ct), [
		$,
		De,
		He,
		ct
	]), (0, p.useEffect)(() => {
		if (!n?.socialEnabled || !e.social || Fe !== "updates" || !it.current || !e.current()) return;
		let t = /* @__PURE__ */ new Set(), i, a = !0, o = () => {
			if (!a || !e.current() || document.visibilityState !== "visible") return;
			let n = [...t].filter((e) => !at.current.has(e)).slice(0, 50);
			t.clear(), n.length && (n.forEach((e) => at.current.add(e)), e.social.markSeen(n).then((t) => {
				if (!a || !e.current()) return;
				let n = new Map(t.map((e) => [e.id, e.social]));
				w((e) => {
					let t = e && n.get(e.id);
					return e?.social && t ? {
						...e,
						social: {
							...e.social,
							seenCount: t.seenCount,
							seenByMe: t.seenByMe
						}
					} : e;
				}), r((e) => {
					let t = (e) => {
						let t = n.get(e.id);
						return t && e.social ? {
							...e,
							social: {
								...e.social,
								seenCount: t.seenCount,
								seenByMe: t.seenByMe
							}
						} : e;
					};
					return e && {
						...e,
						pinnedUpdate: e.pinnedUpdate ? t(e.pinnedUpdate) : e.pinnedUpdate,
						updates: e.updates.map((e) => {
							let t = n.get(e.id);
							return t && e.social ? {
								...e,
								social: {
									...e.social,
									seenCount: t.seenCount,
									seenByMe: t.seenByMe
								}
							} : e;
						})
					};
				});
			}).catch(() => {}));
		}, s = new IntersectionObserver((e) => {
			for (let n of e) if (n.isIntersecting) {
				let e = n.target.dataset.buSeenId;
				e && !at.current.has(e) && t.add(e);
			}
			t.size && (i && clearTimeout(i), i = setTimeout(o, 250));
		}, {
			root: it.current,
			threshold: .5
		});
		return it.current.querySelectorAll("[data-bu-seen-id]").forEach((e) => s.observe(e)), () => {
			a = !1, s.disconnect(), i && clearTimeout(i);
		};
	}, [
		n?.updates.filter((e) => e.social && !e.social.seenByMe).map((e) => e.id).join(","),
		C?.id,
		ft?.id,
		n?.socialEnabled,
		Fe,
		D,
		e
	]);
	let vt = (0, p.useCallback)((e, t, n) => {
		w((r) => r?.id === e && r.social ? {
			...r,
			social: n === "reply" ? {
				...r.social,
				replyCount: t.replyCount
			} : {
				...r.social,
				reactions: t.reactions,
				myReaction: t.myReaction
			}
		} : r), r((r) => r && {
			...r,
			pinnedUpdate: r.pinnedUpdate?.id === e && r.pinnedUpdate.social ? {
				...r.pinnedUpdate,
				social: n === "reply" ? {
					...r.pinnedUpdate.social,
					replyCount: t.replyCount
				} : {
					...r.pinnedUpdate.social,
					reactions: t.reactions,
					myReaction: t.myReaction
				}
			} : r.pinnedUpdate,
			updates: r.updates.map((r) => r.id === e && r.social ? {
				...r,
				social: n === "reply" ? {
					...r.social,
					replyCount: t.replyCount
				} : {
					...r.social,
					reactions: t.reactions,
					myReaction: t.myReaction
				}
			} : r)
		});
	}, []);
	(0, p.useEffect)(() => {
		if (!e.loadMentionTarget) return;
		let t = !0;
		return e.loadMentionTarget().then((n) => {
			t && e.current() && (w(n), n.fileAnnotation && Ve(n.fileAnnotation));
		}).catch(() => {
			t && e.current() && E(!0);
		}), () => {
			t = !1;
		};
	}, [e]);
	function yt() {
		if (!ct || $ || De || He || z || !n?.richEnabled) return;
		let e = {
			type: "doc",
			content: _.split(/\r?\n/).map((e) => ({
				type: "paragraph",
				content: e ? [{
					type: "text",
					text: e
				}] : []
			}))
		};
		Se.current = e;
		try {
			W(_n(e)), se("");
		} catch {
			W(null), se(_.trim() ? "Update must contain 1–46000 characters." : "");
		}
		V(!0);
	}
	let bt = (0, p.useCallback)(async (t, n, i) => {
		if (!(!ct || !e.current() || Ce.current || tt.current || nt.current || R.current || me.has(t.id) || !t.updatedAt)) {
			Ce.current = !0, de(t.id), pe(null);
			try {
				let a = await e.toggleChecklist(t, n, i);
				if (!e.current()) return;
				r((e) => e && {
					...e,
					pinnedUpdate: e.pinnedUpdate?.id === a.id ? {
						...e.pinnedUpdate,
						...a
					} : e.pinnedUpdate,
					updates: e.updates.map((e) => e.id === a.id ? {
						...e,
						...a
					} : e)
				}), w((e) => e?.id === a.id ? {
					...e,
					...a
				} : e), pe({
					id: t.id,
					message: "Checklist updated."
				});
			} catch {
				e.current() && (ge((e) => new Set(e).add(t.id)), pe({
					id: t.id,
					message: "Checklist change not confirmed. Reopen the item to verify the saved state."
				}));
			} finally {
				Ce.current = !1, e.current() && de(null);
			}
		}
	}, [
		e,
		ct,
		me
	]);
	(0, p.useEffect)(() => {
		e.current() && rt.current?.focus({ preventScroll: !0 });
	}, [e]), (0, p.useEffect)(() => {
		let t = !0;
		return m(!1), Pe(!1), r(null), e.load(D).then((n) => {
			t && e.current() && (r(n), n.managementEnabled && N(!0), n.status === "VERIFIED_READ" && e.onCount(va(n), D ? void 0 : n.updates[0]?.createdAt ?? null));
		}).catch(() => {
			t && e.current() && m(!0);
		}), () => {
			t = !1;
		};
	}, [
		h,
		D,
		e
	]);
	async function xt(t) {
		if (t.preventDefault(), t.stopPropagation(), !(!ct || He || !e.current() || tt.current || nt.current || R.current || D || De && !G.length && !y.length || Y || !dt || Ce.current)) {
			tt.current = !0, Te(!0), Ae("Posting update…");
			try {
				let t;
				if ((G.length || y.length) && !X.current && (X.current = crypto.randomUUID()), G.length && X.current) ie.current = !0, ae.current = !1, re({
					done: 0,
					total: G.length
				}), t = await e.postFiles(_, z ? U : null, X.current, G, (t, n) => {
					e.current() && re({
						done: t,
						total: n
					});
				}, y.map((e) => e.id));
				else if (y.length && X.current && e.postMention) t = await e.postMention(_, z ? U : null, X.current, y.map((e) => e.id));
				else if (y.length) throw Error("Mention posting unavailable");
				else t = await (z && U ? e.postRich(U) : e.post(_));
				if (!e.current()) return;
				if (t.authorId !== e.actorId) throw Error("Unexpected update author");
				let i = [t, ...n.updates.filter((e) => e.id !== t.id)], a = {
					...n,
					updates: i,
					totalCount: void 0
				};
				if (r(a), v(""), V(!1), W(null), se(""), ve(null), K([]), b([]), re(void 0), X.current = null, ie.current = !1, ae.current = !1, Oe(!1), Ae("Update posted."), n.paged) {
					e.onCount("", t.createdAt);
					try {
						let t = await e.load(!1);
						if (!e.current()) return;
						t.status === "VERIFIED_READ" && t.totalCount !== void 0 && (r((e) => e && {
							...e,
							totalCount: t.totalCount,
							canPost: t.canPost,
							pinnedUpdate: t.pinnedUpdate,
							updates: e.updates.map((e) => {
								let n = t.updates.find((t) => t.id === e.id);
								return n ? {
									...e,
									...n
								} : e;
							})
						}), e.onCount(t.totalCount, t.updates[0]?.createdAt ?? null));
					} catch {
						e.current() && Ae("Update posted. The total could not be refreshed.");
					}
				} else e.onCount(va(a), D ? void 0 : a.updates[0]?.createdAt ?? null);
			} catch (t) {
				e.current() && (G.length && t?.attachmentStage === !0 ? (ae.current = !0, Oe(!1), Ae("Files could not be verified. Your draft and selected files are retained; retry to continue.")) : (Oe(!0), Ae(G.length || y.length ? "Update not confirmed. Retry the same request safely or reopen the item to verify. Your draft is retained." : "Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.")));
			} finally {
				tt.current = !1, e.current() && Te(!1);
			}
		}
	}
	async function St() {
		if (n?.paged && n.hasMore && n.updates.length && e.current() && !nt.current && !tt.current && !Ce.current && !R.current) {
			nt.current = !0, Me(!0), Pe(!1);
			try {
				let t = await e.loadMore(n.updates[n.updates.length - 1], D);
				if (!e.current()) return;
				if (t.status !== "VERIFIED_READ" || !t.paged) throw Error("History unavailable");
				let i = new Set(n.updates.map((e) => e.id));
				if (t.updates.some((e) => i.has(e.id))) throw Error("Overlapping history page");
				let a = {
					...t,
					pinnedUpdate: n.pinnedUpdate,
					updates: [...n.updates, ...t.updates]
				};
				r(a), e.onCount(va(a), D ? void 0 : a.updates[0]?.createdAt ?? null);
			} catch {
				e.current() && Pe(!0);
			} finally {
				nt.current = !1, e.current() && Me(!1);
			}
		}
	}
	let Ct = (0, p.useMemo)(() => n ? /* @__PURE__ */ i("ol", {
		className: "bu-feed",
		children: pt.map((t) => {
			let r = e.authorNames[t.authorId] || (t.authorId === e.actorId ? "You" : "Board member"), o = new Date(t.createdAt), s = t.richContent ? /* @__PURE__ */ i(En, {
				document: t.richContent.document,
				body: t.body,
				resolveImage: (n) => bn(t.attachments, n, e.social?.previewAttachment),
				toggle: ct && !$ && !je && !P && !ue && !me.has(t.id) && t.updatedAt ? (e, n) => void bt(t, e, n) : void 0
			}) : /* @__PURE__ */ i("p", {
				className: "bu-body",
				children: t.body
			});
			return /* @__PURE__ */ a("li", {
				className: "bu-card" + (C?.id === t.id ? " bu-mention-focus" : ""),
				children: [
					/* @__PURE__ */ a("div", {
						className: "bu-card-header",
						"data-bu-seen-id": t.social && !t.social.seenByMe ? t.id : void 0,
						children: [/* @__PURE__ */ i("span", {
							className: "bu-avatar",
							"aria-hidden": "true",
							children: _a(r)
						}), /* @__PURE__ */ a("div", { children: [
							/* @__PURE__ */ i("strong", { children: r }),
							/* @__PURE__ */ i("time", {
								dateTime: t.createdAt,
								title: ga.format(o),
								children: ga.format(o)
							}),
							t.updatedAt && Date.parse(t.updatedAt) > Date.parse(t.createdAt) && /* @__PURE__ */ i("small", {
								className: "bu-updated-label",
								title: ga.format(new Date(t.updatedAt)),
								children: "Updated"
							})
						] })]
					}),
					t.management && e.management && n.managementEnabled ? /* @__PURE__ */ i(gr, {
						entry: t,
						callbacks: {
							...e.management,
							manage: mt
						},
						current: e.current,
						canEdit: ct,
						locked: $ || je || P || !!ue,
						loadRichEditor: e.loadRichEditor,
						resolveImage: (n) => bn(t.attachments, n, e.social?.previewAttachment),
						onReceipt: ht,
						children: s
					}) : s,
					t.fileAnnotation && /* @__PURE__ */ a("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => Ve(t.fileAnnotation),
						children: [
							/* @__PURE__ */ i(Ee, { size: 16 }),
							" Open annotated file: ",
							t.fileAnnotation.fileName
						]
					}),
					/* @__PURE__ */ i(ur, { people: t.mentions }),
					!!t.attachments?.length && /* @__PURE__ */ i(An, {
						files: t.attachments,
						onDownload: e.downloadAttachment
					}),
					t.social && e.social && /* @__PURE__ */ i(hr, {
						id: t.id,
						summary: t.social,
						callbacks: {
							...e.social,
							mentionDirectory: n.mentionsEnabled ? e.social.mentionDirectory : void 0
						},
						focusReply: t.focusReply,
						scheduling: e.scheduling,
						boardId: e.boardId,
						itemId: e.itemId,
						loadRichEditor: e.loadRichEditor,
						downloadAttachment: e.downloadAttachment,
						canPost: ct,
						authorNames: e.authorNames,
						actorId: e.actorId,
						current: e.current,
						onSummary: (e, n) => vt(t.id, e, n)
					}),
					e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ i("div", {
						className: "bu-card-reminder",
						children: /* @__PURE__ */ i(cr, {
							kind: "reminder",
							callbacks: e.scheduling,
							build: (n, r) => ({
								id: n,
								dueAt: r,
								boardId: e.boardId,
								itemId: e.itemId,
								kind: "reminder",
								targetUpdateId: t.id,
								body: null,
								richContent: null,
								recipients: []
							}),
							onReceipt: () => Ge((e) => e + 1)
						})
					}),
					fe?.id === t.id && /* @__PURE__ */ i("p", {
						role: "status",
						className: "bu-feedback",
						children: fe.message
					})
				]
			}, t.id);
		})
	}) : null, [
		n,
		pt,
		e,
		C?.id,
		ct,
		$,
		je,
		P,
		ue,
		me,
		fe,
		bt,
		mt,
		ht,
		vt,
		Ve
	]);
	return /* @__PURE__ */ a(t, { children: [
		!qe && /* @__PURE__ */ i("div", {
			role: "separator",
			className: "bu-resize-handle",
			"aria-label": "Resize item workspace",
			"aria-orientation": "vertical",
			tabIndex: 0,
			"aria-valuemin": 420,
			"aria-valuemax": Math.max(420, Math.min(1100, window.innerWidth - 48)),
			"aria-valuenow": Ye ?? Math.min(700, Math.max(540, Math.round(window.innerWidth * .52))),
			onPointerDown: (e) => {
				e.preventDefault(), e.currentTarget.focus(), e.currentTarget.setPointerCapture(e.pointerId), $e.current = {
					x: e.clientX,
					width: e.currentTarget.parentElement.getBoundingClientRect().width
				};
			},
			onPointerMove: (e) => {
				$e.current && et($e.current.width + $e.current.x - e.clientX);
			},
			onPointerUp: () => {
				$e.current = null;
			},
			onPointerCancel: () => {
				$e.current = null;
			},
			onLostPointerCapture: () => {
				$e.current = null;
			},
			onKeyDown: (e) => {
				(e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.preventDefault(), et(e.currentTarget.parentElement.getBoundingClientRect().width + (e.key === "ArrowLeft" ? 40 : -40)));
			}
		}),
		/* @__PURE__ */ a("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ i("button", {
					ref: rt,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close item updates",
					onClick: e.close,
					children: /* @__PURE__ */ i(Ht, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ i("h2", {
					id: "board-updates-title",
					children: e.title
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-icon bu-expand",
					"aria-label": qe ? "Restore side panel" : "Expand updates",
					"aria-pressed": qe,
					onClick: () => {
						e.expand(!qe), Je(!qe);
					},
					children: i(qe ? Qe : Ke, {
						size: 19,
						"aria-hidden": "true"
					})
				})
			]
		}),
		/* @__PURE__ */ a("nav", {
			className: "bu-tabs",
			"aria-label": "Item views",
			children: [
				/* @__PURE__ */ a("span", {
					className: "bu-tab-with-menu",
					children: [
						/* @__PURE__ */ a("button", {
							type: "button",
							"aria-pressed": Fe === "updates",
							onClick: () => Ie("updates"),
							children: [
								/* @__PURE__ */ i(Xe, {
									size: 17,
									"aria-hidden": "true"
								}),
								" Updates",
								st && /* @__PURE__ */ i("span", {
									className: "bu-tab-count",
									children: va(n)
								})
							]
						}),
						M && /* @__PURE__ */ i("button", {
							type: "button",
							className: "bu-tab-menu-button",
							"aria-label": "Updates view options",
							"aria-haspopup": "menu",
							"aria-expanded": k,
							onClick: () => j((e) => !e),
							children: /* @__PURE__ */ i(he, {
								size: 16,
								"aria-hidden": "true"
							})
						}),
						M && k && /* @__PURE__ */ a("div", {
							className: "bu-tab-menu",
							"data-aps-dark-skip": "",
							role: "menu",
							"aria-label": "Show updates",
							children: [/* @__PURE__ */ i("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": !D,
								disabled: $ || He || je || P || !!ue || De,
								onClick: () => {
									j(!1), Ie("updates"), O(!1);
								},
								children: "All updates"
							}), /* @__PURE__ */ i("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": D,
								disabled: $ || He || je || P || !!ue || De,
								onClick: () => {
									j(!1), Ie("updates"), U && (Se.current = U.document), O(!0);
								},
								children: "Bookmarked updates"
							})]
						})
					]
				}),
				/* @__PURE__ */ a("button", {
					type: "button",
					"aria-pressed": Fe === "files",
					onClick: () => {
						Re("files"), Ie("files");
					},
					children: [/* @__PURE__ */ i(Ee, {
						size: 17,
						"aria-hidden": "true"
					}), " Files"]
				}),
				/* @__PURE__ */ a("button", {
					type: "button",
					"aria-pressed": Fe === "activity",
					onClick: () => {
						Re("activity"), Ie("activity");
					},
					children: [/* @__PURE__ */ i(A, {
						size: 17,
						"aria-hidden": "true"
					}), " Activity Log"]
				}),
				/* @__PURE__ */ a("button", {
					type: "button",
					"aria-pressed": Fe === "details",
					onClick: () => Ie("details"),
					children: [/* @__PURE__ */ i(I, {
						size: 17,
						"aria-hidden": "true"
					}), " Item details"]
				})
			]
		}),
		(e.scheduling || e.subscribeItem && typeof n?.itemSubscription == "boolean") && /* @__PURE__ */ a("div", {
			className: "bu-schedule-strip",
			children: [
				e.scheduling && /* @__PURE__ */ i("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": Fe === "scheduled",
					disabled: He,
					onClick: () => Ie(Fe === "scheduled" ? "updates" : "scheduled"),
					children: "Scheduled & reminders"
				}),
				e.subscribeItem && typeof n?.itemSubscription == "boolean" && /* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": n.itemSubscription,
					disabled: o || $ || je || P,
					onClick: () => void d(!n.itemSubscription),
					children: [
						n.itemSubscription ? /* @__PURE__ */ i(B, { size: 16 }) : /* @__PURE__ */ i(H, { size: 16 }),
						" ",
						n.itemSubscription ? "Unfollow item" : "Follow item"
					]
				}),
				c && /* @__PURE__ */ i("span", {
					className: "bu-feedback",
					role: "status",
					children: c
				})
			]
		}),
		/* @__PURE__ */ a("div", {
			className: "bu-scroll",
			ref: it,
			"data-board-updates-scroll": !0,
			children: [
				Fe === "scheduled" && e.scheduling && /* @__PURE__ */ i(lr, {
					callbacks: e.scheduling,
					openUpdate: e.openUpdate,
					refreshKey: We
				}),
				Le && /* @__PURE__ */ i(ha, {
					target: ze,
					tab: Le,
					visible: Fe === "files" || Fe === "activity",
					load: e.loadWorkspace,
					upload: e.uploadWorkspaceFiles,
					comments: e.fileComments ? {
						...e.fileComments,
						onChanged: () => g((e) => e + 1)
					} : void 0,
					read: (t) => e.readWorkspaceFiles(t.map((e) => {
						let t = pt.flatMap((e) => e.attachments ?? []).find((t) => t.id === e.id && t.storagePath === e.storagePath && t.sizeBytes === e.sizeBytes);
						return t && !e.sha256 ? {
							...e,
							sha256: t.sha256
						} : e;
					})),
					current: e.current,
					canEdit: e.canEdit,
					openUpdate: e.openUpdate && e.boardId && e.itemId ? (t) => e.openUpdate(e.boardId, e.itemId, t) : void 0
				}),
				/* @__PURE__ */ a("section", {
					"aria-label": "Item details",
					hidden: Fe !== "details",
					children: [/* @__PURE__ */ i("dl", {
						className: "bu-details",
						children: e.details.map((e) => /* @__PURE__ */ a("div", { children: [/* @__PURE__ */ i("dt", { children: e.label }), /* @__PURE__ */ i("dd", { children: e.value })] }, e.label))
					}), e.notes && /* @__PURE__ */ a("div", {
						className: "bu-notes",
						children: [/* @__PURE__ */ i("h3", { children: "Notes" }), /* @__PURE__ */ i("p", { children: e.notes })]
					})]
				}),
				/* @__PURE__ */ i("section", {
					"aria-label": "Item updates",
					hidden: Fe !== "updates",
					children: f ? /* @__PURE__ */ a("div", {
						className: "bu-state",
						role: "status",
						children: [
							/* @__PURE__ */ i("h3", { children: "Updates could not be loaded" }),
							/* @__PURE__ */ i("p", { children: "Check the connection and retry." }),
							/* @__PURE__ */ i("button", {
								className: "bu-secondary",
								type: "button",
								onClick: () => g((e) => e + 1),
								children: "Retry"
							})
						]
					}) : n ? st ? /* @__PURE__ */ a(t, { children: [
						ct && !D ? /* @__PURE__ */ a("form", {
							className: "bu-composer",
							onSubmit: xt,
							"aria-label": "New update",
							children: [
								z ? /* @__PURE__ */ a(t, { children: [
									ce && /* @__PURE__ */ i("p", {
										role: "status",
										children: "Loading formatting editor…"
									}),
									/* @__PURE__ */ i("div", { ref: be }),
									oe && /* @__PURE__ */ i("p", {
										role: "alert",
										className: "bu-feedback",
										children: oe
									}),
									_e && /* @__PURE__ */ a("div", {
										className: "bu-rich-link",
										children: [
											/* @__PURE__ */ a("label", { children: ["Link address ", /* @__PURE__ */ i("input", {
												type: "url",
												value: ye,
												onChange: (e) => Z(e.target.value)
											})] }),
											/* @__PURE__ */ i("button", {
												type: "button",
												className: "bu-secondary",
												disabled: !ye.trim(),
												onClick: () => {
													_e(ye.trim()) ? (ve(null), Z("")) : Ae("Enter a valid http, https or mailto link.");
												},
												children: "Apply link"
											}),
											/* @__PURE__ */ i("button", {
												type: "button",
												className: "bu-secondary",
												onClick: () => ve(null),
												children: "Cancel"
											})
										]
									})
								] }) : /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ i("label", {
									htmlFor: "board-update-body",
									className: "bu-sr",
									children: "Write an update"
								}), /* @__PURE__ */ i("textarea", {
									ref: xe,
									onClick: () => {
										n.richEnabled && yt();
									},
									id: "board-update-body",
									name: "body",
									value: _,
									placeholder: "Write an update and mention others with @",
									readOnly: $ || De || He,
									onChange: (e) => {
										let t = e.target.value;
										n.mentionsEnabled && /(^|\s)@$/.test(t) && !_.endsWith("@") ? (v(t.slice(0, -1)), S((e) => e + 1)) : v(t);
									},
									maxLength: Zt * 2
								})] }),
								(!z || n.mentionsEnabled && e.mentionDirectory || n.attachmentsEnabled) && /* @__PURE__ */ a("div", {
									className: "bu-composer-tools",
									role: "group",
									"aria-label": "Update composer tools",
									children: [
										!z && n.richEnabled && /* @__PURE__ */ a("button", {
											type: "button",
											className: "bu-secondary bu-format-trigger",
											title: "Format update",
											onClick: yt,
											disabled: $ || De || He,
											children: [/* @__PURE__ */ i(Mt, {
												size: 16,
												"aria-hidden": "true"
											}), /* @__PURE__ */ i("span", {
												className: "bu-tool-label",
												children: "Format update"
											})]
										}),
										!z && /* @__PURE__ */ i(Mn, {
											disabled: $ || De || He,
											label: "Update emojis",
											choose: (e) => {
												let t = xe.current?.selectionStart ?? _.length, n = xe.current?.selectionEnd ?? t;
												v(_.slice(0, t) + e + _.slice(n)), requestAnimationFrame(() => {
													xe.current?.focus(), xe.current?.setSelectionRange(t + e.length, t + e.length);
												});
											}
										}),
										n.mentionsEnabled && e.mentionDirectory && /* @__PURE__ */ i(dr, {
											people: y,
											onChange: b,
											find: e.mentionDirectory,
											disabled: $ || De || He,
											trigger: x
										}),
										n.attachmentsEnabled && /* @__PURE__ */ i(kn, {
											files: G,
											busy: $ || De || He || Y,
											progress: ne,
											onChoose: gt,
											onRemove: (e) => void _t(e)
										})
									]
								}),
								ee && /* @__PURE__ */ i("p", {
									role: "alert",
									className: "bu-feedback",
									children: ee
								}),
								/* @__PURE__ */ a("div", {
									className: "bu-composer-footer",
									children: [
										ot > 42e3 && /* @__PURE__ */ a("span", {
											className: "bu-counter",
											role: ot > 46e3 ? "alert" : void 0,
											children: [
												ot.toLocaleString("en-PH"),
												" / 46,000",
												ot > 46e3 ? " — reduce to 46,000 characters" : ""
											]
										}),
										/* @__PURE__ */ i("button", {
											className: "bu-primary",
											type: "submit",
											disabled: $ || He || je || P || De && !G.length && !y.length || Y || !!ue || !dt,
											children: $ ? "Posting…" : De && (G.length || y.length) ? "Retry same post" : "Update"
										}),
										e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ a("div", {
											className: "bu-composer-scheduling",
											children: [/* @__PURE__ */ i(cr, {
												kind: "post",
												callbacks: e.scheduling,
												disabled: $ || De || Y || !e.scheduling.mediaEnabled && !!G.length || !dt && !He,
												onLock: Ue,
												build: (t, n) => ({
													id: t,
													dueAt: n,
													boardId: e.boardId,
													itemId: e.itemId,
													kind: "post",
													targetUpdateId: null,
													body: z && U ? U.plainText : _.trim() || "Attached files (" + G.length + ")",
													richContent: z && U ? {
														version: 1,
														document: U.document
													} : null,
													recipients: y.map((e) => e.id),
													...G.length ? { selectedFiles: [...G] } : {}
												}),
												onReceipt: () => {
													let t = X.current;
													t && ie.current && ae.current && e.cleanupAttachments(t).catch(() => {
														e.current() && Ae("Update scheduled; previous abandoned upload cleanup could not be verified.");
													}), v(""), V(!1), W(null), se(""), b([]), ve(null), K([]), q.current = [], re(void 0), X.current = null, ie.current = !1, ae.current = !1, Ae("Update scheduled."), Ge((e) => e + 1);
												}
											}), !!G.length && !e.scheduling.mediaEnabled && /* @__PURE__ */ i("small", { children: "Post attachments now; scheduled media is not available." })]
										})
									]
								}),
								ke && /* @__PURE__ */ i("p", {
									className: "bu-feedback",
									role: "status",
									"aria-live": "polite",
									children: ke
								})
							]
						}) : ct ? null : /* @__PURE__ */ i("p", {
							className: "bu-view-only",
							children: "You can view updates in this board."
						}),
						n.hasMore && !n.paged && /* @__PURE__ */ i("p", {
							className: "bu-window",
							children: "Showing the latest 50 updates. Earlier history is not available yet."
						}),
						T && !D && /* @__PURE__ */ i("p", {
							role: "status",
							className: "bu-feedback",
							children: "Linked update could not be opened. The signed item history is available below."
						}),
						C && !D && /* @__PURE__ */ i("p", {
							className: "bu-view-only",
							children: "Linked update is highlighted first."
						}),
						pt.length === 0 ? /* @__PURE__ */ a("div", {
							className: "bu-state bu-empty",
							children: [
								/* @__PURE__ */ i("div", {
									className: "bu-empty-icon",
									children: /* @__PURE__ */ i(Xe, {
										size: 34,
										"aria-hidden": "true"
									})
								}),
								/* @__PURE__ */ i("h3", { children: D ? "No bookmarked updates" : "No updates yet" }),
								/* @__PURE__ */ i("p", { children: D ? "Bookmark an update to find it here." : ct ? "Share progress, mention a teammate, or upload a file to get things moving" : "No updates have been posted on this item." })
							]
						}) : Ct,
						n.paged && n.hasMore && /* @__PURE__ */ a("div", {
							className: "bu-state",
							children: [/* @__PURE__ */ i("button", {
								className: "bu-secondary",
								type: "button",
								disabled: je || $ || P || !!ue,
								onClick: St,
								children: je ? "Loading earlier updates…" : Ne ? "Retry earlier updates" : "Load earlier updates"
							}), Ne && /* @__PURE__ */ i("p", {
								role: "status",
								children: "Earlier updates could not be loaded. Your current history and draft are unchanged."
							})]
						})
					] }) : /* @__PURE__ */ a("div", {
						className: "bu-state",
						children: [/* @__PURE__ */ i("h3", { children: "Updates unavailable" }), /* @__PURE__ */ i("p", { children: "Signed updates are not available for this item." })]
					}) : /* @__PURE__ */ a("div", {
						className: "bu-state",
						role: "status",
						"aria-live": "polite",
						children: [/* @__PURE__ */ i("span", {
							className: "bu-skeleton",
							"aria-hidden": "true"
						}), /* @__PURE__ */ i("p", { children: "Loading signed updates…" })]
					})
				})
			]
		})
	] });
}
// frontend/board/collaboration/ui/BoardUpdateFeed.tsx
var ba = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function xa(e, t) {
	let n = Date.parse(e) - Date.parse(t);
	if (n !== 0) return n;
	let r = (e) => (e.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? "").padEnd(6, "0").slice(0, 6);
	return Number(r(e)) - Number(r(t));
}
function Sa(e, t) {
	return xa(t.createdAt, e.createdAt) || (BigInt(e.id) === BigInt(t.id) ? 0 : BigInt(e.id) < BigInt(t.id) ? 1 : -1);
}
var Ca = [
	["all", "All updates"],
	["subscribed", "Subscribed"],
	["unread", "Unread"],
	["mentioned", "Mentioned"],
	["bookmarked", "Bookmarked"],
	["scheduled", "Scheduled & reminders"]
];
function wa({ row: e, props: t, busy: n, mark: r, summarize: o, follow: s }) {
	let c = (0, p.useMemo)(() => t.actions?.(e), [
		t.actions,
		e.id,
		e.boardId,
		e.itemId,
		e.canPost
	]);
	return /* @__PURE__ */ a("li", {
		className: "bu-card bu-workspace-feed-card",
		"data-feed-update": e.id,
		children: [
			/* @__PURE__ */ a("div", {
				className: "bu-card-header",
				children: [
					/* @__PURE__ */ i("span", {
						className: "bu-avatar",
						"aria-hidden": "true",
						children: e.authorName.split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
					}),
					/* @__PURE__ */ a("div", { children: [/* @__PURE__ */ i("strong", { children: e.authorName }), /* @__PURE__ */ i("time", { children: ba.format(new Date(e.createdAt)) })] }),
					e.bookmarked && /* @__PURE__ */ i(W, {
						size: 16,
						"aria-label": "Bookmarked"
					})
				]
			}),
			/* @__PURE__ */ a("button", {
				className: "bu-feed-location",
				type: "button",
				onClick: () => t.open(e.boardId, e.itemId, e.id),
				children: [
					e.boardName,
					" / ",
					e.itemTitle
				]
			}),
			e.richContent ? /* @__PURE__ */ i(En, {
				document: e.richContent.document,
				body: e.body,
				resolveImage: (t) => bn(e.attachments, t, c?.preview)
			}) : /* @__PURE__ */ i("p", {
				className: "bu-body",
				children: e.body
			}),
			/* @__PURE__ */ i(ur, { people: e.mentions }),
			!!e.attachments?.length && c && /* @__PURE__ */ i(An, {
				files: e.attachments,
				onDownload: c.download
			}),
			e.social && c && t.actorId && t.loadRichEditor && /* @__PURE__ */ i(hr, {
				id: e.id,
				summary: e.social,
				callbacks: c.social,
				scheduling: t.schedules,
				boardId: e.boardId,
				itemId: e.itemId,
				canPost: e.canPost === !0,
				authorNames: {
					...e.authorNames,
					[e.authorId]: e.authorName
				},
				actorId: t.actorId,
				current: t.current,
				onSummary: (t, n) => o(e.id, t, n),
				loadRichEditor: t.loadRichEditor,
				downloadAttachment: c.download
			}),
			/* @__PURE__ */ a("div", {
				className: "bu-feed-actions",
				children: [
					/* @__PURE__ */ a("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => t.open(e.boardId, e.itemId, e.id),
						children: [/* @__PURE__ */ i(Xe, { size: 16 }), " Open update"]
					}),
					typeof e.itemSubscription == "boolean" && t.subscribeItem && /* @__PURE__ */ a("button", {
						className: "bu-secondary",
						type: "button",
						"aria-pressed": e.itemSubscription,
						disabled: n,
						onClick: () => s(e, !e.itemSubscription),
						children: [
							e.itemSubscription ? /* @__PURE__ */ i(B, { size: 16 }) : /* @__PURE__ */ i(H, { size: 16 }),
							" ",
							e.itemSubscription ? "Unfollow item" : "Follow item"
						]
					}),
					/* @__PURE__ */ a("button", {
						type: "button",
						className: "bu-secondary",
						disabled: n,
						onClick: () => r(e, !e.read),
						children: [
							/* @__PURE__ */ i(ne, { size: 16 }),
							" ",
							e.read ? "Mark unread" : "Mark read"
						]
					})
				]
			})
		]
	});
}
function Ta(e) {
	let [n, r] = (0, p.useState)("all"), [o, s] = (0, p.useState)([]), [c, l] = (0, p.useState)(!1), [u, d] = (0, p.useState)(null), [f, m] = (0, p.useState)(null), [h, g] = (0, p.useState)(!1), [_, v] = (0, p.useState)(!0), [y, b] = (0, p.useState)(""), [x, S] = (0, p.useState)(0), [C, w] = (0, p.useState)(!1), [T, E] = (0, p.useState)(null), [D, O] = (0, p.useState)(""), k = (0, p.useRef)(0), A = (0, p.useRef)(!1), j = (0, p.useRef)(!0), M = (0, p.useRef)(null), N = (0, p.useRef)(void 0), [P, F] = (0, p.useState)(null);
	(0, p.useEffect)(() => (j.current = !0, M.current?.focus(), () => {
		j.current = !1;
	}), []), (0, p.useEffect)(() => {
		let t = ++k.current;
		s([]), l(!1), N.current = void 0, b(""), E(null), O(""), F(null), n === "scheduled" ? v(!1) : (v(!0), e.load(n, void 0, u).then((n) => {
			e.current() && t === k.current && (s(n.items), N.current = n.items.at(-1), l(n.hasMore), m(n));
		}).catch(() => {
			e.current() && t === k.current && b("Update Feed could not be loaded.");
		}).finally(() => {
			e.current() && t === k.current && v(!1);
		}));
	}, [
		n,
		x,
		u,
		e
	]);
	function I(e, t, n) {
		s((r) => r.map((r) => r.id === e && r.social ? {
			...r,
			social: n === "reply" ? {
				...r.social,
				replyCount: t.replyCount,
				seenCount: t.seenCount,
				seenByMe: t.seenByMe
			} : {
				...r.social,
				reactions: t.reactions,
				myReaction: t.myReaction
			}
		} : r));
	}
	async function L() {
		if (n === "scheduled" || !c || A.current || !N.current) return;
		let t = k.current;
		A.current = !0, w(!0), b("");
		try {
			let r = await e.load(n, N.current, u);
			if (!e.current() || t !== k.current) return;
			if (r.items.some((e) => o.some((t) => t.id === e.id))) throw Error("Overlapping page.");
			s((e) => [...e, ...r.items]), N.current = r.items.at(-1) ?? N.current, l(r.hasMore), m(r);
		} catch {
			j.current && e.current() && b("Earlier updates could not be loaded. Retry.");
		} finally {
			A.current = !1, j.current && e.current() && w(!1);
		}
	}
	async function R(t) {
		if (n !== "scheduled" && f?.interactive) try {
			let r = await e.load(n, void 0, u);
			e.current() && t === k.current && m(r);
		} catch {
			e.current() && t === k.current && (m((e) => e ? {
				...e,
				unreadCount: void 0,
				filterUnreadCount: void 0
			} : null), b("Read status saved; unread counts could not be refreshed."));
		}
	}
	async function z(t, r) {
		if (A.current || !e.current()) return;
		let i = k.current;
		A.current = !0, w(!0), b("");
		try {
			let a = await e.mark(t, r);
			if (!e.current() || i !== k.current) return;
			a ? (E(t), s(n === "unread" ? (e) => e.filter((e) => e.id !== t.id) : (e) => e.map((e) => e.id === t.id ? {
				...e,
				read: !0
			} : e))) : (s((e) => n === "unread" && !e.some((e) => e.id === t.id) ? [{
				...t,
				read: !1
			}, ...e].sort(Sa) : e.map((e) => e.id === t.id ? {
				...e,
				read: !1
			} : e)), E((e) => e?.id === t.id ? null : e)), await R(i);
		} catch {
			j.current && e.current() && b("Read status not confirmed. Retry.");
		} finally {
			A.current = !1, j.current && e.current() && w(!1);
		}
	}
	async function B(t) {
		if (n === "scheduled" || !f?.interactive || !e.markAll || A.current || !e.current()) return;
		let r = k.current;
		A.current = !0, w(!0), b("");
		try {
			let i = await e.markAll(t ? "all" : n, t?.id ?? u, f);
			if (!e.current() || r !== k.current) return;
			O(i + " updates marked as read.");
			let a = BigInt(f.cutoffId ?? "0"), o = (e) => (!t || e.boardId === t.id) && xa(e.createdAt, f.cutoffAt ?? "") <= 0 && BigInt(e.id) <= a;
			s((e) => n === "unread" ? e.filter((e) => !o(e)) : e.map((e) => o(e) ? {
				...e,
				read: !0
			} : e)), E(null), F(null), await R(r);
		} catch {
			j.current && e.current() && b("Mark all as read was not confirmed. Retry.");
		} finally {
			A.current = !1, j.current && e.current() && w(!1);
		}
	}
	async function V(t) {
		if (e.subscribe && !A.current && e.current()) {
			A.current = !0, w(!0), b("");
			try {
				await e.subscribe(t.id, !t.subscribed), e.current() && S((e) => e + 1);
			} catch {
				e.current() && b("Subscription change not confirmed. Retry.");
			} finally {
				A.current = !1, j.current && e.current() && w(!1);
			}
		}
	}
	async function H(t, r) {
		if (!e.subscribeItem || A.current || !e.current()) return;
		let i = k.current;
		A.current = !0, w(!0), b("");
		try {
			let a = await e.subscribeItem(t, r);
			if (!e.current() || i !== k.current) return;
			s((e) => e.filter((e) => n !== "subscribed" || a || e.itemId !== t.itemId).map((e) => e.itemId === t.itemId ? {
				...e,
				itemSubscription: a
			} : e)), await R(i), O(a ? "Item followed." : "Item unfollowed.");
		} catch {
			e.current() && b("Item subscription not confirmed. Retry.");
		} finally {
			A.current = !1, j.current && e.current() && w(!1);
		}
	}
	let U = f?.interactive === !0;
	return /* @__PURE__ */ a(t, { children: [
		/* @__PURE__ */ a("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ i("button", {
					ref: M,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close Update Feed",
					onClick: e.close,
					children: /* @__PURE__ */ i(Ht, { size: 20 })
				}),
				/* @__PURE__ */ i("h2", {
					id: "board-update-feed-title",
					children: "Update Feed"
				}),
				U && f.unreadCount !== void 0 && /* @__PURE__ */ i("span", {
					className: "bu-feed-badge",
					"aria-live": "polite",
					"aria-label": f.unreadCount + " unread updates",
					children: f.unreadCount
				}),
				/* @__PURE__ */ i("button", {
					className: "bu-icon",
					type: "button",
					"aria-label": "Refresh Update Feed",
					disabled: C,
					onClick: () => S((e) => e + 1),
					children: /* @__PURE__ */ i(bt, { size: 18 })
				})
			]
		}),
		/* @__PURE__ */ i("nav", {
			className: "bu-feed-tabs",
			"aria-label": "Update Feed filters",
			children: Ca.filter(([e]) => e !== "subscribed" || U).map(([e, t]) => /* @__PURE__ */ a("button", {
				className: "bu-secondary",
				type: "button",
				"aria-pressed": n === e,
				disabled: C,
				onClick: () => r(e),
				children: [
					e === "scheduled" && /* @__PURE__ */ i(le, { size: 16 }),
					" ",
					t
				]
			}, e))
		}),
		U && n !== "scheduled" && /* @__PURE__ */ a("div", {
			className: "bu-feed-controls",
			children: [
				/* @__PURE__ */ a("label", { children: ["Board ", /* @__PURE__ */ a("select", {
					"aria-label": "Filter by Board",
					value: u ?? "",
					disabled: C || _,
					onChange: (e) => d(e.target.value || null),
					children: [/* @__PURE__ */ i("option", {
						value: "",
						children: "All accessible Boards"
					}), f.boards?.map((e) => /* @__PURE__ */ a("option", {
						value: e.id,
						children: [
							e.name,
							" (",
							e.unreadCount,
							")"
						]
					}, e.id))]
				})] }),
				/* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					"aria-expanded": h,
					disabled: C,
					onClick: () => {
						g((e) => !e), F(null);
					},
					children: [/* @__PURE__ */ i(Ot, { size: 16 }), " Feed settings"]
				}),
				/* @__PURE__ */ a("button", {
					type: "button",
					className: "bu-secondary",
					disabled: C || _ || !f.filterUnreadCount || f.filterUnreadCount === "0",
					onClick: () => void B(),
					children: [/* @__PURE__ */ i(Y, { size: 16 }), " Mark all as read"]
				})
			]
		}),
		U && h && n !== "scheduled" && /* @__PURE__ */ a("section", {
			className: "bu-feed-settings",
			"aria-label": "Board subscriptions",
			children: [/* @__PURE__ */ i("p", { children: "Follow Boards in your personal feed. Access stays unchanged." }), f.boards?.map((t) => /* @__PURE__ */ a("div", {
				className: "bu-feed-board-row",
				children: [
					/* @__PURE__ */ a("label", { children: [/* @__PURE__ */ i("input", {
						type: "checkbox",
						checked: t.subscribed,
						disabled: C || _,
						onChange: () => void V(t)
					}), /* @__PURE__ */ i("span", { children: t.name })] }),
					/* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-icon",
						"aria-label": "Board actions for " + t.name,
						"aria-expanded": P === t.id,
						disabled: C || _,
						onClick: () => F((e) => e === t.id ? null : t.id),
						children: /* @__PURE__ */ i(he, { size: 18 })
					}),
					P === t.id && /* @__PURE__ */ i("div", {
						className: "bu-feed-board-actions",
						children: /* @__PURE__ */ a("button", {
							type: "button",
							className: "bu-secondary",
							disabled: C || _ || !e.markAll || t.unreadCount === "0" || f.unreadCount === void 0,
							onClick: () => void B(t),
							children: [
								/* @__PURE__ */ i(Y, { size: 16 }),
								" Mark all as read",
								/* @__PURE__ */ a("span", {
									className: "bu-feed-sr-only",
									children: [" for ", t.name]
								})
							]
						})
					})
				]
			}, t.id))]
		}),
		/* @__PURE__ */ i("div", {
			className: "bu-scroll",
			children: n === "scheduled" ? /* @__PURE__ */ i(lr, {
				callbacks: e.schedules,
				openUpdate: e.open,
				refreshKey: x
			}) : _ ? /* @__PURE__ */ i("div", {
				className: "bu-state",
				role: "status",
				children: "Loading signed Update Feed…"
			}) : /* @__PURE__ */ a(t, { children: [
				y && /* @__PURE__ */ a("div", {
					role: "status",
					className: "bu-state",
					children: [y, /* @__PURE__ */ i("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => S((e) => e + 1),
						children: "Retry"
					})]
				}),
				D && /* @__PURE__ */ i("p", {
					role: "status",
					className: "bu-feedback",
					children: D
				}),
				T && /* @__PURE__ */ a("div", {
					className: "bu-feed-undo",
					role: "status",
					children: ["Update marked as read. ", /* @__PURE__ */ a("button", {
						type: "button",
						className: "bu-secondary",
						disabled: C,
						"aria-label": "Undo last read",
						onClick: () => void z(T, !1),
						children: [/* @__PURE__ */ i(Bt, { size: 16 }), " Undo"]
					})]
				}),
				!o.length && !y ? /* @__PURE__ */ a("div", {
					className: "bu-state bu-empty",
					children: [
						/* @__PURE__ */ i(Xe, { size: 32 }),
						/* @__PURE__ */ a("h3", { children: [
							"No ",
							n === "all" ? "" : n + " ",
							"updates"
						] }),
						/* @__PURE__ */ i("p", { children: "Updates from Boards you can access appear here." })
					]
				}) : /* @__PURE__ */ i("ol", {
					className: "bu-feed",
					children: o.map((t) => /* @__PURE__ */ i(wa, {
						row: t,
						props: e,
						busy: C,
						mark: (e, t) => void z(e, t),
						summarize: I,
						follow: (e, t) => void H(e, t)
					}, t.id))
				}),
				c && /* @__PURE__ */ i("button", {
					className: "bu-secondary",
					type: "button",
					disabled: C,
					onClick: () => void L(),
					children: C ? "Loading…" : "Load earlier updates"
				})
			] })
		})
	] });
}
// frontend/board/import/ui/BoardImportChrome.tsx
function Ea({ step: t, busy: n }) {
	return /* @__PURE__ */ a("div", {
		className: "aps-import-dialog",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "Import board data",
		"data-import-react": "",
		children: [
			/* @__PURE__ */ a("header", {
				className: "aps-import-head",
				children: [
					/* @__PURE__ */ i("strong", { children: "Import file" }),
					/* @__PURE__ */ i("nav", {
						className: "aps-import-steps",
						"aria-label": "Import progress",
						children: [
							"Upload",
							"Map columns",
							"Handle matches"
						].map((n, r) => {
							let o = r + 1;
							return /* @__PURE__ */ a(e.Fragment, { children: [r > 0 && /* @__PURE__ */ i(se, {
								"aria-hidden": "true",
								size: 15,
								className: "aps-import-step-arrow"
							}), /* @__PURE__ */ a("span", {
								className: t === o ? "active" : t > o ? "done" : "",
								"aria-current": t === o ? "step" : void 0,
								children: [/* @__PURE__ */ i("b", {
									"aria-hidden": "true",
									children: t > o ? /* @__PURE__ */ i(ne, { size: 15 }) : o
								}), n]
							})] }, n);
						})
					}),
					/* @__PURE__ */ i("button", {
						className: "aps-import-close",
						type: "button",
						"data-imp": "close",
						"aria-label": "Close import",
						disabled: n,
						children: /* @__PURE__ */ i(Ht, {
							size: 22,
							"aria-hidden": "true"
						})
					})
				]
			}),
			/* @__PURE__ */ i("main", {
				className: "aps-import-body",
				tabIndex: -1
			}),
			/* @__PURE__ */ i("footer", { className: "aps-import-footer" })
		]
	});
}
function Da({ busy: e, batchSize: n, recovery: r }) {
	return /* @__PURE__ */ i("div", {
		className: "aps-import-center",
		children: /* @__PURE__ */ a("div", {
			className: "aps-import-drop",
			"data-imp-drop": "",
			children: [
				/* @__PURE__ */ i($, {
					size: 34,
					"aria-hidden": "true",
					className: "aps-import-upload-icon"
				}),
				/* @__PURE__ */ i("input", {
					type: "file",
					id: "aps-import-file-input",
					accept: ".csv,.xlsx",
					hidden: !0,
					disabled: e
				}),
				/* @__PURE__ */ i("button", {
					type: "button",
					className: "primary",
					"data-imp": "browse",
					disabled: e,
					children: e ? "Reading file…" : "Browse"
				}),
				/* @__PURE__ */ i("h2", { children: "or drag and drop your file" }),
				/* @__PURE__ */ i("p", { children: "CSV and XLSX · Maximum 8 MB · 20,000 source rows" }),
				/* @__PURE__ */ a("p", { children: [
					"Verified batches of up to ",
					n,
					" rows"
				] }),
				r && /* @__PURE__ */ a(t, { children: [/* @__PURE__ */ a("p", { children: [
					"Previous import: ",
					r.completed,
					" of ",
					r.rows,
					" rows verified. Select the same workbook to continue."
				] }), /* @__PURE__ */ i("button", {
					type: "button",
					className: "secondary",
					"data-imp": "clear-recovery",
					disabled: e,
					children: "Discard recovery marker"
				})] })
			]
		})
	});
}
function Oa({ mapped: e, create: t, excluded: n, pending: r }) {
	return /* @__PURE__ */ a("div", {
		className: "aps-import-mapping-counts",
		role: "status",
		"aria-live": "polite",
		children: [
			/* @__PURE__ */ a("span", { children: ["Mapped: ", /* @__PURE__ */ i("b", { children: e })] }),
			/* @__PURE__ */ a("span", { children: ["New columns: ", /* @__PURE__ */ i("b", { children: t })] }),
			/* @__PURE__ */ a("span", { children: ["Excluded: ", /* @__PURE__ */ i("b", { children: n })] }),
			r > 0 && /* @__PURE__ */ a("span", { children: ["Needs review: ", /* @__PURE__ */ i("b", { children: r })] })
		]
	});
}
// frontend/board/inline/ui/mount.tsx
function ka(e, t) {
	let a = n(e);
	return r(() => a.render(/* @__PURE__ */ i(Xt, { ...t }))), e.dataset.boardInlineReactReady = "true", () => {
		a.unmount(), delete e.dataset.boardInlineReactReady;
	};
}
function Aa(e, t) {
	let a = n(e);
	return r(() => a.render(/* @__PURE__ */ i(ya, { ...t }))), () => a.unmount();
}
function ja(e, t) {
	let a = n(e);
	return r(() => a.render(/* @__PURE__ */ i(Ta, { ...t }))), () => a.unmount();
}
function Ma(e) {
	let t = n(e), a = [];
	function o() {
		for (let e of a) e.unmount();
		a = [];
	}
	return {
		render(e) {
			o(), r(() => t.render(/* @__PURE__ */ i(Ea, { ...e })));
		},
		upload(e, t) {
			let o = n(e);
			a.push(o), r(() => o.render(/* @__PURE__ */ i(Da, { ...t })));
		},
		counts(e, t) {
			let o = n(e);
			a.push(o), r(() => o.render(/* @__PURE__ */ i(Oa, { ...t })));
		},
		dispose() {
			o(), t.unmount();
		}
	};
}
export { Ma as mountBoardImportReact, ka as mountBoardInlineReact, ja as mountBoardUpdateFeedReact, Aa as mountBoardUpdatesReact };
