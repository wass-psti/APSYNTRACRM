import e, { createRoot as t } from "../../../../vendor/react-runtime.js";
// \0rolldown/runtime.js
var n = Object.defineProperty, r = Object.getOwnPropertyDescriptor, i = Object.getOwnPropertyNames, a = Object.prototype.hasOwnProperty, o = (e, t) => {
	let r = {};
	for (var i in e) n(r, i, {
		get: e[i],
		enumerable: !0
	});
	return t || n(r, Symbol.toStringTag, { value: "Module" }), r;
}, s = (e, t, o, s) => {
	if (t && typeof t == "object" || typeof t == "function") for (var c = i(t), l = 0, u = c.length, d; l < u; l++) d = c[l], !a.call(e, d) && d !== o && n(e, d, {
		get: ((e) => t[e]).bind(null, d),
		enumerable: !(s = r(t, d)) || s.enumerable
	});
	return e;
}, c = (e, t, n) => (s(e, t, "default"), n && s(n, t, "default")), l = /* @__PURE__ */ o({ default: () => e });
import * as u from "../../../../vendor/react-runtime.js";
c(l, u);
// frontend/apps/Intracom/ui/components.js
var d = /* @__PURE__ */ new Set([
	"primary",
	"secondary",
	"ghost",
	"danger"
]), f = /* @__PURE__ */ new Set([
	"small",
	"medium",
	"large"
]), p = /* @__PURE__ */ new Set([
	"neutral",
	"info",
	"success",
	"warning",
	"danger"
]), m = {
	"messages-square": [["path", { d: "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" }], ["path", { d: "M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" }]],
	"calendar-days": [
		["path", { d: "M8 2v3" }],
		["path", { d: "M16 2v3" }],
		["rect", {
			x: 3,
			y: 3,
			width: 18,
			height: 18,
			rx: 2
		}],
		["path", { d: "M3 9h18" }],
		["path", { d: "M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" }]
	],
	building: [
		["path", { d: "M12 10h.01M12 14h.01M12 6h.01M16 10h.01M16 14h.01M16 6h.01M8 10h.01M8 14h.01M8 6h.01" }],
		["path", { d: "M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" }],
		["rect", {
			x: 4,
			y: 2,
			width: 16,
			height: 20,
			rx: 2
		}]
	],
	"file-plus": [["path", { d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" }], ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5M9 15h6M12 18v-6" }]],
	bell: [["path", { d: "M10.268 21a2 2 0 0 0 3.464 0" }], ["path", { d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" }]],
	"chart-no-axes-column-increasing": [["path", { d: "M5 21v-6M12 21V9M19 21V3" }]],
	settings: [["path", { d: "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" }], ["circle", {
		cx: 12,
		cy: 12,
		r: 3
	}]],
	"arrow-left": [["path", { d: "m12 19-7-7 7-7M19 12H5" }]],
	"chevron-right": [["path", { d: "m9 18 6-6-6-6" }]],
	bookmark: [["path", { d: "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z" }]],
	"volume-x": [["path", { d: "M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z" }], ["path", { d: "m16.5 14.5 5-5m-5 0 5 5" }]],
	pin: [["path", { d: "M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" }]],
	"pin-off": [["path", { d: "M12 17v5M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89M2 2l20 20M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" }]],
	send: [["path", { d: "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z" }], ["path", { d: "M20.7 3.3 9.34 14.66" }]],
	paperclip: [["path", { d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551" }]],
	"at-sign": [["circle", {
		cx: 12,
		cy: 12,
		r: 4
	}], ["path", { d: "M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" }]],
	reply: [["path", { d: "M20 18v-2a4 4 0 0 0-4-4H4m5 5-5-5 5-5" }]],
	clock: [["circle", {
		cx: 12,
		cy: 12,
		r: 10
	}], ["path", { d: "M12 6v6l4 2" }]],
	"circle-check": [["circle", {
		cx: 12,
		cy: 12,
		r: 10
	}], ["path", { d: "m16 9-5.5 5.5L8 12" }]],
	"arrow-left-right": [["path", { d: "M8 3 4 7l4 4M4 7h16m-4 14 4-4-4-4m4 4H4" }]],
	"trash-2": [["path", { d: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" }]],
	pencil: [["path", { d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" }], ["path", { d: "m15 5 4 4" }]],
	flag: [["path", { d: "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528" }]],
	"rotate-ccw": [["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" }]],
	"eye-off": [["path", { d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49M14.084 14.158a3 3 0 0 1-4.242-4.242M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143M2 2l20 20" }]],
	activity: [["path", { d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" }]],
	inbox: [["path", { d: "M4 4h16l2 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L4 4z" }], ["path", { d: "M2 14h5l2 3h6l2-3h5" }]],
	"arrow-up-right": [["path", { d: "M7 17 17 7M7 7h10v10" }]],
	"message-square": [["path", { d: "M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" }]],
	check: [["path", { d: "m20 6-11 11-5-5" }]],
	plus: [["path", { d: "M5 12h14M12 5v14" }]],
	"circle-dot": [["circle", {
		cx: 12,
		cy: 12,
		r: 10
	}], ["circle", {
		cx: 12,
		cy: 12,
		r: 1
	}]],
	users: [
		["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }],
		["path", { d: "M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87" }],
		["circle", {
			cx: 9,
			cy: 7,
			r: 4
		}]
	]
};
function h(...e) {
	return e.filter(Boolean).join(" ");
}
function g({ name: e = "activity", size: t = 16, strokeWidth: n = 1.8, className: r = "", label: i }) {
	let a = m[e] || m.activity;
	return (0, l.createElement)("svg", {
		xmlns: "http://www.w3.org/2000/svg",
		width: t,
		height: t,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: n,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		className: h("ic-lucide-icon", r),
		role: i ? "img" : void 0,
		"aria-label": i,
		"aria-hidden": i ? void 0 : "true",
		focusable: "false"
	}, ...a.map(([e, t], n) => (0, l.createElement)(e, {
		...t,
		key: n
	})));
}
function _({ variant: e = "secondary", size: t = "medium", type: n = "button", className: r = "", children: i, ...a }) {
	let o = d.has(e) ? e : "secondary", s = f.has(t) ? t : "medium";
	return (0, l.createElement)("button", {
		...a,
		type: n,
		className: h("ic-ui-button", "ic-ui-button--" + o, "ic-ui-button--" + s, r)
	}, i);
}
function v({ tone: e = "neutral", children: t, className: n = "", ...r }) {
	let i = p.has(e) ? e : "neutral";
	return (0, l.createElement)("span", {
		...r,
		className: h("ic-ui-badge", "ic-ui-badge--" + i, n)
	}, t);
}
var ee = {
	Open: "info",
	Published: "info",
	"In Progress": "info",
	"Waiting for Input": "warning",
	Closed: "success",
	Resolved: "success",
	Rejected: "danger",
	Blocked: "danger"
}, te = {
	Open: "circle-dot",
	"In Progress": "clock",
	"Waiting for Input": "clock",
	Closed: "circle-check"
};
function ne({ status: e, className: t = "" }) {
	return (0, l.createElement)(v, {
		tone: ee[e] || "neutral",
		className: t
	}, te[e] ? (0, l.createElement)(g, {
		name: te[e],
		size: 13
	}) : null, (0, l.createElement)("span", null, e));
}
function y({ title: e, description: t, actions: n, children: r, className: i = "" }) {
	let a = e || t || n;
	return (0, l.createElement)("section", { className: h("ic-ui-card", i) }, a ? (0, l.createElement)("header", { className: "ic-ui-card__header" }, (0, l.createElement)("div", { className: "ic-ui-card__heading" }, e ? (0, l.createElement)("h2", { className: "ic-ui-card__title" }, e) : null, t ? (0, l.createElement)("p", { className: "ic-ui-card__description" }, t) : null), n ? (0, l.createElement)("div", { className: "ic-ui-card__actions" }, n) : null) : null, (0, l.createElement)("div", { className: "ic-ui-card__content" }, r));
}
function b({ eyebrow: e, title: t, description: n, actions: r, className: i = "" }) {
	return (0, l.createElement)("header", { className: h("ic-ui-page-header", i) }, e ? (0, l.createElement)("p", { className: "ic-ui-page-header__eyebrow" }, e) : null, (0, l.createElement)("div", { className: "ic-ui-page-header__row" }, (0, l.createElement)("div", { className: "ic-ui-page-header__copy" }, (0, l.createElement)("h1", { className: "ic-ui-page-header__title" }, t), n ? (0, l.createElement)("p", { className: "ic-ui-page-header__description" }, n) : null), r ? (0, l.createElement)("div", { className: "ic-ui-page-header__actions" }, r) : null));
}
function re({ items: e = [], activeId: t = "", onSelect: n, label: r = "INTRACOM sections" }) {
	return (0, l.createElement)("nav", {
		className: "ic-ui-section-nav",
		"aria-label": r
	}, (0, l.createElement)("div", { className: "ic-ui-section-nav__list" }, e.map((e) => (0, l.createElement)(_, {
		key: e.id,
		variant: "ghost",
		size: "medium",
		className: "ic-ui-section-nav__item",
		disabled: !!e.disabled,
		"aria-current": t === e.id ? "page" : void 0,
		onClick: () => n?.(e.id)
	}, e.label))));
}
function ie({ title: e, description: t, action: n, className: r = "" }) {
	return (0, l.createElement)("section", {
		className: h("ic-ui-empty-state", r),
		"aria-live": "polite"
	}, (0, l.createElement)("div", {
		className: "ic-ui-empty-state__mark",
		"aria-hidden": "true"
	}, (0, l.createElement)(g, {
		name: "inbox",
		size: 20
	})), (0, l.createElement)("h2", { className: "ic-ui-empty-state__title" }, e), t ? (0, l.createElement)("p", { className: "ic-ui-empty-state__description" }, t) : null, n ? (0, l.createElement)("div", { className: "ic-ui-empty-state__action" }, n) : null);
}
function ae({ label: e = "Loading…" }) {
	return (0, l.createElement)("div", {
		className: "ic-ui-loading",
		role: "status",
		"aria-live": "polite"
	}, (0, l.createElement)("span", {
		className: "ic-ui-loading__spinner",
		"aria-hidden": "true"
	}), (0, l.createElement)("span", null, e));
}
function oe({ title: e = "Something went wrong", description: t = "The requested information could not be loaded.", onRetry: n, retryLabel: r = "Retry" }) {
	return (0, l.createElement)("section", {
		className: "ic-ui-error",
		role: "alert"
	}, (0, l.createElement)("h2", { className: "ic-ui-error__title" }, e), (0, l.createElement)("p", { className: "ic-ui-error__description" }, t), n ? (0, l.createElement)("div", { className: "ic-ui-error__action" }, (0, l.createElement)(_, {
		variant: "secondary",
		onClick: n
	}, r)) : null);
}
function se({ id: e, label: t, hint: n, error: r, children: i, className: a = "" }) {
	return (0, l.createElement)("div", { className: h("ic-ui-field", a) }, (0, l.createElement)("label", {
		className: "ic-ui-field__label",
		htmlFor: e
	}, t), i, n ? (0, l.createElement)("p", { className: "ic-ui-field__hint" }, n) : null, r ? (0, l.createElement)("p", {
		className: "ic-ui-field__error",
		role: "alert"
	}, r) : null);
}
// frontend/apps/Intracom/contracts.js
var ce = Object.freeze([
	"Topic",
	"Issue",
	"Request",
	"Decision"
]), le = Object.freeze([
	"Low",
	"Normal",
	"High"
]), ue = Object.freeze([
	"Open",
	"In Progress",
	"Waiting for Input",
	"Closed"
]), de = Object.freeze([
	"Resolved",
	"Decision Recorded",
	"Discussion Completed",
	"Duplicate",
	"Withdrawn"
]), fe = Object.freeze(de.slice(0, 3)), x = Object.freeze([
	"Management",
	"Sales & Marketing",
	"Engineering & Technical Services",
	"IT",
	"HR & Administration",
	"Finance & Accounting",
	"Procurement & Logistics"
]), pe = "HR & Administration", S = Object.freeze([
	{
		id: "demo-1",
		name: "Demo Sales",
		department: x[1],
		company: "Watchdog Automation Sales & Services",
		office: "Cebu"
	},
	{
		id: "demo-2",
		name: "Demo Engineer",
		department: x[2],
		company: "PLC Systems Technik, Inc.",
		office: "Manila"
	},
	{
		id: "demo-3",
		name: "Demo IT",
		department: "IT",
		company: "Watchdog Automation OPC",
		office: "Cebu"
	},
	{
		id: "demo-4",
		name: "Demo HR",
		department: pe,
		company: "Watchdog Automation OPC",
		office: "Cebu"
	}
]), C = (e = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
}).format(new Date(e)), w = (e) => String(e ?? "").trim(), T = (e, t) => {
	if (!e) throw Error(t);
}, E = (e) => S.find((t) => t.id === e), D = (e) => !e || /^\d{4}-\d{2}-\d{2}$/.test(e) && !Number.isNaN(Date.parse(e)) && new Date(e).toISOString().slice(0, 10) === e, me = (e) => new Date(e).toISOString(), O = (e) => e.department !== pe, k = (e, t) => O(e) === O(t), he = (e, t, n, r, i = "") => ({
	id: e.id + ":" + (e.history.length + 1),
	kind: t,
	actor: n,
	at: r,
	detail: i
});
function A(e, t, n, r, i, a = {}) {
	return {
		...e,
		...a,
		readBy: [n],
		lastActivity: r,
		history: [...e.history, he(e, t, n, r, i)]
	};
}
function ge(e, { id: t, actor: n, now: r = /* @__PURE__ */ new Date() } = {}) {
	let i = me(r);
	return T(t && E(n), "Select a synthetic author."), T(x.includes(e.department), "Choose an owning workspace."), T(ce.includes(e.type), "Choose a thread type."), T(w(e.title) && w(e.body), "Title and description are required."), T(le.includes(e.priority || "Normal"), "Choose a priority."), T(!e.owner || E(e.owner), "Choose a synthetic owner."), T(D(e.targetDate), "Enter a valid target date."), A({
		id: t,
		reference: "IC-" + t,
		department: e.department,
		publicationDepartment: e.department,
		type: e.type,
		title: w(e.title),
		body: w(e.body),
		priority: e.priority || "Normal",
		tags: w(e.tags).split(",").map(w).filter(Boolean),
		related: w(e.related),
		attachment: w(e.attachment),
		mentions: [...new Set((Array.isArray(e.mentions) ? e.mentions : [e.mentions]).filter((e) => E(e)))],
		revisions: [],
		status: "Open",
		author: n,
		owner: e.owner || "",
		targetDate: e.targetDate || "",
		nextAction: w(e.nextAction),
		waitingOn: "",
		waitingFor: "",
		waitingSince: "",
		createdAt: i,
		lastActivity: i,
		replies: [],
		history: [],
		resolutions: [],
		followers: [...new Set([n, e.owner].filter(Boolean))],
		muted: [],
		readBy: [],
		pinned: !1
	}, "Published", n, i, "Thread published.");
}
function _e(e, t, n, r = /* @__PURE__ */ new Date()) {
	T(e.status !== "Closed", "Closed threads are read-only."), T(E(n) && w(t.body), "Reply text is required."), T(!t.quote || e.replies.some((e) => e.id === t.quote && !e.hidden), "Choose an existing visible reply.");
	let i = me(r), a = {
		id: e.id + ":reply:" + (e.replies.length + 1),
		author: n,
		body: w(t.body),
		quote: t.quote || "",
		at: i,
		hidden: !1,
		attachment: w(t.attachment),
		mentions: [...new Set((Array.isArray(t.mentions) ? t.mentions : [t.mentions]).filter((e) => E(e)))],
		publicationDepartment: e.department
	};
	return A(e, "Reply", n, i, a.id, { replies: [...e.replies, a] });
}
function ve(e, t, { actor: n, now: r = /* @__PURE__ */ new Date(), threads: i = [] } = {}) {
	T(E(n), "Select a synthetic actor.");
	let a = me(r);
	if (t.action === "pin") return A(e, e.pinned ? "Unpinned" : "Pinned", n, a, "Demo workspace pin changed.", { pinned: !e.pinned });
	if (t.action === "request-reopen") return T(e.status === "Closed" && w(t.reason), "A closed thread and reopening reason are required."), A(e, "Reopening requested", n, a, w(t.reason));
	if (t.action === "reopen") return T(e.status === "Closed", "Only closed threads can reopen."), T(w(t.reason), "A reopening reason is required."), T(!t.owner || E(t.owner), "Choose a synthetic owner."), T(D(t.targetDate), "Enter a valid target date."), A(e, "Reopened", n, a, w(t.reason), {
		status: "Open",
		owner: t.owner ?? e.owner,
		targetDate: t.targetDate ?? e.targetDate,
		waitingOn: "",
		waitingFor: "",
		waitingSince: ""
	});
	if (T(e.status !== "Closed", "Closed threads are read-only."), t.action === "request-close") return T(de.includes(t.outcome) && w(t.summary), "Choose a proposed outcome and summary."), A(e, "Closure requested", n, a, t.outcome + ": " + w(t.summary));
	if (t.action === "edit") return T(w(t.body), "Description is required."), A(e, "Edited", n, a, "Description revised.", {
		body: w(t.body),
		revisions: [...e.revisions, {
			body: e.body,
			actor: n,
			at: a
		}]
	});
	if (t.action === "hide-reply") return T(w(t.reason) && e.replies.some((e) => e.id === t.reply && !e.hidden), "Choose a visible reply and enter a moderation reason."), A(e, "Reply hidden", n, a, w(t.reason), { replies: e.replies.map((e) => e.id === t.reply ? {
		...e,
		hidden: !0,
		hiddenBy: n,
		hiddenAt: a,
		hiddenReason: w(t.reason)
	} : e) });
	if (t.action === "close") {
		T(de.includes(t.outcome) && w(t.summary), "Choose an outcome and enter a resolution summary."), t.outcome === "Duplicate" && T(i.some((n) => n.id === t.duplicate && n.id !== e.id && k(e, n)), "Choose a different canonical thread in the same audience.");
		let r = fe.includes(t.outcome), o = r ? t.credited || e.owner : "";
		T(!r || E(o), "Choose the employee credited with the outcome."), T(!r || o === e.owner || w(t.overrideReason), "Explain the attribution override.");
		let s = {
			id: e.id + ":closure:" + (e.resolutions.length + 1),
			outcome: t.outcome,
			summary: w(t.summary),
			duplicate: t.outcome === "Duplicate" ? t.duplicate : "",
			credited: o,
			overrideReason: w(t.overrideReason),
			closer: n,
			at: a
		};
		return A(e, "Closed", n, a, s.summary, {
			status: "Closed",
			resolutions: [...e.resolutions, s]
		});
	}
	if (t.action === "transfer") return T(x.includes(t.department) && k(e, { department: t.department }), "Choose a destination in the same demo audience."), T(!t.owner || E(t.owner)?.department === t.department, "Choose a destination owner or leave unassigned."), A(e, "Transferred", n, a, e.department + " → " + t.department, {
		department: t.department,
		owner: t.owner || "",
		status: "Open",
		waitingOn: "",
		waitingFor: "",
		waitingSince: "",
		followers: [...new Set([...e.followers, t.owner].filter(Boolean))]
	});
	T(t.action === "update", "Choose a workflow action.");
	let o = t.status ?? e.status, s = t.owner ?? e.owner, c = t.priority ?? e.priority;
	T(le.includes(c), "Choose a priority."), T(ue.slice(0, 3).includes(o), "Choose an active status."), T(!s || E(s), "Choose a synthetic owner."), T(o !== "In Progress" || e.type !== "Issue" || s, "Assign an owner before starting an issue."), T(D(t.targetDate), "Enter a valid target date.");
	let l = w(t.waitingOn ?? e.waitingOn), u = w(t.waitingFor ?? e.waitingFor);
	return T(o !== "Waiting for Input" || l && u, "Waiting for Input requires a person/team and input description."), A(e, "Updated", n, a, o, {
		status: o,
		owner: s,
		priority: c,
		targetDate: t.targetDate ?? e.targetDate,
		nextAction: w(t.nextAction ?? e.nextAction),
		waitingOn: o === "Waiting for Input" ? l : "",
		waitingFor: o === "Waiting for Input" ? u : "",
		waitingSince: o === "Waiting for Input" ? e.waitingSince || a : "",
		followers: [...new Set([...e.followers, s].filter(Boolean))]
	});
}
function ye(e, t = {}) {
	let n = w(t.query).toLowerCase();
	return e.filter((e) => {
		if (t.groupOnly && !O(e)) return !1;
		for (let n of [
			"department",
			"type",
			"priority",
			"status",
			"owner"
		]) if (t[n] && e[n] !== t[n]) return !1;
		if (t.start && C(e.createdAt) < t.start || t.end && C(e.createdAt) > t.end) return !1;
		let r = [
			e.reference,
			e.title,
			e.body,
			...e.tags,
			...e.replies.filter((e) => !e.hidden).map((e) => e.body),
			...e.resolutions.map((e) => e.summary)
		].join(" ").toLowerCase();
		return !n || r.includes(n);
	}).sort((e, r) => {
		if (t.sort === "relevance" && n) {
			let t = (e) => e.reference.toLowerCase() === n ? 3 : e.title.toLowerCase().includes(n) ? 2 : 1;
			if (t(e) !== t(r)) return t(r) - t(e);
		}
		return r.lastActivity.localeCompare(e.lastActivity) || e.id.localeCompare(r.id);
	});
}
function be(e, t = /* @__PURE__ */ new Date()) {
	return {
		asOf: me(t),
		rows: structuredClone(e.filter(O))
	};
}
function xe(e, { department: t = "", owner: n = "" } = {}) {
	let r = e.rows.filter((e) => (!t || e.department === t) && (!n || e.owner === n)), i = C(e.asOf), a = (e) => e.targetDate ? e.targetDate < i ? 2 : +(e.targetDate === i) : 0, o = (e) => e.resolutions.at(-1)?.at || e.lastActivity;
	function s(e, t, n) {
		return e === "Closed" ? o(n).localeCompare(o(t)) || t.id.localeCompare(n.id) : e === "Open" ? Number(n.priority === "High") - Number(t.priority === "High") || Number(!n.owner) - Number(!t.owner) || n.createdAt.localeCompare(t.createdAt) || t.id.localeCompare(n.id) : e === "Waiting for Input" ? t.waitingSince.localeCompare(n.waitingSince) || t.id.localeCompare(n.id) : a(n) - a(t) || n.lastActivity.localeCompare(t.lastActivity) || t.id.localeCompare(n.id);
	}
	return Object.fromEntries(ue.map((e) => [e, r.filter((t) => t.status === e).sort((t, n) => s(e, t, n))]));
}
function Se(e, { start: t = "", end: n = "", department: r = "", company: i = "", office: a = "" } = {}) {
	let o = /* @__PURE__ */ new Map(), s = /* @__PURE__ */ new Set();
	function c(e, c, l, u, d) {
		let f = E(c), p = C(l);
		if (!f || s.has(e) || u === "HR & Administration" || r && u !== r || t && p < t || n && p > n || i && f.company !== i || a && f.office !== a) return;
		s.add(e);
		let m = o.get(c) || {
			id: c,
			name: f.name,
			department: f.department,
			threads: 0,
			replies: 0,
			total: 0
		};
		m[d]++, m.total++, o.set(c, m);
	}
	for (let t of e.filter(O)) {
		c(t.id, t.author, t.createdAt, t.publicationDepartment, "threads");
		for (let e of t.replies.filter((e) => !e.hidden)) c(e.id, e.author, e.at, e.publicationDepartment, "replies");
	}
	return [...o.values()].sort((e, t) => t.total - e.total || e.name.localeCompare(t.name) || e.id.localeCompare(t.id));
}
function Ce(e, t, { finalizedThreadIds: n = [] } = {}) {
	let r = t + "-01", i = /* @__PURE__ */ new Date(r + "T00:00:00Z");
	i.setUTCMonth(i.getUTCMonth() + 1), i.setUTCDate(0);
	let a = i.toISOString().slice(0, 10), o = Se(e, {
		start: r,
		end: a
	}).map((e) => ({
		...e,
		closures: 0,
		points: e.total,
		evidence: []
	}));
	for (let r of e.filter(O)) {
		if (n.includes(r.id) || r.history.filter((e) => C(e.at) <= a).filter((e) => ["Closed", "Reopened"].includes(e.kind)).at(-1)?.kind !== "Closed") continue;
		let e = r.resolutions.filter((e) => C(e.at) <= a).at(-1);
		if (!e || C(e.at).slice(0, 7) !== t || !fe.includes(e.outcome)) continue;
		let i = o.find((t) => t.id === e.credited);
		i && (i.closures++, i.points += 5, i.evidence.push(r.id));
	}
	let s = o.filter((e) => e.total > 0 && e.closures > 0).sort((e, t) => t.points - e.points || t.closures - e.closures || t.total - e.total || e.id.localeCompare(t.id)), c = (e, t) => e.points === t.points && e.closures === t.closures && e.total === t.total;
	return s.map((e) => ({
		...e,
		tied: s.some((t) => t.id !== e.id && c(e, t))
	}));
}
// frontend/apps/Intracom/fixtures.js
var we = "demo-2";
function Te(e = /* @__PURE__ */ new Date()) {
	let t = C(e), n = /* @__PURE__ */ new Date(t + "T00:00:00+08:00"), r = (e, r, i, a, o, s, c = "", l = "Normal") => ge({
		department: r,
		type: i,
		title: a,
		body: o,
		owner: c,
		priority: l,
		targetDate: t,
		tags: "demo"
	}, {
		id: e,
		actor: s,
		now: n
	}), i = (e, t) => ve(e, t, {
		actor: we,
		now: n
	}), a = (e, t) => {
		let a = r(e, x[2], "Issue", t, "Synthetic demonstration only.", we, we);
		for (let e = 1; e <= 3; e++) a = _e(a, { body: "Demo progress update " + e }, we, n);
		return i(a, {
			action: "close",
			outcome: "Resolved",
			summary: "Sample outcome recorded.",
			credited: we
		});
	};
	return [
		r("0001", x[1], "Issue", "Site survey information missing", "Sample request for site photos.", "demo-1", "", "High"),
		i(r("0002", x[2], "Issue", "Prepare installation plan", "Synthetic installation discussion.", "demo-1", we), {
			action: "update",
			status: "In Progress",
			nextAction: "Review sample drawing"
		}),
		i(r("0003", "IT", "Request", "Demo device inventory", "Synthetic inventory question.", "demo-3", "demo-3"), {
			action: "update",
			status: "Waiting for Input",
			waitingOn: "Demo Sales",
			waitingFor: "Sample device list"
		}),
		a("0004", "Review sample survey plan"),
		a("0005", "Complete sample equipment checklist"),
		r("0006", pe, "Topic", "Fictional HR sample", "No real employee information.", "demo-4", "demo-4")
	];
}
// frontend/apps/Intracom/notifications.js
function Ee(e, t, n, { previous: r = null, preferences: i = {} } = {}) {
	let a = /* @__PURE__ */ new Set(), o = (e) => {
		e && e !== n && S.some((t) => t.id === e) && a.add(e);
	}, s = () => S.filter((t) => t.department === e.department).forEach((e) => o(e.id));
	if (t === "Published" && (s(), o(e.owner), e.mentions.forEach(o)), t === "Reply") {
		let t = e.replies.at(-1);
		t?.mentions.forEach(o), t?.quote && o(e.replies.find((e) => e.id === t.quote)?.author);
	}
	return (t === "Transferred" || r && r.owner !== e.owner) && (o(e.owner), o(r?.owner), s()), ["Closed", "Reopened"].includes(t) && (o(e.author), o(e.owner)), ["Closure requested", "Reopening requested"].includes(t) && s(), t !== "Published" && e.followers.filter((t) => !e.muted.includes(t) && !i[t]?.mute).forEach(o), [...a].sort();
}
// frontend/apps/Intracom/storage.js
var j = new Set(S.map((e) => e.id));
function M(e) {
	return typeof e == "object" && !!e && !Array.isArray(e);
}
function N(e, t = "") {
	return typeof e == "string" ? e : t;
}
function De(e) {
	return Array.isArray(e) ? e.filter((e) => typeof e == "string") : [];
}
function Oe(e) {
	return De(e).filter((e) => j.has(e));
}
function ke(e) {
	return typeof e == "string" && Number.isFinite(Date.parse(e));
}
function Ae(e) {
	return e === "" || typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) && Number.isFinite(Date.parse(e + "T00:00:00Z"));
}
function je(e, t, n) {
	return !M(e) || typeof e.body != "string" ? null : {
		...e,
		actor: j.has(e.actor) ? e.actor : t,
		at: ke(e.at) ? e.at : n
	};
}
function Me(e, t, n, r) {
	return !M(e) || typeof e.id != "string" || typeof e.body != "string" ? null : {
		...e,
		author: j.has(e.author) ? e.author : t,
		quote: N(e.quote),
		at: ke(e.at) ? e.at : r,
		hidden: e.hidden === !0,
		attachment: N(e.attachment),
		mentions: Oe(e.mentions),
		publicationDepartment: x.includes(e.publicationDepartment) ? e.publicationDepartment : n
	};
}
function Ne(e, t, n, r, i) {
	return M(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":legacy:" + (i + 1),
		kind: N(e.kind, "Updated"),
		actor: j.has(e.actor) ? e.actor : t,
		at: ke(e.at) ? e.at : n,
		detail: N(e.detail)
	} : null;
}
function P(e, t, n, r, i) {
	return M(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":resolution:" + (i + 1),
		outcome: de.includes(e.outcome) ? e.outcome : "Discussion Completed",
		summary: N(e.summary),
		duplicate: N(e.duplicate),
		credited: j.has(e.credited) ? e.credited : "",
		overrideReason: N(e.overrideReason),
		closer: j.has(e.closer) ? e.closer : t,
		at: ke(e.at) ? e.at : n
	} : null;
}
function Pe(e, t) {
	if (!M(e)) return null;
	let n = x.includes(e.department) ? e.department : null, r = j.has(e.author) ? e.author : null;
	if (typeof e.id != "string" || !e.id || typeof e.reference != "string" || !e.reference || !n || !ce.includes(e.type) || !r || typeof e.title != "string" || !e.title.trim() || typeof e.body != "string" || !e.body.trim()) return null;
	let i = ke(e.createdAt) ? e.createdAt : t, a = ke(e.lastActivity) ? e.lastActivity : i, o = j.has(e.owner) ? e.owner : "";
	return {
		...e,
		publicationDepartment: x.includes(e.publicationDepartment) ? e.publicationDepartment : n,
		priority: le.includes(e.priority) ? e.priority : "Normal",
		tags: De(e.tags),
		related: N(e.related),
		attachment: N(e.attachment),
		mentions: Oe(e.mentions),
		revisions: Array.isArray(e.revisions) ? e.revisions.map((e) => je(e, r, a)).filter(Boolean) : [],
		status: ue.includes(e.status) ? e.status : "Open",
		author: r,
		owner: o,
		targetDate: Ae(e.targetDate) ? e.targetDate : "",
		nextAction: N(e.nextAction),
		waitingOn: N(e.waitingOn),
		waitingFor: N(e.waitingFor),
		waitingSince: ke(e.waitingSince) ? e.waitingSince : "",
		createdAt: i,
		lastActivity: a,
		replies: Array.isArray(e.replies) ? e.replies.map((e) => Me(e, r, n, a)).filter(Boolean) : [],
		history: Array.isArray(e.history) ? e.history.map((t, n) => Ne(t, r, a, e.id, n)).filter(Boolean) : [],
		resolutions: Array.isArray(e.resolutions) ? e.resolutions.map((t, n) => P(t, r, a, e.id, n)).filter(Boolean) : [],
		followers: Oe(e.followers).length ? Oe(e.followers) : [...new Set([r, o].filter(Boolean))],
		muted: Oe(e.muted),
		readBy: Oe(e.readBy),
		pinned: e.pinned === !0
	};
}
function Fe(e, t = /* @__PURE__ */ new Date()) {
	if (!M(e) || e.version !== 1 || !Array.isArray(e.threads) || !Array.isArray(e.notifications)) return null;
	let n = t.toISOString(), r = e.threads.map((e) => Pe(e, n)).filter(Boolean);
	if (e.threads.length > 0 && r.length === 0) return null;
	let i = e.notifications.filter(M), a = r.reduce((e, t) => {
		let n = Number.parseInt(t.id, 10);
		return Number.isSafeInteger(n) ? Math.max(e, n) : e;
	}, 0), o = Number.isSafeInteger(e.nextId) && e.nextId >= 7 ? e.nextId : 7;
	return {
		...e,
		version: 1,
		threads: r,
		notifications: i,
		nextId: Math.max(o, a + 1, 7),
		drafts: M(e.drafts) ? e.drafts : {},
		preferences: M(e.preferences) ? e.preferences : {}
	};
}
function Ie(e, t) {
	let n = t ? "intracom-demo:v1:" + t : "";
	return {
		load() {
			if (!n) return null;
			try {
				return Fe(JSON.parse(e.getItem(n)));
			} catch {
				return null;
			}
		},
		save(t) {
			if (!n) return !1;
			try {
				return e.setItem(n, JSON.stringify({
					...t,
					version: 1
				})), !0;
			} catch {
				return !1;
			}
		}
	};
}
// frontend/apps/Intracom/presentation.js
function Le(e, t) {
	let n = String(t ?? "").trim().toLowerCase();
	return n ? [
		{
			label: "Reference",
			text: e.reference
		},
		{
			label: "Title",
			text: e.title
		},
		{
			label: "Description",
			text: e.body
		},
		...e.tags.map((e) => ({
			label: "Tag",
			text: e
		})),
		...e.replies.filter((e) => !e.hidden).map((e) => ({
			label: "Reply",
			text: e.body,
			target: e.id
		})),
		...e.resolutions.map((e) => ({
			label: "Resolution",
			text: e.summary,
			target: e.id
		}))
	].filter((e) => e.text.toLowerCase().includes(n)).map((e) => {
		let t = e.text.toLowerCase().indexOf(n), r = Math.max(0, t - 45), i = Math.min(e.text.length, t + n.length + 65);
		return {
			...e,
			excerpt: (r ? "…" : "") + e.text.slice(r, i) + (i < e.text.length ? "…" : "")
		};
	}) : [];
}
function Re(e, t = /* @__PURE__ */ new Date()) {
	return e.status !== "Waiting for Input" || !e.waitingSince ? 0 : Math.max(0, Math.round((Date.parse(C(t)) - Date.parse(C(e.waitingSince))) / 864e5));
}
function ze(e, t = /* @__PURE__ */ new Date()) {
	if (e.status === "Closed" || !e.targetDate) return "";
	let n = C(t);
	return e.targetDate < n ? "Overdue" : e.targetDate === n ? "Due today" : "";
}
function Be(e, t) {
	if (!t.start || !t.end || t.start > t.end) return [];
	let n = /* @__PURE__ */ new Date(t.start + "T00:00:00Z");
	if (!Number.isFinite(n.getTime()) || !Number.isFinite(Date.parse(t.end))) return [];
	n.setUTCDate(n.getUTCDate() - (n.getUTCDay() + 6) % 7);
	let r = [];
	for (; n.toISOString().slice(0, 10) <= t.end;) {
		let i = n.toISOString().slice(0, 10);
		n.setUTCDate(n.getUTCDate() + 6);
		let a = n.toISOString().slice(0, 10), o = Se(e, {
			...t,
			start: i < t.start ? t.start : i,
			end: a > t.end ? t.end : a
		});
		r.push({
			week: i,
			threads: o.reduce((e, t) => e + t.threads, 0),
			replies: o.reduce((e, t) => e + t.replies, 0)
		}), n.setUTCDate(n.getUTCDate() + 1);
	}
	return r;
}
function F(e) {
	return {
		pinned: e.filter((e) => e.pinned),
		active: e.filter((e) => !e.pinned && e.status !== "Closed"),
		closed: e.filter((e) => !e.pinned && e.status === "Closed")
	};
}
// frontend/apps/Intracom/ui/DemoPortal.js
var Ve = [
	{
		id: "feed",
		label: "Discussion Feed",
		icon: "messages-square"
	},
	{
		id: "toolbox",
		label: "Daily Toolbox",
		icon: "calendar-days"
	},
	{
		id: "departments",
		label: "Department Workspaces",
		icon: "building"
	},
	{
		id: "new",
		label: "New Thread",
		icon: "file-plus"
	},
	{
		id: "notifications",
		label: "Notifications",
		icon: "bell"
	},
	{
		id: "reports",
		label: "Management Reports",
		icon: "chart-no-axes-column-increasing"
	},
	{
		id: "admin",
		label: "Administration",
		icon: "settings"
	}
], He = {
	feed: "Follow discussions, find open work and keep cross-team actions moving.",
	toolbox: "Review the daily workload and agree on the next actions.",
	departments: "Browse pinned, active and closed discussions by workspace.",
	new: "Start a discussion and make the requested outcome clear.",
	notifications: "Review mentions, assignments and discussion activity.",
	reports: "Understand participation across group-visible workspaces.",
	admin: "Review the prototype directory and workspace configuration.",
	detail: "Read the discussion, review its history and update the next action."
};
function Ue(e) {
	let t = C(), n = /* @__PURE__ */ new Date(t + "T00:00:00Z");
	return n.setUTCDate(n.getUTCDate() - e + 1), {
		start: n.toISOString().slice(0, 10),
		end: t
	};
}
function I(e) {
	return S.find((t) => t.id === e)?.name || "Unassigned";
}
function L(e) {
	return e ? C(e) : "—";
}
function We(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function Ge(e, t) {
	return (0, l.createElement)("span", { className: "ic-card-heading" }, (0, l.createElement)(g, {
		name: e,
		size: 17
	}), (0, l.createElement)("span", null, t));
}
function Ke(e) {
	return {
		Published: "file-plus",
		Reply: "message-square",
		Updated: "activity",
		Transferred: "arrow-left-right",
		"Closure requested": "flag",
		Closed: "circle-check",
		Reopened: "rotate-ccw",
		"Reopening requested": "rotate-ccw",
		Edited: "pencil",
		"Reply hidden": "eye-off",
		Pinned: "pin",
		Unpinned: "pin-off"
	}[e] || "activity";
}
function qe(e, t) {
	let n = e.revisions.findIndex((e) => e.actor === t.actor && e.at === t.at);
	return e.revisions[n + 1]?.body || e.body;
}
function R(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function Je({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, l.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, l.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = R(n[2]);
			if (e) return (0, l.createElement)("a", {
				key: t,
				href: e,
				target: "_blank",
				rel: "noopener noreferrer"
			}, n[1]);
		}
		return e;
	});
	return (0, l.createElement)("span", { className: "ic-rich-text ic-formatted" }, ...t);
}
function z({ id: e, name: t, label: n, value: r = "", type: i = "text", required: a = !1, hint: o = "", placeholder: s = "", onChange: c }) {
	return (0, l.createElement)(se, {
		id: e,
		label: n,
		hint: o
	}, (0, l.createElement)("input", {
		id: e,
		name: t,
		type: i,
		...c ? {
			value: r ?? "",
			onChange: c
		} : { defaultValue: r ?? "" },
		required: a,
		placeholder: s
	}));
}
function Ye({ id: e, name: t, label: n, value: r = "", required: i = !1, hint: a = "", rows: o = 4, placeholder: s = "", onChange: c }) {
	return (0, l.createElement)(se, {
		id: e,
		label: n,
		hint: a
	}, (0, l.createElement)("textarea", {
		id: e,
		name: t,
		...c ? {
			value: r ?? "",
			onChange: c
		} : { defaultValue: r ?? "" },
		required: i,
		rows: o,
		placeholder: s
	}));
}
function B({ id: e, name: t, label: n, options: r = [], value: i = "", emptyLabel: a = "", hint: o = "", onChange: s }) {
	return (0, l.createElement)(se, {
		id: e,
		label: n,
		hint: o
	}, (0, l.createElement)("select", {
		id: e,
		name: t,
		...s ? {
			value: i ?? "",
			onChange: s
		} : { defaultValue: i ?? "" }
	}, a ? (0, l.createElement)("option", { value: "" }, a) : null, r.map((e) => {
		let t = typeof e == "string" ? e : e.id, n = typeof e == "string" ? e : e.name;
		return (0, l.createElement)("option", {
			key: t,
			value: t
		}, n);
	})));
}
function Xe({ children: e, className: t = "" }) {
	return (0, l.createElement)("div", { className: ["ic-field-grid", t].filter(Boolean).join(" ") }, e);
}
function Ze({ formKey: e, title: t, description: n, submitLabel: r, submitIcon: i = "", onSubmit: a, error: o, children: s, actions: c, className: u = "", onChange: d }) {
	return (0, l.createElement)(y, {
		title: t,
		description: n,
		actions: c,
		className: u
	}, (0, l.createElement)("form", {
		className: "ic-form",
		"data-ic-form": e,
		onSubmit: a,
		onChange: d
	}, s, o ? (0, l.createElement)("p", {
		className: "ic-form-error",
		role: "alert"
	}, o) : null, r ? (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
		type: "submit",
		variant: "primary"
	}, i ? (0, l.createElement)(g, {
		name: i,
		size: 16
	}) : null, r)) : null));
}
function Qe({ tags: e = [] }) {
	return e.length ? (0, l.createElement)("div", { className: "ic-tag-list" }, e.map((e) => (0, l.createElement)(v, {
		key: e,
		tone: "neutral"
	}, e))) : null;
}
function $e({ thread: e, actor: t, query: n = "", onOpen: r, asOf: i = /* @__PURE__ */ new Date() }) {
	let a = ze(e, i), o = Le(e, n), s = I(e.owner);
	return (0, l.createElement)("article", { className: "ic-thread ic-thread-card" }, (0, l.createElement)("div", { className: "ic-thread-card__main" }, (0, l.createElement)("div", { className: "ic-thread-card__eyebrow" }, (0, l.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, l.createElement)(v, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority), e.pinned ? (0, l.createElement)(v, { tone: "info" }, "Pinned") : null, e.readBy.includes(t) ? null : (0, l.createElement)(v, { tone: "info" }, "Unread")), (0, l.createElement)(_, {
		variant: "ghost",
		className: "ic-thread-card__title",
		"aria-label": e.reference + " · " + e.title,
		onClick: () => r(e.id)
	}, e.title), (0, l.createElement)("p", { className: "ic-thread-card__meta" }, e.department + " · " + e.type), e.body ? (0, l.createElement)("p", { className: "ic-thread-card__summary" }, e.body) : null, o.length ? (0, l.createElement)("div", { className: "ic-search-excerpts" }, o.slice(0, 2).map((t, n) => (0, l.createElement)("button", {
		key: t.label + n,
		type: "button",
		className: "ic-search-excerpt",
		"aria-label": "Open matching " + t.label.toLowerCase(),
		onClick: () => r(e.id, t.target || "")
	}, (0, l.createElement)("strong", null, t.label + ": "), t.excerpt))) : null, (0, l.createElement)(Qe, { tags: e.tags })), (0, l.createElement)("div", { className: "ic-thread-card__side" }, (0, l.createElement)(ne, { status: e.status }), (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Owner"), (0, l.createElement)("strong", null, s)), (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Last activity"), (0, l.createElement)("strong", null, L(e.lastActivity))), (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Due date"), (0, l.createElement)("strong", { className: a ? "ic-due-label" : "" }, (e.targetDate || "—") + (a ? " · " + a : ""))), e.nextAction ? (0, l.createElement)("p", { className: "ic-thread-card__next" }, "Next: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, l.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + (e.waitingOn || "—") + " · " + (e.waitingFor || "Input needed") + " · " + Re(e, i) + " day(s)") : null, e.status === "Closed" && e.resolutions.at(-1) ? (0, l.createElement)("p", { className: "ic-thread-card__resolution" }, e.resolutions.at(-1).outcome + " · " + e.resolutions.at(-1).summary) : null));
}
function et({ threads: e, actor: t, query: n, onOpen: r, asOf: i }) {
	return e.length ? (0, l.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, l.createElement)($e, {
		key: e.id,
		thread: e,
		actor: t,
		query: n,
		onOpen: r,
		asOf: i
	}))) : (0, l.createElement)(ie, {
		title: "No matching discussions",
		description: "Try another view or adjust the search and filters."
	});
}
function tt({ label: e, value: t, tone: n = "neutral", onClick: r }) {
	return (0, l.createElement)("button", {
		type: "button",
		className: "ic-metric-card",
		"aria-label": e + " · " + String(t),
		onClick: r
	}, (0, l.createElement)("span", { className: "ic-metric-card__label" }, e), (0, l.createElement)("strong", { className: "ic-metric-card__value" }, String(t)), (0, l.createElement)(v, { tone: n }, "View list"));
}
function nt({ columns: e, rows: t, emptyLabel: n = "No activity in this period." }) {
	return t.length ? (0, l.createElement)("div", { className: "ic-table-wrap" }, (0, l.createElement)("table", { className: "ic-data-table" }, (0, l.createElement)("thead", null, (0, l.createElement)("tr", null, e.map((e) => (0, l.createElement)("th", {
		key: e.key,
		scope: "col"
	}, e.label)))), (0, l.createElement)("tbody", null, t.map((t) => (0, l.createElement)("tr", { key: t.id || t.week || t.name }, e.map((e) => (0, l.createElement)("td", { key: e.key }, e.render ? e.render(t) : t[e.key]))))))) : (0, l.createElement)("p", { className: "ic-muted-copy" }, n);
}
function V({ accountId: e = "" }) {
	let [t] = (0, l.useState)(() => {
		let t;
		try {
			t = globalThis.localStorage;
		} catch {
			t = null;
		}
		let n = Ie(t, e), r = n.load(), i = r?.threads || Te();
		return {
			storage: n,
			saved: r,
			threads: i,
			snapshot: be(i)
		};
	}), [n, r] = (0, l.useState)(t.threads), [i, a] = (0, l.useState)(t.saved?.notifications || []), [o, s] = (0, l.useState)(t.saved?.nextId || 7), [c, u] = (0, l.useState)(t.saved?.drafts || {}), [d, f] = (0, l.useState)(t.saved?.preferences || {}), [p, m] = (0, l.useState)(we), [h, ee] = (0, l.useState)("feed"), [te, ae] = (0, l.useState)("All Departments"), [oe, se] = (0, l.useState)(""), [fe, w] = (0, l.useState)(""), [T, E] = (0, l.useState)(""), [D, me] = (0, l.useState)({ sort: "latest" }), [O, k] = (0, l.useState)(t.saved?.drafts?.["demo-2"] || {}), [he, A] = (0, l.useState)(""), [j, M] = (0, l.useState)(""), [N, De] = (0, l.useState)({}), [Oe, ke] = (0, l.useState)("Open"), [Ae, je] = (0, l.useState)(!1), [Me, Ne] = (0, l.useState)(!1), [P, Pe] = (0, l.useState)(() => Ue(30)), [Fe, Le] = (0, l.useState)("Participation"), [Re, ze] = (0, l.useState)(C().slice(0, 7)), [R, $e] = (0, l.useState)(!1), [V, rt] = (0, l.useState)({}), [H, it] = (0, l.useState)({}), [at, ot] = (0, l.useState)("");
	(0, l.useEffect)(() => {
		t.storage.save({
			threads: n,
			notifications: i,
			nextId: o,
			drafts: c,
			preferences: d
		});
	}, [
		t.storage,
		n,
		i,
		o,
		c,
		d
	]), (0, l.useEffect)(() => {
		if (h !== "detail" || !T) return;
		let e = Array.from(document.querySelectorAll("[data-ic-target]")).find((e) => e.dataset.icTarget === T);
		e && (e.focus(), e.scrollIntoView({ block: "nearest" })), E("");
	}, [
		h,
		oe,
		T
	]);
	let U = S.find((e) => e.id === p) || S[0], st = n.find((e) => e.id === oe), ct = i.filter((e) => e.recipient === p), W = ct.filter((e) => !e.read).length, G = (0, l.useMemo)(() => ye(n.filter((e) => te === "My Department" ? e.department === U.department : te === "Assigned to Me" ? e.owner === p : te === "Following" ? e.followers.includes(p) : te === "Closed" ? e.status === "Closed" : e.department !== pe), D), [
		n,
		te,
		U.department,
		p,
		D
	]), K = (0, l.useMemo)(() => Se(n, P), [n, P]), q = (0, l.useMemo)(() => Ce(n, Re), [n, Re]), lt = Ve.find((e) => e.id === h) || Ve[0];
	function ut(e, t = "") {
		let i = n.find((t) => t.id === e);
		i && (se(e), w(i.department), r((t) => t.map((t) => t.id === e ? {
			...t,
			readBy: [.../* @__PURE__ */ new Set([...t.readBy || [], p])]
		} : t)), E(t), ot(""), ee("detail"), Ne(!1));
	}
	function dt(e, t, n = null) {
		let r = e.history.at(-1)?.kind || t, i = Ee(e, r, p, {
			previous: n,
			preferences: d
		});
		a((t) => [...i.map((n, i) => ({
			id: t.length + i + 1,
			recipient: n,
			thread: e.id,
			target: r === "Reply" ? e.replies.at(-1)?.id : e.history.at(-1)?.id,
			text: r + " · " + e.title,
			read: !1
		})), ...t]);
	}
	function ft(e, t) {
		let i = n.find((t) => t.id === e.id);
		r((t) => t.map((t) => t.id === e.id ? e : t)), dt(e, t, i);
	}
	function pt(e) {
		e === "new" && h !== "new" && k(c[p] || O), ee(e), Ne(!1), rt({});
	}
	function J(e, s = "") {
		if (e === "page") pt(s);
		else if (e === "feed") ae(s), me({ sort: "latest" }), ee("feed");
		else if (e === "thread") ut(s);
		else if (e === "target") {
			let [e, t] = JSON.parse(s);
			ut(e, t);
		} else if (e === "pin" && st) ft(ve(st, { action: "pin" }, {
			actor: p,
			threads: n
		}), "pin");
		else if (e === "department") M(s), ee("departments");
		else if (e === "department-new") {
			let e = {
				...O,
				department: s
			};
			k(e), u((t) => ({
				...t,
				[p]: e
			})), ee("new");
		} else if (e === "queue") ke(s);
		else if (e === "live") je((e) => !e);
		else if (e === "meeting") Ne((e) => !e);
		else if (e === "report-tab") Le(s);
		else if (e === "report-all") $e((e) => !e);
		else if (e === "draft") {
			let e = t.storage.save({
				threads: n,
				notifications: i,
				nextId: o,
				drafts: c,
				preferences: d
			});
			A(e ? "Draft saved in this browser." : "Draft retained in this demo session.");
		} else if (e === "range") Pe((e) => ({
			...e,
			...Ue(Number(s))
		}));
		else if (e === "notice") {
			let e = ct.find((e) => String(e.id) === s);
			e && (a((t) => t.map((t) => t.id === e.id ? {
				...t,
				read: !0
			} : t)), ut(e.thread, e.target));
		} else if (e === "read-all") a((e) => e.map((e) => e.recipient === p ? {
			...e,
			read: !0
		} : e));
		else if ((e === "follow" || e === "mute") && st) {
			let t = e === "follow" ? "followers" : "muted";
			r((e) => e.map((e) => {
				if (e.id !== st.id) return e;
				let n = e[t] || [];
				return {
					...e,
					[t]: n.includes(p) ? n.filter((e) => e !== p) : [...n, p]
				};
			}));
		}
	}
	function mt(e) {
		let t = Object.fromEntries(new FormData(e.currentTarget).entries());
		k(t), u((e) => ({
			...e,
			[p]: t
		}));
	}
	function ht(e, t, n, r) {
		let i = t + ":" + e;
		it((e) => ({
			...e,
			[i]: {
				...e[i] || {},
				[n]: r
			}
		})), ot("");
	}
	function gt(e) {
		let t = e.target.value;
		m(t), k(c[t] || {}), A(""), ee("feed"), me({ sort: "latest" }), rt({});
	}
	function Y(e, t) {
		t.preventDefault();
		let i = Object.fromEntries(new FormData(t.currentTarget).entries());
		rt((t) => ({
			...t,
			[e]: ""
		}));
		try {
			if (e === "filter") me(i);
			else if (e === "toolbox") De(i);
			else if (e === "report") {
				if (i.start && i.end && i.start > i.end) throw Error("Start must be on or before end.");
				Pe(i);
			} else if (e === "month") {
				if (!/^\d{4}-\d{2}$/.test(i.month)) throw Error("Choose a month.");
				ze(i.month);
			} else if (e === "preferences") f((e) => ({
				...e,
				[p]: {
					mute: !!i.mute,
					digest: !!i.digest
				}
			}));
			else if (e === "create") {
				if (k(i), u((e) => ({
					...e,
					[p]: i
				})), i.related && !n.some((e) => e.id === i.related && e.department === "HR & Administration" == (i.department === "HR & Administration"))) throw Error("Choose a related thread in the same demo audience.");
				let e = ge(i, {
					id: String(o).padStart(4, "0"),
					actor: p
				});
				s((e) => e + 1), r((t) => [...t, e]), dt(e, "Published"), k({}), u((e) => {
					let t = { ...e };
					return delete t[p], t;
				}), A(""), se(e.id), ee("detail");
			} else if (e === "reply") {
				if (!st) throw Error("Open a discussion before posting a reply.");
				ft(_e(st, i, p), "Reply"), it((e) => {
					let t = { ...e };
					return delete t[p + ":" + st.id], t;
				}), ot("Reply posted in this synthetic demo session.");
			} else {
				if (!st) throw Error("Open a discussion before updating it.");
				ft(ve(st, {
					...i,
					action: e
				}, {
					actor: p,
					threads: n
				}), e);
			}
			rt((t) => ({
				...t,
				[e]: ""
			}));
		} catch (t) {
			rt((n) => ({
				...n,
				[e]: t?.message || "The action could not be completed."
			}));
		}
	}
	function _t(e, t = "", n = /* @__PURE__ */ new Date()) {
		return (0, l.createElement)(et, {
			threads: e,
			actor: p,
			query: t,
			onOpen: ut,
			asOf: n
		});
	}
	function vt() {
		let e = [
			"All Departments",
			"My Department",
			"Assigned to Me",
			"Following",
			"Closed"
		], t = ue.map((e) => ({
			status: e,
			count: G.filter((t) => t.status === e).length
		}));
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: He.feed,
			actions: (0, l.createElement)(_, {
				variant: "primary",
				onClick: () => pt("new")
			}, (0, l.createElement)(g, {
				name: "plus",
				size: 16
			}), "New thread")
		}), (0, l.createElement)(re, {
			items: e.map((e) => ({
				id: e,
				label: e
			})),
			activeId: te,
			onSelect: (e) => J("feed", e),
			label: "Discussion feed views"
		}), (0, l.createElement)("div", { className: "ic-metric-row" }, t.map((e) => (0, l.createElement)(tt, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => me((t) => ({
				...t,
				status: t.status === e.status ? "" : e.status
			}))
		}))), (0, l.createElement)(y, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, l.createElement)("form", {
			key: te + ":" + JSON.stringify(D),
			className: "ic-form",
			"data-ic-form": "filter",
			onSubmit: (e) => Y("filter", e)
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(z, {
			id: "ic-filter-query",
			name: "query",
			label: "Search",
			value: D.query,
			placeholder: "Search discussions…"
		}), (0, l.createElement)(B, {
			id: "ic-filter-department",
			name: "department",
			label: "Department",
			options: x.filter((e) => e !== pe),
			value: D.department,
			emptyLabel: "All departments"
		}), (0, l.createElement)(B, {
			id: "ic-filter-type",
			name: "type",
			label: "Type",
			options: ce,
			value: D.type,
			emptyLabel: "All types"
		}), (0, l.createElement)(B, {
			id: "ic-filter-priority",
			name: "priority",
			label: "Priority",
			options: le,
			value: D.priority,
			emptyLabel: "All priorities"
		}), (0, l.createElement)(B, {
			id: "ic-filter-status",
			name: "status",
			label: "Status",
			options: ue,
			value: D.status,
			emptyLabel: "All statuses"
		}), (0, l.createElement)(B, {
			id: "ic-filter-owner",
			name: "owner",
			label: "Owner",
			options: S,
			value: D.owner,
			emptyLabel: "All owners"
		}), (0, l.createElement)(z, {
			id: "ic-filter-start",
			name: "start",
			label: "From",
			type: "date",
			value: D.start
		}), (0, l.createElement)(z, {
			id: "ic-filter-end",
			name: "end",
			label: "To",
			type: "date",
			value: D.end
		}), (0, l.createElement)(B, {
			id: "ic-filter-sort",
			name: "sort",
			label: "Sort",
			options: [{
				id: "latest",
				name: "Latest activity"
			}, {
				id: "relevance",
				name: "Relevance"
			}],
			value: D.sort || "latest"
		})), (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
			type: "submit",
			variant: "primary"
		}, "Apply filters"), (0, l.createElement)(_, {
			type: "button",
			variant: "ghost",
			onClick: () => me({ sort: "latest" })
		}, "Clear")))), (0, l.createElement)("div", { className: "ic-list-heading" }, (0, l.createElement)("h2", null, "Discussions"), (0, l.createElement)("span", { className: "ic-muted-copy" }, G.length + " result(s)")), _t(G, D.query));
	}
	function yt() {
		let e = O.department || U.department, t = n.filter((t) => t.department === pe == (e === pe)).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), r = e === "HR & Administration" ? "Restricted to authorized HR and IT staff (simulated audience only)." : "Visible to all APSGroup users (simulated audience only).";
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / COMPOSE",
			title: "New Thread",
			description: He.new
		}), (0, l.createElement)(Ze, {
			formKey: "create",
			title: "Thread details",
			description: "Drafts and published records in this screen use synthetic demo data only.",
			submitLabel: "Publish thread",
			onSubmit: (e) => Y("create", e),
			onChange: mt,
			error: V.create
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-create-type",
			name: "type",
			label: "Type",
			options: ce,
			value: O.type || "Topic"
		}), (0, l.createElement)(B, {
			id: "ic-create-department",
			name: "department",
			label: "Owning workspace",
			options: x,
			value: O.department || U.department
		}), (0, l.createElement)(B, {
			id: "ic-create-priority",
			name: "priority",
			label: "Priority",
			options: le,
			value: O.priority || "Normal"
		}), (0, l.createElement)(B, {
			id: "ic-create-owner",
			name: "owner",
			label: "Owner (optional)",
			options: S,
			value: O.owner,
			emptyLabel: "Unassigned"
		}), (0, l.createElement)(z, {
			id: "ic-create-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: O.targetDate
		})), (0, l.createElement)(z, {
			id: "ic-create-title",
			name: "title",
			label: "Title",
			value: O.title,
			required: !0
		}), (0, l.createElement)(Ye, {
			id: "ic-create-body",
			name: "body",
			label: "Description",
			value: O.body,
			required: !0,
			hint: "For issues, describe what happened, the affected team or site, the impact and the requested action."
		}), (0, l.createElement)(Xe, null, (0, l.createElement)(z, {
			id: "ic-create-tags",
			name: "tags",
			label: "Tags",
			value: O.tags,
			placeholder: "Comma-separated tags"
		}), (0, l.createElement)(z, {
			id: "ic-create-next-action",
			name: "nextAction",
			label: "Next action",
			value: O.nextAction
		}), (0, l.createElement)(B, {
			id: "ic-create-mentions",
			name: "mentions",
			label: "Mention demo participant",
			options: S,
			value: O.mentions,
			emptyLabel: "No mention"
		}), (0, l.createElement)(B, {
			id: "ic-create-related",
			name: "related",
			label: "Related thread",
			options: t,
			value: O.related,
			emptyLabel: "No related thread"
		}), (0, l.createElement)(z, {
			id: "ic-create-attachment",
			name: "attachment",
			label: "Attachment name",
			value: O.attachment,
			hint: "Prototype only; this field does not upload a file."
		})), (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, { onClick: () => J("draft") }, "Save draft")), (0, l.createElement)("p", {
			className: "ic-audience-note",
			role: "status"
		}, r), (0, l.createElement)("p", { className: "ic-muted-copy" }, "Formatting supported in the prototype: **bold**, *italic* and [label](https://example.com)."), he ? (0, l.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, he) : null));
	}
	function X() {
		if (!st) return (0, l.createElement)(ie, {
			title: "Discussion unavailable",
			description: "The selected discussion may have been removed from this demo session.",
			action: (0, l.createElement)(_, { onClick: () => pt("feed") }, "Back to feed")
		});
		let e = st, t = e.status === "Closed", r = e.resolutions.at(-1), i = p + ":" + e.id, a = H[i] || {}, o = [...e.history].sort((e, t) => e.at.localeCompare(t.at)), s = n.filter((t) => t.id !== e.id && t.department === "HR & Administration" == (e.department === "HR & Administration")).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), c = [
			(0, l.createElement)(_, {
				key: "follow",
				variant: "secondary",
				onClick: () => J("follow")
			}, (0, l.createElement)(g, {
				name: "bookmark",
				size: 15
			}), e.followers.includes(p) ? "Unfollow" : "Follow"),
			(0, l.createElement)(_, {
				key: "mute",
				variant: "secondary",
				onClick: () => J("mute")
			}, (0, l.createElement)(g, {
				name: "volume-x",
				size: 15
			}), e.muted.includes(p) ? "Unmute" : "Mute"),
			(0, l.createElement)(_, {
				key: "pin",
				variant: "secondary",
				onClick: () => J("pin")
			}, (0, l.createElement)(g, {
				name: e.pinned ? "pin-off" : "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread")
		];
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)("div", { className: "ic-detail-back" }, (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => pt("feed")
		}, (0, l.createElement)(g, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, l.createElement)(b, {
			eyebrow: e.reference + " / " + e.department,
			title: e.title,
			description: He.detail,
			actions: c
		}), (0, l.createElement)("div", { className: "ic-detail-meta" }, (0, l.createElement)(ne, { status: e.status }), (0, l.createElement)(v, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority"), (0, l.createElement)(v, { tone: "neutral" }, e.type), (0, l.createElement)("span", { className: "ic-detail-meta__item" }, (0, l.createElement)(g, {
			name: "users",
			size: 14
		}), "Author: " + I(e.author) + " · Owner: " + I(e.owner)), (0, l.createElement)("span", { className: "ic-detail-meta__item" }, (0, l.createElement)(g, {
			name: "calendar-days",
			size: 14
		}), "Due: " + (e.targetDate || "—"))), (0, l.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + e.department + " · " + e.type + " · " + e.priority + " · " + e.status), (0, l.createElement)("div", {
			key: e.id + ":" + e.lastActivity,
			className: "ic-detail-layout"
		}, (0, l.createElement)("div", { className: "ic-detail-main" }, (0, l.createElement)(y, { title: Ge("file-plus", "Thread overview") }, (0, l.createElement)("div", { className: "ic-thread-overview-grid" }, (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Created"), (0, l.createElement)("strong", null, We(e.createdAt))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Last activity"), (0, l.createElement)("strong", null, We(e.lastActivity))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Assigned owner"), (0, l.createElement)("strong", null, I(e.owner))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Target date"), (0, l.createElement)("strong", null, e.targetDate || "Not set"))), e.revisions.length ? (0, l.createElement)("div", { className: "ic-thread-current-description" }, (0, l.createElement)("strong", null, "Current description"), (0, l.createElement)(Je, { value: e.body })) : null, e.nextAction ? (0, l.createElement)("p", { className: "ic-next-action ic-inline-icon" }, (0, l.createElement)(g, {
			name: "flag",
			size: 15
		}), "Next action: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, l.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waitingOn + " for " + e.waitingFor + " · Since " + L(e.waitingSince)) : null, e.attachment ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
			name: "paperclip",
			size: 14
		}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
			name: "at-sign",
			size: 14
		}), "Mentions: " + e.mentions.map(I).join(", ")) : null, e.related ? (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => ut(e.related)
		}, (0, l.createElement)(g, {
			name: "arrow-up-right",
			size: 15
		}), "Open related discussion") : null, (0, l.createElement)(Qe, { tags: e.tags })), t && r ? (0, l.createElement)(y, {
			title: "Resolution",
			description: r.outcome
		}, (0, l.createElement)(Je, { value: r.summary }), (0, l.createElement)("p", { className: "ic-muted-copy" }, "Closed by " + I(r.closer) + " · " + L(r.at) + " · Credited: " + I(r.credited)), r.duplicate ? (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => ut(r.duplicate)
		}, "Open canonical discussion") : null) : null, (0, l.createElement)(y, {
			title: Ge("activity", "Activity timeline"),
			description: e.replies.filter((e) => !e.hidden).length + " visible replies · " + e.history.length + " recorded events"
		}, e.history.length ? (0, l.createElement)("ol", {
			className: "ic-activity-timeline",
			"aria-label": "Thread activity timeline"
		}, o.map((t) => {
			let n = t.kind === "Reply" ? e.replies.find((e) => e.id === t.detail) : null, r = t.kind === "Closed" ? e.resolutions.find((e) => e.at === t.at) : null;
			return (0, l.createElement)("li", {
				key: t.id,
				className: "ic-timeline-item",
				"data-kind": t.kind,
				tabIndex: -1,
				"data-ic-target": t.id
			}, (0, l.createElement)("span", { className: "ic-timeline-item__marker" }, (0, l.createElement)(g, {
				name: Ke(t.kind),
				size: 16
			})), (0, l.createElement)("article", { className: "ic-timeline-item__panel" }, (0, l.createElement)("header", { className: "ic-timeline-item__header" }, (0, l.createElement)("div", { className: "ic-timeline-item__heading" }, (0, l.createElement)("strong", null, t.kind === "Published" ? "Thread published" : t.kind), (0, l.createElement)("span", null, I(t.actor))), (0, l.createElement)("time", { dateTime: t.at }, We(t.at))), t.kind === "Published" ? (0, l.createElement)("div", { className: "ic-timeline-item__body" }, (0, l.createElement)(Je, { value: e.revisions[0]?.body || e.body }), e.attachment ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + e.mentions.map(I).join(", ")) : null, (0, l.createElement)(Qe, { tags: e.tags })) : t.kind === "Edited" ? (0, l.createElement)("div", { className: "ic-timeline-item__body" }, (0, l.createElement)("p", null, t.detail || "Description revised."), (0, l.createElement)("strong", { className: "ic-timeline-item__revision-label" }, "Updated description"), (0, l.createElement)(Je, { value: qe(e, t) })) : t.kind === "Reply" ? n ? (0, l.createElement)("div", {
				className: "ic-timeline-item__body",
				tabIndex: -1,
				"data-ic-target": n.id
			}, n.hidden ? (0, l.createElement)(v, { tone: "warning" }, "Reply hidden by demo moderator") : (0, l.createElement)("div", { className: "ic-reply__body" }, n.quote ? (0, l.createElement)("blockquote", null, (0, l.createElement)(Je, { value: e.replies.find((e) => e.id === n.quote && !e.hidden)?.body || "Quoted reply unavailable." })) : null, (0, l.createElement)(Je, { value: n.body }), n.attachment ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + n.attachment) : null, n.mentions.length ? (0, l.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, l.createElement)(g, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + n.mentions.map(I).join(", ")) : null), n.hidden ? null : (0, l.createElement)("div", { className: "ic-timeline-item__actions" }, (0, l.createElement)(_, {
				size: "small",
				variant: "ghost",
				onClick: () => {
					ht(e.id, p, "quote", n.id), E("ic-reply-composer");
				}
			}, (0, l.createElement)(g, {
				name: "reply",
				size: 14
			}), "Quote reply"))) : (0, l.createElement)("p", { className: "ic-muted-copy" }, "Reply details are unavailable in this demo record.") : (0, l.createElement)("div", { className: "ic-timeline-item__body" }, r ? (0, l.createElement)(v, { tone: "success" }, r.outcome) : null, (0, l.createElement)("p", null, t.detail || "Discussion activity recorded."))));
		})) : (0, l.createElement)(ie, {
			title: "No activity yet",
			description: "The first post and replies will appear here."
		})), t ? (0, l.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : (0, l.createElement)("div", {
			className: "ic-reply-composer",
			tabIndex: -1,
			"data-ic-target": "ic-reply-composer"
		}, (0, l.createElement)(Ze, {
			formKey: "reply",
			title: Ge("message-square", "Write a reply"),
			submitLabel: "Post reply",
			submitIcon: "send",
			onSubmit: (e) => Y("reply", e),
			error: V.reply
		}, (0, l.createElement)(Ye, {
			id: "ic-reply-body",
			name: "body",
			label: "Reply",
			value: a.body || "",
			onChange: (t) => ht(e.id, p, "body", t.target.value),
			required: !0,
			rows: 5,
			placeholder: "Share an update or ask a follow-up question…"
		}), (0, l.createElement)("div", { className: "ic-reply-composer__toolbar" }, (0, l.createElement)("span", { className: "ic-reply-composer__hint" }, "Formatting: **bold**, *italic* and [link](https://example.com)."), (0, l.createElement)("span", {
			className: "ic-reply-composer__count",
			"aria-live": "polite"
		}, (a.body || "").length + " characters")), (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-reply-quote",
			name: "quote",
			label: "Quote reply",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			value: a.quote || "",
			onChange: (t) => ht(e.id, p, "quote", t.target.value),
			emptyLabel: "No quote"
		}), (0, l.createElement)(B, {
			id: "ic-reply-mention",
			name: "mentions",
			label: "Mention demo participant",
			options: S,
			value: a.mentions || "",
			onChange: (t) => ht(e.id, p, "mentions", t.target.value),
			emptyLabel: "No mention"
		}), (0, l.createElement)(z, {
			id: "ic-reply-attachment",
			name: "attachment",
			label: "Attachment reference",
			value: a.attachment || "",
			onChange: (t) => ht(e.id, p, "attachment", t.target.value),
			hint: "Demo reference only; no file is uploaded."
		})))), at ? (0, l.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, at) : null, (0, l.createElement)("details", { className: "ic-disclosure" }, (0, l.createElement)("summary", null, "Description revisions and resolution history"), (0, l.createElement)(y, { title: "Description revisions" }, e.revisions.length ? e.revisions.map((e, t) => (0, l.createElement)("p", { key: t }, L(e.at) + " · " + e.body)) : (0, l.createElement)("p", { className: "ic-muted-copy" }, "No description revisions.")), (0, l.createElement)(y, { title: "Resolution history" }, e.resolutions.length ? e.resolutions.map((e) => (0, l.createElement)("p", {
			key: e.id,
			tabIndex: -1,
			"data-ic-target": e.id
		}, e.outcome + " · " + e.summary)) : (0, l.createElement)("p", { className: "ic-muted-copy" }, "No resolution recorded.")))), (0, l.createElement)("aside", {
			className: "ic-detail-aside",
			"aria-label": "Discussion workflow"
		}, t ? (0, l.createElement)("div", { className: "ic-workflow-forms" }, (0, l.createElement)(Ze, {
			formKey: "request-reopen",
			title: Ge("rotate-ccw", "Request reopening"),
			submitLabel: "Request reopening",
			onSubmit: (e) => Y("request-reopen", e),
			error: V["request-reopen"]
		}, (0, l.createElement)(Ye, {
			id: "ic-request-reopen-reason",
			name: "reason",
			label: "Reason",
			required: !0
		})), (0, l.createElement)(Ze, {
			formKey: "reopen",
			title: Ge("rotate-ccw", "Reopen discussion"),
			submitLabel: "Reopen thread",
			onSubmit: (e) => Y("reopen", e),
			error: V.reopen
		}, (0, l.createElement)(Ye, {
			id: "ic-reopen-reason",
			name: "reason",
			label: "Reopening reason",
			required: !0
		}), (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-reopen-owner",
			name: "owner",
			label: "Owner",
			options: S,
			value: e.owner,
			emptyLabel: "Keep current owner"
		}), (0, l.createElement)(z, {
			id: "ic-reopen-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		})), (0, l.createElement)("p", { className: "ic-muted-copy" }, "Reopening restores the active discussion and preserves previous resolution history."))) : (0, l.createElement)("div", { className: "ic-workflow-forms" }, (0, l.createElement)(Ze, {
			formKey: "update",
			title: "Update progress",
			submitLabel: "Save progress",
			onSubmit: (e) => Y("update", e),
			error: V.update
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-update-status",
			name: "status",
			label: "Status",
			options: ue.slice(0, 3),
			value: e.status
		}), (0, l.createElement)(B, {
			id: "ic-update-priority",
			name: "priority",
			label: "Priority",
			options: le,
			value: e.priority
		}), (0, l.createElement)(B, {
			id: "ic-update-owner",
			name: "owner",
			label: "Owner",
			options: S,
			value: e.owner,
			emptyLabel: "Unassigned"
		}), (0, l.createElement)(z, {
			id: "ic-update-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		}), (0, l.createElement)(z, {
			id: "ic-update-next",
			name: "nextAction",
			label: "Next action",
			value: e.nextAction
		}), (0, l.createElement)(z, {
			id: "ic-update-waiting-on",
			name: "waitingOn",
			label: "Waiting on",
			value: e.waitingOn
		}), (0, l.createElement)(z, {
			id: "ic-update-waiting-for",
			name: "waitingFor",
			label: "Input needed",
			value: e.waitingFor
		}))), (0, l.createElement)(Ze, {
			formKey: "transfer",
			title: "Transfer discussion",
			submitLabel: "Transfer thread",
			onSubmit: (e) => Y("transfer", e),
			error: V.transfer
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-transfer-department",
			name: "department",
			label: "Destination workspace",
			options: x.filter((t) => t === pe == (e.department === pe)),
			value: fe || e.department,
			onChange: (e) => w(e.target.value)
		}), (0, l.createElement)(B, {
			id: "ic-transfer-owner",
			name: "owner",
			label: "Destination owner",
			options: S.filter((t) => t.department === (fe || e.department)),
			value: "",
			emptyLabel: "Destination triage queue"
		}))), (0, l.createElement)(Ze, {
			formKey: "request-close",
			title: "Request closure",
			submitLabel: "Request closure",
			onSubmit: (e) => Y("request-close", e),
			error: V["request-close"]
		}, (0, l.createElement)(B, {
			id: "ic-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: de,
			emptyLabel: "Choose outcome"
		}), (0, l.createElement)(Ye, {
			id: "ic-request-close-summary",
			name: "summary",
			label: "Proposed resolution",
			required: !0
		})), (0, l.createElement)(Ze, {
			formKey: "close",
			title: "Close discussion",
			submitLabel: "Close thread",
			onSubmit: (e) => Y("close", e),
			error: V.close
		}, (0, l.createElement)(B, {
			id: "ic-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: de,
			emptyLabel: "Choose outcome"
		}), (0, l.createElement)(Ye, {
			id: "ic-close-summary",
			name: "summary",
			label: "Resolution summary",
			required: !0
		}), (0, l.createElement)(B, {
			id: "ic-close-duplicate",
			name: "duplicate",
			label: "Canonical duplicate",
			options: s,
			emptyLabel: "Not applicable"
		}), (0, l.createElement)(B, {
			id: "ic-close-credited",
			name: "credited",
			label: "Credited employee",
			options: S,
			value: e.owner,
			emptyLabel: "Choose employee"
		}), (0, l.createElement)(z, {
			id: "ic-close-override",
			name: "overrideReason",
			label: "Attribution override reason"
		})), (0, l.createElement)(Ze, {
			formKey: "edit",
			title: "Edit description",
			submitLabel: "Save revision",
			onSubmit: (e) => Y("edit", e),
			error: V.edit
		}, (0, l.createElement)(Ye, {
			id: "ic-edit-body",
			name: "body",
			label: "Edit description",
			value: e.body,
			required: !0
		})), e.replies.some((e) => !e.hidden) ? (0, l.createElement)(Ze, {
			formKey: "hide-reply",
			title: "Moderate a reply",
			submitLabel: "Hide reply",
			onSubmit: (e) => Y("hide-reply", e),
			error: V["hide-reply"]
		}, (0, l.createElement)(B, {
			id: "ic-hide-reply-id",
			name: "reply",
			label: "Reply to moderate",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			emptyLabel: "Choose reply"
		}), (0, l.createElement)(Ye, {
			id: "ic-hide-reply-reason",
			name: "reason",
			label: "Moderation reason",
			required: !0
		})) : null))));
	}
	function bt() {
		let e = Ae ? be(n) : t.snapshot, r = xe(e, N), i = r[Oe] || [], a = ue.map((e) => ({
			status: e,
			count: r[e].length
		})), o = Object.values(r).flat(), s = o.filter((e) => e.status !== "Closed" && e.priority === "High").length, c = o.filter((t) => t.status !== "Closed" && t.targetDate && t.targetDate <= C(e.asOf)).length, u = o.filter((e) => e.status !== "Closed" && !e.owner).length;
		return (0, l.createElement)("div", { className: ["ic-page-stack", Me ? "ic-meeting-mode" : ""].filter(Boolean).join(" ") }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / DAILY BRIEFING",
			title: "Daily Toolbox",
			description: "Status as of " + new Date(e.asOf).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT · " + (N.department || "All Group Workspaces"),
			actions: (0, l.createElement)(_, {
				variant: "secondary",
				onClick: () => J("meeting")
			}, Me ? "Exit meeting view" : "Meeting view")
		}), (0, l.createElement)("div", { className: "ic-toolbar-row" }, (0, l.createElement)(v, { tone: Ae ? "success" : "info" }, Ae ? "Live view" : "Entry snapshot"), (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => J("live")
		}, Ae ? "Show snapshot" : "Show live")), (0, l.createElement)(Ze, {
			formKey: "toolbox",
			title: "Briefing scope",
			submitLabel: "Apply scope",
			onSubmit: (e) => Y("toolbox", e),
			error: V.toolbox
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(B, {
			id: "ic-toolbox-department",
			name: "department",
			label: "Workspace",
			options: x.filter((e) => e !== pe),
			value: N.department,
			emptyLabel: "All Group Workspaces"
		}), (0, l.createElement)(B, {
			id: "ic-toolbox-owner",
			name: "owner",
			label: "Owner",
			options: S.filter((e) => e.department !== pe),
			value: N.owner,
			emptyLabel: "All owners"
		}))), (0, l.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, a.map((e) => (0, l.createElement)(tt, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => J("queue", e.status)
		}))), (0, l.createElement)("div", { className: "ic-briefing-highlights" }, (0, l.createElement)(v, { tone: "warning" }, "High priority · " + s), (0, l.createElement)(v, { tone: c ? "warning" : "neutral" }, "Due / overdue · " + c), (0, l.createElement)(v, { tone: u ? "info" : "neutral" }, "Unassigned · " + u), (0, l.createElement)(v, { tone: "warning" }, "Waiting · " + r["Waiting for Input"].length)), (0, l.createElement)("div", { className: "ic-list-heading" }, (0, l.createElement)("h2", null, Oe), (0, l.createElement)("span", { className: "ic-muted-copy" }, i.length + " item(s)")), _t(i, "", e.asOf));
	}
	function xt() {
		let e = F(ye(n, { department: j })), t = [
			["Pinned threads", e.pinned],
			["Active threads", e.active],
			["Closed threads", e.closed]
		];
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: He.departments
		}), (0, l.createElement)("div", { className: "ic-department-grid" }, x.map((e) => {
			let t = n.filter((t) => t.department === e).length;
			return (0, l.createElement)(_, {
				key: e,
				variant: j === e ? "primary" : "secondary",
				className: "ic-department-tile",
				"aria-label": e + " · " + t,
				onClick: () => M(j === e ? "" : e)
			}, (0, l.createElement)("span", null, e), (0, l.createElement)(v, { tone: "neutral" }, String(t)));
		})), j ? (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)("div", { className: "ic-list-heading" }, (0, l.createElement)("h2", null, j), (0, l.createElement)(_, {
			variant: "primary",
			onClick: () => J("department-new", j)
		}, "New thread")), t.map(([e, t]) => (0, l.createElement)(y, {
			key: e,
			title: e + " · " + t.length,
			description: t.length + " discussion(s)"
		}, _t(t, "")))) : (0, l.createElement)(ie, {
			title: "Choose a department",
			description: "Select a workspace above to browse its pinned, active and closed discussions."
		}));
	}
	function St() {
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notifications",
			description: "Review activity for the selected synthetic demo participant.",
			actions: (0, l.createElement)(_, {
				variant: "secondary",
				onClick: () => J("read-all")
			}, "Mark all read")
		}), ct.length ? (0, l.createElement)("div", { className: "ic-notification-list" }, ct.map((e) => (0, l.createElement)("article", {
			key: e.id,
			className: "ic-notification"
		}, (0, l.createElement)("div", null, (0, l.createElement)(_, {
			variant: "ghost",
			className: "ic-notification__title",
			onClick: () => J("notice", String(e.id))
		}, e.text), (0, l.createElement)("p", { className: "ic-muted-copy" }, e.read ? "Read" : "Unread"))))) : (0, l.createElement)(ie, {
			title: "You're all caught up",
			description: "New mentions, assignments and discussion activity will appear here in the demo."
		}), (0, l.createElement)(Ze, {
			formKey: "preferences",
			title: "Notification preferences",
			description: "These preferences affect synthetic demo events only.",
			submitLabel: "Save preferences",
			onSubmit: (e) => Y("preferences", e),
			error: V.preferences
		}, (0, l.createElement)("label", { className: "ic-check-field" }, (0, l.createElement)("input", {
			type: "checkbox",
			name: "mute",
			defaultChecked: !!d[p]?.mute
		}), (0, l.createElement)("span", null, "Mute routine updates")), (0, l.createElement)("label", { className: "ic-check-field" }, (0, l.createElement)("input", {
			type: "checkbox",
			name: "digest",
			defaultChecked: !!d[p]?.digest
		}), (0, l.createElement)("span", null, "Daily digest preference (demo only)"))));
	}
	function Ct() {
		let e = R ? K.length : 10, t = Be(n, P), r = q[2], i = q.filter((e, t) => t < 3 || r && e.points === r.points && e.closures === r.closures && e.total === r.total), a = (e, t) => (0, l.createElement)(nt, {
			columns: [{
				key: "name",
				label: "Employee"
			}, {
				key: t,
				label: t === "total" ? "Participation" : t === "threads" ? "Threads" : "Replies"
			}],
			rows: e
		});
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / INSIGHTS",
			title: "Management Reports",
			description: "Participation volume · synthetic group-visible activity only. HR activity is excluded."
		}), (0, l.createElement)(re, {
			items: [{
				id: "Participation",
				label: "Participation"
			}, {
				id: "Monthly Top 3",
				label: "Monthly Top 3"
			}],
			activeId: Fe,
			onSelect: (e) => J("report-tab", e),
			label: "Management report views"
		}), Fe === "Monthly Top 3" ? (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(Ze, {
			formKey: "month",
			title: "Recognition month",
			submitLabel: "Apply month",
			onSubmit: (e) => Y("month", e),
			error: V.month
		}, (0, l.createElement)(z, {
			id: "ic-report-month",
			name: "month",
			label: "Month",
			type: "month",
			value: Re,
			required: !0
		})), (0, l.createElement)("p", { className: "ic-muted-copy" }, Re + (Re === C().slice(0, 7) ? " · Preliminary" : " · Demo historical result")), i.length ? i.map((e) => (0, l.createElement)(y, {
			key: e.id,
			title: e.name + " · " + e.points + " points",
			description: e.department
		}, (0, l.createElement)("p", null, e.threads + " threads · " + e.replies + " replies · " + e.closures + " qualifying closures" + (e.tied ? " · Tie" : "")), (0, l.createElement)("div", { className: "ic-inline-actions" }, e.evidence.map((e) => (0, l.createElement)(_, {
			key: e,
			variant: "ghost",
			onClick: () => ut(e)
		}, n.find((t) => t.id === e)?.reference || e))))) : (0, l.createElement)(ie, {
			title: "No qualifying contributors",
			description: "No participant currently meets the prototype recognition criteria."
		})) : (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)("div", { className: "ic-range-actions" }, [
			7,
			30,
			90
		].map((e) => (0, l.createElement)(_, {
			key: e,
			variant: "secondary",
			onClick: () => J("range", e)
		}, e + " days"))), (0, l.createElement)(Ze, {
			formKey: "report",
			title: "Report filters",
			submitLabel: "Apply filters",
			onSubmit: (e) => Y("report", e),
			error: V.report
		}, (0, l.createElement)(Xe, null, (0, l.createElement)(z, {
			id: "ic-report-start",
			name: "start",
			label: "Start",
			type: "date",
			value: P.start
		}), (0, l.createElement)(z, {
			id: "ic-report-end",
			name: "end",
			label: "End",
			type: "date",
			value: P.end
		}), (0, l.createElement)(B, {
			id: "ic-report-department",
			name: "department",
			label: "Workspace",
			options: x.filter((e) => e !== pe),
			value: P.department,
			emptyLabel: "All Group Workspaces"
		}), (0, l.createElement)(B, {
			id: "ic-report-company",
			name: "company",
			label: "Company",
			options: [...new Set(S.map((e) => e.company))],
			value: P.company,
			emptyLabel: "All companies"
		}), (0, l.createElement)(B, {
			id: "ic-report-office",
			name: "office",
			label: "Office",
			options: [...new Set(S.map((e) => e.office))],
			value: P.office,
			emptyLabel: "All offices"
		}))), (0, l.createElement)("p", { className: "ic-muted-copy" }, K.length + " distinct contributors · " + P.start + " to " + P.end + " · Refreshed " + (/* @__PURE__ */ new Date()).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT"), (0, l.createElement)(y, { title: "Weekly activity" }, (0, l.createElement)(nt, {
			columns: [
				{
					key: "week",
					label: "Week starting"
				},
				{
					key: "threads",
					label: "Threads"
				},
				{
					key: "replies",
					label: "Replies"
				},
				{
					key: "total",
					label: "Total",
					render: (e) => e.threads + e.replies
				}
			],
			rows: t
		})), (0, l.createElement)("div", { className: "ic-list-heading" }, (0, l.createElement)("h2", null, "Participation rankings"), (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => J("report-all")
		}, R ? "Show top 10" : "View all")), (0, l.createElement)(y, { title: "Most Active Users" }, a(K.slice(0, e), "total")), (0, l.createElement)(y, { title: "Most Thread Creators" }, a([...K].sort((e, t) => t.threads - e.threads || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "threads")), (0, l.createElement)(y, { title: "Most Replies" }, a([...K].sort((e, t) => t.replies - e.replies || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "replies")), (0, l.createElement)(y, { title: "Participation by Department" }, x.filter((e) => e !== "HR & Administration" && (!P.department || e === P.department)).map((e) => {
			let t = Se(n, {
				...P,
				department: e
			});
			return (0, l.createElement)("p", { key: e }, e + " · " + t.reduce((e, t) => e + t.total, 0) + " contributions · " + t.length + " contributors");
		}))));
	}
	function wt() {
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / CONFIGURATION",
			title: "Administration",
			description: "Read-only synthetic directory and workspace preview. No CRM role or membership changes are made here."
		}), (0, l.createElement)(y, {
			title: "Demo directory",
			description: "Fictional participants used by the frontend prototype."
		}, (0, l.createElement)("div", { className: "ic-directory-grid" }, S.map((e) => (0, l.createElement)("article", {
			key: e.id,
			className: "ic-directory-person"
		}, (0, l.createElement)("span", { className: "ic-avatar" }, e.name.split(" ").map((e) => e[0]).slice(0, 2).join("")), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, e.name), (0, l.createElement)("p", { className: "ic-muted-copy" }, e.department), (0, l.createElement)("p", { className: "ic-muted-copy" }, e.company + " · " + e.office)))))), (0, l.createElement)(y, { title: "Workspace audiences" }, x.map((e) => (0, l.createElement)("div", {
			key: e,
			className: "ic-workspace-audience"
		}, (0, l.createElement)("strong", null, e), (0, l.createElement)(v, { tone: e === "HR & Administration" ? "warning" : "success" }, e === "HR & Administration" ? "Restricted HR · prototype" : "Group")))));
	}
	function Tt() {
		return h === "feed" ? vt() : h === "toolbox" ? bt() : h === "departments" ? xt() : h === "new" ? yt() : h === "detail" ? X() : h === "notifications" ? St() : h === "reports" ? Ct() : wt();
	}
	return (0, l.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react"
	}, (0, l.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, l.createElement)("div", { className: "ic-portal__brand" }, (0, l.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, "INTRACOM"), (0, l.createElement)("span", null, "Internal communications"))), (0, l.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, Ve.map((e) => (0, l.createElement)(_, {
		key: e.id,
		variant: h === e.id ? "secondary" : "ghost",
		className: ["ic-portal__nav-item", h === e.id ? "is-active" : ""].filter(Boolean).join(" "),
		"aria-current": h === e.id ? "page" : void 0,
		onClick: () => pt(e.id)
	}, (0, l.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, l.createElement)(g, {
		name: e.icon,
		size: 18
	})), (0, l.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && W ? (0, l.createElement)("span", { className: "ic-portal__nav-count" }, String(W)) : null))), (0, l.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, l.createElement)("label", { htmlFor: "ic-demo-participant" }, "Demo participant"), (0, l.createElement)("select", {
		id: "ic-demo-participant",
		value: p,
		onChange: gt
	}, S.map((e) => (0, l.createElement)("option", {
		key: e.id,
		value: e.id
	}, e.name))), (0, l.createElement)(v, { tone: "warning" }, "Synthetic data only"))), (0, l.createElement)("div", { className: "ic-portal__main" }, (0, l.createElement)("header", { className: "ic-portal__topbar" }, (0, l.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, l.createElement)("span", null, "Workspace"), (0, l.createElement)(g, {
		name: "chevron-right",
		size: 14
	}), (0, l.createElement)("strong", null, lt.label)), (0, l.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, l.createElement)("span", { className: "ic-portal__actor" }, U.name), (0, l.createElement)(_, {
		variant: "primary",
		size: "small",
		onClick: () => pt("new")
	}, (0, l.createElement)(g, {
		name: "plus",
		size: 15
	}), "New thread"))), (0, l.createElement)("div", { className: "ic-portal__notice" }, "Frontend prototype · Synthetic demo records only. No CRM backend writes, real employee data or file uploads are performed."), (0, l.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Tt()), (0, l.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Discuss issues. Assign actions. Track resolutions.")));
}
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var rt = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function H(e) {
	return typeof e == "string" && rt.test(e);
}
// frontend/apps/Intracom/native-repository.js
var it = /* @__PURE__ */ new Set([
	"create",
	"edit",
	"rename",
	"delete",
	"delete-batch",
	"reply",
	"attach",
	"hide-reply",
	"update",
	"transfer",
	"request-close",
	"close",
	"request-reopen",
	"reopen",
	"pin",
	"follow",
	"unfollow",
	"mark-read",
	"mark-unread"
]), at = /* @__PURE__ */ new Set([
	"follow",
	"unfollow",
	"mark-read",
	"mark-unread"
]), ot = /* @__PURE__ */ new Set([
	"Open",
	"In Progress",
	"Waiting for Input",
	"Closed"
]), U = /* @__PURE__ */ new Set([
	"Low",
	"Normal",
	"High"
]), st = /* @__PURE__ */ new Set([
	"Topic",
	"Issue",
	"Request",
	"Decision"
]), ct = (e) => typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e), W = (e) => typeof e == "string" && Number.isFinite(Date.parse(e)), G = (e, t) => e === null || t(e), K = (e) => typeof e == "object" && !!e && !Array.isArray(e);
function q(e, t) {
	if (!e) throw Error(t);
}
var lt = (e) => typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e), ut = (e) => typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
function dt(e, t, n) {
	return K(e) && H(e.id) && H(e.uploaderId) && K(e.uploader) && e.uploader.id === e.uploaderId && lt(e.fileName) && ut(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		n,
		t,
		e.uploaderId,
		e.id
	].join("/") && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt));
}
function ft(e, t, n, r) {
	return H(e.attachmentId) && lt(e.fileName) && ut(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		r,
		t,
		n,
		e.attachmentId
	].join("/");
}
function pt({ auth: e, api: t, workspaceId: n } = {}) {
	let r = e?.userId;
	q(e?.isSignedIn && H(r) && n === "00000000-0000-4000-8000-000000000001" && typeof t?.rpc == "function", "INTRACOM requires the existing signed Work Management session.");
	function i() {
		q(e.isSignedIn && e.userId === r, "INTRACOM session changed.");
	}
	async function a(e, r, a) {
		i();
		let o = await t.rpc(e, {
			p_workspace_id: n,
			...r
		});
		return i(), q(K(o) && o.contract === a && o.workspaceId === n, "INTRACOM server returned an unexpected contract."), o;
	}
	return {
		async loadDirectory() {
			let e = await a("intracom_directory_v1", {}, "intracom-directory-v1");
			return q(e.actor?.id === r && Array.isArray(e.departments) && Array.isArray(e.people) && typeof e.officeAvailable == "boolean", "Invalid INTRACOM directory response."), e;
		},
		async listThreads(e = {}, { limit: t = 50, cursor: n = null } = {}) {
			q(K(e) && Number.isInteger(t) && t >= 1 && t <= 100 && (n === null || K(n)), "Invalid discussion filter or page size.");
			let r = await a("intracom_list_v1", {
				p_filter: e,
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1");
			return q(Array.isArray(r.items) && r.items.every((e) => K(e) ? ![
				"isFollowing",
				"isUnread",
				"unreadCount",
				"lastReadVersion"
			].some((t) => t in e) || typeof e.isFollowing == "boolean" && typeof e.isUnread == "boolean" && Number.isSafeInteger(e.unreadCount) && e.unreadCount >= 0 && Number.isSafeInteger(e.lastReadVersion) && e.lastReadVersion >= 0 : !1) && (r.nextCursor === null || K(r.nextCursor)), "Invalid INTRACOM discussion list."), r;
		},
		async loadNotifications({ kind: e = "all", limit: t = 50, cursor: n = null } = {}) {
			let r = /* @__PURE__ */ new Set([
				"all",
				"unread",
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			]), i = n === null || K(n) && Object.keys(n).length === 2 && H(n.id) && typeof n.createdAt == "string" && Number.isFinite(Date.parse(n.createdAt));
			q(r.has(e) && Number.isInteger(t) && t >= 1 && t <= 50 && i, "Invalid INTRACOM notification filter, cursor or page size.");
			let o = await a("intracom_list_v1", {
				p_filter: {
					notificationInbox: !0,
					notificationKind: e
				},
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1"), s = o?.nextCursor === null || K(o?.nextCursor) && Object.keys(o.nextCursor).length === 2 && H(o.nextCursor.id) && typeof o.nextCursor.createdAt == "string" && Number.isFinite(Date.parse(o.nextCursor.createdAt));
			return q(K(o) && Array.isArray(o.notifications) && o.notifications.length <= t && Number.isSafeInteger(o.unreadCount) && o.unreadCount >= 0 && Number.isSafeInteger(o.totalCount) && o.totalCount >= o.notifications.length && typeof o.hasMore == "boolean" && s && o.hasMore === (o.nextCursor !== null) && o.notifications.every((e) => K(e) && H(e.id) && [
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			].includes(e.kind) && typeof e.eventKind == "string" && e.eventKind.length > 0 && H(e.threadId) && typeof e.threadReference == "string" && typeof e.threadTitle == "string" && typeof e.departmentId == "string" && Number.isSafeInteger(e.eventVersion) && e.eventVersion > 0 && H(e.actorId) && K(e.actor) && (e.replyId === null || H(e.replyId)) && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt)) && (e.readAt === null || typeof e.readAt == "string" && Number.isFinite(Date.parse(e.readAt))) && typeof e.isUnread == "boolean" && e.isUnread === (e.readAt === null)), "Invalid INTRACOM notification inbox response."), o;
		},
		async loadThread(e) {
			q(H(e), "Invalid discussion identifier.");
			let t = await a("intracom_detail_v1", { p_thread_id: e }, "intracom-detail-v1"), r = t.attachments === void 0 ? [] : t.attachments;
			return q(t.thread?.id === e && Number.isSafeInteger(t.thread.version) && t.thread.version > 0 && Array.isArray(t.replies) && Array.isArray(t.events) && Array.isArray(t.resolutions) && Array.isArray(r) && r.every((t) => dt(t, e, n)) && (t.personalState === void 0 || K(t.personalState) && typeof t.personalState.isFollowing == "boolean" && typeof t.personalState.isUnread == "boolean" && Number.isSafeInteger(t.personalState.unreadCount) && t.personalState.unreadCount >= 0 && Number.isSafeInteger(t.personalState.lastReadVersion) && t.personalState.lastReadVersion >= 0), "Invalid INTRACOM discussion detail."), {
				...t,
				attachments: r
			};
		},
		async submit(e) {
			q(K(e) && it.has(e.action) && H(e.requestId) && K(e.record), "Invalid INTRACOM command.");
			let t = e.action === "create";
			q(t ? e.threadId == null && e.expectedVersion == null : H(e.threadId) && Number.isSafeInteger(e.expectedVersion) && e.expectedVersion >= 1, "Invalid INTRACOM thread version.");
			let i = ["delete", "delete-batch"].includes(e.action), o = [];
			if (e.action === "rename" && q(Object.keys(e.record).length === 1 && typeof e.record.title == "string" && e.record.title.trim().length > 0, "A non-empty discussion title is required."), e.action === "delete" && (q(Object.keys(e.record).length === 0, "Invalid deletion payload."), o = [e.threadId]), e.action === "delete-batch") {
				let t = e.record.targets;
				q(Object.keys(e.record).length === 1 && Array.isArray(t) && t.length >= 1 && t.length <= 50 && t.every((e) => K(e) && Object.keys(e).length === 2 && H(e.id) && Number.isSafeInteger(e.version) && e.version > 0) && new Set(t.map((e) => e.id)).size === t.length && t.some((t) => t.id === e.threadId && t.version === e.expectedVersion), "Invalid batch deletion targets."), o = t.map((e) => e.id);
			}
			if (e.action === "attach" && q(ft(e.record, e.threadId, r, n), "Invalid INTRACOM attachment command."), at.has(e.action)) {
				let t = Object.keys(e.record).length === 0, n = ["mark-read", "mark-unread"].includes(e.action) && Object.keys(e.record).length === 1 && H(e.record.notificationId);
				q(t || n, "Personal thread-state commands do not accept arbitrary record payloads; only an empty record or a notification ID is allowed.");
			}
			let s = await a("intracom_submit_v1", {
				p_request_id: e.requestId,
				p_thread_id: e.threadId ?? null,
				p_expected_version: e.expectedVersion ?? null,
				p_action: e.action,
				p_record: e.record
			}, "intracom-command-v1");
			return q(s.requestId === e.requestId && H(s.threadId) && (t || s.threadId === e.threadId) && s.version === (t ? 1 : at.has(e.action) ? e.expectedVersion : e.expectedVersion + 1) && typeof s.replayed == "boolean", "INTRACOM server did not acknowledge this command."), i && q(Array.isArray(s.deletedThreadIds) && s.deletedThreadIds.length === o.length && new Set(s.deletedThreadIds).size === o.length && o.every((e) => s.deletedThreadIds.includes(e)), "INTRACOM server did not acknowledge every deletion target."), s;
		},
		async loadReceipt(e) {
			q(H(e), "Invalid command receipt identifier.");
			let t = await a("intracom_receipt_v1", { p_request_id: e }, "intracom-command-receipt-v1");
			return q(t.requestId === e && typeof t.found == "boolean", "Invalid INTRACOM command receipt response."), t.found ? q(K(t.response) && t.response.contract === "intracom-command-v1" && t.response.workspaceId === n && t.response.requestId === e && H(t.response.threadId) && t.response.replayed === !0 && (t.response.deletedThreadIds === void 0 || Array.isArray(t.response.deletedThreadIds) && t.response.deletedThreadIds.length >= 1 && t.response.deletedThreadIds.length <= 50 && t.response.deletedThreadIds.every(H) && new Set(t.response.deletedThreadIds).size === t.response.deletedThreadIds.length && t.response.deletedThreadIds.includes(t.response.threadId)), "Invalid recovered INTRACOM command acknowledgement.") : q(t.response === null, "Invalid missing INTRACOM command receipt response."), t;
		},
		async loadToolbox({ departmentId: e = null, ownerId: t = null } = {}) {
			let n = await a("intracom_toolbox_v1", {
				p_department_id: e,
				p_owner_id: t
			}, "intracom-toolbox-v1");
			return q(K(n.counts) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(n.counts[e]) && n.counts[e] >= 0), "Invalid INTRACOM toolbox counts."), n;
		},
		async loadToolboxBriefing({ audience: e = "group", departmentId: t = null, ownerId: n = null, live: r = !1 } = {}) {
			q(["group", "hr"].includes(e) && (t === null || typeof t == "string" && t.length > 0) && (n === null || H(n)) && typeof r == "boolean", "Invalid INTRACOM briefing scope.");
			let i = await a("intracom_toolbox_briefing_v1", {
				p_audience: e,
				p_department_id: t,
				p_owner_id: n,
				p_live: r
			}, "intracom-toolbox-briefing-v1"), o = i.counts, s = i.schedule, c = K(s) && s.contract === "intracom-toolbox-settings-v1" && s.timezone === "Asia/Manila" && /^\d{2}:\d{2}$/.test(s.scheduleTime || "") && Array.isArray(s.workdays) && s.workdays.length >= 1 && s.workdays.length <= 7 && s.workdays.every((e) => Number.isInteger(e) && e >= 1 && e <= 7) && new Set(s.workdays).size === s.workdays.length && typeof s.enabled == "boolean" && typeof s.canConfigure == "boolean" && typeof s.canReadHr == "boolean";
			return q([
				"live",
				"snapshot",
				"fallback"
			].includes(i.mode) && i.audience === e && G(i.briefingDate, ct) && G(i.asOf, W) && G(i.previousBriefingAt, W) && W(i.liveAsOf) && K(o) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(o[e]) && o[e] >= 0) && [
				"highPriority",
				"dueOrOverdue",
				"unassigned",
				"waitingForInput"
			].every((e) => Number.isSafeInteger(i[e]) && i[e] >= 0) && Array.isArray(i.rows) && i.rows.every((e) => K(e) && H(e.id) && typeof e.reference == "string" && typeof e.departmentId == "string" && typeof e.departmentName == "string" && st.has(e.type) && typeof e.title == "string" && ot.has(e.status) && U.has(e.priority) && (e.ownerId === null || H(e.ownerId)) && G(e.ownerName, (e) => typeof e == "string") && W(e.createdAt) && W(e.lastActivity) && G(e.targetDate, ct) && typeof e.nextAction == "string" && G(e.waitingOn, (e) => typeof e == "string") && G(e.waitingFor, (e) => typeof e == "string") && G(e.waitingSince, W) && (e.waitingDays === null || Number.isSafeInteger(e.waitingDays) && e.waitingDays >= 0) && G(e.outcome, (e) => typeof e == "string") && G(e.resolutionSummary, (e) => typeof e == "string") && G(e.closedAt, W) && typeof e.recentlyClosed == "boolean") && c && G(i.lastError, (e) => typeof e == "string") && G(i.lastAttemptAt, W), "Invalid INTRACOM toolbox briefing response."), i;
		},
		async saveToolboxSettings({ scheduleTime: e, workdays: t } = {}) {
			q(/^\d{2}:\d{2}$/.test(e || "") && Array.isArray(t) && t.length >= 1 && t.length <= 7 && t.every((e) => Number.isInteger(e) && e >= 1 && e <= 7) && new Set(t).size === t.length, "Choose a valid briefing time and one or more workdays.");
			let n = await a("intracom_toolbox_settings_save_v1", {
				p_schedule_time: e,
				p_workdays: [...t].sort((e, t) => e - t)
			}, "intracom-toolbox-settings-v1");
			return q(n.timezone === "Asia/Manila" && /^\d{2}:\d{2}$/.test(n.scheduleTime || "") && Array.isArray(n.workdays) && typeof n.canConfigure == "boolean" && typeof n.canReadHr == "boolean" && n.canConfigure, "INTRACOM did not confirm the schedule update."), n;
		},
		async loadParticipation({ start: e, end: t, departmentId: n = null, company: r = null, office: i = null } = {}) {
			q(/^\d{4}-\d{2}-\d{2}$/.test(e ?? "") && /^\d{4}-\d{2}-\d{2}$/.test(t ?? "") && e <= t, "Select a valid reporting date range.");
			let o = await a("intracom_participation_v1", {
				p_start: e,
				p_end: t,
				p_department_id: n,
				p_company: r,
				p_office: i
			}, "intracom-participation-v1");
			return q(Array.isArray(o.people) && Array.isArray(o.departments) && Array.isArray(o.weekly) && Number.isSafeInteger(o.contributors) && o.contributors >= 0, "Invalid INTRACOM participation response."), o;
		}
	};
}
// frontend/config.js
var J = "https://jtlusodorfnyzgyuewkz.supabase.co", mt = "sb_publishable_CrkvaTRYTYAMVbieywNMyg_a0F7HpB6", ht = /* @__PURE__ */ new Set([
	"image/avif",
	"image/gif",
	"image/jpeg",
	"image/png",
	"image/webp"
]);
function gt(e) {
	return typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e);
}
function Y(e) {
	return typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
}
function _t(e) {
	if (!e || typeof e.arrayBuffer != "function") throw Error("Choose a file to attach.");
	if (!gt(e.name)) throw Error("The file name is invalid.");
	if (!Number.isSafeInteger(e.size) || e.size < 0 || e.size > 20971520) throw Error("Each attachment must be 20 MB or smaller.");
	let t = String(e.type || "application/octet-stream").split(";")[0].trim().toLowerCase();
	if (!Y(t)) throw Error("The file type could not be identified.");
	return {
		fileName: e.name,
		contentType: t,
		sizeBytes: e.size
	};
}
function vt(e) {
	let t = String(e || "").split(";")[0].trim().toLowerCase();
	return t === "application/pdf" || ht.has(t);
}
async function yt(e) {
	if (!globalThis.crypto?.subtle) throw Error("This browser cannot verify file integrity.");
	let t = await globalThis.crypto.subtle.digest("SHA-256", e);
	return Array.from(new Uint8Array(t), (e) => e.toString(16).padStart(2, "0")).join("");
}
function X(e, t) {
	if (e.byteLength !== t.byteLength) return !1;
	let n = new Uint8Array(e), r = new Uint8Array(t);
	for (let e = 0; e < n.length; e += 1) if (n[e] !== r[e]) return !1;
	return !0;
}
function bt(e, t, n) {
	return !e || typeof e != "object" || !H(e.id) || !H(e.uploaderId) || !gt(e.fileName) || !Y(e.contentType) || !Number.isSafeInteger(e.sizeBytes) || e.sizeBytes < 0 || e.sizeBytes > 20971520 || !/^[0-9a-f]{64}$/.test(e.sha256 || "") ? !1 : e.objectPath === [
		t,
		n,
		e.uploaderId,
		e.id
	].join("/");
}
function xt({ auth: e, workspaceId: t, baseUrl: n = J, apiKey: r = mt, fetchImpl: i = globalThis.fetch } = {}) {
	if (t !== "00000000-0000-4000-8000-000000000001" || !e?.isSignedIn || !H(e.userId) || typeof e.token != "function" || typeof n != "string" || !n || typeof r != "string" || !r || typeof i != "function") throw Error("INTRACOM attachments require the signed Work Management session.");
	let a = n.replace(/\/+$/, ""), o = e.userId;
	async function s(t, n, s, c) {
		if (!e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		let l = await e.token();
		if (!l || !e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		let u = t.split("/").map((e) => encodeURIComponent(e)).join("/"), d = await i(a + "/storage/v1/object/" + (n === "GET" ? "authenticated/" : "") + "intracom-attachments/" + u, {
			method: n,
			cache: "no-store",
			redirect: "error",
			credentials: "omit",
			headers: {
				apikey: r,
				Authorization: "Bearer " + l,
				...c ? {
					"Content-Type": c,
					"x-upsert": "false"
				} : {}
			},
			...s ? { body: s } : {}
		});
		if (!e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		if (!d.ok) {
			let e = /* @__PURE__ */ Error("INTRACOM file transfer failed (HTTP " + d.status + ").");
			throw e.status = d.status, e;
		}
		return d;
	}
	async function c(e, n, r) {
		if (!H(e) || !H(r)) throw Error("The discussion or attachment identifier is invalid.");
		let i = _t(n), a = await n.arrayBuffer(), c = await yt(a), l = [
			t,
			e,
			o,
			r
		].join("/");
		try {
			await s(l, "POST", n, i.contentType);
		} catch (e) {
			let t;
			try {
				t = await (await s(l, "GET")).arrayBuffer();
			} catch {
				throw e;
			}
			if (!X(a, t)) throw Error("Attachment retry does not match the original file.");
		}
		let u = await (await s(l, "GET")).arrayBuffer();
		if (!X(a, u) || await yt(u) !== c) throw Error("Uploaded attachment failed integrity verification.");
		return {
			attachmentId: r,
			fileName: i.fileName,
			contentType: i.contentType,
			sizeBytes: i.sizeBytes,
			sha256: c,
			objectPath: l
		};
	}
	async function l(n, r) {
		if (!H(n) || !bt(r, t, n)) throw Error("The saved attachment metadata is invalid.");
		let i = await (await s(r.objectPath, "GET")).arrayBuffer();
		if (!e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		if (i.byteLength !== r.sizeBytes) throw Error("Attachment size does not match its saved metadata.");
		if (await yt(i) !== r.sha256) throw Error("Attachment checksum verification failed.");
		return new Blob([i], { type: r.contentType });
	}
	return Object.freeze({
		upload: c,
		download: l
	});
}
// frontend/apps/Intracom/ui/AttachmentPanel.js
function St(e) {
	return e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB";
}
function Ct(e) {
	let t = new Date(e);
	return Number.isFinite(t.getTime()) ? new Intl.DateTimeFormat("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Manila"
	}).format(t) : "Date unavailable";
}
function wt({ threadId: e, attachments: t = [], canUpload: n = !1, service: r, onUpload: i }) {
	let [a, o] = (0, l.useState)([]), [s, c] = (0, l.useState)(!1), [u, d] = (0, l.useState)(""), [f, p] = (0, l.useState)(null), [m, h] = (0, l.useState)("");
	(0, l.useEffect)(() => () => {
		f?.url && URL.revokeObjectURL(f.url);
	}, [f]);
	function g(e) {
		let t = Array.from(e.currentTarget.files || []), n = [], r = [];
		for (let e of t) try {
			_t(e), n.push({
				attachmentId: globalThis.crypto.randomUUID(),
				file: e
			});
		} catch (t) {
			r.push(e.name + ": " + t.message);
		}
		o(n.slice(0, 1)), d(r.join(" ")), e.currentTarget.value = "";
	}
	async function _() {
		if (s || !n || !a.length || typeof i != "function") return;
		c(!0), d("");
		let e = a[0];
		try {
			await i(e.file, e.attachmentId), o([]);
		} catch (e) {
			d(e?.message || "Attachment upload failed.");
		} finally {
			c(!1);
		}
	}
	async function v(t) {
		try {
			let n = await r.download(e, t), i = URL.createObjectURL(n), a = document.createElement("a");
			a.href = i, a.download = t.fileName, a.rel = "noopener", document.body.appendChild(a), a.click(), a.remove(), window.setTimeout(() => URL.revokeObjectURL(i), 1e3);
		} catch (e) {
			d(e?.message || "Attachment download failed.");
		}
	}
	async function ee(t) {
		h(t.id), d("");
		try {
			let n = await r.download(e, t), i = URL.createObjectURL(n);
			p({
				attachment: t,
				url: i
			});
		} catch (e) {
			d(e?.message || "Attachment preview failed.");
		} finally {
			h("");
		}
	}
	return (0, l.createElement)("section", {
		className: "ic-attachment-panel",
		"aria-labelledby": "ic-attachment-heading"
	}, (0, l.createElement)("div", { className: "ic-attachment-panel__header" }, (0, l.createElement)("div", null, (0, l.createElement)("h2", { id: "ic-attachment-heading" }, "Attachments"), (0, l.createElement)("p", { className: "ic-attachment-panel__hint" }, "Files attached to this discussion.")), (0, l.createElement)("span", { className: "ic-attachment-panel__count" }, String(t.length))), n ? (0, l.createElement)("div", { className: "ic-attachment-upload" }, (0, l.createElement)("label", { className: "ic-attachment-file-label" }, (0, l.createElement)("span", null, "Add a file"), (0, l.createElement)("input", {
		type: "file",
		"aria-label": "Choose attachment",
		onChange: g
	})), a.length ? (0, l.createElement)("div", { className: "ic-attachment-pending" }, (0, l.createElement)("span", null, a[0].file.name + " · " + St(a[0].file.size)), (0, l.createElement)("button", {
		type: "button",
		className: "ic-attachment-remove",
		disabled: s,
		"aria-label": "Remove " + a[0].file.name,
		onClick: () => o([])
	}, "Remove")) : null, (0, l.createElement)("button", {
		type: "button",
		className: "ic-attachment-primary",
		disabled: s || a.length === 0,
		onClick: _
	}, s ? "Uploading…" : "Upload attachment")) : null, u ? (0, l.createElement)("p", {
		className: "ic-attachment-error",
		role: "alert"
	}, u) : null, t.length ? (0, l.createElement)("ul", { className: "ic-attachment-list" }, t.map((e) => (0, l.createElement)("li", {
		key: e.id,
		className: "ic-attachment-row"
	}, (0, l.createElement)("div", { className: "ic-attachment-row__details" }, (0, l.createElement)("strong", { className: "ic-attachment-row__name" }, e.fileName), (0, l.createElement)("div", { className: "ic-attachment-row__meta" }, (0, l.createElement)("span", null, e.contentType), (0, l.createElement)("span", null, St(e.sizeBytes)), (0, l.createElement)("span", null, Ct(e.createdAt)), (0, l.createElement)("span", null, "Uploaded by " + (e.uploader?.name || e.uploader?.displayName || "Portal member")))), (0, l.createElement)("div", { className: "ic-attachment-actions" }, vt(e.contentType) ? (0, l.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		disabled: m === e.id,
		"aria-label": "Quick view " + e.fileName,
		onClick: () => ee(e)
	}, m === e.id ? "Loading…" : "Quick view") : null, (0, l.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		"aria-label": "Download " + e.fileName,
		onClick: () => v(e)
	}, "Download"))))) : (0, l.createElement)("p", { className: "ic-attachment-empty" }, "No attachments yet."), f ? (0, l.createElement)("div", {
		className: "ic-attachment-preview",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "Preview " + f.attachment.fileName
	}, (0, l.createElement)("div", { className: "ic-attachment-preview__dialog" }, (0, l.createElement)("div", { className: "ic-attachment-preview__header" }, (0, l.createElement)("strong", null, f.attachment.fileName), (0, l.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		"aria-label": "Close preview",
		onClick: () => p(null)
	}, "Close")), (0, l.createElement)("div", { className: "ic-attachment-preview__body" }, f.attachment.contentType === "application/pdf" ? (0, l.createElement)("iframe", {
		src: f.url,
		title: "Preview " + f.attachment.fileName
	}) : (0, l.createElement)("img", {
		src: f.url,
		alt: f.attachment.fileName
	})))) : null);
}
// frontend/apps/Intracom/command-recovery.js
function Tt({ storage: e = null, workspaceId: t, userId: n } = {}) {
	let r = H(t) && H(n) ? "intracom.pending-command:" + t + ":" + n + ":" : "", i = !!r && typeof e?.setItem == "function" && typeof e?.removeItem == "function" && typeof e?.key == "function";
	return {
		remember(t) {
			if (!i || !H(t)) return !1;
			try {
				return e.setItem(r + t, "1"), !0;
			} catch {
				return !1;
			}
		},
		pending() {
			if (!i) return [];
			try {
				let t = [];
				for (let n = 0; n < e.length; n += 1) {
					let i = e.key(n);
					if (!i || !i.startsWith(r)) continue;
					let a = i.slice(r.length);
					H(a) && t.push(a);
				}
				return [...new Set(t)].sort();
			} catch {
				return [];
			}
		},
		clear(t) {
			if (!i || !H(t)) return !1;
			try {
				return e.removeItem(r + t), !0;
			} catch {
				return !1;
			}
		}
	};
}
function Et({ storage: e, workspaceId: t, userId: n } = {}) {
	let r = e;
	if (r === void 0) try {
		r = globalThis.localStorage;
	} catch {
		r = null;
	}
	return Tt({
		storage: r,
		workspaceId: t,
		userId: n
	});
}
// frontend/apps/Intracom/ui/NativePortal.js
var Dt = [
	{
		id: "feed",
		label: "Discussion Feed",
		icon: "messages-square"
	},
	{
		id: "notifications",
		label: "Notification Inbox",
		icon: "bell"
	},
	{
		id: "toolbox",
		label: "Daily Toolbox",
		icon: "calendar-days"
	},
	{
		id: "departments",
		label: "Department Workspaces",
		icon: "building"
	},
	{
		id: "new",
		label: "New Thread",
		icon: "file-plus"
	},
	{
		id: "reports",
		label: "Management Reports",
		icon: "chart-no-axes-column-increasing"
	}
], Ot = [
	"All Departments",
	"My Department",
	"Assigned to Me",
	"Closed"
], kt = [
	{
		id: 1,
		label: "Monday"
	},
	{
		id: 2,
		label: "Tuesday"
	},
	{
		id: 3,
		label: "Wednesday"
	},
	{
		id: 4,
		label: "Thursday"
	},
	{
		id: 5,
		label: "Friday"
	},
	{
		id: 6,
		label: "Saturday"
	},
	{
		id: 7,
		label: "Sunday"
	}
], At = {
	Open: "High-priority and unassigned work first, followed by newly opened discussions.",
	"In Progress": "Overdue and due-today work first, followed by the next target dates.",
	"Waiting for Input": "Longest-waiting items first, with the requested input and follow-up owner.",
	Closed: "Recent closures first, followed by the full historical closed list."
}, jt = [{
	id: "latest",
	name: "Latest activity"
}, {
	id: "relevance",
	name: "Relevance"
}], Mt = {
	create: "Thread published",
	edit: "Description edited",
	rename: "Thread renamed",
	delete: "Thread deleted",
	reply: "Reply posted",
	attach: "Attachment added",
	"hide-reply": "Reply hidden",
	update: "Progress updated",
	transfer: "Thread transferred",
	"request-close": "Closure requested",
	close: "Thread closed",
	"request-reopen": "Reopening requested",
	reopen: "Thread reopened",
	pin: "Pin changed"
};
function Nt(e = 30) {
	let t = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit"
	}).format(/* @__PURE__ */ new Date()), n = /* @__PURE__ */ new Date(t + "T00:00:00Z");
	return n.setUTCDate(n.getUTCDate() - e + 1), {
		start: n.toISOString().slice(0, 10),
		end: t
	};
}
function Pt(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium"
	}).format(new Date(e)) : "—";
}
function Ft(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function It(e, t, n) {
	return t?.name ? t.name : n.find((t) => t.id === e)?.name || (e ? "Former participant" : "Unassigned");
}
function Lt(e) {
	let t = String(e?.code || "");
	return t === "PGRST202" || t === "42883" || /intracom_toolbox_briefing_v1.*(not found|does not exist|schema cache)/i.test(e?.message || "");
}
function Rt(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function zt({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, l.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, l.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = Rt(n[2]);
			if (e) return (0, l.createElement)("a", {
				key: t,
				href: e,
				target: "_blank",
				rel: "noopener noreferrer"
			}, n[1]);
		}
		return e;
	});
	return (0, l.createElement)("span", { className: "ic-rich-text ic-formatted" }, ...t);
}
function Z({ id: e, name: t, label: n, value: r = "", type: i = "text", required: a = !1, hint: o = "", placeholder: s = "", onChange: c }) {
	let u = e || "ic-native-" + t;
	return (0, l.createElement)(se, {
		id: u,
		label: n,
		hint: o
	}, (0, l.createElement)("input", {
		id: u,
		name: t,
		type: i,
		...c ? {
			value: r ?? "",
			onChange: c
		} : { defaultValue: r ?? "" },
		required: a,
		placeholder: s
	}));
}
function Q({ id: e, name: t, label: n, options: r = [], value: i = "", emptyLabel: a = "", required: o = !1, onChange: s }) {
	let c = e || "ic-native-" + t;
	return (0, l.createElement)(se, {
		id: c,
		label: n
	}, (0, l.createElement)("select", {
		id: c,
		name: t,
		...s ? {
			value: i ?? "",
			onChange: s
		} : { defaultValue: i ?? "" },
		required: o
	}, a ? (0, l.createElement)("option", { value: "" }, a) : null, r.map((e) => {
		let t = typeof e == "string" ? {
			id: e,
			name: e
		} : e;
		return (0, l.createElement)("option", {
			key: t.id,
			value: t.id
		}, t.name);
	})));
}
function Bt({ id: e, name: t, label: n, value: r = "", required: i = !0, hint: a = "", rows: o = 4 }) {
	let s = e || "ic-native-" + t;
	return (0, l.createElement)(se, {
		id: s,
		label: n,
		hint: a
	}, (0, l.createElement)("textarea", {
		id: s,
		name: t,
		defaultValue: r ?? "",
		required: i,
		rows: o
	}));
}
function Vt({ children: e }) {
	return (0, l.createElement)("div", { className: "ic-fields" }, e);
}
function Ht({ kind: e, onSubmit: t, error: n, busy: r, submitLabel: i, submitIcon: a = "circle-check", children: o }) {
	return (0, l.createElement)("form", {
		className: "ic-form",
		"data-native-form": e,
		onSubmit: t
	}, o, n ? (0, l.createElement)("p", {
		className: "ic-form-error",
		role: "alert"
	}, n) : null, (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
		type: "submit",
		variant: "primary",
		disabled: r
	}, (0, l.createElement)(g, {
		name: a,
		size: 16
	}), i)));
}
function Ut({ items: e, people: t, departments: n, onOpen: r, onManage: i, selectionMode: a, selectedIds: o, onSelect: s, busy: c }) {
	return e.length ? (0, l.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, l.createElement)("article", {
		key: e.id,
		className: "ic-thread ic-thread-card"
	}, (0, l.createElement)("div", { className: "ic-thread-card__main" }, (0, l.createElement)("div", { className: "ic-thread-card__eyebrow" }, a && e.actions?.includes("delete") ? (0, l.createElement)("input", {
		type: "checkbox",
		checked: o.includes(e.id),
		disabled: c,
		onChange: () => s(e.id),
		"aria-label": "Select " + e.reference + " for deletion"
	}) : null, (0, l.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, l.createElement)(v, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority), e.pinned ? (0, l.createElement)(v, { tone: "info" }, "Pinned") : null, e.isUnread ? (0, l.createElement)(v, { tone: "warning" }, "Unread · " + e.unreadCount) : null, e.isFollowing ? (0, l.createElement)(v, { tone: "info" }, "Following") : null), (0, l.createElement)(_, {
		variant: "ghost",
		className: "ic-thread-card__title",
		"aria-label": e.reference + " · " + e.title,
		onClick: () => r(e.id)
	}, e.title), (0, l.createElement)("p", { className: "ic-thread-card__meta" }, (n.find((t) => t.id === e.departmentId)?.name || e.departmentId) + " · " + e.type), e.match ? (0, l.createElement)("div", { className: "ic-search-excerpts" }, (0, l.createElement)(_, {
		variant: "ghost",
		className: "ic-search-excerpt",
		onClick: () => r(e.id, e.match.target || ""),
		"aria-label": "Open matching " + e.match.label.toLowerCase()
	}, (0, l.createElement)("strong", null, e.match.label + ": "), e.match.excerpt)) : null, e.tags?.length ? (0, l.createElement)("div", { className: "ic-tag-list" }, e.tags.map((e) => (0, l.createElement)(v, {
		key: e,
		tone: "neutral"
	}, e))) : null), (0, l.createElement)("div", { className: "ic-thread-card__side" }, (0, l.createElement)(ne, { status: e.status }), i && e.actions?.some((e) => ["rename", "delete"].includes(e)) ? (0, l.createElement)("div", { className: "ic-inline-actions" }, e.actions.includes("rename") ? (0, l.createElement)(_, {
		variant: "ghost",
		size: "small",
		disabled: c,
		onClick: () => i("rename", [e]),
		"aria-label": "Rename " + e.reference
	}, (0, l.createElement)(g, {
		name: "pencil",
		size: 15
	}), "Rename") : null, e.actions.includes("delete") ? (0, l.createElement)(_, {
		variant: "ghost",
		size: "small",
		disabled: c,
		onClick: () => i("delete", [e]),
		"aria-label": "Delete " + e.reference
	}, (0, l.createElement)(g, {
		name: "trash-2",
		size: 15
	}), "Delete") : null) : null, (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Owner"), (0, l.createElement)("strong", null, It(e.ownerId, null, t))), (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Last activity"), (0, l.createElement)("strong", null, Pt(e.lastActivity))), (0, l.createElement)("div", { className: "ic-thread-card__detail" }, (0, l.createElement)("span", null, "Due date"), (0, l.createElement)("strong", null, e.targetDate || "—")), e.nextAction ? (0, l.createElement)("p", { className: "ic-thread-card__next" }, (0, l.createElement)(g, {
		name: "flag",
		size: 14
	}), e.nextAction) : null, e.waitingOn ? (0, l.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + e.waitingOn + " · " + e.waitingFor + " · " + Pt(e.waitingSince)) : null)))) : (0, l.createElement)(ie, {
		title: "No matching discussions",
		description: "Try changing the search or filters, or create a new discussion."
	});
}
function Wt({ kind: e }) {
	return Mt[e] || String(e || "Activity").replaceAll("-", " ");
}
function Gt(e) {
	return {
		mention: "You were mentioned",
		assignment: "A discussion was assigned to you",
		reply: "New reply in a discussion you're following or were quoted in",
		lifecycle: "Discussion lifecycle update"
	}[e.kind] || "INTRACOM update";
}
function Kt(e) {
	return e.replyId ? e.replyId : e.eventKind === "create" ? "thread-created" : "event-" + e.eventVersion;
}
function qt({ detail: e, people: t }) {
	let n = e.thread, r = e.replies || [], i = e.resolutions || [], a = (e.events || []).filter((e) => e.kind !== "create").map((e) => {
		let t = r.find((t) => t.id === e.replyId), n = i.find((t) => t.version === e.version);
		return {
			id: "event-" + e.version,
			kind: e.kind,
			actorId: e.actorId,
			actor: e.actor,
			recordedAt: e.recordedAt,
			reply: t,
			resolution: n
		};
	}), o = [{
		id: "thread-created",
		kind: "create",
		actorId: n.author_id,
		actor: n.author_snapshot,
		recordedAt: n.created_at,
		body: n.body,
		original: !0
	}, ...a].sort((e, t) => String(e.recordedAt || "").localeCompare(String(t.recordedAt || "")));
	return (0, l.createElement)(y, {
		title: (0, l.createElement)("span", { className: "ic-card-heading" }, (0, l.createElement)(g, {
			name: "activity",
			size: 17
		}), "Activity timeline"),
		description: r.filter((e) => !e.hidden).length + " visible replies · " + (e.events || []).length + " recorded events"
	}, (0, l.createElement)("ol", {
		className: "ic-activity-timeline",
		"aria-label": "Thread activity timeline"
	}, o.map((e) => (0, l.createElement)("li", {
		key: e.id,
		className: "ic-timeline-item",
		"data-kind": e.kind,
		"data-native-target": e.reply?.id || e.id,
		tabIndex: -1
	}, (0, l.createElement)("span", { className: "ic-timeline-item__marker" }, (0, l.createElement)(g, {
		name: e.kind === "create" ? "file-plus" : e.kind === "reply" ? "message-square" : e.kind === "close" ? "circle-check" : e.kind === "reopen" ? "rotate-ccw" : e.kind === "transfer" ? "arrow-left-right" : "activity",
		size: 16
	})), (0, l.createElement)("article", { className: "ic-timeline-item__panel" }, (0, l.createElement)("header", { className: "ic-timeline-item__header" }, (0, l.createElement)("div", { className: "ic-timeline-item__heading" }, (0, l.createElement)("strong", null, (0, l.createElement)(Wt, { kind: e.kind })), (0, l.createElement)("span", null, It(e.actorId, e.actor, t))), (0, l.createElement)("time", { dateTime: e.recordedAt || "" }, Ft(e.recordedAt))), e.original ? (0, l.createElement)("p", { className: "ic-timeline-item__body" }, "Initial publication recorded. The current description is shown in the thread overview.") : null, e.kind === "reply" ? e.reply?.hidden ? (0, l.createElement)("p", { className: "ic-timeline-item__body" }, "Reply hidden by moderator.") : e.reply ? (0, l.createElement)("div", { className: "ic-timeline-item__body" }, e.reply.quotedReplyId ? (0, l.createElement)("blockquote", null, r.find((t) => t.id === e.reply.quotedReplyId && !t.hidden)?.body || "Quoted reply unavailable.") : null, (0, l.createElement)(zt, { value: e.reply.body })) : (0, l.createElement)("p", { className: "ic-timeline-item__body" }, "Reply details are unavailable.") : null, e.kind === "close" && e.resolution ? (0, l.createElement)("p", { className: "ic-timeline-item__body" }, e.resolution.outcome + ": " + e.resolution.summary) : null, e.kind === "edit" ? (0, l.createElement)("p", { className: "ic-timeline-item__body" }, "The thread description was updated.") : null)))));
}
function Jt({ auth: e, api: t, workspaceId: n, realtime: r = null, onReady: i, navigation: a = null, onNavigation: o }) {
	let s = e?.userId, c = (0, l.useMemo)(() => pt({
		auth: e,
		api: t,
		workspaceId: n
	}), [
		e,
		t,
		n
	]), u = (0, l.useMemo)(() => typeof e?.token == "function" ? xt({
		auth: e,
		workspaceId: n
	}) : null, [e, n]), d = (0, l.useMemo)(() => Et({
		workspaceId: n,
		userId: s
	}), [n, s]), f = (0, l.useRef)(!1), p = (0, l.useRef)(null), m = (0, l.useRef)(!1), h = (0, l.useRef)(null), ee = (0, l.useRef)(null), te = (0, l.useRef)(null), re = (0, l.useRef)(null), se = (0, l.useRef)(!1), fe = (0, l.useRef)({
		running: !1,
		pending: !1,
		latestEvent: null
	}), [x, pe] = (0, l.useState)(0), [S, C] = (0, l.useState)(""), [w, T] = (0, l.useState)(null), [E, D] = (0, l.useState)([]), [me, O] = (0, l.useState)([]), [k, he] = (0, l.useState)("all"), [A, ge] = (0, l.useState)(0), [_e, ve] = (0, l.useState)(!1), [ye, be] = (0, l.useState)(!1), [xe, Se] = (0, l.useState)(null), [Ce, we] = (0, l.useState)(!1), [Te, Ee] = (0, l.useState)(0), [j, M] = (0, l.useState)(null), [N, De] = (0, l.useState)(null), [Oe, ke] = (0, l.useState)(null), [Ae, je] = (0, l.useState)(null), [Me, Ne] = (0, l.useState)("group"), [P, Pe] = (0, l.useState)(!1), [Fe, Ie] = (0, l.useState)(!1), [Le, Re] = (0, l.useState)(!1), [ze, Be] = (0, l.useState)(null), [F, Ve] = (0, l.useState)("feed"), [He, Ue] = (0, l.useState)("All Departments"), [I, L] = (0, l.useState)({ groupOnly: !0 }), [We, Ge] = (0, l.useState)(""), [Ke, qe] = (0, l.useState)("Open"), [R, Je] = (0, l.useState)({
		departmentId: null,
		ownerId: null
	}), [z, Ye] = (0, l.useState)(() => Nt()), [B, Xe] = (0, l.useState)(""), [Ze, Qe] = (0, l.useState)(""), [$e, et] = (0, l.useState)(""), [tt, nt] = (0, l.useState)(""), [V, rt] = (0, l.useState)(""), [H, it] = (0, l.useState)(!0), [at, ot] = (0, l.useState)(!1), [U, st] = (0, l.useState)(!1), [ct, W] = (0, l.useState)(""), [G, K] = (0, l.useState)(""), [q, lt] = (0, l.useState)({}), [ut, dt] = (0, l.useState)(null), [ft, J] = (0, l.useState)(!1), [mt, ht] = (0, l.useState)([]), [gt, Y] = (0, l.useState)(!1), [_t, vt] = (0, l.useState)(null), yt = (0, l.useMemo)(() => {
		if (typeof window > "u") return null;
		let e = window.location.hash.split("?")[1] || "", t = new URLSearchParams(e), n = t.get("notificationId"), r = t.get("threadId"), i = t.get("kind"), a = Number(t.get("eventVersion")), o = t.get("eventKind"), s = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
		if (!n || !r || !s.test(n) || !s.test(r) || typeof i != "string" || !/^[a-z][a-z0-9_-]{0,47}$/i.test(i) || !o || !Number.isSafeInteger(a) || a < 1) return null;
		let c = t.get("replyId");
		return c && !s.test(c) ? null : {
			id: n,
			threadId: r,
			kind: i,
			eventKind: o,
			eventVersion: a,
			replyId: c || null,
			isUnread: t.get("unread") === "true"
		};
	}, []);
	(0, l.useEffect)(() => {
		if (typeof window > "u") return;
		let e = (e) => {
			let t = e.detail, n = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
			!t || !n.test(t.id || "") || !n.test(t.threadId || "") || typeof t.kind != "string" || typeof t.eventKind != "string" || !Number.isSafeInteger(t.eventVersion) || t.eventVersion < 1 || t.replyId && !n.test(t.replyId) || vt(t);
		};
		return window.addEventListener("apsyntra:intracom:open", e), () => window.removeEventListener("apsyntra:intracom:open", e);
	}, []);
	let X = (0, l.useCallback)(() => e?.isSignedIn === !0 && e.userId === s, [e, s]), bt = (0, l.useCallback)(async () => {
		let e = d.pending();
		if (!e.length) return Y(!1), !0;
		Y(!0);
		let t = [], n = 0, r = 0, i = 0, a = !1;
		for (let o of e) try {
			let e = await c.loadReceipt(o);
			if (!X()) return !1;
			if (!e.found) {
				p.current?.command?.requestId === o && (p.current = null), d.clear(o), n += 1;
				continue;
			}
			if (e.response.deletedThreadIds?.length) {
				p.current?.command?.requestId === o && (p.current = null), d.clear(o), r += e.response.deletedThreadIds.length;
				continue;
			}
			let i = await c.loadThread(e.response.threadId);
			if (!X()) return !1;
			p.current?.command?.requestId === o && (p.current = null), d.clear(o), t.push(i);
		} catch (e) {
			let t = String(e?.code || "");
			if (["PGRST202", "42883"].includes(t)) {
				a = !0;
				continue;
			}
			i += 1, [
				"42501",
				"28000",
				"P0002"
			].includes(t) && W("A previous submission could not be confirmed with the current session or access. Select Refresh after restoring access before submitting another command.");
		}
		return Y(!1), i > 0 ? (W("A previous submission could not be confirmed. Select Refresh to retry before starting another command."), !1) : a ? (Y(!1), W("A previous submission is awaiting confirmation. Receipt recovery is not deployed yet. Do not submit the same action again; select Refresh after the backend update."), !0) : (t.length ? (De(t[t.length - 1]), Ve("detail"), W(t.length === 1 ? "Recovered a previously committed submission." : "Recovered " + t.length + " previously committed submissions.")) : r ? (De(null), Ve("feed"), dt(null), ht([]), J(!1), W("Recovered deletion of " + r + " discussion(s).")) : n && W(n === 1 ? "A previous submission did not commit. You can safely submit it again." : "Previous submissions did not commit. You can safely submit them again."), !0);
	}, [
		X,
		d,
		c
	]), St = w?.departments || [], Ct = w?.people || [], Tt = w?.actor || null, Rt = St.filter((e) => e.canPost), Wt = B || Rt.find((e) => e.id === Tt?.departmentId)?.id || Rt[0]?.id || "", Jt = tt, Xt = (e) => St.find((t) => t.id === e)?.name || e || "—", Zt = (e) => Ct.filter((t) => (t.eligibleDepartments || []).includes(e)), Qt = (e) => Ct.filter((t) => e !== "HR" || t.hrReadable);
	(0, l.useEffect)(() => {
		let e = !1;
		it(!0), K("");
		async function t() {
			try {
				let t = await c.loadDirectory();
				if (e || !X()) return;
				T(t);
				let n = d.pending().length > 0;
				if (await bt(), e || !X()) return;
				let r = await c.listThreads({ groupOnly: !0 });
				if (e || !X()) return;
				D(r.items), M(r.nextCursor), await rn(() => !e && X()), L({ groupOnly: !0 }), n || W("Connected to native CRM data.");
			} catch (t) {
				!e && X() && K(t?.message || "INTRACOM could not load native CRM data.");
			} finally {
				!e && X() && it(!1), !e && !f.current && (f.current = !0, i?.());
			}
		}
		return t(), () => {
			e = !0;
		};
	}, [
		c,
		X,
		x,
		i,
		bt
	]), (0, l.useEffect)(() => {
		ee.current && F === "detail" && N && S && ([...ee.current.querySelectorAll("[data-native-target]")].find((e) => e.dataset.nativeTarget === S)?.focus(), C(""));
	}, [
		F,
		N,
		S
	]);
	function $t() {
		return gt ? (W("A previous submission is still being checked. Select Refresh to retry."), !0) : p.current ? (W("Retry the unchanged submission before navigating or starting another command."), !0) : !1;
	}
	async function en(e = I, t = !1) {
		let n = await c.listThreads(e, { cursor: t ? j : null });
		X() && (t || ht([]), D((e) => t ? [...e, ...n.items.filter((t) => !e.some((e) => e.id === t.id))] : n.items), M(n.nextCursor));
	}
	async function tn(e = R, t = Ke, n = Me, r = P) {
		let i = n === "hr" ? "hr" : "group", a = i === "hr" ? {
			departmentId: "HR",
			ownerId: e.ownerId
		} : e;
		try {
			let n = await c.loadToolboxBriefing({
				audience: i,
				departmentId: i === "group" ? e.departmentId : null,
				ownerId: e.ownerId,
				live: r
			});
			if (!X()) return;
			je(n), ke(null), Ie(!1), Ne(i), Pe(n.mode === "live"), L({
				...a,
				status: t,
				groupOnly: i === "group"
			}), D([]), M(null);
		} catch (n) {
			if (!Lt(n)) throw n;
			let r = i === "group" ? e : {
				departmentId: null,
				ownerId: e.ownerId
			}, a = await c.loadToolbox(r);
			if (!X()) return;
			ke(a), je(null), Ie(!0), Ne("group"), Pe(!0), L({
				...r,
				status: t,
				groupOnly: !0
			}), await en({
				...r,
				status: t,
				groupOnly: !0
			});
		}
	}
	async function nn(e = z) {
		let t = await c.loadParticipation(e);
		X() && Be(t);
	}
	async function rn(e = () => !0) {
		let t = await c.loadNotifications({
			kind: "all",
			limit: 1
		});
		e() && X() && ge(t.unreadCount);
	}
	async function an(e = k, { append: t = !1 } = {}) {
		t ? be(!0) : ve(!0);
		let n = t ? xe : null;
		try {
			let r = await c.loadNotifications({
				kind: e,
				limit: 50,
				cursor: n
			});
			if (!X()) return;
			O((e) => t ? [...e, ...r.notifications] : r.notifications), ge(r.unreadCount), Ee(r.totalCount), Se(r.nextCursor), we(r.hasMore), he(e);
		} finally {
			X() && (t ? be(!1) : ve(!1));
		}
	}
	async function on(e = w) {
		if (F === "detail" && N?.thread?.id) try {
			let e = await c.loadThread(N.thread.id);
			X() && De(e);
		} catch (e) {
			if (String(e?.code) !== "P0002") throw e;
			if (!X()) return;
			De(null), dt(null), Ve("feed"), L({ groupOnly: !0 }), await en({ groupOnly: !0 }), W("This discussion is no longer available.");
		}
		else if (F === "feed") await en(I);
		else if (F === "departments" && We) {
			let e = {
				departmentId: We,
				groupOnly: !1
			};
			L(e), await en(e);
		} else F === "toolbox" ? await tn(R, Ke) : F === "notifications" ? await an(k) : F === "reports" && e?.canReport && await nn(z);
	}
	re.current = async (e = () => !0) => {
		F === "notifications" ? await an(k) : (await rn(e), e() && X() && await on());
	}, te.current = async (e, t) => {
		if (!t() || !X()) return;
		if (F === "notifications") {
			await an(k);
			return;
		}
		if (rn(t).catch(() => {}), !t() || !X()) return;
		if (F === "detail") {
			if (N?.thread?.id !== e.thread_id || p.current?.command?.threadId === e.thread_id) return;
			try {
				let n = await c.loadThread(e.thread_id);
				if (!t() || !X()) return;
				De(n);
			} catch (e) {
				if (String(e?.code) !== "P0002") throw e;
				if (!t() || !X()) return;
				De(null), dt(null), Ve("feed"), L({ groupOnly: !0 }), await en({ groupOnly: !0 }), W("This discussion is no longer available.");
			}
			return;
		}
		let n = I;
		if (F === "departments" && We) n = {
			departmentId: We,
			groupOnly: !1
		};
		else if (F === "toolbox") {
			if (!Fe) {
				await tn(R, Ke, Me, P);
				return;
			}
			let e = await c.loadToolbox(R);
			if (!t() || !X()) return;
			ke(e), n = {
				...R,
				status: Ke,
				groupOnly: !0
			};
		} else if (F !== "feed") return;
		let r = await c.listThreads(n);
		t() && X() && (F !== "feed" && L(n), D(r.items), M(r.nextCursor));
	}, (0, l.useEffect)(() => {
		if (typeof r?.subscribePrivateTopic != "function" || !s) return;
		let e = !1, t = r.subscribePrivateTopic("chatroom:user:" + s, (t) => {
			if (t?.kind !== "intracom" || typeof t.thread_id != "string" || !Number.isSafeInteger(t.event_version) || t.event_version < 1 || !["activity", "personal-state"].includes(t.change_type) || e || !X()) return;
			let n = fe.current;
			n.latestEvent = t, n.running ? n.pending = !0 : (n.running = !0, (async () => {
				try {
					do
						n.pending = !1, await te.current?.(n.latestEvent, () => !e && X());
					while (n.pending && !e && X());
				} catch {
					!e && X() && W("A live discussion update could not be loaded. Select Refresh to reconcile.");
				} finally {
					n.running = !1;
				}
			})());
		}, {
			userId: s,
			workspaceId: n,
			onReconnect: () => {
				re.current?.(() => !e && X()).catch(() => {
					!e && X() && W("Live updates reconnected, but the latest portal data could not be refreshed. Select Refresh to reconcile.");
				});
			}
		});
		return () => {
			e = !0, t?.(), fe.current = {
				running: !1,
				pending: !1,
				latestEvent: null
			};
		};
	}, [
		r,
		s,
		n,
		X
	]);
	function sn(e) {
		let t = Object.fromEntries(new FormData(e));
		return "mentions" in t && (t.mentions = t.mentions ? [t.mentions] : []), "tags" in t && (t.tags = t.tags.split(",").map((e) => e.trim()).filter(Boolean)), t;
	}
	async function cn(e, t, n = null, r = {}) {
		let i = e === "create" ? null : n || N?.thread;
		if (e !== "create" && !i) throw Error("Open a discussion before updating it.");
		if (!p.current && d.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Select Refresh after receipt recovery is available before submitting another command.");
		let a = JSON.stringify([
			e,
			i?.id ?? null,
			i?.version ?? null,
			t
		]);
		if (p.current && p.current.key !== a) throw Error("A previous command has an uncertain outcome. Retry the same submission before making another change.");
		let o = !!p.current;
		if (!p.current) {
			let n = {
				requestId: globalThis.crypto.randomUUID(),
				threadId: i?.id ?? null,
				expectedVersion: i?.version ?? null,
				action: e,
				record: t
			};
			p.current = {
				key: a,
				command: n
			}, d.remember(n.requestId) || W("This browser could not save the recovery reference. Keep this tab open until the submission is confirmed.");
		}
		let s;
		try {
			s = await c.submit(p.current.command);
		} catch (e) {
			throw !o && /^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(String(e?.code || "")) && (d.clear(p.current.command.requestId), p.current = null), e;
		}
		d.clear(p.current.command.requestId), p.current = null;
		let l = {
			follow: "Following this discussion.",
			unfollow: "Stopped following this discussion.",
			"mark-read": t.notificationId ? "Notification marked as read." : "Discussion marked as read.",
			"mark-unread": t.notificationId ? "Notification marked as unread." : "Discussion marked as unread.",
			attach: "Attachment added."
		};
		if (W(l[e] || "Saved to CRM."), lt({}), s.deletedThreadIds?.length) {
			D((e) => e.filter((e) => !s.deletedThreadIds.includes(e.id))), De(null), dt(null), ht([]), J(!1), Ve("feed"), W("Deleted " + s.deletedThreadIds.length + " discussion(s).");
			let e = F === "detail" ? { groupOnly: !0 } : I;
			L(e);
			try {
				await en(e);
			} catch {
				W("Deletion saved. Refresh to reload the discussion feed.");
			}
			rn().catch(() => {});
		} else if (e === "rename" && (dt(null), W("Thread renamed."), F !== "detail")) try {
			await en(I);
		} catch {
			W("Rename saved. Refresh to reload the discussion feed.");
		}
		else if (t.notificationId && !r.keepPage && rn().catch(() => {}), r.keepPage) await an(k);
		else if (r.keepDetail) try {
			let e = await c.loadThread(s.threadId);
			X() && De(e);
		} catch {
			X() && W("Attachment saved to CRM. Refresh to load the attachment list.");
		}
		else {
			Ve("detail"), De(null), ot(!0);
			try {
				let e = await c.loadThread(s.threadId);
				X() && De(e);
			} catch {
				X() && (Ve("feed"), D([]), M(null), W("Saved to CRM. Refresh to load the committed record."));
			} finally {
				X() && ot(!1);
			}
		}
	}
	async function ln(e, t, n) {
		if (m.current || !X()) throw Error("Another INTRACOM action is still processing.");
		let r = p.current;
		if (r && (r.command.action !== "attach" || r.command.record?.attachmentId !== t)) throw Error("Retry the previous INTRACOM submission before adding another file.");
		if (!r && d.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Refresh before attaching another file.");
		m.current = !0, st(!0), W("");
		try {
			let i = n, a;
			if (r) i = {
				...n,
				version: r.command.expectedVersion
			}, a = r.command.record;
			else {
				let r = await c.loadThread(n.id);
				if (!X()) throw Error("INTRACOM session changed.");
				i = r.thread, a = await u.upload(n.id, e, t);
			}
			await cn("attach", a, i, { keepDetail: !0 });
		} catch (e) {
			throw X() && e?.code === "PT409" ? W("The discussion changed. Retry the attachment to use the latest version.") : X() && W(e?.message || "Attachment upload failed."), e;
		} finally {
			m.current = !1, X() && st(!1);
		}
	}
	async function $(e, t = "") {
		if (!m.current && X()) {
			m.current = !0, st(!0), W("");
			try {
				await e();
			} catch (e) {
				if (X()) {
					let n = String(e?.code || ""), r = e?.message || "INTRACOM request failed.";
					[
						"42501",
						"28000",
						"P0002"
					].includes(n) ? (T(null), De(null), D([]), M(null), Be(null), ke(null), je(null), Ne("group"), Pe(!1), Ie(!1), Re(!1), Ve("feed"), L({ groupOnly: !0 }), p.current = null, W(r)) : t ? lt((e) => ({
						...e,
						[t]: r
					})) : W(r);
				}
			} finally {
				m.current = !1, X() && st(!1);
			}
		}
	}
	function un(e, t = "", n = !1) {
		return m.current || $t() ? !1 : ($(async () => {
			if (lt({}), dt(null), ht([]), J(!1), Ve(e), e !== "toolbox" && Re(!1), e === "feed") {
				n || Ue("All Departments");
				let e = n ? I : { groupOnly: !0 };
				L(e), await en(e);
			} else e === "toolbox" ? await tn(R, Ke) : e === "notifications" ? await an("all") : e === "departments" ? (Ge(""), D([]), M(null)) : e === "new" ? (t && Xe(t), Qe(""), et("")) : e === "reports" && w?.canReport && await nn(z);
		}), !0);
	}
	async function dn(e) {
		dt(null), ht([]), J(!1), Ue(e);
		let t = { groupOnly: e === "All Departments" };
		if (e === "My Department") {
			if (!Tt?.departmentId) {
				L(t), D([]), M(null);
				return;
			}
			t = {
				departmentId: Tt.departmentId,
				groupOnly: !1
			};
		} else e === "Assigned to Me" ? t = {
			ownerId: Tt?.id || "",
			groupOnly: !1
		} : e === "Closed" && (t = {
			status: "Closed",
			groupOnly: !1
		});
		L(t), await en(t);
	}
	function fn(e) {
		if ($t() || !X()) return;
		if (h.current) {
			h.current.next = e;
			return;
		}
		if (m.current) return;
		let t = { next: e };
		h.current = t, $(async () => {
			for (; t.next && X();) {
				let e = t.next;
				t.next = null, await dn(e);
			}
		}).finally(() => {
			h.current === t && (h.current = null);
		});
	}
	function pn(e) {
		$t() || $(async () => {
			Ge(e), Ve("departments");
			let t = {
				departmentId: e,
				groupOnly: !1
			};
			L(t), await en(t);
		});
	}
	function mn(e) {
		$t() || (qe(e), (F !== "toolbox" || Fe) && $(async () => {
			let t = {
				...R,
				status: e,
				groupOnly: !0
			};
			L(t), await en(t);
		}));
	}
	function hn(e) {
		$t() || $(async () => {
			await tn(R, Ke, Me, e);
		});
	}
	function gn(e) {
		_n("toolbox-settings", e);
	}
	function _n(e, t) {
		t.preventDefault();
		let n = sn(t.currentTarget);
		p.current && ![
			"create",
			"reply",
			"edit",
			"hide-reply",
			"update",
			"transfer",
			"request-close",
			"close",
			"request-reopen",
			"reopen",
			"pin"
		].includes(e) ? $t() : $(async () => {
			if (e === "filter") {
				let e = {
					...n,
					groupOnly: !n.departmentId && He === "All Departments"
				};
				if (He === "My Department") {
					if (!Tt?.departmentId) {
						D([]), M(null);
						return;
					}
					e = {
						...e,
						departmentId: Tt.departmentId
					};
				} else He === "Assigned to Me" ? e = {
					...e,
					ownerId: Tt?.id || ""
				} : He === "Closed" && (e = {
					...e,
					status: "Closed"
				});
				L(e), await en(e);
			} else if (e === "toolbox") {
				let e = n.audience === "hr" ? "hr" : "group", t = {
					departmentId: e === "group" && n.departmentId || null,
					ownerId: n.ownerId || null
				};
				Je(t), Ne(e), await tn(t, Ke, e, !1);
			} else if (e === "toolbox-settings") {
				let e = kt.filter((e) => !!n["workday" + e.id]).map((e) => e.id);
				await c.saveToolboxSettings({
					scheduleTime: n.scheduleTime,
					workdays: e
				}), await tn(R, Ke, Me, P), W("Morning briefing schedule saved.");
			} else if (e === "report") {
				let e = {
					start: n.start,
					end: n.end,
					departmentId: n.departmentId || null,
					company: n.company || null
				};
				Ye(e), await nn(e);
			} else await cn(e, n);
		}, e);
	}
	function vn() {
		gt || d.pending().length > 0 ? $(async () => {
			if (!await bt() || !X()) return;
			let e = await c.loadDirectory();
			X() && (T(e), await on(e));
		}) : $t() || $(async () => {
			let e = await c.loadDirectory();
			X() && (T(e), await on(e), W("Native CRM data refreshed."));
		});
	}
	function yn(e, t = "") {
		$t() || $(async () => {
			dt(null), ht([]), J(!1), ot(!0), Re(!1), nt(""), rt("");
			try {
				let n = await c.loadThread(e);
				if (!X()) return;
				De(n), Ve("detail"), C(t || ""), n.personalState?.isUnread && await cn("mark-read", {}, n.thread);
			} finally {
				X() && ot(!1);
			}
		});
	}
	function bn(e, t) {
		$t() || $(async () => {
			let n = await c.loadThread(e.threadId);
			X() && await cn(t ? "mark-read" : "mark-unread", { notificationId: e.id }, n.thread, { keepPage: !0 });
		});
	}
	function xn(e) {
		$t() || $(async () => {
			ot(!0);
			try {
				let t = await c.loadThread(e.threadId);
				if (!X() || e.isUnread && (await cn("mark-read", { notificationId: e.id }, t.thread, { keepPage: !0 }), !X() || (t = await c.loadThread(e.threadId), !X())) || t.personalState?.isUnread && (await cn("mark-read", {}, t.thread, { keepPage: !0 }), !X() || (t = await c.loadThread(e.threadId), !X()))) return;
				De(t), Ve("detail"), C(Kt(e));
			} finally {
				X() && ot(!1);
			}
		});
	}
	(0, l.useEffect)(() => {
		if (_t) {
			if (H || gt || !w || !X()) return;
			se.current = !0, vt(null), xn(_t);
		} else yt && !se.current && !H && !gt && w && X() && (se.current = !0, xn(yt));
	}, [
		_t,
		yt,
		H,
		gt,
		w,
		X
	]);
	function Sn() {
		$t() || $(async () => {
			await en(I, !0);
		});
	}
	function Cn() {
		$t() || !Ce || ye || $(async () => {
			await an(k, { append: !0 });
		});
	}
	function wn(e) {
		_n("toolbox", e);
	}
	function Tn(e) {
		_n("report", e);
	}
	(0, l.useEffect)(() => {
		if (!ut?.targets) return;
		let e = ee.current?.querySelector("[data-native-form=\"thread-management\"]");
		e?.scrollIntoView({ block: "nearest" }), e?.querySelector("input, button")?.focus();
	}, [ut?.targets]);
	function En(e, t) {
		$t() || U || !t.length || (lt({}), dt({
			action: e,
			targets: t,
			title: t[0].title
		}));
	}
	function Dn(e) {
		ht((t) => t.includes(e) ? t.filter((t) => t !== e) : t.length < 50 ? [...t, e] : t);
	}
	function On() {
		if (!ut) return null;
		let { action: e, targets: t, title: n } = ut, r = e === "rename";
		return (0, l.createElement)(y, {
			title: r ? "Rename thread" : t.length === 1 ? "Delete thread" : "Delete selected threads",
			description: r ? "Change the title without altering the discussion content." : "Remove the selected discussions from the portal. Their history is retained."
		}, (0, l.createElement)("form", {
			className: "ic-form",
			"data-native-form": "thread-management",
			onSubmit: (i) => {
				i.preventDefault();
				let a = r ? { title: n.trim() } : e === "delete-batch" ? { targets: t.map((e) => ({
					id: e.id,
					version: e.version
				})) } : {};
				$(() => cn(e, a, t[0]), "thread-management");
			}
		}, r ? (0, l.createElement)(Z, {
			name: "thread-title",
			label: "Thread title",
			value: n,
			required: !0,
			onChange: (e) => {
				p.current || dt((t) => ({
					...t,
					title: e.target.value
				}));
			}
		}) : (0, l.createElement)("ul", null, t.map((e) => (0, l.createElement)("li", { key: e.id }, e.reference + " · " + e.title))), q["thread-management"] ? (0, l.createElement)("p", {
			className: "ic-form-error",
			role: "alert"
		}, q["thread-management"]) : null, (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
			variant: "secondary",
			disabled: U || !!p.current,
			onClick: () => dt(null)
		}, "Cancel"), (0, l.createElement)(_, {
			type: "submit",
			variant: r ? "primary" : "danger",
			disabled: U || r && !n.trim()
		}, (0, l.createElement)(g, {
			name: r ? "pencil" : "trash-2",
			size: 16
		}), r ? "Save title" : "Confirm delete (" + t.length + ")"))));
	}
	function kn(e = E) {
		return (0, l.createElement)(Ut, {
			items: e,
			people: Ct,
			departments: St,
			onOpen: yn,
			onManage: F === "feed" ? En : null,
			selectionMode: F === "feed" && ft,
			selectedIds: mt,
			onSelect: Dn,
			busy: U
		});
	}
	function An() {
		let e = E.filter((e) => e.actions?.includes("delete")), t = e.filter((e) => mt.includes(e.id)), n = ue.map((e) => ({
			status: e,
			count: E.filter((t) => t.status === e).length
		}));
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: "Find discussions, track active work and keep cross-team actions moving.",
			actions: Rt.length > 0 ? (0, l.createElement)(_, {
				variant: "primary",
				onClick: () => un("new")
			}, (0, l.createElement)(g, {
				name: "plus",
				size: 16
			}), "New thread") : null
		}), (0, l.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Discussion feed views"
		}, (0, l.createElement)("div", { className: "ic-ui-section-nav__list" }, Ot.map((e) => (0, l.createElement)(_, {
			key: e,
			variant: He === e ? "secondary" : "ghost",
			className: "ic-ui-section-nav__item",
			"aria-current": He === e ? "page" : void 0,
			onClick: () => fn(e)
		}, e)))), (0, l.createElement)("div", { className: "ic-metric-row" }, n.map((e) => (0, l.createElement)(_, {
			key: e.status,
			variant: I.status === e.status ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => {
				if ($t()) return;
				let t = {
					...I,
					status: I.status === e.status ? "" : e.status
				};
				L(t), $(() => en(t));
			}
		}, (0, l.createElement)("span", { className: "ic-metric-card__label" }, e.status), (0, l.createElement)("strong", { className: "ic-metric-card__value" }, e.count)))), (0, l.createElement)(y, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, l.createElement)(Ht, {
			key: He + ":" + JSON.stringify(I),
			kind: "filter",
			onSubmit: (e) => _n("filter", e),
			error: q.filter,
			busy: U,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Z, {
			name: "query",
			label: "Search",
			value: I.query || "",
			placeholder: "Search discussions…"
		}), (0, l.createElement)(Q, {
			name: "departmentId",
			label: "Department",
			options: St,
			value: I.departmentId || "",
			emptyLabel: "All departments"
		}), (0, l.createElement)(Q, {
			name: "type",
			label: "Type",
			options: ce,
			value: I.type || "",
			emptyLabel: "All types"
		}), (0, l.createElement)(Q, {
			name: "priority",
			label: "Priority",
			options: le,
			value: I.priority || "",
			emptyLabel: "All priorities"
		}), (0, l.createElement)(Q, {
			name: "status",
			label: "Status",
			options: ue,
			value: I.status || "",
			emptyLabel: "All statuses"
		}), (0, l.createElement)(Q, {
			name: "ownerId",
			label: "Owner",
			options: Ct,
			value: I.ownerId || "",
			emptyLabel: "All owners"
		}), (0, l.createElement)(Z, {
			name: "start",
			label: "From",
			value: I.start || "",
			type: "date"
		}), (0, l.createElement)(Z, {
			name: "end",
			label: "To",
			value: I.end || "",
			type: "date"
		}), (0, l.createElement)(Q, {
			name: "sort",
			label: "Sort",
			options: jt,
			value: I.sort || "latest"
		})))), e.length > 0 ? (0, l.createElement)("div", { className: "ic-inline-actions" }, (0, l.createElement)(_, {
			variant: "secondary",
			disabled: U,
			onClick: () => {
				J(!ft), ht([]);
			}
		}, ft ? "Cancel selection" : "Select threads"), ft ? (0, l.createElement)(_, {
			variant: "secondary",
			disabled: U,
			onClick: () => ht(e.slice(0, 50).map((e) => e.id))
		}, "Select visible (up to 50)") : null, ft ? (0, l.createElement)(_, {
			variant: "danger",
			disabled: U || !t.length,
			onClick: () => En("delete-batch", t)
		}, (0, l.createElement)(g, {
			name: "trash-2",
			size: 16
		}), "Delete selected (" + t.length + ")") : null) : null, kn(), j ? (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
			variant: "secondary",
			onClick: Sn,
			disabled: U
		}, (0, l.createElement)(g, {
			name: "chevron-right",
			size: 16
		}), "Load more")) : null);
	}
	function jn() {
		return Wt ? (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Create a persistent discussion in an available native workspace."
		}), (0, l.createElement)(y, { title: "Discussion details" }, (0, l.createElement)(Ht, {
			kind: "create",
			onSubmit: (e) => _n("create", e),
			error: q.create,
			busy: U,
			submitLabel: "Publish thread",
			submitIcon: "send"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Q, {
			name: "type",
			label: "Type",
			options: ce,
			value: "Topic"
		}), (0, l.createElement)(Q, {
			name: "departmentId",
			label: "Owning workspace",
			options: Rt,
			value: Wt,
			onChange: (e) => {
				Xe(e.target.value), Qe(""), et("");
			}
		}), (0, l.createElement)(Q, {
			name: "priority",
			label: "Priority",
			options: le,
			value: "Normal"
		}), (0, l.createElement)(Q, {
			name: "ownerId",
			label: "Owner (optional)",
			options: Zt(Wt),
			value: Ze,
			emptyLabel: "Unassigned",
			onChange: (e) => Qe(e.target.value)
		}), (0, l.createElement)(Z, {
			name: "targetDate",
			label: "Target date",
			type: "date"
		})), (0, l.createElement)(Z, {
			name: "title",
			label: "Title",
			required: !0
		}), (0, l.createElement)(Bt, {
			name: "body",
			label: "Description"
		}), (0, l.createElement)(Vt, null, (0, l.createElement)(Z, {
			name: "tags",
			label: "Tags (comma separated)"
		}), (0, l.createElement)(Z, {
			name: "nextAction",
			label: "Next action"
		}), (0, l.createElement)(Q, {
			name: "mentions",
			label: "Mention participant",
			options: Qt(Wt),
			value: $e,
			emptyLabel: "No mention",
			onChange: (e) => et(e.target.value)
		}), (0, l.createElement)(Z, {
			name: "relatedThreadId",
			label: "Related thread ID (optional)"
		})), (0, l.createElement)("p", { className: "ic-audience-note" }, Wt === "HR" ? "Restricted HR workspace" : "Visible to APSGroup members")))) : (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Start a discussion in an available workspace."
		}), (0, l.createElement)(ie, {
			title: "No posting workspace available",
			description: "This account does not have a native posting workspace in the current directory projection."
		}));
	}
	function Mn() {
		if (at || !N) return (0, l.createElement)(ae, { label: "Loading discussion details…" });
		let e = N.thread, t = new Set(N.actions || []), n = (e) => t.has(e), r = N.personalState || {}, i = e.status === "Closed", a = N.replies.filter((e) => !e.hidden), o = St.filter((t) => t.id !== e.department_id && t.id === "HR" == (e.department_id === "HR")), s = N.resolutions.at(-1), c = (t) => N.canReassign ? (0, l.createElement)(Q, {
			id: "ic-native-" + t + "-ownerId",
			name: "ownerId",
			label: "Owner",
			options: Zt(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Unassigned"
		}) : null;
		return (0, l.createElement)("div", {
			className: "ic-page-stack",
			key: e.id + ":" + e.version
		}, (0, l.createElement)("div", { className: "ic-detail-back" }, (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => un("feed")
		}, (0, l.createElement)(g, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, l.createElement)(b, {
			eyebrow: e.reference + " / " + Xt(e.department_id),
			title: e.title,
			description: "Review the original post, replies and recorded workflow activity.",
			actions: (0, l.createElement)("div", { className: "ic-inline-actions" }, n("rename") ? (0, l.createElement)(_, {
				variant: "secondary",
				disabled: U,
				onClick: () => En("rename", [e])
			}, (0, l.createElement)(g, {
				name: "pencil",
				size: 15
			}), "Rename") : null, n("delete") ? (0, l.createElement)(_, {
				variant: "danger",
				disabled: U,
				onClick: () => En("delete", [e])
			}, (0, l.createElement)(g, {
				name: "trash-2",
				size: 15
			}), "Delete") : null, N.personalState ? (0, l.createElement)(_, {
				variant: "secondary",
				onClick: () => $(() => cn(r.isFollowing ? "unfollow" : "follow", {}, e)),
				disabled: U
			}, (0, l.createElement)(g, {
				name: "bookmark",
				size: 15
			}), r.isFollowing ? "Following" : "Follow") : null, N.personalState ? (0, l.createElement)(_, {
				variant: "secondary",
				onClick: () => $(() => cn(r.isUnread ? "mark-read" : "mark-unread", {}, e)),
				disabled: U
			}, (0, l.createElement)(g, {
				name: r.isUnread ? "mail-check" : "mail",
				size: 15
			}), r.isUnread ? "Mark read" : "Mark unread") : null, n("pin") ? (0, l.createElement)(_, {
				variant: "secondary",
				onClick: () => $(() => cn("pin", {})),
				disabled: U
			}, (0, l.createElement)(g, {
				name: "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread") : null)
		}), (0, l.createElement)("div", { className: "ic-detail-meta" }, (0, l.createElement)(ne, { status: e.status }), (0, l.createElement)("span", { className: "ic-detail-meta__item" }, "Author: " + It(e.author_id, e.author_snapshot, Ct)), (0, l.createElement)("span", { className: "ic-detail-meta__item" }, "Owner: " + It(e.owner_id, null, Ct)), (0, l.createElement)("span", { className: "ic-detail-meta__item" }, "Due: " + (e.target_date || "—"))), (0, l.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + Xt(e.department_id) + " · " + e.thread_type + " · " + e.priority + " · " + e.status), i ? (0, l.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : null, (0, l.createElement)("div", { className: "ic-detail-layout" }, (0, l.createElement)("div", { className: "ic-detail-main" }, (0, l.createElement)(y, { title: "Thread overview" }, (0, l.createElement)("div", { className: "ic-thread-overview-grid" }, (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Created"), (0, l.createElement)("strong", null, Ft(e.created_at))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Last activity"), (0, l.createElement)("strong", null, Ft(e.last_activity))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Assigned owner"), (0, l.createElement)("strong", null, It(e.owner_id, null, Ct))), (0, l.createElement)("div", { className: "ic-thread-overview-item" }, (0, l.createElement)("span", null, "Target date"), (0, l.createElement)("strong", null, e.target_date || "Not set"))), (0, l.createElement)("div", { className: "ic-thread-current-description" }, (0, l.createElement)("strong", null, "Current description"), (0, l.createElement)(zt, { value: e.body })), e.related_thread_id ? (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => yn(e.related_thread_id)
		}, "Open related thread") : null, e.next_action ? (0, l.createElement)("p", { className: "ic-next-action" }, (0, l.createElement)(g, {
			name: "flag",
			size: 15
		}), "Next action: " + e.next_action) : null, e.waiting_on ? (0, l.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waiting_on + " for " + e.waiting_for + " · Since " + Pt(e.waiting_since)) : null, N.revisionCount ? (0, l.createElement)("p", { className: "ic-muted-copy" }, "Edited · " + N.revisionCount + " prior revision(s)") : null), N.attachments?.length || n("attach") ? (0, l.createElement)(wt, {
			threadId: e.id,
			attachments: N.attachments || [],
			canUpload: !!u && n("attach") && !i,
			service: u,
			onUpload: (t, n) => ln(t, n, e)
		}) : null, s ? (0, l.createElement)(y, { title: "Latest resolution" }, (0, l.createElement)(ne, { status: s.outcome }), (0, l.createElement)("p", null, s.summary), s.duplicateThreadId ? (0, l.createElement)(_, {
			variant: "ghost",
			onClick: () => yn(s.duplicateThreadId)
		}, "Open canonical discussion") : null) : null, (0, l.createElement)(qt, {
			detail: N,
			people: Ct
		}), (0, l.createElement)(y, {
			title: "Resolution history",
			description: "Recorded outcomes for this discussion."
		}, N.resolutions.length ? N.resolutions.map((e) => (0, l.createElement)("article", {
			key: e.version,
			className: "ic-resolution-entry",
			tabIndex: -1,
			"data-native-target": String(e.version)
		}, (0, l.createElement)("strong", null, e.outcome + " · " + Ft(e.closedAt)), (0, l.createElement)("p", null, e.summary), e.credited ? (0, l.createElement)("p", { className: "ic-muted-copy" }, "Credited: " + e.credited.name) : null)) : (0, l.createElement)(ie, {
			title: "No resolution recorded",
			description: "A resolution will appear here when the thread is closed."
		}))), (0, l.createElement)("aside", { className: "ic-detail-aside" }, (0, l.createElement)(y, { title: "Discussion" }, (0, l.createElement)("p", { className: "ic-muted-copy" }, a.length + " visible replies"), a.length ? (0, l.createElement)("p", { className: "ic-muted-copy" }, "Replies are shown in the activity timeline.") : (0, l.createElement)(ie, {
			title: "No replies yet",
			description: "Replies will appear here after they are posted."
		})), n("reply") && !i ? (0, l.createElement)(y, { title: "Post a reply" }, (0, l.createElement)(Ht, {
			kind: "reply",
			onSubmit: (e) => _n("reply", e),
			error: q.reply,
			busy: U,
			submitLabel: "Post reply",
			submitIcon: "send"
		}, (0, l.createElement)(Bt, {
			id: "ic-native-reply-body",
			name: "body",
			label: "Reply"
		}), (0, l.createElement)(Q, {
			name: "quotedReplyId",
			label: "Quote reply",
			options: a.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "No quote"
		}), (0, l.createElement)(Q, {
			name: "mentions",
			label: "Mention participant",
			options: Qt(e.department_id),
			emptyLabel: "No mention"
		}))) : null, n("edit") ? (0, l.createElement)(y, { title: "Edit description" }, (0, l.createElement)(Ht, {
			kind: "edit",
			onSubmit: (e) => _n("edit", e),
			error: q.edit,
			busy: U,
			submitLabel: "Save revision"
		}, (0, l.createElement)(Bt, {
			id: "ic-native-edit-body",
			name: "body",
			label: "Description",
			value: e.body
		}))) : null, n("hide-reply") && a.length ? (0, l.createElement)(y, { title: "Moderate reply" }, (0, l.createElement)(Ht, {
			kind: "hide-reply",
			onSubmit: (e) => _n("hide-reply", e),
			error: q["hide-reply"],
			busy: U,
			submitLabel: "Hide reply"
		}, (0, l.createElement)(Q, {
			name: "replyId",
			label: "Reply to moderate",
			options: a.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "Choose reply",
			required: !0
		}), (0, l.createElement)(Bt, {
			name: "reason",
			label: "Moderation reason"
		}))) : null, n("update") ? (0, l.createElement)(y, { title: "Update workflow" }, (0, l.createElement)(Ht, {
			kind: "update",
			onSubmit: (e) => _n("update", e),
			error: q.update,
			busy: U,
			submitLabel: "Save progress"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Q, {
			id: "ic-native-update-status",
			name: "status",
			label: "Status",
			options: ue.slice(0, 3),
			value: e.status
		}), (0, l.createElement)(Q, {
			id: "ic-native-update-priority",
			name: "priority",
			label: "Priority",
			options: le,
			value: e.priority
		}), c("update"), (0, l.createElement)(Z, {
			id: "ic-native-update-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}), (0, l.createElement)(Z, {
			name: "nextAction",
			label: "Next action",
			value: e.next_action || ""
		}), (0, l.createElement)(Z, {
			name: "waitingOn",
			label: "Waiting on",
			value: e.waiting_on || ""
		}), (0, l.createElement)(Z, {
			name: "waitingFor",
			label: "Input needed",
			value: e.waiting_for || ""
		})))) : null, n("transfer") ? (0, l.createElement)(y, { title: "Transfer workspace" }, (0, l.createElement)(Ht, {
			kind: "transfer",
			onSubmit: (e) => _n("transfer", e),
			error: q.transfer,
			busy: U,
			submitLabel: "Transfer thread",
			submitIcon: "arrow-left-right"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Q, {
			id: "ic-native-transfer-departmentId",
			name: "departmentId",
			label: "Destination workspace",
			options: o,
			value: Jt,
			emptyLabel: "Choose destination",
			onChange: (e) => {
				nt(e.target.value), rt("");
			},
			required: !0
		}), (0, l.createElement)(Q, {
			id: "ic-native-transfer-ownerId",
			name: "ownerId",
			label: "Destination owner",
			options: Zt(Jt),
			value: V,
			emptyLabel: "Destination triage queue",
			onChange: (e) => rt(e.target.value)
		})))) : null, n("request-close") ? (0, l.createElement)(y, { title: "Request closure" }, (0, l.createElement)(Ht, {
			kind: "request-close",
			onSubmit: (e) => _n("request-close", e),
			error: q["request-close"],
			busy: U,
			submitLabel: "Request closure"
		}, (0, l.createElement)(Q, {
			id: "ic-native-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: de,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, l.createElement)(Bt, {
			id: "ic-native-request-close-summary",
			name: "summary",
			label: "Proposed resolution"
		}))) : null, n("close") ? (0, l.createElement)(y, { title: "Close discussion" }, (0, l.createElement)(Ht, {
			kind: "close",
			onSubmit: (e) => _n("close", e),
			error: q.close,
			busy: U,
			submitLabel: "Close thread"
		}, (0, l.createElement)(Q, {
			id: "ic-native-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: de,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, l.createElement)(Bt, {
			id: "ic-native-close-summary",
			name: "summary",
			label: "Resolution summary"
		}), (0, l.createElement)(Z, {
			name: "duplicateThreadId",
			label: "Canonical duplicate thread ID"
		}), (0, l.createElement)(Q, {
			name: "creditedId",
			label: "Credited employee",
			options: Qt(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Choose employee"
		}), (0, l.createElement)(Z, {
			name: "overrideReason",
			label: "Attribution override reason"
		}))) : null, n("request-reopen") ? (0, l.createElement)(y, { title: "Request reopening" }, (0, l.createElement)(Ht, {
			kind: "request-reopen",
			onSubmit: (e) => _n("request-reopen", e),
			error: q["request-reopen"],
			busy: U,
			submitLabel: "Request reopening"
		}, (0, l.createElement)(Bt, {
			id: "ic-native-request-reopen-reason",
			name: "reason",
			label: "Reason for requesting reopening"
		}))) : null, n("reopen") ? (0, l.createElement)(y, { title: "Reopen discussion" }, (0, l.createElement)(Ht, {
			kind: "reopen",
			onSubmit: (e) => _n("reopen", e),
			error: q.reopen,
			busy: U,
			submitLabel: "Reopen thread",
			submitIcon: "rotate-ccw"
		}, (0, l.createElement)(Bt, {
			id: "ic-native-reopen-reason",
			name: "reason",
			label: "Reopening reason"
		}), c("reopen"), (0, l.createElement)(Z, {
			id: "ic-native-reopen-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}))) : null)));
	}
	function Nn() {
		return Oe ? (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Live workload counts from the native discussion repository. Scheduled snapshots are not available."
		}), (0, l.createElement)(y, {
			title: "Workload scope",
			description: "Filter live counts and the selected status queue."
		}, (0, l.createElement)(Ht, {
			kind: "toolbox",
			onSubmit: wn,
			error: q.toolbox,
			busy: U,
			submitLabel: "Apply scope",
			submitIcon: "activity"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Q, {
			name: "departmentId",
			label: "Workspace",
			options: St.filter((e) => e.id !== "HR"),
			value: R.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, l.createElement)(Q, {
			name: "ownerId",
			label: "Owner",
			options: Ct,
			value: R.ownerId || "",
			emptyLabel: "All owners"
		})))), (0, l.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ue.map((e) => (0, l.createElement)(_, {
			key: e,
			variant: Ke === e ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => mn(e),
			disabled: U
		}, (0, l.createElement)("span", { className: "ic-metric-card__label" }, e), " · ", (0, l.createElement)("strong", { className: "ic-metric-card__value" }, Oe.counts?.[e] ?? 0)))), (0, l.createElement)("div", { className: "ic-metric-row" }, [
			["High priority", Oe.highPriority ?? 0],
			["Due / overdue", Oe.dueOrOverdue ?? 0],
			["Unassigned", Oe.unassigned ?? 0]
		].map(([e, t]) => (0, l.createElement)(y, {
			key: e,
			title: e
		}, (0, l.createElement)("strong", { className: "ic-metric-card__value" }, t)))), (0, l.createElement)(y, { title: Ke + " queue" }, kn(), j ? (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
			onClick: Sn,
			disabled: U
		}, "Load more")) : null)) : (0, l.createElement)(ae, { label: "Loading Daily Toolbox…" });
	}
	function Pn(e) {
		return e.length ? (0, l.createElement)("div", { className: "ic-toolbox-list" }, e.map((e) => (0, l.createElement)("article", {
			key: e.id,
			className: "ic-toolbox-row"
		}, (0, l.createElement)("div", { className: "ic-toolbox-row__main" }, (0, l.createElement)("div", { className: "ic-toolbox-row__eyebrow" }, (0, l.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, l.createElement)(ne, { status: e.status }), (0, l.createElement)(v, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority")), (0, l.createElement)("h3", { className: "ic-toolbox-row__title" }, e.title), (0, l.createElement)("div", { className: "ic-toolbox-row__meta" }, (0, l.createElement)("span", null, e.departmentName), (0, l.createElement)("span", null, "Owner: " + (e.ownerName || "Unassigned")), (0, l.createElement)("span", null, "Due: " + Pt(e.targetDate)), (0, l.createElement)("span", null, "Updated: " + Ft(e.lastActivity))), e.nextAction ? (0, l.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, l.createElement)("strong", null, "Next action: "), e.nextAction) : null, e.status === "Waiting for Input" ? (0, l.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, l.createElement)("strong", null, "Waiting on: "), e.waitingOn || "Not specified", " · ", (0, l.createElement)("strong", null, "Input needed: "), e.waitingFor || "Not specified", " · ", e.waitingDays ?? 0, " day(s)") : null, e.status === "Closed" ? (0, l.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, l.createElement)("strong", null, "Resolution: "), e.resolutionSummary || e.outcome || "No summary recorded") : null), (0, l.createElement)("div", { className: "ic-toolbox-row__actions" }, e.recentlyClosed ? (0, l.createElement)(v, { tone: "success" }, "Recently closed") : null, (0, l.createElement)(_, {
			variant: "secondary",
			size: "small",
			onClick: () => yn(e.id),
			disabled: U
		}, (0, l.createElement)(g, {
			name: "external-link",
			size: 15
		}), "Open current thread"))))) : (0, l.createElement)(ie, {
			title: "No discussions in this queue",
			description: "There are no matching threads in the selected workspace and owner scope."
		});
	}
	function Fn() {
		if (Fe) return Nn();
		if (!Ae) return (0, l.createElement)(ae, { label: "Loading Daily Toolbox briefing…" });
		let e = Ae, t = e.schedule, n = e.mode === "live", r = !!(e.briefingDate && e.asOf), i = Me === "hr" ? "HR & Administration" : "All Group Workspaces", a = Me === "hr" ? i : R.departmentId ? Xt(R.departmentId) : i, o = e.rows.filter((e) => e.status === Ke), s = Me === "hr" ? Ct.filter((e) => ["HR", "IT"].includes(e.departmentId)) : Ct, c;
		return c = n ? "Live workload as of " + Ft(e.liveAsOf) + ". Changes are reflected immediately." : e.mode === "fallback" ? "Today's scheduled briefing is pending. Showing the last successful snapshot from " + Pt(e.briefingDate) + ", captured " + Ft(e.asOf) + "." : "Stable snapshot captured " + Ft(e.asOf) + ". Thread links open the latest discussion state.", (0, l.createElement)("div", { className: "ic-page-stack" + (Le ? " ic-toolbox-page--presentation" : "") }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Morning briefing for APSGroup workspaces, with saved status queues and live discussion links.",
			actions: (0, l.createElement)(_, {
				variant: "secondary",
				size: "small",
				onClick: () => Re((e) => !e)
			}, (0, l.createElement)(g, {
				name: Le ? "minimize-2" : "maximize-2",
				size: 15
			}), Le ? "Exit presentation" : "Presentation mode")
		}), (0, l.createElement)(y, {
			title: n ? "Live workload" : e.mode === "fallback" ? "Last successful briefing" : "Morning briefing",
			description: c
		}, (0, l.createElement)("div", { className: "ic-toolbox-status" }, (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing scope"), (0, l.createElement)("strong", null, a)), (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing date"), (0, l.createElement)("strong", null, e.briefingDate ? Pt(e.briefingDate) : "Not published")), (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "ic-toolbox-status__label" }, "Status as of"), (0, l.createElement)("strong", null, Ft(n ? e.liveAsOf : e.asOf))), (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "ic-toolbox-status__label" }, "Schedule"), (0, l.createElement)("strong", null, t.scheduleTime + " · Asia/Manila"))), e.lastError && t.canConfigure ? (0, l.createElement)("div", {
			className: "ic-toolbox-alert",
			role: "alert"
		}, (0, l.createElement)(g, {
			name: "alert-circle",
			size: 18
		}), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, "Scheduled briefing needs attention"), (0, l.createElement)("p", null, e.lastError), (0, l.createElement)("span", null, "Last attempt: " + Ft(e.lastAttemptAt) + ". The scheduler retries automatically."))) : null, n && r ? (0, l.createElement)(_, {
			variant: "secondary",
			size: "small",
			onClick: () => hn(!1),
			disabled: U
		}, (0, l.createElement)(g, {
			name: "calendar-check",
			size: 15
		}), "Return to saved briefing") : n ? null : (0, l.createElement)(_, {
			variant: "secondary",
			size: "small",
			onClick: () => hn(!0),
			disabled: U
		}, (0, l.createElement)(g, {
			name: "activity",
			size: 15
		}), "Open live view")), (0, l.createElement)(y, {
			title: "Workload scope",
			description: "The group briefing excludes the restricted HR workspace. HR scope must be selected explicitly."
		}, (0, l.createElement)(Ht, {
			kind: "toolbox",
			onSubmit: wn,
			error: q.toolbox,
			busy: U,
			submitLabel: "Apply scope",
			submitIcon: "sliders-horizontal"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Q, {
			name: "audience",
			label: "Briefing scope",
			options: [{
				id: "group",
				name: "All Group Workspaces"
			}, ...t.canReadHr ? [{
				id: "hr",
				name: "HR & Administration"
			}] : []],
			value: Me
		}), Me === "group" ? (0, l.createElement)(Q, {
			name: "departmentId",
			label: "Workspace",
			options: St.filter((e) => !["HR", "OJT_PENDING"].includes(e.id)),
			value: R.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}) : (0, l.createElement)("div", { className: "ic-toolbox-scope-label" }, (0, l.createElement)("span", { className: "ic-ui-field__label" }, "Workspace"), (0, l.createElement)("strong", null, "HR & Administration"), (0, l.createElement)("span", null, "Restricted HR briefing")), (0, l.createElement)(Q, {
			name: "ownerId",
			label: "Owner",
			options: s,
			value: R.ownerId || "",
			emptyLabel: "All owners"
		})))), t.canConfigure ? (0, l.createElement)(y, {
			title: "Morning briefing schedule",
			description: "IT can adjust the start time and workdays. The default is 7:00 a.m. Philippines time, Monday to Friday."
		}, (0, l.createElement)(Ht, {
			kind: "toolbox-settings",
			onSubmit: gn,
			error: q["toolbox-settings"],
			busy: U,
			submitLabel: "Save schedule",
			submitIcon: "calendar-clock"
		}, (0, l.createElement)(Z, {
			name: "scheduleTime",
			label: "Start time (Philippines time)",
			type: "time",
			value: t.scheduleTime,
			required: !0
		}), (0, l.createElement)("fieldset", { className: "ic-toolbox-workdays" }, (0, l.createElement)("legend", null, "Workdays"), kt.map((e) => (0, l.createElement)("label", {
			key: e.id,
			className: "ic-check-field"
		}, (0, l.createElement)("input", {
			type: "checkbox",
			name: "workday" + e.id,
			value: String(e.id),
			defaultChecked: t.workdays.includes(e.id)
		}), e.label))))) : null, (0, l.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ue.map((t) => (0, l.createElement)(_, {
			key: t,
			variant: Ke === t ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => mn(t),
			disabled: U
		}, (0, l.createElement)("span", { className: "ic-metric-card__label" }, t), " · ", (0, l.createElement)("strong", { className: "ic-metric-card__value" }, e.counts[t] ?? 0)))), (0, l.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, [
			["High priority", e.highPriority],
			["Due / overdue", e.dueOrOverdue],
			["Unassigned", e.unassigned],
			["Waiting for input", e.waitingForInput]
		].map(([e, t]) => (0, l.createElement)(y, {
			key: e,
			title: e
		}, (0, l.createElement)("strong", { className: "ic-metric-card__value" }, t ?? 0)))), (0, l.createElement)(y, {
			title: Ke + " queue",
			description: At[Ke]
		}, Pn(o)));
	}
	function In() {
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: "Browse real native discussions in the departments available to the signed CRM account."
		}), (0, l.createElement)("div", { className: "ic-department-grid" }, St.map((e) => (0, l.createElement)(_, {
			key: e.id,
			variant: We === e.id ? "primary" : "secondary",
			className: "ic-department-tile",
			onClick: () => pn(e.id),
			disabled: U
		}, (0, l.createElement)(g, {
			name: "building",
			size: 17
		}), (0, l.createElement)("span", null, e.name), (0, l.createElement)(v, { tone: e.canPost ? "success" : "neutral" }, e.canPost ? "Can post" : "Read")))), We ? (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)("div", { className: "ic-list-heading" }, (0, l.createElement)("h2", null, Xt(We)), Rt.some((e) => e.id === We) ? (0, l.createElement)(_, {
			variant: "primary",
			onClick: () => un("new", We)
		}, (0, l.createElement)(g, {
			name: "plus",
			size: 15
		}), "New thread in this department") : null), ...[
			["Pinned threads", E.filter((e) => e.pinned)],
			["Active threads", E.filter((e) => !e.pinned && e.status !== "Closed")],
			["Closed threads", E.filter((e) => !e.pinned && e.status === "Closed")]
		].map(([e, t]) => (0, l.createElement)(y, {
			key: e,
			title: e
		}, (0, l.createElement)(Ut, {
			items: t,
			people: Ct,
			departments: St,
			onOpen: yn
		}))), j ? (0, l.createElement)("div", { className: "ic-form__actions" }, (0, l.createElement)(_, {
			onClick: Sn,
			disabled: U
		}, "Load more")) : null) : (0, l.createElement)(ie, {
			title: "Select a department",
			description: "Choose a department to view its pinned, active and closed discussions."
		}));
	}
	function Ln(e, t) {
		return (0, l.createElement)("div", { className: "ic-table-wrap" }, (0, l.createElement)("table", { className: "ic-data-table" }, (0, l.createElement)("thead", null, (0, l.createElement)("tr", null, e.map((e) => (0, l.createElement)("th", { key: e }, e)))), (0, l.createElement)("tbody", null, t.length ? t.map((e, t) => (0, l.createElement)("tr", { key: t }, e.map((e, t) => (0, l.createElement)("td", { key: t }, e ?? "—")))) : (0, l.createElement)("tr", null, (0, l.createElement)("td", { colSpan: e.length }, "No activity in this reporting range.")))));
	}
	function Rn() {
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notification Inbox",
			description: "Mentions, assignments, replies and discussion lifecycle updates."
		}), (0, l.createElement)(y, {
			title: "Your notifications",
			description: A + " unread notification(s). Opening an item takes you to its exact discussion activity."
		}, (0, l.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Notification filters"
		}, (0, l.createElement)("div", { className: "ic-ui-section-nav__list" }, [
			{
				id: "all",
				label: "All"
			},
			{
				id: "unread",
				label: "Unread"
			},
			{
				id: "mention",
				label: "Mentions"
			},
			{
				id: "assignment",
				label: "Assignments"
			},
			{
				id: "reply",
				label: "Replies"
			},
			{
				id: "lifecycle",
				label: "Lifecycle"
			}
		].map((e) => (0, l.createElement)(_, {
			key: e.id,
			size: "small",
			variant: k === e.id ? "primary" : "secondary",
			"aria-current": k === e.id ? "page" : void 0,
			onClick: () => {
				k !== e.id && $(() => an(e.id));
			},
			disabled: U
		}, e.label)))), _e ? (0, l.createElement)(ae, { label: "Loading notifications…" }) : me.length ? (0, l.createElement)("div", { className: "ic-notification-list" }, me.map((e) => (0, l.createElement)("article", {
			key: e.id,
			className: "ic-notification" + (e.isUnread ? " ic-notification--unread" : ""),
			"data-notification-id": e.id,
			"data-unread": e.isUnread ? "true" : "false"
		}, (0, l.createElement)("div", { className: "ic-notification__main" }, (0, l.createElement)("div", { className: "ic-notification__meta" }, (0, l.createElement)(v, { tone: e.isUnread ? "info" : "neutral" }, e.kind), e.isUnread ? (0, l.createElement)(v, { tone: "warning" }, "Unread") : null), (0, l.createElement)("p", { className: "ic-notification__title" }, Gt(e)), (0, l.createElement)("p", { className: "ic-notification__copy" }, e.threadReference + " · " + e.threadTitle), (0, l.createElement)("p", { className: "ic-notification__copy" }, It(e.actorId, e.actor, Ct) + " · " + (Mt[e.eventKind] || String(e.eventKind).replaceAll("-", " "))), (0, l.createElement)("time", {
			className: "ic-notification__time",
			dateTime: e.createdAt
		}, Ft(e.createdAt))), (0, l.createElement)("div", { className: "ic-notification__actions" }, (0, l.createElement)(_, {
			variant: "primary",
			size: "small",
			onClick: () => xn(e),
			disabled: U
		}, "Open discussion"), (0, l.createElement)(_, {
			variant: "ghost",
			size: "small",
			onClick: () => bn(e, e.isUnread),
			disabled: U
		}, e.isUnread ? "Mark read" : "Mark unread"))))) : (0, l.createElement)(ie, {
			title: "No notifications",
			description: "New mentions, assignments, replies and lifecycle updates will appear here."
		}), me.length ? (0, l.createElement)("p", { className: "ic-muted-copy" }, "Showing " + me.length + " of " + Te + " notification(s).") : null, Ce ? (0, l.createElement)("div", { className: "ic-notification__more" }, (0, l.createElement)(_, {
			variant: "secondary",
			size: "small",
			onClick: Cn,
			disabled: U || ye
		}, ye ? "Loading more…" : "Load more")) : null));
	}
	function zn() {
		if (!w?.canReport) return (0, l.createElement)(ie, {
			title: "Management Reports unavailable",
			description: "The native repository did not provide the reporting capability for this account."
		});
		if (!ze) return (0, l.createElement)(ae, { label: "Loading Management Reports…" });
		let e = ze.people || [], t = [
			["Most Active Users", "total"],
			["Most Thread Creators", "threads"],
			["Most Replies", "replies"]
		];
		return (0, l.createElement)("div", { className: "ic-page-stack" }, (0, l.createElement)(b, {
			eyebrow: "INTRACOM / ANALYTICS",
			title: "Management Reports",
			description: "Published group activity. HR is excluded; office attribution and Monthly Top 3 finalization are not available."
		}), (0, l.createElement)(y, { title: "Reporting filters" }, (0, l.createElement)(Ht, {
			kind: "report",
			onSubmit: Tn,
			error: q.report,
			busy: U,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, l.createElement)(Vt, null, (0, l.createElement)(Z, {
			name: "start",
			label: "Start",
			value: z.start,
			type: "date",
			required: !0
		}), (0, l.createElement)(Z, {
			name: "end",
			label: "End",
			value: z.end,
			type: "date",
			required: !0
		}), (0, l.createElement)(Q, {
			name: "departmentId",
			label: "Workspace",
			options: St.filter((e) => e.id !== "HR"),
			value: z.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, l.createElement)(Q, {
			name: "company",
			label: "Company",
			options: [...new Set(Ct.map((e) => e.company).filter(Boolean))],
			value: z.company || "",
			emptyLabel: "All companies"
		})))), (0, l.createElement)("p", { className: "ic-report-summary" }, (ze.contributors ?? 0) + " distinct contributors · Refreshed " + Ft(ze.refreshedAt)), (0, l.createElement)(y, { title: "Weekly activity" }, Ln([
			"Week starting",
			"Threads",
			"Replies"
		], (ze.weekly || []).map((e) => [
			e.week,
			e.threads,
			e.replies
		]))), t.map(([t, n]) => (0, l.createElement)(y, {
			key: n,
			title: t
		}, Ln([
			"Employee",
			"Threads",
			"Replies",
			"Total"
		], [...e].sort((e, t) => t[n] - e[n] || e.name.localeCompare(t.name) || String(e.author_id || "").localeCompare(String(t.author_id || ""))).map((e) => [
			e.name,
			e.threads,
			e.replies,
			e.total
		])))), (0, l.createElement)(y, { title: "Participation by Department" }, Ln([
			"Department",
			"Threads",
			"Replies",
			"Contributors"
		], (ze.departments || []).map((e) => [
			Xt(e.department_id),
			e.threads,
			e.replies,
			e.contributors
		]))));
	}
	function Bn() {
		return F === "feed" ? An() : F === "notifications" ? Rn() : F === "toolbox" ? Fn() : F === "departments" ? In() : F === "new" ? jn() : F === "detail" ? Mn() : F === "reports" ? zn() : (0, l.createElement)(ie, { title: "Page unavailable" });
	}
	let Vn = Dt.filter((e) => (e.id !== "reports" || w?.canReport) && (e.id !== "new" || Rt.length > 0));
	if ((0, l.useEffect)(() => {
		if (!a || !X()) return;
		if (!w) {
			!H && G && o?.({ unavailable: !0 });
			return;
		}
		let e = Vn.filter((e) => e.id !== "new"), t = (t) => e.some((e) => e.id === t) ? t === F ? !0 : [...ee.current?.querySelectorAll("form textarea, form input[name=\"title\"], form input[type=\"file\"]") || []].some((e) => e.type === "file" ? e.files?.length : e.value.trim()) || ut || at ? (W("Finish or cancel the open form or thread action before switching sections."), !1) : un(t, "", !0) : !1;
		a.select = t;
		let n = a.pending;
		return a.pending = null, n && F !== "detail" && n !== F && t(n) || o?.({
			selected: e.some((e) => e.id === F) ? F : null,
			sections: e.map(({ id: e, label: t }) => ({
				id: e,
				label: t
			})),
			unread: A
		}), () => {
			a.select === t && (a.select = null);
		};
	}), H && !w) return (0, l.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, l.createElement)(ae, { label: "Loading native INTRACOM data…" }));
	if (G) return (0, l.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, l.createElement)(oe, {
		title: "Native INTRACOM could not load",
		description: G,
		onRetry: () => pe((e) => e + 1),
		retryLabel: "Retry INTRACOM"
	}));
	let Hn = F === "detail" ? { label: "Thread detail" } : Dt.find((e) => e.id === F) || Dt[0];
	return (0, l.createElement)("section", {
		ref: ee,
		className: "intracom ic-portal" + (F === "toolbox" && Le ? " ic-portal--toolbox-presentation" : ""),
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native",
		"aria-busy": U ? "true" : "false"
	}, (0, l.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, l.createElement)("div", { className: "ic-portal__brand" }, (0, l.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, "INTRACOM"), (0, l.createElement)("span", null, "Internal communications"))), (0, l.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, Vn.map((e) => (0, l.createElement)(_, {
		key: e.id,
		variant: F === e.id ? "secondary" : "ghost",
		className: "ic-portal__nav-item" + (F === e.id ? " is-active" : ""),
		"aria-current": F === e.id ? "page" : void 0,
		onClick: () => un(e.id),
		disabled: U
	}, (0, l.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, l.createElement)(g, {
		name: e.icon,
		size: 18
	})), (0, l.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && A > 0 ? (0, l.createElement)("span", {
		className: "ic-portal__nav-count",
		"aria-label": A + " unread notifications"
	}, A > 99 ? "99+" : A) : null))), (0, l.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, l.createElement)("span", null, Tt?.name || "Signed in employee"), (0, l.createElement)(v, { tone: "success" }, "Native CRM data"))), (0, l.createElement)("div", { className: "ic-portal__main" }, (0, l.createElement)("header", { className: "ic-portal__topbar" }, (0, l.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, l.createElement)("span", null, "Work Management"), (0, l.createElement)(g, {
		name: "chevron-right",
		size: 14
	}), (0, l.createElement)("strong", null, Hn.label)), (0, l.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, l.createElement)("span", { className: "ic-portal__actor" }, "Signed in as " + (Tt?.name || "employee")), (0, l.createElement)(_, {
		variant: "secondary",
		size: "small",
		onClick: vn,
		disabled: U
	}, (0, l.createElement)(g, {
		name: "rotate-ccw",
		size: 15
	}), Yt(ct)), Rt.length > 0 ? (0, l.createElement)(_, {
		variant: "primary",
		size: "small",
		onClick: () => un("new"),
		disabled: U
	}, (0, l.createElement)(g, {
		name: "plus",
		size: 15
	}), "New thread") : null)), (0, l.createElement)("div", {
		className: "ic-portal__notice",
		role: "status",
		"aria-live": "polite"
	}, ct || "Native CRM data · Changes are saved to the CRM."), (0, l.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, On(), Bn()), (0, l.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Native repository integration.")));
}
function Yt(e) {
	return e === "Native CRM data refreshed." ? "Refreshed" : "Refresh";
}
// frontend/apps/Intracom/ui/IntracomApp.js
var Xt = class extends l.Component {
	constructor(e) {
		super(e), this.state = { error: null };
	}
	static getDerivedStateFromError(e) {
		return { error: e };
	}
	componentDidCatch(e) {
		console.error("[INTRACOM] React portal rendering failed", e), this.props.onReady?.();
	}
	componentDidUpdate(e) {
		e.resetKey !== this.props.resetKey && this.state.error && this.setState({ error: null });
	}
	render() {
		return this.state.error ? (0, l.createElement)(oe, {
			title: "INTRACOM could not render",
			description: this.state.error.message || "The portal interface encountered an unexpected error.",
			onRetry: this.props.onRetry,
			retryLabel: "Retry INTRACOM"
		}) : this.props.children;
	}
};
function Zt({ mode: e, props: t = {}, onReady: n }) {
	let [r, i] = (0, l.useState)(0);
	(0, l.useEffect)(() => {
		e !== "native" && n?.();
	}, [e, n]);
	function a() {
		i((e) => e + 1);
	}
	let o;
	return o = e === "demo" ? (0, l.createElement)(V, { accountId: t.accountId || "" }) : e === "native" ? (0, l.createElement)(Jt, {
		...t,
		onReady: n,
		key: r
	}) : (0, l.createElement)(oe, {
		title: "INTRACOM mode unavailable",
		description: "The requested INTRACOM application mode is not supported.",
		onRetry: a,
		retryLabel: "Retry INTRACOM"
	}), (0, l.createElement)("div", {
		className: "ic-react-root",
		"data-ic-react-root": "",
		"data-mode": e,
		"aria-busy": e === "native" ? void 0 : "false"
	}, (0, l.createElement)(Xt, {
		resetKey: r,
		onRetry: a,
		onReady: n
	}, o));
}
// frontend/react/host/create-react-host-adapter.js
function Qt({ createElement: e, createRoot: t, flushSync: n } = {}) {
	if (typeof e != "function" || typeof t != "function") throw TypeError("React host adapter requires createElement and createRoot functions.");
	if (n !== void 0 && typeof n != "function") throw TypeError("React host flushSync dependency must be a function.");
	return function(r, i, a = {}) {
		if (!r || typeof r != "object") throw TypeError("A React host container is required.");
		if (i == null) throw TypeError("A React host component is required.");
		let o = t(r), s = !1, c = !1, l, u = new Promise((e) => {
			l = e;
		});
		function d(e) {
			c || (c = !0, l(e));
		}
		function f() {
			s || d(!0);
		}
		function p() {
			s || (s = !0, d(!1), o.unmount());
		}
		let m = { ...a };
		function h(e) {
			let t = () => o.render(e);
			n ? n(t) : t();
		}
		function g(t = {}) {
			if (s) return !1;
			if (!t || typeof t != "object") throw TypeError("React host update props must be an object.");
			return m = {
				...m,
				...t
			}, h(e(i, {
				...m,
				onReady: f
			})), !0;
		}
		try {
			h(e(i, {
				...m,
				onReady: f
			}));
		} catch (e) {
			s = !0, d(!1);
			try {
				o.unmount();
			} catch (e) {
				console.error("[ReactHost] Root cleanup failed after render error.", e);
			}
			throw e;
		}
		return Object.freeze({
			ready: u,
			update: g,
			dispose: p
		});
	};
}
// frontend/react/host/mount-react-host.js
var $t = Qt({
	createElement: l.createElement,
	createRoot: t
});
// frontend/apps/Intracom/ui/mount.js
function en(e, { module: t, mode: n = "demo", props: r = {} } = {}) {
	return $t(e, Zt, {
		module: t,
		mode: n,
		props: r
	});
}
export { en as mountIntracomReactHost };
