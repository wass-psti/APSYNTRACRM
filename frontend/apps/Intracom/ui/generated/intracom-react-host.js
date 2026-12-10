// \0rolldown/runtime.js
var e = (e, t) => () => (t || (e((t = { exports: {} }).exports, t, t.exports), e = null), t.exports), t = /* @__PURE__ */ e(((e) => {
	var t = Symbol.for("react.transitional.element"), n = Symbol.for("react.portal"), r = Symbol.for("react.fragment"), i = Symbol.for("react.strict_mode"), a = Symbol.for("react.profiler"), o = Symbol.for("react.consumer"), s = Symbol.for("react.context"), c = Symbol.for("react.forward_ref"), l = Symbol.for("react.suspense"), u = Symbol.for("react.memo"), d = Symbol.for("react.lazy"), f = Symbol.for("react.activity"), p = Symbol.for("react.view_transition"), m = Symbol.iterator;
	function h(e) {
		return typeof e != "object" || !e ? null : (e = m && e[m] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var g = {
		isMounted: function() {
			return !1;
		},
		enqueueForceUpdate: function() {},
		enqueueReplaceState: function() {},
		enqueueSetState: function() {}
	}, _ = Object.assign, v = {};
	function y(e, t, n) {
		this.props = e, this.context = t, this.refs = v, this.updater = n || g;
	}
	y.prototype.isReactComponent = {}, y.prototype.setState = function(e, t) {
		if (typeof e != "object" && typeof e != "function" && e != null) throw Error("takes an object of state variables to update or a function which returns an object of state variables.");
		this.updater.enqueueSetState(this, e, t, "setState");
	}, y.prototype.forceUpdate = function(e) {
		this.updater.enqueueForceUpdate(this, e, "forceUpdate");
	};
	function b() {}
	b.prototype = y.prototype;
	function x(e, t, n) {
		this.props = e, this.context = t, this.refs = v, this.updater = n || g;
	}
	var ee = x.prototype = new b();
	ee.constructor = x, _(ee, y.prototype), ee.isPureReactComponent = !0;
	var te = Array.isArray;
	function ne() {}
	var S = {
		H: null,
		A: null,
		T: null,
		S: null
	}, re = Object.prototype.hasOwnProperty;
	function C(e, n, r) {
		var i = r.ref;
		return {
			$$typeof: t,
			type: e,
			key: n,
			ref: i === void 0 ? null : i,
			props: r
		};
	}
	function ie(e, t) {
		return C(e.type, t, e.props);
	}
	function w(e) {
		return typeof e == "object" && !!e && e.$$typeof === t;
	}
	function ae(e) {
		var t = {
			"=": "=0",
			":": "=2"
		};
		return "$" + e.replace(/[=:]/g, function(e) {
			return t[e];
		});
	}
	var T = /\/+/g;
	function E(e, t) {
		return typeof e == "object" && e && e.key != null ? ae("" + e.key) : t.toString(36);
	}
	function D(e) {
		switch (e.status) {
			case "fulfilled": return e.value;
			case "rejected": throw e.reason;
			default: switch (typeof e.status == "string" ? e.then(ne, ne) : (e.status = "pending", e.then(function(t) {
				e.status === "pending" && (e.status = "fulfilled", e.value = t);
			}, function(t) {
				e.status === "pending" && (e.status = "rejected", e.reason = t);
			})), e.status) {
				case "fulfilled": return e.value;
				case "rejected": throw e.reason;
			}
		}
		throw e;
	}
	function oe(e, r, i, a, o) {
		var s = typeof e;
		(s === "undefined" || s === "boolean") && (e = null);
		var c = !1;
		if (e === null) c = !0;
		else switch (s) {
			case "bigint":
			case "string":
			case "number":
				c = !0;
				break;
			case "object": switch (e.$$typeof) {
				case t:
				case n:
					c = !0;
					break;
				case d: return c = e._init, oe(c(e._payload), r, i, a, o);
			}
		}
		if (c) return o = o(e), c = a === "" ? "." + E(e, 0) : a, te(o) ? (i = "", c != null && (i = c.replace(T, "$&/") + "/"), oe(o, r, i, "", function(e) {
			return e;
		})) : o != null && (w(o) && (o = ie(o, i + (o.key == null || e && e.key === o.key ? "" : ("" + o.key).replace(T, "$&/") + "/") + c)), r.push(o)), 1;
		c = 0;
		var l = a === "" ? "." : a + ":";
		if (te(e)) for (var u = 0; u < e.length; u++) a = e[u], s = l + E(a, u), c += oe(a, r, i, s, o);
		else if (u = h(e), typeof u == "function") for (e = u.call(e), u = 0; !(a = e.next()).done;) a = a.value, s = l + E(a, u++), c += oe(a, r, i, s, o);
		else if (s === "object") {
			if (typeof e.then == "function") return oe(D(e), r, i, a, o);
			throw r = String(e), Error("Objects are not valid as a React child (found: " + (r === "[object Object]" ? "object with keys {" + Object.keys(e).join(", ") + "}" : r) + "). If you meant to render a collection of children, use an array instead.");
		}
		return c;
	}
	function se(e, t, n) {
		if (e == null) return e;
		var r = [], i = 0;
		return oe(e, r, "", "", function(e) {
			return t.call(n, e, i++);
		}), r;
	}
	function ce(e) {
		if (e._status === -1) {
			var t = e._result, n = t();
			n.then(function(t) {
				(e._status === 0 || e._status === -1) && (e._status = 1, e._result = t, n.status === void 0 && (n.status = "fulfilled", n.value = t));
			}, function(t) {
				(e._status === 0 || e._status === -1) && (e._status = 2, e._result = t, n.status === void 0 && (n.status = "rejected", n.reason = t));
			}), e._status === -1 && (e._status = 0, e._result = n);
		}
		if (e._status === 1) return e._result.default;
		throw e._result;
	}
	var le = typeof reportError == "function" ? reportError : function(e) {
		if (typeof window == "object" && typeof window.ErrorEvent == "function") {
			var t = new window.ErrorEvent("error", {
				bubbles: !0,
				cancelable: !0,
				message: typeof e == "object" && e && typeof e.message == "string" ? String(e.message) : String(e),
				error: e
			});
			if (!window.dispatchEvent(t)) return;
		} else if (typeof process == "object" && typeof process.emit == "function") {
			process.emit("uncaughtException", e);
			return;
		}
		console.error(e);
	};
	function O(e) {
		var t = S.T, n = {};
		n.types = t === null ? null : t.types, S.T = n;
		try {
			var r = e(), i = S.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(ne, le);
		} catch (e) {
			le(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), S.T = t;
		}
	}
	function ue(e) {
		var t = S.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else O(ue.bind(null, e));
	}
	var de = {
		map: se,
		forEach: function(e, t, n) {
			se(e, function() {
				t.apply(this, arguments);
			}, n);
		},
		count: function(e) {
			var t = 0;
			return se(e, function() {
				t++;
			}), t;
		},
		toArray: function(e) {
			return se(e, function(e) {
				return e;
			}) || [];
		},
		only: function(e) {
			if (!w(e)) throw Error("React.Children.only expected to receive a single React element child.");
			return e;
		}
	};
	e.Activity = f, e.Children = de, e.Component = y, e.Fragment = r, e.Profiler = a, e.PureComponent = x, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = S, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return S.H.useMemoCache(e);
		}
	}, e.addTransitionType = ue, e.cache = function(e) {
		return function() {
			return e.apply(null, arguments);
		};
	}, e.cacheSignal = function() {
		return null;
	}, e.cloneElement = function(e, t, n) {
		if (e == null) throw Error("The argument must be a React element, but you passed " + e + ".");
		var r = _({}, e.props), i = e.key;
		if (t != null) for (a in t.key !== void 0 && (i = "" + t.key), t) !re.call(t, a) || a === "key" || a === "__self" || a === "__source" || a === "ref" && t.ref === void 0 || (r[a] = t[a]);
		var a = arguments.length - 2;
		if (a === 1) r.children = n;
		else if (1 < a) {
			for (var o = Array(a), s = 0; s < a; s++) o[s] = arguments[s + 2];
			r.children = o;
		}
		return C(e.type, i, r);
	}, e.createContext = function(e) {
		return e = {
			$$typeof: s,
			_currentValue: e,
			_currentValue2: e,
			_threadCount: 0,
			Provider: null,
			Consumer: null
		}, e.Provider = e, e.Consumer = {
			$$typeof: o,
			_context: e
		}, e;
	}, e.createElement = function(e, t, n) {
		var r, i = {}, a = null;
		if (t != null) for (r in t.key !== void 0 && (a = "" + t.key), t) re.call(t, r) && r !== "key" && r !== "__self" && r !== "__source" && (i[r] = t[r]);
		var o = arguments.length - 2;
		if (o === 1) i.children = n;
		else if (1 < o) {
			for (var s = Array(o), c = 0; c < o; c++) s[c] = arguments[c + 2];
			i.children = s;
		}
		if (e && e.defaultProps) for (r in o = e.defaultProps, o) i[r] === void 0 && (i[r] = o[r]);
		return C(e, a, i);
	}, e.createRef = function() {
		return { current: null };
	}, e.forwardRef = function(e) {
		return {
			$$typeof: c,
			render: e
		};
	}, e.isValidElement = w, e.lazy = function(e) {
		return {
			$$typeof: d,
			_payload: {
				_status: -1,
				_result: e
			},
			_init: ce
		};
	}, e.memo = function(e, t) {
		return {
			$$typeof: u,
			type: e,
			compare: t === void 0 ? null : t
		};
	}, e.startTransition = O, e.unstable_useCacheRefresh = function() {
		return S.H.useCacheRefresh();
	}, e.use = function(e) {
		return S.H.use(e);
	}, e.useActionState = function(e, t, n) {
		return S.H.useActionState(e, t, n);
	}, e.useCallback = function(e, t) {
		return S.H.useCallback(e, t);
	}, e.useContext = function(e) {
		return S.H.useContext(e);
	}, e.useDebugValue = function() {}, e.useDeferredValue = function(e, t) {
		return S.H.useDeferredValue(e, t);
	}, e.useEffect = function(e, t) {
		return S.H.useEffect(e, t);
	}, e.useEffectEvent = function(e) {
		return S.H.useEffectEvent(e);
	}, e.useId = function() {
		return S.H.useId();
	}, e.useImperativeHandle = function(e, t, n) {
		return S.H.useImperativeHandle(e, t, n);
	}, e.useInsertionEffect = function(e, t) {
		return S.H.useInsertionEffect(e, t);
	}, e.useLayoutEffect = function(e, t) {
		return S.H.useLayoutEffect(e, t);
	}, e.useMemo = function(e, t) {
		return S.H.useMemo(e, t);
	}, e.useOptimistic = function(e, t) {
		return S.H.useOptimistic(e, t);
	}, e.useReducer = function(e, t, n) {
		return S.H.useReducer(e, t, n);
	}, e.useRef = function(e) {
		return S.H.useRef(e);
	}, e.useState = function(e) {
		return S.H.useState(e);
	}, e.useSyncExternalStore = function(e, t, n) {
		return S.H.useSyncExternalStore(e, t, n);
	}, e.useTransition = function() {
		return S.H.useTransition();
	}, e.version = "19.3.1";
})), n = /* @__PURE__ */ e(((e, n) => {
	n.exports = t();
})), r = n(), i = /* @__PURE__ */ new Set([
	"primary",
	"secondary",
	"ghost",
	"danger"
]), a = /* @__PURE__ */ new Set([
	"small",
	"medium",
	"large"
]), o = /* @__PURE__ */ new Set([
	"neutral",
	"info",
	"success",
	"warning",
	"danger"
]), s = {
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
function c(...e) {
	return e.filter(Boolean).join(" ");
}
function l({ name: e = "activity", size: t = 16, strokeWidth: n = 1.8, className: i = "", label: a }) {
	let o = s[e] || s.activity;
	return (0, r.createElement)("svg", {
		xmlns: "http://www.w3.org/2000/svg",
		width: t,
		height: t,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: n,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		className: c("ic-lucide-icon", i),
		role: a ? "img" : void 0,
		"aria-label": a,
		"aria-hidden": a ? void 0 : "true",
		focusable: "false"
	}, ...o.map(([e, t], n) => (0, r.createElement)(e, {
		...t,
		key: n
	})));
}
function u({ variant: e = "secondary", size: t = "medium", type: n = "button", className: o = "", children: s, ...l }) {
	let u = i.has(e) ? e : "secondary", d = a.has(t) ? t : "medium";
	return (0, r.createElement)("button", {
		...l,
		type: n,
		className: c("ic-ui-button", "ic-ui-button--" + u, "ic-ui-button--" + d, o)
	}, s);
}
function d({ tone: e = "neutral", children: t, className: n = "", ...i }) {
	let a = o.has(e) ? e : "neutral";
	return (0, r.createElement)("span", {
		...i,
		className: c("ic-ui-badge", "ic-ui-badge--" + a, n)
	}, t);
}
var f = {
	Open: "info",
	Published: "info",
	"In Progress": "info",
	"Waiting for Input": "warning",
	Closed: "success",
	Resolved: "success",
	Rejected: "danger",
	Blocked: "danger"
}, p = {
	Open: "circle-dot",
	"In Progress": "clock",
	"Waiting for Input": "clock",
	Closed: "circle-check"
};
function m({ status: e, className: t = "" }) {
	return (0, r.createElement)(d, {
		tone: f[e] || "neutral",
		className: t
	}, p[e] ? (0, r.createElement)(l, {
		name: p[e],
		size: 13
	}) : null, (0, r.createElement)("span", null, e));
}
function h({ title: e, description: t, actions: n, children: i, className: a = "" }) {
	let o = e || t || n;
	return (0, r.createElement)("section", { className: c("ic-ui-card", a) }, o ? (0, r.createElement)("header", { className: "ic-ui-card__header" }, (0, r.createElement)("div", { className: "ic-ui-card__heading" }, e ? (0, r.createElement)("h2", { className: "ic-ui-card__title" }, e) : null, t ? (0, r.createElement)("p", { className: "ic-ui-card__description" }, t) : null), n ? (0, r.createElement)("div", { className: "ic-ui-card__actions" }, n) : null) : null, (0, r.createElement)("div", { className: "ic-ui-card__content" }, i));
}
function g({ eyebrow: e, title: t, description: n, actions: i, className: a = "" }) {
	return (0, r.createElement)("header", { className: c("ic-ui-page-header", a) }, e ? (0, r.createElement)("p", { className: "ic-ui-page-header__eyebrow" }, e) : null, (0, r.createElement)("div", { className: "ic-ui-page-header__row" }, (0, r.createElement)("div", { className: "ic-ui-page-header__copy" }, (0, r.createElement)("h1", { className: "ic-ui-page-header__title" }, t), n ? (0, r.createElement)("p", { className: "ic-ui-page-header__description" }, n) : null), i ? (0, r.createElement)("div", { className: "ic-ui-page-header__actions" }, i) : null));
}
function _({ items: e = [], activeId: t = "", onSelect: n, label: i = "INTRACOM sections" }) {
	return (0, r.createElement)("nav", {
		className: "ic-ui-section-nav",
		"aria-label": i
	}, (0, r.createElement)("div", { className: "ic-ui-section-nav__list" }, e.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: "ghost",
		size: "medium",
		className: "ic-ui-section-nav__item",
		disabled: !!e.disabled,
		"aria-current": t === e.id ? "page" : void 0,
		onClick: () => n?.(e.id)
	}, e.label))));
}
function v({ title: e, description: t, action: n, className: i = "" }) {
	return (0, r.createElement)("section", {
		className: c("ic-ui-empty-state", i),
		"aria-live": "polite"
	}, (0, r.createElement)("div", {
		className: "ic-ui-empty-state__mark",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: "inbox",
		size: 20
	})), (0, r.createElement)("h2", { className: "ic-ui-empty-state__title" }, e), t ? (0, r.createElement)("p", { className: "ic-ui-empty-state__description" }, t) : null, n ? (0, r.createElement)("div", { className: "ic-ui-empty-state__action" }, n) : null);
}
function y({ label: e = "Loading…" }) {
	return (0, r.createElement)("div", {
		className: "ic-ui-loading",
		role: "status",
		"aria-live": "polite"
	}, (0, r.createElement)("span", {
		className: "ic-ui-loading__spinner",
		"aria-hidden": "true"
	}), (0, r.createElement)("span", null, e));
}
function b({ title: e = "Something went wrong", description: t = "The requested information could not be loaded.", onRetry: n, retryLabel: i = "Retry" }) {
	return (0, r.createElement)("section", {
		className: "ic-ui-error",
		role: "alert"
	}, (0, r.createElement)("h2", { className: "ic-ui-error__title" }, e), (0, r.createElement)("p", { className: "ic-ui-error__description" }, t), n ? (0, r.createElement)("div", { className: "ic-ui-error__action" }, (0, r.createElement)(u, {
		variant: "secondary",
		onClick: n
	}, i)) : null);
}
function x({ id: e, label: t, hint: n, error: i, children: a, className: o = "" }) {
	return (0, r.createElement)("div", { className: c("ic-ui-field", o) }, (0, r.createElement)("label", {
		className: "ic-ui-field__label",
		htmlFor: e
	}, t), a, n ? (0, r.createElement)("p", { className: "ic-ui-field__hint" }, n) : null, i ? (0, r.createElement)("p", {
		className: "ic-ui-field__error",
		role: "alert"
	}, i) : null);
}
// frontend/apps/Intracom/contracts.js
var ee = Object.freeze([
	"Topic",
	"Issue",
	"Request",
	"Decision"
]), te = Object.freeze([
	"Low",
	"Normal",
	"High"
]), ne = Object.freeze([
	"Open",
	"In Progress",
	"Waiting for Input",
	"Closed"
]), S = Object.freeze([
	"Resolved",
	"Decision Recorded",
	"Discussion Completed",
	"Duplicate",
	"Withdrawn"
]), re = Object.freeze(S.slice(0, 3)), C = Object.freeze([
	"Management",
	"Sales & Marketing",
	"Engineering & Technical Services",
	"IT",
	"HR & Administration",
	"Finance & Accounting",
	"Procurement & Logistics"
]), ie = "HR & Administration", w = Object.freeze([
	{
		id: "demo-1",
		name: "Demo Sales",
		department: C[1],
		company: "Watchdog Automation Sales & Services",
		office: "Cebu"
	},
	{
		id: "demo-2",
		name: "Demo Engineer",
		department: C[2],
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
		department: ie,
		company: "Watchdog Automation OPC",
		office: "Cebu"
	}
]), ae = (e = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
}).format(new Date(e)), T = (e) => String(e ?? "").trim(), E = (e, t) => {
	if (!e) throw Error(t);
}, D = (e) => w.find((t) => t.id === e), oe = (e) => !e || /^\d{4}-\d{2}-\d{2}$/.test(e) && !Number.isNaN(Date.parse(e)) && new Date(e).toISOString().slice(0, 10) === e, se = (e) => new Date(e).toISOString(), ce = (e) => e.department !== ie, le = (e, t) => ce(e) === ce(t), O = (e, t, n, r, i = "") => ({
	id: e.id + ":" + (e.history.length + 1),
	kind: t,
	actor: n,
	at: r,
	detail: i
});
function ue(e, t, n, r, i, a = {}) {
	return {
		...e,
		...a,
		readBy: [n],
		lastActivity: r,
		history: [...e.history, O(e, t, n, r, i)]
	};
}
function de(e, { id: t, actor: n, now: r = /* @__PURE__ */ new Date() } = {}) {
	let i = se(r);
	return E(t && D(n), "Select a synthetic author."), E(C.includes(e.department), "Choose an owning workspace."), E(ee.includes(e.type), "Choose a thread type."), E(T(e.title) && T(e.body), "Title and description are required."), E(te.includes(e.priority || "Normal"), "Choose a priority."), E(!e.owner || D(e.owner), "Choose a synthetic owner."), E(oe(e.targetDate), "Enter a valid target date."), ue({
		id: t,
		reference: "IC-" + t,
		department: e.department,
		publicationDepartment: e.department,
		type: e.type,
		title: T(e.title),
		body: T(e.body),
		priority: e.priority || "Normal",
		tags: T(e.tags).split(",").map(T).filter(Boolean),
		related: T(e.related),
		attachment: T(e.attachment),
		mentions: [...new Set((Array.isArray(e.mentions) ? e.mentions : [e.mentions]).filter((e) => D(e)))],
		revisions: [],
		status: "Open",
		author: n,
		owner: e.owner || "",
		targetDate: e.targetDate || "",
		nextAction: T(e.nextAction),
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
function fe(e, t, n, r = /* @__PURE__ */ new Date()) {
	E(e.status !== "Closed", "Closed threads are read-only."), E(D(n) && T(t.body), "Reply text is required."), E(!t.quote || e.replies.some((e) => e.id === t.quote && !e.hidden), "Choose an existing visible reply.");
	let i = se(r), a = {
		id: e.id + ":reply:" + (e.replies.length + 1),
		author: n,
		body: T(t.body),
		quote: t.quote || "",
		at: i,
		hidden: !1,
		attachment: T(t.attachment),
		mentions: [...new Set((Array.isArray(t.mentions) ? t.mentions : [t.mentions]).filter((e) => D(e)))],
		publicationDepartment: e.department
	};
	return ue(e, "Reply", n, i, a.id, { replies: [...e.replies, a] });
}
function pe(e, t, { actor: n, now: r = /* @__PURE__ */ new Date(), threads: i = [] } = {}) {
	E(D(n), "Select a synthetic actor.");
	let a = se(r);
	if (t.action === "pin") return ue(e, e.pinned ? "Unpinned" : "Pinned", n, a, "Demo workspace pin changed.", { pinned: !e.pinned });
	if (t.action === "request-reopen") return E(e.status === "Closed" && T(t.reason), "A closed thread and reopening reason are required."), ue(e, "Reopening requested", n, a, T(t.reason));
	if (t.action === "reopen") return E(e.status === "Closed", "Only closed threads can reopen."), E(T(t.reason), "A reopening reason is required."), E(!t.owner || D(t.owner), "Choose a synthetic owner."), E(oe(t.targetDate), "Enter a valid target date."), ue(e, "Reopened", n, a, T(t.reason), {
		status: "Open",
		owner: t.owner ?? e.owner,
		targetDate: t.targetDate ?? e.targetDate,
		waitingOn: "",
		waitingFor: "",
		waitingSince: ""
	});
	if (E(e.status !== "Closed", "Closed threads are read-only."), t.action === "request-close") return E(S.includes(t.outcome) && T(t.summary), "Choose a proposed outcome and summary."), ue(e, "Closure requested", n, a, t.outcome + ": " + T(t.summary));
	if (t.action === "edit") return E(T(t.body), "Description is required."), ue(e, "Edited", n, a, "Description revised.", {
		body: T(t.body),
		revisions: [...e.revisions, {
			body: e.body,
			actor: n,
			at: a
		}]
	});
	if (t.action === "hide-reply") return E(T(t.reason) && e.replies.some((e) => e.id === t.reply && !e.hidden), "Choose a visible reply and enter a moderation reason."), ue(e, "Reply hidden", n, a, T(t.reason), { replies: e.replies.map((e) => e.id === t.reply ? {
		...e,
		hidden: !0,
		hiddenBy: n,
		hiddenAt: a,
		hiddenReason: T(t.reason)
	} : e) });
	if (t.action === "close") {
		E(S.includes(t.outcome) && T(t.summary), "Choose an outcome and enter a resolution summary."), t.outcome === "Duplicate" && E(i.some((n) => n.id === t.duplicate && n.id !== e.id && le(e, n)), "Choose a different canonical thread in the same audience.");
		let r = re.includes(t.outcome), o = r ? t.credited || e.owner : "";
		E(!r || D(o), "Choose the employee credited with the outcome."), E(!r || o === e.owner || T(t.overrideReason), "Explain the attribution override.");
		let s = {
			id: e.id + ":closure:" + (e.resolutions.length + 1),
			outcome: t.outcome,
			summary: T(t.summary),
			duplicate: t.outcome === "Duplicate" ? t.duplicate : "",
			credited: o,
			overrideReason: T(t.overrideReason),
			closer: n,
			at: a
		};
		return ue(e, "Closed", n, a, s.summary, {
			status: "Closed",
			resolutions: [...e.resolutions, s]
		});
	}
	if (t.action === "transfer") return E(C.includes(t.department) && le(e, { department: t.department }), "Choose a destination in the same demo audience."), E(!t.owner || D(t.owner)?.department === t.department, "Choose a destination owner or leave unassigned."), ue(e, "Transferred", n, a, e.department + " → " + t.department, {
		department: t.department,
		owner: t.owner || "",
		status: "Open",
		waitingOn: "",
		waitingFor: "",
		waitingSince: "",
		followers: [...new Set([...e.followers, t.owner].filter(Boolean))]
	});
	E(t.action === "update", "Choose a workflow action.");
	let o = t.status ?? e.status, s = t.owner ?? e.owner, c = t.priority ?? e.priority;
	E(te.includes(c), "Choose a priority."), E(ne.slice(0, 3).includes(o), "Choose an active status."), E(!s || D(s), "Choose a synthetic owner."), E(o !== "In Progress" || e.type !== "Issue" || s, "Assign an owner before starting an issue."), E(oe(t.targetDate), "Enter a valid target date.");
	let l = T(t.waitingOn ?? e.waitingOn), u = T(t.waitingFor ?? e.waitingFor);
	return E(o !== "Waiting for Input" || l && u, "Waiting for Input requires a person/team and input description."), ue(e, "Updated", n, a, o, {
		status: o,
		owner: s,
		priority: c,
		targetDate: t.targetDate ?? e.targetDate,
		nextAction: T(t.nextAction ?? e.nextAction),
		waitingOn: o === "Waiting for Input" ? l : "",
		waitingFor: o === "Waiting for Input" ? u : "",
		waitingSince: o === "Waiting for Input" ? e.waitingSince || a : "",
		followers: [...new Set([...e.followers, s].filter(Boolean))]
	});
}
function me(e, t = {}) {
	let n = T(t.query).toLowerCase();
	return e.filter((e) => {
		if (t.groupOnly && !ce(e)) return !1;
		for (let n of [
			"department",
			"type",
			"priority",
			"status",
			"owner"
		]) if (t[n] && e[n] !== t[n]) return !1;
		if (t.start && ae(e.createdAt) < t.start || t.end && ae(e.createdAt) > t.end) return !1;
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
function k(e, t = /* @__PURE__ */ new Date()) {
	return {
		asOf: se(t),
		rows: structuredClone(e.filter(ce))
	};
}
function he(e, { department: t = "", owner: n = "" } = {}) {
	let r = e.rows.filter((e) => (!t || e.department === t) && (!n || e.owner === n)), i = ae(e.asOf), a = (e) => e.targetDate ? e.targetDate < i ? 2 : +(e.targetDate === i) : 0, o = (e) => e.resolutions.at(-1)?.at || e.lastActivity;
	function s(e, t, n) {
		return e === "Closed" ? o(n).localeCompare(o(t)) || t.id.localeCompare(n.id) : e === "Open" ? Number(n.priority === "High") - Number(t.priority === "High") || Number(!n.owner) - Number(!t.owner) || n.createdAt.localeCompare(t.createdAt) || t.id.localeCompare(n.id) : e === "Waiting for Input" ? t.waitingSince.localeCompare(n.waitingSince) || t.id.localeCompare(n.id) : a(n) - a(t) || n.lastActivity.localeCompare(t.lastActivity) || t.id.localeCompare(n.id);
	}
	return Object.fromEntries(ne.map((e) => [e, r.filter((t) => t.status === e).sort((t, n) => s(e, t, n))]));
}
function ge(e, { start: t = "", end: n = "", department: r = "", company: i = "", office: a = "" } = {}) {
	let o = /* @__PURE__ */ new Map(), s = /* @__PURE__ */ new Set();
	function c(e, c, l, u, d) {
		let f = D(c), p = ae(l);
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
	for (let t of e.filter(ce)) {
		c(t.id, t.author, t.createdAt, t.publicationDepartment, "threads");
		for (let e of t.replies.filter((e) => !e.hidden)) c(e.id, e.author, e.at, e.publicationDepartment, "replies");
	}
	return [...o.values()].sort((e, t) => t.total - e.total || e.name.localeCompare(t.name) || e.id.localeCompare(t.id));
}
function _e(e, t, { finalizedThreadIds: n = [] } = {}) {
	let r = t + "-01", i = /* @__PURE__ */ new Date(r + "T00:00:00Z");
	i.setUTCMonth(i.getUTCMonth() + 1), i.setUTCDate(0);
	let a = i.toISOString().slice(0, 10), o = ge(e, {
		start: r,
		end: a
	}).map((e) => ({
		...e,
		closures: 0,
		points: e.total,
		evidence: []
	}));
	for (let r of e.filter(ce)) {
		if (n.includes(r.id) || r.history.filter((e) => ae(e.at) <= a).filter((e) => ["Closed", "Reopened"].includes(e.kind)).at(-1)?.kind !== "Closed") continue;
		let e = r.resolutions.filter((e) => ae(e.at) <= a).at(-1);
		if (!e || ae(e.at).slice(0, 7) !== t || !re.includes(e.outcome)) continue;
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
var A = "demo-2";
function j(e = /* @__PURE__ */ new Date()) {
	let t = ae(e), n = /* @__PURE__ */ new Date(t + "T00:00:00+08:00"), r = (e, r, i, a, o, s, c = "", l = "Normal") => de({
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
	}), i = (e, t) => pe(e, t, {
		actor: A,
		now: n
	}), a = (e, t) => {
		let a = r(e, C[2], "Issue", t, "Synthetic demonstration only.", A, A);
		for (let e = 1; e <= 3; e++) a = fe(a, { body: "Demo progress update " + e }, A, n);
		return i(a, {
			action: "close",
			outcome: "Resolved",
			summary: "Sample outcome recorded.",
			credited: A
		});
	};
	return [
		r("0001", C[1], "Issue", "Site survey information missing", "Sample request for site photos.", "demo-1", "", "High"),
		i(r("0002", C[2], "Issue", "Prepare installation plan", "Synthetic installation discussion.", "demo-1", A), {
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
		r("0006", ie, "Topic", "Fictional HR sample", "No real employee information.", "demo-4", "demo-4")
	];
}
// frontend/apps/Intracom/notifications.js
function M(e, t, n, { previous: r = null, preferences: i = {} } = {}) {
	let a = /* @__PURE__ */ new Set(), o = (e) => {
		e && e !== n && w.some((t) => t.id === e) && a.add(e);
	}, s = () => w.filter((t) => t.department === e.department).forEach((e) => o(e.id));
	if (t === "Published" && (s(), o(e.owner), e.mentions.forEach(o)), t === "Reply") {
		let t = e.replies.at(-1);
		t?.mentions.forEach(o), t?.quote && o(e.replies.find((e) => e.id === t.quote)?.author);
	}
	return (t === "Transferred" || r && r.owner !== e.owner) && (o(e.owner), o(r?.owner), s()), ["Closed", "Reopened"].includes(t) && (o(e.author), o(e.owner)), ["Closure requested", "Reopening requested"].includes(t) && s(), t !== "Published" && e.followers.filter((t) => !e.muted.includes(t) && !i[t]?.mute).forEach(o), [...a].sort();
}
// frontend/apps/Intracom/storage.js
var ve = new Set(w.map((e) => e.id));
function N(e) {
	return typeof e == "object" && !!e && !Array.isArray(e);
}
function ye(e, t = "") {
	return typeof e == "string" ? e : t;
}
function P(e) {
	return Array.isArray(e) ? e.filter((e) => typeof e == "string") : [];
}
function F(e) {
	return P(e).filter((e) => ve.has(e));
}
function I(e) {
	return typeof e == "string" && Number.isFinite(Date.parse(e));
}
function be(e) {
	return e === "" || typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) && Number.isFinite(Date.parse(e + "T00:00:00Z"));
}
function xe(e, t, n) {
	return !N(e) || typeof e.body != "string" ? null : {
		...e,
		actor: ve.has(e.actor) ? e.actor : t,
		at: I(e.at) ? e.at : n
	};
}
function Se(e, t, n, r) {
	return !N(e) || typeof e.id != "string" || typeof e.body != "string" ? null : {
		...e,
		author: ve.has(e.author) ? e.author : t,
		quote: ye(e.quote),
		at: I(e.at) ? e.at : r,
		hidden: e.hidden === !0,
		attachment: ye(e.attachment),
		mentions: F(e.mentions),
		publicationDepartment: C.includes(e.publicationDepartment) ? e.publicationDepartment : n
	};
}
function Ce(e, t, n, r, i) {
	return N(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":legacy:" + (i + 1),
		kind: ye(e.kind, "Updated"),
		actor: ve.has(e.actor) ? e.actor : t,
		at: I(e.at) ? e.at : n,
		detail: ye(e.detail)
	} : null;
}
function we(e, t, n, r, i) {
	return N(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":resolution:" + (i + 1),
		outcome: S.includes(e.outcome) ? e.outcome : "Discussion Completed",
		summary: ye(e.summary),
		duplicate: ye(e.duplicate),
		credited: ve.has(e.credited) ? e.credited : "",
		overrideReason: ye(e.overrideReason),
		closer: ve.has(e.closer) ? e.closer : t,
		at: I(e.at) ? e.at : n
	} : null;
}
function Te(e, t) {
	if (!N(e)) return null;
	let n = C.includes(e.department) ? e.department : null, r = ve.has(e.author) ? e.author : null;
	if (typeof e.id != "string" || !e.id || typeof e.reference != "string" || !e.reference || !n || !ee.includes(e.type) || !r || typeof e.title != "string" || !e.title.trim() || typeof e.body != "string" || !e.body.trim()) return null;
	let i = I(e.createdAt) ? e.createdAt : t, a = I(e.lastActivity) ? e.lastActivity : i, o = ve.has(e.owner) ? e.owner : "";
	return {
		...e,
		publicationDepartment: C.includes(e.publicationDepartment) ? e.publicationDepartment : n,
		priority: te.includes(e.priority) ? e.priority : "Normal",
		tags: P(e.tags),
		related: ye(e.related),
		attachment: ye(e.attachment),
		mentions: F(e.mentions),
		revisions: Array.isArray(e.revisions) ? e.revisions.map((e) => xe(e, r, a)).filter(Boolean) : [],
		status: ne.includes(e.status) ? e.status : "Open",
		author: r,
		owner: o,
		targetDate: be(e.targetDate) ? e.targetDate : "",
		nextAction: ye(e.nextAction),
		waitingOn: ye(e.waitingOn),
		waitingFor: ye(e.waitingFor),
		waitingSince: I(e.waitingSince) ? e.waitingSince : "",
		createdAt: i,
		lastActivity: a,
		replies: Array.isArray(e.replies) ? e.replies.map((e) => Se(e, r, n, a)).filter(Boolean) : [],
		history: Array.isArray(e.history) ? e.history.map((t, n) => Ce(t, r, a, e.id, n)).filter(Boolean) : [],
		resolutions: Array.isArray(e.resolutions) ? e.resolutions.map((t, n) => we(t, r, a, e.id, n)).filter(Boolean) : [],
		followers: F(e.followers).length ? F(e.followers) : [...new Set([r, o].filter(Boolean))],
		muted: F(e.muted),
		readBy: F(e.readBy),
		pinned: e.pinned === !0
	};
}
function Ee(e, t = /* @__PURE__ */ new Date()) {
	if (!N(e) || e.version !== 1 || !Array.isArray(e.threads) || !Array.isArray(e.notifications)) return null;
	let n = t.toISOString(), r = e.threads.map((e) => Te(e, n)).filter(Boolean);
	if (e.threads.length > 0 && r.length === 0) return null;
	let i = e.notifications.filter(N), a = r.reduce((e, t) => {
		let n = Number.parseInt(t.id, 10);
		return Number.isSafeInteger(n) ? Math.max(e, n) : e;
	}, 0), o = Number.isSafeInteger(e.nextId) && e.nextId >= 7 ? e.nextId : 7;
	return {
		...e,
		version: 1,
		threads: r,
		notifications: i,
		nextId: Math.max(o, a + 1, 7),
		drafts: N(e.drafts) ? e.drafts : {},
		preferences: N(e.preferences) ? e.preferences : {}
	};
}
function De(e, t) {
	let n = t ? "intracom-demo:v1:" + t : "";
	return {
		load() {
			if (!n) return null;
			try {
				return Ee(JSON.parse(e.getItem(n)));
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
function Oe(e, t) {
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
function ke(e, t = /* @__PURE__ */ new Date()) {
	return e.status !== "Waiting for Input" || !e.waitingSince ? 0 : Math.max(0, Math.round((Date.parse(ae(t)) - Date.parse(ae(e.waitingSince))) / 864e5));
}
function Ae(e, t = /* @__PURE__ */ new Date()) {
	if (e.status === "Closed" || !e.targetDate) return "";
	let n = ae(t);
	return e.targetDate < n ? "Overdue" : e.targetDate === n ? "Due today" : "";
}
function je(e, t) {
	if (!t.start || !t.end || t.start > t.end) return [];
	let n = /* @__PURE__ */ new Date(t.start + "T00:00:00Z");
	if (!Number.isFinite(n.getTime()) || !Number.isFinite(Date.parse(t.end))) return [];
	n.setUTCDate(n.getUTCDate() - (n.getUTCDay() + 6) % 7);
	let r = [];
	for (; n.toISOString().slice(0, 10) <= t.end;) {
		let i = n.toISOString().slice(0, 10);
		n.setUTCDate(n.getUTCDate() + 6);
		let a = n.toISOString().slice(0, 10), o = ge(e, {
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
function Me(e) {
	return {
		pinned: e.filter((e) => e.pinned),
		active: e.filter((e) => !e.pinned && e.status !== "Closed"),
		closed: e.filter((e) => !e.pinned && e.status === "Closed")
	};
}
// frontend/apps/Intracom/ui/DemoPortal.js
var Ne = [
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
], Pe = {
	feed: "Follow discussions, find open work and keep cross-team actions moving.",
	toolbox: "Review the daily workload and agree on the next actions.",
	departments: "Browse pinned, active and closed discussions by workspace.",
	new: "Start a discussion and make the requested outcome clear.",
	notifications: "Review mentions, assignments and discussion activity.",
	reports: "Understand participation across group-visible workspaces.",
	admin: "Review the prototype directory and workspace configuration.",
	detail: "Read the discussion, review its history and update the next action."
};
function L(e) {
	let t = ae(), n = /* @__PURE__ */ new Date(t + "T00:00:00Z");
	return n.setUTCDate(n.getUTCDate() - e + 1), {
		start: n.toISOString().slice(0, 10),
		end: t
	};
}
function Fe(e) {
	return w.find((t) => t.id === e)?.name || "Unassigned";
}
function Ie(e) {
	return e ? ae(e) : "—";
}
function Le(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function Re(e, t) {
	return (0, r.createElement)("span", { className: "ic-card-heading" }, (0, r.createElement)(l, {
		name: e,
		size: 17
	}), (0, r.createElement)("span", null, t));
}
function ze(e) {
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
function Be(e, t) {
	let n = e.revisions.findIndex((e) => e.actor === t.actor && e.at === t.at);
	return e.revisions[n + 1]?.body || e.body;
}
function Ve(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function He({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = Ve(n[2]);
			if (e) return (0, r.createElement)("a", {
				key: t,
				href: e,
				target: "_blank",
				rel: "noopener noreferrer"
			}, n[1]);
		}
		return e;
	});
	return (0, r.createElement)("span", { className: "ic-rich-text ic-formatted" }, ...t);
}
function Ue({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
	return (0, r.createElement)(x, {
		id: e,
		label: n,
		hint: s
	}, (0, r.createElement)("input", {
		id: e,
		name: t,
		type: a,
		...l ? {
			value: i ?? "",
			onChange: l
		} : { defaultValue: i ?? "" },
		required: o,
		placeholder: c
	}));
}
function R({ id: e, name: t, label: n, value: i = "", required: a = !1, hint: o = "", rows: s = 4, placeholder: c = "", onChange: l }) {
	return (0, r.createElement)(x, {
		id: e,
		label: n,
		hint: o
	}, (0, r.createElement)("textarea", {
		id: e,
		name: t,
		...l ? {
			value: i ?? "",
			onChange: l
		} : { defaultValue: i ?? "" },
		required: a,
		rows: s,
		placeholder: c
	}));
}
function z({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", hint: s = "", onChange: c }) {
	return (0, r.createElement)(x, {
		id: e,
		label: n,
		hint: s
	}, (0, r.createElement)("select", {
		id: e,
		name: t,
		...c ? {
			value: a ?? "",
			onChange: c
		} : { defaultValue: a ?? "" }
	}, o ? (0, r.createElement)("option", { value: "" }, o) : null, i.map((e) => {
		let t = typeof e == "string" ? e : e.id, n = typeof e == "string" ? e : e.name;
		return (0, r.createElement)("option", {
			key: t,
			value: t
		}, n);
	})));
}
function We({ children: e, className: t = "" }) {
	return (0, r.createElement)("div", { className: ["ic-field-grid", t].filter(Boolean).join(" ") }, e);
}
function Ge({ formKey: e, title: t, description: n, submitLabel: i, submitIcon: a = "", onSubmit: o, error: s, children: c, actions: d, className: f = "", onChange: p }) {
	return (0, r.createElement)(h, {
		title: t,
		description: n,
		actions: d,
		className: f
	}, (0, r.createElement)("form", {
		className: "ic-form",
		"data-ic-form": e,
		onSubmit: o,
		onChange: p
	}, c, s ? (0, r.createElement)("p", {
		className: "ic-form-error",
		role: "alert"
	}, s) : null, i ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
		type: "submit",
		variant: "primary"
	}, a ? (0, r.createElement)(l, {
		name: a,
		size: 16
	}) : null, i)) : null));
}
function Ke({ tags: e = [] }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-tag-list" }, e.map((e) => (0, r.createElement)(d, {
		key: e,
		tone: "neutral"
	}, e))) : null;
}
function B({ thread: e, actor: t, query: n = "", onOpen: i, asOf: a = /* @__PURE__ */ new Date() }) {
	let o = Ae(e, a), s = Oe(e, n), c = Fe(e.owner);
	return (0, r.createElement)("article", { className: "ic-thread ic-thread-card" }, (0, r.createElement)("div", { className: "ic-thread-card__main" }, (0, r.createElement)("div", { className: "ic-thread-card__eyebrow" }, (0, r.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority), e.pinned ? (0, r.createElement)(d, { tone: "info" }, "Pinned") : null, e.readBy.includes(t) ? null : (0, r.createElement)(d, { tone: "info" }, "Unread")), (0, r.createElement)(u, {
		variant: "ghost",
		className: "ic-thread-card__title",
		"aria-label": e.reference + " · " + e.title,
		onClick: () => i(e.id)
	}, e.title), (0, r.createElement)("p", { className: "ic-thread-card__meta" }, e.department + " · " + e.type), e.body ? (0, r.createElement)("p", { className: "ic-thread-card__summary" }, e.body) : null, s.length ? (0, r.createElement)("div", { className: "ic-search-excerpts" }, s.slice(0, 2).map((t, n) => (0, r.createElement)("button", {
		key: t.label + n,
		type: "button",
		className: "ic-search-excerpt",
		"aria-label": "Open matching " + t.label.toLowerCase(),
		onClick: () => i(e.id, t.target || "")
	}, (0, r.createElement)("strong", null, t.label + ": "), t.excerpt))) : null, (0, r.createElement)(Ke, { tags: e.tags })), (0, r.createElement)("div", { className: "ic-thread-card__side" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, c)), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Ie(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", { className: o ? "ic-due-label" : "" }, (e.targetDate || "—") + (o ? " · " + o : ""))), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, "Next: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + (e.waitingOn || "—") + " · " + (e.waitingFor || "Input needed") + " · " + ke(e, a) + " day(s)") : null, e.status === "Closed" && e.resolutions.at(-1) ? (0, r.createElement)("p", { className: "ic-thread-card__resolution" }, e.resolutions.at(-1).outcome + " · " + e.resolutions.at(-1).summary) : null));
}
function qe({ threads: e, actor: t, query: n, onOpen: i, asOf: a }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, r.createElement)(B, {
		key: e.id,
		thread: e,
		actor: t,
		query: n,
		onOpen: i,
		asOf: a
	}))) : (0, r.createElement)(v, {
		title: "No matching discussions",
		description: "Try another view or adjust the search and filters."
	});
}
function Je({ label: e, value: t, tone: n = "neutral", onClick: i }) {
	return (0, r.createElement)("button", {
		type: "button",
		className: "ic-metric-card",
		"aria-label": e + " · " + String(t),
		onClick: i
	}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, String(t)), (0, r.createElement)(d, { tone: n }, "View list"));
}
function Ye({ columns: e, rows: t, emptyLabel: n = "No activity in this period." }) {
	return t.length ? (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", {
		key: e.key,
		scope: "col"
	}, e.label)))), (0, r.createElement)("tbody", null, t.map((t) => (0, r.createElement)("tr", { key: t.id || t.week || t.name }, e.map((e) => (0, r.createElement)("td", { key: e.key }, e.render ? e.render(t) : t[e.key]))))))) : (0, r.createElement)("p", { className: "ic-muted-copy" }, n);
}
function Xe({ accountId: e = "" }) {
	let [t] = (0, r.useState)(() => {
		let t;
		try {
			t = globalThis.localStorage;
		} catch {
			t = null;
		}
		let n = De(t, e), r = n.load(), i = r?.threads || j();
		return {
			storage: n,
			saved: r,
			threads: i,
			snapshot: k(i)
		};
	}), [n, i] = (0, r.useState)(t.threads), [a, o] = (0, r.useState)(t.saved?.notifications || []), [s, c] = (0, r.useState)(t.saved?.nextId || 7), [f, p] = (0, r.useState)(t.saved?.drafts || {}), [y, b] = (0, r.useState)(t.saved?.preferences || {}), [x, re] = (0, r.useState)(A), [T, E] = (0, r.useState)("feed"), [D, oe] = (0, r.useState)("All Departments"), [se, ce] = (0, r.useState)(""), [le, O] = (0, r.useState)(""), [ue, ve] = (0, r.useState)(""), [N, ye] = (0, r.useState)({ sort: "latest" }), [P, F] = (0, r.useState)(t.saved?.drafts?.["demo-2"] || {}), [I, be] = (0, r.useState)(""), [xe, Se] = (0, r.useState)(""), [Ce, we] = (0, r.useState)({}), [Te, Ee] = (0, r.useState)("Open"), [Oe, ke] = (0, r.useState)(!1), [Ae, Ve] = (0, r.useState)(!1), [B, Xe] = (0, r.useState)(() => L(30)), [Ze, Qe] = (0, r.useState)("Participation"), [$e, et] = (0, r.useState)(ae().slice(0, 7)), [tt, nt] = (0, r.useState)(!1), [rt, it] = (0, r.useState)({}), [at, ot] = (0, r.useState)({}), [st, ct] = (0, r.useState)("");
	(0, r.useEffect)(() => {
		t.storage.save({
			threads: n,
			notifications: a,
			nextId: s,
			drafts: f,
			preferences: y
		});
	}, [
		t.storage,
		n,
		a,
		s,
		f,
		y
	]), (0, r.useEffect)(() => {
		if (T !== "detail" || !ue) return;
		let e = Array.from(document.querySelectorAll("[data-ic-target]")).find((e) => e.dataset.icTarget === ue);
		e && (e.focus(), e.scrollIntoView({ block: "nearest" })), ve("");
	}, [
		T,
		se,
		ue
	]);
	let lt = w.find((e) => e.id === x) || w[0], ut = n.find((e) => e.id === se), dt = a.filter((e) => e.recipient === x), ft = dt.filter((e) => !e.read).length, pt = (0, r.useMemo)(() => me(n.filter((e) => D === "My Department" ? e.department === lt.department : D === "Assigned to Me" ? e.owner === x : D === "Following" ? e.followers.includes(x) : D === "Closed" ? e.status === "Closed" : e.department !== ie), N), [
		n,
		D,
		lt.department,
		x,
		N
	]), mt = (0, r.useMemo)(() => ge(n, B), [n, B]), ht = (0, r.useMemo)(() => _e(n, $e), [n, $e]), gt = Ne.find((e) => e.id === T) || Ne[0];
	function V(e, t = "") {
		let r = n.find((t) => t.id === e);
		r && (ce(e), O(r.department), i((t) => t.map((t) => t.id === e ? {
			...t,
			readBy: [.../* @__PURE__ */ new Set([...t.readBy || [], x])]
		} : t)), ve(t), ct(""), E("detail"), Ve(!1));
	}
	function _t(e, t, n = null) {
		let r = e.history.at(-1)?.kind || t, i = M(e, r, x, {
			previous: n,
			preferences: y
		});
		o((t) => [...i.map((n, i) => ({
			id: t.length + i + 1,
			recipient: n,
			thread: e.id,
			target: r === "Reply" ? e.replies.at(-1)?.id : e.history.at(-1)?.id,
			text: r + " · " + e.title,
			read: !1
		})), ...t]);
	}
	function vt(e, t) {
		let r = n.find((t) => t.id === e.id);
		i((t) => t.map((t) => t.id === e.id ? e : t)), _t(e, t, r);
	}
	function yt(e) {
		e === "new" && T !== "new" && F(f[x] || P), E(e), Ve(!1), it({});
	}
	function bt(e, r = "") {
		if (e === "page") yt(r);
		else if (e === "feed") oe(r), ye({ sort: "latest" }), E("feed");
		else if (e === "thread") V(r);
		else if (e === "target") {
			let [e, t] = JSON.parse(r);
			V(e, t);
		} else if (e === "pin" && ut) vt(pe(ut, { action: "pin" }, {
			actor: x,
			threads: n
		}), "pin");
		else if (e === "department") Se(r), E("departments");
		else if (e === "department-new") {
			let e = {
				...P,
				department: r
			};
			F(e), p((t) => ({
				...t,
				[x]: e
			})), E("new");
		} else if (e === "queue") Ee(r);
		else if (e === "live") ke((e) => !e);
		else if (e === "meeting") Ve((e) => !e);
		else if (e === "report-tab") Qe(r);
		else if (e === "report-all") nt((e) => !e);
		else if (e === "draft") {
			let e = t.storage.save({
				threads: n,
				notifications: a,
				nextId: s,
				drafts: f,
				preferences: y
			});
			be(e ? "Draft saved in this browser." : "Draft retained in this demo session.");
		} else if (e === "range") Xe((e) => ({
			...e,
			...L(Number(r))
		}));
		else if (e === "notice") {
			let e = dt.find((e) => String(e.id) === r);
			e && (o((t) => t.map((t) => t.id === e.id ? {
				...t,
				read: !0
			} : t)), V(e.thread, e.target));
		} else if (e === "read-all") o((e) => e.map((e) => e.recipient === x ? {
			...e,
			read: !0
		} : e));
		else if ((e === "follow" || e === "mute") && ut) {
			let t = e === "follow" ? "followers" : "muted";
			i((e) => e.map((e) => {
				if (e.id !== ut.id) return e;
				let n = e[t] || [];
				return {
					...e,
					[t]: n.includes(x) ? n.filter((e) => e !== x) : [...n, x]
				};
			}));
		}
	}
	function xt(e) {
		let t = Object.fromEntries(new FormData(e.currentTarget).entries());
		F(t), p((e) => ({
			...e,
			[x]: t
		}));
	}
	function St(e, t, n, r) {
		let i = t + ":" + e;
		ot((e) => ({
			...e,
			[i]: {
				...e[i] || {},
				[n]: r
			}
		})), ct("");
	}
	function Ct(e) {
		let t = e.target.value;
		re(t), F(f[t] || {}), be(""), E("feed"), ye({ sort: "latest" }), it({});
	}
	function wt(e, t) {
		t.preventDefault();
		let r = Object.fromEntries(new FormData(t.currentTarget).entries());
		it((t) => ({
			...t,
			[e]: ""
		}));
		try {
			if (e === "filter") ye(r);
			else if (e === "toolbox") we(r);
			else if (e === "report") {
				if (r.start && r.end && r.start > r.end) throw Error("Start must be on or before end.");
				Xe(r);
			} else if (e === "month") {
				if (!/^\d{4}-\d{2}$/.test(r.month)) throw Error("Choose a month.");
				et(r.month);
			} else if (e === "preferences") b((e) => ({
				...e,
				[x]: {
					mute: !!r.mute,
					digest: !!r.digest
				}
			}));
			else if (e === "create") {
				if (F(r), p((e) => ({
					...e,
					[x]: r
				})), r.related && !n.some((e) => e.id === r.related && e.department === "HR & Administration" == (r.department === "HR & Administration"))) throw Error("Choose a related thread in the same demo audience.");
				let e = de(r, {
					id: String(s).padStart(4, "0"),
					actor: x
				});
				c((e) => e + 1), i((t) => [...t, e]), _t(e, "Published"), F({}), p((e) => {
					let t = { ...e };
					return delete t[x], t;
				}), be(""), ce(e.id), E("detail");
			} else if (e === "reply") {
				if (!ut) throw Error("Open a discussion before posting a reply.");
				vt(fe(ut, r, x), "Reply"), ot((e) => {
					let t = { ...e };
					return delete t[x + ":" + ut.id], t;
				}), ct("Reply posted in this synthetic demo session.");
			} else {
				if (!ut) throw Error("Open a discussion before updating it.");
				vt(pe(ut, {
					...r,
					action: e
				}, {
					actor: x,
					threads: n
				}), e);
			}
			it((t) => ({
				...t,
				[e]: ""
			}));
		} catch (t) {
			it((n) => ({
				...n,
				[e]: t?.message || "The action could not be completed."
			}));
		}
	}
	function Tt(e, t = "", n = /* @__PURE__ */ new Date()) {
		return (0, r.createElement)(qe, {
			threads: e,
			actor: x,
			query: t,
			onOpen: V,
			asOf: n
		});
	}
	function Et() {
		let e = [
			"All Departments",
			"My Department",
			"Assigned to Me",
			"Following",
			"Closed"
		], t = ne.map((e) => ({
			status: e,
			count: pt.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: Pe.feed,
			actions: (0, r.createElement)(u, {
				variant: "primary",
				onClick: () => yt("new")
			}, (0, r.createElement)(l, {
				name: "plus",
				size: 16
			}), "New thread")
		}), (0, r.createElement)(_, {
			items: e.map((e) => ({
				id: e,
				label: e
			})),
			activeId: D,
			onSelect: (e) => bt("feed", e),
			label: "Discussion feed views"
		}), (0, r.createElement)("div", { className: "ic-metric-row" }, t.map((e) => (0, r.createElement)(Je, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => ye((t) => ({
				...t,
				status: t.status === e.status ? "" : e.status
			}))
		}))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)("form", {
			key: D + ":" + JSON.stringify(N),
			className: "ic-form",
			"data-ic-form": "filter",
			onSubmit: (e) => wt("filter", e)
		}, (0, r.createElement)(We, null, (0, r.createElement)(Ue, {
			id: "ic-filter-query",
			name: "query",
			label: "Search",
			value: N.query,
			placeholder: "Search discussions…"
		}), (0, r.createElement)(z, {
			id: "ic-filter-department",
			name: "department",
			label: "Department",
			options: C.filter((e) => e !== ie),
			value: N.department,
			emptyLabel: "All departments"
		}), (0, r.createElement)(z, {
			id: "ic-filter-type",
			name: "type",
			label: "Type",
			options: ee,
			value: N.type,
			emptyLabel: "All types"
		}), (0, r.createElement)(z, {
			id: "ic-filter-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: N.priority,
			emptyLabel: "All priorities"
		}), (0, r.createElement)(z, {
			id: "ic-filter-status",
			name: "status",
			label: "Status",
			options: ne,
			value: N.status,
			emptyLabel: "All statuses"
		}), (0, r.createElement)(z, {
			id: "ic-filter-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: N.owner,
			emptyLabel: "All owners"
		}), (0, r.createElement)(Ue, {
			id: "ic-filter-start",
			name: "start",
			label: "From",
			type: "date",
			value: N.start
		}), (0, r.createElement)(Ue, {
			id: "ic-filter-end",
			name: "end",
			label: "To",
			type: "date",
			value: N.end
		}), (0, r.createElement)(z, {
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
			value: N.sort || "latest"
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			type: "submit",
			variant: "primary"
		}, "Apply filters"), (0, r.createElement)(u, {
			type: "button",
			variant: "ghost",
			onClick: () => ye({ sort: "latest" })
		}, "Clear")))), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, "Discussions"), (0, r.createElement)("span", { className: "ic-muted-copy" }, pt.length + " result(s)")), Tt(pt, N.query));
	}
	function Dt() {
		let e = P.department || lt.department, t = n.filter((t) => t.department === ie == (e === ie)).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), i = e === "HR & Administration" ? "Restricted to authorized HR and IT staff (simulated audience only)." : "Visible to all APSGroup users (simulated audience only).";
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / COMPOSE",
			title: "New Thread",
			description: Pe.new
		}), (0, r.createElement)(Ge, {
			formKey: "create",
			title: "Thread details",
			description: "Drafts and published records in this screen use synthetic demo data only.",
			submitLabel: "Publish thread",
			onSubmit: (e) => wt("create", e),
			onChange: xt,
			error: rt.create
		}, (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-create-type",
			name: "type",
			label: "Type",
			options: ee,
			value: P.type || "Topic"
		}), (0, r.createElement)(z, {
			id: "ic-create-department",
			name: "department",
			label: "Owning workspace",
			options: C,
			value: P.department || lt.department
		}), (0, r.createElement)(z, {
			id: "ic-create-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: P.priority || "Normal"
		}), (0, r.createElement)(z, {
			id: "ic-create-owner",
			name: "owner",
			label: "Owner (optional)",
			options: w,
			value: P.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(Ue, {
			id: "ic-create-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: P.targetDate
		})), (0, r.createElement)(Ue, {
			id: "ic-create-title",
			name: "title",
			label: "Title",
			value: P.title,
			required: !0
		}), (0, r.createElement)(R, {
			id: "ic-create-body",
			name: "body",
			label: "Description",
			value: P.body,
			required: !0,
			hint: "For issues, describe what happened, the affected team or site, the impact and the requested action."
		}), (0, r.createElement)(We, null, (0, r.createElement)(Ue, {
			id: "ic-create-tags",
			name: "tags",
			label: "Tags",
			value: P.tags,
			placeholder: "Comma-separated tags"
		}), (0, r.createElement)(Ue, {
			id: "ic-create-next-action",
			name: "nextAction",
			label: "Next action",
			value: P.nextAction
		}), (0, r.createElement)(z, {
			id: "ic-create-mentions",
			name: "mentions",
			label: "Mention demo participant",
			options: w,
			value: P.mentions,
			emptyLabel: "No mention"
		}), (0, r.createElement)(z, {
			id: "ic-create-related",
			name: "related",
			label: "Related thread",
			options: t,
			value: P.related,
			emptyLabel: "No related thread"
		}), (0, r.createElement)(Ue, {
			id: "ic-create-attachment",
			name: "attachment",
			label: "Attachment name",
			value: P.attachment,
			hint: "Prototype only; this field does not upload a file."
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, { onClick: () => bt("draft") }, "Save draft")), (0, r.createElement)("p", {
			className: "ic-audience-note",
			role: "status"
		}, i), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Formatting supported in the prototype: **bold**, *italic* and [label](https://example.com)."), I ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, I) : null));
	}
	function Ot() {
		if (!ut) return (0, r.createElement)(v, {
			title: "Discussion unavailable",
			description: "The selected discussion may have been removed from this demo session.",
			action: (0, r.createElement)(u, { onClick: () => yt("feed") }, "Back to feed")
		});
		let e = ut, t = e.status === "Closed", i = e.resolutions.at(-1), a = x + ":" + e.id, o = at[a] || {}, s = [...e.history].sort((e, t) => e.at.localeCompare(t.at)), c = n.filter((t) => t.id !== e.id && t.department === "HR & Administration" == (e.department === "HR & Administration")).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), f = [
			(0, r.createElement)(u, {
				key: "follow",
				variant: "secondary",
				onClick: () => bt("follow")
			}, (0, r.createElement)(l, {
				name: "bookmark",
				size: 15
			}), e.followers.includes(x) ? "Unfollow" : "Follow"),
			(0, r.createElement)(u, {
				key: "mute",
				variant: "secondary",
				onClick: () => bt("mute")
			}, (0, r.createElement)(l, {
				name: "volume-x",
				size: 15
			}), e.muted.includes(x) ? "Unmute" : "Mute"),
			(0, r.createElement)(u, {
				key: "pin",
				variant: "secondary",
				onClick: () => bt("pin")
			}, (0, r.createElement)(l, {
				name: e.pinned ? "pin-off" : "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread")
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-detail-back" }, (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => yt("feed")
		}, (0, r.createElement)(l, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, r.createElement)(g, {
			eyebrow: e.reference + " / " + e.department,
			title: e.title,
			description: Pe.detail,
			actions: f
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority"), (0, r.createElement)(d, { tone: "neutral" }, e.type), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "users",
			size: 14
		}), "Author: " + Fe(e.author) + " · Owner: " + Fe(e.owner)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "calendar-days",
			size: 14
		}), "Due: " + (e.targetDate || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + e.department + " · " + e.type + " · " + e.priority + " · " + e.status), (0, r.createElement)("div", {
			key: e.id + ":" + e.lastActivity,
			className: "ic-detail-layout"
		}, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: Re("file-plus", "Thread overview") }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, Le(e.createdAt))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Le(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, Fe(e.owner))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.targetDate || "Not set"))), e.revisions.length ? (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(He, { value: e.body })) : null, e.nextAction ? (0, r.createElement)("p", { className: "ic-next-action ic-inline-icon" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waitingOn + " for " + e.waitingFor + " · Since " + Ie(e.waitingSince)) : null, e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "paperclip",
			size: 14
		}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "at-sign",
			size: 14
		}), "Mentions: " + e.mentions.map(Fe).join(", ")) : null, e.related ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => V(e.related)
		}, (0, r.createElement)(l, {
			name: "arrow-up-right",
			size: 15
		}), "Open related discussion") : null, (0, r.createElement)(Ke, { tags: e.tags })), t && i ? (0, r.createElement)(h, {
			title: "Resolution",
			description: i.outcome
		}, (0, r.createElement)(He, { value: i.summary }), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Closed by " + Fe(i.closer) + " · " + Ie(i.at) + " · Credited: " + Fe(i.credited)), i.duplicate ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => V(i.duplicate)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(h, {
			title: Re("activity", "Activity timeline"),
			description: e.replies.filter((e) => !e.hidden).length + " visible replies · " + e.history.length + " recorded events"
		}, e.history.length ? (0, r.createElement)("ol", {
			className: "ic-activity-timeline",
			"aria-label": "Thread activity timeline"
		}, s.map((t) => {
			let n = t.kind === "Reply" ? e.replies.find((e) => e.id === t.detail) : null, i = t.kind === "Closed" ? e.resolutions.find((e) => e.at === t.at) : null;
			return (0, r.createElement)("li", {
				key: t.id,
				className: "ic-timeline-item",
				"data-kind": t.kind,
				tabIndex: -1,
				"data-ic-target": t.id
			}, (0, r.createElement)("span", { className: "ic-timeline-item__marker" }, (0, r.createElement)(l, {
				name: ze(t.kind),
				size: 16
			})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, t.kind === "Published" ? "Thread published" : t.kind), (0, r.createElement)("span", null, Fe(t.actor))), (0, r.createElement)("time", { dateTime: t.at }, Le(t.at))), t.kind === "Published" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)(He, { value: e.revisions[0]?.body || e.body }), e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + e.mentions.map(Fe).join(", ")) : null, (0, r.createElement)(Ke, { tags: e.tags })) : t.kind === "Edited" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)("p", null, t.detail || "Description revised."), (0, r.createElement)("strong", { className: "ic-timeline-item__revision-label" }, "Updated description"), (0, r.createElement)(He, { value: Be(e, t) })) : t.kind === "Reply" ? n ? (0, r.createElement)("div", {
				className: "ic-timeline-item__body",
				tabIndex: -1,
				"data-ic-target": n.id
			}, n.hidden ? (0, r.createElement)(d, { tone: "warning" }, "Reply hidden by demo moderator") : (0, r.createElement)("div", { className: "ic-reply__body" }, n.quote ? (0, r.createElement)("blockquote", null, (0, r.createElement)(He, { value: e.replies.find((e) => e.id === n.quote && !e.hidden)?.body || "Quoted reply unavailable." })) : null, (0, r.createElement)(He, { value: n.body }), n.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + n.attachment) : null, n.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + n.mentions.map(Fe).join(", ")) : null), n.hidden ? null : (0, r.createElement)("div", { className: "ic-timeline-item__actions" }, (0, r.createElement)(u, {
				size: "small",
				variant: "ghost",
				onClick: () => {
					St(e.id, x, "quote", n.id), ve("ic-reply-composer");
				}
			}, (0, r.createElement)(l, {
				name: "reply",
				size: 14
			}), "Quote reply"))) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "Reply details are unavailable in this demo record.") : (0, r.createElement)("div", { className: "ic-timeline-item__body" }, i ? (0, r.createElement)(d, { tone: "success" }, i.outcome) : null, (0, r.createElement)("p", null, t.detail || "Discussion activity recorded."))));
		})) : (0, r.createElement)(v, {
			title: "No activity yet",
			description: "The first post and replies will appear here."
		})), t ? (0, r.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : (0, r.createElement)("div", {
			className: "ic-reply-composer",
			tabIndex: -1,
			"data-ic-target": "ic-reply-composer"
		}, (0, r.createElement)(Ge, {
			formKey: "reply",
			title: Re("message-square", "Write a reply"),
			submitLabel: "Post reply",
			submitIcon: "send",
			onSubmit: (e) => wt("reply", e),
			error: rt.reply
		}, (0, r.createElement)(R, {
			id: "ic-reply-body",
			name: "body",
			label: "Reply",
			value: o.body || "",
			onChange: (t) => St(e.id, x, "body", t.target.value),
			required: !0,
			rows: 5,
			placeholder: "Share an update or ask a follow-up question…"
		}), (0, r.createElement)("div", { className: "ic-reply-composer__toolbar" }, (0, r.createElement)("span", { className: "ic-reply-composer__hint" }, "Formatting: **bold**, *italic* and [link](https://example.com)."), (0, r.createElement)("span", {
			className: "ic-reply-composer__count",
			"aria-live": "polite"
		}, (o.body || "").length + " characters")), (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-reply-quote",
			name: "quote",
			label: "Quote reply",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			value: o.quote || "",
			onChange: (t) => St(e.id, x, "quote", t.target.value),
			emptyLabel: "No quote"
		}), (0, r.createElement)(z, {
			id: "ic-reply-mention",
			name: "mentions",
			label: "Mention demo participant",
			options: w,
			value: o.mentions || "",
			onChange: (t) => St(e.id, x, "mentions", t.target.value),
			emptyLabel: "No mention"
		}), (0, r.createElement)(Ue, {
			id: "ic-reply-attachment",
			name: "attachment",
			label: "Attachment reference",
			value: o.attachment || "",
			onChange: (t) => St(e.id, x, "attachment", t.target.value),
			hint: "Demo reference only; no file is uploaded."
		})))), st ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, st) : null, (0, r.createElement)("details", { className: "ic-disclosure" }, (0, r.createElement)("summary", null, "Description revisions and resolution history"), (0, r.createElement)(h, { title: "Description revisions" }, e.revisions.length ? e.revisions.map((e, t) => (0, r.createElement)("p", { key: t }, Ie(e.at) + " · " + e.body)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No description revisions.")), (0, r.createElement)(h, { title: "Resolution history" }, e.resolutions.length ? e.resolutions.map((e) => (0, r.createElement)("p", {
			key: e.id,
			tabIndex: -1,
			"data-ic-target": e.id
		}, e.outcome + " · " + e.summary)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No resolution recorded.")))), (0, r.createElement)("aside", {
			className: "ic-detail-aside",
			"aria-label": "Discussion workflow"
		}, t ? (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Ge, {
			formKey: "request-reopen",
			title: Re("rotate-ccw", "Request reopening"),
			submitLabel: "Request reopening",
			onSubmit: (e) => wt("request-reopen", e),
			error: rt["request-reopen"]
		}, (0, r.createElement)(R, {
			id: "ic-request-reopen-reason",
			name: "reason",
			label: "Reason",
			required: !0
		})), (0, r.createElement)(Ge, {
			formKey: "reopen",
			title: Re("rotate-ccw", "Reopen discussion"),
			submitLabel: "Reopen thread",
			onSubmit: (e) => wt("reopen", e),
			error: rt.reopen
		}, (0, r.createElement)(R, {
			id: "ic-reopen-reason",
			name: "reason",
			label: "Reopening reason",
			required: !0
		}), (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-reopen-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: e.owner,
			emptyLabel: "Keep current owner"
		}), (0, r.createElement)(Ue, {
			id: "ic-reopen-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Reopening restores the active discussion and preserves previous resolution history."))) : (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Ge, {
			formKey: "update",
			title: "Update progress",
			submitLabel: "Save progress",
			onSubmit: (e) => wt("update", e),
			error: rt.update
		}, (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(z, {
			id: "ic-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), (0, r.createElement)(z, {
			id: "ic-update-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: e.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(Ue, {
			id: "ic-update-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		}), (0, r.createElement)(Ue, {
			id: "ic-update-next",
			name: "nextAction",
			label: "Next action",
			value: e.nextAction
		}), (0, r.createElement)(Ue, {
			id: "ic-update-waiting-on",
			name: "waitingOn",
			label: "Waiting on",
			value: e.waitingOn
		}), (0, r.createElement)(Ue, {
			id: "ic-update-waiting-for",
			name: "waitingFor",
			label: "Input needed",
			value: e.waitingFor
		}))), (0, r.createElement)(Ge, {
			formKey: "transfer",
			title: "Transfer discussion",
			submitLabel: "Transfer thread",
			onSubmit: (e) => wt("transfer", e),
			error: rt.transfer
		}, (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-transfer-department",
			name: "department",
			label: "Destination workspace",
			options: C.filter((t) => t === ie == (e.department === ie)),
			value: le || e.department,
			onChange: (e) => O(e.target.value)
		}), (0, r.createElement)(z, {
			id: "ic-transfer-owner",
			name: "owner",
			label: "Destination owner",
			options: w.filter((t) => t.department === (le || e.department)),
			value: "",
			emptyLabel: "Destination triage queue"
		}))), (0, r.createElement)(Ge, {
			formKey: "request-close",
			title: "Request closure",
			submitLabel: "Request closure",
			onSubmit: (e) => wt("request-close", e),
			error: rt["request-close"]
		}, (0, r.createElement)(z, {
			id: "ic-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(R, {
			id: "ic-request-close-summary",
			name: "summary",
			label: "Proposed resolution",
			required: !0
		})), (0, r.createElement)(Ge, {
			formKey: "close",
			title: "Close discussion",
			submitLabel: "Close thread",
			onSubmit: (e) => wt("close", e),
			error: rt.close
		}, (0, r.createElement)(z, {
			id: "ic-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(R, {
			id: "ic-close-summary",
			name: "summary",
			label: "Resolution summary",
			required: !0
		}), (0, r.createElement)(z, {
			id: "ic-close-duplicate",
			name: "duplicate",
			label: "Canonical duplicate",
			options: c,
			emptyLabel: "Not applicable"
		}), (0, r.createElement)(z, {
			id: "ic-close-credited",
			name: "credited",
			label: "Credited employee",
			options: w,
			value: e.owner,
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(Ue, {
			id: "ic-close-override",
			name: "overrideReason",
			label: "Attribution override reason"
		})), (0, r.createElement)(Ge, {
			formKey: "edit",
			title: "Edit description",
			submitLabel: "Save revision",
			onSubmit: (e) => wt("edit", e),
			error: rt.edit
		}, (0, r.createElement)(R, {
			id: "ic-edit-body",
			name: "body",
			label: "Edit description",
			value: e.body,
			required: !0
		})), e.replies.some((e) => !e.hidden) ? (0, r.createElement)(Ge, {
			formKey: "hide-reply",
			title: "Moderate a reply",
			submitLabel: "Hide reply",
			onSubmit: (e) => wt("hide-reply", e),
			error: rt["hide-reply"]
		}, (0, r.createElement)(z, {
			id: "ic-hide-reply-id",
			name: "reply",
			label: "Reply to moderate",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			emptyLabel: "Choose reply"
		}), (0, r.createElement)(R, {
			id: "ic-hide-reply-reason",
			name: "reason",
			label: "Moderation reason",
			required: !0
		})) : null))));
	}
	function kt() {
		let e = Oe ? k(n) : t.snapshot, i = he(e, Ce), a = i[Te] || [], o = ne.map((e) => ({
			status: e,
			count: i[e].length
		})), s = Object.values(i).flat(), c = s.filter((e) => e.status !== "Closed" && e.priority === "High").length, l = s.filter((t) => t.status !== "Closed" && t.targetDate && t.targetDate <= ae(e.asOf)).length, f = s.filter((e) => e.status !== "Closed" && !e.owner).length;
		return (0, r.createElement)("div", { className: ["ic-page-stack", Ae ? "ic-meeting-mode" : ""].filter(Boolean).join(" ") }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DAILY BRIEFING",
			title: "Daily Toolbox",
			description: "Status as of " + new Date(e.asOf).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT · " + (Ce.department || "All Group Workspaces"),
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => bt("meeting")
			}, Ae ? "Exit meeting view" : "Meeting view")
		}), (0, r.createElement)("div", { className: "ic-toolbar-row" }, (0, r.createElement)(d, { tone: Oe ? "success" : "info" }, Oe ? "Live view" : "Entry snapshot"), (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => bt("live")
		}, Oe ? "Show snapshot" : "Show live")), (0, r.createElement)(Ge, {
			formKey: "toolbox",
			title: "Briefing scope",
			submitLabel: "Apply scope",
			onSubmit: (e) => wt("toolbox", e),
			error: rt.toolbox
		}, (0, r.createElement)(We, null, (0, r.createElement)(z, {
			id: "ic-toolbox-department",
			name: "department",
			label: "Workspace",
			options: C.filter((e) => e !== ie),
			value: Ce.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(z, {
			id: "ic-toolbox-owner",
			name: "owner",
			label: "Owner",
			options: w.filter((e) => e.department !== ie),
			value: Ce.owner,
			emptyLabel: "All owners"
		}))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, o.map((e) => (0, r.createElement)(Je, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => bt("queue", e.status)
		}))), (0, r.createElement)("div", { className: "ic-briefing-highlights" }, (0, r.createElement)(d, { tone: "warning" }, "High priority · " + c), (0, r.createElement)(d, { tone: l ? "warning" : "neutral" }, "Due / overdue · " + l), (0, r.createElement)(d, { tone: f ? "info" : "neutral" }, "Unassigned · " + f), (0, r.createElement)(d, { tone: "warning" }, "Waiting · " + i["Waiting for Input"].length)), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, Te), (0, r.createElement)("span", { className: "ic-muted-copy" }, a.length + " item(s)")), Tt(a, "", e.asOf));
	}
	function At() {
		let e = Me(me(n, { department: xe })), t = [
			["Pinned threads", e.pinned],
			["Active threads", e.active],
			["Closed threads", e.closed]
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: Pe.departments
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, C.map((e) => {
			let t = n.filter((t) => t.department === e).length;
			return (0, r.createElement)(u, {
				key: e,
				variant: xe === e ? "primary" : "secondary",
				className: "ic-department-tile",
				"aria-label": e + " · " + t,
				onClick: () => Se(xe === e ? "" : e)
			}, (0, r.createElement)("span", null, e), (0, r.createElement)(d, { tone: "neutral" }, String(t)));
		})), xe ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, xe), (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => bt("department-new", xe)
		}, "New thread")), t.map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e + " · " + t.length,
			description: t.length + " discussion(s)"
		}, Tt(t, "")))) : (0, r.createElement)(v, {
			title: "Choose a department",
			description: "Select a workspace above to browse its pinned, active and closed discussions."
		}));
	}
	function jt() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notifications",
			description: "Review activity for the selected synthetic demo participant.",
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => bt("read-all")
			}, "Mark all read")
		}), dt.length ? (0, r.createElement)("div", { className: "ic-notification-list" }, dt.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-notification"
		}, (0, r.createElement)("div", null, (0, r.createElement)(u, {
			variant: "ghost",
			className: "ic-notification__title",
			onClick: () => bt("notice", String(e.id))
		}, e.text), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.read ? "Read" : "Unread"))))) : (0, r.createElement)(v, {
			title: "You're all caught up",
			description: "New mentions, assignments and discussion activity will appear here in the demo."
		}), (0, r.createElement)(Ge, {
			formKey: "preferences",
			title: "Notification preferences",
			description: "These preferences affect synthetic demo events only.",
			submitLabel: "Save preferences",
			onSubmit: (e) => wt("preferences", e),
			error: rt.preferences
		}, (0, r.createElement)("label", { className: "ic-check-field" }, (0, r.createElement)("input", {
			type: "checkbox",
			name: "mute",
			defaultChecked: !!y[x]?.mute
		}), (0, r.createElement)("span", null, "Mute routine updates")), (0, r.createElement)("label", { className: "ic-check-field" }, (0, r.createElement)("input", {
			type: "checkbox",
			name: "digest",
			defaultChecked: !!y[x]?.digest
		}), (0, r.createElement)("span", null, "Daily digest preference (demo only)"))));
	}
	function Mt() {
		let e = tt ? mt.length : 10, t = je(n, B), i = ht[2], a = ht.filter((e, t) => t < 3 || i && e.points === i.points && e.closures === i.closures && e.total === i.total), o = (e, t) => (0, r.createElement)(Ye, {
			columns: [{
				key: "name",
				label: "Employee"
			}, {
				key: t,
				label: t === "total" ? "Participation" : t === "threads" ? "Threads" : "Replies"
			}],
			rows: e
		});
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INSIGHTS",
			title: "Management Reports",
			description: "Participation volume · synthetic group-visible activity only. HR activity is excluded."
		}), (0, r.createElement)(_, {
			items: [{
				id: "Participation",
				label: "Participation"
			}, {
				id: "Monthly Top 3",
				label: "Monthly Top 3"
			}],
			activeId: Ze,
			onSelect: (e) => bt("report-tab", e),
			label: "Management report views"
		}), Ze === "Monthly Top 3" ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(Ge, {
			formKey: "month",
			title: "Recognition month",
			submitLabel: "Apply month",
			onSubmit: (e) => wt("month", e),
			error: rt.month
		}, (0, r.createElement)(Ue, {
			id: "ic-report-month",
			name: "month",
			label: "Month",
			type: "month",
			value: $e,
			required: !0
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, $e + ($e === ae().slice(0, 7) ? " · Preliminary" : " · Demo historical result")), a.length ? a.map((e) => (0, r.createElement)(h, {
			key: e.id,
			title: e.name + " · " + e.points + " points",
			description: e.department
		}, (0, r.createElement)("p", null, e.threads + " threads · " + e.replies + " replies · " + e.closures + " qualifying closures" + (e.tied ? " · Tie" : "")), (0, r.createElement)("div", { className: "ic-inline-actions" }, e.evidence.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: "ghost",
			onClick: () => V(e)
		}, n.find((t) => t.id === e)?.reference || e))))) : (0, r.createElement)(v, {
			title: "No qualifying contributors",
			description: "No participant currently meets the prototype recognition criteria."
		})) : (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-range-actions" }, [
			7,
			30,
			90
		].map((e) => (0, r.createElement)(u, {
			key: e,
			variant: "secondary",
			onClick: () => bt("range", e)
		}, e + " days"))), (0, r.createElement)(Ge, {
			formKey: "report",
			title: "Report filters",
			submitLabel: "Apply filters",
			onSubmit: (e) => wt("report", e),
			error: rt.report
		}, (0, r.createElement)(We, null, (0, r.createElement)(Ue, {
			id: "ic-report-start",
			name: "start",
			label: "Start",
			type: "date",
			value: B.start
		}), (0, r.createElement)(Ue, {
			id: "ic-report-end",
			name: "end",
			label: "End",
			type: "date",
			value: B.end
		}), (0, r.createElement)(z, {
			id: "ic-report-department",
			name: "department",
			label: "Workspace",
			options: C.filter((e) => e !== ie),
			value: B.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(z, {
			id: "ic-report-company",
			name: "company",
			label: "Company",
			options: [...new Set(w.map((e) => e.company))],
			value: B.company,
			emptyLabel: "All companies"
		}), (0, r.createElement)(z, {
			id: "ic-report-office",
			name: "office",
			label: "Office",
			options: [...new Set(w.map((e) => e.office))],
			value: B.office,
			emptyLabel: "All offices"
		}))), (0, r.createElement)("p", { className: "ic-muted-copy" }, mt.length + " distinct contributors · " + B.start + " to " + B.end + " · Refreshed " + (/* @__PURE__ */ new Date()).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT"), (0, r.createElement)(h, { title: "Weekly activity" }, (0, r.createElement)(Ye, {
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
		})), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, "Participation rankings"), (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => bt("report-all")
		}, tt ? "Show top 10" : "View all")), (0, r.createElement)(h, { title: "Most Active Users" }, o(mt.slice(0, e), "total")), (0, r.createElement)(h, { title: "Most Thread Creators" }, o([...mt].sort((e, t) => t.threads - e.threads || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "threads")), (0, r.createElement)(h, { title: "Most Replies" }, o([...mt].sort((e, t) => t.replies - e.replies || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "replies")), (0, r.createElement)(h, { title: "Participation by Department" }, C.filter((e) => e !== "HR & Administration" && (!B.department || e === B.department)).map((e) => {
			let t = ge(n, {
				...B,
				department: e
			});
			return (0, r.createElement)("p", { key: e }, e + " · " + t.reduce((e, t) => e + t.total, 0) + " contributions · " + t.length + " contributors");
		}))));
	}
	function Nt() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / CONFIGURATION",
			title: "Administration",
			description: "Read-only synthetic directory and workspace preview. No CRM role or membership changes are made here."
		}), (0, r.createElement)(h, {
			title: "Demo directory",
			description: "Fictional participants used by the frontend prototype."
		}, (0, r.createElement)("div", { className: "ic-directory-grid" }, w.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-directory-person"
		}, (0, r.createElement)("span", { className: "ic-avatar" }, e.name.split(" ").map((e) => e[0]).slice(0, 2).join("")), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, e.name), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.department), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.company + " · " + e.office)))))), (0, r.createElement)(h, { title: "Workspace audiences" }, C.map((e) => (0, r.createElement)("div", {
			key: e,
			className: "ic-workspace-audience"
		}, (0, r.createElement)("strong", null, e), (0, r.createElement)(d, { tone: e === "HR & Administration" ? "warning" : "success" }, e === "HR & Administration" ? "Restricted HR · prototype" : "Group")))));
	}
	function Pt() {
		return T === "feed" ? Et() : T === "toolbox" ? kt() : T === "departments" ? At() : T === "new" ? Dt() : T === "detail" ? Ot() : T === "notifications" ? jt() : T === "reports" ? Mt() : Nt();
	}
	return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react"
	}, (0, r.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, r.createElement)("div", { className: "ic-portal__brand" }, (0, r.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "INTRACOM"), (0, r.createElement)("span", null, "Internal communications"))), (0, r.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, Ne.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: T === e.id ? "secondary" : "ghost",
		className: ["ic-portal__nav-item", T === e.id ? "is-active" : ""].filter(Boolean).join(" "),
		"aria-current": T === e.id ? "page" : void 0,
		onClick: () => yt(e.id)
	}, (0, r.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: e.icon,
		size: 18
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && ft ? (0, r.createElement)("span", { className: "ic-portal__nav-count" }, String(ft)) : null))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("label", { htmlFor: "ic-demo-participant" }, "Demo participant"), (0, r.createElement)("select", {
		id: "ic-demo-participant",
		value: x,
		onChange: Ct
	}, w.map((e) => (0, r.createElement)("option", {
		key: e.id,
		value: e.id
	}, e.name))), (0, r.createElement)(d, { tone: "warning" }, "Synthetic data only"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Workspace"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, gt.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, lt.name), (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => yt("new")
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread"))), (0, r.createElement)("div", { className: "ic-portal__notice" }, "Frontend prototype · Synthetic demo records only. No CRM backend writes, real employee data or file uploads are performed."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Pt()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Discuss issues. Assign actions. Track resolutions.")));
}
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var Ze = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function Qe(e) {
	return typeof e == "string" && Ze.test(e);
}
// frontend/apps/Intracom/native-repository.js
var $e = /* @__PURE__ */ new Set([
	"create",
	"edit",
	"reply",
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
]), et = /* @__PURE__ */ new Set([
	"follow",
	"unfollow",
	"mark-read",
	"mark-unread"
]), tt = (e) => typeof e == "object" && !!e && !Array.isArray(e);
function nt(e, t) {
	if (!e) throw Error(t);
}
function rt({ auth: e, api: t, workspaceId: n } = {}) {
	let r = e?.userId;
	nt(e?.isSignedIn && Qe(r) && n === "00000000-0000-4000-8000-000000000001" && typeof t?.rpc == "function", "INTRACOM requires the existing signed Work Management session.");
	function i() {
		nt(e.isSignedIn && e.userId === r, "INTRACOM session changed.");
	}
	async function a(e, r, a) {
		i();
		let o = await t.rpc(e, {
			p_workspace_id: n,
			...r
		});
		return i(), nt(tt(o) && o.contract === a && o.workspaceId === n, "INTRACOM server returned an unexpected contract."), o;
	}
	return {
		async loadDirectory() {
			let e = await a("intracom_directory_v1", {}, "intracom-directory-v1");
			return nt(e.actor?.id === r && Array.isArray(e.departments) && Array.isArray(e.people) && typeof e.officeAvailable == "boolean", "Invalid INTRACOM directory response."), e;
		},
		async listThreads(e = {}, { limit: t = 50, cursor: n = null } = {}) {
			nt(tt(e) && Number.isInteger(t) && t >= 1 && t <= 100 && (n === null || tt(n)), "Invalid discussion filter or page size.");
			let r = await a("intracom_list_v1", {
				p_filter: e,
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1");
			return nt(Array.isArray(r.items) && r.items.every((e) => tt(e) ? ![
				"isFollowing",
				"isUnread",
				"unreadCount",
				"lastReadVersion"
			].some((t) => t in e) || typeof e.isFollowing == "boolean" && typeof e.isUnread == "boolean" && Number.isSafeInteger(e.unreadCount) && e.unreadCount >= 0 && Number.isSafeInteger(e.lastReadVersion) && e.lastReadVersion >= 0 : !1) && (r.nextCursor === null || tt(r.nextCursor)), "Invalid INTRACOM discussion list."), r;
		},
		async loadThread(e) {
			nt(Qe(e), "Invalid discussion identifier.");
			let t = await a("intracom_detail_v1", { p_thread_id: e }, "intracom-detail-v1");
			return nt(t.thread?.id === e && Number.isSafeInteger(t.thread.version) && t.thread.version > 0 && Array.isArray(t.replies) && Array.isArray(t.events) && Array.isArray(t.resolutions) && (t.personalState === void 0 || tt(t.personalState) && typeof t.personalState.isFollowing == "boolean" && typeof t.personalState.isUnread == "boolean" && Number.isSafeInteger(t.personalState.unreadCount) && t.personalState.unreadCount >= 0 && Number.isSafeInteger(t.personalState.lastReadVersion) && t.personalState.lastReadVersion >= 0), "Invalid INTRACOM discussion detail."), t;
		},
		async submit(e) {
			nt(tt(e) && $e.has(e.action) && Qe(e.requestId) && tt(e.record), "Invalid INTRACOM command.");
			let t = e.action === "create";
			nt(t ? e.threadId == null && e.expectedVersion == null : Qe(e.threadId) && Number.isSafeInteger(e.expectedVersion) && e.expectedVersion >= 1, "Invalid INTRACOM thread version."), et.has(e.action) && nt(Object.keys(e.record).length === 0, "Personal thread-state commands do not accept a record payload.");
			let n = await a("intracom_submit_v1", {
				p_request_id: e.requestId,
				p_thread_id: e.threadId ?? null,
				p_expected_version: e.expectedVersion ?? null,
				p_action: e.action,
				p_record: e.record
			}, "intracom-command-v1");
			return nt(n.requestId === e.requestId && Qe(n.threadId) && (t || n.threadId === e.threadId) && n.version === (t ? 1 : et.has(e.action) ? e.expectedVersion : e.expectedVersion + 1) && typeof n.replayed == "boolean", "INTRACOM server did not acknowledge this command."), n;
		},
		async loadReceipt(e) {
			nt(Qe(e), "Invalid command receipt identifier.");
			let t = await a("intracom_receipt_v1", { p_request_id: e }, "intracom-command-receipt-v1");
			return nt(t.requestId === e && typeof t.found == "boolean", "Invalid INTRACOM command receipt response."), t.found ? nt(tt(t.response) && t.response.contract === "intracom-command-v1" && t.response.workspaceId === n && t.response.requestId === e && Qe(t.response.threadId) && t.response.replayed === !0, "Invalid recovered INTRACOM command acknowledgement.") : nt(t.response === null, "Invalid missing INTRACOM command receipt response."), t;
		},
		async loadToolbox({ departmentId: e = null, ownerId: t = null } = {}) {
			let n = await a("intracom_toolbox_v1", {
				p_department_id: e,
				p_owner_id: t
			}, "intracom-toolbox-v1");
			return nt(tt(n.counts) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(n.counts[e]) && n.counts[e] >= 0), "Invalid INTRACOM toolbox counts."), n;
		},
		async loadParticipation({ start: e, end: t, departmentId: n = null, company: r = null, office: i = null } = {}) {
			nt(/^\d{4}-\d{2}-\d{2}$/.test(e ?? "") && /^\d{4}-\d{2}-\d{2}$/.test(t ?? "") && e <= t, "Select a valid reporting date range.");
			let o = await a("intracom_participation_v1", {
				p_start: e,
				p_end: t,
				p_department_id: n,
				p_company: r,
				p_office: i
			}, "intracom-participation-v1");
			return nt(Array.isArray(o.people) && Array.isArray(o.departments) && Array.isArray(o.weekly) && Number.isSafeInteger(o.contributors) && o.contributors >= 0, "Invalid INTRACOM participation response."), o;
		}
	};
}
// frontend/apps/Intracom/command-recovery.js
function it({ storage: e = null, workspaceId: t, userId: n } = {}) {
	let r = Qe(t) && Qe(n) ? "intracom.pending-command:" + t + ":" + n + ":" : "", i = !!r && typeof e?.setItem == "function" && typeof e?.removeItem == "function" && typeof e?.key == "function";
	return {
		remember(t) {
			if (!i || !Qe(t)) return !1;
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
					Qe(a) && t.push(a);
				}
				return [...new Set(t)].sort();
			} catch {
				return [];
			}
		},
		clear(t) {
			if (!i || !Qe(t)) return !1;
			try {
				return e.removeItem(r + t), !0;
			} catch {
				return !1;
			}
		}
	};
}
function at({ storage: e, workspaceId: t, userId: n } = {}) {
	let r = e;
	if (r === void 0) try {
		r = globalThis.localStorage;
	} catch {
		r = null;
	}
	return it({
		storage: r,
		workspaceId: t,
		userId: n
	});
}
// frontend/apps/Intracom/ui/NativePortal.js
var ot = [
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
		id: "reports",
		label: "Management Reports",
		icon: "chart-no-axes-column-increasing"
	}
], st = [
	"All Departments",
	"My Department",
	"Assigned to Me",
	"Closed"
], ct = [{
	id: "latest",
	name: "Latest activity"
}, {
	id: "relevance",
	name: "Relevance"
}], lt = {
	create: "Thread published",
	edit: "Description edited",
	reply: "Reply posted",
	"hide-reply": "Reply hidden",
	update: "Progress updated",
	transfer: "Thread transferred",
	"request-close": "Closure requested",
	close: "Thread closed",
	"request-reopen": "Reopening requested",
	reopen: "Thread reopened",
	pin: "Pin changed"
};
function ut(e = 30) {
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
function dt(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium"
	}).format(new Date(e)) : "—";
}
function ft(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function pt(e, t, n) {
	return t?.name ? t.name : n.find((t) => t.id === e)?.name || (e ? "Former participant" : "Unassigned");
}
function mt(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function ht({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = mt(n[2]);
			if (e) return (0, r.createElement)("a", {
				key: t,
				href: e,
				target: "_blank",
				rel: "noopener noreferrer"
			}, n[1]);
		}
		return e;
	});
	return (0, r.createElement)("span", { className: "ic-rich-text ic-formatted" }, ...t);
}
function gt({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
	let u = e || "ic-native-" + t;
	return (0, r.createElement)(x, {
		id: u,
		label: n,
		hint: s
	}, (0, r.createElement)("input", {
		id: u,
		name: t,
		type: a,
		...l ? {
			value: i ?? "",
			onChange: l
		} : { defaultValue: i ?? "" },
		required: o,
		placeholder: c
	}));
}
function V({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", required: s = !1, onChange: c }) {
	let l = e || "ic-native-" + t;
	return (0, r.createElement)(x, {
		id: l,
		label: n
	}, (0, r.createElement)("select", {
		id: l,
		name: t,
		...c ? {
			value: a ?? "",
			onChange: c
		} : { defaultValue: a ?? "" },
		required: s
	}, o ? (0, r.createElement)("option", { value: "" }, o) : null, i.map((e) => {
		let t = typeof e == "string" ? {
			id: e,
			name: e
		} : e;
		return (0, r.createElement)("option", {
			key: t.id,
			value: t.id
		}, t.name);
	})));
}
function _t({ id: e, name: t, label: n, value: i = "", required: a = !0, hint: o = "", rows: s = 4 }) {
	let c = e || "ic-native-" + t;
	return (0, r.createElement)(x, {
		id: c,
		label: n,
		hint: o
	}, (0, r.createElement)("textarea", {
		id: c,
		name: t,
		defaultValue: i ?? "",
		required: a,
		rows: s
	}));
}
function vt({ children: e }) {
	return (0, r.createElement)("div", { className: "ic-fields" }, e);
}
function yt({ kind: e, onSubmit: t, error: n, busy: i, submitLabel: a, submitIcon: o = "circle-check", children: s }) {
	return (0, r.createElement)("form", {
		className: "ic-form",
		"data-native-form": e,
		onSubmit: t
	}, s, n ? (0, r.createElement)("p", {
		className: "ic-form-error",
		role: "alert"
	}, n) : null, (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
		type: "submit",
		variant: "primary",
		disabled: i
	}, (0, r.createElement)(l, {
		name: o,
		size: 16
	}), a)));
}
function bt({ items: e, people: t, departments: n, onOpen: i }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, r.createElement)("article", {
		key: e.id,
		className: "ic-thread ic-thread-card"
	}, (0, r.createElement)("div", { className: "ic-thread-card__main" }, (0, r.createElement)("div", { className: "ic-thread-card__eyebrow" }, (0, r.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority), e.pinned ? (0, r.createElement)(d, { tone: "info" }, "Pinned") : null, e.isUnread ? (0, r.createElement)(d, { tone: "warning" }, "Unread · " + e.unreadCount) : null, e.isFollowing ? (0, r.createElement)(d, { tone: "info" }, "Following") : null), (0, r.createElement)(u, {
		variant: "ghost",
		className: "ic-thread-card__title",
		"aria-label": e.reference + " · " + e.title,
		onClick: () => i(e.id)
	}, e.title), (0, r.createElement)("p", { className: "ic-thread-card__meta" }, (n.find((t) => t.id === e.departmentId)?.name || e.departmentId) + " · " + e.type), e.match ? (0, r.createElement)("div", { className: "ic-search-excerpts" }, (0, r.createElement)(u, {
		variant: "ghost",
		className: "ic-search-excerpt",
		onClick: () => i(e.id, e.match.target || ""),
		"aria-label": "Open matching " + e.match.label.toLowerCase()
	}, (0, r.createElement)("strong", null, e.match.label + ": "), e.match.excerpt)) : null, e.tags?.length ? (0, r.createElement)("div", { className: "ic-tag-list" }, e.tags.map((e) => (0, r.createElement)(d, {
		key: e,
		tone: "neutral"
	}, e))) : null), (0, r.createElement)("div", { className: "ic-thread-card__side" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, pt(e.ownerId, null, t))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, dt(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", null, e.targetDate || "—")), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, (0, r.createElement)(l, {
		name: "flag",
		size: 14
	}), e.nextAction) : null, e.waitingOn ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + e.waitingOn + " · " + e.waitingFor + " · " + dt(e.waitingSince)) : null)))) : (0, r.createElement)(v, {
		title: "No matching discussions",
		description: "Try changing the search or filters, or create a new discussion."
	});
}
function xt({ kind: e }) {
	return lt[e] || String(e || "Activity").replaceAll("-", " ");
}
function St({ detail: e, people: t }) {
	let n = e.thread, i = e.replies || [], a = e.resolutions || [], o = (e.events || []).filter((e) => e.kind !== "create").map((e) => {
		let t = i.find((t) => t.id === e.replyId), n = a.find((t) => t.version === e.version);
		return {
			id: "event-" + e.version,
			kind: e.kind,
			actorId: e.actorId,
			actor: e.actor,
			recordedAt: e.recordedAt,
			reply: t,
			resolution: n
		};
	}), s = [{
		id: "thread-created",
		kind: "create",
		actorId: n.author_id,
		actor: n.author_snapshot,
		recordedAt: n.created_at,
		body: n.body,
		original: !0
	}, ...o].sort((e, t) => String(e.recordedAt || "").localeCompare(String(t.recordedAt || "")));
	return (0, r.createElement)(h, {
		title: (0, r.createElement)("span", { className: "ic-card-heading" }, (0, r.createElement)(l, {
			name: "activity",
			size: 17
		}), "Activity timeline"),
		description: i.filter((e) => !e.hidden).length + " visible replies · " + (e.events || []).length + " recorded events"
	}, (0, r.createElement)("ol", {
		className: "ic-activity-timeline",
		"aria-label": "Thread activity timeline"
	}, s.map((e) => (0, r.createElement)("li", {
		key: e.id,
		className: "ic-timeline-item",
		"data-kind": e.kind,
		"data-native-target": e.reply?.id || e.id,
		tabIndex: -1
	}, (0, r.createElement)("span", { className: "ic-timeline-item__marker" }, (0, r.createElement)(l, {
		name: e.kind === "create" ? "file-plus" : e.kind === "reply" ? "message-square" : e.kind === "close" ? "circle-check" : e.kind === "reopen" ? "rotate-ccw" : e.kind === "transfer" ? "arrow-left-right" : "activity",
		size: 16
	})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, (0, r.createElement)(xt, { kind: e.kind })), (0, r.createElement)("span", null, pt(e.actorId, e.actor, t))), (0, r.createElement)("time", { dateTime: e.recordedAt || "" }, ft(e.recordedAt))), e.original ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Initial publication recorded. The current description is shown in the thread overview.") : null, e.kind === "reply" ? e.reply?.hidden ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply hidden by moderator.") : e.reply ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, e.reply.quotedReplyId ? (0, r.createElement)("blockquote", null, i.find((t) => t.id === e.reply.quotedReplyId && !t.hidden)?.body || "Quoted reply unavailable.") : null, (0, r.createElement)(ht, { value: e.reply.body })) : (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply details are unavailable.") : null, e.kind === "close" && e.resolution ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, e.resolution.outcome + ": " + e.resolution.summary) : null, e.kind === "edit" ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "The thread description was updated.") : null)))));
}
function Ct({ auth: e, api: t, workspaceId: n, realtime: i = null, onReady: a }) {
	let o = e?.userId, s = (0, r.useMemo)(() => rt({
		auth: e,
		api: t,
		workspaceId: n
	}), [
		e,
		t,
		n
	]), c = (0, r.useMemo)(() => at({
		workspaceId: n,
		userId: o
	}), [n, o]), f = (0, r.useRef)(!1), p = (0, r.useRef)(null), _ = (0, r.useRef)(!1), x = (0, r.useRef)(null), re = (0, r.useRef)(null), C = (0, r.useRef)({
		running: !1,
		pending: !1,
		latestEvent: null
	}), [ie, w] = (0, r.useState)(0), [ae, T] = (0, r.useState)(""), [E, D] = (0, r.useState)(null), [oe, se] = (0, r.useState)([]), [ce, le] = (0, r.useState)(null), [O, ue] = (0, r.useState)(null), [de, fe] = (0, r.useState)(null), [pe, me] = (0, r.useState)(null), [k, he] = (0, r.useState)("feed"), [ge, _e] = (0, r.useState)("All Departments"), [A, j] = (0, r.useState)({ groupOnly: !0 }), [M, ve] = (0, r.useState)(""), [N, ye] = (0, r.useState)("Open"), [P, F] = (0, r.useState)({
		departmentId: null,
		ownerId: null
	}), [I, be] = (0, r.useState)(() => ut()), [xe, Se] = (0, r.useState)(""), [Ce, we] = (0, r.useState)(""), [Te, Ee] = (0, r.useState)(""), [De, Oe] = (0, r.useState)(""), [ke, Ae] = (0, r.useState)(""), [je, Me] = (0, r.useState)(!0), [Ne, Pe] = (0, r.useState)(!1), [L, Fe] = (0, r.useState)(!1), [Ie, Le] = (0, r.useState)(""), [Re, ze] = (0, r.useState)(""), [Be, Ve] = (0, r.useState)({}), [He, Ue] = (0, r.useState)(!1), R = (0, r.useCallback)(() => e?.isSignedIn === !0 && e.userId === o, [e, o]), z = (0, r.useCallback)(async () => {
		let e = c.pending();
		if (!e.length) return Ue(!1), !0;
		Ue(!0);
		let t = [], n = 0, r = 0, i = !1;
		for (let a of e) try {
			let e = await s.loadReceipt(a);
			if (!R()) return !1;
			if (!e.found) {
				p.current?.command?.requestId === a && (p.current = null), c.clear(a), n += 1;
				continue;
			}
			let r = await s.loadThread(e.response.threadId);
			if (!R()) return !1;
			p.current?.command?.requestId === a && (p.current = null), c.clear(a), t.push(r);
		} catch (e) {
			let t = String(e?.code || "");
			if (["PGRST202", "42883"].includes(t)) {
				i = !0;
				continue;
			}
			r += 1, [
				"42501",
				"28000",
				"P0002"
			].includes(t) && Le("A previous submission could not be confirmed with the current session or access. Select Refresh after restoring access before submitting another command.");
		}
		return Ue(!1), r > 0 ? (Le("A previous submission could not be confirmed. Select Refresh to retry before starting another command."), !1) : i ? (Ue(!1), Le("A previous submission is awaiting confirmation. Receipt recovery is not deployed yet. Do not submit the same action again; select Refresh after the backend update."), !0) : (t.length ? (ue(t[t.length - 1]), he("detail"), Le(t.length === 1 ? "Recovered a previously committed submission." : "Recovered " + t.length + " previously committed submissions.")) : n && Le(n === 1 ? "A previous submission did not commit. You can safely submit it again." : "Previous submissions did not commit. You can safely submit them again."), !0);
	}, [
		R,
		c,
		s
	]), We = E?.departments || [], Ge = E?.people || [], Ke = E?.actor || null, B = We.filter((e) => e.canPost), qe = xe || B.find((e) => e.id === Ke?.departmentId)?.id || B[0]?.id || "", Je = De, Ye = (e) => We.find((t) => t.id === e)?.name || e || "—", Xe = (e) => Ge.filter((t) => (t.eligibleDepartments || []).includes(e)), Ze = (e) => Ge.filter((t) => e !== "HR" || t.hrReadable);
	(0, r.useEffect)(() => {
		let e = !1;
		Me(!0), ze("");
		async function t() {
			try {
				let t = await s.loadDirectory();
				if (e || !R()) return;
				D(t);
				let n = c.pending().length > 0;
				if (await z(), e || !R()) return;
				let r = await s.listThreads({ groupOnly: !0 });
				if (e || !R()) return;
				se(r.items), le(r.nextCursor), j({ groupOnly: !0 }), n || Le("Connected to native CRM data.");
			} catch (t) {
				!e && R() && ze(t?.message || "INTRACOM could not load native CRM data.");
			} finally {
				!e && R() && Me(!1), !e && !f.current && (f.current = !0, a?.());
			}
		}
		return t(), () => {
			e = !0;
		};
	}, [
		s,
		R,
		ie,
		a,
		z
	]), (0, r.useEffect)(() => {
		x.current && k === "detail" && O && ae && ([...x.current.querySelectorAll("[data-native-target]")].find((e) => e.dataset.nativeTarget === ae)?.focus(), T(""));
	}, [
		k,
		O,
		ae
	]);
	function Qe() {
		return He ? (Le("A previous submission is still being checked. Select Refresh to retry."), !0) : p.current ? (Le("Retry the unchanged submission before navigating or starting another command."), !0) : !1;
	}
	async function $e(e = A, t = !1) {
		let n = await s.listThreads(e, { cursor: t ? ce : null });
		R() && (se((e) => t ? [...e, ...n.items.filter((t) => !e.some((e) => e.id === t.id))] : n.items), le(n.nextCursor));
	}
	async function et(e = P, t = N) {
		let n = await s.loadToolbox(e);
		if (!R()) return;
		fe(n);
		let r = {
			...e,
			status: t,
			groupOnly: !0
		};
		j(r), await $e(r);
	}
	async function tt(e = I) {
		let t = await s.loadParticipation(e);
		R() && me(t);
	}
	async function nt(e = E) {
		if (k === "detail" && O?.thread?.id) {
			let e = await s.loadThread(O.thread.id);
			R() && ue(e);
		} else if (k === "feed") await $e(A);
		else if (k === "departments" && M) {
			let e = {
				departmentId: M,
				groupOnly: !1
			};
			j(e), await $e(e);
		} else k === "toolbox" ? await et(P, N) : k === "reports" && e?.canReport && await tt(I);
	}
	re.current = async (e, t) => {
		if (!t() || !R()) return;
		if (k === "detail") {
			if (O?.thread?.id !== e.thread_id) return;
			let n = await s.loadThread(e.thread_id);
			if (!t() || !R()) return;
			ue(n);
			return;
		}
		let n = A;
		if (k === "departments" && M) n = {
			departmentId: M,
			groupOnly: !1
		};
		else if (k === "toolbox") {
			let e = await s.loadToolbox(P);
			if (!t() || !R()) return;
			fe(e), n = {
				...P,
				status: N,
				groupOnly: !0
			};
		} else if (k !== "feed") return;
		let r = await s.listThreads(n);
		t() && R() && (k !== "feed" && j(n), se(r.items), le(r.nextCursor));
	}, (0, r.useEffect)(() => {
		if (typeof i?.subscribePrivateTopic != "function" || !o) return;
		let e = !1, t = i.subscribePrivateTopic("chatroom:user:" + o, (t) => {
			if (t?.kind !== "intracom" || typeof t.thread_id != "string" || !Number.isSafeInteger(t.event_version) || t.event_version < 1 || !["activity", "personal-state"].includes(t.change_type) || e || !R()) return;
			let n = C.current;
			n.latestEvent = t, n.running ? n.pending = !0 : (n.running = !0, (async () => {
				try {
					do
						n.pending = !1, await re.current?.(n.latestEvent, () => !e && R());
					while (n.pending && !e && R());
				} catch {
					!e && R() && Le("A live discussion update could not be loaded. Select Refresh to reconcile.");
				} finally {
					n.running = !1;
				}
			})());
		}, {
			userId: o,
			workspaceId: n
		});
		return () => {
			e = !0, t?.(), C.current = {
				running: !1,
				pending: !1,
				latestEvent: null
			};
		};
	}, [
		i,
		o,
		n,
		R
	]);
	function it(e) {
		let t = Object.fromEntries(new FormData(e));
		return "mentions" in t && (t.mentions = t.mentions ? [t.mentions] : []), "tags" in t && (t.tags = t.tags.split(",").map((e) => e.trim()).filter(Boolean)), t;
	}
	async function lt(e, t, n = null) {
		let r = e === "create" ? null : n || O?.thread;
		if (e !== "create" && !r) throw Error("Open a discussion before updating it.");
		if (!p.current && c.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Select Refresh after receipt recovery is available before submitting another command.");
		let i = JSON.stringify([
			e,
			r?.id ?? null,
			r?.version ?? null,
			t
		]);
		if (p.current && p.current.key !== i) throw Error("A previous command has an uncertain outcome. Retry the same submission before making another change.");
		let a = !!p.current;
		if (!p.current) {
			let n = {
				requestId: globalThis.crypto.randomUUID(),
				threadId: r?.id ?? null,
				expectedVersion: r?.version ?? null,
				action: e,
				record: t
			};
			p.current = {
				key: i,
				command: n
			}, c.remember(n.requestId) || Le("This browser could not save the recovery reference. Keep this tab open until the submission is confirmed.");
		}
		let o;
		try {
			o = await s.submit(p.current.command);
		} catch (e) {
			throw !a && /^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(String(e?.code || "")) && (c.clear(p.current.command.requestId), p.current = null), e;
		}
		c.clear(p.current.command.requestId), p.current = null, Le({
			follow: "Following this discussion.",
			unfollow: "Stopped following this discussion.",
			"mark-read": "Discussion marked as read.",
			"mark-unread": "Discussion marked as unread."
		}[e] || "Saved to CRM."), Ve({}), he("detail"), ue(null), Pe(!0);
		try {
			let e = await s.loadThread(o.threadId);
			R() && ue(e);
		} catch {
			R() && (he("feed"), se([]), le(null), Le("Saved to CRM. Refresh to load the committed record."));
		} finally {
			R() && Pe(!1);
		}
	}
	async function mt(e, t = "") {
		if (!_.current && R()) {
			_.current = !0, Fe(!0), Le("");
			try {
				await e();
			} catch (e) {
				if (R()) {
					let n = String(e?.code || ""), r = e?.message || "INTRACOM request failed.";
					[
						"42501",
						"28000",
						"P0002"
					].includes(n) ? (D(null), ue(null), se([]), le(null), me(null), fe(null), he("feed"), j({ groupOnly: !0 }), p.current = null, Le(r)) : t ? Ve((e) => ({
						...e,
						[t]: r
					})) : Le(r);
				}
			} finally {
				_.current = !1, R() && Fe(!1);
			}
		}
	}
	function xt(e, t = "") {
		Qe() || mt(async () => {
			if (Ve({}), he(e), e === "feed") {
				_e("All Departments");
				let e = { groupOnly: !0 };
				j(e), await $e(e);
			} else e === "toolbox" ? await et(P, N) : e === "departments" ? (ve(""), se([]), le(null)) : e === "new" ? (t && Se(t), we(""), Ee("")) : e === "reports" && E?.canReport && await tt(I);
		});
	}
	function Ct(e) {
		Qe() || mt(async () => {
			_e(e);
			let t = { groupOnly: e === "All Departments" };
			if (e === "My Department") {
				if (!Ke?.departmentId) {
					j(t), se([]), le(null);
					return;
				}
				t = {
					departmentId: Ke.departmentId,
					groupOnly: !1
				};
			} else e === "Assigned to Me" ? t = {
				ownerId: Ke?.id || "",
				groupOnly: !1
			} : e === "Closed" && (t = {
				status: "Closed",
				groupOnly: !1
			});
			j(t), await $e(t);
		});
	}
	function Tt(e) {
		Qe() || mt(async () => {
			ve(e), he("departments");
			let t = {
				departmentId: e,
				groupOnly: !1
			};
			j(t), await $e(t);
		});
	}
	function Et(e) {
		Qe() || mt(async () => {
			ye(e);
			let t = {
				...P,
				status: e,
				groupOnly: !0
			};
			j(t), await $e(t);
		});
	}
	function Dt(e, t) {
		t.preventDefault();
		let n = it(t.currentTarget);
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
		].includes(e) ? Qe() : mt(async () => {
			if (e === "filter") {
				let e = {
					...n,
					groupOnly: !n.departmentId && ge === "All Departments"
				};
				if (ge === "My Department") {
					if (!Ke?.departmentId) {
						se([]), le(null);
						return;
					}
					e = {
						...e,
						departmentId: Ke.departmentId
					};
				} else ge === "Assigned to Me" ? e = {
					...e,
					ownerId: Ke?.id || ""
				} : ge === "Closed" && (e = {
					...e,
					status: "Closed"
				});
				j(e), await $e(e);
			} else if (e === "toolbox") {
				let e = {
					departmentId: n.departmentId || null,
					ownerId: n.ownerId || null
				};
				F(e), await et(e, N);
			} else if (e === "report") {
				let e = {
					start: n.start,
					end: n.end,
					departmentId: n.departmentId || null,
					company: n.company || null
				};
				be(e), await tt(e);
			} else await lt(e, n);
		}, e);
	}
	function Ot() {
		He || c.pending().length > 0 ? mt(async () => {
			if (!await z() || !R()) return;
			let e = await s.loadDirectory();
			R() && (D(e), await nt(e));
		}) : Qe() || mt(async () => {
			let e = await s.loadDirectory();
			R() && (D(e), await nt(e), Le("Native CRM data refreshed."));
		});
	}
	function kt(e, t = "") {
		Qe() || mt(async () => {
			Pe(!0), Oe(""), Ae("");
			try {
				let n = await s.loadThread(e);
				if (!R()) return;
				ue(n), he("detail"), T(t || ""), n.personalState?.isUnread && await lt("mark-read", {}, n.thread);
			} finally {
				R() && Pe(!1);
			}
		});
	}
	function At() {
		Qe() || mt(async () => {
			await $e(A, !0);
		});
	}
	function jt(e) {
		Dt("toolbox", e);
	}
	function Mt(e) {
		Dt("report", e);
	}
	function Nt(e = oe) {
		return (0, r.createElement)(bt, {
			items: e,
			people: Ge,
			departments: We,
			onOpen: kt
		});
	}
	function Pt() {
		let e = ne.map((e) => ({
			status: e,
			count: oe.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: "Find discussions, track active work and keep cross-team actions moving.",
			actions: B.length > 0 ? (0, r.createElement)(u, {
				variant: "primary",
				onClick: () => xt("new")
			}, (0, r.createElement)(l, {
				name: "plus",
				size: 16
			}), "New thread") : null
		}), (0, r.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Discussion feed views"
		}, (0, r.createElement)("div", { className: "ic-ui-section-nav__list" }, st.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: ge === e ? "secondary" : "ghost",
			className: "ic-ui-section-nav__item",
			"aria-current": ge === e ? "page" : void 0,
			onClick: () => Ct(e)
		}, e)))), (0, r.createElement)("div", { className: "ic-metric-row" }, e.map((e) => (0, r.createElement)(u, {
			key: e.status,
			variant: A.status === e.status ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => {
				if (Qe()) return;
				let t = {
					...A,
					status: A.status === e.status ? "" : e.status
				};
				j(t), mt(() => $e(t));
			}
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e.status), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, e.count)))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)(yt, {
			key: ge + ":" + JSON.stringify(A),
			kind: "filter",
			onSubmit: (e) => Dt("filter", e),
			error: Be.filter,
			busy: L,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(gt, {
			name: "query",
			label: "Search",
			value: A.query || "",
			placeholder: "Search discussions…"
		}), (0, r.createElement)(V, {
			name: "departmentId",
			label: "Department",
			options: We,
			value: A.departmentId || "",
			emptyLabel: "All departments"
		}), (0, r.createElement)(V, {
			name: "type",
			label: "Type",
			options: ee,
			value: A.type || "",
			emptyLabel: "All types"
		}), (0, r.createElement)(V, {
			name: "priority",
			label: "Priority",
			options: te,
			value: A.priority || "",
			emptyLabel: "All priorities"
		}), (0, r.createElement)(V, {
			name: "status",
			label: "Status",
			options: ne,
			value: A.status || "",
			emptyLabel: "All statuses"
		}), (0, r.createElement)(V, {
			name: "ownerId",
			label: "Owner",
			options: Ge,
			value: A.ownerId || "",
			emptyLabel: "All owners"
		}), (0, r.createElement)(gt, {
			name: "start",
			label: "From",
			value: A.start || "",
			type: "date"
		}), (0, r.createElement)(gt, {
			name: "end",
			label: "To",
			value: A.end || "",
			type: "date"
		}), (0, r.createElement)(V, {
			name: "sort",
			label: "Sort",
			options: ct,
			value: A.sort || "latest"
		})))), Nt(), ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			onClick: At,
			disabled: L
		}, (0, r.createElement)(l, {
			name: "chevron-right",
			size: 16
		}), "Load more")) : null);
	}
	function Ft() {
		return qe ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Create a persistent discussion in an available native workspace."
		}), (0, r.createElement)(h, { title: "Discussion details" }, (0, r.createElement)(yt, {
			kind: "create",
			onSubmit: (e) => Dt("create", e),
			error: Be.create,
			busy: L,
			submitLabel: "Publish thread",
			submitIcon: "send"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(V, {
			name: "type",
			label: "Type",
			options: ee,
			value: "Topic"
		}), (0, r.createElement)(V, {
			name: "departmentId",
			label: "Owning workspace",
			options: B,
			value: qe,
			onChange: (e) => {
				Se(e.target.value), we(""), Ee("");
			}
		}), (0, r.createElement)(V, {
			name: "priority",
			label: "Priority",
			options: te,
			value: "Normal"
		}), (0, r.createElement)(V, {
			name: "ownerId",
			label: "Owner (optional)",
			options: Xe(qe),
			value: Ce,
			emptyLabel: "Unassigned",
			onChange: (e) => we(e.target.value)
		}), (0, r.createElement)(gt, {
			name: "targetDate",
			label: "Target date",
			type: "date"
		})), (0, r.createElement)(gt, {
			name: "title",
			label: "Title",
			required: !0
		}), (0, r.createElement)(_t, {
			name: "body",
			label: "Description"
		}), (0, r.createElement)(vt, null, (0, r.createElement)(gt, {
			name: "tags",
			label: "Tags (comma separated)"
		}), (0, r.createElement)(gt, {
			name: "nextAction",
			label: "Next action"
		}), (0, r.createElement)(V, {
			name: "mentions",
			label: "Mention participant",
			options: Ze(qe),
			value: Te,
			emptyLabel: "No mention",
			onChange: (e) => Ee(e.target.value)
		}), (0, r.createElement)(gt, {
			name: "relatedThreadId",
			label: "Related thread ID (optional)"
		})), (0, r.createElement)("p", { className: "ic-audience-note" }, qe === "HR" ? "Restricted HR workspace" : "Visible to APSGroup members")))) : (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Start a discussion in an available workspace."
		}), (0, r.createElement)(v, {
			title: "No posting workspace available",
			description: "This account does not have a native posting workspace in the current directory projection."
		}));
	}
	function It() {
		if (Ne || !O) return (0, r.createElement)(y, { label: "Loading discussion details…" });
		let e = O.thread, t = new Set(O.actions || []), n = (e) => t.has(e), i = O.personalState || {}, a = e.status === "Closed", o = O.replies.filter((e) => !e.hidden), s = We.filter((t) => t.id !== e.department_id && t.id === "HR" == (e.department_id === "HR")), c = O.resolutions.at(-1), d = (t) => O.canReassign ? (0, r.createElement)(V, {
			id: "ic-native-" + t + "-ownerId",
			name: "ownerId",
			label: "Owner",
			options: Xe(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Unassigned"
		}) : null;
		return (0, r.createElement)("div", {
			className: "ic-page-stack",
			key: e.id + ":" + e.version
		}, (0, r.createElement)("div", { className: "ic-detail-back" }, (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => xt("feed")
		}, (0, r.createElement)(l, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, r.createElement)(g, {
			eyebrow: e.reference + " / " + Ye(e.department_id),
			title: e.title,
			description: "Review the original post, replies and recorded workflow activity.",
			actions: (0, r.createElement)("div", { className: "ic-inline-actions" }, O.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => mt(() => lt(i.isFollowing ? "unfollow" : "follow", {}, e)),
				disabled: L
			}, (0, r.createElement)(l, {
				name: "bookmark",
				size: 15
			}), i.isFollowing ? "Following" : "Follow") : null, O.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => mt(() => lt(i.isUnread ? "mark-read" : "mark-unread", {}, e)),
				disabled: L
			}, (0, r.createElement)(l, {
				name: i.isUnread ? "mail-check" : "mail",
				size: 15
			}), i.isUnread ? "Mark read" : "Mark unread") : null, n("pin") ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => mt(() => lt("pin", {})),
				disabled: L
			}, (0, r.createElement)(l, {
				name: "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread") : null)
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Author: " + pt(e.author_id, e.author_snapshot, Ge)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Owner: " + pt(e.owner_id, null, Ge)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Due: " + (e.target_date || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + Ye(e.department_id) + " · " + e.thread_type + " · " + e.priority + " · " + e.status), a ? (0, r.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : null, (0, r.createElement)("div", { className: "ic-detail-layout" }, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: "Thread overview" }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, ft(e.created_at))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, ft(e.last_activity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, pt(e.owner_id, null, Ge))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.target_date || "Not set"))), (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(ht, { value: e.body })), e.related_thread_id ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => kt(e.related_thread_id)
		}, "Open related thread") : null, e.next_action ? (0, r.createElement)("p", { className: "ic-next-action" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.next_action) : null, e.waiting_on ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waiting_on + " for " + e.waiting_for + " · Since " + dt(e.waiting_since)) : null, O.revisionCount ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Edited · " + O.revisionCount + " prior revision(s)") : null), c ? (0, r.createElement)(h, { title: "Latest resolution" }, (0, r.createElement)(m, { status: c.outcome }), (0, r.createElement)("p", null, c.summary), c.duplicateThreadId ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => kt(c.duplicateThreadId)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(St, {
			detail: O,
			people: Ge
		}), (0, r.createElement)(h, {
			title: "Resolution history",
			description: "Recorded outcomes for this discussion."
		}, O.resolutions.length ? O.resolutions.map((e) => (0, r.createElement)("article", {
			key: e.version,
			className: "ic-resolution-entry",
			tabIndex: -1,
			"data-native-target": String(e.version)
		}, (0, r.createElement)("strong", null, e.outcome + " · " + ft(e.closedAt)), (0, r.createElement)("p", null, e.summary), e.credited ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Credited: " + e.credited.name) : null)) : (0, r.createElement)(v, {
			title: "No resolution recorded",
			description: "A resolution will appear here when the thread is closed."
		}))), (0, r.createElement)("aside", { className: "ic-detail-aside" }, (0, r.createElement)(h, { title: "Discussion" }, (0, r.createElement)("p", { className: "ic-muted-copy" }, o.length + " visible replies"), o.length ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Replies are shown in the activity timeline.") : (0, r.createElement)(v, {
			title: "No replies yet",
			description: "Replies will appear here after they are posted."
		})), n("reply") && !a ? (0, r.createElement)(h, { title: "Post a reply" }, (0, r.createElement)(yt, {
			kind: "reply",
			onSubmit: (e) => Dt("reply", e),
			error: Be.reply,
			busy: L,
			submitLabel: "Post reply",
			submitIcon: "send"
		}, (0, r.createElement)(_t, {
			id: "ic-native-reply-body",
			name: "body",
			label: "Reply"
		}), (0, r.createElement)(V, {
			name: "quotedReplyId",
			label: "Quote reply",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "No quote"
		}), (0, r.createElement)(V, {
			name: "mentions",
			label: "Mention participant",
			options: Ze(e.department_id),
			emptyLabel: "No mention"
		}))) : null, n("edit") ? (0, r.createElement)(h, { title: "Edit description" }, (0, r.createElement)(yt, {
			kind: "edit",
			onSubmit: (e) => Dt("edit", e),
			error: Be.edit,
			busy: L,
			submitLabel: "Save revision"
		}, (0, r.createElement)(_t, {
			id: "ic-native-edit-body",
			name: "body",
			label: "Description",
			value: e.body
		}))) : null, n("hide-reply") && o.length ? (0, r.createElement)(h, { title: "Moderate reply" }, (0, r.createElement)(yt, {
			kind: "hide-reply",
			onSubmit: (e) => Dt("hide-reply", e),
			error: Be["hide-reply"],
			busy: L,
			submitLabel: "Hide reply"
		}, (0, r.createElement)(V, {
			name: "replyId",
			label: "Reply to moderate",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "Choose reply",
			required: !0
		}), (0, r.createElement)(_t, {
			name: "reason",
			label: "Moderation reason"
		}))) : null, n("update") ? (0, r.createElement)(h, { title: "Update workflow" }, (0, r.createElement)(yt, {
			kind: "update",
			onSubmit: (e) => Dt("update", e),
			error: Be.update,
			busy: L,
			submitLabel: "Save progress"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(V, {
			id: "ic-native-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(V, {
			id: "ic-native-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), d("update"), (0, r.createElement)(gt, {
			id: "ic-native-update-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}), (0, r.createElement)(gt, {
			name: "nextAction",
			label: "Next action",
			value: e.next_action || ""
		}), (0, r.createElement)(gt, {
			name: "waitingOn",
			label: "Waiting on",
			value: e.waiting_on || ""
		}), (0, r.createElement)(gt, {
			name: "waitingFor",
			label: "Input needed",
			value: e.waiting_for || ""
		})))) : null, n("transfer") ? (0, r.createElement)(h, { title: "Transfer workspace" }, (0, r.createElement)(yt, {
			kind: "transfer",
			onSubmit: (e) => Dt("transfer", e),
			error: Be.transfer,
			busy: L,
			submitLabel: "Transfer thread",
			submitIcon: "arrow-left-right"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(V, {
			id: "ic-native-transfer-departmentId",
			name: "departmentId",
			label: "Destination workspace",
			options: s,
			value: Je,
			emptyLabel: "Choose destination",
			onChange: (e) => {
				Oe(e.target.value), Ae("");
			},
			required: !0
		}), (0, r.createElement)(V, {
			id: "ic-native-transfer-ownerId",
			name: "ownerId",
			label: "Destination owner",
			options: Xe(Je),
			value: ke,
			emptyLabel: "Destination triage queue",
			onChange: (e) => Ae(e.target.value)
		})))) : null, n("request-close") ? (0, r.createElement)(h, { title: "Request closure" }, (0, r.createElement)(yt, {
			kind: "request-close",
			onSubmit: (e) => Dt("request-close", e),
			error: Be["request-close"],
			busy: L,
			submitLabel: "Request closure"
		}, (0, r.createElement)(V, {
			id: "ic-native-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(_t, {
			id: "ic-native-request-close-summary",
			name: "summary",
			label: "Proposed resolution"
		}))) : null, n("close") ? (0, r.createElement)(h, { title: "Close discussion" }, (0, r.createElement)(yt, {
			kind: "close",
			onSubmit: (e) => Dt("close", e),
			error: Be.close,
			busy: L,
			submitLabel: "Close thread"
		}, (0, r.createElement)(V, {
			id: "ic-native-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(_t, {
			id: "ic-native-close-summary",
			name: "summary",
			label: "Resolution summary"
		}), (0, r.createElement)(gt, {
			name: "duplicateThreadId",
			label: "Canonical duplicate thread ID"
		}), (0, r.createElement)(V, {
			name: "creditedId",
			label: "Credited employee",
			options: Ze(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(gt, {
			name: "overrideReason",
			label: "Attribution override reason"
		}))) : null, n("request-reopen") ? (0, r.createElement)(h, { title: "Request reopening" }, (0, r.createElement)(yt, {
			kind: "request-reopen",
			onSubmit: (e) => Dt("request-reopen", e),
			error: Be["request-reopen"],
			busy: L,
			submitLabel: "Request reopening"
		}, (0, r.createElement)(_t, {
			id: "ic-native-request-reopen-reason",
			name: "reason",
			label: "Reason for requesting reopening"
		}))) : null, n("reopen") ? (0, r.createElement)(h, { title: "Reopen discussion" }, (0, r.createElement)(yt, {
			kind: "reopen",
			onSubmit: (e) => Dt("reopen", e),
			error: Be.reopen,
			busy: L,
			submitLabel: "Reopen thread",
			submitIcon: "rotate-ccw"
		}, (0, r.createElement)(_t, {
			id: "ic-native-reopen-reason",
			name: "reason",
			label: "Reopening reason"
		}), d("reopen"), (0, r.createElement)(gt, {
			id: "ic-native-reopen-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}))) : null)));
	}
	function Lt() {
		return de ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Live workload counts from the native discussion repository. Scheduled snapshots are not available."
		}), (0, r.createElement)(h, {
			title: "Workload scope",
			description: "Filter live counts and the selected status queue."
		}, (0, r.createElement)(yt, {
			kind: "toolbox",
			onSubmit: jt,
			error: Be.toolbox,
			busy: L,
			submitLabel: "Apply scope",
			submitIcon: "activity"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(V, {
			name: "departmentId",
			label: "Workspace",
			options: We.filter((e) => e.id !== "HR"),
			value: P.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(V, {
			name: "ownerId",
			label: "Owner",
			options: Ge,
			value: P.ownerId || "",
			emptyLabel: "All owners"
		})))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ne.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: N === e ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => Et(e),
			disabled: L
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), " · ", (0, r.createElement)("strong", { className: "ic-metric-card__value" }, de.counts?.[e] ?? 0)))), (0, r.createElement)("div", { className: "ic-metric-row" }, [
			["High priority", de.highPriority ?? 0],
			["Due / overdue", de.dueOrOverdue ?? 0],
			["Unassigned", de.unassigned ?? 0]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)("strong", { className: "ic-metric-card__value" }, t)))), (0, r.createElement)(h, { title: N + " queue" }, Nt(), ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: At,
			disabled: L
		}, "Load more")) : null)) : (0, r.createElement)(y, { label: "Loading Daily Toolbox…" });
	}
	function Rt() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: "Browse real native discussions in the departments available to the signed CRM account."
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, We.map((e) => (0, r.createElement)(u, {
			key: e.id,
			variant: M === e.id ? "primary" : "secondary",
			className: "ic-department-tile",
			onClick: () => Tt(e.id),
			disabled: L
		}, (0, r.createElement)(l, {
			name: "building",
			size: 17
		}), (0, r.createElement)("span", null, e.name), (0, r.createElement)(d, { tone: e.canPost ? "success" : "neutral" }, e.canPost ? "Can post" : "Read")))), M ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, Ye(M)), B.some((e) => e.id === M) ? (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => xt("new", M)
		}, (0, r.createElement)(l, {
			name: "plus",
			size: 15
		}), "New thread in this department") : null), ...[
			["Pinned threads", oe.filter((e) => e.pinned)],
			["Active threads", oe.filter((e) => !e.pinned && e.status !== "Closed")],
			["Closed threads", oe.filter((e) => !e.pinned && e.status === "Closed")]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)(bt, {
			items: t,
			people: Ge,
			departments: We,
			onOpen: kt
		}))), ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: At,
			disabled: L
		}, "Load more")) : null) : (0, r.createElement)(v, {
			title: "Select a department",
			description: "Choose a department to view its pinned, active and closed discussions."
		}));
	}
	function zt(e, t) {
		return (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", { key: e }, e)))), (0, r.createElement)("tbody", null, t.length ? t.map((e, t) => (0, r.createElement)("tr", { key: t }, e.map((e, t) => (0, r.createElement)("td", { key: t }, e ?? "—")))) : (0, r.createElement)("tr", null, (0, r.createElement)("td", { colSpan: e.length }, "No activity in this reporting range.")))));
	}
	function Bt() {
		if (!E?.canReport) return (0, r.createElement)(v, {
			title: "Management Reports unavailable",
			description: "The native repository did not provide the reporting capability for this account."
		});
		if (!pe) return (0, r.createElement)(y, { label: "Loading Management Reports…" });
		let e = pe.people || [], t = [
			["Most Active Users", "total"],
			["Most Thread Creators", "threads"],
			["Most Replies", "replies"]
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / ANALYTICS",
			title: "Management Reports",
			description: "Published group activity. HR is excluded; office attribution and Monthly Top 3 finalization are not available."
		}), (0, r.createElement)(h, { title: "Reporting filters" }, (0, r.createElement)(yt, {
			kind: "report",
			onSubmit: Mt,
			error: Be.report,
			busy: L,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(vt, null, (0, r.createElement)(gt, {
			name: "start",
			label: "Start",
			value: I.start,
			type: "date",
			required: !0
		}), (0, r.createElement)(gt, {
			name: "end",
			label: "End",
			value: I.end,
			type: "date",
			required: !0
		}), (0, r.createElement)(V, {
			name: "departmentId",
			label: "Workspace",
			options: We.filter((e) => e.id !== "HR"),
			value: I.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(V, {
			name: "company",
			label: "Company",
			options: [...new Set(Ge.map((e) => e.company).filter(Boolean))],
			value: I.company || "",
			emptyLabel: "All companies"
		})))), (0, r.createElement)("p", { className: "ic-report-summary" }, (pe.contributors ?? 0) + " distinct contributors · Refreshed " + ft(pe.refreshedAt)), (0, r.createElement)(h, { title: "Weekly activity" }, zt([
			"Week starting",
			"Threads",
			"Replies"
		], (pe.weekly || []).map((e) => [
			e.week,
			e.threads,
			e.replies
		]))), t.map(([t, n]) => (0, r.createElement)(h, {
			key: n,
			title: t
		}, zt([
			"Employee",
			"Threads",
			"Replies",
			"Total"
		], [...e].sort((e, t) => t[n] - e[n] || e.name.localeCompare(t.name) || String(e.author_id || "").localeCompare(String(t.author_id || ""))).map((e) => [
			e.name,
			e.threads,
			e.replies,
			e.total
		])))), (0, r.createElement)(h, { title: "Participation by Department" }, zt([
			"Department",
			"Threads",
			"Replies",
			"Contributors"
		], (pe.departments || []).map((e) => [
			Ye(e.department_id),
			e.threads,
			e.replies,
			e.contributors
		]))));
	}
	function Vt() {
		return k === "feed" ? Pt() : k === "toolbox" ? Lt() : k === "departments" ? Rt() : k === "new" ? Ft() : k === "detail" ? It() : k === "reports" ? Bt() : (0, r.createElement)(v, { title: "Page unavailable" });
	}
	if (je && !E) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(y, { label: "Loading native INTRACOM data…" }));
	if (Re) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(b, {
		title: "Native INTRACOM could not load",
		description: Re,
		onRetry: () => w((e) => e + 1),
		retryLabel: "Retry INTRACOM"
	}));
	let Ht = k === "detail" ? { label: "Thread detail" } : ot.find((e) => e.id === k) || ot[0], H = ot.filter((e) => (e.id !== "reports" || E?.canReport) && (e.id !== "new" || B.length > 0));
	return (0, r.createElement)("section", {
		ref: x,
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native",
		"aria-busy": L ? "true" : "false"
	}, (0, r.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, r.createElement)("div", { className: "ic-portal__brand" }, (0, r.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "INTRACOM"), (0, r.createElement)("span", null, "Internal communications"))), (0, r.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, H.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: k === e.id ? "secondary" : "ghost",
		className: "ic-portal__nav-item" + (k === e.id ? " is-active" : ""),
		"aria-current": k === e.id ? "page" : void 0,
		onClick: () => xt(e.id),
		disabled: L
	}, (0, r.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: e.icon,
		size: 18
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label)))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("span", null, Ke?.name || "Signed in employee"), (0, r.createElement)(d, { tone: "success" }, "Native CRM data"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Work Management"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, Ht.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, "Signed in as " + (Ke?.name || "employee")), (0, r.createElement)(u, {
		variant: "secondary",
		size: "small",
		onClick: Ot,
		disabled: L
	}, (0, r.createElement)(l, {
		name: "rotate-ccw",
		size: 15
	}), wt(Ie)), B.length > 0 ? (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => xt("new"),
		disabled: L
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread") : null)), (0, r.createElement)("div", {
		className: "ic-portal__notice",
		role: "status",
		"aria-live": "polite"
	}, Ie || "Native CRM data · Changes are saved to the CRM."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Vt()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Native repository integration.")));
}
function wt(e) {
	return e === "Native CRM data refreshed." ? "Refreshed" : "Refresh";
}
// frontend/apps/Intracom/ui/IntracomApp.js
var Tt = class extends r.Component {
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
		return this.state.error ? (0, r.createElement)(b, {
			title: "INTRACOM could not render",
			description: this.state.error.message || "The portal interface encountered an unexpected error.",
			onRetry: this.props.onRetry,
			retryLabel: "Retry INTRACOM"
		}) : this.props.children;
	}
};
function Et({ mode: e, props: t = {}, onReady: n }) {
	let [i, a] = (0, r.useState)(0);
	(0, r.useEffect)(() => {
		e !== "native" && n?.();
	}, [e, n]);
	function o() {
		a((e) => e + 1);
	}
	let s;
	return s = e === "demo" ? (0, r.createElement)(Xe, { accountId: t.accountId || "" }) : e === "native" ? (0, r.createElement)(Ct, {
		...t,
		onReady: n,
		key: i
	}) : (0, r.createElement)(b, {
		title: "INTRACOM mode unavailable",
		description: "The requested INTRACOM application mode is not supported.",
		onRetry: o,
		retryLabel: "Retry INTRACOM"
	}), (0, r.createElement)("div", {
		className: "ic-react-root",
		"data-ic-react-root": "",
		"data-mode": e,
		"aria-busy": e === "native" ? void 0 : "false"
	}, (0, r.createElement)(Tt, {
		resetKey: i,
		onRetry: o,
		onReady: n
	}, s));
}
// node_modules/scheduler/cjs/scheduler.production.js
var Dt = /* @__PURE__ */ e(((e) => {
	function t(e, t) {
		var n = e.length;
		e.push(t);
		a: for (; 0 < n;) {
			var r = n - 1 >>> 1, a = e[r];
			if (0 < i(a, t)) e[r] = t, e[n] = a, n = r;
			else break a;
		}
	}
	function n(e) {
		return e.length === 0 ? null : e[0];
	}
	function r(e) {
		if (e.length === 0) return null;
		var t = e[0], n = e.pop();
		if (n !== t) {
			e[0] = n;
			a: for (var r = 0, a = e.length, o = a >>> 1; r < o;) {
				var s = 2 * (r + 1) - 1, c = e[s], l = s + 1, u = e[l];
				if (0 > i(c, n)) l < a && 0 > i(u, c) ? (e[r] = u, e[l] = n, r = l) : (e[r] = c, e[s] = n, r = s);
				else if (l < a && 0 > i(u, n)) e[r] = u, e[l] = n, r = l;
				else break a;
			}
		}
		return t;
	}
	function i(e, t) {
		var n = e.sortIndex - t.sortIndex;
		return n === 0 ? e.id - t.id : n;
	}
	if (e.unstable_now = void 0, typeof performance == "object" && typeof performance.now == "function") {
		var a = performance;
		e.unstable_now = function() {
			return a.now();
		};
	} else {
		var o = Date, s = o.now();
		e.unstable_now = function() {
			return o.now() - s;
		};
	}
	var c = [], l = [], u = 1, d = null, f = 3, p = !1, m = !1, h = !1, g = !1, _ = typeof setTimeout == "function" ? setTimeout : null, v = typeof clearTimeout == "function" ? clearTimeout : null, y = typeof setImmediate < "u" ? setImmediate : null;
	function b(e) {
		for (var i = n(l); i !== null;) {
			if (i.callback === null) r(l);
			else if (i.startTime <= e) r(l), i.sortIndex = i.expirationTime, t(c, i);
			else break;
			i = n(l);
		}
	}
	function x(e) {
		if (h = !1, b(e), !m) {
			if (n(c) !== null) m = !0, ee || (ee = !0, ie());
			else {
				var t = n(l);
				t !== null && T(x, t.startTime - e);
			}
		}
	}
	var ee = !1, te = -1, ne = 5, S = -1;
	function re() {
		return g ? !0 : !(e.unstable_now() - S < ne);
	}
	function C() {
		if (g = !1, ee) {
			var t = e.unstable_now();
			S = t;
			var i = !0;
			try {
				a: {
					m = !1, h && (h = !1, v(te), te = -1), p = !0;
					var a = f;
					try {
						b: {
							for (b(t), d = n(c); d !== null && !(d.expirationTime > t && re());) {
								var o = d.callback;
								if (typeof o == "function") {
									d.callback = null, f = d.priorityLevel;
									var s = o(d.expirationTime <= t);
									if (t = e.unstable_now(), typeof s == "function") {
										d.callback = s, b(t), i = !0;
										break b;
									}
									d === n(c) && r(c), b(t);
								} else r(c);
								d = n(c);
							}
							if (d !== null) i = !0;
							else {
								var u = n(l);
								u !== null && T(x, u.startTime - t), i = !1;
							}
						}
						break a;
					} finally {
						d = null, f = a, p = !1;
					}
					i = void 0;
				}
			} finally {
				i ? ie() : ee = !1;
			}
		}
	}
	var ie;
	if (typeof y == "function") ie = function() {
		y(C);
	};
	else if (typeof MessageChannel < "u") {
		var w = new MessageChannel(), ae = w.port2;
		w.port1.onmessage = C, ie = function() {
			ae.postMessage(null);
		};
	} else ie = function() {
		_(C, 0);
	};
	function T(t, n) {
		te = _(function() {
			t(e.unstable_now());
		}, n);
	}
	e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e.unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority = 2, e.unstable_cancelCallback = function(e) {
		e.callback = null;
	}, e.unstable_forceFrameRate = function(e) {
		0 > e || 125 < e ? console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported") : ne = 0 < e ? Math.floor(1e3 / e) : 5;
	}, e.unstable_getCurrentPriorityLevel = function() {
		return f;
	}, e.unstable_next = function(e) {
		switch (f) {
			case 1:
			case 2:
			case 3:
				var t = 3;
				break;
			default: t = f;
		}
		var n = f;
		f = t;
		try {
			return e();
		} finally {
			f = n;
		}
	}, e.unstable_requestPaint = function() {
		g = !0;
	}, e.unstable_runWithPriority = function(e, t) {
		switch (e) {
			case 1:
			case 2:
			case 3:
			case 4:
			case 5: break;
			default: e = 3;
		}
		var n = f;
		f = e;
		try {
			return t();
		} finally {
			f = n;
		}
	}, e.unstable_scheduleCallback = function(r, i, a) {
		var o = e.unstable_now();
		switch (typeof a == "object" && a ? (a = a.delay, a = typeof a == "number" && 0 < a ? o + a : o) : a = o, r) {
			case 1:
				var s = -1;
				break;
			case 2:
				s = 250;
				break;
			case 5:
				s = 1073741823;
				break;
			case 4:
				s = 1e4;
				break;
			default: s = 5e3;
		}
		return s = a + s, r = {
			id: u++,
			callback: i,
			priorityLevel: r,
			startTime: a,
			expirationTime: s,
			sortIndex: -1
		}, a > o ? (r.sortIndex = a, t(l, r), n(c) === null && r === n(l) && (h ? (v(te), te = -1) : h = !0, T(x, a - o))) : (r.sortIndex = s, t(c, r), m || p || (m = !0, ee || (ee = !0, ie()))), r;
	}, e.unstable_shouldYield = re, e.unstable_wrapCallback = function(e) {
		var t = f;
		return function() {
			var n = f;
			f = t;
			try {
				return e.apply(this, arguments);
			} finally {
				f = n;
			}
		};
	};
})), Ot = /* @__PURE__ */ e(((e, t) => {
	t.exports = Dt();
})), kt = /* @__PURE__ */ e(((e) => {
	var t = n();
	function r(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function i() {}
	var a = {
		d: {
			f: i,
			r: function() {
				throw Error(r(522));
			},
			D: i,
			C: i,
			L: i,
			m: i,
			X: i,
			S: i,
			M: i
		},
		p: 0,
		findDOMNode: null
	}, o = Symbol.for("react.portal"), s = Symbol.for("react.recoverable"), c = Symbol.for("react.optimistic_key");
	function l(e, t, n) {
		var r = 3 < arguments.length && arguments[3] !== void 0 ? arguments[3] : null;
		return {
			$$typeof: o,
			key: r == null ? null : r === c ? c : "" + r,
			children: e,
			containerInfo: t,
			implementation: n
		};
	}
	var u = t.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
	function d(e, t) {
		if (e === "font") return "";
		if (typeof t == "string") return t === "use-credentials" ? t : "";
	}
	e.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = a, e.browser = function(e) {
		return {
			$$typeof: s,
			_reason: e
		};
	}, e.createPortal = function(e, t) {
		var n = 2 < arguments.length && arguments[2] !== void 0 ? arguments[2] : null;
		if (!t || t.nodeType !== 1 && t.nodeType !== 9 && t.nodeType !== 11) throw Error(r(299));
		return l(e, t, null, n);
	}, e.flushSync = function(e) {
		var t = u.T, n = a.p;
		try {
			if (u.T = null, a.p = 2, e) return e();
		} finally {
			u.T = t, a.p = n, a.d.f();
		}
	}, e.preconnect = function(e, t) {
		typeof e == "string" && (t ? (t = t.crossOrigin, t = typeof t == "string" ? t === "use-credentials" ? t : "" : void 0) : t = null, a.d.C(e, t));
	}, e.prefetchDNS = function(e) {
		typeof e == "string" && a.d.D(e);
	}, e.preinit = function(e, t) {
		if (typeof e == "string" && t && typeof t.as == "string") {
			var n = t.as, r = d(n, t.crossOrigin), i = typeof t.integrity == "string" ? t.integrity : void 0, o = typeof t.fetchPriority == "string" ? t.fetchPriority : void 0;
			n === "style" ? a.d.S(e, typeof t.precedence == "string" ? t.precedence : void 0, {
				crossOrigin: r,
				integrity: i,
				fetchPriority: o
			}) : n === "script" && a.d.X(e, {
				crossOrigin: r,
				integrity: i,
				fetchPriority: o,
				nonce: typeof t.nonce == "string" ? t.nonce : void 0
			});
		}
	}, e.preinitModule = function(e, t) {
		if (typeof e == "string") {
			if (typeof t == "object" && t) {
				if (t.as == null || t.as === "script") {
					var n = d(t.as, t.crossOrigin);
					a.d.M(e, {
						crossOrigin: n,
						integrity: typeof t.integrity == "string" ? t.integrity : void 0,
						nonce: typeof t.nonce == "string" ? t.nonce : void 0,
						fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
					});
				}
			} else t ?? a.d.M(e);
		}
	}, e.preload = function(e, t) {
		if (typeof e == "string" && typeof t == "object" && t && typeof t.as == "string") {
			var n = t.as, r = d(n, t.crossOrigin);
			a.d.L(e, n, {
				crossOrigin: r,
				integrity: typeof t.integrity == "string" ? t.integrity : void 0,
				nonce: typeof t.nonce == "string" ? t.nonce : void 0,
				type: typeof t.type == "string" ? t.type : void 0,
				fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0,
				referrerPolicy: typeof t.referrerPolicy == "string" ? t.referrerPolicy : void 0,
				imageSrcSet: typeof t.imageSrcSet == "string" ? t.imageSrcSet : void 0,
				imageSizes: typeof t.imageSizes == "string" ? t.imageSizes : void 0,
				media: typeof t.media == "string" ? t.media : void 0
			});
		}
	}, e.preloadModule = function(e, t) {
		if (typeof e == "string") {
			if (t) {
				var n = d(t.as, t.crossOrigin);
				a.d.m(e, {
					as: typeof t.as == "string" && t.as !== "script" ? t.as : void 0,
					crossOrigin: n,
					integrity: typeof t.integrity == "string" ? t.integrity : void 0,
					nonce: typeof t.nonce == "string" ? t.nonce : void 0,
					fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
				});
			} else a.d.m(e);
		}
	}, e.requestFormReset = function(e) {
		a.d.r(e);
	}, e.unstable_batchedUpdates = function(e, t) {
		return e(t);
	}, e.useFormState = function(e, t, n) {
		return u.H.useFormState(e, t, n);
	}, e.useFormStatus = function() {
		return u.H.useHostTransitionStatus();
	}, e.version = "19.3.1";
})), At = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = kt();
})), jt = /* @__PURE__ */ e(((e) => {
	var t = Ot(), r = n(), i = At();
	function a(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function o(e) {
		return !(!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11);
	}
	function s(e) {
		for (var t = e, n = t; n && !n.alternate;) t = n, t.flags & 4098 && (e = t.return), n = t.return;
		for (; t.return;) t = t.return;
		return t.tag === 3 ? e : null;
	}
	function c(e) {
		if (e.tag === 13) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function l(e) {
		if (e.tag === 31) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function u(e) {
		if (s(e) !== e) throw Error(a(188));
	}
	function d(e) {
		var t = e.alternate;
		if (!t) {
			if (t = s(e), t === null) throw Error(a(188));
			return t === e ? e : null;
		}
		for (var n = e, r = t;;) {
			var i = n.return;
			if (i === null) break;
			var o = i.alternate;
			if (o === null) {
				if (r = i.return, r !== null) {
					n = r;
					continue;
				}
				break;
			}
			if (i.child === o.child) {
				for (o = i.child; o;) {
					if (o === n) return u(i), e;
					if (o === r) return u(i), t;
					o = o.sibling;
				}
				throw Error(a(188));
			}
			if (n.return !== r.return) n = i, r = o;
			else {
				for (var c = !1, l = i.child; l;) {
					if (l === n) {
						c = !0, n = i, r = o;
						break;
					}
					if (l === r) {
						c = !0, r = i, n = o;
						break;
					}
					l = l.sibling;
				}
				if (!c) {
					for (l = o.child; l;) {
						if (l === n) {
							c = !0, n = o, r = i;
							break;
						}
						if (l === r) {
							c = !0, r = o, n = i;
							break;
						}
						l = l.sibling;
					}
					if (!c) throw Error(a(189));
				}
			}
			if (n.alternate !== r) throw Error(a(190));
		}
		if (n.tag !== 3) throw Error(a(188));
		return n.stateNode.current === n ? e : t;
	}
	function f(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e;
		for (e = e.child; e !== null;) {
			if (t = f(e), t !== null) return t;
			e = e.sibling;
		}
		return null;
	}
	function p(e, t, n, r, i, a) {
		for (; e !== null;) {
			if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && n(e, r, i, a) || (e.tag !== 22 || e.memoizedState === null) && (t || e.tag !== 5 && e.tag !== 27) && p(e.child, t, n, r, i, a)) return !0;
			e = e.sibling;
		}
		return !1;
	}
	function m(e) {
		for (e = e.return; e !== null;) {
			if (e.tag === 3 || e.tag === 5 || e.tag === 27) return e;
			e = e.return;
		}
		return null;
	}
	function h(e) {
		var t = !1;
		for (e = e.return; e !== null && (e.tag === 4 && (t = !0), e.tag !== 3 && e.tag !== 5 && e.tag !== 27);) e = e.return;
		return t;
	}
	function g(e) {
		var t = [null, null], n = m(e);
		return n === null || _(t, e, n.child, { foundSelf: !1 }), t;
	}
	function _(e, t, n, r) {
		for (; n !== null;) {
			if (n === t) r.foundSelf = !0;
			else if (n.tag === 5 || n.tag === 27 || n.tag === 6) {
				if (r.foundSelf) return e[1] = n, !0;
				e[0] = n;
			} else if ((n.tag !== 22 || n.memoizedState === null) && _(e, t, n.child, r)) return !0;
			n = n.sibling;
		}
		return !1;
	}
	function v(e) {
		switch (e.tag) {
			case 5:
			case 27:
			case 6: return e.stateNode;
			case 3: return e.stateNode.containerInfo;
			default: throw Error(a(559));
		}
	}
	var y = null, b = null;
	function x(e, t, n) {
		return e === n || e === t && (y = e, !0);
	}
	function ee(e, t, n) {
		return e === n ? (b = e, !1) : e === t && (b !== null && (y = e), !0);
	}
	function te(e) {
		if (e === null) return null;
		do
			e = e === null ? null : e.return;
		while (e && e.tag !== 5 && e.tag !== 27 && e.tag !== 3);
		return e || null;
	}
	function ne(e, t, n) {
		for (var r = 0, i = e; i; i = n(i)) r++;
		i = 0;
		for (var a = t; a; a = n(a)) i++;
		for (; 0 < r - i;) e = n(e), r--;
		for (; 0 < i - r;) t = n(t), i--;
		for (; r--;) {
			if (e === t || t !== null && e === t.alternate) return e;
			e = n(e), t = n(t);
		}
		return null;
	}
	var S = Object.assign, re = Symbol.for("react.element"), C = Symbol.for("react.transitional.element"), ie = Symbol.for("react.portal"), w = Symbol.for("react.fragment"), ae = Symbol.for("react.strict_mode"), T = Symbol.for("react.profiler"), E = Symbol.for("react.consumer"), D = Symbol.for("react.context"), oe = Symbol.for("react.forward_ref"), se = Symbol.for("react.suspense"), ce = Symbol.for("react.suspense_list"), le = Symbol.for("react.memo"), O = Symbol.for("react.lazy"), ue = Symbol.for("react.activity"), de = Symbol.for("react.legacy_hidden"), fe = Symbol.for("react.memo_cache_sentinel"), pe = Symbol.for("react.view_transition"), me = Symbol.for("react.recoverable"), k = Symbol.iterator;
	function he(e) {
		return typeof e != "object" || !e ? null : (e = k && e[k] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var ge = Symbol.for("react.client.reference");
	function _e(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === ge ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case w: return "Fragment";
			case T: return "Profiler";
			case ae: return "StrictMode";
			case se: return "Suspense";
			case ce: return "SuspenseList";
			case ue: return "Activity";
			case pe: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case ie: return "Portal";
			case D: return e.displayName || "Context";
			case E: return (e._context.displayName || "Context") + ".Consumer";
			case oe:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case le: return t = e.displayName || null, t === null ? _e(e.type) || "Memo" : t;
			case O:
				t = e._payload, e = e._init;
				try {
					return _e(e(t));
				} catch {}
		}
		return null;
	}
	var A = Array.isArray, j = r.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, M = i.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, ve = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, N = [], ye = -1;
	function P(e) {
		return { current: e };
	}
	function F(e) {
		0 > ye || (e.current = N[ye], N[ye] = null, ye--);
	}
	function I(e, t) {
		ye++, N[ye] = e.current, e.current = t;
	}
	var be = P(null), xe = P(null), Se = P(null), Ce = P(null);
	function we(e, t) {
		switch (I(Se, t), I(xe, e), I(be, null), t.nodeType) {
			case 9:
			case 11:
				e = (e = t.documentElement) && (e = e.namespaceURI) ? up(e) : 0;
				break;
			default: if (e = t.tagName, t = t.namespaceURI) t = up(t), e = dp(t, e);
			else switch (e) {
				case "svg":
					e = 1;
					break;
				case "math":
					e = 2;
					break;
				default: e = 0;
			}
		}
		F(be), I(be, e);
	}
	function Te() {
		F(be), F(xe), F(Se);
	}
	function Ee(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, I(Ce, e)), t = be.current;
		var n = dp(t, e.type);
		t !== n && (I(xe, e), I(be, n));
	}
	function De(e) {
		xe.current === e && (F(be), F(xe)), Ce.current === e && (F(Ce), sh._currentValue = ve);
	}
	var Oe, ke;
	function Ae(e) {
		if (Oe === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			Oe = t && t[1] || "", ke = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + Oe + e + ke;
	}
	var je = !1;
	function Me(e, t) {
		if (!e || je) return "";
		je = !0;
		var n = Error.prepareStackTrace;
		Error.prepareStackTrace = void 0;
		try {
			var r = { DetermineComponentFrameRoot: function() {
				try {
					if (t) {
						var n = function() {
							throw Error();
						};
						if (Object.defineProperty(n.prototype, "props", { set: function() {
							throw Error();
						} }), typeof Reflect == "object" && Reflect.construct) {
							try {
								Reflect.construct(n, []);
							} catch (e) {
								var r = e;
							}
							Reflect.construct(e, [], n);
						} else {
							try {
								n.call();
							} catch (e) {
								r = e;
							}
							n = !1;
							try {
								var i = Object.getOwnPropertyDescriptor(e.prototype, "props");
								Object.defineProperty(e.prototype, "props", {
									configurable: !0,
									set: function() {
										throw Error();
									}
								}), n = !0, new e();
							} finally {
								n && (i === void 0 ? delete e.prototype.props : Object.defineProperty(e.prototype, "props", i));
							}
						}
					} else {
						try {
							throw Error();
						} catch (e) {
							r = e;
						}
						(n = e()) && typeof n.catch == "function" && n.catch(function() {});
					}
				} catch (e) {
					if (e && r && typeof e.stack == "string") return [e.stack, r.stack];
				}
				return [null, null];
			} };
			r.DetermineComponentFrameRoot.displayName = "DetermineComponentFrameRoot";
			var i = Object.getOwnPropertyDescriptor(r.DetermineComponentFrameRoot, "name");
			i && i.configurable && Object.defineProperty(r.DetermineComponentFrameRoot, "name", { value: "DetermineComponentFrameRoot" });
			var a = r.DetermineComponentFrameRoot(), o = a[0], s = a[1];
			if (o && s) {
				var c = o.split("\n"), l = s.split("\n");
				for (i = r = 0; r < c.length && !c[r].includes("DetermineComponentFrameRoot");) r++;
				for (; i < l.length && !l[i].includes("DetermineComponentFrameRoot");) i++;
				if (r === c.length || i === l.length) for (r = c.length - 1, i = l.length - 1; 1 <= r && 0 <= i && c[r] !== l[i];) i--;
				for (; 1 <= r && 0 <= i; r--, i--) if (c[r] !== l[i]) {
					if (r !== 1 || i !== 1) do
						if (r--, i--, 0 > i || c[r] !== l[i]) {
							var u = "\n" + c[r].replace(" at new ", " at ");
							return e.displayName && u.includes("<anonymous>") && (u = u.replace("<anonymous>", e.displayName)), u;
						}
					while (1 <= r && 0 <= i);
					break;
				}
			}
		} finally {
			je = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? Ae(n) : "";
	}
	function Ne(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return Ae(e.type);
			case 16: return Ae("Lazy");
			case 13: return e.child !== t && t !== null ? Ae("Suspense Fallback") : Ae("Suspense");
			case 19: return Ae("SuspenseList");
			case 0:
			case 15: return Me(e.type, !1);
			case 11: return Me(e.type.render, !1);
			case 1: return Me(e.type, !0);
			case 31: return Ae("Activity");
			case 30: return Ae("ViewTransition");
			default: return "";
		}
	}
	function Pe(e) {
		try {
			var t = "", n = null;
			do
				t += Ne(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var L = Object.prototype.hasOwnProperty, Fe = t.unstable_scheduleCallback, Ie = t.unstable_cancelCallback, Le = t.unstable_shouldYield, Re = t.unstable_requestPaint, ze = t.unstable_now, Be = t.unstable_getCurrentPriorityLevel, Ve = t.unstable_ImmediatePriority, He = t.unstable_UserBlockingPriority, Ue = t.unstable_NormalPriority, R = t.unstable_LowPriority, z = t.unstable_IdlePriority, We = t.log, Ge = t.unstable_setDisableYieldValue, Ke = null, B = null;
	function qe(e) {
		if (typeof We == "function" && Ge(e), B && typeof B.setStrictMode == "function") try {
			B.setStrictMode(Ke, e);
		} catch {}
	}
	var Je = Math.clz32 ? Math.clz32 : Ze, Ye = Math.log, Xe = Math.LN2;
	function Ze(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - (Ye(e) / Xe | 0) | 0;
	}
	var Qe = 256, $e = 262144, et = 4194304;
	function tt(e) {
		var t = e & 42;
		if (t !== 0) return t;
		switch (e & -e) {
			case 1: return 1;
			case 2: return 2;
			case 4: return 4;
			case 8: return 8;
			case 16: return 16;
			case 32: return 32;
			case 64: return 64;
			case 128: return 128;
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072: return e & -e;
			case 262144:
			case 524288:
			case 1048576:
			case 2097152: return e & 3932160;
			case 4194304:
			case 8388608:
			case 16777216:
			case 33554432: return e & 62914560;
			case 67108864: return 67108864;
			case 134217728: return 134217728;
			case 268435456: return 268435456;
			case 536870912: return 536870912;
			case 1073741824: return 0;
			default: return e;
		}
	}
	function nt(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = tt(n))) : i = tt(o) : i = tt(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = tt(n))) : i = tt(o)) : i = tt(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function rt(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function it(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - Je(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function at(e, t) {
		switch (e) {
			case 1:
			case 2:
			case 4:
			case 8:
			case 64: return t + 250;
			case 16:
			case 32:
			case 128:
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072:
			case 262144:
			case 524288:
			case 1048576:
			case 2097152: return t + 5e3;
			case 4194304:
			case 8388608:
			case 16777216:
			case 33554432: return -1;
			case 67108864:
			case 134217728:
			case 268435456:
			case 536870912:
			case 1073741824: return -1;
			default: return -1;
		}
	}
	function ot() {
		var e = et;
		return et <<= 1, !(et & 62914560) && (et = 4194304), e;
	}
	function st(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function ct(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function lt(e, t, n, r, i, a) {
		var o = e.pendingLanes;
		e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
		var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
		for (n = o & ~n; 0 < n;) {
			var u = 31 - Je(n), d = 1 << u;
			s[u] = 0, c[u] = -1;
			var f = l[u];
			if (f !== null) for (l[u] = null, u = 0; u < f.length; u++) {
				var p = f[u];
				p !== null && (p.lane &= -536870913);
			}
			n &= ~d;
		}
		r !== 0 && ut(e, r, 0), a !== 0 && i === 0 && e.tag !== 0 && (e.suspendedLanes |= a & ~(o & ~t));
	}
	function ut(e, t, n) {
		e.pendingLanes |= t, e.suspendedLanes &= ~t;
		var r = 31 - Je(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function dt(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - Je(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function ft(e, t) {
		var n = t & -t;
		return n = n & 42 ? 1 : pt(n), (n & (e.suspendedLanes | t)) === 0 ? n : 0;
	}
	function pt(e) {
		switch (e) {
			case 2:
				e = 1;
				break;
			case 8:
				e = 4;
				break;
			case 32:
				e = 16;
				break;
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072:
			case 262144:
			case 524288:
			case 1048576:
			case 2097152:
			case 4194304:
			case 8388608:
			case 16777216:
			case 33554432:
				e = 128;
				break;
			case 268435456:
				e = 134217728;
				break;
			default: e = 0;
		}
		return e;
	}
	function mt(e) {
		return e &= -e, 2 < e ? 8 < e ? e & 134217727 ? 32 : 268435456 : 8 : 2;
	}
	function ht() {
		var e = M.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function gt(e, t) {
		var n = M.p;
		try {
			return M.p = e, t();
		} finally {
			M.p = n;
		}
	}
	var V = Math.random().toString(36).slice(2), _t = "__reactFiber$" + V, vt = "__reactProps$" + V, yt = "__reactContainer$" + V, bt = "__reactEvents$" + V, xt = "__reactListeners$" + V, St = "__reactHandles$" + V, Ct = "__reactResources$" + V, wt = "__reactMarker$" + V, Tt = "__reactLoad$" + V;
	function Et(e) {
		delete e[_t], delete e[vt], delete e[xt], delete e[St];
	}
	function Dt(e) {
		var t;
		if (t = e[_t]) return t;
		for (var n = e.parentNode; n;) {
			if (t = n[yt] || n[_t]) {
				if (n = t.alternate, t.child !== null || n !== null && n.child !== null) for (e = fm(e); e !== null;) {
					if (n = e[_t]) return n;
					e = fm(e);
				}
				return t;
			}
			e = n, n = e.parentNode;
		}
		return null;
	}
	function kt(e) {
		if (e = e[_t] || e[yt]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function jt(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(a(33));
	}
	function Mt(e) {
		var t = e[Ct];
		return t ||= e[Ct] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function Nt(e) {
		e[wt] = !0;
	}
	function Pt(e) {
		e[Tt] = void 0;
	}
	var Ft = /* @__PURE__ */ new Set(), It = {};
	function Lt(e, t) {
		Rt(e, t), Rt(e + "Capture", t);
	}
	function Rt(e, t) {
		for (It[e] = t, e = 0; e < t.length; e++) Ft.add(t[e]);
	}
	var zt = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), Bt = {}, Vt = {};
	function Ht(e) {
		return L.call(Vt, e) ? !0 : L.call(Bt, e) ? !1 : zt.test(e) ? Vt[e] = !0 : (Bt[e] = !0, !1);
	}
	var H = !1;
	function Ut() {
		var e = H;
		return H = !1, e;
	}
	function Wt(e, t, n) {
		if (Ht(t)) {
			if (n === null) e.removeAttribute(t);
			else {
				switch (typeof n) {
					case "undefined":
					case "function":
					case "symbol":
						e.removeAttribute(t);
						return;
					case "boolean":
						var r = t.toLowerCase().slice(0, 5);
						if (r !== "data-" && r !== "aria-") {
							e.removeAttribute(t);
							return;
						}
				}
				e.setAttribute(t, n);
			}
		}
	}
	function Gt(e, t, n) {
		if (n === null) e.removeAttribute(t);
		else {
			switch (typeof n) {
				case "undefined":
				case "function":
				case "symbol":
				case "boolean":
					e.removeAttribute(t);
					return;
			}
			e.setAttribute(t, n);
		}
	}
	function Kt(e, t, n, r) {
		if (r === null) e.removeAttribute(n);
		else {
			switch (typeof r) {
				case "undefined":
				case "function":
				case "symbol":
				case "boolean":
					e.removeAttribute(n);
					return;
			}
			e.setAttributeNS(t, n, r);
		}
	}
	function qt(e) {
		switch (typeof e) {
			case "bigint":
			case "boolean":
			case "number":
			case "string":
			case "undefined": return e;
			case "object": return e;
			default: return "";
		}
	}
	function Jt(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function Yt(e, t, n) {
		var r = Object.getOwnPropertyDescriptor(e.constructor.prototype, t);
		if (!e.hasOwnProperty(t) && r !== void 0 && typeof r.get == "function" && typeof r.set == "function") {
			var i = r.get, a = r.set;
			return Object.defineProperty(e, t, {
				configurable: !0,
				get: function() {
					return i.call(this);
				},
				set: function(e) {
					n = "" + e, a.call(this, e);
				}
			}), Object.defineProperty(e, t, { enumerable: r.enumerable }), {
				getValue: function() {
					return n;
				},
				setValue: function(e) {
					n = "" + e;
				},
				stopTracking: function() {
					e._valueTracker = null, delete e[t];
				}
			};
		}
	}
	function Xt(e) {
		if (!e._valueTracker) {
			var t = Jt(e) ? "checked" : "value";
			e._valueTracker = Yt(e, t, "" + e[t]);
		}
	}
	function Zt(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Jt(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var Qt = /[\n"\\]/g;
	function $t(e) {
		return e.replace(Qt, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function en(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + qt(t)) : e.value !== "" + qt(t) && (e.value = "" + qt(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : nn(e, qt(n)) : o === "number" && e.value == t ? nn(e, qt(e.value)) : nn(e, qt(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + qt(s) : e.removeAttribute("name");
	}
	function tn(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				Xt(e);
				return;
			}
			n = n == null ? "" : "" + qt(n), t = t == null ? n : "" + qt(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), Xt(e);
	}
	function nn(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function rn(e, t, n, r) {
		if (e = e.options, t) {
			t = {};
			for (var i = 0; i < n.length; i++) t["$" + n[i]] = !0;
			for (n = 0; n < e.length; n++) i = t.hasOwnProperty("$" + e[n].value), e[n].selected !== i && (e[n].selected = i), i && r && (e[n].defaultSelected = !0);
		} else {
			for (n = "" + qt(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function an(e, t, n) {
		t != null && (t = "" + qt(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + qt(n);
	}
	function on(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(a(92));
				if (A(r)) {
					if (1 < r.length) throw Error(a(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = qt(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), Xt(e);
	}
	function sn(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var cn = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function ln(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || cn.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function un(e, t, n) {
		if (t != null && typeof t != "object") throw Error(a(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", H = !0);
			for (var i in t) r = t[i], t.hasOwnProperty(i) && n[i] !== r && (ln(e, i, r), H = !0);
		} else for (var o in t) t.hasOwnProperty(o) && ln(e, o, t[o]);
	}
	function dn(e) {
		if (e.indexOf("-") === -1) return !1;
		switch (e) {
			case "annotation-xml":
			case "color-profile":
			case "font-face":
			case "font-face-src":
			case "font-face-uri":
			case "font-face-format":
			case "font-face-name":
			case "missing-glyph": return !1;
			default: return !0;
		}
	}
	var fn = /* @__PURE__ */ new Map([
		["acceptCharset", "accept-charset"],
		["htmlFor", "for"],
		["httpEquiv", "http-equiv"],
		["crossOrigin", "crossorigin"],
		["accentHeight", "accent-height"],
		["alignmentBaseline", "alignment-baseline"],
		["arabicForm", "arabic-form"],
		["baselineShift", "baseline-shift"],
		["capHeight", "cap-height"],
		["clipPath", "clip-path"],
		["clipRule", "clip-rule"],
		["colorInterpolation", "color-interpolation"],
		["colorInterpolationFilters", "color-interpolation-filters"],
		["colorProfile", "color-profile"],
		["colorRendering", "color-rendering"],
		["dominantBaseline", "dominant-baseline"],
		["enableBackground", "enable-background"],
		["fillOpacity", "fill-opacity"],
		["fillRule", "fill-rule"],
		["floodColor", "flood-color"],
		["floodOpacity", "flood-opacity"],
		["fontFamily", "font-family"],
		["fontSize", "font-size"],
		["fontSizeAdjust", "font-size-adjust"],
		["fontStretch", "font-stretch"],
		["fontStyle", "font-style"],
		["fontVariant", "font-variant"],
		["fontWeight", "font-weight"],
		["glyphName", "glyph-name"],
		["glyphOrientationHorizontal", "glyph-orientation-horizontal"],
		["glyphOrientationVertical", "glyph-orientation-vertical"],
		["horizAdvX", "horiz-adv-x"],
		["horizOriginX", "horiz-origin-x"],
		["imageRendering", "image-rendering"],
		["letterSpacing", "letter-spacing"],
		["lightingColor", "lighting-color"],
		["markerEnd", "marker-end"],
		["markerMid", "marker-mid"],
		["markerStart", "marker-start"],
		["maskType", "mask-type"],
		["overlinePosition", "overline-position"],
		["overlineThickness", "overline-thickness"],
		["paintOrder", "paint-order"],
		["panose-1", "panose-1"],
		["pointerEvents", "pointer-events"],
		["renderingIntent", "rendering-intent"],
		["shapeRendering", "shape-rendering"],
		["stopColor", "stop-color"],
		["stopOpacity", "stop-opacity"],
		["strikethroughPosition", "strikethrough-position"],
		["strikethroughThickness", "strikethrough-thickness"],
		["strokeDasharray", "stroke-dasharray"],
		["strokeDashoffset", "stroke-dashoffset"],
		["strokeLinecap", "stroke-linecap"],
		["strokeLinejoin", "stroke-linejoin"],
		["strokeMiterlimit", "stroke-miterlimit"],
		["strokeOpacity", "stroke-opacity"],
		["strokeWidth", "stroke-width"],
		["textAnchor", "text-anchor"],
		["textDecoration", "text-decoration"],
		["textRendering", "text-rendering"],
		["transformOrigin", "transform-origin"],
		["underlinePosition", "underline-position"],
		["underlineThickness", "underline-thickness"],
		["unicodeBidi", "unicode-bidi"],
		["unicodeRange", "unicode-range"],
		["unitsPerEm", "units-per-em"],
		["vAlphabetic", "v-alphabetic"],
		["vHanging", "v-hanging"],
		["vIdeographic", "v-ideographic"],
		["vMathematical", "v-mathematical"],
		["vectorEffect", "vector-effect"],
		["vertAdvY", "vert-adv-y"],
		["vertOriginX", "vert-origin-x"],
		["vertOriginY", "vert-origin-y"],
		["wordSpacing", "word-spacing"],
		["writingMode", "writing-mode"],
		["xmlnsXlink", "xmlns:xlink"],
		["xHeight", "x-height"]
	]), pn = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function mn(e) {
		return pn.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function hn() {}
	var gn = null;
	function _n(e) {
		return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var vn = null, yn = null;
	function bn(e) {
		var t = kt(e);
		if (t && (e = t.stateNode)) {
			var n = e[vt] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (en(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + $t("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var i = r[vt] || null;
								if (!i) throw Error(a(90));
								en(r, i.value, i.defaultValue, i.defaultValue, i.checked, i.defaultChecked, i.type, i.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && Zt(r);
					}
					break a;
				case "textarea":
					an(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && rn(e, !!n.multiple, t, !1);
			}
		}
	}
	var xn = !1;
	function Sn(e, t, n) {
		if (xn) return e(t, n);
		xn = !0;
		try {
			return e(t);
		} finally {
			if (xn = !1, (vn !== null || yn !== null) && (zd(), vn && (t = vn, e = yn, yn = vn = null, bn(t), e))) for (t = 0; t < e.length; t++) bn(e[t]);
		}
	}
	function Cn(e, t) {
		var n = e.stateNode;
		if (n === null) return null;
		var r = n[vt] || null;
		if (r === null) return null;
		n = r[t];
		a: switch (t) {
			case "onClick":
			case "onClickCapture":
			case "onDoubleClick":
			case "onDoubleClickCapture":
			case "onMouseDown":
			case "onMouseDownCapture":
			case "onMouseMove":
			case "onMouseMoveCapture":
			case "onMouseUp":
			case "onMouseUpCapture":
			case "onMouseEnter":
				(r = !r.disabled) || (e = e.type, r = e !== "button" && e !== "input" && e !== "select" && e !== "textarea"), e = !r;
				break a;
			default: e = !1;
		}
		if (e) return null;
		if (n && typeof n != "function") throw Error(a(231, t, typeof n));
		return n;
	}
	var wn = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, Tn = !1;
	if (wn) try {
		var En = {};
		Object.defineProperty(En, "passive", { get: function() {
			Tn = !0;
		} }), window.addEventListener("test", En, En), window.removeEventListener("test", En, En);
	} catch {
		Tn = !1;
	}
	var Dn = null, On = null, kn = null;
	function An() {
		if (kn) return kn;
		var e, t = On, n = t.length, r, i = "value" in Dn ? Dn.value : Dn.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return kn = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function jn(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function Mn() {
		return !0;
	}
	function Nn() {
		return !1;
	}
	function Pn(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? Mn : Nn, this.isPropagationStopped = Nn, this;
		}
		return S(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = Mn);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = Mn);
			},
			persist: function() {},
			isPersistent: Mn
		}), t;
	}
	var Fn = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, In = Pn(Fn), Ln = S({}, Fn, {
		view: 0,
		detail: 0
	}), Rn = Pn(Ln), zn, Bn, Vn, Hn = S({}, Ln, {
		screenX: 0,
		screenY: 0,
		clientX: 0,
		clientY: 0,
		pageX: 0,
		pageY: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		getModifierState: $n,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== Vn && (Vn && e.type === "mousemove" ? (zn = e.screenX - Vn.screenX, Bn = e.screenY - Vn.screenY) : Bn = zn = 0, Vn = e), zn);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : Bn;
		}
	}), Un = Pn(Hn), Wn = Pn(S({}, Hn, { dataTransfer: 0 })), Gn = Pn(S({}, Ln, { relatedTarget: 0 })), Kn = Pn(S({}, Fn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), qn = Pn(S({}, Fn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Jn = Pn(S({}, Fn, { data: 0 })), Yn = {
		Esc: "Escape",
		Spacebar: " ",
		Left: "ArrowLeft",
		Up: "ArrowUp",
		Right: "ArrowRight",
		Down: "ArrowDown",
		Del: "Delete",
		Win: "OS",
		Menu: "ContextMenu",
		Apps: "ContextMenu",
		Scroll: "ScrollLock",
		MozPrintableKey: "Unidentified"
	}, Xn = {
		8: "Backspace",
		9: "Tab",
		12: "Clear",
		13: "Enter",
		16: "Shift",
		17: "Control",
		18: "Alt",
		19: "Pause",
		20: "CapsLock",
		27: "Escape",
		32: " ",
		33: "PageUp",
		34: "PageDown",
		35: "End",
		36: "Home",
		37: "ArrowLeft",
		38: "ArrowUp",
		39: "ArrowRight",
		40: "ArrowDown",
		45: "Insert",
		46: "Delete",
		112: "F1",
		113: "F2",
		114: "F3",
		115: "F4",
		116: "F5",
		117: "F6",
		118: "F7",
		119: "F8",
		120: "F9",
		121: "F10",
		122: "F11",
		123: "F12",
		144: "NumLock",
		145: "ScrollLock",
		224: "Meta"
	}, Zn = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function Qn(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = Zn[e]) ? !!t[e] : !1;
	}
	function $n() {
		return Qn;
	}
	var er = Pn(S({}, Ln, {
		key: function(e) {
			if (e.key) {
				var t = Yn[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = jn(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? Xn[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: $n,
		charCode: function(e) {
			return e.type === "keypress" ? jn(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? jn(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), tr = Pn(S({}, Hn, {
		pointerId: 0,
		width: 0,
		height: 0,
		pressure: 0,
		tangentialPressure: 0,
		tiltX: 0,
		tiltY: 0,
		twist: 0,
		pointerType: 0,
		isPrimary: 0
	})), nr = Pn(S({}, Fn, { submitter: 0 })), rr = Pn(S({}, Ln, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: $n
	})), ir = Pn(S({}, Fn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), ar = Pn(S({}, Hn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), or = Pn(S({}, Fn, {
		newState: 0,
		oldState: 0,
		source: 0
	})), sr = [
		9,
		13,
		27,
		32
	], cr = wn && "CompositionEvent" in window, lr = null;
	wn && "documentMode" in document && (lr = document.documentMode);
	var ur = wn && "TextEvent" in window && !lr, dr = wn && (!cr || lr && 8 < lr && 11 >= lr), fr = " ", pr = !1;
	function mr(e, t) {
		switch (e) {
			case "keyup": return sr.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function hr(e) {
		return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
	}
	var gr = !1;
	function _r(e, t) {
		switch (e) {
			case "compositionend": return hr(t);
			case "keypress": return t.which === 32 ? (pr = !0, fr) : null;
			case "textInput": return e = t.data, e === fr && pr ? null : e;
			default: return null;
		}
	}
	function vr(e, t) {
		if (gr) return e === "compositionend" || !cr && mr(e, t) ? (e = An(), kn = On = Dn = null, gr = !1, e) : null;
		switch (e) {
			case "paste": return null;
			case "keypress":
				if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
					if (t.char && 1 < t.char.length) return t.char;
					if (t.which) return String.fromCharCode(t.which);
				}
				return null;
			case "compositionend": return dr && t.locale !== "ko" ? null : t.data;
			default: return null;
		}
	}
	var yr = {
		color: !0,
		date: !0,
		datetime: !0,
		"datetime-local": !0,
		email: !0,
		month: !0,
		number: !0,
		password: !0,
		range: !0,
		search: !0,
		tel: !0,
		text: !0,
		time: !0,
		url: !0,
		week: !0
	};
	function br(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!yr[e.type] : t === "textarea";
	}
	function xr(e, t, n, r) {
		vn ? yn ? yn.push(r) : yn = [r] : vn = r, t = Jf(t, "onChange"), 0 < t.length && (n = new In("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var Sr = null, Cr = null;
	function wr(e) {
		Vf(e, 0);
	}
	function Tr(e) {
		if (Zt(jt(e))) return e;
	}
	function Er(e, t) {
		if (e === "change") return t;
	}
	var Dr = !1;
	if (wn) {
		var Or;
		if (wn) {
			var kr = "oninput" in document;
			if (!kr) {
				var Ar = document.createElement("div");
				Ar.setAttribute("oninput", "return;"), kr = typeof Ar.oninput == "function";
			}
			Or = kr;
		} else Or = !1;
		Dr = Or && (!document.documentMode || 9 < document.documentMode);
	}
	function jr() {
		Sr && (Sr.detachEvent("onpropertychange", Mr), Cr = Sr = null);
	}
	function Mr(e) {
		if (e.propertyName === "value" && Tr(Cr)) {
			var t = [];
			xr(t, Cr, e, _n(e)), Sn(wr, t);
		}
	}
	function Nr(e, t, n) {
		e === "focusin" ? (jr(), Sr = t, Cr = n, Sr.attachEvent("onpropertychange", Mr)) : e === "focusout" && jr();
	}
	function Pr(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return Tr(Cr);
	}
	function Fr(e, t) {
		if (e === "click") return Tr(t);
	}
	function Ir(e, t) {
		if (e === "input" || e === "change") return Tr(t);
	}
	function Lr(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	}
	var Rr = typeof Object.is == "function" ? Object.is : Lr;
	function zr(e, t) {
		if (Rr(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!L.call(t, i) || !Rr(e[i], t[i])) return !1;
		}
		return !0;
	}
	function Br(e) {
		if (e ||= typeof document < "u" ? document : void 0, e === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function Vr(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function Hr(e, t) {
		var n = Vr(e);
		e = 0;
		for (var r; n;) {
			if (n.nodeType === 3) {
				if (r = e + n.textContent.length, e <= t && r >= t) return {
					node: n,
					offset: t - e
				};
				e = r;
			}
			a: {
				for (; n;) {
					if (n.nextSibling) {
						n = n.nextSibling;
						break a;
					}
					n = n.parentNode;
				}
				n = void 0;
			}
			n = Vr(n);
		}
	}
	function Ur(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? Ur(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function Wr(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = Br(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = Br(e.document);
		}
		return t;
	}
	function Gr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var Kr = wn && "documentMode" in document && 11 >= document.documentMode, qr = null, Jr = null, Yr = null, Xr = !1;
	function Zr(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		Xr || qr == null || qr !== Br(r) || (r = qr, "selectionStart" in r && Gr(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), Yr && zr(Yr, r) || (Yr = r, r = Jf(Jr, "onSelect"), 0 < r.length && (t = new In("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = qr)));
	}
	function Qr(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var $r = {
		animationend: Qr("Animation", "AnimationEnd"),
		animationiteration: Qr("Animation", "AnimationIteration"),
		animationstart: Qr("Animation", "AnimationStart"),
		transitionrun: Qr("Transition", "TransitionRun"),
		transitionstart: Qr("Transition", "TransitionStart"),
		transitioncancel: Qr("Transition", "TransitionCancel"),
		transitionend: Qr("Transition", "TransitionEnd")
	}, ei = {}, ti = {};
	wn && (ti = document.createElement("div").style, "AnimationEvent" in window || (delete $r.animationend.animation, delete $r.animationiteration.animation, delete $r.animationstart.animation), "TransitionEvent" in window || delete $r.transitionend.transition);
	function ni(e) {
		if (ei[e]) return ei[e];
		if (!$r[e]) return e;
		var t = $r[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in ti) return ei[e] = t[n];
		return e;
	}
	var ri = ni("animationend"), ii = ni("animationiteration"), ai = ni("animationstart"), oi = ni("transitionrun"), si = ni("transitionstart"), ci = ni("transitioncancel"), li = ni("transitionend"), ui = /* @__PURE__ */ new Map(), di = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	di.push("scrollEnd");
	function fi(e, t) {
		ui.set(e, t), Lt(t, [e]);
	}
	var pi = 0;
	function mi(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = bd.identifierPrefix;
		var n = pi++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function hi(e) {
		if (e == null || typeof e == "string") return e;
		var t = null, n = Od;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = e[n[r]];
			if (i != null) {
				if (i === "none") return "none";
				t = t == null ? i : t + (" " + i);
			}
		}
		return t ?? e.default;
	}
	function gi(e, t) {
		return e = hi(e), t = hi(t), t == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var _i = typeof reportError == "function" ? reportError : function(e) {
		if (typeof window == "object" && typeof window.ErrorEvent == "function") {
			var t = new window.ErrorEvent("error", {
				bubbles: !0,
				cancelable: !0,
				message: typeof e == "object" && e && typeof e.message == "string" ? String(e.message) : String(e),
				error: e
			});
			if (!window.dispatchEvent(t)) return;
		} else if (typeof process == "object" && typeof process.emit == "function") {
			process.emit("uncaughtException", e);
			return;
		}
		console.error(e);
	}, vi = [], yi = 0, bi = 0;
	function xi() {
		for (var e = yi, t = bi = yi = 0; t < e;) {
			var n = vi[t];
			vi[t++] = null;
			var r = vi[t];
			vi[t++] = null;
			var i = vi[t];
			vi[t++] = null;
			var a = vi[t];
			if (vi[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && Ti(n, i, a);
		}
	}
	function Si(e, t, n, r) {
		vi[yi++] = e, vi[yi++] = t, vi[yi++] = n, vi[yi++] = r, bi |= r, e.lanes |= r, e = e.alternate, e !== null && (e.lanes |= r);
	}
	function Ci(e, t, n, r) {
		return Si(e, t, n, r), Ei(e);
	}
	function wi(e, t) {
		return Si(e, null, null, t), Ei(e);
	}
	function Ti(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, r = a.alternate, r !== null && (r.childLanes |= n), a.tag === 22 && (e = a.stateNode, e === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - Je(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function Ei(e) {
		if (50 < kd) throw kd = 0, Ad = null, Error(a(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var Di = {};
	function Oi(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function ki(e, t, n, r) {
		return new Oi(e, t, n, r);
	}
	function Ai(e) {
		return e = e.prototype, !(!e || !e.isReactComponent);
	}
	function ji(e, t) {
		var n = e.alternate;
		return n === null ? (n = ki(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 1206910976, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function Mi(e, t) {
		e.flags &= 1206910978;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function Ni(e, t, n, r, i, o) {
		var s = 0;
		if (r = e, typeof r == "function") Ai(r) && (s = 1);
		else if (typeof r == "string") s = qm(e, n, be.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case ue: return e = ki(31, n, t, i), e.elementType = ue, e.lanes = o, e;
			case w: return Pi(n.children, i, o, t);
			case ae:
				s = 8, i |= 24;
				break;
			case T: return e = ki(12, n, t, i | 2), e.elementType = T, e.lanes = o, e;
			case se: return e = ki(13, n, t, i), e.elementType = se, e.lanes = o, e;
			case ce: return e = ki(19, n, t, i), e.elementType = ce, e.lanes = o, e;
			case de:
			case pe: return e = i | 32, e = ki(30, n, t, e), e.elementType = pe, e.lanes = o, e.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}, e;
			default:
				if (typeof r == "object" && r) switch (r.$$typeof) {
					case D:
						s = 10;
						break a;
					case E:
						s = 9;
						break a;
					case oe:
						s = 11;
						break a;
					case le:
						s = 14;
						break a;
					case O:
						s = 16, r = null;
						break a;
				}
				s = 29, n = Error(a(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = ki(s, n, t, i), t.elementType = e, t.type = r, t.lanes = o, t;
	}
	function Pi(e, t, n, r) {
		return e = ki(7, e, r, t), e.lanes = n, e;
	}
	function Fi(e, t, n) {
		return e = ki(6, e, null, t), e.lanes = n, e;
	}
	function Ii(e) {
		var t = ki(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function Li(e, t, n) {
		return t = ki(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var Ri = /* @__PURE__ */ new WeakMap();
	function zi(e, t) {
		if (typeof e == "object" && e) {
			var n = Ri.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: Pe(t)
			}, Ri.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: Pe(t)
		};
	}
	var Bi = [], Vi = 0, Hi = null, Ui = 0, Wi = [], Gi = 0, Ki = null, qi = 1, Ji = "";
	function Yi(e, t) {
		Bi[Vi++] = Ui, Bi[Vi++] = Hi, Hi = e, Ui = t;
	}
	function Xi(e, t, n) {
		Wi[Gi++] = qi, Wi[Gi++] = Ji, Wi[Gi++] = Ki, Ki = e;
		var r = qi;
		e = Ji;
		var i = 32 - Je(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - Je(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, qi = 1 << 32 - Je(t) + i | n << i | r, Ji = a + e;
		} else qi = 1 << a | n << i | r, Ji = e;
	}
	function Zi(e) {
		e.return !== null && (Yi(e, 1), Xi(e, 1, 0));
	}
	function Qi(e) {
		for (; e === Hi;) Hi = Bi[--Vi], Bi[Vi] = null, Ui = Bi[--Vi], Bi[Vi] = null;
		for (; e === Ki;) Ki = Wi[--Gi], Wi[Gi] = null, Ji = Wi[--Gi], Wi[Gi] = null, qi = Wi[--Gi], Wi[Gi] = null;
	}
	function $i(e, t) {
		Wi[Gi++] = qi, Wi[Gi++] = Ji, Wi[Gi++] = Ki, qi = t.id, Ji = t.overflow, Ki = e;
	}
	var ea = null, ta = null, U = !1, na = null, ra = !1, ia = Error(a(519));
	function aa(e) {
		throw da(zi(Error(a(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), ia;
	}
	function oa(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[_t] = e, t[vt] = r, n) {
			case "dialog":
				Q("cancel", t), Q("close", t);
				break;
			case "iframe":
			case "object":
			case "embed":
				Q("load", t);
				break;
			case "video":
			case "audio":
				for (n = 0; n < zf.length; n++) Q(zf[n], t);
				break;
			case "source":
				Q("error", t);
				break;
			case "img":
			case "image":
			case "link":
				Q("error", t), Q("load", t);
				break;
			case "details":
				Q("toggle", t);
				break;
			case "input":
				Q("invalid", t), tn(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				Q("invalid", t);
				break;
			case "textarea": Q("invalid", t), on(t, r.value, r.defaultValue, r.children);
		}
		n = r.children, typeof n != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || ep(t.textContent, n) ? (r.popover != null && (Q("beforetoggle", t), Q("toggle", t)), r.onScroll != null && Q("scroll", t), r.onScrollEnd != null && Q("scrollend", t), r.onClick != null && (t.onclick = hn), t = !0) : t = !1, t || aa(e, !0);
	}
	function sa(e) {
		for (ea = e.return; ea;) switch (ea.tag) {
			case 5:
			case 31:
			case 13:
				ra = !1;
				return;
			case 27:
			case 3:
				ra = !0;
				return;
			default: ea = ea.return;
		}
	}
	function ca(e) {
		if (e !== ea) return !1;
		if (!U) return sa(e), U = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || pp(e.type, e.memoizedProps)), n = !n), n && ta && aa(e), sa(e), t === 13) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			ta = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			ta = dm(e);
		} else t === 27 ? (t = ta, Sp(e.type) ? (e = um, um = null, ta = e) : ta = t) : ta = ea ? lm(e.stateNode.nextSibling) : null;
		return !0;
	}
	function la() {
		ta = ea = null, U = !1;
	}
	function ua() {
		var e = na;
		return e !== null && (fd === null ? fd = e : fd.push.apply(fd, e), na = null), e;
	}
	function da(e) {
		na === null ? na = [e] : na.push(e);
	}
	var fa = P(null), pa = null, ma = null;
	function ha(e, t, n) {
		I(fa, t._currentValue), t._currentValue = n;
	}
	function ga(e) {
		e._currentValue = fa.current, F(fa);
	}
	function _a(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function va(e, t, n, r) {
		var i = e.child;
		for (i !== null && (i.return = e); i !== null;) {
			var o = i.dependencies;
			if (o !== null) {
				var s = i.child;
				o = o.firstContext;
				a: for (; o !== null;) {
					var c = o;
					o = i;
					for (var l = 0; l < t.length; l++) if (c.context === t[l]) {
						o.lanes |= n, c = o.alternate, c !== null && (c.lanes |= n), _a(o.return, n, e), r || (s = null);
						break a;
					}
					o = c.next;
				}
			} else if (i.tag === 18) {
				if (s = i.return, s === null) throw Error(a(341));
				s.lanes |= n, o = s.alternate, o !== null && (o.lanes |= n), _a(s, n, e), s = null;
			} else i.tag === 13 && i.memoizedState !== null && i.memoizedState.dehydrated === null ? (i.lanes |= n, s = i.alternate, s !== null && (s.lanes |= n), _a(i.return, n, e), s = i.child, s = s === null ? null : s.sibling) : s = i.child;
			if (s !== null) s.return = i;
			else for (s = i; s !== null;) {
				if (s === e) {
					s = null;
					break;
				}
				if (i = s.sibling, i !== null) {
					i.return = s.return, s = i;
					break;
				}
				s = s.return;
			}
			i = s;
		}
	}
	function ya(e, t, n, r) {
		e = null;
		for (var i = t, o = !1; i !== null;) {
			if (!o) {
				if (i.flags & 524288) o = !0;
				else if (i.flags & 262144) break;
			}
			if (i.tag === 10) {
				var s = i.alternate;
				if (s === null) throw Error(a(387));
				if (s = s.memoizedProps, s !== null) {
					var c = i.type;
					Rr(i.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (i === Ce.current) {
				if (s = i.alternate, s === null) throw Error(a(387));
				s.memoizedState.memoizedState !== i.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			i = i.return;
		}
		return e !== null && va(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function ba(e) {
		for (e = e.firstContext; e !== null;) {
			if (!Rr(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function xa(e) {
		pa = e, ma = null, e = e.dependencies, e !== null && (e.firstContext = null);
	}
	function Sa(e) {
		return wa(pa, e);
	}
	function Ca(e, t) {
		return pa === null && xa(e), wa(e, t);
	}
	function wa(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, ma === null) {
			if (e === null) throw Error(a(308));
			ma = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else ma = ma.next = t;
		return n;
	}
	var Ta = typeof AbortController < "u" ? AbortController : function() {
		var e = [], t = this.signal = {
			aborted: !1,
			addEventListener: function(t, n) {
				e.push(n);
			}
		};
		this.abort = function() {
			t.aborted = !0, e.forEach(function(e) {
				return e();
			});
		};
	}, Ea = t.unstable_scheduleCallback, Da = t.unstable_NormalPriority, Oa = {
		$$typeof: D,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function ka() {
		return {
			controller: new Ta(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function Aa(e) {
		e.refCount--, e.refCount === 0 && Ea(Da, function() {
			e.controller.abort();
		});
	}
	function ja(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var Ma = null;
	function Na(e) {
		var t = e.transitionTypes;
		return e.transitionTypes = null, t;
	}
	var Pa = null, Fa = 0, Ia = 0, La = null;
	function Ra(e, t) {
		if (Pa === null) {
			var n = Pa = [];
			Fa = 0, Ia = Pf(), La = {
				status: "pending",
				value: void 0,
				then: function(e) {
					n.push(e);
				}
			};
		}
		return Fa++, t.then(za, za), t;
	}
	function za() {
		if (--Fa === 0 && (Ma = null, Pa !== null)) {
			La !== null && (La.status = "fulfilled");
			var e = Pa;
			Pa = null, Ia = 0, La = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function Ba(e, t) {
		var n = [], r = {
			status: "pending",
			value: null,
			reason: null,
			then: function(e) {
				n.push(e);
			}
		};
		return e.then(function() {
			r.status = "fulfilled", r.value = t;
			for (var e = 0; e < n.length; e++) (0, n[e])(t);
		}, function(e) {
			for (r.status = "rejected", r.reason = e, e = 0; e < n.length; e++) (0, n[e])(void 0);
		}), r;
	}
	var Va = j.S;
	j.S = function(e, t) {
		if (hd = ze(), typeof t == "object" && t && typeof t.then == "function" && Ra(e, t), Ma !== null) for (var n = bf; n !== null;) ja(n, Ma), n = n.next;
		if (n = e.types, n !== null) {
			for (var r = bf; r !== null;) ja(r, n), r = r.next;
			if (Ia !== 0) {
				r = Ma, r === null && (r = Ma = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		Va !== null && Va(e, t);
	};
	var Ha = P(null);
	function Ua() {
		var e = Ha.current;
		return e === null ? $u.pooledCache : e;
	}
	function Wa(e, t) {
		t === null ? I(Ha, Ha.current) : I(Ha, t.pool);
	}
	function Ga() {
		var e = Ua();
		return e === null ? null : {
			parent: Oa._currentValue,
			pool: e
		};
	}
	var Ka = Error(a(460)), qa = Error(a(474)), Ja = Error(a(542)), Ya = { then: function() {} };
	function Xa(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function Za(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(hn, hn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, to(e), e === void 0 && !("reason" in t) ? Error(a(600)) : e;
			default:
				if (typeof t.status == "string") t.then(hn, hn);
				else {
					if (e = $u, e !== null && 100 < e.shellSuspendCounter) throw Error(a(482));
					e = t, e.status = "pending", e.then(function(e) {
						if (t.status === "pending") {
							var n = t;
							n.status = "fulfilled", n.value = e;
						}
					}, function(e) {
						if (t.status === "pending") {
							var n = t;
							n.status = "rejected", n.reason = e;
						}
					});
				}
				switch (t.status) {
					case "fulfilled": return t.value;
					case "rejected": throw e = t.reason, to(e), e;
				}
				throw $a = t, Ka;
		}
	}
	function Qa(e) {
		try {
			var t = e._init;
			return t(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? ($a = e, Ka) : e;
		}
	}
	var $a = null;
	function eo() {
		if ($a === null) throw Error(a(459));
		var e = $a;
		return $a = null, e;
	}
	function to(e) {
		if (e === Ka || e === Ja) throw Error(a(483));
	}
	var no = null, ro = 0;
	function io(e) {
		var t = ro;
		return ro += 1, no === null && (no = []), Za(no, e, t);
	}
	function ao(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function oo(e, t) {
		throw t.$$typeof === re ? Error(a(525)) : (e = Object.prototype.toString.call(t), Error(a(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function so(e) {
		function t(t, n) {
			if (e) {
				var r = t.deletions;
				r === null ? (t.deletions = [n], t.flags |= 16) : r.push(n);
			}
		}
		function n(n, r) {
			if (!e) return null;
			for (; r !== null;) t(n, r), r = r.sibling;
			return null;
		}
		function r(e) {
			for (var t = /* @__PURE__ */ new Map(); e !== null;) e.key === null ? t.set(e.index, e) : t.set(e.key, e), e = e.sibling;
			return t;
		}
		function i(e, t) {
			return e = ji(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = Fi(n, e.mode, r), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var a = n.type;
			return a === w ? (e = d(e, t, n.props.children, r, n.key), ao(e, n), e) : t !== null && (t.elementType === a || typeof a == "object" && a && a.$$typeof === O && Qa(a) === t.type) ? (t = i(t, n.props), ao(t, n), t.return = e, t) : (t = Ni(n.type, n.key, n.props, null, e.mode, r), ao(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = Li(n, e.mode, r), t.return = e, t) : (t = i(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, a) {
			return t === null || t.tag !== 7 ? (t = Pi(n, e.mode, r, a), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = Fi("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case C: return n = Ni(t.type, t.key, t.props, null, e.mode, n), ao(n, t), n.return = e, n;
					case ie: return t = Li(t, e.mode, n), t.return = e, t;
					case O: return t = Qa(t), f(e, t, n);
				}
				if (A(t) || he(t)) return t = Pi(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, io(t), n);
				if (t.$$typeof === D) return f(e, Ca(e, t), n);
				oo(e, t);
			}
			return null;
		}
		function p(e, t, n, r) {
			var i = t === null ? null : t.key;
			if (typeof n == "string" && n !== "" || typeof n == "number" || typeof n == "bigint") return i === null ? c(e, t, "" + n, r) : null;
			if (typeof n == "object" && n) {
				switch (n.$$typeof) {
					case C: return n.key === i ? l(e, t, n, r) : null;
					case ie: return n.key === i ? u(e, t, n, r) : null;
					case O: return n = Qa(n), p(e, t, n, r);
				}
				if (A(n) || he(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, io(n), r);
				if (n.$$typeof === D) return p(e, t, Ca(e, n), r);
				oo(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case C: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case ie: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case O: return r = Qa(r), m(e, t, n, r, i);
				}
				if (A(r) || he(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, io(r), i);
				if (r.$$typeof === D) return m(e, t, n, Ca(t, r), i);
				oo(t, r);
			}
			return null;
		}
		function h(i, a, s, c) {
			for (var l = null, u = null, d = a, h = a = 0, g = null; d !== null && h < s.length; h++) {
				d.index > h ? (g = d, d = null) : g = d.sibling;
				var _ = p(i, d, s[h], c);
				if (_ === null) {
					d === null && (d = g);
					break;
				}
				e && d && _.alternate === null && t(i, d), a = o(_, a, h), u === null ? l = _ : u.sibling = _, u = _, d = g;
			}
			if (h === s.length) return n(i, d), U && Yi(i, h), l;
			if (d === null) {
				for (; h < s.length; h++) d = f(i, s[h], c), d !== null && (a = o(d, a, h), u === null ? l = d : u.sibling = d, u = d);
				return U && Yi(i, h), l;
			}
			for (d = r(d); h < s.length; h++) g = m(d, i, h, s[h], c), g !== null && (e && (_ = g.alternate, _ !== null && d.delete(_.key === null ? h : _.key)), a = o(g, a, h), u === null ? l = g : u.sibling = g, u = g);
			return e && d.forEach(function(e) {
				return t(i, e);
			}), U && Yi(i, h), l;
		}
		function g(i, s, c, l) {
			if (c == null) throw Error(a(151));
			for (var u = null, d = null, h = s, g = s = 0, _ = null, v = c.next(); h !== null && !v.done; g++, v = c.next()) {
				h.index > g ? (_ = h, h = null) : _ = h.sibling;
				var y = p(i, h, v.value, l);
				if (y === null) {
					h === null && (h = _);
					break;
				}
				e && h && y.alternate === null && t(i, h), s = o(y, s, g), d === null ? u = y : d.sibling = y, d = y, h = _;
			}
			if (v.done) return n(i, h), U && Yi(i, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(i, v.value, l), v !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
				return U && Yi(i, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, i, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(i, e);
			}), U && Yi(i, g), u;
		}
		function _(e, r, o, c) {
			if (typeof o == "object" && o && o.type === w && o.key === null && o.props.ref === void 0 && (o = o.props.children), typeof o == "object" && o) {
				switch (o.$$typeof) {
					case C:
						a: {
							for (var l = o.key; r !== null;) {
								if (r.key === l) {
									if (l = o.type, l === w) {
										if (r.tag === 7) {
											n(e, r.sibling), c = i(r, o.props.children), ao(c, o), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === O && Qa(l) === r.type) {
										n(e, r.sibling), c = i(r, o.props), ao(c, o), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							o.type === w ? (c = Pi(o.props.children, e.mode, c, o.key), ao(c, o), c.return = e, e = c) : (c = Ni(o.type, o.key, o.props, null, e.mode, c), ao(c, o), c.return = e, e = c);
						}
						return s(e);
					case ie:
						a: {
							for (l = o.key; r !== null;) {
								if (r.key === l) {
									if (r.tag === 4 && r.stateNode.containerInfo === o.containerInfo && r.stateNode.implementation === o.implementation) {
										n(e, r.sibling), c = i(r, o.children || []), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							c = Li(o, e.mode, c), c.return = e, e = c;
						}
						return s(e);
					case O: return o = Qa(o), _(e, r, o, c);
				}
				if (A(o)) return h(e, r, o, c);
				if (he(o)) {
					if (l = he(o), typeof l != "function") throw Error(a(150));
					return o = l.call(o), g(e, r, o, c);
				}
				if (typeof o.then == "function") return _(e, r, io(o), c);
				if (o.$$typeof === D) return _(e, r, Ca(e, o), c);
				oo(e, o);
			}
			return typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint" ? (o = "" + o, r !== null && r.tag === 6 ? (n(e, r.sibling), c = i(r, o), c.return = e, e = c) : (n(e, r), c = Fi(o, e.mode, c), c.return = e, e = c), s(e)) : n(e, r);
		}
		return function(e, t, n, r) {
			try {
				ro = 0;
				var i = _(e, t, n, r);
				return no = null, i;
			} catch (t) {
				if (t === Ka || t === Ja) throw t;
				var a = ki(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var co = so(!0), lo = so(!1), uo = !1;
	function fo(e) {
		e.updateQueue = {
			baseState: e.memoizedState,
			firstBaseUpdate: null,
			lastBaseUpdate: null,
			shared: {
				pending: null,
				lanes: 0,
				hiddenCallbacks: null
			},
			callbacks: null
		};
	}
	function po(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function mo(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function ho(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, q & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = Ei(e), Ti(e, null, n), t;
		}
		return Si(e, r, t, n), Ei(e);
	}
	function go(e, t, n) {
		if (t = t.updateQueue, t !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, dt(e, n);
		}
	}
	function _o(e, t) {
		var n = e.updateQueue, r = e.alternate;
		if (r !== null && (r = r.updateQueue, n === r)) {
			var i = null, a = null;
			if (n = n.firstBaseUpdate, n !== null) {
				do {
					var o = {
						lane: n.lane,
						tag: n.tag,
						payload: n.payload,
						callback: null,
						next: null
					};
					a === null ? i = a = o : a = a.next = o, n = n.next;
				} while (n !== null);
				a === null ? i = a = t : a = a.next = t;
			} else i = a = t;
			n = {
				baseState: r.baseState,
				firstBaseUpdate: i,
				lastBaseUpdate: a,
				shared: r.shared,
				callbacks: r.callbacks
			}, e.updateQueue = n;
		} else e = n.lastBaseUpdate, e === null ? n.firstBaseUpdate = t : e.next = t, n.lastBaseUpdate = t;
	}
	var vo = !1;
	function yo() {
		if (vo) {
			var e = La;
			if (e !== null) throw e;
		}
	}
	function bo(e, t, n, r) {
		vo = !1;
		var i = e.updateQueue;
		uo = !1;
		var a = i.firstBaseUpdate, o = i.lastBaseUpdate, s = i.shared.pending;
		if (s !== null) {
			i.shared.pending = null;
			var c = s, l = c.next;
			c.next = null, o === null ? a = l : o.next = l, o = c;
			var u = e.alternate;
			u !== null && (u = u.updateQueue, s = u.lastBaseUpdate, s !== o && (s === null ? u.firstBaseUpdate = l : s.next = l, u.lastBaseUpdate = c));
		}
		if (a !== null) {
			var d = i.baseState;
			o = 0, u = l = c = null, s = a;
			do {
				var f = s.lane & -536870913, p = f !== s.lane;
				if (p ? (Y & f) === f : (r & f) === f) {
					f !== 0 && f === Ia && (vo = !0), u !== null && (u = u.next = {
						lane: 0,
						tag: s.tag,
						payload: s.payload,
						callback: null,
						next: null
					});
					a: {
						var m = e, h = s;
						f = t;
						var g = n;
						switch (h.tag) {
							case 1:
								if (m = h.payload, typeof m == "function") {
									d = m.call(g, d, f);
									break a;
								}
								d = m;
								break a;
							case 3: m.flags = m.flags & -65537 | 128;
							case 0:
								if (m = h.payload, f = typeof m == "function" ? m.call(g, d, f) : m, f == null) break a;
								d = S({}, d, f);
								break a;
							case 2: uo = !0;
						}
					}
					f = s.callback, f !== null && (e.flags |= 64, p && (e.flags |= 8192), p = i.callbacks, p === null ? i.callbacks = [f] : p.push(f));
				} else p = {
					lane: f,
					tag: s.tag,
					payload: s.payload,
					callback: s.callback,
					next: null
				}, u === null ? (l = u = p, c = d) : u = u.next = p, o |= f;
				if (s = s.next, s === null) {
					if (s = i.shared.pending, s === null) break;
					p = s, s = p.next, p.next = null, i.lastBaseUpdate = p, i.shared.pending = null;
				}
			} while (1);
			u === null && (c = d), i.baseState = c, i.firstBaseUpdate = l, i.lastBaseUpdate = u, a === null && (i.shared.lanes = 0), od |= o, e.lanes = o, e.memoizedState = d;
		}
	}
	function xo(e, t) {
		if (typeof e != "function") throw Error(a(191, e));
		e.call(t);
	}
	function So(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) xo(n[e], t);
	}
	var Co = P(null), wo = P(0);
	function To(e, t) {
		e = id, I(wo, e), I(Co, t), id = e | t.baseLanes;
	}
	function Eo() {
		I(wo, id), I(Co, Co.current);
	}
	function Do() {
		id = wo.current, F(Co), F(wo);
	}
	var Oo = P(null), ko = null;
	function Ao(e) {
		var t = e.alternate;
		I(Fo, Fo.current & 1), I(Oo, e), ko === null && (t === null || Co.current !== null || t.memoizedState !== null) && (ko = e);
	}
	function jo(e) {
		I(Fo, Fo.current), I(Oo, e), ko === null && (ko = e);
	}
	function Mo(e) {
		e.tag === 22 ? (I(Fo, Fo.current), I(Oo, e), ko === null && (ko = e)) : No();
	}
	function No() {
		I(Fo, Fo.current), I(Oo, Oo.current);
	}
	function Po(e) {
		F(Oo), ko === e && (ko = null), F(Fo);
	}
	var Fo = P(0);
	function Io(e, t) {
		I(Oo, Oo.current), I(Fo, t);
	}
	function Lo(e) {
		F(Fo), F(Oo), ko === e && (ko = null);
	}
	function Ro(e) {
		for (var t = e; t !== null;) {
			if (t.tag === 13) {
				var n = t.memoizedState;
				if (n !== null && (n = n.dehydrated, n === null || om(n) || sm(n))) return t;
			} else if (t.tag === 19 && t.memoizedProps.revealOrder !== "independent") {
				if (t.flags & 128) return t;
			} else if (t.child !== null) {
				t.child.return = t, t = t.child;
				continue;
			}
			if (t === e) break;
			for (; t.sibling === null;) {
				if (t.return === null || t.return === e) return null;
				t = t.return;
			}
			t.sibling.return = t.return, t = t.sibling;
		}
		return null;
	}
	var zo = 0, W = null, G = null, Bo = null, Vo = !1, Ho = !1, Uo = !1, Wo = 0, Go = 0, Ko = null, qo = 0;
	function Jo() {
		throw Error(a(321));
	}
	function Yo(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Rr(e[n], t[n])) return !1;
		return !0;
	}
	function Xo(e, t, n, r, i, a) {
		return zo = a, W = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, j.H = e === null || e.memoizedState === null ? pc : mc, Uo = !1, a = n(r, i), Uo = !1, Ho && (a = Qo(t, n, r, i)), Zo(e), a;
	}
	function Zo(e) {
		j.H = fc;
		var t = G !== null && G.next !== null;
		if (zo = 0, Bo = G = W = null, Vo = !1, Go = 0, Ko = null, t) throw Error(a(300));
		e === null || jc || (e = e.dependencies, e !== null && ba(e) && (jc = !0));
	}
	function Qo(e, t, n, r) {
		W = e;
		var i = 0;
		do {
			if (Ho && (Ko = null), Go = 0, Ho = !1, 25 <= i) throw Error(a(301));
			if (i += 1, Bo = G = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			j.H = hc, o = t(n, r);
		} while (Ho);
		return o;
	}
	function $o() {
		var e = j.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? os(t) : t, e = e.useState()[0], (G === null ? null : G.memoizedState) !== e && (W.flags |= 1024), t;
	}
	function es() {
		var e = Wo !== 0;
		return Wo = 0, e;
	}
	function ts(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function ns(e) {
		if (Vo) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			Vo = !1;
		}
		zo = 0, Bo = G = W = null, Ho = !1, Go = Wo = 0, Ko = null;
	}
	function rs() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return Bo === null ? W.memoizedState = Bo = e : Bo = Bo.next = e, Bo;
	}
	function is() {
		if (G === null) {
			var e = W.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = G.next;
		var t = Bo === null ? W.memoizedState : Bo.next;
		if (t !== null) Bo = t, G = e;
		else {
			if (e === null) throw W.alternate === null ? Error(a(467)) : Error(a(310));
			G = e, e = {
				memoizedState: G.memoizedState,
				baseState: G.baseState,
				baseQueue: G.baseQueue,
				queue: G.queue,
				next: null
			}, Bo === null ? W.memoizedState = Bo = e : Bo = Bo.next = e;
		}
		return Bo;
	}
	function as() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function os(e) {
		var t = Go;
		return Go += 1, Ko === null && (Ko = []), e = Za(Ko, e, t), t = W, (Bo === null ? t.memoizedState : Bo.next) === null && (t = t.alternate, j.H = t === null || t.memoizedState === null ? pc : mc), e;
	}
	function ss(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return os(e);
			if (e.$$typeof === me) return;
			if (e.$$typeof === D) return Sa(e);
		}
		throw Error(a(438, String(e)));
	}
	function cs(e) {
		var t = null, n = W.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = W.alternate;
			r !== null && (r = r.updateQueue, r !== null && (r = r.memoCache, r != null && (t = {
				data: r.data.map(function(e) {
					return e.slice();
				}),
				index: 0
			})));
		}
		if (t ??= {
			data: [],
			index: 0
		}, n === null && (n = as(), W.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = fe;
		return t.index++, n;
	}
	function ls(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function us(e) {
		return ds(is(), G, e);
	}
	function ds(e, t, n) {
		var r = e.queue;
		if (r === null) throw Error(a(311));
		r.lastRenderedReducer = n;
		var i = e.baseQueue, o = r.pending;
		if (o !== null) {
			if (i !== null) {
				var s = i.next;
				i.next = o.next, o.next = s;
			}
			t.baseQueue = i = o, r.pending = null;
		}
		if (o = e.baseState, i === null) e.memoizedState = o;
		else {
			t = i.next;
			var c = s = null, l = null, u = t, d = !1;
			do {
				var f = u.lane & -536870913;
				if (f === u.lane ? (zo & f) === f : (Y & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === Ia && (d = !0);
					else if ((zo & p) === p) {
						u = u.next, p === Ia && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, s = o) : l = l.next = f, W.lanes |= p, od |= p;
					f = u.action, Uo && n(o, f), o = u.hasEagerState ? u.eagerState : n(o, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, s = o) : l = l.next = p, W.lanes |= f, od |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? s = o : l.next = c, !Rr(o, e.memoizedState) && (jc = !0, d && (n = La, n !== null))) throw n;
			e.memoizedState = o, e.baseState = s, e.baseQueue = l, r.lastRenderedState = o;
		}
		return i === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function fs(e) {
		var t = is(), n = t.queue;
		if (n === null) throw Error(a(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, i = n.pending, o = t.memoizedState;
		if (i !== null) {
			n.pending = null;
			var s = i = i.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== i);
			Rr(o, t.memoizedState) || (jc = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function ps(e, t, n) {
		var r = W, i = is(), o = U;
		if (o) {
			if (n === void 0) throw Error(a(407));
			n = n();
		} else n = t();
		var s = !Rr((G || i).memoizedState, n);
		if (s && (i.memoizedState = n, jc = !0), i = i.queue, Rs(gs.bind(null, r, i, e), [e]), e = i.getSnapshot !== t || s || Bo !== null && !!(Bo.memoizedState.tag & 1), Ns(e ? 9 : 8, { destroy: void 0 }, hs.bind(null, r, i, n, t), null), e) {
			if (r.flags |= 2048, $u === null) throw Error(a(349));
			o || zo & 127 || ms(r, t, n);
		}
		return n;
	}
	function ms(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, t = W.updateQueue, t === null ? (t = as(), W.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
	}
	function hs(e, t, n, r) {
		t.value = n, t.getSnapshot = r, _s(t) && vs(e);
	}
	function gs(e, t, n) {
		return n(function() {
			_s(t) && vs(e);
		});
	}
	function _s(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !Rr(e, n);
		} catch {
			return !0;
		}
	}
	function vs(e) {
		var t = wi(e, 2);
		t !== null && Pd(t, e, 2);
	}
	function ys(e) {
		var t = rs();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), Uo) {
				qe(!0);
				try {
					n();
				} finally {
					qe(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: ls,
			lastRenderedState: e
		}, t;
	}
	function bs(e, t, n, r) {
		return e.baseState = n, ds(e, G, typeof r == "function" ? r : ls);
	}
	function xs(e, t, n, r, i) {
		if (lc(e)) throw Error(a(485));
		if (e = t.action, e !== null) {
			var o = {
				payload: i,
				action: e,
				next: null,
				isTransition: !0,
				status: "pending",
				value: null,
				reason: null,
				listeners: [],
				then: function(e) {
					o.listeners.push(e);
				}
			};
			j.T === null ? o.isTransition = !1 : n(!0), r(o), n = t.pending, n === null ? (o.next = t.pending = o, Ss(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function Ss(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = j.T, o = {};
			o.types = a === null ? null : a.types, j.T = o;
			try {
				var s = n(i, r), c = j.S;
				c !== null && c(o, s), Cs(e, t, s);
			} catch (n) {
				Ts(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), j.T = a;
			}
		} else try {
			a = n(i, r), Cs(e, t, a);
		} catch (n) {
			Ts(e, t, n);
		}
	}
	function Cs(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			ws(e, t, n);
		}, function(n) {
			return Ts(e, t, n);
		}) : ws(e, t, n);
	}
	function ws(e, t, n) {
		t.status = "fulfilled", t.value = n, Es(t), e.state = n, t = e.pending, t !== null && (n = t.next, n === t ? e.pending = null : (n = n.next, t.next = n, Ss(e, n)));
	}
	function Ts(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, Es(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function Es(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function Ds(e, t) {
		return t;
	}
	function Os(e, t) {
		if (U) {
			var n = $u.formState;
			if (n !== null) {
				a: {
					var r = W;
					if (U) {
						if (ta) {
							b: {
								for (var i = ta, a = ra; i.nodeType !== 8;) if (!a || (i = lm(i.nextSibling), i === null)) {
									i = null;
									break b;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								ta = lm(i.nextSibling), r = i.data === "F!";
								break a;
							}
						}
						aa(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = rs(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: Ds,
			lastRenderedState: t
		}, n.queue = r, n = oc.bind(null, W, r), r.dispatch = n, r = ys(!1), a = cc.bind(null, W, !1, r.queue), r = rs(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = xs.bind(null, W, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function ks(e) {
		return As(is(), G, e);
	}
	function As(e, t, n) {
		if (t = ds(e, t, Ds)[0], e = us(ls)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = os(t);
		} catch (e) {
			throw e === Ka ? Ja : e;
		}
		else r = t;
		t = is();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (W.flags |= 2048, Ns(9, { destroy: void 0 }, js.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function js(e, t) {
		e.action = t;
	}
	function Ms(e) {
		var t = is(), n = G;
		if (n !== null) return As(t, n, e);
		is(), t = t.memoizedState, n = is();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function Ns(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, t = W.updateQueue, t === null && (t = as(), W.updateQueue = t), n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function Ps() {
		return is().memoizedState;
	}
	function Fs(e, t, n, r) {
		var i = rs();
		W.flags |= e, i.memoizedState = Ns(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Is(e, t, n, r) {
		var i = is();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		G !== null && r !== null && Yo(r, G.memoizedState.deps) ? i.memoizedState = Ns(t, a, n, r) : (W.flags |= e, i.memoizedState = Ns(1 | t, a, n, r));
	}
	function Ls(e, t) {
		Fs(8390656, 8, e, t);
	}
	function Rs(e, t) {
		Is(2048, 8, e, t);
	}
	function zs(e) {
		W.flags |= 4;
		var t = W.updateQueue;
		if (t === null) t = as(), W.updateQueue = t, t.events = [e];
		else {
			var n = t.events;
			n === null ? t.events = [e] : n.push(e);
		}
	}
	function Bs(e) {
		var t = is().memoizedState;
		return zs({
			ref: t,
			nextImpl: e
		}), function() {
			if (q & 2) throw Error(a(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function Vs(e, t) {
		return Is(4, 2, e, t);
	}
	function Hs(e, t) {
		return Is(4, 4, e, t);
	}
	function Us(e, t) {
		if (typeof t == "function") {
			e = e();
			var n = t(e);
			return function() {
				typeof n == "function" ? n() : t(null);
			};
		}
		if (t != null) return e = e(), t.current = e, function() {
			t.current = null;
		};
	}
	function Ws(e, t, n) {
		n = n == null ? null : n.concat([e]), Is(4, 4, Us.bind(null, t, e), n);
	}
	function Gs() {}
	function Ks(e, t) {
		var n = is();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && Yo(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function qs(e, t) {
		var n = is();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && Yo(t, r[1])) return r[0];
		if (r = e(), Uo) {
			qe(!0);
			try {
				e();
			} finally {
				qe(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function Js(e, t, n) {
		return n === void 0 || zo & 1073741824 && !(Y & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = Md(), W.lanes |= e, od |= e, n);
	}
	function Ys(e, t, n, r) {
		return Rr(n, t) ? n : Co.current === null ? !(zo & 106) || zo & 1073741824 && !(Y & 261930) ? (jc = !0, e.memoizedState = n) : (e = Md(), W.lanes |= e, od |= e, t) : (e = Js(e, n, r), Rr(e, t) || (jc = !0), e);
	}
	function Xs(e, t, n, r, i) {
		var a = M.p;
		M.p = a !== 0 && 8 > a ? a : 8;
		var o = j.T, s = {};
		s.types = o === null ? null : o.types, j.T = s, cc(e, !1, t, n);
		try {
			var c = i(), l = j.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? sc(e, t, Ba(c, r), jd(e)) : sc(e, t, r, jd(e));
		} catch (n) {
			sc(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, jd());
		} finally {
			M.p = a, o !== null && s.types !== null && (o.types = s.types), j.T = o;
		}
	}
	function Zs() {}
	function Qs(e, t, n, r) {
		if (e.tag !== 5) throw Error(a(476));
		var i = $s(e).queue;
		Xs(e, i, t, ve, n === null ? Zs : function() {
			return ec(e), n(r);
		});
	}
	function $s(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: ve,
			baseState: ve,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: ls,
				lastRenderedState: ve
			},
			next: null
		};
		var n = {};
		return t.next = {
			memoizedState: n,
			baseState: n,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: ls,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, e = e.alternate, e !== null && (e.memoizedState = t), t;
	}
	function ec(e) {
		var t = $s(e);
		t.next === null && (t = e.alternate.memoizedState), sc(e, t.next.queue, {}, jd());
	}
	function tc() {
		return Sa(sh);
	}
	function nc() {
		return is().memoizedState;
	}
	function rc() {
		return is().memoizedState;
	}
	function ic(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = jd();
					e = mo(n);
					var r = ho(t, e, n);
					r !== null && (Pd(r, t, n), go(r, t, n)), t = { cache: ka() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function ac(e, t, n) {
		var r = jd();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, lc(e) ? uc(t, n) : (n = Ci(e, t, n, r), n !== null && (Pd(n, e, r), dc(n, t, r)));
	}
	function oc(e, t, n) {
		sc(e, t, n, jd());
	}
	function sc(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (lc(e)) uc(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer, a !== null)) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, Rr(s, o)) return Si(e, t, i, 0), $u === null && xi(), !1;
			} catch {}
			if (n = Ci(e, t, i, r), n !== null) return Pd(n, e, r), dc(n, t, r), !0;
		}
		return !1;
	}
	function cc(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: Pf(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, lc(e)) {
			if (t) throw Error(a(479));
		} else t = Ci(e, n, r, 2), t !== null && Pd(t, e, 2);
	}
	function lc(e) {
		var t = e.alternate;
		return e === W || t !== null && t === W;
	}
	function uc(e, t) {
		Ho = Vo = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function dc(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, dt(e, n);
		}
	}
	var fc = {
		readContext: Sa,
		use: ss,
		useCallback: Jo,
		useContext: Jo,
		useEffect: Jo,
		useImperativeHandle: Jo,
		useLayoutEffect: Jo,
		useInsertionEffect: Jo,
		useMemo: Jo,
		useReducer: Jo,
		useRef: Jo,
		useState: Jo,
		useDebugValue: Jo,
		useDeferredValue: Jo,
		useTransition: Jo,
		useSyncExternalStore: Jo,
		useId: Jo,
		useHostTransitionStatus: Jo,
		useFormState: Jo,
		useActionState: Jo,
		useOptimistic: Jo,
		useMemoCache: Jo,
		useCacheRefresh: Jo,
		useEffectEvent: Jo
	}, pc = {
		readContext: Sa,
		use: ss,
		useCallback: function(e, t) {
			return rs().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: Sa,
		useEffect: Ls,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Fs(4194308, 4, Us.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Fs(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Fs(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = rs();
			t = t === void 0 ? null : t;
			var r = e();
			if (Uo) {
				qe(!0);
				try {
					e();
				} finally {
					qe(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = rs();
			if (n !== void 0) {
				var i = n(t);
				if (Uo) {
					qe(!0);
					try {
						n(t);
					} finally {
						qe(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = ac.bind(null, W, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = rs();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = ys(e);
			var t = e.queue, n = oc.bind(null, W, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: Gs,
		useDeferredValue: function(e, t) {
			return Js(rs(), e, t);
		},
		useTransition: function() {
			var e = ys(!1);
			return e = Xs.bind(null, W, e.queue, !0, !1), rs().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = W, i = rs();
			if (U) {
				if (n === void 0) throw Error(a(407));
				n = n();
			} else {
				if (n = t(), $u === null) throw Error(a(349));
				Y & 127 || ms(r, t, n);
			}
			i.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return i.queue = o, Ls(gs.bind(null, r, o, e), [e]), r.flags |= 2048, Ns(9, { destroy: void 0 }, hs.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = rs(), t = $u.identifierPrefix;
			if (U) {
				var n = Ji, r = qi;
				n = (r & ~(1 << 32 - Je(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Wo++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = qo++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: tc,
		useFormState: Os,
		useActionState: Os,
		useOptimistic: function(e) {
			var t = rs();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = cc.bind(null, W, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: cs,
		useCacheRefresh: function() {
			return rs().memoizedState = ic.bind(null, W);
		},
		useEffectEvent: function(e) {
			var t = rs(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (q & 2) throw Error(a(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, mc = {
		readContext: Sa,
		use: ss,
		useCallback: Ks,
		useContext: Sa,
		useEffect: Rs,
		useImperativeHandle: Ws,
		useInsertionEffect: Vs,
		useLayoutEffect: Hs,
		useMemo: qs,
		useReducer: us,
		useRef: Ps,
		useState: function() {
			return us(ls);
		},
		useDebugValue: Gs,
		useDeferredValue: function(e, t) {
			return Ys(is(), G.memoizedState, e, t);
		},
		useTransition: function() {
			var e = us(ls)[0], t = is().memoizedState;
			return [typeof e == "boolean" ? e : os(e), t];
		},
		useSyncExternalStore: ps,
		useId: nc,
		useHostTransitionStatus: tc,
		useFormState: ks,
		useActionState: ks,
		useOptimistic: function(e, t) {
			return bs(is(), G, e, t);
		},
		useMemoCache: cs,
		useCacheRefresh: rc,
		useEffectEvent: Bs
	}, hc = {
		readContext: Sa,
		use: ss,
		useCallback: Ks,
		useContext: Sa,
		useEffect: Rs,
		useImperativeHandle: Ws,
		useInsertionEffect: Vs,
		useLayoutEffect: Hs,
		useMemo: qs,
		useReducer: fs,
		useRef: Ps,
		useState: function() {
			return fs(ls);
		},
		useDebugValue: Gs,
		useDeferredValue: function(e, t) {
			var n = is();
			return G === null ? Js(n, e, t) : Ys(n, G.memoizedState, e, t);
		},
		useTransition: function() {
			var e = fs(ls)[0], t = is().memoizedState;
			return [typeof e == "boolean" ? e : os(e), t];
		},
		useSyncExternalStore: ps,
		useId: nc,
		useHostTransitionStatus: tc,
		useFormState: Ms,
		useActionState: Ms,
		useOptimistic: function(e, t) {
			var n = is();
			return G === null ? (n.baseState = e, [e, n.queue.dispatch]) : bs(n, G, e, t);
		},
		useMemoCache: cs,
		useCacheRefresh: rc,
		useEffectEvent: Bs
	};
	function gc(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : S({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var _c = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = jd(), i = mo(r);
			i.payload = t, n != null && (i.callback = n), t = ho(e, i, r), t !== null && (Pd(t, e, r), go(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = jd(), i = mo(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), t = ho(e, i, r), t !== null && (Pd(t, e, r), go(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = jd(), r = mo(n);
			r.tag = 2, t != null && (r.callback = t), t = ho(e, r, n), t !== null && (Pd(t, e, n), go(t, e, n));
		}
	};
	function vc(e, t, n, r, i, a, o) {
		return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !zr(n, r) || !zr(i, a) : !0;
	}
	function yc(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && _c.enqueueReplaceState(t, t.state, null);
	}
	function bc(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = S({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function xc(e) {
		_i(e);
	}
	function Sc(e) {
		console.error(e);
	}
	function Cc(e) {
		_i(e);
	}
	function wc(e, t) {
		try {
			var n = e.onUncaughtError;
			n(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function Tc(e, t, n) {
		try {
			var r = e.onCaughtError;
			r(n.value, {
				componentStack: n.stack,
				errorBoundary: t.tag === 1 ? t.stateNode : null
			});
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function Ec(e, t, n) {
		return n = mo(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			wc(e, t);
		}, n;
	}
	function Dc(e) {
		return e = mo(e), e.tag = 3, e;
	}
	function Oc(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				Tc(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			Tc(t, n, r), typeof i != "function" && (vd === null ? vd = /* @__PURE__ */ new Set([this]) : vd.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function kc(e, t, n, r, i) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && ya(t, n, i, !0), n = Oo.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return ko === null ? Kd() : n.alternate === null && ad === 0 && (ad = 3), n.flags &= -257, n.flags |= 65536, n.lanes = i, r === Ya ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), mf(e, r, i)), !1;
					case 22: return n.flags |= 65536, r === Ya ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), mf(e, r, i)), !1;
				}
				throw Error(a(435, n.tag));
			}
			return mf(e, r, i), Kd(), !1;
		}
		if (U) return t = Oo.current, t === null ? (r !== ia && (t = Error(a(423), { cause: r }), da(zi(t, n))), e = e.current.alternate, e.flags |= 65536, i &= -i, e.lanes |= i, r = zi(r, n), i = Ec(e.stateNode, r, i), _o(e, i), ad !== 4 && (ad = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = i, r !== ia && (e = Error(a(422), { cause: r }), da(zi(e, n)))), !1;
		var o = Error(a(520), { cause: r });
		if (o = zi(o, n), dd === null ? dd = [o] : dd.push(o), ad !== 4 && (ad = 2), t === null) return !0;
		r = zi(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = i & -i, n.lanes |= e, e = Ec(n.stateNode, r, e), _o(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (vd === null || !vd.has(o)))) return n.flags |= 65536, i &= -i, n.lanes |= i, i = Dc(i), Oc(i, e, n, r), _o(n, i), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var Ac = Error(a(461)), jc = !1;
	function Mc(e, t, n, r) {
		t.child = e === null ? lo(t, null, n, r) : co(t, e.child, n, r);
	}
	function Nc(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return xa(t), r = Xo(e, t, n, o, a, i), s = es(), e !== null && !jc ? (ts(e, t, i), sl(e, t, i)) : (U && s && Zi(t), t.flags |= 1, Mc(e, t, r, i), t.child);
	}
	function Pc(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !Ai(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, Fc(e, t, a, r, i)) : (e = Ni(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !cl(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? zr : n, n(o, r) && e.ref === t.ref) return sl(e, t, i);
		}
		return t.flags |= 1, e = ji(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function Fc(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (zr(a, r) && e.ref === t.ref) {
				if (jc = !1, t.pendingProps = r = a, cl(e, i)) e.flags & 131072 && (jc = !0);
				else return t.lanes = e.lanes, sl(e, t, i);
			}
		}
		return Uc(e, t, n, r, i);
	}
	function Ic(e, t, n, r) {
		var i = r.children, a = e === null ? null : e.memoizedState;
		if (e === null && t.stateNode === null && (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), r.mode === "hidden") {
			if (t.flags & 128) {
				if (a = a === null ? n : a.baseLanes | n, e !== null) {
					for (r = t.child = e.child, i = 0; r !== null;) i = i | r.lanes | r.childLanes, r = r.sibling;
					r = i & ~a;
				} else r = 0, t.child = null;
				return Rc(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && Wa(t, a === null ? null : a.cachePool), a === null ? Eo() : To(t, a), Mo(t);
			else return r = t.lanes = 536870912, Rc(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && Wa(t, null), Eo(), No()) : (Wa(t, a.cachePool), To(t, a), No(), t.memoizedState = null);
		return Mc(e, t, i, n), t.child;
	}
	function Lc(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function Rc(e, t, n, r, i) {
		var a = Ua();
		return a = a === null ? null : {
			parent: Oa._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && Wa(t, null), Eo(), Mo(t), e !== null && ya(e, t, r, !0), t.childLanes = i, null;
	}
	function zc(e, t) {
		return t = Qc({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function Bc(e, t, n) {
		return co(t, e.child, null, n), e = zc(t, t.pendingProps), e.flags |= 2, Po(t), t.memoizedState = null, e;
	}
	function Vc(e, t, n) {
		var r = t.pendingProps, i = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (U) {
				if (r.mode === "hidden") return e = zc(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Lc(null, e);
				if (jo(t), (e = ta) ? (e = am(e, ra), e = e !== null && e.data === "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ki === null ? null : {
						id: qi,
						overflow: Ji
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ii(e), n.return = t, t.child = n, ea = t, ta = null)) : e = null, e === null) throw aa(t);
				return t.lanes = 536870912, null;
			}
			return zc(t, r);
		}
		var o = e.memoizedState;
		if (o !== null) {
			var s = o.dehydrated;
			if (jo(t), i) {
				if (t.flags & 256) t.flags &= -257, t = Bc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(a(558));
			} else if (jc || ya(e, t, n, !1), i = (n & e.childLanes) !== 0, jc || i) {
				if (Co.current === null) {
					if (r = $u, r !== null && (s = ft(r, n), s !== 0 && s !== o.retryLane)) throw o.retryLane = s, wi(e, s), Pd(r, e, s), Ac;
					Kd();
				}
				t = Bc(e, t, n);
			} else e = o.treeContext, ta = lm(s.nextSibling), ea = t, U = !0, na = null, ra = !1, e !== null && $i(t, e), t = zc(t, r), t.flags |= 134221824;
			return t;
		}
		return e = ji(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function Hc(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(a(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function Uc(e, t, n, r, i) {
		return xa(t), n = Xo(e, t, n, r, void 0, i), r = es(), e !== null && !jc ? (ts(e, t, i), sl(e, t, i)) : (U && r && Zi(t), t.flags |= 1, Mc(e, t, n, i), t.child);
	}
	function Wc(e, t, n, r, i, a) {
		return xa(t), t.updateQueue = null, n = Qo(t, r, n, i), Zo(e), r = es(), e !== null && !jc ? (ts(e, t, a), sl(e, t, a)) : (U && r && Zi(t), t.flags |= 1, Mc(e, t, n, a), t.child);
	}
	function Gc(e, t, n, r, i) {
		if (xa(t), t.stateNode === null) {
			var a = Di, o = n.contextType;
			typeof o == "object" && o && (a = Sa(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = _c, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, fo(t), o = n.contextType, a.context = typeof o == "object" && o ? Sa(o) : Di, a.state = t.memoizedState, o = n.getDerivedStateFromProps, typeof o == "function" && (gc(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && _c.enqueueReplaceState(a, a.state, null), bo(t, r, a, i), yo(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = bc(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = Di, typeof u == "object" && u && (o = Sa(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && yc(t, a, r, o), uo = !1;
			var f = t.memoizedState;
			a.state = f, bo(t, r, a, i), yo(), l = t.memoizedState, s || f !== l || uo ? (typeof d == "function" && (gc(t, n, d, r), l = t.memoizedState), (c = uo || vc(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, po(e, t), o = t.memoizedProps, u = bc(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = Di, typeof l == "object" && l && (c = Sa(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && yc(t, a, r, c), uo = !1, f = t.memoizedState, a.state = f, bo(t, r, a, i), yo();
			var p = t.memoizedState;
			o !== d || f !== p || uo || e !== null && e.dependencies !== null && ba(e.dependencies) ? (typeof s == "function" && (gc(t, n, s, r), p = t.memoizedState), (u = uo || vc(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && ba(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, Hc(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = co(t, e.child, null, i), t.child = co(t, null, n, i)) : Mc(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = sl(e, t, i), e;
	}
	function Kc(e, t, n, r) {
		return la(), t.flags |= 256, Mc(e, t, n, r), t.child;
	}
	var qc = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function Jc(e) {
		return {
			baseLanes: e,
			cachePool: Ga()
		};
	}
	function Yc(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= ld), e;
	}
	function Xc(e, t, n) {
		var r = t.pendingProps, i = !1, a = !!(t.flags & 128), o;
		if ((o = a) || (o = e !== null && e.memoizedState === null ? !1 : !!(Fo.current & 2)), o && (i = !0, t.flags &= -129), o = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (U) {
				if (i ? Ao(t) : No(), (e = ta) ? (e = am(e, ra), e = e !== null && e.data !== "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ki === null ? null : {
						id: qi,
						overflow: Ji
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ii(e), n.return = t, t.child = n, ea = t, ta = null)) : e = null, e === null) throw aa(t);
				return t.lanes = sm(e) ? 32 : 536870912, null;
			}
			return a = r.children, r = r.fallback, i ? (No(), i = t.mode, a = Qc({
				mode: "hidden",
				children: a
			}, i), r = Pi(r, i, n, null), a.return = t, r.return = t, a.sibling = r, t.child = a, r = t.child, r.memoizedState = Jc(n), r.childLanes = Yc(e, o, n), t.memoizedState = qc, Lc(null, r)) : (Ao(t), Zc(t, a));
		}
		var s = e.memoizedState;
		if (s !== null) {
			var c = s.dehydrated;
			if (c !== null) return el(e, t, a, o, r, c, s, n);
		}
		return i ? (No(), i = r.fallback, a = t.mode, s = e.child, c = s.sibling, r = ji(s, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = s.subtreeFlags & 1206910976, c === null ? (i = Pi(i, a, n, null), i.flags |= 2) : i = ji(c, i), i.return = t, r.return = t, r.sibling = i, t.child = r, Lc(null, r), r = t.child, i = e.child.memoizedState, i === null ? i = Jc(n) : (a = i.cachePool, a === null ? a = Ga() : (s = Oa._currentValue, a = a.parent === s ? a : {
			parent: s,
			pool: s
		}), i = {
			baseLanes: i.baseLanes | n,
			cachePool: a
		}), r.memoizedState = i, r.childLanes = Yc(e, o, n), t.memoizedState = qc, Lc(e.child, r)) : (Ao(t), n = e.child, e = n.sibling, n = ji(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && (o = t.deletions, o === null ? (t.deletions = [e], t.flags |= 16) : o.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function Zc(e, t) {
		return t = Qc({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function Qc(e, t) {
		return e = ki(22, e, null, t), e.lanes = 0, e;
	}
	function $c(e, t, n) {
		return co(t, e.child, null, n), e = Zc(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function el(e, t, n, r, i, o, s, c) {
		if (n) return t.flags & 256 ? (Ao(t), t.flags &= -257, $c(e, t, c)) : t.memoizedState === null ? (No(), o = i.fallback, s = t.mode, i = Qc({
			mode: "visible",
			children: i.children
		}, s), o = Pi(o, s, c, null), o.flags |= 2, i.return = t, o.return = t, i.sibling = o, t.child = i, co(t, e.child, null, c), i = t.child, i.memoizedState = Jc(c), i.childLanes = Yc(e, r, c), t.memoizedState = qc, Lc(null, i)) : (No(), t.child = e.child, t.flags |= 128, null);
		if (Ao(t), sm(o)) {
			if (r = o.nextSibling && o.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (i = Error(a(419)), i.stack = "", i.digest = r, da({
				value: i,
				source: null,
				stack: null
			})), $c(e, t, c);
		}
		if (jc || ya(e, t, c, !1), r = (c & e.childLanes) !== 0, jc || r) {
			if (Co.current !== null) return $c(e, t, c);
			if (r = $u, r !== null && (i = ft(r, c), i !== 0 && i !== s.retryLane)) throw s.retryLane = i, wi(e, i), Pd(r, e, i), Ac;
			return om(o) || Kd(), $c(e, t, c);
		}
		return om(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, ta = lm(o.nextSibling), ea = t, U = !0, na = null, ra = !1, e !== null && $i(t, e), t = Zc(t, i.children), t.flags |= 134221824, t);
	}
	function tl(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), _a(e.return, t, n);
	}
	function nl(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && Ro(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function rl(e, t, n, r, i, a) {
		var o = e.memoizedState;
		o === null ? e.memoizedState = {
			isBackwards: t,
			rendering: null,
			renderingStartTime: 0,
			last: r,
			tail: n,
			tailMode: i,
			treeForkCount: a
		} : (o.isBackwards = t, o.rendering = null, o.renderingStartTime = 0, o.last = r, o.tail = n, o.tailMode = i, o.treeForkCount = a);
	}
	function il(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function al(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = Fo.current;
		if (t.flags & 128) return Io(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, Io(t, o), i === "backwards" && e !== null ? (il(e), Mc(e, t, r, n), il(e)) : Mc(e, t, r, n), r = U ? Ui : 0, !s && e !== null && e.flags & 128) a: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && tl(e, n, t);
			else if (e.tag === 19) tl(e, n, t);
			else if (e.child !== null) {
				e.child.return = e, e = e.child;
				continue;
			}
			if (e === t) break a;
			for (; e.sibling === null;) {
				if (e.return === null || e.return === t) break a;
				e = e.return;
			}
			e.sibling.return = e.return, e = e.sibling;
		}
		switch (i) {
			case "backwards":
				n = nl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, il(t)), rl(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if (e = i.alternate, e !== null && Ro(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				rl(t, !0, n, null, a, r);
				break;
			case "together":
				rl(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: n = nl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), rl(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function ol(e, t, n) {
		var r = t.pendingProps;
		return ha(t, t.type, r.value), Mc(e, t, r.children, n), t.child;
	}
	function sl(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), od |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (ya(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(a(153));
		if (t.child !== null) {
			for (e = t.child, n = ji(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = ji(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function cl(e, t) {
		return (e.lanes & t) !== 0 || (e = e.dependencies, !!(e !== null && ba(e)));
	}
	function ll(e, t, n) {
		switch (t.tag) {
			case 3:
				we(t, t.stateNode.containerInfo), ha(t, Oa, e.memoizedState.cache), la();
				break;
			case 27:
			case 5:
				Ee(t);
				break;
			case 4:
				we(t, t.stateNode.containerInfo);
				break;
			case 10:
				ha(t, t.type, t.memoizedProps.value);
				break;
			case 31:
				if (t.memoizedState !== null) return t.flags |= 128, jo(t), null;
				break;
			case 13:
				var r = t.memoizedState;
				if (r !== null) {
					if (r.dehydrated !== null) return Ao(t), t.flags |= 128, null;
					r = ya(e, t, n, !1);
					var i = t.child.childLanes;
					return r || (n & i) !== 0 ? Xc(e, t, n) : (Ao(t), e = sl(e, t, n), e === null ? null : e.sibling);
				}
				Ao(t);
				break;
			case 19:
				if (t.flags & 128) return al(e, t, n);
				if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (ya(e, t, n, !1), (n & t.childLanes) !== 0), i) {
					if (r) return al(e, t, n);
					t.flags |= 128;
				}
				if (i = t.memoizedState, i !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), Io(t, Fo.current), r) break;
				return null;
			case 22: return t.lanes = 0, Ic(e, t, n, t.pendingProps);
			case 24: ha(t, Oa, e.memoizedState.cache);
		}
		return sl(e, t, n);
	}
	function ul(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) jc = !0;
			else {
				if (!cl(e, n) && !(t.flags & 128)) return jc = !1, ll(e, t, n);
				jc = !!(e.flags & 131072);
			}
		} else jc = !1, U && t.flags & 1048576 && Xi(t, Ui, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				a: {
					var r = t.pendingProps;
					if (e = Qa(t.elementType), t.type = e, typeof e == "function") Ai(e) ? (r = bc(e, r), t.tag = 1, t = Gc(null, t, e, r, n)) : (t.tag = 0, t = Uc(null, t, e, r, n));
					else {
						if (e != null) {
							var i = e.$$typeof;
							if (i === oe) {
								t.tag = 11, t = Nc(null, t, e, r, n);
								break a;
							}
							if (i === le) {
								t.tag = 14, t = Pc(null, t, e, r, n);
								break a;
							}
							if (i === D) {
								t.tag = 10, t.type = e, t = ol(null, t, n);
								break a;
							}
						}
						throw t = _e(e) || e, Error(a(306, t, ""));
					}
				}
				return t;
			case 0: return Uc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, i = bc(r, t.pendingProps), Gc(e, t, r, i, n);
			case 3:
				a: {
					if (we(t, t.stateNode.containerInfo), e === null) throw Error(a(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					i = o.element, po(e, t), bo(t, r, null, n);
					var s = t.memoizedState;
					if (r = s.cache, ha(t, Oa, r), r !== o.cache && va(t, [Oa], n, !0), yo(), r = s.element, o.isDehydrated) {
						if (o = {
							element: r,
							isDehydrated: !1,
							cache: s.cache
						}, t.updateQueue.baseState = o, t.memoizedState = o, t.flags & 256) {
							t = Kc(e, t, r, n);
							break a;
						}
						if (r !== i) {
							i = zi(Error(a(424)), t), da(i), t = Kc(e, t, r, n);
							break a;
						}
						switch (e = t.stateNode.containerInfo, e.nodeType) {
							case 9:
								e = e.body;
								break;
							default: e = e.nodeName === "HTML" ? e.ownerDocument.body : e;
						}
						for (ta = lm(e.firstChild), ea = t, U = !0, na = null, ra = !0, n = lo(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 134221824, n = n.sibling;
					} else {
						if (la(), r === i) {
							t = sl(e, t, n);
							break a;
						}
						Mc(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return Hc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : U || (t.stateNode = fp(t.type, t.pendingProps, Se.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return Ee(t), e === null && U && (r = t.stateNode = hm(t.type, t.pendingProps, Se.current), ea = t, ra = !0, i = ta, Sp(t.type) ? (um = i, ta = lm(r.firstChild)) : ta = i), Mc(e, t, t.pendingProps.children, n), Hc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && U && ((i = r = ta) && (r = rm(r, t.type, t.pendingProps, ra), r === null ? i = !1 : (t.stateNode = r, ea = t, ta = lm(r.firstChild), ra = !1, i = !0)), i || aa(t)), Ee(t), i = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, pp(i, o) ? r = null : s !== null && pp(i, s) && (t.flags |= 32), t.memoizedState !== null && (i = Xo(e, t, $o, null, null, n), sh._currentValue = i), Hc(e, t), Mc(e, t, r, n), t.child;
			case 6: return e === null && U && ((e = n = ta) && (n = im(n, t.pendingProps, ra), n === null ? e = !1 : (t.stateNode = n, ea = t, ta = null, e = !0)), e || aa(t)), null;
			case 13: return Xc(e, t, n);
			case 4: return we(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = co(t, null, r, n) : Mc(e, t, r, n), t.child;
			case 11: return Nc(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, Hc(e, t), Mc(e, t, r, n), t.child;
			case 8: return Mc(e, t, t.pendingProps.children, n), t.child;
			case 12: return Mc(e, t, t.pendingProps.children, n), t.child;
			case 10: return ol(e, t, n);
			case 9: return i = t.type._context, r = t.pendingProps.children, xa(t), i = Sa(i), r = r(i), t.flags |= 1, Mc(e, t, r, n), t.child;
			case 14: return Pc(e, t, t.type, t.pendingProps, n);
			case 15: return Fc(e, t, t.type, t.pendingProps, n);
			case 19: return al(e, t, n);
			case 31: return Vc(e, t, n);
			case 22: return Ic(e, t, n, t.pendingProps);
			case 24: return xa(t), r = Sa(Oa), e === null ? (i = Ua(), i === null && (i = $u, o = ka(), i.pooledCache = o, o.refCount++, o !== null && (i.pooledCacheLanes |= n), i = o), t.memoizedState = {
				parent: r,
				cache: i
			}, fo(t), ha(t, Oa, i)) : ((e.lanes & n) !== 0 && (po(e, t), bo(t, null, null, n), yo()), i = e.memoizedState, o = t.memoizedState, i.parent === r ? (r = o.cache, ha(t, Oa, r), r !== i.cache && va(t, [Oa], n, !0)) : (i = {
				parent: r,
				cache: r
			}, t.memoizedState = i, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = i), ha(t, Oa, r))), Mc(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : U && Zi(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : Hc(e, t), Mc(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(a(156, t.tag));
	}
	function dl(e) {
		e.flags |= 4;
	}
	function fl(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? Jm(t, r) : Jm(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (Ud()) e.flags |= 8192;
				else throw $a = Ya, qa;
			}
		} else e.flags &= -16777217;
	}
	function pl(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !Ym(t)) {
			if (Ud()) e.flags |= 8192;
			else throw $a = Ya, qa;
		}
	}
	function ml(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : ot(), e.lanes |= t, ud |= t);
	}
	function hl(e, t) {
		if (!U) switch (e.tailMode) {
			case "visible": break;
			case "collapsed":
				for (var n = e.tail, r = null; n !== null;) n.alternate !== null && (r = n), n = n.sibling;
				r === null ? t || e.tail === null ? e.tail = null : e.tail.sibling = null : r.sibling = null;
				break;
			default:
				for (t = e.tail, n = null; t !== null;) t.alternate !== null && (n = t), t = t.sibling;
				n === null ? e.tail = null : n.sibling = null;
		}
	}
	function gl(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 1206910976, r |= i.flags & 1206910976, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function _l(e, t, n) {
		var r = t.pendingProps;
		switch (Qi(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14: return gl(t), null;
			case 1: return gl(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), ga(Oa), Te(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (ca(t) ? dl(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, ua())), gl(t), null;
			case 26:
				var i = t.type, o = t.memoizedState;
				return e === null ? (dl(t), o === null ? (gl(t), fl(t, i, null, r, n)) : (gl(t), pl(t, o))) : o ? o === e.memoizedState ? (gl(t), t.flags &= -16777217) : (dl(t), gl(t), pl(t, o)) : (e = e.memoizedProps, e !== r && dl(t), gl(t), fl(t, i, e, r, n)), null;
			case 27:
				if (De(t), n = Se.current, i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && dl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return gl(t), t.subtreeFlags &= -33554433, null;
					}
					e = be.current, ca(t) ? oa(t, e) : (e = hm(i, r, n), t.stateNode = e, dl(t));
				}
				return gl(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (De(t), i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && dl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return gl(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = be.current, ca(t)) oa(t, o);
					else {
						var s = lp(Se.current);
						switch (o) {
							case 1:
								o = s.createElementNS("http://www.w3.org/2000/svg", i);
								break;
							case 2:
								o = s.createElementNS("http://www.w3.org/1998/Math/MathML", i);
								break;
							default: switch (i) {
								case "svg":
									o = s.createElementNS("http://www.w3.org/2000/svg", i);
									break;
								case "math":
									o = s.createElementNS("http://www.w3.org/1998/Math/MathML", i);
									break;
								case "script":
									o = s.createElement("div"), o.innerHTML = "<script><\/script>", o = o.removeChild(o.firstChild);
									break;
								case "select":
									o = typeof r.is == "string" ? s.createElement("select", { is: r.is }) : s.createElement("select"), r.multiple ? o.multiple = !0 : r.size && (o.size = r.size);
									break;
								default: o = typeof r.is == "string" ? s.createElement(i, { is: r.is }) : s.createElement(i);
							}
						}
						o[_t] = t, o[vt] = r;
						a: for (s = t.child; s !== null;) {
							if (s.tag === 5 || s.tag === 6) o.appendChild(s.stateNode);
							else if (s.tag !== 4 && s.tag !== 27 && s.child !== null) {
								s.child.return = s, s = s.child;
								continue;
							}
							if (s === t) break a;
							for (; s.sibling === null;) {
								if (s.return === null || s.return === t) break a;
								s = s.return;
							}
							s.sibling.return = s.return, s = s.sibling;
						}
						t.stateNode = o;
						a: switch (np(o, i, r), i) {
							case "button":
							case "input":
							case "select":
							case "textarea":
								r = !!r.autoFocus;
								break a;
							case "img":
								r = !0;
								break a;
							default: r = !1;
						}
						r && dl(t);
					}
				}
				return gl(t), t.subtreeFlags &= -33554433, fl(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && dl(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(a(166));
					if (e = Se.current, ca(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, i = ea, i !== null) switch (i.tag) {
							case 27:
							case 5: r = i.memoizedProps;
						}
						e[_t] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || ep(e.nodeValue, n)), e || aa(t, !0);
					} else e = lp(e).createTextNode(r), e[_t] = t, t.stateNode = e;
				}
				return gl(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = ca(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(a(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(557));
							e[_t] = t;
						} else la(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						gl(t), e = !1;
					} else n = ua(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (Po(t), t) : (Po(t), null);
					if (t.flags & 128) throw Error(a(558));
				}
				return gl(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (i = ca(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!i) throw Error(a(318));
							if (i = t.memoizedState, i = i === null ? null : i.dehydrated, !i) throw Error(a(317));
							i[_t] = t;
						} else la(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						gl(t), i = !1;
					} else i = ua(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = i), i = !0;
					if (!i) return t.flags & 256 ? (Po(t), t) : (Po(t), null);
				}
				return Po(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, i = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (i = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== i && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), ml(t, t.updateQueue), gl(t), null);
			case 4: return Te(), e === null && Wf(t.stateNode.containerInfo), t.flags |= 67108864, gl(t), null;
			case 10: return ga(t.type), gl(t), null;
			case 19:
				if (Lo(t), r = t.memoizedState, r === null) return gl(t), null;
				if (i = !!(t.flags & 128), o = r.rendering, o === null) {
					if (i) hl(r, !1);
					else {
						if (ad !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (o = Ro(e), o !== null) {
								for (t.flags |= 128, hl(r, !1), e = o.updateQueue, t.updateQueue = e, ml(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Mi(n, e), n = n.sibling;
								return Io(t, Fo.current & 1 | 2), U && Yi(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && ze() > gd && (t.flags |= 128, i = !0, hl(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!i) {
						if (e = Ro(o), e !== null) {
							if (t.flags |= 128, i = !0, e = e.updateQueue, t.updateQueue = e, ml(t, e), hl(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !U) return gl(t), null;
						} else 2 * ze() - r.renderingStartTime > gd && n !== 536870912 && (t.flags |= 128, i = !0, hl(r, !1), t.lanes = 4194304);
					}
					r.isBackwards ? (o.sibling = t.child, t.child = o) : (e = r.last, e === null ? t.child = o : e.sibling = o, r.last = o);
				}
				if (r.tail !== null) {
					e = r.tail;
					a: {
						for (n = e; n !== null;) {
							if (n.alternate !== null) {
								n = !1;
								break a;
							}
							n = n.sibling;
						}
						n = !0;
					}
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = ze(), e.sibling = null, o = Fo.current, o = i ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || U ? Io(t, o) : (n = o, I(Oo, t), I(Fo, n), ko === null && (ko = t)), U && Yi(t, r.treeForkCount), e;
				}
				return gl(t), null;
			case 22:
			case 23: return Po(t), Do(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (gl(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : gl(t), n = t.updateQueue, n !== null && ml(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && F(Ha), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), ga(Oa), gl(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, gl(t), null;
		}
		throw Error(a(156, t.tag));
	}
	function vl(e, t) {
		switch (Qi(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return ga(Oa), Te(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return De(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (Po(t), t.alternate === null) throw Error(a(340));
					la();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (Po(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(a(340));
					la();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return Lo(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return Te(), null;
			case 10: return ga(t.type), null;
			case 22:
			case 23: return Po(t), Do(), e !== null && F(Ha), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return ga(Oa), null;
			case 25: return null;
			default: return null;
		}
	}
	function yl(e, t) {
		switch (Qi(t), t.tag) {
			case 3:
				ga(Oa), Te();
				break;
			case 26:
			case 27:
			case 5:
				De(t);
				break;
			case 4:
				Te();
				break;
			case 31:
				t.memoizedState !== null && Po(t);
				break;
			case 13:
				Po(t);
				break;
			case 19:
				Lo(t);
				break;
			case 10:
				ga(t.type);
				break;
			case 22:
			case 23:
				Po(t), Do(), e !== null && F(Ha);
				break;
			case 24: ga(Oa);
		}
	}
	function bl(e, t) {
		try {
			var n = t.updateQueue, r = n === null ? null : n.lastEffect;
			if (r !== null) {
				var i = r.next;
				n = i;
				do {
					if ((n.tag & e) === e) {
						r = void 0;
						var a = n.create, o = n.inst;
						r = a(), o.destroy = r;
					}
					n = n.next;
				} while (n !== i);
			}
		} catch (e) {
			Z(t, t.return, e);
		}
	}
	function xl(e, t, n) {
		try {
			var r = t.updateQueue, i = r === null ? null : r.lastEffect;
			if (i !== null) {
				var a = i.next;
				r = a;
				do {
					if ((r.tag & e) === e) {
						var o = r.inst, s = o.destroy;
						if (s !== void 0) {
							o.destroy = void 0, i = t;
							var c = n, l = s;
							try {
								l();
							} catch (e) {
								Z(i, c, e);
							}
						}
					}
					r = r.next;
				} while (r !== a);
			}
		} catch (e) {
			Z(t, t.return, e);
		}
	}
	function Sl(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				So(t, n);
			} catch (t) {
				Z(e, e.return, t);
			}
		}
	}
	function Cl(e, t, n) {
		n.props = bc(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			Z(e, t, n);
		}
	}
	function wl(e, t) {
		try {
			var n = e.ref;
			if (n !== null) {
				switch (e.tag) {
					case 26:
					case 27:
					case 5:
						var r = e.stateNode;
						break;
					case 30:
						var i = e.stateNode, a = mi(e.memoizedProps, i);
						(i.ref === null || i.ref.name !== a) && (i.ref = Pp(a)), r = i.ref;
						break;
					case 7:
						if (e.stateNode === null) {
							var o = new Fp(e);
							p(e.child, !1, Qp, o, void 0, void 0), e.stateNode = o;
						}
						r = e.stateNode;
						break;
					default: r = e.stateNode;
				}
				typeof n == "function" ? e.refCleanup = n(r) : n.current = r;
			}
		} catch (n) {
			Z(e, t, n);
		}
	}
	function Tl(e, t) {
		var n = e.ref, r = e.refCleanup;
		if (n !== null) {
			if (typeof r == "function") try {
				r();
			} catch (n) {
				Z(e, t, n);
			} finally {
				e.refCleanup = null, e = e.alternate, e != null && (e.refCleanup = null);
			}
			else if (typeof n == "function") try {
				n(null);
			} catch (n) {
				Z(e, t, n);
			}
			else n.current = null;
		}
	}
	function El(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) em(e.stateNode, t[n]);
	}
	function Dl(e) {
		for (var t = e.return; t !== null && (Al(t) && em(e.stateNode, t.stateNode), !kl(t));) t = t.return;
	}
	function Ol(e) {
		for (var t = e.return; t !== null && (Al(t) && tm(e.stateNode, t.stateNode), !kl(t));) t = t.return;
	}
	function kl(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function Al(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function jl(e) {
		var t = e.type, n = e.memoizedProps, r = e.stateNode;
		try {
			a: switch (t) {
				case "button":
				case "input":
				case "select":
				case "textarea":
					n.autoFocus && r.focus();
					break a;
				case "img": n.src ? r.src = n.src : n.srcSet && (r.srcset = n.srcSet);
			}
		} catch (t) {
			Z(e, e.return, t);
		}
	}
	function Ml(e, t, n) {
		try {
			var r = e.stateNode;
			ip(r, e.type, n, t), r[vt] = t;
		} catch (t) {
			Z(e, e.return, t);
		}
	}
	function Nl(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && Sp(e.type) || e.tag === 4;
	}
	function Pl(e) {
		a: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || Nl(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && Sp(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue a;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function Fl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = hn)), El(e, r), H = !0;
		else if (i !== 4 && (i === 27 && (El(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Fl(e, t, n, r), e = e.sibling; e !== null;) Fl(e, t, n, r), e = e.sibling;
	}
	function Il(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), El(e, r), H = !0;
		else if (i !== 4 && (i === 27 && (El(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Il(e, t, n, r), e = e.sibling; e !== null;) Il(e, t, n, r), e = e.sibling;
	}
	function Ll(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[_t] = e, t[vt] = n;
		} catch (t) {
			Z(e, e.return, t);
		}
	}
	var Rl = !1, zl = null;
	function Bl(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (Rl = !0);
	}
	var Vl = null;
	function Hl() {
		var e = Vl;
		return Vl = null, e;
	}
	var Ul = 0;
	function Wl(e, t, n, r, i) {
		return Ul = 0, Gl(e.child, t, n, r, i);
	}
	function Gl(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = Op(o);
					r.push(s), s.view && (a = !0);
				} else a || Op(o).view && (a = !0);
				Rl = !0, Tp(o, Ul === 0 ? t : t + "_" + Ul, n), Ul++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || Gl(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function Kl(e, t) {
		for (; e !== null;) e.tag === 5 ? Ep(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || Kl(e.child, t), e = e.sibling;
	}
	function ql(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (ql(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(a(544));
				var n = t.name;
				t = gi(t.default, t.share), t !== "none" && (Wl(e, n, t, null, !1) || Kl(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function Jl(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = mi(r, n), a = gi(r.default, n.paired ? r.share : r.enter);
			a === "none" ? ql(e) : Wl(e, i, a, null, !1) ? (ql(e), n.paired || t || Nd(e, r.onEnter)) : Kl(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Jl(e, t), e = e.sibling;
		else ql(e);
	}
	function Yl(e) {
		if (zl !== null && zl.size !== 0) {
			var t = zl;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = gi(n.default, n.share);
								if (a !== "none" && (Wl(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, Nd(e, n.onShare)) : Kl(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					Yl(e);
				}
				e = e.sibling;
			}
		}
	}
	function Xl(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = mi(t, e.stateNode), r = zl === null ? void 0 : zl.get(n), i = gi(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (Wl(e, n, i, null, !1) ? r === void 0 ? Nd(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, zl.delete(n), Nd(e, t.onShare)) : Kl(e.child, !1)), zl !== null && Yl(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Xl(e), e = e.sibling;
		else zl !== null && Yl(e);
	}
	function Zl(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = mi(t, e.stateNode);
				t = gi(t.default, t.update), e.flags &= -5, t !== "none" && Wl(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && Zl(e);
			e = e.sibling;
		}
	}
	function Ql(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, Kl(e.child, !1));
				}
				Ql(e);
			}
			e = e.sibling;
		}
	}
	function $l(e) {
		if (e.tag === 30) e.stateNode.paired = null, Kl(e.child, !1), Ql(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) $l(e), e = e.sibling;
		else Ql(e);
	}
	function eu(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? Kl(e.child, !1) : e.subtreeFlags & 33554432 && eu(e), e = e.sibling;
	}
	function tu(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && Ul < a.length) {
					var l = a[Ul], u = Op(c);
					(l.view || u.view) && (s = !0);
					var d;
					if (d = !(e.flags & 4)) {
						if (u.clip) d = !0;
						else {
							d = l.rect;
							var f = u.rect;
							d = d.y !== f.y || d.x !== f.x || d.height !== f.height || d.width !== f.width;
						}
					}
					d && (e.flags |= 4), u.abs ? u = !l.abs : (l = l.rect, u = u.rect, u = l.height !== u.height || l.width !== u.width), u && (e.flags |= 32);
				} else e.flags |= 32;
				e.flags & 4 && Tp(c, Ul === 0 ? n : n + "_" + Ul, i), s && e.flags & 4 || (Vl === null && (Vl = []), Vl.push(c, Ul === 0 ? r : r + "_" + Ul, t.memoizedProps)), Ul++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : tu(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function nu(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = mi(n, r), a = gi(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(kp);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				Ul = 0, i = tu(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || Nd(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && nu(e, t);
			e = e.sibling;
		}
	}
	var ru = !1, K = !1, iu = !1, au = !1, ou = typeof WeakSet == "function" ? WeakSet : Set, su = null, cu = !1, lu = !1, uu = !1, du = !1;
	function fu(e, t, n) {
		if (e = e.containerInfo, sp = gh, e = Wr(e), Gr(e)) {
			if ("selectionStart" in e) var r = {
				start: e.selectionStart,
				end: e.selectionEnd
			};
			else a: {
				r = (r = e.ownerDocument) && r.defaultView || window;
				var i = r.getSelection && r.getSelection();
				if (i && i.rangeCount !== 0) {
					r = i.anchorNode;
					var a = i.anchorOffset, o = i.focusNode;
					i = i.focusOffset;
					try {
						r.nodeType, o.nodeType;
					} catch {
						r = null;
						break a;
					}
					var s = 0, c = -1, l = -1, u = 0, d = 0, f = e, p = null;
					b: for (;;) {
						for (var m; f !== r || a !== 0 && f.nodeType !== 3 || (c = s + a), f !== o || i !== 0 && f.nodeType !== 3 || (l = s + i), f.nodeType === 3 && (s += f.nodeValue.length), (m = f.firstChild) !== null;) p = f, f = m;
						for (;;) {
							if (f === e) break b;
							if (p === r && ++u === a && (c = s), p === o && ++d === i && (l = s), (m = f.nextSibling) !== null) break;
							f = p, p = f.parentNode;
						}
						f = m;
					}
					r = c === -1 || l === -1 ? null : {
						start: c,
						end: l
					};
				} else r = null;
			}
			r ||= {
				start: 0,
				end: 0
			};
		} else r = null;
		for (cp = {
			focusedElem: e,
			selectionRange: r
		}, gh = !1, n = (n & 335544064) === n, su = t, t = n ? 9270 : 1024; su !== null;) {
			if (e = su, n && (r = e.deletions, r !== null)) for (a = 0; a < r.length; a++) n && Xl(r[a]);
			if (e.alternate === null && e.flags & 2) n && Bl(e), pu(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && Xl(r), pu(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && Bl(e), pu(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, su = r) : (n && Zl(e), pu(n));
			}
		}
		zl = null;
	}
	function pu(e) {
		for (; su !== null;) {
			var t = su, n = e, r = t.alternate, i = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (i & 1024 && r !== null) {
						n = void 0, i = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = bc(t.type, i);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							Z(t, t.return, e);
						}
					}
					break;
				case 3:
					if (i & 1024) {
						if (r = t.stateNode.containerInfo, n = r.nodeType, n === 9) nm(r);
						else if (n === 1) switch (r.nodeName) {
							case "HEAD":
							case "HTML":
							case "BODY":
								nm(r);
								break;
							default: r.textContent = "";
						}
					}
					break;
				case 5:
				case 26:
				case 27:
				case 6:
				case 4:
				case 17: break;
				case 30:
					n && r !== null && (n = mi(r.memoizedProps, r.stateNode), i = t.memoizedProps, i = gi(i.default, i.update), i !== "none" && Wl(r, n, i, r.memoizedState = [], !0));
					break;
				default: if (i & 1024) throw Error(a(163));
			}
			if (r = t.sibling, r !== null) {
				r.return = t.return, su = r;
				break;
			}
			su = t.return;
		}
	}
	function mu(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				Pu(e, n), r & 4 && bl(5, n);
				break;
			case 1:
				if (Pu(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						Z(n, n.return, e);
					}
					else {
						var i = bc(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							Z(n, n.return, e);
						}
					}
				}
				r & 64 && Sl(n), r & 512 && wl(n, n.return);
				break;
			case 3:
				if (Pu(e, n), r & 64 && (e = n.updateQueue, e !== null)) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
							t = n.child.stateNode;
							break;
						case 1: t = n.child.stateNode;
					}
					try {
						So(e, t);
					} catch (e) {
						Z(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && Ll(n);
			case 26:
			case 5:
				Pu(e, n), t === null && r & 4 && jl(n), r & 512 && wl(n, n.return);
				break;
			case 12:
				Pu(e, n);
				break;
			case 31:
				Pu(e, n), r & 4 && Cu(e, n);
				break;
			case 13:
				Pu(e, n), r & 4 && wu(e, n), r & 64 && (e = n.memoizedState, e !== null && (e = e.dehydrated, e !== null && (n = _f.bind(null, n), cm(e, n))));
				break;
			case 22:
				if (r = n.memoizedState !== null || ru, !r) {
					var a = t !== null && t.memoizedState !== null || K;
					t = ru, i = K, ru = r, (K = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), Iu(e, n, r)) : Pu(e, n), ru = t, K = i;
				}
				break;
			case 30:
				Pu(e, n), r & 512 && wl(n, n.return);
				break;
			case 7: r & 512 && wl(n, n.return);
			default: Pu(e, n);
		}
	}
	function hu(e, t) {
		for (e = e.child; e !== null;) gu(e, t), e = e.sibling;
	}
	function gu(e, t) {
		switch (e.tag) {
			case 5:
			case 26:
				try {
					var n = e.stateNode;
					if (t) {
						var r = n.style;
						typeof r.setProperty == "function" ? r.setProperty("display", "none", "important") : r.display = "none";
					} else {
						var i = e.stateNode, a = e.memoizedProps.style, o = a != null && a.hasOwnProperty("display") ? a.display : null;
						i.style.display = o == null || typeof o == "boolean" ? "" : ("" + o).trim();
					}
				} catch (t) {
					Z(e, e.return, t);
				}
				_u(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, H = !0;
				} catch (t) {
					Z(e, e.return, t);
				}
				break;
			case 18:
				try {
					var s = e.stateNode;
					t ? wp(s, !0) : wp(e.stateNode, !1);
				} catch (t) {
					Z(e, e.return, t);
				}
				break;
			case 22:
			case 23:
				e.memoizedState === null && hu(e, t);
				break;
			default: hu(e, t);
		}
	}
	function _u(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			a: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						gu(n, r);
						break a;
					case 22:
						n.memoizedState === null && _u(n, r);
						break a;
					default: _u(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function vu(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, vu(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && Et(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var yu = null, bu = !1;
	function xu(e, t, n) {
		for (n = n.child; n !== null;) Su(e, t, n), n = n.sibling;
	}
	function Su(e, t, n) {
		if (B && typeof B.onCommitFiberUnmount == "function") try {
			B.onCommitFiberUnmount(Ke, n);
		} catch {}
		switch (n.tag) {
			case 26:
				K || Tl(n, t), xu(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !K && (n = n.stateNode, n.parentNode.removeChild(n));
				break;
			case 27:
				K || Tl(n, t), Ol(n);
				var r = yu, i = bu;
				Sp(n.type) && (yu = n.stateNode, bu = !1), xu(e, t, n), gm(n.stateNode, n.type, n.memoizedProps), yu = r, bu = i;
				break;
			case 5: K || Tl(n, t), Ol(n);
			case 6:
				if (n.tag === 6 && Ol(n), r = yu, i = bu, yu = null, xu(e, t, n), yu = r, bu = i, yu !== null) {
					if (bu) try {
						(yu.nodeType === 9 ? yu.body : yu.nodeName === "HTML" ? yu.ownerDocument.body : yu).removeChild(n.stateNode), H = !0;
					} catch (e) {
						Z(n, t, e);
					}
					else try {
						yu.removeChild(n.stateNode), H = !0;
					} catch (e) {
						Z(n, t, e);
					}
				}
				break;
			case 18:
				yu !== null && (bu ? (e = yu, Cp(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), Hh(e)) : Cp(yu, n.stateNode));
				break;
			case 4:
				r = yu, i = bu, yu = n.stateNode.containerInfo, bu = !0, xu(e, t, n), yu = r, bu = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				xl(2, n, t), K || xl(4, n, t), xu(e, t, n);
				break;
			case 1:
				K || (Tl(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function" && Cl(n, t, r)), xu(e, t, n);
				break;
			case 21:
				xu(e, t, n);
				break;
			case 22:
				K = (r = K) || n.memoizedState !== null, xu(e, t, n), K = r;
				break;
			case 30:
				Tl(n, t), xu(e, t, n);
				break;
			case 7:
				K || Tl(n, t), xu(e, t, n);
				break;
			default: xu(e, t, n);
		}
	}
	function Cu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null))) {
			e = e.dehydrated;
			try {
				Hh(e);
			} catch (e) {
				Z(t, t.return, e);
			}
		}
	}
	function wu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null && (e = e.dehydrated, e !== null)))) try {
			Hh(e);
		} catch (e) {
			Z(t, t.return, e);
		}
	}
	function Tu(e) {
		switch (e.tag) {
			case 31:
			case 13:
			case 19:
				var t = e.stateNode;
				return t === null && (t = e.stateNode = new ou()), t;
			case 22: return e = e.stateNode, t = e._retryCache, t === null && (t = e._retryCache = new ou()), t;
			default: throw Error(a(435, e.tag));
		}
	}
	function Eu(e, t) {
		var n = Tu(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = vf.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function Du(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var i = 0; i < r.length; i++) {
			var o = r[i], s = e, c = t, l = c;
			a: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (Sp(l.type)) {
							yu = l.stateNode, bu = !1;
							break a;
						}
						break;
					case 5:
						yu = l.stateNode, bu = !1;
						break a;
					case 3:
					case 4:
						yu = l.stateNode.containerInfo, bu = !0;
						break a;
				}
				l = l.return;
			}
			if (yu === null) throw Error(a(160));
			Su(s, c, o), yu = null, bu = !1, s = o.alternate, s !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) ku(t, e, n), t = t.sibling;
	}
	var Ou = null;
	function ku(e, t, n) {
		var r = e.alternate, i = e.flags;
		switch (e.tag) {
			case 0:
			case 11:
			case 14:
			case 15:
				if (i & 4 && (r = e.updateQueue, r = r === null ? null : r.events, r !== null)) for (var o = 0; o < r.length; o++) {
					var s = r[o];
					s.ref.impl = s.nextImpl;
				}
				Du(t, e, n), Au(e), i & 4 && (xl(3, e, e.return), bl(3, e), xl(5, e, e.return));
				break;
			case 1:
				Du(t, e, n), Au(e), i & 512 && (K || r === null || Tl(r, r.return)), i & 64 && ru && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (o = Ou, Du(t, e, n), Au(e), i & 512 && (K || r === null || Tl(r, r.return)), i & 4) {
					if (i = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (ru) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, i = o.ownerDocument || o;
										b: switch (t) {
											case "title":
												r = i.getElementsByTagName("title")[0], (!r || r[wt] || r[_t] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = i.createElement(t), i.head.insertBefore(r, i.querySelector("head > title"))), np(r, t, n), r[_t] = e, Nt(r), t = r;
												break a;
											case "link":
												if (o = Gm("link", "href", i).get(t + (n.href || ""))) {
													for (s = 0; s < o.length; s++) if (r = o[s], r.getAttribute("href") === (n.href == null || n.href === "" ? null : n.href) && r.getAttribute("rel") === (n.rel == null ? null : n.rel) && r.getAttribute("title") === (n.title == null ? null : n.title) && r.getAttribute("crossorigin") === (n.crossOrigin == null ? null : n.crossOrigin)) {
														o.splice(s, 1);
														break b;
													}
												}
												r = i.createElement(t), np(r, t, n), i.head.appendChild(r);
												break;
											case "meta":
												if (o = Gm("meta", "content", i).get(t + (n.content || ""))) {
													for (s = 0; s < o.length; s++) if (r = o[s], r.getAttribute("content") === (n.content == null ? null : "" + n.content) && r.getAttribute("name") === (n.name == null ? null : n.name) && r.getAttribute("property") === (n.property == null ? null : n.property) && r.getAttribute("http-equiv") === (n.httpEquiv == null ? null : n.httpEquiv) && r.getAttribute("charset") === (n.charSet == null ? null : n.charSet)) {
														o.splice(s, 1);
														break b;
													}
												}
												r = i.createElement(t), np(r, t, n), i.head.appendChild(r);
												break;
											default: throw Error(a(468, t));
										}
										r[_t] = e, Nt(r), t = r;
									}
									e.stateNode = t;
								}
							} else ru || Km(o, e.type, e.stateNode);
						} else e.stateNode = Bm(o, n, e.memoizedProps);
					} else i === n ? n === null && e.stateNode !== null && Ml(e, e.memoizedProps, r.memoizedProps) : (i === null ? (t = r.stateNode, t === null || K || t.parentNode.removeChild(t)) : i.count--, n === null ? ru || Km(o, e.type, e.stateNode) : Bm(o, n, e.memoizedProps));
				}
				break;
			case 27:
				Du(t, e, n), Au(e), i & 512 && (K || r === null || Tl(r, r.return)), r !== null && i & 4 && Ml(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = iu, iu = !1, Du(t, e, n), iu = o, Au(e), i & 512 && (K || r === null || Tl(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						sn(t, ""), H = !0;
					} catch (t) {
						Z(e, e.return, t);
					}
				}
				i & 4 && e.stateNode != null && (t = e.memoizedProps, Ml(e, t, r === null ? t : r.memoizedProps)), i & 1024 && (au = !0);
				break;
			case 6:
				if (Du(t, e, n), Au(e), i & 4) {
					if (e.stateNode === null) throw Error(a(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, H = !0;
					} catch (t) {
						Z(e, e.return, t);
					}
				}
				break;
			case 3:
				if (H = !1, Wm = null, o = Ou, Ou = bm(t.containerInfo), Du(t, e, n), Ou = o, Au(e), i & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					Z(e, e.return, t);
				}
				au && (au = !1, ju(e)), H = !1;
				break;
			case 4:
				i = iu, iu = ru, r = Ut(), o = Ou, Ou = bm(e.stateNode.containerInfo), Du(t, e, n), Au(e), Ou = o, H && lu && (uu = !0), H = r, iu = i;
				break;
			case 12:
				Du(t, e, n), Au(e);
				break;
			case 31:
				Du(t, e, n), Au(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Eu(e, t)));
				break;
			case 13:
				Du(t, e, n), Au(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (md = ze()), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Eu(e, t)));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = ru, l = K, u = iu;
				ru = c || o, iu = u || o, K = l || s, Du(t, e, n), K = l, iu = u, ru = c, Au(e), i & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || ru || K || (t = s || K, n = ru, r = K, ru = o || ru, K = t, Fu(e, 2), ru = n, K = r), !o && iu || hu(e, o)), i & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, Eu(e, n))));
				break;
			case 19:
				Du(t, e, n), Au(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Eu(e, t)));
				break;
			case 30:
				i & 512 && (K || r === null || Tl(r, r.return)), i = Ut(), o = lu, s = (n & 335544064) === n, c = e.memoizedProps, lu = s && gi(c.default, c.update) !== "none", Du(t, e, n), Au(e), s && r !== null && H && (e.flags |= 4), lu = o, H = i;
				break;
			case 21: break;
			case 7: i & 512 && (K || r === null || Tl(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: Du(t, e, n), Au(e);
		}
	}
	function Au(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (Nl(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var i = e.return; i !== null;) {
					if (Al(i)) {
						var o = i.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (kl(i)) break;
					i = i.return;
				}
				var s = r;
				if (n == null) throw Error(a(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						Il(e, Pl(e), c, s);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (sn(l, ""), n.flags &= -33), Il(e, Pl(e), l, s);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						Fl(e, Pl(e), u, s);
						break;
					default: throw Error(a(161));
				}
			} catch (t) {
				Z(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function ju(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			ju(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, gh = !0, t.reset(), gh = !1), e = e.sibling;
		}
	}
	function Mu(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) Nu(t, e), t = t.sibling;
		else nu(t, !1);
	}
	function Nu(e, t) {
		var n = e.alternate;
		if (n === null) Jl(e, !1);
		else switch (e.tag) {
			case 3:
				if (du = cu = !1, Hl(), Mu(t, e), !cu && !uu) {
					if (e = Vl, e !== null) for (var r = 0; r < e.length; r += 3) {
						n = e[r];
						var i = e[r + 1];
						Ep(n, e[r + 2]), n = n.ownerDocument.documentElement, n !== null && n.animate({
							opacity: [0, 0],
							pointerEvents: ["none", "none"]
						}, {
							duration: 0,
							fill: "forwards",
							pseudoElement: "::view-transition-group(" + i + ")"
						});
					}
					e = t.containerInfo, e = e.nodeType === 9 ? e.documentElement : e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "" && (e.style.viewTransitionName = "none", e.animate({
						opacity: [0, 0],
						pointerEvents: ["none", "none"]
					}, {
						duration: 0,
						fill: "forwards",
						pseudoElement: "::view-transition-group(root)"
					}), e.animate({
						width: [0, 0],
						height: [0, 0]
					}, {
						duration: 0,
						fill: "forwards",
						pseudoElement: "::view-transition"
					})), du = !0;
				}
				Vl = null;
				break;
			case 5:
				Mu(t, e);
				break;
			case 4:
				r = cu, cu = !1, Mu(t, e), cu && (uu = !0), cu = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? Mu(t, e) : Jl(e, !1));
				break;
			case 30:
				r = cu, i = Hl(), cu = !1, Mu(t, e), cu && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = mi(a, o), o = mi(n.memoizedProps, o);
				var s = gi(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, Ul = 0, t = tu(e, n, t, o, s, a, !0), Ul !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (Nd(e, e.memoizedProps.onUpdate), Vl = i) : i !== null && (i.push.apply(i, Vl), Vl = i), cu = e.flags & 32 ? !0 : r;
				break;
			default: Mu(t, e);
		}
	}
	function Pu(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) mu(e, t.alternate, t), t = t.sibling;
	}
	function Fu(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					xl(4, n, n.return), Fu(n, r);
					break;
				case 1:
					Tl(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && Cl(n, n.return, i), Fu(n, r);
					break;
				case 27: r & 2 && gm(n.stateNode, n.type, n.memoizedProps);
				case 5:
					Tl(n, n.return), n.tag !== 5 && n.tag !== 27 || Ol(n), Fu(n, r);
					break;
				case 6:
					Ol(n);
					break;
				case 26:
					Tl(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || K || i.parentNode.removeChild(i), Fu(n, r);
					break;
				case 22:
					n.memoizedState === null && Fu(n, r);
					break;
				case 30:
					Tl(n, n.return), Fu(n, r);
					break;
				case 7: Tl(n, n.return);
				default: Fu(n, r);
			}
			e = e.sibling;
		}
	}
	function Iu(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					Iu(i, a, n), bl(4, a);
					break;
				case 1:
					if (Iu(i, a, n), r = a, i = r.stateNode, typeof i.componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						Z(r, r.return, e);
					}
					if (r = a, i = r.updateQueue, i !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) xo(l[i], c);
						} catch (e) {
							Z(r, r.return, e);
						}
					}
					s && o & 64 && Sl(a), wl(a, a.return);
					break;
				case 27: n & 2 && Ll(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || Dl(a), Iu(i, a, n), s && r === null && o & 4 && jl(a), wl(a, a.return);
					break;
				case 6:
					Dl(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || ru || Km(bm(c.ownerDocument), a.type, c), Iu(i, a, n), s && r === null && o & 4 && jl(a), wl(a, a.return);
					break;
				case 12:
					Iu(i, a, n);
					break;
				case 31:
					Iu(i, a, n), s && o & 4 && Cu(i, a);
					break;
				case 13:
					Iu(i, a, n), s && o & 4 && wu(i, a);
					break;
				case 22:
					a.memoizedState === null && Iu(i, a, n), wl(a, a.return);
					break;
				case 30:
					Iu(i, a, n), wl(a, a.return);
					break;
				case 7: wl(a, a.return);
				default: Iu(i, a, n);
			}
			t = t.sibling;
		}
	}
	function Lu(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && Aa(n));
	}
	function Ru(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== e && (t.refCount++, e != null && Aa(e));
	}
	function zu(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) Bu(e, t, n, r), t = t.sibling;
		else i && eu(t);
	}
	function Bu(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && $l(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				zu(e, t, n, r), a & 2048 && bl(9, t);
				break;
			case 1:
				zu(e, t, n, r);
				break;
			case 3:
				zu(e, t, n, r), i && du && (e = e.containerInfo, e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, e.style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), e = e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== a && (t.refCount++, a != null && Aa(a)));
				break;
			case 12:
				if (a & 2048) {
					zu(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						Z(t, t.return, e);
					}
				} else zu(e, t, n, r);
				break;
			case 31:
				zu(e, t, n, r);
				break;
			case 13:
				zu(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && $l(t), o._visibility & 2 ? zu(e, t, n, r) : (o._visibility |= 2, Vu(e, t, n, r, !!(t.subtreeFlags & 10256) || !1))) : (i && s !== null && s.memoizedState === null && $l(s), o._visibility & 2 ? zu(e, t, n, r) : Hu(e, t)), a & 2048 && Lu(s, t);
				break;
			case 24:
				zu(e, t, n, r), a & 2048 && Ru(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate, a !== null && (Kl(a.child, !0), Kl(t.child, !0))), zu(e, t, n, r);
				break;
			default: zu(e, t, n, r);
		}
	}
	function Vu(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256) || !1, t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					Vu(a, o, s, c, i), bl(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, Vu(a, o, s, c, i)) : u._visibility & 2 ? Vu(a, o, s, c, i) : Hu(a, o), i && l & 2048 && Lu(o.alternate, o);
					break;
				case 24:
					Vu(a, o, s, c, i), i && l & 2048 && Ru(o.alternate, o);
					break;
				default: Vu(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function Hu(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					Hu(n, r), i & 2048 && Lu(r.alternate, r);
					break;
				case 24:
					Hu(n, r), i & 2048 && Ru(r.alternate, r);
					break;
				default: Hu(n, r);
			}
			t = t.sibling;
		}
	}
	var Uu = 8192;
	function Wu(e, t, n) {
		if (e.subtreeFlags & Uu) for (e = e.child; e !== null;) Gu(e, t, n), e = e.sibling;
	}
	function Gu(e, t, n) {
		switch (e.tag) {
			case 26:
				Wu(e, t, n), e.flags & Uu && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && Zm(n, e)) : Qm(n, Ou, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				Wu(e, t, n), e.flags & Uu && (e = e.stateNode, (t & 335544128) === t && Zm(n, e));
				break;
			case 3:
			case 4:
				var r = Ou;
				Ou = bm(e.stateNode.containerInfo), Wu(e, t, n), Ou = r;
				break;
			case 22:
				e.memoizedState === null && (r = e.alternate, r !== null && r.memoizedState !== null ? (r = Uu, Uu = 16777216, Wu(e, t, n), Uu = r) : Wu(e, t, n));
				break;
			case 30:
				if ((e.flags & Uu) !== 0 && (r = e.memoizedProps.name, r != null && r !== "auto")) {
					var i = e.stateNode;
					i.paired = null, zl === null && (zl = /* @__PURE__ */ new Map()), zl.set(r, i);
				}
				Wu(e, t, n);
				break;
			default: Wu(e, t, n);
		}
	}
	function Ku(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child, e !== null)) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function qu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				su = r, Xu(r, e);
			}
			Ku(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) Ju(e), e = e.sibling;
	}
	function Ju(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				qu(e), e.flags & 2048 && xl(9, e, e.return);
				break;
			case 3:
				qu(e);
				break;
			case 12:
				qu(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, Yu(e)) : qu(e);
				break;
			default: qu(e);
		}
	}
	function Yu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				su = r, Xu(r, e);
			}
			Ku(e);
		}
		for (e = e.child; e !== null;) {
			switch (t = e, t.tag) {
				case 0:
				case 11:
				case 15:
					xl(8, t, t.return), Yu(t);
					break;
				case 22:
					n = t.stateNode, n._visibility & 2 && (n._visibility &= -3, Yu(t));
					break;
				default: Yu(t);
			}
			e = e.sibling;
		}
	}
	function Xu(e, t) {
		for (; su !== null;) {
			var n = su;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					xl(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: Aa(n.memoizedState.cache);
			}
			if (r = n.child, r !== null) r.return = n, su = r;
			else a: for (n = e; su !== null;) {
				r = su;
				var i = r.sibling, a = r.return;
				if (vu(r), r === n) {
					su = null;
					break a;
				}
				if (i !== null) {
					i.return = a, su = i;
					break a;
				}
				su = a;
			}
		}
	}
	var Zu = {
		getCacheForType: function(e) {
			var t = Sa(Oa), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return Sa(Oa).controller.signal;
		}
	}, Qu = typeof WeakMap == "function" ? WeakMap : Map, q = 0, $u = null, J = null, Y = 0, X = 0, ed = null, td = !1, nd = !1, rd = !1, id = 0, ad = 0, od = 0, sd = 0, cd = 0, ld = 0, ud = 0, dd = null, fd = null, pd = !1, md = 0, hd = 0, gd = Infinity, _d = null, vd = null, yd = 0, bd = null, xd = null, Sd = 0, Cd = 0, wd = null, Td = null, Ed = null, Dd = null, Od = null, kd = 0, Ad = null;
	function jd() {
		return q & 2 && Y !== 0 ? Y & -Y : j.T === null ? ht() : Pf();
	}
	function Md() {
		if (ld === 0) {
			if (!(Y & 536870912) || U) {
				var e = $e;
				$e <<= 1, !($e & 3932160) && ($e = 262144), ld = e;
			} else ld = 536870912;
		}
		return e = Oo.current, e !== null && (e.flags |= 32), ld;
	}
	function Nd(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = Pp(mi(e.memoizedProps, n))), Dd === null && (Dd = []), Dd.push(t.bind(null, r));
		}
	}
	function Pd(e, t, n) {
		(e === $u && (X === 2 || X === 9) || e.cancelPendingCommit !== null) && (Vd(e, 0), Rd(e, Y, ld, !1)), ct(e, n), q & 2 && e === $u || (e === $u && (!(q & 2) && (sd |= n), ad === 4 && Rd(e, Y, ld, !1)), Ef(e));
	}
	function Fd(e, t, n) {
		if (q & 6) throw Error(a(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || rt(e, t), i = r ? Yd(e, t) : qd(e, t, !0), o = r;
		do {
			if (i === 0) {
				nd && !r && Rd(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !Ld(n)) i = qd(e, t, !1), o = !1;
			else {
				if (i === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						a: {
							var c = e;
							i = dd;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (Vd(c, s).flags |= 256), s = qd(c, s, !1), s !== 2 && s !== 6) {
								if (rd && !l) {
									c.errorRecoveryDisabledLanes |= o, sd |= o, i = 4;
									break a;
								}
								o = fd, fd = i, o !== null && (fd === null ? fd = o : fd.push.apply(fd, o));
							}
							i = s;
						}
						if (o = !1, i !== 2) continue;
					}
				}
				if (i === 1) {
					Vd(e, 0), Rd(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, o = i, o) {
						case 0:
						case 1: throw Error(a(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Rd(r, t, ld, !td);
							break a;
						case 2:
							fd = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(a(329));
					}
					if ((t & 62914560) === t && (i = md + 300 - ze(), 10 < i)) {
						if (Rd(r, t, ld, !td), nt(r, 0, !0) !== 0) break a;
						Sd = t, r.timeoutHandle = gp(Id.bind(null, r, n, fd, _d, pd, t, ld, sd, ud, td, o, "Throttled", -0, 0), i);
						break a;
					}
					Id(r, n, fd, _d, pd, t, ld, sd, ud, td, o, null, -0, 0);
				}
				break;
			}
		} while (1);
		Ef(e);
	}
	function Id(e, t, n, r, i, a, o, s, c, l, u, d, f, p) {
		e.timeoutHandle = -1;
		var m = t.subtreeFlags, h = (a & 335544064) === a;
		d = null, (h || m & 8192 || (m & 16785408) == 16785408) && (d = {
			stylesheets: null,
			count: 0,
			imgCount: 0,
			imgBytes: 0,
			suspenseyImages: [],
			waitingForImages: !0,
			waitingForViewTransition: !1,
			unsuspend: hn
		}, zl = null, Gu(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? md - ze() : (a & 4194048) === a ? hd - ze() : 0, m = eh(d, m), m !== null) ? (Sd = a, e.cancelPendingCommit = m(nf.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Rd(e, a, o, !l)) : nf(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function Ld(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue, n !== null && (n = n.stores, n !== null))) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!Rr(a(), i)) return !1;
				} catch {
					return !1;
				}
			}
			if (n = t.child, t.subtreeFlags & 16384 && n !== null) n.return = t, t = n;
			else {
				if (t === e) break;
				for (; t.sibling === null;) {
					if (t.return === null || t.return === e) return !0;
					t = t.return;
				}
				t.sibling.return = t.return, t = t.sibling;
			}
		}
		return !0;
	}
	function Rd(e, t, n, r) {
		t = it(e, t), t &= ~cd, t &= ~sd, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - Je(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && ut(e, n, t);
	}
	function zd() {
		return q & 6 ? !0 : (Df(0, !1), !1);
	}
	function Bd() {
		if (J !== null) {
			if (X === 0) var e = J.return;
			else e = J, ma = pa = null, ns(e), no = null, ro = 0, e = J;
			for (; e !== null;) yl(e.alternate, e), e = e.return;
			J = null;
		}
	}
	function Vd(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), Sd = 0, Bd(), $u = e, J = n = ji(e.current, null), Y = t, X = 0, ed = null, td = !1, nd = rt(e, t), rd = !1, ud = ld = cd = sd = od = ad = 0, fd = dd = null, pd = !1, id = it(e, t), xi(), n;
	}
	function Hd(e, t) {
		W = null, j.H = fc, t === Ka || t === Ja ? (t = eo(), X = 3) : t === qa ? (t = eo(), X = 4) : X = t === Ac ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, ed = t, J === null && (ad = 1, wc(e, zi(t, e.current)));
	}
	function Ud() {
		var e = Oo.current;
		return e === null ? !0 : (Y & 4194048) === Y ? ko === null : (Y & 62914560) === Y || Y & 536870912 ? e === ko : !1;
	}
	function Wd() {
		var e = j.H;
		return j.H = fc, e === null ? fc : e;
	}
	function Gd() {
		var e = j.A;
		return j.A = Zu, e;
	}
	function Kd() {
		ad = 4, td || (Y & 4194048) !== Y && Oo.current !== null || (nd = !0), !(od & 134217727) && !(sd & 134217727) || $u === null || Rd($u, Y, ld, !1);
	}
	function qd(e, t, n) {
		var r = q;
		q |= 2;
		var i = Wd(), a = Gd();
		($u !== e || Y !== t) && (_d = null, Vd(e, t)), t = !1;
		var o = ad;
		a: do
			try {
				if (X !== 0 && J !== null) {
					var s = J, c = ed;
					switch (X) {
						case 8:
							Bd(), o = 6;
							break a;
						case 3:
						case 2:
						case 9:
						case 6:
							Oo.current === null && (t = !0);
							var l = X;
							if (X = 0, ed = null, $d(e, s, c, l), n && nd) {
								o = 0;
								break a;
							}
							break;
						default: l = X, X = 0, ed = null, $d(e, s, c, l);
					}
				}
				Jd(), o = ad;
				break;
			} catch (t) {
				Hd(e, t);
			}
		while (1);
		return t && e.shellSuspendCounter++, ma = pa = null, q = r, j.H = i, j.A = a, J === null && ($u = null, Y = 0, xi()), o;
	}
	function Jd() {
		for (; J !== null;) Zd(J);
	}
	function Yd(e, t) {
		var n = q;
		q |= 2;
		var r = Wd(), i = Gd();
		$u !== e || Y !== t ? (_d = null, gd = ze() + 500, Vd(e, t)) : nd = rt(e, t);
		a: do
			try {
				if (X !== 0 && J !== null) {
					t = J;
					var o = ed;
					b: switch (X) {
						case 1:
							X = 0, ed = null, $d(e, t, o, 1);
							break;
						case 2:
						case 9:
							if (Xa(o)) {
								X = 0, ed = null, Qd(t);
								break;
							}
							t = function() {
								X !== 2 && X !== 9 || $u !== e || (X = 7), Ef(e);
							}, o.then(t, t);
							break a;
						case 3:
							X = 7;
							break a;
						case 4:
							X = 5;
							break a;
						case 7:
							Xa(o) ? (X = 0, ed = null, Qd(t)) : (X = 0, ed = null, $d(e, t, o, 7));
							break;
						case 5:
							var s = null;
							switch (J.tag) {
								case 26: s = J.memoizedState;
								case 5:
								case 27:
									var c = J;
									if (s ? Ym(s) : c.stateNode.complete) {
										X = 0, ed = null;
										var l = c.sibling;
										if (l !== null) J = l;
										else {
											var u = c.return;
											u === null ? J = null : (J = u, ef(u));
										}
										break b;
									}
							}
							X = 0, ed = null, $d(e, t, o, 5);
							break;
						case 6:
							X = 0, ed = null, $d(e, t, o, 6);
							break;
						case 8:
							Bd(), ad = 6;
							break a;
						default: throw Error(a(462));
					}
				}
				Xd();
				break;
			} catch (t) {
				Hd(e, t);
			}
		while (1);
		return ma = pa = null, j.H = r, j.A = i, q = n, J === null ? ($u = null, Y = 0, xi(), ad) : 0;
	}
	function Xd() {
		for (; J !== null && !Le();) Zd(J);
	}
	function Zd(e) {
		var t = ul(e.alternate, e, id);
		e.memoizedProps = e.pendingProps, t === null ? ef(e) : J = t;
	}
	function Qd(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = Wc(n, t, t.pendingProps, t.type, void 0, Y);
				break;
			case 11:
				t = Wc(n, t, t.pendingProps, t.type.render, t.ref, Y);
				break;
			case 5:
				ns(t);
				var r = t;
				r === ea && (U ? (sa(r), r.tag === 5 && r.stateNode != null && (ta = r.stateNode)) : (sa(r), U = !0));
			default: yl(n, t), t = J = Mi(t, id), t = ul(n, t, id);
		}
		e.memoizedProps = e.pendingProps, t === null ? ef(e) : J = t;
	}
	function $d(e, t, n, r) {
		ma = pa = null, ns(t), no = null, ro = 0;
		var i = t.return;
		try {
			if (kc(e, i, t, n, Y)) {
				ad = 1, wc(e, zi(n, e.current)), J = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw J = i, t;
			ad = 1, wc(e, zi(n, e.current)), J = null;
			return;
		}
		t.flags & 32768 ? (U || r === 1 ? e = !0 : nd || Y & 536870912 ? e = !1 : (td = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = Oo.current, r !== null && r.tag === 13 && (r.flags |= 16384))), tf(t, e)) : ef(t);
	}
	function ef(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				tf(t, td);
				return;
			}
			e = t.return;
			var n = _l(t.alternate, t, id);
			if (n !== null) {
				J = n;
				return;
			}
			if (t = t.sibling, t !== null) {
				J = t;
				return;
			}
			J = t = e;
		} while (t !== null);
		ad === 0 && (ad = 5);
	}
	function tf(e, t) {
		do {
			var n = vl(e.alternate, e);
			if (n !== null) {
				n.flags &= 32767, J = n;
				return;
			}
			if (n = e.return, n !== null && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null), !t && (e = e.sibling, e !== null)) {
				J = e;
				return;
			}
			J = e = n;
		} while (e !== null);
		ad = 6, J = null;
	}
	function nf(e, t, n, r, i, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			df();
		while (yd !== 0);
		if (q & 6) throw Error(a(327));
		if (t !== null) {
			if (t === e.current) throw Error(a(177));
			e === $u && (J = $u = null, Y = 0), xd = t, bd = e, Sd = n, wd = i, Td = r, rf(e, t, n, s, c, l, f);
		}
	}
	function rf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (Cd = s, s |= bi, lt(e, n, s, r, i, a), Dd = null, (n & 335544064) === n ? (Od = Na(e), r = 10262) : (Od = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, yf(Ue, function() {
			return ff(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), Rl = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = j.T, j.T = null, i = M.p, M.p = 2, a = q, q |= 4;
			try {
				fu(e, t, n);
			} finally {
				q = a, M.p = i, j.T = r;
			}
		}
		yd = 1, Rl ? Ed = Mp(o, e.containerInfo, Od, sf, cf, of, lf, ff, af, null, null) : (sf(), cf(), lf());
	}
	function af(e) {
		if (yd !== 0) {
			var t = bd.onRecoverableError;
			t(e, { componentStack: null });
		}
	}
	function of() {
		yd === 3 && (yd = 0, Nu(xd, bd), yd = 4);
	}
	function sf() {
		if (yd === 1) {
			yd = 0;
			var e = bd, t = xd, n = Sd, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = j.T, j.T = null;
				var i = M.p;
				M.p = 2;
				var a = q;
				q |= 4;
				try {
					lu = uu = !1, ku(t, e, n), n = cp;
					var o = Wr(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && Ur(s.ownerDocument.documentElement, s)) {
						if (c !== null && Gr(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = Hr(s, h), v = Hr(s, g);
									if (_ && v && (p.rangeCount !== 1 || p.anchorNode !== _.node || p.anchorOffset !== _.offset || p.focusNode !== v.node || p.focusOffset !== v.offset)) {
										var y = d.createRange();
										y.setStart(_.node, _.offset), p.removeAllRanges(), h > g ? (p.addRange(y), p.extend(v.node, v.offset)) : (y.setEnd(v.node, v.offset), p.addRange(y));
									}
								}
							}
						}
						for (d = [], p = s; p = p.parentNode;) p.nodeType === 1 && d.push({
							element: p,
							left: p.scrollLeft,
							top: p.scrollTop
						});
						for (typeof s.focus == "function" && s.focus(), s = 0; s < d.length; s++) {
							var b = d[s];
							b.element.scrollLeft = b.left, b.element.scrollTop = b.top;
						}
					}
					gh = !!sp, cp = sp = null;
				} finally {
					q = a, M.p = i, j.T = r;
				}
			}
			e.current = t, yd = 2;
		}
	}
	function cf() {
		if (yd === 2) {
			yd = 0;
			var e = bd, t = xd, n = !!(t.flags & 8772);
			if (t.subtreeFlags & 8772 || n) {
				n = j.T, j.T = null;
				var r = M.p;
				M.p = 2;
				var i = q;
				q |= 4;
				try {
					mu(e, t.alternate, t);
				} finally {
					q = i, M.p = r, j.T = n;
				}
			}
			yd = 3;
		}
	}
	function lf() {
		if (yd === 4 || yd === 3) {
			yd = 0;
			var e = Ed;
			Ed = null, Re();
			var t = bd, n = xd, r = Sd, i = Td, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? yd = 5 : (yd = 0, xd = bd = null, uf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (vd = null), mt(r), n = n.stateNode, B && typeof B.onCommitFiberRoot == "function") try {
				B.onCommitFiberRoot(Ke, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = j.T, a = M.p, M.p = 2, j.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					j.T = n, M.p = a;
				}
			}
			if (i = Dd, o = Od, Od = null, i !== null && (Dd = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) n = (0, i[c])(o), n !== void 0 && e.finished.finally(n);
			Sd & 3 && df(), Ef(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === Ad ? kd++ : (kd = 0, Ad = t) : (kd = 0, Ad = null), Df(0, !1);
		}
	}
	function uf(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache, t != null && (e.pooledCache = null, Aa(t)));
	}
	function df() {
		return Ed !== null && (Ed.skipTransition(), Ed = null), sf(), cf(), lf(), ff();
	}
	function ff() {
		if (yd !== 5) return !1;
		var e = bd, t = Cd;
		Cd = 0;
		var n = mt(Sd), r = j.T, i = M.p;
		try {
			M.p = 32 > n ? 32 : n, j.T = null, n = wd, wd = null;
			var o = bd, s = Sd;
			if (yd = 0, xd = bd = null, Sd = 0, q & 6) throw Error(a(331));
			var c = q;
			if (q |= 4, Ju(o.current), Bu(o, o.current, s, n), q = c, Df(0, !1), B && typeof B.onPostCommitFiberRoot == "function") try {
				B.onPostCommitFiberRoot(Ke, o);
			} catch {}
			return !0;
		} finally {
			M.p = i, j.T = r, uf(e, t);
		}
	}
	function pf(e, t, n) {
		t = zi(n, t), t = Ec(e.stateNode, t, 2), e = ho(e, t, 2), e !== null && (ct(e, 2), Ef(e));
	}
	function Z(e, t, n) {
		if (e.tag === 3) pf(e, e, n);
		else for (; t !== null;) {
			if (t.tag === 3) {
				pf(t, e, n);
				break;
			}
			if (t.tag === 1) {
				var r = t.stateNode;
				if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (vd === null || !vd.has(r))) {
					e = zi(n, e), n = Dc(2), r = ho(t, n, 2), r !== null && (Oc(n, r, t, e), ct(r, 2), Ef(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function mf(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new Qu();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else i = r.get(t), i === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (rd = !0, i.add(n), e = hf.bind(null, e, t, n), t.then(e, e));
	}
	function hf(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, $u === e && (Y & n) === n && (ad === 4 || ad === 3 && (Y & 62914560) === Y && 300 > ze() - md ? q & 2 ? cd |= n : Vd(e, 0) : cd |= n, ud === Y && (ud = 0)), Ef(e);
	}
	function gf(e, t) {
		t === 0 && (t = ot()), e = wi(e, t), e !== null && (ct(e, t), Ef(e));
	}
	function _f(e) {
		var t = e.memoizedState, n = 0;
		t !== null && (n = t.retryLane), gf(e, n);
	}
	function vf(e, t) {
		var n = 0;
		switch (e.tag) {
			case 31:
			case 13:
				var r = e.stateNode, i = e.memoizedState;
				i !== null && (n = i.retryLane);
				break;
			case 19:
				r = e.stateNode;
				break;
			case 22:
				r = e.stateNode._retryCache;
				break;
			default: throw Error(a(314));
		}
		r !== null && r.delete(t), gf(e, n);
	}
	function yf(e, t) {
		return Fe(e, t);
	}
	var bf = null, xf = null, Sf = !1, Cf = !1, wf = !1, Tf = 0;
	function Ef(e) {
		e !== xf && e.next === null && (xf === null ? bf = xf = e : xf = xf.next = e), Cf = !0, Sf || (Sf = !0, Nf());
	}
	function Df(e, t) {
		if (!wf && Cf) {
			wf = !0;
			do
				for (var n = !1, r = bf; r !== null;) {
					if (!t) {
						if (e !== 0) {
							var i = r.pendingLanes;
							if (i === 0) var a = 0;
							else {
								var o = r.suspendedLanes, s = r.pingedLanes;
								a = (1 << 31 - Je(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, Mf(r, a));
						} else a = Y, a = nt(r, r === $u ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || rt(r, a) || (n = !0, Mf(r, a));
					}
					r = r.next;
				}
			while (n);
			wf = !1;
		}
	}
	function Of() {
		kf();
	}
	function kf() {
		Cf = Sf = !1;
		var e = 0;
		Tf !== 0 && hp() && (e = Tf);
		for (var t = ze(), n = null, r = bf; r !== null;) {
			var i = r.next, a = Af(r, t);
			a === 0 ? (r.next = null, n === null ? bf = i : n.next = i, i === null && (xf = n)) : (n = r, (e !== 0 || a & 3) && (Cf = !0)), r = i;
		}
		yd !== 0 && yd !== 5 || Df(e, !1), Tf !== 0 && (Tf = 0);
	}
	function Af(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - Je(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = at(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = $u, n = Y, n = nt(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (X === 2 || X === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && Ie(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || rt(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && Ie(r), mt(n)) {
				case 2:
				case 8:
					n = He;
					break;
				case 32:
					n = Ue;
					break;
				case 268435456:
					n = z;
					break;
				default: n = Ue;
			}
			return r = jf.bind(null, e), n = Fe(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && Ie(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function jf(e, t) {
		if (yd !== 0 && yd !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (df() && e.callbackNode !== n) return null;
		var r = Y;
		return r = nt(e, e === $u ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Fd(e, r, t), Af(e, ze()), e.callbackNode != null && e.callbackNode === n ? jf.bind(null, e) : null);
	}
	function Mf(e, t) {
		if (df()) return null;
		Fd(e, t, !0);
	}
	function Nf() {
		bp(function() {
			q & 6 ? Fe(Ve, Of) : kf();
		});
	}
	function Pf() {
		if (Tf === 0) {
			var e = Ia;
			e === 0 && (e = Qe, Qe <<= 1, !(Qe & 261888) && (Qe = 256)), Tf = e;
		}
		return Tf;
	}
	function Ff(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : mn(e);
	}
	function If(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Ff((i[vt] || null).action), o = r.submitter;
			o && (t = (t = o[vt] || null) ? Ff(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
			var s = new In("action", "action", null, r, i);
			e.push({
				event: s,
				listeners: [{
					instance: null,
					listener: function() {
						if (r.defaultPrevented) {
							if (Tf !== 0) {
								var e = new FormData(i, o);
								Qs(n, {
									pending: !0,
									data: e,
									method: i.method,
									action: a
								}, null, e);
							}
						} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), Qs(n, {
							pending: !0,
							data: e,
							method: i.method,
							action: a
						}, a, e));
					},
					currentTarget: i
				}]
			});
		}
	}
	for (var Lf = 0; Lf < di.length; Lf++) {
		var Rf = di[Lf];
		fi(Rf.toLowerCase(), "on" + (Rf[0].toUpperCase() + Rf.slice(1)));
	}
	fi(ri, "onAnimationEnd"), fi(ii, "onAnimationIteration"), fi(ai, "onAnimationStart"), fi("dblclick", "onDoubleClick"), fi("focusin", "onFocus"), fi("focusout", "onBlur"), fi(oi, "onTransitionRun"), fi(si, "onTransitionStart"), fi(ci, "onTransitionCancel"), fi(li, "onTransitionEnd"), Rt("onMouseEnter", ["mouseout", "mouseover"]), Rt("onMouseLeave", ["mouseout", "mouseover"]), Rt("onPointerEnter", ["pointerout", "pointerover"]), Rt("onPointerLeave", ["pointerout", "pointerover"]), Lt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Lt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Lt("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), Lt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), Lt("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), Lt("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
	var zf = "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "), Bf = new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(zf));
	function Vf(e, t) {
		t = !!(t & 4);
		for (var n = 0; n < e.length; n++) {
			var r = e[n], i = r.event;
			r = r.listeners;
			a: {
				var a = void 0;
				if (t) for (var o = r.length - 1; 0 <= o; o--) {
					var s = r[o], c = s.instance, l = s.currentTarget;
					if (s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						_i(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						_i(e);
					}
					i.currentTarget = null, a = c;
				}
			}
		}
	}
	function Q(e, t) {
		var n = t[bt];
		n === void 0 && (n = t[bt] = /* @__PURE__ */ new Set());
		var r = e + "__bubble";
		n.has(r) || (Gf(t, e, 2, !1), n.add(r));
	}
	function Hf(e, t, n) {
		var r = 0;
		t && (r |= 4), Gf(n, e, r, t);
	}
	var Uf = "_reactListening" + Math.random().toString(36).slice(2);
	function Wf(e) {
		if (!e[Uf]) {
			e[Uf] = !0, Ft.forEach(function(t) {
				t !== "selectionchange" && (Bf.has(t) || Hf(t, !1, e), Hf(t, !0, e));
			});
			var t = e.nodeType === 9 ? e : e.ownerDocument;
			t === null || t[Uf] || (t[Uf] = !0, Hf("selectionchange", !1, t));
		}
	}
	function Gf(e, t, n, r) {
		switch (Ch(t)) {
			case 2:
				var i = _h;
				break;
			case 8:
				i = vh;
				break;
			default: i = yh;
		}
		n = i.bind(null, t, n, e), i = void 0, !Tn || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
			capture: !0,
			passive: i
		}) : i === void 0 ? e.addEventListener(t, n, !1) : e.addEventListener(t, n, { passive: i });
	}
	function Kf(e, t, n, r, i) {
		var a = r;
		if (!(t & 1) && !(t & 2) && r !== null) a: for (;;) {
			if (r === null) return;
			var o = r.tag;
			if (o === 3 || o === 4) {
				var c = r.stateNode.containerInfo;
				if (c === i) break;
				if (o === 4) for (o = r.return; o !== null;) {
					var l = o.tag;
					if ((l === 3 || l === 4) && o.stateNode.containerInfo === i) return;
					o = o.return;
				}
				for (; c !== null;) {
					if (o = Dt(c), o === null) return;
					if (l = o.tag, l === 5 || l === 6 || l === 26 || l === 27) {
						r = a = o;
						continue a;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		Sn(function() {
			var r = a, i = _n(n), o = [];
			a: {
				var c = ui.get(e);
				if (c !== void 0) {
					var l = In, u = e;
					switch (e) {
						case "keypress": if (jn(n) === 0) break a;
						case "keydown":
						case "keyup":
							l = er;
							break;
						case "focusin":
							u = "focus", l = Gn;
							break;
						case "focusout":
							u = "blur", l = Gn;
							break;
						case "beforeblur":
						case "afterblur":
							l = Gn;
							break;
						case "click": if (n.button === 2) break a;
						case "auxclick":
						case "dblclick":
						case "mousedown":
						case "mousemove":
						case "mouseup":
						case "mouseout":
						case "mouseover":
						case "contextmenu":
							l = Un;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							l = Wn;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							l = rr;
							break;
						case ri:
						case ii:
						case ai:
							l = Kn;
							break;
						case li:
							l = ir;
							break;
						case "scroll":
						case "scrollend":
							l = Rn;
							break;
						case "wheel":
							l = ar;
							break;
						case "copy":
						case "cut":
						case "paste":
							l = qn;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							l = tr;
							break;
						case "submit":
							l = nr;
							break;
						case "toggle":
						case "beforetoggle": l = or;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? c === null ? null : c + "Capture" : c;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, g = g.tag, g !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = Cn(m, p), g != null && d.push(qf(m, g, h))), f) break;
						m = m.return;
					}
					0 < d.length && (c = new l(c, u, null, n, i), o.push({
						event: c,
						listeners: d
					}));
				}
			}
			if (!(t & 7)) {
				a: {
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== gn && (u = n.relatedTarget || n.fromElement) && (Dt(u) || u[yt])) break a;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, l = l ? Dt(l) : null, l !== null && (f = s(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = Un, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = tr, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : jt(c), h = l == null ? u : jt(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, Dt(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? ne(c, l, Yf) : null, c !== null && Xf(o, u, c, d, !1), l !== null && f !== null && Xf(o, f, l, d, !0)));
				}
				a: {
					if (c = r ? jt(r) : window, l = c.nodeName && c.nodeName.toLowerCase(), l === "select" || l === "input" && c.type === "file") var _ = Er;
					else if (br(c)) {
						if (Dr) _ = Ir;
						else {
							_ = Pr;
							var v = Nr;
						}
					} else l = c.nodeName, !l || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && dn(r.elementType) && (_ = Er) : _ = Fr;
					if (_ &&= _(e, r)) {
						xr(o, _, n, i);
						break a;
					}
					v && v(e, c, r);
				}
				switch (v = r ? jt(r) : window, e) {
					case "focusin":
						(br(v) || v.contentEditable === "true") && (qr = v, Jr = r, Yr = null);
						break;
					case "focusout":
						Yr = Jr = qr = null;
						break;
					case "mousedown":
						Xr = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						Xr = !1, Zr(o, n, i);
						break;
					case "selectionchange": if (Kr) break;
					case "keydown":
					case "keyup": Zr(o, n, i);
				}
				var y;
				if (cr) b: {
					switch (e) {
						case "compositionstart":
							var b = "onCompositionStart";
							break b;
						case "compositionend":
							b = "onCompositionEnd";
							break b;
						case "compositionupdate":
							b = "onCompositionUpdate";
							break b;
					}
					b = void 0;
				}
				else gr ? mr(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (dr && n.locale !== "ko" && (gr || b !== "onCompositionStart" ? b === "onCompositionEnd" && gr && (y = An()) : (Dn = i, On = "value" in Dn ? Dn.value : Dn.textContent, gr = !0)), v = Jf(r, b), 0 < v.length && (b = new Jn(b, e, null, n, i), o.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = hr(n), y !== null && (b.data = y)))), (y = ur ? _r(e, n) : vr(e, n)) && (b = Jf(r, "onBeforeInput"), 0 < b.length && (v = new Jn("onBeforeInput", "beforeinput", null, n, i), o.push({
					event: v,
					listeners: b
				}), v.data = y)), If(o, e, r, n, i);
			}
			Vf(o, t);
		});
	}
	function qf(e, t, n) {
		return {
			instance: e,
			listener: t,
			currentTarget: n
		};
	}
	function Jf(e, t) {
		for (var n = t + "Capture", r = []; e !== null;) {
			var i = e, a = i.stateNode;
			if (i = i.tag, i !== 5 && i !== 26 && i !== 27 || a === null || (i = Cn(e, n), i != null && r.unshift(qf(e, i, a)), i = Cn(e, t), i != null && r.push(qf(e, i, a))), e.tag === 3) return r;
			e = e.return;
		}
		return [];
	}
	function Yf(e) {
		if (e === null) return null;
		do
			e = e.return;
		while (e && e.tag !== 5 && e.tag !== 27);
		return e || null;
	}
	function Xf(e, t, n, r, i) {
		for (var a = t._reactName, o = []; n !== null && n !== r;) {
			var s = n, c = s.alternate, l = s.stateNode;
			if (s = s.tag, c !== null && c === r) break;
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = Cn(n, a), l != null && o.unshift(qf(n, l, c))) : i || (l = Cn(n, a), l != null && o.push(qf(n, l, c)))), n = n.return;
		}
		o.length !== 0 && e.push({
			event: t,
			listeners: o
		});
	}
	var Zf = /\r\n?/g, Qf = /\u0000|\uFFFD/g;
	function $f(e) {
		return (typeof e == "string" ? e : "" + e).replace(Zf, "\n").replace(Qf, "");
	}
	function ep(e, t) {
		return t = $f(t), $f(e) === t;
	}
	function $(e, t, n, r, i, o) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || sn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && sn(e, "" + r);
				else return;
				break;
			case "className":
				Gt(e, "class", r);
				break;
			case "tabIndex":
				Gt(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				Gt(e, n, r);
				break;
			case "style":
				un(e, r, o);
				return;
			case "data": if (t !== "object") {
				Gt(e, "data", r);
				break;
			}
			case "src":
			case "href":
				if (r === "" && (t !== "a" || n !== "href") || r == null || typeof r == "function" || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = mn(r), e.setAttribute(n, r);
				break;
			case "action":
			case "formAction":
				if (typeof r == "function") {
					e.setAttribute(n, "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");
					break;
				}
				if (typeof o == "function" && (n === "formAction" ? (t !== "input" && $(e, t, "name", i.name, i, null), $(e, t, "formEncType", i.formEncType, i, null), $(e, t, "formMethod", i.formMethod, i, null), $(e, t, "formTarget", i.formTarget, i, null)) : ($(e, t, "encType", i.encType, i, null), $(e, t, "method", i.method, i, null), $(e, t, "target", i.target, i, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = mn(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = hn);
				return;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(a(61));
					if (n = r.__html, n != null) {
						if (i.children != null) throw Error(a(60));
						o?.__html !== n && (e.innerHTML = n);
					}
				}
				break;
			case "multiple":
				e.multiple = r && typeof r != "function" && typeof r != "symbol";
				break;
			case "muted":
				e.muted = r && typeof r != "function" && typeof r != "symbol";
				break;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "defaultValue":
			case "defaultChecked":
			case "innerHTML":
			case "ref": break;
			case "autoFocus": break;
			case "xlinkHref":
				if (r == null || typeof r == "function" || typeof r == "boolean" || typeof r == "symbol") {
					e.removeAttribute("xlink:href");
					break;
				}
				n = mn(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
				break;
			case "contentEditable":
			case "spellCheck":
			case "draggable":
			case "value":
			case "autoReverse":
			case "externalResourcesRequired":
			case "focusable":
			case "preserveAlpha":
				r != null && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "inert":
			case "allowFullScreen":
			case "async":
			case "autoPlay":
			case "controls":
			case "credentialless":
			case "default":
			case "defer":
			case "disabled":
			case "disablePictureInPicture":
			case "disableRemotePlayback":
			case "formNoValidate":
			case "hidden":
			case "loop":
			case "noModule":
			case "noValidate":
			case "open":
			case "playsInline":
			case "readOnly":
			case "required":
			case "reversed":
			case "scoped":
			case "seamless":
			case "itemScope":
				r && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, "") : e.removeAttribute(n);
				break;
			case "capture":
			case "download":
				!0 === r ? e.setAttribute(n, "") : !1 !== r && r != null && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "cols":
			case "rows":
			case "size":
			case "span":
				r != null && typeof r != "function" && typeof r != "symbol" && !isNaN(r) && 1 <= r ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "rowSpan":
			case "start":
				r == null || typeof r == "function" || typeof r == "symbol" || isNaN(r) ? e.removeAttribute(n) : e.setAttribute(n, r);
				break;
			case "popover":
				Q("beforetoggle", e), Q("toggle", e), Wt(e, "popover", r);
				break;
			case "xlinkActuate":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				Kt(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				Kt(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				Kt(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				Kt(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				Wt(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = fn.get(n) || n, Wt(e, n, r);
			else return;
		}
		H = !0;
	}
	function tp(e, t, n, r, i, o) {
		switch (n) {
			case "style":
				un(e, r, o);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(a(61));
					if (n = r.__html, n != null) {
						if (i.children != null) throw Error(a(60));
						o?.__html !== n && (e.innerHTML = n);
					}
				}
				break;
			case "children":
				if (typeof r == "string") sn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") sn(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = hn);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref": return;
			case "innerText":
			case "textContent": return;
			default:
				if (!It.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (i = n.endsWith("Capture"), o = n.slice(2, i ? n.length - 7 : void 0), t = e[vt] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(o, t, i), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(o, r, i);
						break a;
					}
					H = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : Wt(e, n, r);
				}
				return;
		}
		H = !0;
	}
	function np(e, t, n) {
		switch (t) {
			case "div":
			case "span":
			case "svg":
			case "path":
			case "a":
			case "g":
			case "p":
			case "li": break;
			case "img":
				Q("error", e), Q("load", e);
				var r = !1, i = !1, o;
				for (o in n) if (n.hasOwnProperty(o)) {
					var s = n[o];
					if (s != null) switch (o) {
						case "src":
							r = !0;
							break;
						case "srcSet":
							i = !0;
							break;
						case "children":
						case "dangerouslySetInnerHTML": throw Error(a(137, t));
						default: $(e, t, o, s, n, null);
					}
				}
				i && $(e, t, "srcSet", n.srcSet, n, null), r && $(e, t, "src", n.src, n, null);
				return;
			case "input":
				Q("invalid", e);
				var c = o = s = i = null, l = null, u = null;
				for (r in n) if (n.hasOwnProperty(r)) {
					var d = n[r];
					if (d != null) switch (r) {
						case "name":
							i = d;
							break;
						case "type":
							s = d;
							break;
						case "checked":
							l = d;
							break;
						case "defaultChecked":
							u = d;
							break;
						case "value":
							o = d;
							break;
						case "defaultValue":
							c = d;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (d != null) throw Error(a(137, t));
							break;
						default: $(e, t, r, d, n, null);
					}
				}
				tn(e, o, c, l, u, s, i, !1);
				return;
			case "select":
				for (i in Q("invalid", e), r = s = o = null, n) if (n.hasOwnProperty(i) && (c = n[i], c != null)) switch (i) {
					case "value":
						o = c;
						break;
					case "defaultValue":
						s = c;
						break;
					case "multiple": r = c;
					default: $(e, t, i, c, n, null);
				}
				t = o, n = s, e.multiple = !!r, t == null ? n != null && rn(e, !!r, n, !0) : rn(e, !!r, t, !1);
				return;
			case "textarea":
				for (s in Q("invalid", e), o = i = r = null, n) if (n.hasOwnProperty(s) && (c = n[s], c != null)) switch (s) {
					case "value":
						r = c;
						break;
					case "defaultValue":
						i = c;
						break;
					case "children":
						o = c;
						break;
					case "dangerouslySetInnerHTML":
						if (c != null) throw Error(a(91));
						break;
					default: $(e, t, s, c, n, null);
				}
				on(e, r, i, o);
				return;
			case "option":
				for (l in n) if (n.hasOwnProperty(l) && (r = n[l], r != null)) switch (l) {
					case "selected":
						e.selected = r && typeof r != "function" && typeof r != "symbol";
						break;
					default: $(e, t, l, r, n, null);
				}
				return;
			case "dialog":
				Q("beforetoggle", e), Q("toggle", e), Q("cancel", e), Q("close", e);
				break;
			case "iframe":
			case "object":
				Q("load", e);
				break;
			case "video":
			case "audio":
				for (r = 0; r < zf.length; r++) Q(zf[r], e);
				break;
			case "image":
				Q("error", e), Q("load", e);
				break;
			case "details":
				Q("toggle", e);
				break;
			case "embed":
			case "source":
			case "link": Q("error", e), Q("load", e);
			case "area":
			case "base":
			case "br":
			case "col":
			case "hr":
			case "keygen":
			case "meta":
			case "param":
			case "track":
			case "wbr":
			case "menuitem":
				for (u in n) if (n.hasOwnProperty(u) && (r = n[u], r != null)) switch (u) {
					case "children":
					case "dangerouslySetInnerHTML": throw Error(a(137, t));
					default: $(e, t, u, r, n, null);
				}
				return;
			default: if (dn(t)) {
				for (d in n) n.hasOwnProperty(d) && (r = n[d], r !== void 0 && tp(e, t, d, r, n, void 0));
				return;
			}
		}
		for (c in n) n.hasOwnProperty(c) && (r = n[c], r != null && $(e, t, c, r, n, null));
	}
	var rp = {};
	function ip(e, t, n, r) {
		switch (t) {
			case "div":
			case "span":
			case "svg":
			case "path":
			case "a":
			case "g":
			case "p":
			case "li": break;
			case "input":
				var i = null, o = null, s = null, c = null, l = null, u = null, d = null;
				for (m in n) {
					var f = n[m];
					if (n.hasOwnProperty(m) && f != null) switch (m) {
						case "checked": break;
						case "value": break;
						case "defaultValue": l = f;
						default: r.hasOwnProperty(m) || $(e, t, m, null, r, f);
					}
				}
				for (var p in r) {
					var m = r[p];
					if (f = n[p], r.hasOwnProperty(p) && (m != null || f != null)) switch (p) {
						case "type":
							m !== f && (H = !0), o = m;
							break;
						case "name":
							m !== f && (H = !0), i = m;
							break;
						case "checked":
							m !== f && (H = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (H = !0), d = m;
							break;
						case "value":
							m !== f && (H = !0), s = m;
							break;
						case "defaultValue":
							m !== f && (H = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(a(137, t));
							break;
						default: m !== f && $(e, t, p, m, r, f);
					}
				}
				en(e, s, c, l, u, d, o, i);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || $(e, t, o, null, r, l);
				}
				for (i in r) if (o = r[i], l = n[i], r.hasOwnProperty(i) && (o != null || l != null)) switch (i) {
					case "value":
						o !== l && (H = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (H = !0), c = o;
						break;
					case "multiple": o !== l && (H = !0), s = o;
					default: o !== l && $(e, t, i, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? rn(e, !!n, n ? [] : "", !1) : rn(e, !!n, t, !0)) : rn(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (i = n[c], n.hasOwnProperty(c) && i != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: $(e, t, c, null, r, i);
				}
				for (s in r) if (i = r[s], o = n[s], r.hasOwnProperty(s) && (i != null || o != null)) switch (s) {
					case "value":
						i !== o && (H = !0), p = i;
						break;
					case "defaultValue":
						i !== o && (H = !0), m = i;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (i != null) throw Error(a(91));
						break;
					default: i !== o && $(e, t, s, i, r, o);
				}
				an(e, p, m);
				return;
			case "option":
				for (var h in n) if (p = n[h], n.hasOwnProperty(h) && p != null && !r.hasOwnProperty(h)) switch (h) {
					case "selected":
						e.selected = !1;
						break;
					default: $(e, t, h, null, r, p);
				}
				for (l in r) if (p = r[l], m = n[l], r.hasOwnProperty(l) && p !== m && (p != null || m != null)) switch (l) {
					case "selected":
						p !== m && (H = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
						break;
					default: $(e, t, l, p, r, m);
				}
				return;
			case "img":
			case "link":
			case "area":
			case "base":
			case "br":
			case "col":
			case "embed":
			case "hr":
			case "keygen":
			case "meta":
			case "param":
			case "source":
			case "track":
			case "wbr":
			case "menuitem":
				for (var g in n) p = n[g], n.hasOwnProperty(g) && p != null && !r.hasOwnProperty(g) && $(e, t, g, null, r, p);
				for (u in r) if (p = r[u], m = n[u], r.hasOwnProperty(u) && p !== m && (p != null || m != null)) switch (u) {
					case "children":
					case "dangerouslySetInnerHTML":
						if (p != null) throw Error(a(137, t));
						break;
					default: $(e, t, u, p, r, m);
				}
				return;
			default: if (dn(t)) {
				for (var _ in n) p = n[_], n.hasOwnProperty(_) && p !== void 0 && !r.hasOwnProperty(_) && tp(e, t, _, void 0, r, p);
				for (d in r) p = r[d], m = n[d], !r.hasOwnProperty(d) || p === m || p === void 0 && m === void 0 || tp(e, t, d, p, r, m);
				return;
			}
		}
		for (var v in n) p = n[v], n.hasOwnProperty(v) && p != null && !r.hasOwnProperty(v) && $(e, t, v, null, r, p);
		for (f in r) p = r[f], m = n[f], !r.hasOwnProperty(f) || p === m || p == null && m == null || $(e, t, f, p, r, m);
	}
	function ap(e) {
		switch (e) {
			case "css":
			case "script":
			case "font":
			case "img":
			case "image":
			case "input":
			case "link": return !0;
			default: return !1;
		}
	}
	function op() {
		if (typeof performance.getEntriesByType == "function") {
			for (var e = 0, t = 0, n = performance.getEntriesByType("resource"), r = 0; r < n.length; r++) {
				var i = n[r], a = i.transferSize, o = i.initiatorType, s = i.duration;
				if (a && s && ap(o)) {
					for (o = 0, s = i.responseEnd, r += 1; r < n.length; r++) {
						var c = n[r], l = c.startTime;
						if (l > s) break;
						var u = c.transferSize, d = c.initiatorType;
						u && ap(d) && (c = c.responseEnd, o += u * (c < s ? 1 : (s - l) / (c - l)));
					}
					if (--r, t += 8 * (a + o) / (i.duration / 1e3), e++, 10 < e) break;
				}
			}
			if (0 < e) return t / e / 1e6;
		}
		return navigator.connection && (e = navigator.connection.downlink, typeof e == "number") ? e : 5;
	}
	var sp = null, cp = null;
	function lp(e) {
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	function up(e) {
		switch (e) {
			case "http://www.w3.org/2000/svg": return 1;
			case "http://www.w3.org/1998/Math/MathML": return 2;
			default: return 0;
		}
	}
	function dp(e, t) {
		if (e === 0) switch (t) {
			case "svg": return 1;
			case "math": return 2;
			default: return 0;
		}
		return e === 1 && t === "foreignObject" ? 0 : e;
	}
	function fp(e, t, n, r) {
		return n = lp(n).createElement(e), n[_t] = r, n[vt] = t, np(n, e, t), Nt(n), n;
	}
	function pp(e, t) {
		return e === "textarea" || e === "noscript" || typeof t.children == "string" || typeof t.children == "number" || typeof t.children == "bigint" || typeof t.dangerouslySetInnerHTML == "object" && t.dangerouslySetInnerHTML !== null && t.dangerouslySetInnerHTML.__html != null;
	}
	var mp = null;
	function hp() {
		var e = window.event;
		return e && e.type === "popstate" ? e !== mp && (mp = e, !0) : (mp = null, !1);
	}
	var gp = typeof setTimeout == "function" ? setTimeout : void 0, _p = typeof clearTimeout == "function" ? clearTimeout : void 0, vp = typeof Promise == "function" ? Promise : void 0, yp = typeof requestAnimationFrame == "function" ? requestAnimationFrame : gp, bp = typeof queueMicrotask == "function" ? queueMicrotask : vp === void 0 ? gp : function(e) {
		return vp.resolve(null).then(e).catch(xp);
	};
	function xp(e) {
		setTimeout(function() {
			throw e;
		});
	}
	function Sp(e) {
		return e === "head";
	}
	function Cp(e, t) {
		var n = t, r = 0;
		do {
			var i = n.nextSibling;
			if (e.removeChild(n), i && i.nodeType === 8) {
				if (n = i.data, n === "/$" || n === "/&") {
					if (r === 0) {
						e.removeChild(i), Hh(t);
						return;
					}
					r--;
				} else if (n === "$" || n === "$?" || n === "$~" || n === "$!" || n === "&") r++;
				else if (n === "html") _m(e.ownerDocument.documentElement);
				else if (n === "head") {
					n = e.ownerDocument.head, _m(n);
					for (var a = n.firstChild; a;) {
						var o = a.nextSibling, s = a.nodeName;
						a[wt] || s === "SCRIPT" || s === "STYLE" || s === "LINK" && a.rel.toLowerCase() === "stylesheet" || n.removeChild(a), a = o;
					}
				} else n === "body" && _m(e.ownerDocument.body);
			}
			n = i;
		} while (n);
		Hh(t);
	}
	function wp(e, t) {
		var n = e;
		e = 0;
		do {
			var r = n.nextSibling;
			if (n.nodeType === 1 ? t ? (n._stashedDisplay = n.style.display, n.style.display = "none") : (n.style.display = n._stashedDisplay || "", n.getAttribute("style") === "" && n.removeAttribute("style")) : n.nodeType === 3 && (t ? (n._stashedText = n.nodeValue, n.nodeValue = "") : n.nodeValue = n._stashedText || ""), r && r.nodeType === 8) {
				if (n = r.data, n === "/$") {
					if (e === 0) break;
					e--;
				} else n !== "$" && n !== "$?" && n !== "$~" && n !== "$!" || e++;
			}
			n = r;
		} while (n);
	}
	function Tp(e, t, n) {
		if (t = CSS.escape(t) === t ? t : "r-" + btoa(t).replace(/=/g, ""), e.style.viewTransitionName = t, n != null && (e.style.viewTransitionClass = n), n = getComputedStyle(e), n.display === "inline") {
			if (t = e.getClientRects(), t.length === 1) var r = 1;
			else for (var i = r = 0; i < t.length; i++) {
				var a = t[i];
				0 < a.width && 0 < a.height && r++;
			}
			r === 1 && (e = e.style, e.display = t.length === 1 ? "inline-block" : "block", e.marginTop = "-" + n.paddingTop, e.marginBottom = "-" + n.paddingBottom);
		}
	}
	function Ep(e, t) {
		e = e.style, t = t.style;
		var n = t == null ? null : t.hasOwnProperty("viewTransitionName") ? t.viewTransitionName : t.hasOwnProperty("view-transition-name") ? t["view-transition-name"] : null;
		e.viewTransitionName = n == null || typeof n == "boolean" ? "" : ("" + n).trim(), n = t == null ? null : t.hasOwnProperty("viewTransitionClass") ? t.viewTransitionClass : t.hasOwnProperty("view-transition-class") ? t["view-transition-class"] : null, e.viewTransitionClass = n == null || typeof n == "boolean" ? "" : ("" + n).trim(), e.display === "inline-block" && (t == null ? e.display = e.margin = "" : (n = t.display, e.display = n == null || typeof n == "boolean" ? "" : n, n = t.margin, n == null ? (n = t.hasOwnProperty("marginTop") ? t.marginTop : t["margin-top"], e.marginTop = n == null || typeof n == "boolean" ? "" : n, t = t.hasOwnProperty("marginBottom") ? t.marginBottom : t["margin-bottom"], e.marginBottom = t == null || typeof t == "boolean" ? "" : t) : e.margin = n));
	}
	function Dp(e, t, n) {
		return n = n.ownerDocument.defaultView, {
			rect: e,
			abs: t.position === "absolute" || t.position === "fixed",
			clip: t.clipPath !== "none" || t.overflow !== "visible" || t.filter !== "none" || t.mask !== "none" || t.mask !== "none" || t.borderRadius !== "0px",
			view: 0 <= e.bottom && 0 <= e.right && e.top <= n.innerHeight && e.left <= n.innerWidth
		};
	}
	function Op(e) {
		return Dp(e.getBoundingClientRect(), getComputedStyle(e), e);
	}
	function kp(e) {
		var t = e.getBoundingClientRect();
		t = new DOMRect(t.x + 2e4, t.y + 2e4, t.width, t.height);
		var n = getComputedStyle(e);
		return Dp(t, n, e);
	}
	function Ap(e) {
		return e.documentElement.clientHeight;
	}
	function jp(e) {
		this.addEventListener("load", e), this.addEventListener("error", e);
	}
	function Mp(e, t, n, r, i, a, o, s, c) {
		var l = t.nodeType === 9 ? t : t.ownerDocument;
		try {
			var u = l.startViewTransition({
				update: function() {
					var t = l.defaultView, n = t.navigation && t.navigation.transition, o = l.fonts.status;
					r();
					var s = [];
					if (o === "loaded" && (Ap(l), l.fonts.status === "loading" && s.push(l.fonts.ready)), o = s.length, e !== null) for (var c = e.suspenseyImages, u = 0, d = 0; d < c.length; d++) {
						var f = c[d];
						if (!f.complete) {
							var p = f.getBoundingClientRect();
							if (0 < p.bottom && 0 < p.right && p.top < t.innerHeight && p.left < t.innerWidth) {
								if (u += Xm(f), u > $m) {
									s.length = o;
									break;
								}
								f = new Promise(jp.bind(f)), s.push(f);
							}
						}
					}
					if (0 < s.length) return t = Promise.race([Promise.all(s), new Promise(function(e) {
						return setTimeout(e, 500);
					})]).then(i, i), (n ? Promise.allSettled([n.finished, t]) : t).then(a, a);
					if (i(), n) return n.finished.then(a, a);
					a();
				},
				types: n
			});
			l.__reactViewTransition = u;
			var d = [];
			return u.ready.then(function() {
				for (var e = l.documentElement.getAnimations({ subtree: !0 }), t = 0; t < e.length; t++) {
					var n = e[t], r = n.effect, i = r.pseudoElement;
					if (i != null && i.startsWith("::view-transition")) {
						d.push(n), n = r.getKeyframes();
						for (var a = i = void 0, s = !0, c = 0; c < n.length; c++) {
							var u = n[c], f = u.width;
							if (i === void 0) i = f;
							else if (i !== f) {
								s = !1;
								break;
							}
							if (f = u.height, a === void 0) a = f;
							else if (a !== f) {
								s = !1;
								break;
							}
							delete u.width, delete u.height, u.transform === "none" && delete u.transform;
						}
						s && i !== void 0 && a !== void 0 && (r.setKeyframes(n), s = getComputedStyle(r.target, r.pseudoElement), s.width !== i || s.height !== a) && (s = n[0], s.width = i, s.height = a, s = n[n.length - 1], s.width = i, s.height = a, r.setKeyframes(n));
					}
				}
				o();
			}, function(e) {
				l.__reactViewTransition === u && (l.__reactViewTransition = null);
				try {
					if (typeof e == "object" && e) switch (e.name) {
						case "InvalidStateError": (e.message === "View transition was skipped because document visibility state is hidden." || e.message === "Skipping view transition because document visibility state has become hidden." || e.message === "Skipping view transition because viewport size changed." || e.message === "Transition was aborted because of invalid state") && (e = null);
					}
					e !== null && c(e);
				} finally {
					r(), i(), o();
				}
			}), u.finished.finally(function() {
				for (var e = 0; e < d.length; e++) d[e].cancel();
				l.__reactViewTransition === u && (l.__reactViewTransition = null), s();
			}), u;
		} catch {
			return r(), i(), o(), null;
		}
	}
	function Np(e, t) {
		this._scope = document.documentElement, this._selector = "::view-transition-" + e + "(" + t + ")";
	}
	Np.prototype.animate = function(e, t) {
		return t = typeof t == "number" ? { duration: t } : S({}, t), t.pseudoElement = this._selector, this._scope.animate(e, t);
	}, Np.prototype.getAnimations = function() {
		for (var e = this._scope, t = this._selector, n = e.getAnimations({ subtree: !0 }), r = [], i = 0; i < n.length; i++) {
			var a = n[i].effect;
			a !== null && a.target === e && a.pseudoElement === t && r.push(n[i]);
		}
		return r;
	}, Np.prototype.getComputedStyle = function() {
		return getComputedStyle(this._scope, this._selector);
	};
	function Pp(e) {
		return {
			name: e,
			group: new Np("group", e),
			imagePair: new Np("image-pair", e),
			old: new Np("old", e),
			new: new Np("new", e)
		};
	}
	function Fp(e) {
		this._fragmentFiber = e, this._observers = this._eventListeners = null;
	}
	Fp.prototype.addEventListener = function(e, t, n) {
		var r = null, i = null;
		if (!(n != null && typeof n != "boolean" && (r = n.signal || null, r !== null && r.aborted))) {
			this._eventListeners === null && (this._eventListeners = []);
			var a = this._eventListeners;
			if (Bp(a, e, t, n) === -1) {
				var o = this, s = t;
				n != null && typeof n != "boolean" && !0 === n.once && (s = function(r) {
					o.removeEventListener(e, t, n), typeof t == "function" ? t.call(this, r) : t.handleEvent(r);
				}), r !== null && (i = o.removeEventListener.bind(o, e, t, n), r.addEventListener("abort", i, { once: !0 }), i = r.removeEventListener.bind(r, "abort", i)), r = Rp(n), a.push({
					type: e,
					listener: t,
					optionsOrUseCapture: n,
					attachedListener: s,
					cleanup: i
				}), p(this._fragmentFiber.child, !1, Ip, e, s, r);
			}
			this._eventListeners = a;
		}
	};
	function Ip(e, t, n, r) {
		return v(e).addEventListener(t, n, r), !1;
	}
	Fp.prototype.removeEventListener = function(e, t, n) {
		var r = this._eventListeners;
		if (r !== null && (t = Bp(r, e, t, n), t !== -1)) {
			var i = r[t];
			n = i.attachedListener;
			var a = i.cleanup;
			i = Rp(i.optionsOrUseCapture), p(this._fragmentFiber.child, !1, Lp, e, n, i), r.splice(t, 1), a !== null && a();
		}
	};
	function Lp(e, t, n, r) {
		return v(e).removeEventListener(t, n, r), !1;
	}
	function Rp(e) {
		return e != null && typeof e != "boolean" && (!0 === e.once || e.signal instanceof AbortSignal) ? {
			capture: e.capture,
			passive: e.passive
		} : e;
	}
	function zp(e) {
		return e == null ? "c=0" : typeof e == "boolean" ? "c=" + (e ? "1" : "0") : "c=" + (e.capture ? "1" : "0");
	}
	function Bp(e, t, n, r) {
		if (e.length === 0) return -1;
		r = zp(r);
		for (var i = 0; i < e.length; i++) {
			var a = e[i];
			if (a.type === t && a.listener === n && zp(a.optionsOrUseCapture) === r) return i;
		}
		return -1;
	}
	Fp.prototype.dispatchEvent = function(e) {
		var t = m(this._fragmentFiber);
		if (t === null) return !0;
		t = v(t);
		var n = this._eventListeners;
		if (n !== null && 0 < n.length || !e.bubbles) {
			var r = t.nodeType === 9 ? t.createComment("") : document.createTextNode("");
			if (n) for (var i = 0; i < n.length; i++) {
				var a = n[i];
				r.addEventListener(a.type, a.attachedListener, Rp(a.optionsOrUseCapture));
			}
			if (t.appendChild(r), e = r.dispatchEvent(e), n) for (i = 0; i < n.length; i++) a = n[i], r.removeEventListener(a.type, a.attachedListener, Rp(a.optionsOrUseCapture));
			return t.removeChild(r), e;
		}
		return t.dispatchEvent(e);
	}, Fp.prototype.focus = function(e) {
		p(this._fragmentFiber.child, !0, Vp, e, void 0, void 0);
	};
	function Vp(e, t) {
		return e.tag !== 6 && (e = v(e), pm(e, t));
	}
	Fp.prototype.focusLast = function(e) {
		var t = [];
		p(this._fragmentFiber.child, !0, Hp, t, void 0, void 0);
		for (var n = t.length - 1; 0 <= n && !Vp(t[n], e); n--);
	};
	function Hp(e, t) {
		return t.push(e), !1;
	}
	Fp.prototype.blur = function() {
		var e = m(this._fragmentFiber);
		e !== null && (e = v(e), e = lp(e).activeElement, e !== null && p(this._fragmentFiber.child, !1, Up, e, void 0, void 0));
	};
	function Up(e, t) {
		return e.tag !== 6 && (e = v(e), e === t || e.contains(t) ? (t.blur(), !0) : !1);
	}
	Fp.prototype.observeUsing = function(e) {
		this._observers === null && (this._observers = /* @__PURE__ */ new Set()), this._observers.add(e), p(this._fragmentFiber.child, !1, Wp, e, void 0, void 0);
	};
	function Wp(e, t) {
		return e.tag === 6 || (e = v(e), t.observe(e)), !1;
	}
	Fp.prototype.unobserveUsing = function(e) {
		var t = this._observers;
		if (t !== null && t.has(e)) {
			t.delete(e), p(this._fragmentFiber.child, !1, Gp, e, void 0, void 0);
			for (var n = t = 0; n < Kp.length; n++) {
				var r = Kp[n];
				r.fragmentInstance === this && r.observer === e ? e.unobserve(r.instance) : Kp[t++] = r;
			}
			Kp.length = t;
		}
	};
	function Gp(e, t) {
		return e.tag === 6 || (e = v(e), t.unobserve(e)), !1;
	}
	var Kp = [], qp = !1;
	function Jp(e, t, n) {
		Kp.push({
			fragmentInstance: e,
			observer: t,
			instance: n
		}), qp || (qp = !0, mm(function() {
			qp = !1;
			var e = Kp;
			Kp = [];
			for (var t = 0; t < e.length; t++) {
				var n = e[t];
				n.observer.unobserve(n.instance);
			}
		}));
	}
	Fp.prototype.getClientRects = function() {
		var e = [];
		return p(this._fragmentFiber.child, !1, Yp, e, void 0, void 0), e;
	};
	function Yp(e, t) {
		if (e.tag === 6) {
			e = e.stateNode;
			var n = e.ownerDocument.createRange();
			n.selectNodeContents(e), t.push.apply(t, n.getClientRects());
		} else e = v(e), t.push.apply(t, e.getClientRects());
		return !1;
	}
	Fp.prototype.getRootNode = function(e) {
		var t = m(this._fragmentFiber);
		return t === null ? this : v(t).getRootNode(e);
	}, Fp.prototype.compareDocumentPosition = function(e) {
		var t = m(this._fragmentFiber);
		if (t === null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		var n = [];
		p(this._fragmentFiber.child, !1, Hp, n, void 0, void 0);
		var r = v(t);
		if (n.length === 0) {
			if (n = r, h(this._fragmentFiber)) {
				a: {
					for (t = this._fragmentFiber.return; t !== null;) {
						if (t.tag === 4) {
							t = t.stateNode.containerInfo;
							break a;
						}
						if (t.tag === 3 || t.tag === 5 || t.tag === 27) break;
						t = t.return;
					}
					t = null;
				}
				t != null && (n = t);
			}
			t = this._fragmentFiber;
			var i = r = n.compareDocumentPosition(e);
			return n === e ? i = Node.DOCUMENT_POSITION_CONTAINS : r & Node.DOCUMENT_POSITION_CONTAINED_BY && (n = g(t)[1], n === null ? i = Node.DOCUMENT_POSITION_PRECEDING : (e = v(n).compareDocumentPosition(e), i = e === 0 || e & Node.DOCUMENT_POSITION_FOLLOWING ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING)), i |= Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
		}
		t = v(n[0]), i = v(n[n.length - 1]);
		var a = h(this._fragmentFiber) ? t.parentElement : r;
		if (a == null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		r = a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_CONTAINED_BY, a = a.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_CONTAINED_BY;
		var o = t.compareDocumentPosition(e), s = i.compareDocumentPosition(e), c = o & Node.DOCUMENT_POSITION_CONTAINED_BY || s & Node.DOCUMENT_POSITION_CONTAINED_BY;
		return s = r && a && o & Node.DOCUMENT_POSITION_FOLLOWING && s & Node.DOCUMENT_POSITION_PRECEDING, t = r && t === e || a && i === e || c || s ? Node.DOCUMENT_POSITION_CONTAINED_BY : !r && t === e || !a && i === e ? Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC : o, t & Node.DOCUMENT_POSITION_DISCONNECTED || t & Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC || Xp(t, this._fragmentFiber, n[0], n[n.length - 1], e) ? t : Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
	};
	function Xp(e, t, n, r, i) {
		var a = Dt(i);
		if (e & Node.DOCUMENT_POSITION_CONTAINED_BY) {
			if (n = !!a) a: {
				for (; a !== null;) {
					if (a.tag === 7 && (a === t || a.alternate === t)) {
						n = !0;
						break a;
					}
					a = a.return;
				}
				n = !1;
			}
			return n;
		}
		if (e & Node.DOCUMENT_POSITION_CONTAINS) {
			if (a === null) return a = i.ownerDocument, i === a || i === a.documentElement || i === a.body;
			a: {
				for (a = t, t = m(t); a !== null;) {
					if (!(a.tag !== 5 && a.tag !== 3 && a.tag !== 27 || a !== t && a.alternate !== t)) {
						a = !0;
						break a;
					}
					a = a.return;
				}
				a = !1;
			}
			return a;
		}
		return e & Node.DOCUMENT_POSITION_PRECEDING ? ((t = !!a) && !(t = a === n) && (t = ne(n, a, te), t === null ? t = !1 : (p(t, !0, x, a, n), a = y, y = null, t = a !== null)), t) : e & Node.DOCUMENT_POSITION_FOLLOWING ? ((t = !!a) && !(t = a === r) && (t = ne(r, a, te), t === null ? t = !1 : (p(t, !0, ee, a, r), a = y, b = y = null, t = a !== null)), t) : !1;
	}
	function Zp(e, t) {
		var n = e.ownerDocument.createRange();
		n.selectNodeContents(e), e = n.getBoundingClientRect(), window.scrollTo(window.scrollX + e.left, t ? window.scrollY + e.top : window.scrollY + e.bottom - window.innerHeight);
	}
	Fp.prototype.scrollIntoView = function(e) {
		if (typeof e == "object") throw Error(a(566));
		var t = [];
		p(this._fragmentFiber.child, !1, Hp, t, void 0, void 0);
		var n = !1 !== e;
		if (t.length === 0) {
			var r = g(this._fragmentFiber);
			if (r = n ? r[1] || r[0] || m(this._fragmentFiber) : r[0] || r[1], r === null) return;
			if (r.tag === 6) {
				e = v(r), Zp(e, n);
				return;
			}
			if (r = v(r), r.nodeType !== 9) {
				if (r.nodeType === 11) {
					n = "host" in r ? r.host : null, n !== null && n.scrollIntoView(e);
					return;
				}
				r.scrollIntoView(e);
			}
		}
		for (r = n ? t.length - 1 : 0; r !== (n ? -1 : t.length);) {
			var i = t[r];
			i.tag === 6 ? (i = v(i), Zp(i, n)) : v(i).scrollIntoView(e), r += n ? -1 : 1;
		}
	};
	function Qp(e, t) {
		return e = v(e), $p(e, t), !1;
	}
	function $p(e, t) {
		e.reactFragments ??= /* @__PURE__ */ new Set(), e.reactFragments.add(t);
	}
	function em(e, t) {
		var n = t._eventListeners;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = n[r];
			e.addEventListener(i.type, i.attachedListener, Rp(i.optionsOrUseCapture));
		}
		e.nodeType !== 3 && (n = t._observers, n !== null && n.forEach(function(n) {
			for (var r = 0, i = 0; i < Kp.length; i++) {
				var a = Kp[i];
				(a.fragmentInstance !== t || a.observer !== n || a.instance !== e) && (Kp[r++] = a);
			}
			Kp.length = r, n.observe(e);
		}), $p(e, t));
	}
	function tm(e, t) {
		var n = t._eventListeners;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = n[r];
			e.removeEventListener(i.type, i.attachedListener, Rp(i.optionsOrUseCapture));
		}
		e.nodeType !== 3 && (n = t._observers, n !== null && n.forEach(function(n) {
			typeof n.rootMargin == "string" ? Jp(t, n, e) : n.unobserve(e);
		}), e.reactFragments != null && e.reactFragments.delete(t));
	}
	function nm(e) {
		var t = e.firstChild;
		for (t && t.nodeType === 10 && (t = t.nextSibling); t;) {
			var n = t;
			switch (t = t.nextSibling, n.nodeName) {
				case "HTML":
				case "HEAD":
				case "BODY":
					nm(n), Et(n);
					continue;
				case "SCRIPT":
				case "STYLE": continue;
				case "LINK": if (n.rel.toLowerCase() === "stylesheet") continue;
			}
			e.removeChild(n);
		}
	}
	function rm(e, t, n, r) {
		for (; e.nodeType === 1;) {
			var i = n;
			if (e.nodeName.toLowerCase() !== t.toLowerCase()) {
				if (!r && (e.nodeName !== "INPUT" || e.type !== "hidden")) break;
			} else if (!r) {
				if (t === "input" && e.type === "hidden") {
					var a = i.name == null ? null : "" + i.name;
					if (i.type === "hidden" && e.getAttribute("name") === a) return e;
				} else return e;
			} else if (!e[wt]) switch (t) {
				case "meta":
					if (!e.hasAttribute("itemprop")) break;
					return e;
				case "link":
					if (a = e.getAttribute("rel"), a === "stylesheet" && e.hasAttribute("data-precedence") || a !== i.rel || e.getAttribute("href") !== (i.href == null || i.href === "" ? null : i.href) || e.getAttribute("crossorigin") !== (i.crossOrigin == null ? null : i.crossOrigin) || e.getAttribute("title") !== (i.title == null ? null : i.title)) break;
					return e;
				case "style":
					if (e.hasAttribute("data-precedence")) break;
					return e;
				case "script":
					if (a = e.getAttribute("src"), (a !== (i.src == null ? null : i.src) || e.getAttribute("type") !== (i.type == null ? null : i.type) || e.getAttribute("crossorigin") !== (i.crossOrigin == null ? null : i.crossOrigin)) && a && e.hasAttribute("async") && !e.hasAttribute("itemprop")) break;
					return e;
				default: return e;
			}
			if (e = lm(e.nextSibling), e === null) break;
		}
		return null;
	}
	function im(e, t, n) {
		if (t === "") return null;
		for (; e.nodeType !== 3;) if ((e.nodeType !== 1 || e.nodeName !== "INPUT" || e.type !== "hidden") && !n || (e = lm(e.nextSibling), e === null)) return null;
		return e;
	}
	function am(e, t) {
		for (; e.nodeType !== 8;) if ((e.nodeType !== 1 || e.nodeName !== "INPUT" || e.type !== "hidden") && !t || (e = lm(e.nextSibling), e === null)) return null;
		return e;
	}
	function om(e) {
		return e.data === "$?" || e.data === "$~";
	}
	function sm(e) {
		return e.data === "$!" || e.data === "$?" && e.ownerDocument.readyState !== "loading";
	}
	function cm(e, t) {
		var n = e.ownerDocument;
		if (e.data === "$~") e._reactRetry = t;
		else if (e.data !== "$?" || n.readyState !== "loading") t();
		else {
			var r = function() {
				t(), n.removeEventListener("DOMContentLoaded", r);
			};
			n.addEventListener("DOMContentLoaded", r), e._reactRetry = r;
		}
	}
	function lm(e) {
		for (; e != null; e = e.nextSibling) {
			var t = e.nodeType;
			if (t === 1 || t === 3) break;
			if (t === 8) {
				if (t = e.data, t === "$" || t === "$!" || t === "$?" || t === "$~" || t === "&" || t === "F!" || t === "F") break;
				if (t === "/$" || t === "/&") return null;
			}
		}
		return e;
	}
	var um = null;
	function dm(e) {
		e = e.nextSibling;
		for (var t = 0; e;) {
			if (e.nodeType === 8) {
				var n = e.data;
				if (n === "/$" || n === "/&") {
					if (t === 0) return lm(e.nextSibling);
					t--;
				} else n !== "$" && n !== "$!" && n !== "$?" && n !== "$~" && n !== "&" || t++;
			}
			e = e.nextSibling;
		}
		return null;
	}
	function fm(e) {
		e = e.previousSibling;
		for (var t = 0; e;) {
			if (e.nodeType === 8) {
				var n = e.data;
				if (n === "$" || n === "$!" || n === "$?" || n === "$~" || n === "&") {
					if (t === 0) return e;
					t--;
				} else n !== "/$" && n !== "/&" || t++;
			}
			e = e.previousSibling;
		}
		return null;
	}
	function pm(e, t) {
		function n() {
			r = !0;
		}
		if (e.ownerDocument.activeElement === e) return !0;
		var r = !1;
		try {
			e.ownerDocument.addEventListener("focus", n, !0), (e.focus || HTMLElement.prototype.focus).call(e, t);
		} finally {
			e.ownerDocument.removeEventListener("focus", n, !0);
		}
		return r;
	}
	function mm(e) {
		yp(function() {
			yp(function(t) {
				return e(t);
			});
		});
	}
	function hm(e, t, n) {
		switch (t = lp(n), e) {
			case "html":
				if (e = t.documentElement, !e) throw Error(a(452));
				return e;
			case "head":
				if (e = t.head, !e) throw Error(a(453));
				return e;
			case "body":
				if (e = t.body, !e) throw Error(a(454));
				return e;
			default: throw Error(a(451));
		}
	}
	function gm(e, t, n) {
		for (var r in n) {
			var i = n[r];
			n.hasOwnProperty(r) && i != null && $(e, t, r, null, rp, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === hn && (e.onclick = null), Et(e);
	}
	function _m(e) {
		for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
		Et(e);
	}
	var vm = /* @__PURE__ */ new Map(), ym = /* @__PURE__ */ new Set();
	function bm(e) {
		if (typeof e.getRootNode == "function") {
			var t = e.getRootNode();
			if (t.nodeType === 9 || t.nodeType === 11) return t;
		}
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	var xm = M.d;
	M.d = {
		f: Sm,
		r: Cm,
		D: Em,
		C: Dm,
		L: Om,
		m: km,
		X: jm,
		S: Am,
		M: Mm
	};
	function Sm() {
		var e = xm.f(), t = zd();
		return e || t;
	}
	function Cm(e) {
		var t = kt(e);
		t !== null && t.tag === 5 && t.type === "form" ? ec(t) : xm.r(e);
	}
	var wm = typeof document > "u" ? null : document;
	function Tm(e, t, n) {
		var r = wm;
		if (r && typeof t == "string" && t) {
			var i = $t(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), ym.has(i) || (ym.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), np(t, "link", e), Nt(t), r.head.appendChild(t)));
		}
	}
	function Em(e) {
		xm.D(e), Tm("dns-prefetch", e, null);
	}
	function Dm(e, t) {
		xm.C(e, t), Tm("preconnect", e, t);
	}
	function Om(e, t, n) {
		xm.L(e, t, n);
		var r = wm;
		if (r && e && t) {
			var i = "link[rel=\"preload\"][as=\"" + $t(t) + "\"]";
			t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + $t(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + $t(n.imageSizes) + "\"]")) : i += "[href=\"" + $t(e) + "\"]";
			var a = i;
			switch (t) {
				case "style":
					a = Pm(e);
					break;
				case "script": a = Rm(e);
			}
			if (!(vm.has(a) || (e = S({
				rel: "preload",
				href: t === "image" && n && n.imageSrcSet ? void 0 : e,
				as: t
			}, n), vm.set(a, e), r.querySelector(i) !== null || t === "style" && r.querySelector(Fm(a)) || t === "script" && r.querySelector(zm(a))))) {
				var o = r.createElement("link");
				np(o, "link", e), t === "style" && (o[Tt] = !0, o.onload = o.onerror = function() {
					Pt(o);
				}), Nt(o), r.head.appendChild(o);
			}
		}
	}
	function km(e, t) {
		xm.m(e, t);
		var n = wm;
		if (n && e) {
			var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + $t(r) + "\"][href=\"" + $t(e) + "\"]", a = i;
			switch (r) {
				case "audioworklet":
				case "paintworklet":
				case "serviceworker":
				case "sharedworker":
				case "worker":
				case "script": a = Rm(e);
			}
			if (!vm.has(a) && (e = S({
				rel: "modulepreload",
				href: e
			}, t), vm.set(a, e), n.querySelector(i) === null)) {
				switch (r) {
					case "audioworklet":
					case "paintworklet":
					case "serviceworker":
					case "sharedworker":
					case "worker":
					case "script": if (n.querySelector(zm(a))) return;
				}
				r = n.createElement("link"), np(r, "link", e), Nt(r), n.head.appendChild(r);
			}
		}
	}
	function Am(e, t, n) {
		xm.S(e, t, n);
		var r = wm;
		if (r && e) {
			var i = Mt(r).hoistableStyles, a = Pm(e);
			t ||= "default";
			var o = i.get(a);
			if (!o) {
				var s = {
					loading: 0,
					preload: null
				};
				if (o = r.querySelector(Fm(a))) s.loading = 5;
				else {
					e = S({
						rel: "stylesheet",
						href: e,
						"data-precedence": t
					}, n), (n = vm.get(a)) && Hm(e, n);
					var c = o = r.createElement("link");
					Nt(c), np(c, "link", e), c._p = new Promise(function(e, t) {
						c.onload = e, c.onerror = t;
					}), c.addEventListener("load", function() {
						s.loading |= 1;
					}), c.addEventListener("error", function() {
						s.loading |= 2;
					}), s.loading |= 4, Vm(o, t, r);
				}
				o = {
					type: "stylesheet",
					instance: o,
					count: 1,
					state: s
				}, i.set(a, o);
			}
		}
	}
	function jm(e, t) {
		xm.X(e, t);
		var n = wm;
		if (n && e) {
			var r = Mt(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), Nt(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Mm(e, t) {
		xm.M(e, t);
		var n = wm;
		if (n && e) {
			var r = Mt(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0,
				type: "module"
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), Nt(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Nm(e, t, n, r) {
		var i = (i = Se.current) ? bm(i) : null;
		if (!i) throw Error(a(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = Mt(i).hoistableStyles, r = t.get(n), r || (r = {
				type: "style",
				instance: null,
				count: 0,
				state: null
			}, t.set(n, r)), r) : {
				type: "void",
				instance: null,
				count: 0,
				state: null
			};
			case "link":
				if (n.rel === "stylesheet" && typeof n.href == "string" && typeof n.precedence == "string") {
					e = Pm(n.href);
					var o = Mt(i).hoistableStyles, s = o.get(e);
					if (s || (i = i.ownerDocument || i, s = {
						type: "stylesheet",
						instance: null,
						count: 0,
						state: {
							loading: 0,
							preload: null
						}
					}, o.set(e, s), (o = i.querySelector(Fm(e))) ? o._p || (s.instance = o, s.state.loading = 5) : (o = vm.get(e), o || (o = {
						rel: "preload",
						as: "style",
						href: n.href,
						crossOrigin: n.crossOrigin,
						integrity: n.integrity,
						media: n.media,
						hrefLang: n.hrefLang,
						referrerPolicy: n.referrerPolicy
					}, vm.set(e, o)), Lm(i, e, o, s.state))), t && r === null) throw Error(a(528, ""));
					return s;
				}
				if (t && r !== null) throw Error(a(529, ""));
				return null;
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = Mt(i).hoistableScripts, r = t.get(n), r || (r = {
				type: "script",
				instance: null,
				count: 0,
				state: null
			}, t.set(n, r)), r) : {
				type: "void",
				instance: null,
				count: 0,
				state: null
			};
			default: throw Error(a(444, e));
		}
	}
	function Pm(e) {
		return "href=\"" + $t(e) + "\"";
	}
	function Fm(e) {
		return "link[rel=\"stylesheet\"][" + e + "]";
	}
	function Im(e) {
		return S({}, e, {
			"data-precedence": e.precedence,
			precedence: null
		});
	}
	function Lm(e, t, n, r) {
		if (t = e.querySelector("link[rel=\"preload\"][as=\"style\"][" + t + "]")) {
			if (!0 !== t[Tt]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[Tt] = !0, t.onload = t.onerror = Pt.bind(null, t), np(t, "link", n), Nt(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function Rm(e) {
		return "[src=\"" + $t(e) + "\"]";
	}
	function zm(e) {
		return "script[async]" + e;
	}
	function Bm(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + $t(n.href) + "\"]");
				if (r) return t.instance = r, Nt(r), r;
				var i = S({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), Nt(r), np(r, "style", i), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				i = Pm(n.href);
				var o = e.querySelector(Fm(i));
				if (o) return t.state.loading |= 4, t.instance = o, Nt(o), o;
				r = Im(n), (i = vm.get(i)) && Hm(r, i), o = (e.ownerDocument || e).createElement("link"), Nt(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), np(o, "link", r), t.state.loading |= 4, Vm(o, n.precedence, e), t.instance = o;
			case "script": return o = Rm(n.src), (i = e.querySelector(zm(o))) ? (t.instance = i, Nt(i), i) : (r = n, (i = vm.get(o)) && (r = S({}, n), Um(r, i)), e = e.ownerDocument || e, i = e.createElement("script"), Nt(i), np(i, "link", r), e.head.appendChild(i), t.instance = i);
			case "void": return null;
			default: throw Error(a(443, t.type));
		}
		else t.type === "stylesheet" && !(t.state.loading & 4) && (r = t.instance, t.state.loading |= 4, Vm(r, n.precedence, e));
		return t.instance;
	}
	function Vm(e, t, n) {
		for (var r = n.querySelectorAll("link[rel=\"stylesheet\"][data-precedence],style[data-precedence]"), i = r.length ? r[r.length - 1] : null, a = i, o = 0; o < r.length; o++) {
			var s = r[o];
			if (s.dataset.precedence === t) a = s;
			else if (a !== i) break;
		}
		a ? a.parentNode.insertBefore(e, a.nextSibling) : (t = n.nodeType === 9 ? n.head : n, t.insertBefore(e, t.firstChild));
	}
	function Hm(e, t) {
		e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.title ??= t.title;
	}
	function Um(e, t) {
		e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.integrity ??= t.integrity;
	}
	var Wm = null;
	function Gm(e, t, n) {
		if (Wm === null) {
			var r = /* @__PURE__ */ new Map(), i = Wm = /* @__PURE__ */ new Map();
			i.set(n, r);
		} else i = Wm, r = i.get(n), r || (r = /* @__PURE__ */ new Map(), i.set(n, r));
		if (r.has(e)) return r;
		for (r.set(e, null), n = n.getElementsByTagName(e), i = 0; i < n.length; i++) {
			var a = n[i];
			if (!(a[wt] || a[_t] || e === "link" && a.getAttribute("rel") === "stylesheet") && a.namespaceURI !== "http://www.w3.org/2000/svg") {
				var o = a.getAttribute(t) || "";
				o = e + o;
				var s = r.get(o);
				s ? s.push(a) : r.set(o, [a]);
			}
		}
		return r;
	}
	function Km(e, t, n) {
		e = e.ownerDocument || e, e.head.insertBefore(n, t === "title" ? e.querySelector("head > title") : null);
	}
	function qm(e, t, n) {
		if (n === 1 || t.itemProp != null) return !1;
		switch (e) {
			case "meta":
			case "title": return !0;
			case "style":
				if (typeof t.precedence != "string" || typeof t.href != "string" || t.href === "") break;
				return !0;
			case "link":
				if (typeof t.rel != "string" || typeof t.href != "string" || t.href === "" || t.onLoad || t.onError) break;
				switch (t.rel) {
					case "stylesheet": return e = t.disabled, typeof t.precedence == "string" && e == null;
					default: return !0;
				}
			case "script": if (t.async && typeof t.async != "function" && typeof t.async != "symbol" && !t.onLoad && !t.onError && t.src && typeof t.src == "string") return !0;
		}
		return !1;
	}
	function Jm(e, t) {
		return e === "img" && t.src != null && t.src !== "" && t.onLoad == null && t.loading !== "lazy";
	}
	function Ym(e) {
		return !(e.type === "stylesheet" && !(e.state.loading & 3));
	}
	function Xm(e) {
		return (e.width || 100) * (e.height || 100) * (typeof devicePixelRatio == "number" ? devicePixelRatio : 1) * .25;
	}
	function Zm(e, t) {
		typeof t.decode == "function" && (e.imgCount++, t.complete || (e.imgBytes += Xm(t), e.suspenseyImages.push(t)), e = rh.bind(e), t.decode().then(e, e));
	}
	function Qm(e, t, n, r) {
		if (n.type === "stylesheet" && (typeof r.media != "string" || !1 !== matchMedia(r.media).matches) && !(n.state.loading & 4)) {
			if (n.instance === null) {
				var i = Pm(r.href), a = t.querySelector(Fm(i));
				if (a) {
					t = a._p, typeof t == "object" && t && typeof t.then == "function" && (e.count++, e = nh.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, Nt(a);
					return;
				}
				a = t.ownerDocument || t, r = Im(r), (i = vm.get(i)) && Hm(r, i), a = a.createElement("link"), Nt(a);
				var o = a;
				o._p = new Promise(function(e, t) {
					o.onload = e, o.onerror = t;
				}), np(a, "link", r), n.instance = a;
			}
			e.stylesheets === null && (e.stylesheets = /* @__PURE__ */ new Map()), e.stylesheets.set(n, t), (t = n.state.preload) && !(n.state.loading & 3) && (e.count++, n = nh.bind(e), t.addEventListener("load", n), t.addEventListener("error", n));
		}
	}
	var $m = 0;
	function eh(e, t) {
		return e.stylesheets && e.count === 0 && ah(e, e.stylesheets), 0 < e.count || 0 < e.imgCount ? function(n) {
			var r = setTimeout(function() {
				if (e.stylesheets && ah(e, e.stylesheets), e.unsuspend) {
					var t = e.unsuspend;
					e.unsuspend = null, t();
				}
			}, 6e4 + t);
			0 < e.imgBytes && $m === 0 && ($m = 62500 * op());
			var i = setTimeout(function() {
				if (e.waitingForImages = !1, e.count === 0 && (e.stylesheets && ah(e, e.stylesheets), e.unsuspend)) {
					var t = e.unsuspend;
					e.unsuspend = null, t();
				}
			}, (e.imgBytes > $m ? 50 : 800) + t);
			return e.unsuspend = n, function() {
				e.unsuspend = null, clearTimeout(r), clearTimeout(i);
			};
		} : null;
	}
	function th(e) {
		if (e.count === 0 && (e.imgCount === 0 || !e.waitingForImages)) {
			if (e.stylesheets) ah(e, e.stylesheets);
			else if (e.unsuspend) {
				var t = e.unsuspend;
				e.unsuspend = null, t();
			}
		}
	}
	function nh() {
		this.count--, th(this);
	}
	function rh() {
		this.imgCount--, th(this);
	}
	var ih = null;
	function ah(e, t) {
		e.stylesheets = null, e.unsuspend !== null && (e.count++, ih = /* @__PURE__ */ new Map(), t.forEach(oh, e), ih = null, nh.call(e));
	}
	function oh(e, t) {
		if (!(t.state.loading & 4)) {
			var n = ih.get(e);
			if (n) var r = n.get(null);
			else {
				n = /* @__PURE__ */ new Map(), ih.set(e, n);
				for (var i = e.querySelectorAll("link[data-precedence],style[data-precedence]"), a = 0; a < i.length; a++) {
					var o = i[a];
					(o.nodeName === "LINK" || o.getAttribute("media") !== "not all") && (n.set(o.dataset.precedence, o), r = o);
				}
				r && n.set(null, r);
			}
			i = t.instance, o = i.getAttribute("data-precedence"), a = n.get(o) || r, a === r && n.set(null, i), n.set(o, i), this.count++, r = nh.bind(this), i.addEventListener("load", r), i.addEventListener("error", r), a ? a.parentNode.insertBefore(i, a.nextSibling) : (e = e.nodeType === 9 ? e.head : e, e.insertBefore(i, e.firstChild)), t.state.loading |= 4;
		}
	}
	var sh = {
		$$typeof: D,
		Provider: null,
		Consumer: null,
		_currentValue: ve,
		_currentValue2: ve,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = st(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = st(0), this.hiddenUpdates = st(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function lh(e, t, n, r, i, a, o, s, c, l, u, d) {
		return e = new ch(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = ki(3, null, null, t), e.current = a, a.stateNode = e, t = ka(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
			element: r,
			isDehydrated: n,
			cache: t
		}, fo(a), e;
	}
	function uh(e) {
		return e ? (e = Di, e) : Di;
	}
	function dh(e, t, n, r, i, a) {
		i = uh(i), r.context === null ? r.context = i : r.pendingContext = i, r = mo(t), r.payload = { element: n }, a = a === void 0 ? null : a, a !== null && (r.callback = a), n = ho(e, r, t), n !== null && (Pd(n, e, t), go(n, e, t));
	}
	function fh(e, t) {
		if (e = e.memoizedState, e !== null && e.dehydrated !== null) {
			var n = e.retryLane;
			e.retryLane = n !== 0 && n < t ? n : t;
		}
	}
	function ph(e, t) {
		fh(e, t), (e = e.alternate) && fh(e, t);
	}
	function mh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = wi(e, 67108864);
			t !== null && Pd(t, e, 67108864), ph(e, 67108864);
		}
	}
	function hh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = jd();
			t = pt(t);
			var n = wi(e, t);
			n !== null && Pd(n, e, t), ph(e, t);
		}
	}
	var gh = !0;
	function _h(e, t, n, r) {
		var i = j.T;
		j.T = null;
		var a = M.p;
		try {
			M.p = 2, yh(e, t, n, r);
		} finally {
			M.p = a, j.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = j.T;
		j.T = null;
		var a = M.p;
		try {
			M.p = 8, yh(e, t, n, r);
		} finally {
			M.p = a, j.T = i;
		}
	}
	function yh(e, t, n, r) {
		if (gh) {
			var i = bh(r);
			if (i === null) Kf(e, t, r, xh, n), Mh(e, r);
			else if (Ph(i, e, t, n, r)) r.stopPropagation();
			else if (Mh(e, r), t & 4 && -1 < jh.indexOf(e)) {
				for (; i !== null;) {
					var a = kt(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if (a = a.stateNode, a.current.memoizedState.isDehydrated) {
								var o = tt(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - Je(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Ef(a), !(q & 6) && (gd = ze() + 500, Df(0, !1));
								}
							}
							break;
						case 31:
						case 13: s = wi(a, 2), s !== null && Pd(s, a, 2), zd(), ph(a, 2);
					}
					if (a = bh(r), a === null && Kf(e, t, r, xh, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else Kf(e, t, r, null, n);
		}
	}
	function bh(e) {
		return e = _n(e), Sh(e);
	}
	var xh = null;
	function Sh(e) {
		if (xh = null, e = Dt(e), e !== null) {
			var t = s(e);
			if (t === null) e = null;
			else {
				var n = t.tag;
				if (n === 13) {
					if (e = c(t), e !== null) return e;
					e = null;
				} else if (n === 31) {
					if (e = l(t), e !== null) return e;
					e = null;
				} else if (n === 3) {
					if (t.stateNode.current.memoizedState.isDehydrated) return t.tag === 3 ? t.stateNode.containerInfo : null;
					e = null;
				} else t !== e && (e = null);
			}
		}
		return xh = e, null;
	}
	function Ch(e) {
		switch (e) {
			case "beforetoggle":
			case "cancel":
			case "click":
			case "close":
			case "contextmenu":
			case "copy":
			case "cut":
			case "auxclick":
			case "dblclick":
			case "dragend":
			case "dragstart":
			case "drop":
			case "focusin":
			case "focusout":
			case "input":
			case "invalid":
			case "keydown":
			case "keypress":
			case "keyup":
			case "mousedown":
			case "mouseup":
			case "paste":
			case "pause":
			case "play":
			case "pointercancel":
			case "pointerdown":
			case "pointerup":
			case "ratechange":
			case "reset":
			case "seeked":
			case "submit":
			case "toggle":
			case "touchcancel":
			case "touchend":
			case "touchstart":
			case "volumechange":
			case "change":
			case "selectionchange":
			case "textInput":
			case "compositionstart":
			case "compositionend":
			case "compositionupdate":
			case "beforeblur":
			case "afterblur":
			case "beforeinput":
			case "blur":
			case "fullscreenchange":
			case "fullscreenerror":
			case "focus":
			case "hashchange":
			case "popstate":
			case "select":
			case "selectstart": return 2;
			case "drag":
			case "dragenter":
			case "dragexit":
			case "dragleave":
			case "dragover":
			case "mousemove":
			case "mouseout":
			case "mouseover":
			case "pointermove":
			case "pointerout":
			case "pointerover":
			case "resize":
			case "scroll":
			case "touchmove":
			case "wheel":
			case "mouseenter":
			case "mouseleave":
			case "pointerenter":
			case "pointerleave": return 8;
			case "message": switch (Be()) {
				case Ve: return 2;
				case He: return 8;
				case Ue:
				case R: return 32;
				case z: return 268435456;
				default: return 32;
			}
			default: return 32;
		}
	}
	var wh = !1, Th = null, Eh = null, Dh = null, Oh = /* @__PURE__ */ new Map(), kh = /* @__PURE__ */ new Map(), Ah = [], jh = "mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset".split(" ");
	function Mh(e, t) {
		switch (e) {
			case "focusin":
			case "focusout":
				Th = null;
				break;
			case "dragenter":
			case "dragleave":
				Eh = null;
				break;
			case "mouseover":
			case "mouseout":
				Dh = null;
				break;
			case "pointerover":
			case "pointerout":
				Oh.delete(t.pointerId);
				break;
			case "gotpointercapture":
			case "lostpointercapture": kh.delete(t.pointerId);
		}
	}
	function Nh(e, t, n, r, i, a) {
		return e === null || e.nativeEvent !== a ? (e = {
			blockedOn: t,
			domEventName: n,
			eventSystemFlags: r,
			nativeEvent: a,
			targetContainers: [i]
		}, t !== null && (t = kt(t), t !== null && mh(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i), e);
	}
	function Ph(e, t, n, r, i) {
		switch (t) {
			case "focusin": return Th = Nh(Th, e, t, n, r, i), !0;
			case "dragenter": return Eh = Nh(Eh, e, t, n, r, i), !0;
			case "mouseover": return Dh = Nh(Dh, e, t, n, r, i), !0;
			case "pointerover":
				var a = i.pointerId;
				return Oh.set(a, Nh(Oh.get(a) || null, e, t, n, r, i)), !0;
			case "gotpointercapture": return a = i.pointerId, kh.set(a, Nh(kh.get(a) || null, e, t, n, r, i)), !0;
		}
		return !1;
	}
	function Fh(e) {
		var t = Dt(e.target);
		if (t !== null) {
			var n = s(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = c(n), t !== null) {
						e.blockedOn = t, gt(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = l(n), t !== null) {
						e.blockedOn = t, gt(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 3 && n.stateNode.current.memoizedState.isDehydrated) {
					e.blockedOn = n.tag === 3 ? n.stateNode.containerInfo : null;
					return;
				}
			}
		}
		e.blockedOn = null;
	}
	function Ih(e) {
		if (e.blockedOn !== null) return !1;
		for (var t = e.targetContainers; 0 < t.length;) {
			var n = bh(e.nativeEvent);
			if (n === null) {
				n = e.nativeEvent;
				var r = new n.constructor(n.type, n);
				gn = r, n.target.dispatchEvent(r), gn = null;
			} else return t = kt(n), t !== null && mh(t), e.blockedOn = n, !1;
			t.shift();
		}
		return !0;
	}
	function Lh(e, t, n) {
		Ih(e) && n.delete(t);
	}
	function Rh() {
		wh = !1, Th !== null && Ih(Th) && (Th = null), Eh !== null && Ih(Eh) && (Eh = null), Dh !== null && Ih(Dh) && (Dh = null), Oh.forEach(Lh), kh.forEach(Lh);
	}
	function zh(e, n) {
		e.blockedOn === n && (e.blockedOn = null, wh || (wh = !0, t.unstable_scheduleCallback(t.unstable_NormalPriority, Rh)));
	}
	var Bh = null;
	function Vh(e) {
		Bh !== e && (Bh = e, t.unstable_scheduleCallback(t.unstable_NormalPriority, function() {
			Bh === e && (Bh = null);
			for (var t = 0; t < e.length; t += 3) {
				var n = e[t], r = e[t + 1], i = e[t + 2];
				if (typeof r != "function") {
					if (Sh(r || n) === null) continue;
					break;
				}
				var a = kt(n);
				a !== null && (e.splice(t, 3), t -= 3, Qs(a, {
					pending: !0,
					data: i,
					method: n.method,
					action: r
				}, r, i));
			}
		}));
	}
	function Hh(e) {
		function t(t) {
			return zh(t, e);
		}
		Th !== null && zh(Th, e), Eh !== null && zh(Eh, e), Dh !== null && zh(Dh, e), Oh.forEach(t), kh.forEach(t);
		for (var n = 0; n < Ah.length; n++) {
			var r = Ah[n];
			r.blockedOn === e && (r.blockedOn = null);
		}
		for (; 0 < Ah.length && (n = Ah[0], n.blockedOn === null);) Fh(n), n.blockedOn === null && Ah.shift();
		if (n = (e.ownerDocument || e).$$reactFormReplay, n != null) for (r = 0; r < n.length; r += 3) {
			var i = n[r], a = n[r + 1], o = i[vt] || null;
			if (typeof a == "function") o || Vh(n);
			else if (o) {
				var s = null;
				if (a && a.hasAttribute("formAction")) {
					if (i = a, o = a[vt] || null) s = o.formAction;
					else if (Sh(i) !== null) continue;
				} else s = o.action;
				typeof s == "function" ? n[r + 1] = s : (n.splice(r, 3), r -= 3), Vh(n);
			}
		}
	}
	function Uh() {
		function e(e) {
			e.canIntercept && e.info === "react-transition" && e.intercept({
				handler: function() {
					return new Promise(function(e) {
						return i = e;
					});
				},
				focusReset: "manual",
				scroll: "manual"
			});
		}
		function t() {
			i !== null && (i(), i = null), r || setTimeout(n, 20);
		}
		function n() {
			if (!r && !navigation.transition) {
				var e = navigation.currentEntry;
				e && e.url != null && navigation.navigate(e.url, {
					state: e.getState(),
					info: "react-transition",
					history: "replace"
				});
			}
		}
		if (typeof navigation == "object") {
			var r = !1, i = null;
			return navigation.addEventListener("navigate", e), navigation.addEventListener("navigatesuccess", t), navigation.addEventListener("navigateerror", t), setTimeout(n, 100), function() {
				r = !0, navigation.removeEventListener("navigate", e), navigation.removeEventListener("navigatesuccess", t), navigation.removeEventListener("navigateerror", t), i !== null && (i(), i = null);
			};
		}
	}
	function Wh(e) {
		this._internalRoot = e;
	}
	Gh.prototype.render = Wh.prototype.render = function(e) {
		var t = this._internalRoot;
		if (t === null) throw Error(a(409));
		var n = t.current;
		dh(n, jd(), e, t, null, null);
	}, Gh.prototype.unmount = Wh.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			dh(e.current, 2, null, e, null, null), zd(), t[yt] = null;
		}
	};
	function Gh(e) {
		this._internalRoot = e;
	}
	Gh.prototype.unstable_scheduleHydration = function(e) {
		if (e) {
			var t = ht();
			e = {
				blockedOn: null,
				target: e,
				priority: t
			};
			for (var n = 0; n < Ah.length && t !== 0 && t < Ah[n].priority; n++);
			Ah.splice(n, 0, e), n === 0 && Fh(e);
		}
	};
	var Kh = r.version;
	if (Kh !== "19.3.1") throw Error(a(527, Kh, "19.3.1"));
	M.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(a(188)) : (e = Object.keys(e).join(","), Error(a(268, e)));
		return e = d(t), e = e === null ? null : f(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: j,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			Ke = Jh.inject(qh), B = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!o(e)) throw Error(a(299));
		var n = !1, r = "", i = xc, s = Sc, c = Cc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (i = t.onUncaughtError), t.onCaughtError !== void 0 && (s = t.onCaughtError), t.onRecoverableError !== void 0 && (c = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, i, s, c, Uh), e[yt] = t.current, Wf(e), new Wh(t);
	};
})), Mt = (/* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = jt();
})))();
function Nt({ createElement: e, createRoot: t, flushSync: n } = {}) {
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
var Pt = Nt({
	createElement: r.createElement,
	createRoot: Mt.createRoot
});
// frontend/apps/Intracom/ui/mount.js
function Ft(e, { module: t, mode: n = "demo", props: r = {} } = {}) {
	return Pt(e, Et, {
		module: t,
		mode: n,
		props: r
	});
}
export { Ft as mountIntracomReactHost };
