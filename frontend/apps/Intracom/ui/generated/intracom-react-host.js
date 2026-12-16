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
	function ue(e) {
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
	function de(e) {
		var t = S.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else ue(de.bind(null, e));
	}
	var fe = {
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
	e.Activity = f, e.Children = fe, e.Component = y, e.Fragment = r, e.Profiler = a, e.PureComponent = x, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = S, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return S.H.useMemoCache(e);
		}
	}, e.addTransitionType = de, e.cache = function(e) {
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
	}, e.startTransition = ue, e.unstable_useCacheRefresh = function() {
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
}, D = (e) => w.find((t) => t.id === e), oe = (e) => !e || /^\d{4}-\d{2}-\d{2}$/.test(e) && !Number.isNaN(Date.parse(e)) && new Date(e).toISOString().slice(0, 10) === e, se = (e) => new Date(e).toISOString(), ce = (e) => e.department !== ie, le = (e, t) => ce(e) === ce(t), ue = (e, t, n, r, i = "") => ({
	id: e.id + ":" + (e.history.length + 1),
	kind: t,
	actor: n,
	at: r,
	detail: i
});
function de(e, t, n, r, i, a = {}) {
	return {
		...e,
		...a,
		readBy: [n],
		lastActivity: r,
		history: [...e.history, ue(e, t, n, r, i)]
	};
}
function fe(e, { id: t, actor: n, now: r = /* @__PURE__ */ new Date() } = {}) {
	let i = se(r);
	return E(t && D(n), "Select a synthetic author."), E(C.includes(e.department), "Choose an owning workspace."), E(ee.includes(e.type), "Choose a thread type."), E(T(e.title) && T(e.body), "Title and description are required."), E(te.includes(e.priority || "Normal"), "Choose a priority."), E(!e.owner || D(e.owner), "Choose a synthetic owner."), E(oe(e.targetDate), "Enter a valid target date."), de({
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
function pe(e, t, n, r = /* @__PURE__ */ new Date()) {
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
	return de(e, "Reply", n, i, a.id, { replies: [...e.replies, a] });
}
function me(e, t, { actor: n, now: r = /* @__PURE__ */ new Date(), threads: i = [] } = {}) {
	E(D(n), "Select a synthetic actor.");
	let a = se(r);
	if (t.action === "pin") return de(e, e.pinned ? "Unpinned" : "Pinned", n, a, "Demo workspace pin changed.", { pinned: !e.pinned });
	if (t.action === "request-reopen") return E(e.status === "Closed" && T(t.reason), "A closed thread and reopening reason are required."), de(e, "Reopening requested", n, a, T(t.reason));
	if (t.action === "reopen") return E(e.status === "Closed", "Only closed threads can reopen."), E(T(t.reason), "A reopening reason is required."), E(!t.owner || D(t.owner), "Choose a synthetic owner."), E(oe(t.targetDate), "Enter a valid target date."), de(e, "Reopened", n, a, T(t.reason), {
		status: "Open",
		owner: t.owner ?? e.owner,
		targetDate: t.targetDate ?? e.targetDate,
		waitingOn: "",
		waitingFor: "",
		waitingSince: ""
	});
	if (E(e.status !== "Closed", "Closed threads are read-only."), t.action === "request-close") return E(S.includes(t.outcome) && T(t.summary), "Choose a proposed outcome and summary."), de(e, "Closure requested", n, a, t.outcome + ": " + T(t.summary));
	if (t.action === "edit") return E(T(t.body), "Description is required."), de(e, "Edited", n, a, "Description revised.", {
		body: T(t.body),
		revisions: [...e.revisions, {
			body: e.body,
			actor: n,
			at: a
		}]
	});
	if (t.action === "hide-reply") return E(T(t.reason) && e.replies.some((e) => e.id === t.reply && !e.hidden), "Choose a visible reply and enter a moderation reason."), de(e, "Reply hidden", n, a, T(t.reason), { replies: e.replies.map((e) => e.id === t.reply ? {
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
		return de(e, "Closed", n, a, s.summary, {
			status: "Closed",
			resolutions: [...e.resolutions, s]
		});
	}
	if (t.action === "transfer") return E(C.includes(t.department) && le(e, { department: t.department }), "Choose a destination in the same demo audience."), E(!t.owner || D(t.owner)?.department === t.department, "Choose a destination owner or leave unassigned."), de(e, "Transferred", n, a, e.department + " → " + t.department, {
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
	return E(o !== "Waiting for Input" || l && u, "Waiting for Input requires a person/team and input description."), de(e, "Updated", n, a, o, {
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
function he(e, t = {}) {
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
function ge(e, t = /* @__PURE__ */ new Date()) {
	return {
		asOf: se(t),
		rows: structuredClone(e.filter(ce))
	};
}
function _e(e, { department: t = "", owner: n = "" } = {}) {
	let r = e.rows.filter((e) => (!t || e.department === t) && (!n || e.owner === n)), i = ae(e.asOf), a = (e) => e.targetDate ? e.targetDate < i ? 2 : +(e.targetDate === i) : 0, o = (e) => e.resolutions.at(-1)?.at || e.lastActivity;
	function s(e, t, n) {
		return e === "Closed" ? o(n).localeCompare(o(t)) || t.id.localeCompare(n.id) : e === "Open" ? Number(n.priority === "High") - Number(t.priority === "High") || Number(!n.owner) - Number(!t.owner) || n.createdAt.localeCompare(t.createdAt) || t.id.localeCompare(n.id) : e === "Waiting for Input" ? t.waitingSince.localeCompare(n.waitingSince) || t.id.localeCompare(n.id) : a(n) - a(t) || n.lastActivity.localeCompare(t.lastActivity) || t.id.localeCompare(n.id);
	}
	return Object.fromEntries(ne.map((e) => [e, r.filter((t) => t.status === e).sort((t, n) => s(e, t, n))]));
}
function ve(e, { start: t = "", end: n = "", department: r = "", company: i = "", office: a = "" } = {}) {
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
function ye(e, t, { finalizedThreadIds: n = [] } = {}) {
	let r = t + "-01", i = /* @__PURE__ */ new Date(r + "T00:00:00Z");
	i.setUTCMonth(i.getUTCMonth() + 1), i.setUTCDate(0);
	let a = i.toISOString().slice(0, 10), o = ve(e, {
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
var be = "demo-2";
function O(e = /* @__PURE__ */ new Date()) {
	let t = ae(e), n = /* @__PURE__ */ new Date(t + "T00:00:00+08:00"), r = (e, r, i, a, o, s, c = "", l = "Normal") => fe({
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
	}), i = (e, t) => me(e, t, {
		actor: be,
		now: n
	}), a = (e, t) => {
		let a = r(e, C[2], "Issue", t, "Synthetic demonstration only.", be, be);
		for (let e = 1; e <= 3; e++) a = pe(a, { body: "Demo progress update " + e }, be, n);
		return i(a, {
			action: "close",
			outcome: "Resolved",
			summary: "Sample outcome recorded.",
			credited: be
		});
	};
	return [
		r("0001", C[1], "Issue", "Site survey information missing", "Sample request for site photos.", "demo-1", "", "High"),
		i(r("0002", C[2], "Issue", "Prepare installation plan", "Synthetic installation discussion.", "demo-1", be), {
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
function k(e, t, n, { previous: r = null, preferences: i = {} } = {}) {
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
var xe = new Set(w.map((e) => e.id));
function Se(e) {
	return typeof e == "object" && !!e && !Array.isArray(e);
}
function Ce(e, t = "") {
	return typeof e == "string" ? e : t;
}
function we(e) {
	return Array.isArray(e) ? e.filter((e) => typeof e == "string") : [];
}
function A(e) {
	return we(e).filter((e) => xe.has(e));
}
function j(e) {
	return typeof e == "string" && Number.isFinite(Date.parse(e));
}
function M(e) {
	return e === "" || typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) && Number.isFinite(Date.parse(e + "T00:00:00Z"));
}
function Te(e, t, n) {
	return !Se(e) || typeof e.body != "string" ? null : {
		...e,
		actor: xe.has(e.actor) ? e.actor : t,
		at: j(e.at) ? e.at : n
	};
}
function Ee(e, t, n, r) {
	return !Se(e) || typeof e.id != "string" || typeof e.body != "string" ? null : {
		...e,
		author: xe.has(e.author) ? e.author : t,
		quote: Ce(e.quote),
		at: j(e.at) ? e.at : r,
		hidden: e.hidden === !0,
		attachment: Ce(e.attachment),
		mentions: A(e.mentions),
		publicationDepartment: C.includes(e.publicationDepartment) ? e.publicationDepartment : n
	};
}
function De(e, t, n, r, i) {
	return Se(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":legacy:" + (i + 1),
		kind: Ce(e.kind, "Updated"),
		actor: xe.has(e.actor) ? e.actor : t,
		at: j(e.at) ? e.at : n,
		detail: Ce(e.detail)
	} : null;
}
function Oe(e, t, n, r, i) {
	return Se(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":resolution:" + (i + 1),
		outcome: S.includes(e.outcome) ? e.outcome : "Discussion Completed",
		summary: Ce(e.summary),
		duplicate: Ce(e.duplicate),
		credited: xe.has(e.credited) ? e.credited : "",
		overrideReason: Ce(e.overrideReason),
		closer: xe.has(e.closer) ? e.closer : t,
		at: j(e.at) ? e.at : n
	} : null;
}
function ke(e, t) {
	if (!Se(e)) return null;
	let n = C.includes(e.department) ? e.department : null, r = xe.has(e.author) ? e.author : null;
	if (typeof e.id != "string" || !e.id || typeof e.reference != "string" || !e.reference || !n || !ee.includes(e.type) || !r || typeof e.title != "string" || !e.title.trim() || typeof e.body != "string" || !e.body.trim()) return null;
	let i = j(e.createdAt) ? e.createdAt : t, a = j(e.lastActivity) ? e.lastActivity : i, o = xe.has(e.owner) ? e.owner : "";
	return {
		...e,
		publicationDepartment: C.includes(e.publicationDepartment) ? e.publicationDepartment : n,
		priority: te.includes(e.priority) ? e.priority : "Normal",
		tags: we(e.tags),
		related: Ce(e.related),
		attachment: Ce(e.attachment),
		mentions: A(e.mentions),
		revisions: Array.isArray(e.revisions) ? e.revisions.map((e) => Te(e, r, a)).filter(Boolean) : [],
		status: ne.includes(e.status) ? e.status : "Open",
		author: r,
		owner: o,
		targetDate: M(e.targetDate) ? e.targetDate : "",
		nextAction: Ce(e.nextAction),
		waitingOn: Ce(e.waitingOn),
		waitingFor: Ce(e.waitingFor),
		waitingSince: j(e.waitingSince) ? e.waitingSince : "",
		createdAt: i,
		lastActivity: a,
		replies: Array.isArray(e.replies) ? e.replies.map((e) => Ee(e, r, n, a)).filter(Boolean) : [],
		history: Array.isArray(e.history) ? e.history.map((t, n) => De(t, r, a, e.id, n)).filter(Boolean) : [],
		resolutions: Array.isArray(e.resolutions) ? e.resolutions.map((t, n) => Oe(t, r, a, e.id, n)).filter(Boolean) : [],
		followers: A(e.followers).length ? A(e.followers) : [...new Set([r, o].filter(Boolean))],
		muted: A(e.muted),
		readBy: A(e.readBy),
		pinned: e.pinned === !0
	};
}
function Ae(e, t = /* @__PURE__ */ new Date()) {
	if (!Se(e) || e.version !== 1 || !Array.isArray(e.threads) || !Array.isArray(e.notifications)) return null;
	let n = t.toISOString(), r = e.threads.map((e) => ke(e, n)).filter(Boolean);
	if (e.threads.length > 0 && r.length === 0) return null;
	let i = e.notifications.filter(Se), a = r.reduce((e, t) => {
		let n = Number.parseInt(t.id, 10);
		return Number.isSafeInteger(n) ? Math.max(e, n) : e;
	}, 0), o = Number.isSafeInteger(e.nextId) && e.nextId >= 7 ? e.nextId : 7;
	return {
		...e,
		version: 1,
		threads: r,
		notifications: i,
		nextId: Math.max(o, a + 1, 7),
		drafts: Se(e.drafts) ? e.drafts : {},
		preferences: Se(e.preferences) ? e.preferences : {}
	};
}
function je(e, t) {
	let n = t ? "intracom-demo:v1:" + t : "";
	return {
		load() {
			if (!n) return null;
			try {
				return Ae(JSON.parse(e.getItem(n)));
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
function Me(e, t) {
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
function Ne(e, t = /* @__PURE__ */ new Date()) {
	return e.status !== "Waiting for Input" || !e.waitingSince ? 0 : Math.max(0, Math.round((Date.parse(ae(t)) - Date.parse(ae(e.waitingSince))) / 864e5));
}
function Pe(e, t = /* @__PURE__ */ new Date()) {
	if (e.status === "Closed" || !e.targetDate) return "";
	let n = ae(t);
	return e.targetDate < n ? "Overdue" : e.targetDate === n ? "Due today" : "";
}
function Fe(e, t) {
	if (!t.start || !t.end || t.start > t.end) return [];
	let n = /* @__PURE__ */ new Date(t.start + "T00:00:00Z");
	if (!Number.isFinite(n.getTime()) || !Number.isFinite(Date.parse(t.end))) return [];
	n.setUTCDate(n.getUTCDate() - (n.getUTCDay() + 6) % 7);
	let r = [];
	for (; n.toISOString().slice(0, 10) <= t.end;) {
		let i = n.toISOString().slice(0, 10);
		n.setUTCDate(n.getUTCDate() + 6);
		let a = n.toISOString().slice(0, 10), o = ve(e, {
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
function Ie(e) {
	return {
		pinned: e.filter((e) => e.pinned),
		active: e.filter((e) => !e.pinned && e.status !== "Closed"),
		closed: e.filter((e) => !e.pinned && e.status === "Closed")
	};
}
// frontend/apps/Intracom/ui/DemoPortal.js
var Le = [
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
], Re = {
	feed: "Follow discussions, find open work and keep cross-team actions moving.",
	toolbox: "Review the daily workload and agree on the next actions.",
	departments: "Browse pinned, active and closed discussions by workspace.",
	new: "Start a discussion and make the requested outcome clear.",
	notifications: "Review mentions, assignments and discussion activity.",
	reports: "Understand participation across group-visible workspaces.",
	admin: "Review the prototype directory and workspace configuration.",
	detail: "Read the discussion, review its history and update the next action."
};
function ze(e) {
	let t = ae(), n = /* @__PURE__ */ new Date(t + "T00:00:00Z");
	return n.setUTCDate(n.getUTCDate() - e + 1), {
		start: n.toISOString().slice(0, 10),
		end: t
	};
}
function N(e) {
	return w.find((t) => t.id === e)?.name || "Unassigned";
}
function Be(e) {
	return e ? ae(e) : "—";
}
function Ve(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function He(e, t) {
	return (0, r.createElement)("span", { className: "ic-card-heading" }, (0, r.createElement)(l, {
		name: e,
		size: 17
	}), (0, r.createElement)("span", null, t));
}
function P(e) {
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
function Ue(e, t) {
	let n = e.revisions.findIndex((e) => e.actor === t.actor && e.at === t.at);
	return e.revisions[n + 1]?.body || e.body;
}
function We(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function Ge({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = We(n[2]);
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
function F({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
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
function Ke({ id: e, name: t, label: n, value: i = "", required: a = !1, hint: o = "", rows: s = 4, placeholder: c = "", onChange: l }) {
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
function I({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", hint: s = "", onChange: c }) {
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
function qe({ children: e, className: t = "" }) {
	return (0, r.createElement)("div", { className: ["ic-field-grid", t].filter(Boolean).join(" ") }, e);
}
function Je({ formKey: e, title: t, description: n, submitLabel: i, submitIcon: a = "", onSubmit: o, error: s, children: c, actions: d, className: f = "", onChange: p }) {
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
function Ye({ tags: e = [] }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-tag-list" }, e.map((e) => (0, r.createElement)(d, {
		key: e,
		tone: "neutral"
	}, e))) : null;
}
function Xe({ thread: e, actor: t, query: n = "", onOpen: i, asOf: a = /* @__PURE__ */ new Date() }) {
	let o = Pe(e, a), s = Me(e, n), c = N(e.owner);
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
	}, (0, r.createElement)("strong", null, t.label + ": "), t.excerpt))) : null, (0, r.createElement)(Ye, { tags: e.tags })), (0, r.createElement)("div", { className: "ic-thread-card__side" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, c)), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Be(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", { className: o ? "ic-due-label" : "" }, (e.targetDate || "—") + (o ? " · " + o : ""))), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, "Next: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + (e.waitingOn || "—") + " · " + (e.waitingFor || "Input needed") + " · " + Ne(e, a) + " day(s)") : null, e.status === "Closed" && e.resolutions.at(-1) ? (0, r.createElement)("p", { className: "ic-thread-card__resolution" }, e.resolutions.at(-1).outcome + " · " + e.resolutions.at(-1).summary) : null));
}
function Ze({ threads: e, actor: t, query: n, onOpen: i, asOf: a }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, r.createElement)(Xe, {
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
function Qe({ label: e, value: t, tone: n = "neutral", onClick: i }) {
	return (0, r.createElement)("button", {
		type: "button",
		className: "ic-metric-card",
		"aria-label": e + " · " + String(t),
		onClick: i
	}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, String(t)), (0, r.createElement)(d, { tone: n }, "View list"));
}
function $e({ columns: e, rows: t, emptyLabel: n = "No activity in this period." }) {
	return t.length ? (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", {
		key: e.key,
		scope: "col"
	}, e.label)))), (0, r.createElement)("tbody", null, t.map((t) => (0, r.createElement)("tr", { key: t.id || t.week || t.name }, e.map((e) => (0, r.createElement)("td", { key: e.key }, e.render ? e.render(t) : t[e.key]))))))) : (0, r.createElement)("p", { className: "ic-muted-copy" }, n);
}
function et({ accountId: e = "" }) {
	let [t] = (0, r.useState)(() => {
		let t;
		try {
			t = globalThis.localStorage;
		} catch {
			t = null;
		}
		let n = je(t, e), r = n.load(), i = r?.threads || O();
		return {
			storage: n,
			saved: r,
			threads: i,
			snapshot: ge(i)
		};
	}), [n, i] = (0, r.useState)(t.threads), [a, o] = (0, r.useState)(t.saved?.notifications || []), [s, c] = (0, r.useState)(t.saved?.nextId || 7), [f, p] = (0, r.useState)(t.saved?.drafts || {}), [y, b] = (0, r.useState)(t.saved?.preferences || {}), [x, re] = (0, r.useState)(be), [T, E] = (0, r.useState)("feed"), [D, oe] = (0, r.useState)("All Departments"), [se, ce] = (0, r.useState)(""), [le, ue] = (0, r.useState)(""), [de, xe] = (0, r.useState)(""), [Se, Ce] = (0, r.useState)({ sort: "latest" }), [we, A] = (0, r.useState)(t.saved?.drafts?.["demo-2"] || {}), [j, M] = (0, r.useState)(""), [Te, Ee] = (0, r.useState)(""), [De, Oe] = (0, r.useState)({}), [ke, Ae] = (0, r.useState)("Open"), [Me, Ne] = (0, r.useState)(!1), [Pe, We] = (0, r.useState)(!1), [Xe, et] = (0, r.useState)(() => ze(30)), [tt, L] = (0, r.useState)("Participation"), [nt, rt] = (0, r.useState)(ae().slice(0, 7)), [it, at] = (0, r.useState)(!1), [ot, st] = (0, r.useState)({}), [ct, R] = (0, r.useState)({}), [z, B] = (0, r.useState)("");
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
		if (T !== "detail" || !de) return;
		let e = Array.from(document.querySelectorAll("[data-ic-target]")).find((e) => e.dataset.icTarget === de);
		e && (e.focus(), e.scrollIntoView({ block: "nearest" })), xe("");
	}, [
		T,
		se,
		de
	]);
	let V = w.find((e) => e.id === x) || w[0], lt = n.find((e) => e.id === se), ut = a.filter((e) => e.recipient === x), dt = ut.filter((e) => !e.read).length, ft = (0, r.useMemo)(() => he(n.filter((e) => D === "My Department" ? e.department === V.department : D === "Assigned to Me" ? e.owner === x : D === "Following" ? e.followers.includes(x) : D === "Closed" ? e.status === "Closed" : e.department !== ie), Se), [
		n,
		D,
		V.department,
		x,
		Se
	]), pt = (0, r.useMemo)(() => ve(n, Xe), [n, Xe]), mt = (0, r.useMemo)(() => ye(n, nt), [n, nt]), ht = Le.find((e) => e.id === T) || Le[0];
	function gt(e, t = "") {
		let r = n.find((t) => t.id === e);
		r && (ce(e), ue(r.department), i((t) => t.map((t) => t.id === e ? {
			...t,
			readBy: [.../* @__PURE__ */ new Set([...t.readBy || [], x])]
		} : t)), xe(t), B(""), E("detail"), We(!1));
	}
	function _t(e, t, n = null) {
		let r = e.history.at(-1)?.kind || t, i = k(e, r, x, {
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
		e === "new" && T !== "new" && A(f[x] || we), E(e), We(!1), st({});
	}
	function bt(e, r = "") {
		if (e === "page") yt(r);
		else if (e === "feed") oe(r), Ce({ sort: "latest" }), E("feed");
		else if (e === "thread") gt(r);
		else if (e === "target") {
			let [e, t] = JSON.parse(r);
			gt(e, t);
		} else if (e === "pin" && lt) vt(me(lt, { action: "pin" }, {
			actor: x,
			threads: n
		}), "pin");
		else if (e === "department") Ee(r), E("departments");
		else if (e === "department-new") {
			let e = {
				...we,
				department: r
			};
			A(e), p((t) => ({
				...t,
				[x]: e
			})), E("new");
		} else if (e === "queue") Ae(r);
		else if (e === "live") Ne((e) => !e);
		else if (e === "meeting") We((e) => !e);
		else if (e === "report-tab") L(r);
		else if (e === "report-all") at((e) => !e);
		else if (e === "draft") {
			let e = t.storage.save({
				threads: n,
				notifications: a,
				nextId: s,
				drafts: f,
				preferences: y
			});
			M(e ? "Draft saved in this browser." : "Draft retained in this demo session.");
		} else if (e === "range") et((e) => ({
			...e,
			...ze(Number(r))
		}));
		else if (e === "notice") {
			let e = ut.find((e) => String(e.id) === r);
			e && (o((t) => t.map((t) => t.id === e.id ? {
				...t,
				read: !0
			} : t)), gt(e.thread, e.target));
		} else if (e === "read-all") o((e) => e.map((e) => e.recipient === x ? {
			...e,
			read: !0
		} : e));
		else if ((e === "follow" || e === "mute") && lt) {
			let t = e === "follow" ? "followers" : "muted";
			i((e) => e.map((e) => {
				if (e.id !== lt.id) return e;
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
		A(t), p((e) => ({
			...e,
			[x]: t
		}));
	}
	function St(e, t, n, r) {
		let i = t + ":" + e;
		R((e) => ({
			...e,
			[i]: {
				...e[i] || {},
				[n]: r
			}
		})), B("");
	}
	function Ct(e) {
		let t = e.target.value;
		re(t), A(f[t] || {}), M(""), E("feed"), Ce({ sort: "latest" }), st({});
	}
	function wt(e, t) {
		t.preventDefault();
		let r = Object.fromEntries(new FormData(t.currentTarget).entries());
		st((t) => ({
			...t,
			[e]: ""
		}));
		try {
			if (e === "filter") Ce(r);
			else if (e === "toolbox") Oe(r);
			else if (e === "report") {
				if (r.start && r.end && r.start > r.end) throw Error("Start must be on or before end.");
				et(r);
			} else if (e === "month") {
				if (!/^\d{4}-\d{2}$/.test(r.month)) throw Error("Choose a month.");
				rt(r.month);
			} else if (e === "preferences") b((e) => ({
				...e,
				[x]: {
					mute: !!r.mute,
					digest: !!r.digest
				}
			}));
			else if (e === "create") {
				if (A(r), p((e) => ({
					...e,
					[x]: r
				})), r.related && !n.some((e) => e.id === r.related && e.department === "HR & Administration" == (r.department === "HR & Administration"))) throw Error("Choose a related thread in the same demo audience.");
				let e = fe(r, {
					id: String(s).padStart(4, "0"),
					actor: x
				});
				c((e) => e + 1), i((t) => [...t, e]), _t(e, "Published"), A({}), p((e) => {
					let t = { ...e };
					return delete t[x], t;
				}), M(""), ce(e.id), E("detail");
			} else if (e === "reply") {
				if (!lt) throw Error("Open a discussion before posting a reply.");
				vt(pe(lt, r, x), "Reply"), R((e) => {
					let t = { ...e };
					return delete t[x + ":" + lt.id], t;
				}), B("Reply posted in this synthetic demo session.");
			} else {
				if (!lt) throw Error("Open a discussion before updating it.");
				vt(me(lt, {
					...r,
					action: e
				}, {
					actor: x,
					threads: n
				}), e);
			}
			st((t) => ({
				...t,
				[e]: ""
			}));
		} catch (t) {
			st((n) => ({
				...n,
				[e]: t?.message || "The action could not be completed."
			}));
		}
	}
	function Tt(e, t = "", n = /* @__PURE__ */ new Date()) {
		return (0, r.createElement)(Ze, {
			threads: e,
			actor: x,
			query: t,
			onOpen: gt,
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
			count: ft.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: Re.feed,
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
		}), (0, r.createElement)("div", { className: "ic-metric-row" }, t.map((e) => (0, r.createElement)(Qe, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => Ce((t) => ({
				...t,
				status: t.status === e.status ? "" : e.status
			}))
		}))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)("form", {
			key: D + ":" + JSON.stringify(Se),
			className: "ic-form",
			"data-ic-form": "filter",
			onSubmit: (e) => wt("filter", e)
		}, (0, r.createElement)(qe, null, (0, r.createElement)(F, {
			id: "ic-filter-query",
			name: "query",
			label: "Search",
			value: Se.query,
			placeholder: "Search discussions…"
		}), (0, r.createElement)(I, {
			id: "ic-filter-department",
			name: "department",
			label: "Department",
			options: C.filter((e) => e !== ie),
			value: Se.department,
			emptyLabel: "All departments"
		}), (0, r.createElement)(I, {
			id: "ic-filter-type",
			name: "type",
			label: "Type",
			options: ee,
			value: Se.type,
			emptyLabel: "All types"
		}), (0, r.createElement)(I, {
			id: "ic-filter-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: Se.priority,
			emptyLabel: "All priorities"
		}), (0, r.createElement)(I, {
			id: "ic-filter-status",
			name: "status",
			label: "Status",
			options: ne,
			value: Se.status,
			emptyLabel: "All statuses"
		}), (0, r.createElement)(I, {
			id: "ic-filter-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: Se.owner,
			emptyLabel: "All owners"
		}), (0, r.createElement)(F, {
			id: "ic-filter-start",
			name: "start",
			label: "From",
			type: "date",
			value: Se.start
		}), (0, r.createElement)(F, {
			id: "ic-filter-end",
			name: "end",
			label: "To",
			type: "date",
			value: Se.end
		}), (0, r.createElement)(I, {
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
			value: Se.sort || "latest"
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			type: "submit",
			variant: "primary"
		}, "Apply filters"), (0, r.createElement)(u, {
			type: "button",
			variant: "ghost",
			onClick: () => Ce({ sort: "latest" })
		}, "Clear")))), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, "Discussions"), (0, r.createElement)("span", { className: "ic-muted-copy" }, ft.length + " result(s)")), Tt(ft, Se.query));
	}
	function H() {
		let e = we.department || V.department, t = n.filter((t) => t.department === ie == (e === ie)).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), i = e === "HR & Administration" ? "Restricted to authorized HR and IT staff (simulated audience only)." : "Visible to all APSGroup users (simulated audience only).";
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / COMPOSE",
			title: "New Thread",
			description: Re.new
		}), (0, r.createElement)(Je, {
			formKey: "create",
			title: "Thread details",
			description: "Drafts and published records in this screen use synthetic demo data only.",
			submitLabel: "Publish thread",
			onSubmit: (e) => wt("create", e),
			onChange: xt,
			error: ot.create
		}, (0, r.createElement)(qe, null, (0, r.createElement)(I, {
			id: "ic-create-type",
			name: "type",
			label: "Type",
			options: ee,
			value: we.type || "Topic"
		}), (0, r.createElement)(I, {
			id: "ic-create-department",
			name: "department",
			label: "Owning workspace",
			options: C,
			value: we.department || V.department
		}), (0, r.createElement)(I, {
			id: "ic-create-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: we.priority || "Normal"
		}), (0, r.createElement)(I, {
			id: "ic-create-owner",
			name: "owner",
			label: "Owner (optional)",
			options: w,
			value: we.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(F, {
			id: "ic-create-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: we.targetDate
		})), (0, r.createElement)(F, {
			id: "ic-create-title",
			name: "title",
			label: "Title",
			value: we.title,
			required: !0
		}), (0, r.createElement)(Ke, {
			id: "ic-create-body",
			name: "body",
			label: "Description",
			value: we.body,
			required: !0,
			hint: "For issues, describe what happened, the affected team or site, the impact and the requested action."
		}), (0, r.createElement)(qe, null, (0, r.createElement)(F, {
			id: "ic-create-tags",
			name: "tags",
			label: "Tags",
			value: we.tags,
			placeholder: "Comma-separated tags"
		}), (0, r.createElement)(F, {
			id: "ic-create-next-action",
			name: "nextAction",
			label: "Next action",
			value: we.nextAction
		}), (0, r.createElement)(I, {
			id: "ic-create-mentions",
			name: "mentions",
			label: "Mention demo participant",
			options: w,
			value: we.mentions,
			emptyLabel: "No mention"
		}), (0, r.createElement)(I, {
			id: "ic-create-related",
			name: "related",
			label: "Related thread",
			options: t,
			value: we.related,
			emptyLabel: "No related thread"
		}), (0, r.createElement)(F, {
			id: "ic-create-attachment",
			name: "attachment",
			label: "Attachment name",
			value: we.attachment,
			hint: "Prototype only; this field does not upload a file."
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, { onClick: () => bt("draft") }, "Save draft")), (0, r.createElement)("p", {
			className: "ic-audience-note",
			role: "status"
		}, i), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Formatting supported in the prototype: **bold**, *italic* and [label](https://example.com)."), j ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, j) : null));
	}
	function Dt() {
		if (!lt) return (0, r.createElement)(v, {
			title: "Discussion unavailable",
			description: "The selected discussion may have been removed from this demo session.",
			action: (0, r.createElement)(u, { onClick: () => yt("feed") }, "Back to feed")
		});
		let e = lt, t = e.status === "Closed", i = e.resolutions.at(-1), a = x + ":" + e.id, o = ct[a] || {}, s = [...e.history].sort((e, t) => e.at.localeCompare(t.at)), c = n.filter((t) => t.id !== e.id && t.department === "HR & Administration" == (e.department === "HR & Administration")).map((e) => ({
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
			description: Re.detail,
			actions: f
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority"), (0, r.createElement)(d, { tone: "neutral" }, e.type), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "users",
			size: 14
		}), "Author: " + N(e.author) + " · Owner: " + N(e.owner)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "calendar-days",
			size: 14
		}), "Due: " + (e.targetDate || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + e.department + " · " + e.type + " · " + e.priority + " · " + e.status), (0, r.createElement)("div", {
			key: e.id + ":" + e.lastActivity,
			className: "ic-detail-layout"
		}, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: He("file-plus", "Thread overview") }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, Ve(e.createdAt))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Ve(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, N(e.owner))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.targetDate || "Not set"))), e.revisions.length ? (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(Ge, { value: e.body })) : null, e.nextAction ? (0, r.createElement)("p", { className: "ic-next-action ic-inline-icon" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waitingOn + " for " + e.waitingFor + " · Since " + Be(e.waitingSince)) : null, e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "paperclip",
			size: 14
		}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "at-sign",
			size: 14
		}), "Mentions: " + e.mentions.map(N).join(", ")) : null, e.related ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => gt(e.related)
		}, (0, r.createElement)(l, {
			name: "arrow-up-right",
			size: 15
		}), "Open related discussion") : null, (0, r.createElement)(Ye, { tags: e.tags })), t && i ? (0, r.createElement)(h, {
			title: "Resolution",
			description: i.outcome
		}, (0, r.createElement)(Ge, { value: i.summary }), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Closed by " + N(i.closer) + " · " + Be(i.at) + " · Credited: " + N(i.credited)), i.duplicate ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => gt(i.duplicate)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(h, {
			title: He("activity", "Activity timeline"),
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
				name: P(t.kind),
				size: 16
			})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, t.kind === "Published" ? "Thread published" : t.kind), (0, r.createElement)("span", null, N(t.actor))), (0, r.createElement)("time", { dateTime: t.at }, Ve(t.at))), t.kind === "Published" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)(Ge, { value: e.revisions[0]?.body || e.body }), e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + e.mentions.map(N).join(", ")) : null, (0, r.createElement)(Ye, { tags: e.tags })) : t.kind === "Edited" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)("p", null, t.detail || "Description revised."), (0, r.createElement)("strong", { className: "ic-timeline-item__revision-label" }, "Updated description"), (0, r.createElement)(Ge, { value: Ue(e, t) })) : t.kind === "Reply" ? n ? (0, r.createElement)("div", {
				className: "ic-timeline-item__body",
				tabIndex: -1,
				"data-ic-target": n.id
			}, n.hidden ? (0, r.createElement)(d, { tone: "warning" }, "Reply hidden by demo moderator") : (0, r.createElement)("div", { className: "ic-reply__body" }, n.quote ? (0, r.createElement)("blockquote", null, (0, r.createElement)(Ge, { value: e.replies.find((e) => e.id === n.quote && !e.hidden)?.body || "Quoted reply unavailable." })) : null, (0, r.createElement)(Ge, { value: n.body }), n.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + n.attachment) : null, n.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + n.mentions.map(N).join(", ")) : null), n.hidden ? null : (0, r.createElement)("div", { className: "ic-timeline-item__actions" }, (0, r.createElement)(u, {
				size: "small",
				variant: "ghost",
				onClick: () => {
					St(e.id, x, "quote", n.id), xe("ic-reply-composer");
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
		}, (0, r.createElement)(Je, {
			formKey: "reply",
			title: He("message-square", "Write a reply"),
			submitLabel: "Post reply",
			submitIcon: "send",
			onSubmit: (e) => wt("reply", e),
			error: ot.reply
		}, (0, r.createElement)(Ke, {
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
		}, (o.body || "").length + " characters")), (0, r.createElement)(qe, null, (0, r.createElement)(I, {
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
		}), (0, r.createElement)(I, {
			id: "ic-reply-mention",
			name: "mentions",
			label: "Mention demo participant",
			options: w,
			value: o.mentions || "",
			onChange: (t) => St(e.id, x, "mentions", t.target.value),
			emptyLabel: "No mention"
		}), (0, r.createElement)(F, {
			id: "ic-reply-attachment",
			name: "attachment",
			label: "Attachment reference",
			value: o.attachment || "",
			onChange: (t) => St(e.id, x, "attachment", t.target.value),
			hint: "Demo reference only; no file is uploaded."
		})))), z ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, z) : null, (0, r.createElement)("details", { className: "ic-disclosure" }, (0, r.createElement)("summary", null, "Description revisions and resolution history"), (0, r.createElement)(h, { title: "Description revisions" }, e.revisions.length ? e.revisions.map((e, t) => (0, r.createElement)("p", { key: t }, Be(e.at) + " · " + e.body)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No description revisions.")), (0, r.createElement)(h, { title: "Resolution history" }, e.resolutions.length ? e.resolutions.map((e) => (0, r.createElement)("p", {
			key: e.id,
			tabIndex: -1,
			"data-ic-target": e.id
		}, e.outcome + " · " + e.summary)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No resolution recorded.")))), (0, r.createElement)("aside", {
			className: "ic-detail-aside",
			"aria-label": "Discussion workflow"
		}, t ? (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Je, {
			formKey: "request-reopen",
			title: He("rotate-ccw", "Request reopening"),
			submitLabel: "Request reopening",
			onSubmit: (e) => wt("request-reopen", e),
			error: ot["request-reopen"]
		}, (0, r.createElement)(Ke, {
			id: "ic-request-reopen-reason",
			name: "reason",
			label: "Reason",
			required: !0
		})), (0, r.createElement)(Je, {
			formKey: "reopen",
			title: He("rotate-ccw", "Reopen discussion"),
			submitLabel: "Reopen thread",
			onSubmit: (e) => wt("reopen", e),
			error: ot.reopen
		}, (0, r.createElement)(Ke, {
			id: "ic-reopen-reason",
			name: "reason",
			label: "Reopening reason",
			required: !0
		}), (0, r.createElement)(qe, null, (0, r.createElement)(I, {
			id: "ic-reopen-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: e.owner,
			emptyLabel: "Keep current owner"
		}), (0, r.createElement)(F, {
			id: "ic-reopen-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Reopening restores the active discussion and preserves previous resolution history."))) : (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Je, {
			formKey: "update",
			title: "Update progress",
			submitLabel: "Save progress",
			onSubmit: (e) => wt("update", e),
			error: ot.update
		}, (0, r.createElement)(qe, null, (0, r.createElement)(I, {
			id: "ic-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(I, {
			id: "ic-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), (0, r.createElement)(I, {
			id: "ic-update-owner",
			name: "owner",
			label: "Owner",
			options: w,
			value: e.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(F, {
			id: "ic-update-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		}), (0, r.createElement)(F, {
			id: "ic-update-next",
			name: "nextAction",
			label: "Next action",
			value: e.nextAction
		}), (0, r.createElement)(F, {
			id: "ic-update-waiting-on",
			name: "waitingOn",
			label: "Waiting on",
			value: e.waitingOn
		}), (0, r.createElement)(F, {
			id: "ic-update-waiting-for",
			name: "waitingFor",
			label: "Input needed",
			value: e.waitingFor
		}))), (0, r.createElement)(Je, {
			formKey: "transfer",
			title: "Transfer discussion",
			submitLabel: "Transfer thread",
			onSubmit: (e) => wt("transfer", e),
			error: ot.transfer
		}, (0, r.createElement)(qe, null, (0, r.createElement)(I, {
			id: "ic-transfer-department",
			name: "department",
			label: "Destination workspace",
			options: C.filter((t) => t === ie == (e.department === ie)),
			value: le || e.department,
			onChange: (e) => ue(e.target.value)
		}), (0, r.createElement)(I, {
			id: "ic-transfer-owner",
			name: "owner",
			label: "Destination owner",
			options: w.filter((t) => t.department === (le || e.department)),
			value: "",
			emptyLabel: "Destination triage queue"
		}))), (0, r.createElement)(Je, {
			formKey: "request-close",
			title: "Request closure",
			submitLabel: "Request closure",
			onSubmit: (e) => wt("request-close", e),
			error: ot["request-close"]
		}, (0, r.createElement)(I, {
			id: "ic-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(Ke, {
			id: "ic-request-close-summary",
			name: "summary",
			label: "Proposed resolution",
			required: !0
		})), (0, r.createElement)(Je, {
			formKey: "close",
			title: "Close discussion",
			submitLabel: "Close thread",
			onSubmit: (e) => wt("close", e),
			error: ot.close
		}, (0, r.createElement)(I, {
			id: "ic-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(Ke, {
			id: "ic-close-summary",
			name: "summary",
			label: "Resolution summary",
			required: !0
		}), (0, r.createElement)(I, {
			id: "ic-close-duplicate",
			name: "duplicate",
			label: "Canonical duplicate",
			options: c,
			emptyLabel: "Not applicable"
		}), (0, r.createElement)(I, {
			id: "ic-close-credited",
			name: "credited",
			label: "Credited employee",
			options: w,
			value: e.owner,
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(F, {
			id: "ic-close-override",
			name: "overrideReason",
			label: "Attribution override reason"
		})), (0, r.createElement)(Je, {
			formKey: "edit",
			title: "Edit description",
			submitLabel: "Save revision",
			onSubmit: (e) => wt("edit", e),
			error: ot.edit
		}, (0, r.createElement)(Ke, {
			id: "ic-edit-body",
			name: "body",
			label: "Edit description",
			value: e.body,
			required: !0
		})), e.replies.some((e) => !e.hidden) ? (0, r.createElement)(Je, {
			formKey: "hide-reply",
			title: "Moderate a reply",
			submitLabel: "Hide reply",
			onSubmit: (e) => wt("hide-reply", e),
			error: ot["hide-reply"]
		}, (0, r.createElement)(I, {
			id: "ic-hide-reply-id",
			name: "reply",
			label: "Reply to moderate",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			emptyLabel: "Choose reply"
		}), (0, r.createElement)(Ke, {
			id: "ic-hide-reply-reason",
			name: "reason",
			label: "Moderation reason",
			required: !0
		})) : null))));
	}
	function Ot() {
		let e = Me ? ge(n) : t.snapshot, i = _e(e, De), a = i[ke] || [], o = ne.map((e) => ({
			status: e,
			count: i[e].length
		})), s = Object.values(i).flat(), c = s.filter((e) => e.status !== "Closed" && e.priority === "High").length, l = s.filter((t) => t.status !== "Closed" && t.targetDate && t.targetDate <= ae(e.asOf)).length, f = s.filter((e) => e.status !== "Closed" && !e.owner).length;
		return (0, r.createElement)("div", { className: ["ic-page-stack", Pe ? "ic-meeting-mode" : ""].filter(Boolean).join(" ") }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DAILY BRIEFING",
			title: "Daily Toolbox",
			description: "Status as of " + new Date(e.asOf).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT · " + (De.department || "All Group Workspaces"),
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => bt("meeting")
			}, Pe ? "Exit meeting view" : "Meeting view")
		}), (0, r.createElement)("div", { className: "ic-toolbar-row" }, (0, r.createElement)(d, { tone: Me ? "success" : "info" }, Me ? "Live view" : "Entry snapshot"), (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => bt("live")
		}, Me ? "Show snapshot" : "Show live")), (0, r.createElement)(Je, {
			formKey: "toolbox",
			title: "Briefing scope",
			submitLabel: "Apply scope",
			onSubmit: (e) => wt("toolbox", e),
			error: ot.toolbox
		}, (0, r.createElement)(qe, null, (0, r.createElement)(I, {
			id: "ic-toolbox-department",
			name: "department",
			label: "Workspace",
			options: C.filter((e) => e !== ie),
			value: De.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(I, {
			id: "ic-toolbox-owner",
			name: "owner",
			label: "Owner",
			options: w.filter((e) => e.department !== ie),
			value: De.owner,
			emptyLabel: "All owners"
		}))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, o.map((e) => (0, r.createElement)(Qe, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => bt("queue", e.status)
		}))), (0, r.createElement)("div", { className: "ic-briefing-highlights" }, (0, r.createElement)(d, { tone: "warning" }, "High priority · " + c), (0, r.createElement)(d, { tone: l ? "warning" : "neutral" }, "Due / overdue · " + l), (0, r.createElement)(d, { tone: f ? "info" : "neutral" }, "Unassigned · " + f), (0, r.createElement)(d, { tone: "warning" }, "Waiting · " + i["Waiting for Input"].length)), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, ke), (0, r.createElement)("span", { className: "ic-muted-copy" }, a.length + " item(s)")), Tt(a, "", e.asOf));
	}
	function kt() {
		let e = Ie(he(n, { department: Te })), t = [
			["Pinned threads", e.pinned],
			["Active threads", e.active],
			["Closed threads", e.closed]
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: Re.departments
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, C.map((e) => {
			let t = n.filter((t) => t.department === e).length;
			return (0, r.createElement)(u, {
				key: e,
				variant: Te === e ? "primary" : "secondary",
				className: "ic-department-tile",
				"aria-label": e + " · " + t,
				onClick: () => Ee(Te === e ? "" : e)
			}, (0, r.createElement)("span", null, e), (0, r.createElement)(d, { tone: "neutral" }, String(t)));
		})), Te ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, Te), (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => bt("department-new", Te)
		}, "New thread")), t.map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e + " · " + t.length,
			description: t.length + " discussion(s)"
		}, Tt(t, "")))) : (0, r.createElement)(v, {
			title: "Choose a department",
			description: "Select a workspace above to browse its pinned, active and closed discussions."
		}));
	}
	function At() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notifications",
			description: "Review activity for the selected synthetic demo participant.",
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => bt("read-all")
			}, "Mark all read")
		}), ut.length ? (0, r.createElement)("div", { className: "ic-notification-list" }, ut.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-notification"
		}, (0, r.createElement)("div", null, (0, r.createElement)(u, {
			variant: "ghost",
			className: "ic-notification__title",
			onClick: () => bt("notice", String(e.id))
		}, e.text), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.read ? "Read" : "Unread"))))) : (0, r.createElement)(v, {
			title: "You're all caught up",
			description: "New mentions, assignments and discussion activity will appear here in the demo."
		}), (0, r.createElement)(Je, {
			formKey: "preferences",
			title: "Notification preferences",
			description: "These preferences affect synthetic demo events only.",
			submitLabel: "Save preferences",
			onSubmit: (e) => wt("preferences", e),
			error: ot.preferences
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
	function jt() {
		let e = it ? pt.length : 10, t = Fe(n, Xe), i = mt[2], a = mt.filter((e, t) => t < 3 || i && e.points === i.points && e.closures === i.closures && e.total === i.total), o = (e, t) => (0, r.createElement)($e, {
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
			activeId: tt,
			onSelect: (e) => bt("report-tab", e),
			label: "Management report views"
		}), tt === "Monthly Top 3" ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(Je, {
			formKey: "month",
			title: "Recognition month",
			submitLabel: "Apply month",
			onSubmit: (e) => wt("month", e),
			error: ot.month
		}, (0, r.createElement)(F, {
			id: "ic-report-month",
			name: "month",
			label: "Month",
			type: "month",
			value: nt,
			required: !0
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, nt + (nt === ae().slice(0, 7) ? " · Preliminary" : " · Demo historical result")), a.length ? a.map((e) => (0, r.createElement)(h, {
			key: e.id,
			title: e.name + " · " + e.points + " points",
			description: e.department
		}, (0, r.createElement)("p", null, e.threads + " threads · " + e.replies + " replies · " + e.closures + " qualifying closures" + (e.tied ? " · Tie" : "")), (0, r.createElement)("div", { className: "ic-inline-actions" }, e.evidence.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: "ghost",
			onClick: () => gt(e)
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
		}, e + " days"))), (0, r.createElement)(Je, {
			formKey: "report",
			title: "Report filters",
			submitLabel: "Apply filters",
			onSubmit: (e) => wt("report", e),
			error: ot.report
		}, (0, r.createElement)(qe, null, (0, r.createElement)(F, {
			id: "ic-report-start",
			name: "start",
			label: "Start",
			type: "date",
			value: Xe.start
		}), (0, r.createElement)(F, {
			id: "ic-report-end",
			name: "end",
			label: "End",
			type: "date",
			value: Xe.end
		}), (0, r.createElement)(I, {
			id: "ic-report-department",
			name: "department",
			label: "Workspace",
			options: C.filter((e) => e !== ie),
			value: Xe.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(I, {
			id: "ic-report-company",
			name: "company",
			label: "Company",
			options: [...new Set(w.map((e) => e.company))],
			value: Xe.company,
			emptyLabel: "All companies"
		}), (0, r.createElement)(I, {
			id: "ic-report-office",
			name: "office",
			label: "Office",
			options: [...new Set(w.map((e) => e.office))],
			value: Xe.office,
			emptyLabel: "All offices"
		}))), (0, r.createElement)("p", { className: "ic-muted-copy" }, pt.length + " distinct contributors · " + Xe.start + " to " + Xe.end + " · Refreshed " + (/* @__PURE__ */ new Date()).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT"), (0, r.createElement)(h, { title: "Weekly activity" }, (0, r.createElement)($e, {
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
		}, it ? "Show top 10" : "View all")), (0, r.createElement)(h, { title: "Most Active Users" }, o(pt.slice(0, e), "total")), (0, r.createElement)(h, { title: "Most Thread Creators" }, o([...pt].sort((e, t) => t.threads - e.threads || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "threads")), (0, r.createElement)(h, { title: "Most Replies" }, o([...pt].sort((e, t) => t.replies - e.replies || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "replies")), (0, r.createElement)(h, { title: "Participation by Department" }, C.filter((e) => e !== "HR & Administration" && (!Xe.department || e === Xe.department)).map((e) => {
			let t = ve(n, {
				...Xe,
				department: e
			});
			return (0, r.createElement)("p", { key: e }, e + " · " + t.reduce((e, t) => e + t.total, 0) + " contributions · " + t.length + " contributors");
		}))));
	}
	function Mt() {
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
	function Nt() {
		return T === "feed" ? Et() : T === "toolbox" ? Ot() : T === "departments" ? kt() : T === "new" ? H() : T === "detail" ? Dt() : T === "notifications" ? At() : T === "reports" ? jt() : Mt();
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
	}, Le.map((e) => (0, r.createElement)(u, {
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
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && dt ? (0, r.createElement)("span", { className: "ic-portal__nav-count" }, String(dt)) : null))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("label", { htmlFor: "ic-demo-participant" }, "Demo participant"), (0, r.createElement)("select", {
		id: "ic-demo-participant",
		value: x,
		onChange: Ct
	}, w.map((e) => (0, r.createElement)("option", {
		key: e.id,
		value: e.id
	}, e.name))), (0, r.createElement)(d, { tone: "warning" }, "Synthetic data only"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Workspace"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, ht.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, V.name), (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => yt("new")
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread"))), (0, r.createElement)("div", { className: "ic-portal__notice" }, "Frontend prototype · Synthetic demo records only. No CRM backend writes, real employee data or file uploads are performed."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Nt()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Discuss issues. Assign actions. Track resolutions.")));
}
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var tt = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function L(e) {
	return typeof e == "string" && tt.test(e);
}
// frontend/apps/Intracom/native-repository.js
var nt = /* @__PURE__ */ new Set([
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
]), rt = /* @__PURE__ */ new Set([
	"follow",
	"unfollow",
	"mark-read",
	"mark-unread"
]), it = /* @__PURE__ */ new Set([
	"Open",
	"In Progress",
	"Waiting for Input",
	"Closed"
]), at = /* @__PURE__ */ new Set([
	"Low",
	"Normal",
	"High"
]), ot = /* @__PURE__ */ new Set([
	"Topic",
	"Issue",
	"Request",
	"Decision"
]), st = (e) => typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e), ct = (e) => typeof e == "string" && Number.isFinite(Date.parse(e)), R = (e, t) => e === null || t(e), z = (e) => typeof e == "object" && !!e && !Array.isArray(e);
function B(e, t) {
	if (!e) throw Error(t);
}
var V = (e) => typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e), lt = (e) => typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
function ut(e, t, n) {
	return z(e) && L(e.id) && L(e.uploaderId) && z(e.uploader) && e.uploader.id === e.uploaderId && V(e.fileName) && lt(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		n,
		t,
		e.uploaderId,
		e.id
	].join("/") && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt));
}
function dt(e, t, n, r) {
	return L(e.attachmentId) && V(e.fileName) && lt(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		r,
		t,
		n,
		e.attachmentId
	].join("/");
}
function ft({ auth: e, api: t, workspaceId: n } = {}) {
	let r = e?.userId;
	B(e?.isSignedIn && L(r) && n === "00000000-0000-4000-8000-000000000001" && typeof t?.rpc == "function", "INTRACOM requires the existing signed Work Management session.");
	function i() {
		B(e.isSignedIn && e.userId === r, "INTRACOM session changed.");
	}
	async function a(e, r, a) {
		i();
		let o = await t.rpc(e, {
			p_workspace_id: n,
			...r
		});
		return i(), B(z(o) && o.contract === a && o.workspaceId === n, "INTRACOM server returned an unexpected contract."), o;
	}
	return {
		async loadDirectory() {
			let e = await a("intracom_directory_v1", {}, "intracom-directory-v1");
			return B(e.actor?.id === r && Array.isArray(e.departments) && Array.isArray(e.people) && typeof e.officeAvailable == "boolean", "Invalid INTRACOM directory response."), e;
		},
		async listThreads(e = {}, { limit: t = 50, cursor: n = null } = {}) {
			B(z(e) && Number.isInteger(t) && t >= 1 && t <= 100 && (n === null || z(n)), "Invalid discussion filter or page size.");
			let r = await a("intracom_list_v1", {
				p_filter: e,
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1");
			return B(Array.isArray(r.items) && r.items.every((e) => z(e) ? ![
				"isFollowing",
				"isUnread",
				"unreadCount",
				"lastReadVersion"
			].some((t) => t in e) || typeof e.isFollowing == "boolean" && typeof e.isUnread == "boolean" && Number.isSafeInteger(e.unreadCount) && e.unreadCount >= 0 && Number.isSafeInteger(e.lastReadVersion) && e.lastReadVersion >= 0 : !1) && (r.nextCursor === null || z(r.nextCursor)), "Invalid INTRACOM discussion list."), r;
		},
		async loadNotifications({ kind: e = "all", limit: t = 50, cursor: n = null } = {}) {
			let r = /* @__PURE__ */ new Set([
				"all",
				"unread",
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			]), i = n === null || z(n) && Object.keys(n).length === 2 && L(n.id) && typeof n.createdAt == "string" && Number.isFinite(Date.parse(n.createdAt));
			B(r.has(e) && Number.isInteger(t) && t >= 1 && t <= 50 && i, "Invalid INTRACOM notification filter, cursor or page size.");
			let o = await a("intracom_list_v1", {
				p_filter: {
					notificationInbox: !0,
					notificationKind: e
				},
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1"), s = o?.nextCursor === null || z(o?.nextCursor) && Object.keys(o.nextCursor).length === 2 && L(o.nextCursor.id) && typeof o.nextCursor.createdAt == "string" && Number.isFinite(Date.parse(o.nextCursor.createdAt));
			return B(z(o) && Array.isArray(o.notifications) && o.notifications.length <= t && Number.isSafeInteger(o.unreadCount) && o.unreadCount >= 0 && Number.isSafeInteger(o.totalCount) && o.totalCount >= o.notifications.length && typeof o.hasMore == "boolean" && s && o.hasMore === (o.nextCursor !== null) && o.notifications.every((e) => z(e) && L(e.id) && [
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			].includes(e.kind) && typeof e.eventKind == "string" && e.eventKind.length > 0 && L(e.threadId) && typeof e.threadReference == "string" && typeof e.threadTitle == "string" && typeof e.departmentId == "string" && Number.isSafeInteger(e.eventVersion) && e.eventVersion > 0 && L(e.actorId) && z(e.actor) && (e.replyId === null || L(e.replyId)) && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt)) && (e.readAt === null || typeof e.readAt == "string" && Number.isFinite(Date.parse(e.readAt))) && typeof e.isUnread == "boolean" && e.isUnread === (e.readAt === null)), "Invalid INTRACOM notification inbox response."), o;
		},
		async loadThread(e) {
			B(L(e), "Invalid discussion identifier.");
			let t = await a("intracom_detail_v1", { p_thread_id: e }, "intracom-detail-v1"), r = t.attachments === void 0 ? [] : t.attachments;
			return B(t.thread?.id === e && Number.isSafeInteger(t.thread.version) && t.thread.version > 0 && Array.isArray(t.replies) && Array.isArray(t.events) && Array.isArray(t.resolutions) && Array.isArray(r) && r.every((t) => ut(t, e, n)) && (t.personalState === void 0 || z(t.personalState) && typeof t.personalState.isFollowing == "boolean" && typeof t.personalState.isUnread == "boolean" && Number.isSafeInteger(t.personalState.unreadCount) && t.personalState.unreadCount >= 0 && Number.isSafeInteger(t.personalState.lastReadVersion) && t.personalState.lastReadVersion >= 0), "Invalid INTRACOM discussion detail."), {
				...t,
				attachments: r
			};
		},
		async submit(e) {
			B(z(e) && nt.has(e.action) && L(e.requestId) && z(e.record), "Invalid INTRACOM command.");
			let t = e.action === "create";
			B(t ? e.threadId == null && e.expectedVersion == null : L(e.threadId) && Number.isSafeInteger(e.expectedVersion) && e.expectedVersion >= 1, "Invalid INTRACOM thread version.");
			let i = ["delete", "delete-batch"].includes(e.action), o = [];
			if (e.action === "rename" && B(Object.keys(e.record).length === 1 && typeof e.record.title == "string" && e.record.title.trim().length > 0, "A non-empty discussion title is required."), e.action === "delete" && (B(Object.keys(e.record).length === 0, "Invalid deletion payload."), o = [e.threadId]), e.action === "delete-batch") {
				let t = e.record.targets;
				B(Object.keys(e.record).length === 1 && Array.isArray(t) && t.length >= 1 && t.length <= 50 && t.every((e) => z(e) && Object.keys(e).length === 2 && L(e.id) && Number.isSafeInteger(e.version) && e.version > 0) && new Set(t.map((e) => e.id)).size === t.length && t.some((t) => t.id === e.threadId && t.version === e.expectedVersion), "Invalid batch deletion targets."), o = t.map((e) => e.id);
			}
			if (e.action === "attach" && B(dt(e.record, e.threadId, r, n), "Invalid INTRACOM attachment command."), rt.has(e.action)) {
				let t = Object.keys(e.record).length === 0, n = ["mark-read", "mark-unread"].includes(e.action) && Object.keys(e.record).length === 1 && L(e.record.notificationId);
				B(t || n, "Personal thread-state commands do not accept arbitrary record payloads; only an empty record or a notification ID is allowed.");
			}
			let s = await a("intracom_submit_v1", {
				p_request_id: e.requestId,
				p_thread_id: e.threadId ?? null,
				p_expected_version: e.expectedVersion ?? null,
				p_action: e.action,
				p_record: e.record
			}, "intracom-command-v1");
			return B(s.requestId === e.requestId && L(s.threadId) && (t || s.threadId === e.threadId) && s.version === (t ? 1 : rt.has(e.action) ? e.expectedVersion : e.expectedVersion + 1) && typeof s.replayed == "boolean", "INTRACOM server did not acknowledge this command."), i && B(Array.isArray(s.deletedThreadIds) && s.deletedThreadIds.length === o.length && new Set(s.deletedThreadIds).size === o.length && o.every((e) => s.deletedThreadIds.includes(e)), "INTRACOM server did not acknowledge every deletion target."), s;
		},
		async loadReceipt(e) {
			B(L(e), "Invalid command receipt identifier.");
			let t = await a("intracom_receipt_v1", { p_request_id: e }, "intracom-command-receipt-v1");
			return B(t.requestId === e && typeof t.found == "boolean", "Invalid INTRACOM command receipt response."), t.found ? B(z(t.response) && t.response.contract === "intracom-command-v1" && t.response.workspaceId === n && t.response.requestId === e && L(t.response.threadId) && t.response.replayed === !0 && (t.response.deletedThreadIds === void 0 || Array.isArray(t.response.deletedThreadIds) && t.response.deletedThreadIds.length >= 1 && t.response.deletedThreadIds.length <= 50 && t.response.deletedThreadIds.every(L) && new Set(t.response.deletedThreadIds).size === t.response.deletedThreadIds.length && t.response.deletedThreadIds.includes(t.response.threadId)), "Invalid recovered INTRACOM command acknowledgement.") : B(t.response === null, "Invalid missing INTRACOM command receipt response."), t;
		},
		async loadToolbox({ departmentId: e = null, ownerId: t = null } = {}) {
			let n = await a("intracom_toolbox_v1", {
				p_department_id: e,
				p_owner_id: t
			}, "intracom-toolbox-v1");
			return B(z(n.counts) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(n.counts[e]) && n.counts[e] >= 0), "Invalid INTRACOM toolbox counts."), n;
		},
		async loadToolboxBriefing({ audience: e = "group", departmentId: t = null, ownerId: n = null, live: r = !1 } = {}) {
			B(["group", "hr"].includes(e) && (t === null || typeof t == "string" && t.length > 0) && (n === null || L(n)) && typeof r == "boolean", "Invalid INTRACOM briefing scope.");
			let i = await a("intracom_toolbox_briefing_v1", {
				p_audience: e,
				p_department_id: t,
				p_owner_id: n,
				p_live: r
			}, "intracom-toolbox-briefing-v1"), o = i.counts, s = i.schedule, c = z(s) && s.contract === "intracom-toolbox-settings-v1" && s.timezone === "Asia/Manila" && /^\d{2}:\d{2}$/.test(s.scheduleTime || "") && Array.isArray(s.workdays) && s.workdays.length >= 1 && s.workdays.length <= 7 && s.workdays.every((e) => Number.isInteger(e) && e >= 1 && e <= 7) && new Set(s.workdays).size === s.workdays.length && typeof s.enabled == "boolean" && typeof s.canConfigure == "boolean" && typeof s.canReadHr == "boolean";
			return B([
				"live",
				"snapshot",
				"fallback"
			].includes(i.mode) && i.audience === e && R(i.briefingDate, st) && R(i.asOf, ct) && R(i.previousBriefingAt, ct) && ct(i.liveAsOf) && z(o) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(o[e]) && o[e] >= 0) && [
				"highPriority",
				"dueOrOverdue",
				"unassigned",
				"waitingForInput"
			].every((e) => Number.isSafeInteger(i[e]) && i[e] >= 0) && Array.isArray(i.rows) && i.rows.every((e) => z(e) && L(e.id) && typeof e.reference == "string" && typeof e.departmentId == "string" && typeof e.departmentName == "string" && ot.has(e.type) && typeof e.title == "string" && it.has(e.status) && at.has(e.priority) && (e.ownerId === null || L(e.ownerId)) && R(e.ownerName, (e) => typeof e == "string") && ct(e.createdAt) && ct(e.lastActivity) && R(e.targetDate, st) && typeof e.nextAction == "string" && R(e.waitingOn, (e) => typeof e == "string") && R(e.waitingFor, (e) => typeof e == "string") && R(e.waitingSince, ct) && (e.waitingDays === null || Number.isSafeInteger(e.waitingDays) && e.waitingDays >= 0) && R(e.outcome, (e) => typeof e == "string") && R(e.resolutionSummary, (e) => typeof e == "string") && R(e.closedAt, ct) && typeof e.recentlyClosed == "boolean") && c && R(i.lastError, (e) => typeof e == "string") && R(i.lastAttemptAt, ct), "Invalid INTRACOM toolbox briefing response."), i;
		},
		async saveToolboxSettings({ scheduleTime: e, workdays: t } = {}) {
			B(/^\d{2}:\d{2}$/.test(e || "") && Array.isArray(t) && t.length >= 1 && t.length <= 7 && t.every((e) => Number.isInteger(e) && e >= 1 && e <= 7) && new Set(t).size === t.length, "Choose a valid briefing time and one or more workdays.");
			let n = await a("intracom_toolbox_settings_save_v1", {
				p_schedule_time: e,
				p_workdays: [...t].sort((e, t) => e - t)
			}, "intracom-toolbox-settings-v1");
			return B(n.timezone === "Asia/Manila" && /^\d{2}:\d{2}$/.test(n.scheduleTime || "") && Array.isArray(n.workdays) && typeof n.canConfigure == "boolean" && typeof n.canReadHr == "boolean" && n.canConfigure, "INTRACOM did not confirm the schedule update."), n;
		},
		async loadParticipation({ start: e, end: t, departmentId: n = null, company: r = null, office: i = null } = {}) {
			B(/^\d{4}-\d{2}-\d{2}$/.test(e ?? "") && /^\d{4}-\d{2}-\d{2}$/.test(t ?? "") && e <= t, "Select a valid reporting date range.");
			let o = await a("intracom_participation_v1", {
				p_start: e,
				p_end: t,
				p_department_id: n,
				p_company: r,
				p_office: i
			}, "intracom-participation-v1");
			return B(Array.isArray(o.people) && Array.isArray(o.departments) && Array.isArray(o.weekly) && Number.isSafeInteger(o.contributors) && o.contributors >= 0, "Invalid INTRACOM participation response."), o;
		}
	};
}
// frontend/config.js
var pt = "https://jtlusodorfnyzgyuewkz.supabase.co", mt = "sb_publishable_CrkvaTRYTYAMVbieywNMyg_a0F7HpB6", ht = /* @__PURE__ */ new Set([
	"image/avif",
	"image/gif",
	"image/jpeg",
	"image/png",
	"image/webp"
]);
function gt(e) {
	return typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e);
}
function _t(e) {
	return typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
}
function vt(e) {
	if (!e || typeof e.arrayBuffer != "function") throw Error("Choose a file to attach.");
	if (!gt(e.name)) throw Error("The file name is invalid.");
	if (!Number.isSafeInteger(e.size) || e.size < 0 || e.size > 20971520) throw Error("Each attachment must be 20 MB or smaller.");
	let t = String(e.type || "application/octet-stream").split(";")[0].trim().toLowerCase();
	if (!_t(t)) throw Error("The file type could not be identified.");
	return {
		fileName: e.name,
		contentType: t,
		sizeBytes: e.size
	};
}
function yt(e) {
	let t = String(e || "").split(";")[0].trim().toLowerCase();
	return t === "application/pdf" || ht.has(t);
}
async function bt(e) {
	if (!globalThis.crypto?.subtle) throw Error("This browser cannot verify file integrity.");
	let t = await globalThis.crypto.subtle.digest("SHA-256", e);
	return Array.from(new Uint8Array(t), (e) => e.toString(16).padStart(2, "0")).join("");
}
function xt(e, t) {
	if (e.byteLength !== t.byteLength) return !1;
	let n = new Uint8Array(e), r = new Uint8Array(t);
	for (let e = 0; e < n.length; e += 1) if (n[e] !== r[e]) return !1;
	return !0;
}
function St(e, t, n) {
	return !e || typeof e != "object" || !L(e.id) || !L(e.uploaderId) || !gt(e.fileName) || !_t(e.contentType) || !Number.isSafeInteger(e.sizeBytes) || e.sizeBytes < 0 || e.sizeBytes > 20971520 || !/^[0-9a-f]{64}$/.test(e.sha256 || "") ? !1 : e.objectPath === [
		t,
		n,
		e.uploaderId,
		e.id
	].join("/");
}
function Ct({ auth: e, workspaceId: t, baseUrl: n = pt, apiKey: r = mt, fetchImpl: i = globalThis.fetch } = {}) {
	if (t !== "00000000-0000-4000-8000-000000000001" || !e?.isSignedIn || !L(e.userId) || typeof e.token != "function" || typeof n != "string" || !n || typeof r != "string" || !r || typeof i != "function") throw Error("INTRACOM attachments require the signed Work Management session.");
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
		if (!L(e) || !L(r)) throw Error("The discussion or attachment identifier is invalid.");
		let i = vt(n), a = await n.arrayBuffer(), c = await bt(a), l = [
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
			if (!xt(a, t)) throw Error("Attachment retry does not match the original file.");
		}
		let u = await (await s(l, "GET")).arrayBuffer();
		if (!xt(a, u) || await bt(u) !== c) throw Error("Uploaded attachment failed integrity verification.");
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
		if (!L(n) || !St(r, t, n)) throw Error("The saved attachment metadata is invalid.");
		let i = await (await s(r.objectPath, "GET")).arrayBuffer();
		if (!e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		if (i.byteLength !== r.sizeBytes) throw Error("Attachment size does not match its saved metadata.");
		if (await bt(i) !== r.sha256) throw Error("Attachment checksum verification failed.");
		return new Blob([i], { type: r.contentType });
	}
	return Object.freeze({
		upload: c,
		download: l
	});
}
// frontend/apps/Intracom/ui/AttachmentPanel.js
function wt(e) {
	return e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB";
}
function Tt(e) {
	let t = new Date(e);
	return Number.isFinite(t.getTime()) ? new Intl.DateTimeFormat("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Manila"
	}).format(t) : "Date unavailable";
}
function Et({ threadId: e, attachments: t = [], canUpload: n = !1, service: i, onUpload: a }) {
	let [o, s] = (0, r.useState)([]), [c, l] = (0, r.useState)(!1), [u, d] = (0, r.useState)(""), [f, p] = (0, r.useState)(null), [m, h] = (0, r.useState)("");
	(0, r.useEffect)(() => () => {
		f?.url && URL.revokeObjectURL(f.url);
	}, [f]);
	function g(e) {
		let t = Array.from(e.currentTarget.files || []), n = [], r = [];
		for (let e of t) try {
			vt(e), n.push({
				attachmentId: globalThis.crypto.randomUUID(),
				file: e
			});
		} catch (t) {
			r.push(e.name + ": " + t.message);
		}
		s(n.slice(0, 1)), d(r.join(" ")), e.currentTarget.value = "";
	}
	async function _() {
		if (c || !n || !o.length || typeof a != "function") return;
		l(!0), d("");
		let e = o[0];
		try {
			await a(e.file, e.attachmentId), s([]);
		} catch (e) {
			d(e?.message || "Attachment upload failed.");
		} finally {
			l(!1);
		}
	}
	async function v(t) {
		try {
			let n = await i.download(e, t), r = URL.createObjectURL(n), a = document.createElement("a");
			a.href = r, a.download = t.fileName, a.rel = "noopener", document.body.appendChild(a), a.click(), a.remove(), window.setTimeout(() => URL.revokeObjectURL(r), 1e3);
		} catch (e) {
			d(e?.message || "Attachment download failed.");
		}
	}
	async function y(t) {
		h(t.id), d("");
		try {
			let n = await i.download(e, t), r = URL.createObjectURL(n);
			p({
				attachment: t,
				url: r
			});
		} catch (e) {
			d(e?.message || "Attachment preview failed.");
		} finally {
			h("");
		}
	}
	return (0, r.createElement)("section", {
		className: "ic-attachment-panel",
		"aria-labelledby": "ic-attachment-heading"
	}, (0, r.createElement)("div", { className: "ic-attachment-panel__header" }, (0, r.createElement)("div", null, (0, r.createElement)("h2", { id: "ic-attachment-heading" }, "Attachments"), (0, r.createElement)("p", { className: "ic-attachment-panel__hint" }, "Files attached to this discussion.")), (0, r.createElement)("span", { className: "ic-attachment-panel__count" }, String(t.length))), n ? (0, r.createElement)("div", { className: "ic-attachment-upload" }, (0, r.createElement)("label", { className: "ic-attachment-file-label" }, (0, r.createElement)("span", null, "Add a file"), (0, r.createElement)("input", {
		type: "file",
		"aria-label": "Choose attachment",
		onChange: g
	})), o.length ? (0, r.createElement)("div", { className: "ic-attachment-pending" }, (0, r.createElement)("span", null, o[0].file.name + " · " + wt(o[0].file.size)), (0, r.createElement)("button", {
		type: "button",
		className: "ic-attachment-remove",
		disabled: c,
		"aria-label": "Remove " + o[0].file.name,
		onClick: () => s([])
	}, "Remove")) : null, (0, r.createElement)("button", {
		type: "button",
		className: "ic-attachment-primary",
		disabled: c || o.length === 0,
		onClick: _
	}, c ? "Uploading…" : "Upload attachment")) : null, u ? (0, r.createElement)("p", {
		className: "ic-attachment-error",
		role: "alert"
	}, u) : null, t.length ? (0, r.createElement)("ul", { className: "ic-attachment-list" }, t.map((e) => (0, r.createElement)("li", {
		key: e.id,
		className: "ic-attachment-row"
	}, (0, r.createElement)("div", { className: "ic-attachment-row__details" }, (0, r.createElement)("strong", { className: "ic-attachment-row__name" }, e.fileName), (0, r.createElement)("div", { className: "ic-attachment-row__meta" }, (0, r.createElement)("span", null, e.contentType), (0, r.createElement)("span", null, wt(e.sizeBytes)), (0, r.createElement)("span", null, Tt(e.createdAt)), (0, r.createElement)("span", null, "Uploaded by " + (e.uploader?.name || e.uploader?.displayName || "Portal member")))), (0, r.createElement)("div", { className: "ic-attachment-actions" }, yt(e.contentType) ? (0, r.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		disabled: m === e.id,
		"aria-label": "Quick view " + e.fileName,
		onClick: () => y(e)
	}, m === e.id ? "Loading…" : "Quick view") : null, (0, r.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		"aria-label": "Download " + e.fileName,
		onClick: () => v(e)
	}, "Download"))))) : (0, r.createElement)("p", { className: "ic-attachment-empty" }, "No attachments yet."), f ? (0, r.createElement)("div", {
		className: "ic-attachment-preview",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "Preview " + f.attachment.fileName
	}, (0, r.createElement)("div", { className: "ic-attachment-preview__dialog" }, (0, r.createElement)("div", { className: "ic-attachment-preview__header" }, (0, r.createElement)("strong", null, f.attachment.fileName), (0, r.createElement)("button", {
		type: "button",
		className: "ic-attachment-action",
		"aria-label": "Close preview",
		onClick: () => p(null)
	}, "Close")), (0, r.createElement)("div", { className: "ic-attachment-preview__body" }, f.attachment.contentType === "application/pdf" ? (0, r.createElement)("iframe", {
		src: f.url,
		title: "Preview " + f.attachment.fileName
	}) : (0, r.createElement)("img", {
		src: f.url,
		alt: f.attachment.fileName
	})))) : null);
}
// frontend/apps/Intracom/command-recovery.js
function H({ storage: e = null, workspaceId: t, userId: n } = {}) {
	let r = L(t) && L(n) ? "intracom.pending-command:" + t + ":" + n + ":" : "", i = !!r && typeof e?.setItem == "function" && typeof e?.removeItem == "function" && typeof e?.key == "function";
	return {
		remember(t) {
			if (!i || !L(t)) return !1;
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
					L(a) && t.push(a);
				}
				return [...new Set(t)].sort();
			} catch {
				return [];
			}
		},
		clear(t) {
			if (!i || !L(t)) return !1;
			try {
				return e.removeItem(r + t), !0;
			} catch {
				return !1;
			}
		}
	};
}
function Dt({ storage: e, workspaceId: t, userId: n } = {}) {
	let r = e;
	if (r === void 0) try {
		r = globalThis.localStorage;
	} catch {
		r = null;
	}
	return H({
		storage: r,
		workspaceId: t,
		userId: n
	});
}
// frontend/apps/Intracom/ui/NativePortal.js
var Ot = [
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
], kt = [
	"All Departments",
	"My Department",
	"Assigned to Me",
	"Closed"
], At = [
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
], jt = {
	Open: "High-priority and unassigned work first, followed by newly opened discussions.",
	"In Progress": "Overdue and due-today work first, followed by the next target dates.",
	"Waiting for Input": "Longest-waiting items first, with the requested input and follow-up owner.",
	Closed: "Recent closures first, followed by the full historical closed list."
}, Mt = [{
	id: "latest",
	name: "Latest activity"
}, {
	id: "relevance",
	name: "Relevance"
}], Nt = {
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
function Pt(e = 30) {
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
function Ft(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium"
	}).format(new Date(e)) : "—";
}
function It(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function Lt(e, t, n) {
	return t?.name ? t.name : n.find((t) => t.id === e)?.name || (e ? "Former participant" : "Unassigned");
}
function Rt(e) {
	let t = String(e?.code || "");
	return t === "PGRST202" || t === "42883" || /intracom_toolbox_briefing_v1.*(not found|does not exist|schema cache)/i.test(e?.message || "");
}
function zt(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function U({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = zt(n[2]);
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
function Bt({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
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
function W({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", required: s = !1, onChange: c }) {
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
function Vt({ id: e, name: t, label: n, value: i = "", required: a = !0, hint: o = "", rows: s = 4 }) {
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
function Ht({ children: e }) {
	return (0, r.createElement)("div", { className: "ic-fields" }, e);
}
function Ut({ kind: e, onSubmit: t, error: n, busy: i, submitLabel: a, submitIcon: o = "circle-check", children: s }) {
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
function Wt({ items: e, people: t, departments: n, onOpen: i, onManage: a, selectionMode: o, selectedIds: s, onSelect: c, busy: f }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, r.createElement)("article", {
		key: e.id,
		className: "ic-thread ic-thread-card"
	}, (0, r.createElement)("div", { className: "ic-thread-card__main" }, (0, r.createElement)("div", { className: "ic-thread-card__eyebrow" }, o && e.actions?.includes("delete") ? (0, r.createElement)("input", {
		type: "checkbox",
		checked: s.includes(e.id),
		disabled: f,
		onChange: () => c(e.id),
		"aria-label": "Select " + e.reference + " for deletion"
	}) : null, (0, r.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority), e.pinned ? (0, r.createElement)(d, { tone: "info" }, "Pinned") : null, e.isUnread ? (0, r.createElement)(d, { tone: "warning" }, "Unread · " + e.unreadCount) : null, e.isFollowing ? (0, r.createElement)(d, { tone: "info" }, "Following") : null), (0, r.createElement)(u, {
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
	}, e))) : null), (0, r.createElement)("div", { className: "ic-thread-card__side" }, (0, r.createElement)(m, { status: e.status }), a && e.actions?.some((e) => ["rename", "delete"].includes(e)) ? (0, r.createElement)("div", { className: "ic-inline-actions" }, e.actions.includes("rename") ? (0, r.createElement)(u, {
		variant: "ghost",
		size: "small",
		disabled: f,
		onClick: () => a("rename", [e]),
		"aria-label": "Rename " + e.reference
	}, (0, r.createElement)(l, {
		name: "pencil",
		size: 15
	}), "Rename") : null, e.actions.includes("delete") ? (0, r.createElement)(u, {
		variant: "ghost",
		size: "small",
		disabled: f,
		onClick: () => a("delete", [e]),
		"aria-label": "Delete " + e.reference
	}, (0, r.createElement)(l, {
		name: "trash-2",
		size: 15
	}), "Delete") : null) : null, (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, Lt(e.ownerId, null, t))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Ft(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", null, e.targetDate || "—")), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, (0, r.createElement)(l, {
		name: "flag",
		size: 14
	}), e.nextAction) : null, e.waitingOn ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + e.waitingOn + " · " + e.waitingFor + " · " + Ft(e.waitingSince)) : null)))) : (0, r.createElement)(v, {
		title: "No matching discussions",
		description: "Try changing the search or filters, or create a new discussion."
	});
}
function Gt({ kind: e }) {
	return Nt[e] || String(e || "Activity").replaceAll("-", " ");
}
function Kt(e) {
	return {
		mention: "You were mentioned",
		assignment: "A discussion was assigned to you",
		reply: "New reply in a discussion you're following or were quoted in",
		lifecycle: "Discussion lifecycle update"
	}[e.kind] || "INTRACOM update";
}
function qt(e) {
	return e.replyId ? e.replyId : e.eventKind === "create" ? "thread-created" : "event-" + e.eventVersion;
}
function Jt({ detail: e, people: t }) {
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
	})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, (0, r.createElement)(Gt, { kind: e.kind })), (0, r.createElement)("span", null, Lt(e.actorId, e.actor, t))), (0, r.createElement)("time", { dateTime: e.recordedAt || "" }, It(e.recordedAt))), e.original ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Initial publication recorded. The current description is shown in the thread overview.") : null, e.kind === "reply" ? e.reply?.hidden ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply hidden by moderator.") : e.reply ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, e.reply.quotedReplyId ? (0, r.createElement)("blockquote", null, i.find((t) => t.id === e.reply.quotedReplyId && !t.hidden)?.body || "Quoted reply unavailable.") : null, (0, r.createElement)(U, { value: e.reply.body })) : (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply details are unavailable.") : null, e.kind === "close" && e.resolution ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, e.resolution.outcome + ": " + e.resolution.summary) : null, e.kind === "edit" ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "The thread description was updated.") : null)))));
}
function Yt({ auth: e, api: t, workspaceId: n, realtime: i = null, onReady: a }) {
	let o = e?.userId, s = (0, r.useMemo)(() => ft({
		auth: e,
		api: t,
		workspaceId: n
	}), [
		e,
		t,
		n
	]), c = (0, r.useMemo)(() => typeof e?.token == "function" ? Ct({
		auth: e,
		workspaceId: n
	}) : null, [e, n]), f = (0, r.useMemo)(() => Dt({
		workspaceId: n,
		userId: o
	}), [n, o]), p = (0, r.useRef)(!1), _ = (0, r.useRef)(null), x = (0, r.useRef)(!1), re = (0, r.useRef)(null), C = (0, r.useRef)(null), ie = (0, r.useRef)(null), w = (0, r.useRef)(!1), ae = (0, r.useRef)({
		running: !1,
		pending: !1,
		latestEvent: null
	}), [T, E] = (0, r.useState)(0), [D, oe] = (0, r.useState)(""), [se, ce] = (0, r.useState)(null), [le, ue] = (0, r.useState)([]), [de, fe] = (0, r.useState)([]), [pe, me] = (0, r.useState)("all"), [he, ge] = (0, r.useState)(0), [_e, ve] = (0, r.useState)(!1), [ye, be] = (0, r.useState)(!1), [O, k] = (0, r.useState)(null), [xe, Se] = (0, r.useState)(!1), [Ce, we] = (0, r.useState)(0), [A, j] = (0, r.useState)(null), [M, Te] = (0, r.useState)(null), [Ee, De] = (0, r.useState)(null), [Oe, ke] = (0, r.useState)(null), [Ae, je] = (0, r.useState)("group"), [Me, Ne] = (0, r.useState)(!1), [Pe, Fe] = (0, r.useState)(!1), [Ie, Le] = (0, r.useState)(!1), [Re, ze] = (0, r.useState)(null), [N, Be] = (0, r.useState)("feed"), [Ve, He] = (0, r.useState)("All Departments"), [P, Ue] = (0, r.useState)({ groupOnly: !0 }), [We, Ge] = (0, r.useState)(""), [F, Ke] = (0, r.useState)("Open"), [I, qe] = (0, r.useState)({
		departmentId: null,
		ownerId: null
	}), [Je, Ye] = (0, r.useState)(() => Pt()), [Xe, Ze] = (0, r.useState)(""), [Qe, $e] = (0, r.useState)(""), [et, tt] = (0, r.useState)(""), [L, nt] = (0, r.useState)(""), [rt, it] = (0, r.useState)(""), [at, ot] = (0, r.useState)(!0), [st, ct] = (0, r.useState)(!1), [R, z] = (0, r.useState)(!1), [B, V] = (0, r.useState)(""), [lt, ut] = (0, r.useState)(""), [dt, pt] = (0, r.useState)({}), [mt, ht] = (0, r.useState)(null), [gt, _t] = (0, r.useState)(!1), [vt, yt] = (0, r.useState)([]), [bt, xt] = (0, r.useState)(!1), [St, wt] = (0, r.useState)(null), Tt = (0, r.useMemo)(() => {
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
	(0, r.useEffect)(() => {
		if (typeof window > "u") return;
		let e = (e) => {
			let t = e.detail, n = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
			!t || !n.test(t.id || "") || !n.test(t.threadId || "") || typeof t.kind != "string" || typeof t.eventKind != "string" || !Number.isSafeInteger(t.eventVersion) || t.eventVersion < 1 || t.replyId && !n.test(t.replyId) || wt(t);
		};
		return window.addEventListener("apsyntra:intracom:open", e), () => window.removeEventListener("apsyntra:intracom:open", e);
	}, []);
	let H = (0, r.useCallback)(() => e?.isSignedIn === !0 && e.userId === o, [e, o]), zt = (0, r.useCallback)(async () => {
		let e = f.pending();
		if (!e.length) return xt(!1), !0;
		xt(!0);
		let t = [], n = 0, r = 0, i = 0, a = !1;
		for (let o of e) try {
			let e = await s.loadReceipt(o);
			if (!H()) return !1;
			if (!e.found) {
				_.current?.command?.requestId === o && (_.current = null), f.clear(o), n += 1;
				continue;
			}
			if (e.response.deletedThreadIds?.length) {
				_.current?.command?.requestId === o && (_.current = null), f.clear(o), r += e.response.deletedThreadIds.length;
				continue;
			}
			let i = await s.loadThread(e.response.threadId);
			if (!H()) return !1;
			_.current?.command?.requestId === o && (_.current = null), f.clear(o), t.push(i);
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
			].includes(t) && V("A previous submission could not be confirmed with the current session or access. Select Refresh after restoring access before submitting another command.");
		}
		return xt(!1), i > 0 ? (V("A previous submission could not be confirmed. Select Refresh to retry before starting another command."), !1) : a ? (xt(!1), V("A previous submission is awaiting confirmation. Receipt recovery is not deployed yet. Do not submit the same action again; select Refresh after the backend update."), !0) : (t.length ? (Te(t[t.length - 1]), Be("detail"), V(t.length === 1 ? "Recovered a previously committed submission." : "Recovered " + t.length + " previously committed submissions.")) : r ? (Te(null), Be("feed"), ht(null), yt([]), _t(!1), V("Recovered deletion of " + r + " discussion(s).")) : n && V(n === 1 ? "A previous submission did not commit. You can safely submit it again." : "Previous submissions did not commit. You can safely submit them again."), !0);
	}, [
		H,
		f,
		s
	]), Gt = se?.departments || [], Yt = se?.people || [], Zt = se?.actor || null, Qt = Gt.filter((e) => e.canPost), $t = Xe || Qt.find((e) => e.id === Zt?.departmentId)?.id || Qt[0]?.id || "", en = L, tn = (e) => Gt.find((t) => t.id === e)?.name || e || "—", nn = (e) => Yt.filter((t) => (t.eligibleDepartments || []).includes(e)), rn = (e) => Yt.filter((t) => e !== "HR" || t.hrReadable);
	(0, r.useEffect)(() => {
		let e = !1;
		ot(!0), ut("");
		async function t() {
			try {
				let t = await s.loadDirectory();
				if (e || !H()) return;
				ce(t);
				let n = f.pending().length > 0;
				if (await zt(), e || !H()) return;
				let r = await s.listThreads({ groupOnly: !0 });
				if (e || !H()) return;
				ue(r.items), j(r.nextCursor), await ln(() => !e && H()), Ue({ groupOnly: !0 }), n || V("Connected to native CRM data.");
			} catch (t) {
				!e && H() && ut(t?.message || "INTRACOM could not load native CRM data.");
			} finally {
				!e && H() && ot(!1), !e && !p.current && (p.current = !0, a?.());
			}
		}
		return t(), () => {
			e = !0;
		};
	}, [
		s,
		H,
		T,
		a,
		zt
	]), (0, r.useEffect)(() => {
		re.current && N === "detail" && M && D && ([...re.current.querySelectorAll("[data-native-target]")].find((e) => e.dataset.nativeTarget === D)?.focus(), oe(""));
	}, [
		N,
		M,
		D
	]);
	function an() {
		return bt ? (V("A previous submission is still being checked. Select Refresh to retry."), !0) : _.current ? (V("Retry the unchanged submission before navigating or starting another command."), !0) : !1;
	}
	async function on(e = P, t = !1) {
		let n = await s.listThreads(e, { cursor: t ? A : null });
		H() && (t || yt([]), ue((e) => t ? [...e, ...n.items.filter((t) => !e.some((e) => e.id === t.id))] : n.items), j(n.nextCursor));
	}
	async function sn(e = I, t = F, n = Ae, r = Me) {
		let i = n === "hr" ? "hr" : "group", a = i === "hr" ? {
			departmentId: "HR",
			ownerId: e.ownerId
		} : e;
		try {
			let n = await s.loadToolboxBriefing({
				audience: i,
				departmentId: i === "group" ? e.departmentId : null,
				ownerId: e.ownerId,
				live: r
			});
			if (!H()) return;
			ke(n), De(null), Fe(!1), je(i), Ne(n.mode === "live"), Ue({
				...a,
				status: t,
				groupOnly: i === "group"
			}), ue([]), j(null);
		} catch (n) {
			if (!Rt(n)) throw n;
			let r = i === "group" ? e : {
				departmentId: null,
				ownerId: e.ownerId
			}, a = await s.loadToolbox(r);
			if (!H()) return;
			De(a), ke(null), Fe(!0), je("group"), Ne(!0), Ue({
				...r,
				status: t,
				groupOnly: !0
			}), await on({
				...r,
				status: t,
				groupOnly: !0
			});
		}
	}
	async function cn(e = Je) {
		let t = await s.loadParticipation(e);
		H() && ze(t);
	}
	async function ln(e = () => !0) {
		let t = await s.loadNotifications({
			kind: "all",
			limit: 1
		});
		e() && H() && ge(t.unreadCount);
	}
	async function un(e = pe, { append: t = !1 } = {}) {
		t ? be(!0) : ve(!0);
		let n = t ? O : null;
		try {
			let r = await s.loadNotifications({
				kind: e,
				limit: 50,
				cursor: n
			});
			if (!H()) return;
			fe((e) => t ? [...e, ...r.notifications] : r.notifications), ge(r.unreadCount), we(r.totalCount), k(r.nextCursor), Se(r.hasMore), me(e);
		} finally {
			H() && (t ? be(!1) : ve(!1));
		}
	}
	async function dn(e = se) {
		if (N === "detail" && M?.thread?.id) try {
			let e = await s.loadThread(M.thread.id);
			H() && Te(e);
		} catch (e) {
			if (String(e?.code) !== "P0002") throw e;
			if (!H()) return;
			Te(null), ht(null), Be("feed"), Ue({ groupOnly: !0 }), await on({ groupOnly: !0 }), V("This discussion is no longer available.");
		}
		else if (N === "feed") await on(P);
		else if (N === "departments" && We) {
			let e = {
				departmentId: We,
				groupOnly: !1
			};
			Ue(e), await on(e);
		} else N === "toolbox" ? await sn(I, F) : N === "notifications" ? await un(pe) : N === "reports" && e?.canReport && await cn(Je);
	}
	ie.current = async (e = () => !0) => {
		N === "notifications" ? await un(pe) : (await ln(e), e() && H() && await dn());
	}, C.current = async (e, t) => {
		if (!t() || !H()) return;
		if (N === "notifications") {
			await un(pe);
			return;
		}
		if (ln(t).catch(() => {}), !t() || !H()) return;
		if (N === "detail") {
			if (M?.thread?.id !== e.thread_id || _.current?.command?.threadId === e.thread_id) return;
			try {
				let n = await s.loadThread(e.thread_id);
				if (!t() || !H()) return;
				Te(n);
			} catch (e) {
				if (String(e?.code) !== "P0002") throw e;
				if (!t() || !H()) return;
				Te(null), ht(null), Be("feed"), Ue({ groupOnly: !0 }), await on({ groupOnly: !0 }), V("This discussion is no longer available.");
			}
			return;
		}
		let n = P;
		if (N === "departments" && We) n = {
			departmentId: We,
			groupOnly: !1
		};
		else if (N === "toolbox") {
			if (!Pe) {
				await sn(I, F, Ae, Me);
				return;
			}
			let e = await s.loadToolbox(I);
			if (!t() || !H()) return;
			De(e), n = {
				...I,
				status: F,
				groupOnly: !0
			};
		} else if (N !== "feed") return;
		let r = await s.listThreads(n);
		t() && H() && (N !== "feed" && Ue(n), ue(r.items), j(r.nextCursor));
	}, (0, r.useEffect)(() => {
		if (typeof i?.subscribePrivateTopic != "function" || !o) return;
		let e = !1, t = i.subscribePrivateTopic("chatroom:user:" + o, (t) => {
			if (t?.kind !== "intracom" || typeof t.thread_id != "string" || !Number.isSafeInteger(t.event_version) || t.event_version < 1 || !["activity", "personal-state"].includes(t.change_type) || e || !H()) return;
			let n = ae.current;
			n.latestEvent = t, n.running ? n.pending = !0 : (n.running = !0, (async () => {
				try {
					do
						n.pending = !1, await C.current?.(n.latestEvent, () => !e && H());
					while (n.pending && !e && H());
				} catch {
					!e && H() && V("A live discussion update could not be loaded. Select Refresh to reconcile.");
				} finally {
					n.running = !1;
				}
			})());
		}, {
			userId: o,
			workspaceId: n,
			onReconnect: () => {
				ie.current?.(() => !e && H()).catch(() => {
					!e && H() && V("Live updates reconnected, but the latest portal data could not be refreshed. Select Refresh to reconcile.");
				});
			}
		});
		return () => {
			e = !0, t?.(), ae.current = {
				running: !1,
				pending: !1,
				latestEvent: null
			};
		};
	}, [
		i,
		o,
		n,
		H
	]);
	function fn(e) {
		let t = Object.fromEntries(new FormData(e));
		return "mentions" in t && (t.mentions = t.mentions ? [t.mentions] : []), "tags" in t && (t.tags = t.tags.split(",").map((e) => e.trim()).filter(Boolean)), t;
	}
	async function pn(e, t, n = null, r = {}) {
		let i = e === "create" ? null : n || M?.thread;
		if (e !== "create" && !i) throw Error("Open a discussion before updating it.");
		if (!_.current && f.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Select Refresh after receipt recovery is available before submitting another command.");
		let a = JSON.stringify([
			e,
			i?.id ?? null,
			i?.version ?? null,
			t
		]);
		if (_.current && _.current.key !== a) throw Error("A previous command has an uncertain outcome. Retry the same submission before making another change.");
		let o = !!_.current;
		if (!_.current) {
			let n = {
				requestId: globalThis.crypto.randomUUID(),
				threadId: i?.id ?? null,
				expectedVersion: i?.version ?? null,
				action: e,
				record: t
			};
			_.current = {
				key: a,
				command: n
			}, f.remember(n.requestId) || V("This browser could not save the recovery reference. Keep this tab open until the submission is confirmed.");
		}
		let c;
		try {
			c = await s.submit(_.current.command);
		} catch (e) {
			throw !o && /^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(String(e?.code || "")) && (f.clear(_.current.command.requestId), _.current = null), e;
		}
		f.clear(_.current.command.requestId), _.current = null;
		let l = {
			follow: "Following this discussion.",
			unfollow: "Stopped following this discussion.",
			"mark-read": t.notificationId ? "Notification marked as read." : "Discussion marked as read.",
			"mark-unread": t.notificationId ? "Notification marked as unread." : "Discussion marked as unread.",
			attach: "Attachment added."
		};
		if (V(l[e] || "Saved to CRM."), pt({}), c.deletedThreadIds?.length) {
			ue((e) => e.filter((e) => !c.deletedThreadIds.includes(e.id))), Te(null), ht(null), yt([]), _t(!1), Be("feed"), V("Deleted " + c.deletedThreadIds.length + " discussion(s).");
			let e = N === "detail" ? { groupOnly: !0 } : P;
			Ue(e);
			try {
				await on(e);
			} catch {
				V("Deletion saved. Refresh to reload the discussion feed.");
			}
			ln().catch(() => {});
		} else if (e === "rename" && (ht(null), V("Thread renamed."), N !== "detail")) try {
			await on(P);
		} catch {
			V("Rename saved. Refresh to reload the discussion feed.");
		}
		else if (t.notificationId && !r.keepPage && ln().catch(() => {}), r.keepPage) await un(pe);
		else if (r.keepDetail) try {
			let e = await s.loadThread(c.threadId);
			H() && Te(e);
		} catch {
			H() && V("Attachment saved to CRM. Refresh to load the attachment list.");
		}
		else {
			Be("detail"), Te(null), ct(!0);
			try {
				let e = await s.loadThread(c.threadId);
				H() && Te(e);
			} catch {
				H() && (Be("feed"), ue([]), j(null), V("Saved to CRM. Refresh to load the committed record."));
			} finally {
				H() && ct(!1);
			}
		}
	}
	async function mn(e, t, n) {
		if (x.current || !H()) throw Error("Another INTRACOM action is still processing.");
		let r = _.current;
		if (r && (r.command.action !== "attach" || r.command.record?.attachmentId !== t)) throw Error("Retry the previous INTRACOM submission before adding another file.");
		if (!r && f.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Refresh before attaching another file.");
		x.current = !0, z(!0), V("");
		try {
			let i = n, a;
			if (r) i = {
				...n,
				version: r.command.expectedVersion
			}, a = r.command.record;
			else {
				let r = await s.loadThread(n.id);
				if (!H()) throw Error("INTRACOM session changed.");
				i = r.thread, a = await c.upload(n.id, e, t);
			}
			await pn("attach", a, i, { keepDetail: !0 });
		} catch (e) {
			throw H() && e?.code === "PT409" ? V("The discussion changed. Retry the attachment to use the latest version.") : H() && V(e?.message || "Attachment upload failed."), e;
		} finally {
			x.current = !1, H() && z(!1);
		}
	}
	async function hn(e, t = "") {
		if (!x.current && H()) {
			x.current = !0, z(!0), V("");
			try {
				await e();
			} catch (e) {
				if (H()) {
					let n = String(e?.code || ""), r = e?.message || "INTRACOM request failed.";
					[
						"42501",
						"28000",
						"P0002"
					].includes(n) ? (ce(null), Te(null), ue([]), j(null), ze(null), De(null), ke(null), je("group"), Ne(!1), Fe(!1), Le(!1), Be("feed"), Ue({ groupOnly: !0 }), _.current = null, V(r)) : t ? pt((e) => ({
						...e,
						[t]: r
					})) : V(r);
				}
			} finally {
				x.current = !1, H() && z(!1);
			}
		}
	}
	function gn(e, t = "") {
		an() || hn(async () => {
			if (pt({}), ht(null), yt([]), _t(!1), Be(e), e !== "toolbox" && Le(!1), e === "feed") {
				He("All Departments");
				let e = { groupOnly: !0 };
				Ue(e), await on(e);
			} else e === "toolbox" ? await sn(I, F) : e === "notifications" ? await un("all") : e === "departments" ? (Ge(""), ue([]), j(null)) : e === "new" ? (t && Ze(t), $e(""), tt("")) : e === "reports" && se?.canReport && await cn(Je);
		});
	}
	function _n(e) {
		an() || hn(async () => {
			ht(null), yt([]), _t(!1), He(e);
			let t = { groupOnly: e === "All Departments" };
			if (e === "My Department") {
				if (!Zt?.departmentId) {
					Ue(t), ue([]), j(null);
					return;
				}
				t = {
					departmentId: Zt.departmentId,
					groupOnly: !1
				};
			} else e === "Assigned to Me" ? t = {
				ownerId: Zt?.id || "",
				groupOnly: !1
			} : e === "Closed" && (t = {
				status: "Closed",
				groupOnly: !1
			});
			Ue(t), await on(t);
		});
	}
	function vn(e) {
		an() || hn(async () => {
			Ge(e), Be("departments");
			let t = {
				departmentId: e,
				groupOnly: !1
			};
			Ue(t), await on(t);
		});
	}
	function yn(e) {
		an() || (Ke(e), (N !== "toolbox" || Pe) && hn(async () => {
			let t = {
				...I,
				status: e,
				groupOnly: !0
			};
			Ue(t), await on(t);
		}));
	}
	function bn(e) {
		an() || hn(async () => {
			await sn(I, F, Ae, e);
		});
	}
	function xn(e) {
		Sn("toolbox-settings", e);
	}
	function Sn(e, t) {
		t.preventDefault();
		let n = fn(t.currentTarget);
		_.current && ![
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
		].includes(e) ? an() : hn(async () => {
			if (e === "filter") {
				let e = {
					...n,
					groupOnly: !n.departmentId && Ve === "All Departments"
				};
				if (Ve === "My Department") {
					if (!Zt?.departmentId) {
						ue([]), j(null);
						return;
					}
					e = {
						...e,
						departmentId: Zt.departmentId
					};
				} else Ve === "Assigned to Me" ? e = {
					...e,
					ownerId: Zt?.id || ""
				} : Ve === "Closed" && (e = {
					...e,
					status: "Closed"
				});
				Ue(e), await on(e);
			} else if (e === "toolbox") {
				let e = n.audience === "hr" ? "hr" : "group", t = {
					departmentId: e === "group" && n.departmentId || null,
					ownerId: n.ownerId || null
				};
				qe(t), je(e), await sn(t, F, e, !1);
			} else if (e === "toolbox-settings") {
				let e = At.filter((e) => !!n["workday" + e.id]).map((e) => e.id);
				await s.saveToolboxSettings({
					scheduleTime: n.scheduleTime,
					workdays: e
				}), await sn(I, F, Ae, Me), V("Morning briefing schedule saved.");
			} else if (e === "report") {
				let e = {
					start: n.start,
					end: n.end,
					departmentId: n.departmentId || null,
					company: n.company || null
				};
				Ye(e), await cn(e);
			} else await pn(e, n);
		}, e);
	}
	function Cn() {
		bt || f.pending().length > 0 ? hn(async () => {
			if (!await zt() || !H()) return;
			let e = await s.loadDirectory();
			H() && (ce(e), await dn(e));
		}) : an() || hn(async () => {
			let e = await s.loadDirectory();
			H() && (ce(e), await dn(e), V("Native CRM data refreshed."));
		});
	}
	function wn(e, t = "") {
		an() || hn(async () => {
			ht(null), yt([]), _t(!1), ct(!0), Le(!1), nt(""), it("");
			try {
				let n = await s.loadThread(e);
				if (!H()) return;
				Te(n), Be("detail"), oe(t || ""), n.personalState?.isUnread && await pn("mark-read", {}, n.thread);
			} finally {
				H() && ct(!1);
			}
		});
	}
	function Tn(e, t) {
		an() || hn(async () => {
			let n = await s.loadThread(e.threadId);
			H() && await pn(t ? "mark-read" : "mark-unread", { notificationId: e.id }, n.thread, { keepPage: !0 });
		});
	}
	function En(e) {
		an() || hn(async () => {
			ct(!0);
			try {
				let t = await s.loadThread(e.threadId);
				if (!H() || e.isUnread && (await pn("mark-read", { notificationId: e.id }, t.thread, { keepPage: !0 }), !H() || (t = await s.loadThread(e.threadId), !H())) || t.personalState?.isUnread && (await pn("mark-read", {}, t.thread, { keepPage: !0 }), !H() || (t = await s.loadThread(e.threadId), !H()))) return;
				Te(t), Be("detail"), oe(qt(e));
			} finally {
				H() && ct(!1);
			}
		});
	}
	(0, r.useEffect)(() => {
		if (St) {
			if (at || bt || !se || !H()) return;
			w.current = !0, wt(null), En(St);
		} else Tt && !w.current && !at && !bt && se && H() && (w.current = !0, En(Tt));
	}, [
		St,
		Tt,
		at,
		bt,
		se,
		H
	]);
	function Dn() {
		an() || hn(async () => {
			await on(P, !0);
		});
	}
	function On() {
		an() || !xe || ye || hn(async () => {
			await un(pe, { append: !0 });
		});
	}
	function kn(e) {
		Sn("toolbox", e);
	}
	function An(e) {
		Sn("report", e);
	}
	(0, r.useEffect)(() => {
		if (!mt?.targets) return;
		let e = re.current?.querySelector("[data-native-form=\"thread-management\"]");
		e?.scrollIntoView({ block: "nearest" }), e?.querySelector("input, button")?.focus();
	}, [mt?.targets]);
	function jn(e, t) {
		an() || R || !t.length || (pt({}), ht({
			action: e,
			targets: t,
			title: t[0].title
		}));
	}
	function Mn(e) {
		yt((t) => t.includes(e) ? t.filter((t) => t !== e) : t.length < 50 ? [...t, e] : t);
	}
	function Nn() {
		if (!mt) return null;
		let { action: e, targets: t, title: n } = mt, i = e === "rename";
		return (0, r.createElement)(h, {
			title: i ? "Rename thread" : t.length === 1 ? "Delete thread" : "Delete selected threads",
			description: i ? "Change the title without altering the discussion content." : "Remove the selected discussions from the portal. Their history is retained."
		}, (0, r.createElement)("form", {
			className: "ic-form",
			"data-native-form": "thread-management",
			onSubmit: (r) => {
				r.preventDefault();
				let a = i ? { title: n.trim() } : e === "delete-batch" ? { targets: t.map((e) => ({
					id: e.id,
					version: e.version
				})) } : {};
				hn(() => pn(e, a, t[0]), "thread-management");
			}
		}, i ? (0, r.createElement)(Bt, {
			name: "thread-title",
			label: "Thread title",
			value: n,
			required: !0,
			onChange: (e) => {
				_.current || ht((t) => ({
					...t,
					title: e.target.value
				}));
			}
		}) : (0, r.createElement)("ul", null, t.map((e) => (0, r.createElement)("li", { key: e.id }, e.reference + " · " + e.title))), dt["thread-management"] ? (0, r.createElement)("p", {
			className: "ic-form-error",
			role: "alert"
		}, dt["thread-management"]) : null, (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			disabled: R || !!_.current,
			onClick: () => ht(null)
		}, "Cancel"), (0, r.createElement)(u, {
			type: "submit",
			variant: i ? "primary" : "danger",
			disabled: R || i && !n.trim()
		}, (0, r.createElement)(l, {
			name: i ? "pencil" : "trash-2",
			size: 16
		}), i ? "Save title" : "Confirm delete (" + t.length + ")"))));
	}
	function Pn(e = le) {
		return (0, r.createElement)(Wt, {
			items: e,
			people: Yt,
			departments: Gt,
			onOpen: wn,
			onManage: N === "feed" ? jn : null,
			selectionMode: N === "feed" && gt,
			selectedIds: vt,
			onSelect: Mn,
			busy: R
		});
	}
	function Fn() {
		let e = le.filter((e) => e.actions?.includes("delete")), t = e.filter((e) => vt.includes(e.id)), n = ne.map((e) => ({
			status: e,
			count: le.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: "Find discussions, track active work and keep cross-team actions moving.",
			actions: Qt.length > 0 ? (0, r.createElement)(u, {
				variant: "primary",
				onClick: () => gn("new")
			}, (0, r.createElement)(l, {
				name: "plus",
				size: 16
			}), "New thread") : null
		}), (0, r.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Discussion feed views"
		}, (0, r.createElement)("div", { className: "ic-ui-section-nav__list" }, kt.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: Ve === e ? "secondary" : "ghost",
			className: "ic-ui-section-nav__item",
			"aria-current": Ve === e ? "page" : void 0,
			onClick: () => _n(e)
		}, e)))), (0, r.createElement)("div", { className: "ic-metric-row" }, n.map((e) => (0, r.createElement)(u, {
			key: e.status,
			variant: P.status === e.status ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => {
				if (an()) return;
				let t = {
					...P,
					status: P.status === e.status ? "" : e.status
				};
				Ue(t), hn(() => on(t));
			}
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e.status), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, e.count)))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)(Ut, {
			key: Ve + ":" + JSON.stringify(P),
			kind: "filter",
			onSubmit: (e) => Sn("filter", e),
			error: dt.filter,
			busy: R,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(Bt, {
			name: "query",
			label: "Search",
			value: P.query || "",
			placeholder: "Search discussions…"
		}), (0, r.createElement)(W, {
			name: "departmentId",
			label: "Department",
			options: Gt,
			value: P.departmentId || "",
			emptyLabel: "All departments"
		}), (0, r.createElement)(W, {
			name: "type",
			label: "Type",
			options: ee,
			value: P.type || "",
			emptyLabel: "All types"
		}), (0, r.createElement)(W, {
			name: "priority",
			label: "Priority",
			options: te,
			value: P.priority || "",
			emptyLabel: "All priorities"
		}), (0, r.createElement)(W, {
			name: "status",
			label: "Status",
			options: ne,
			value: P.status || "",
			emptyLabel: "All statuses"
		}), (0, r.createElement)(W, {
			name: "ownerId",
			label: "Owner",
			options: Yt,
			value: P.ownerId || "",
			emptyLabel: "All owners"
		}), (0, r.createElement)(Bt, {
			name: "start",
			label: "From",
			value: P.start || "",
			type: "date"
		}), (0, r.createElement)(Bt, {
			name: "end",
			label: "To",
			value: P.end || "",
			type: "date"
		}), (0, r.createElement)(W, {
			name: "sort",
			label: "Sort",
			options: Mt,
			value: P.sort || "latest"
		})))), e.length > 0 ? (0, r.createElement)("div", { className: "ic-inline-actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			disabled: R,
			onClick: () => {
				_t(!gt), yt([]);
			}
		}, gt ? "Cancel selection" : "Select threads"), gt ? (0, r.createElement)(u, {
			variant: "secondary",
			disabled: R,
			onClick: () => yt(e.slice(0, 50).map((e) => e.id))
		}, "Select visible (up to 50)") : null, gt ? (0, r.createElement)(u, {
			variant: "danger",
			disabled: R || !t.length,
			onClick: () => jn("delete-batch", t)
		}, (0, r.createElement)(l, {
			name: "trash-2",
			size: 16
		}), "Delete selected (" + t.length + ")") : null) : null, Pn(), A ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			onClick: Dn,
			disabled: R
		}, (0, r.createElement)(l, {
			name: "chevron-right",
			size: 16
		}), "Load more")) : null);
	}
	function In() {
		return $t ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Create a persistent discussion in an available native workspace."
		}), (0, r.createElement)(h, { title: "Discussion details" }, (0, r.createElement)(Ut, {
			kind: "create",
			onSubmit: (e) => Sn("create", e),
			error: dt.create,
			busy: R,
			submitLabel: "Publish thread",
			submitIcon: "send"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(W, {
			name: "type",
			label: "Type",
			options: ee,
			value: "Topic"
		}), (0, r.createElement)(W, {
			name: "departmentId",
			label: "Owning workspace",
			options: Qt,
			value: $t,
			onChange: (e) => {
				Ze(e.target.value), $e(""), tt("");
			}
		}), (0, r.createElement)(W, {
			name: "priority",
			label: "Priority",
			options: te,
			value: "Normal"
		}), (0, r.createElement)(W, {
			name: "ownerId",
			label: "Owner (optional)",
			options: nn($t),
			value: Qe,
			emptyLabel: "Unassigned",
			onChange: (e) => $e(e.target.value)
		}), (0, r.createElement)(Bt, {
			name: "targetDate",
			label: "Target date",
			type: "date"
		})), (0, r.createElement)(Bt, {
			name: "title",
			label: "Title",
			required: !0
		}), (0, r.createElement)(Vt, {
			name: "body",
			label: "Description"
		}), (0, r.createElement)(Ht, null, (0, r.createElement)(Bt, {
			name: "tags",
			label: "Tags (comma separated)"
		}), (0, r.createElement)(Bt, {
			name: "nextAction",
			label: "Next action"
		}), (0, r.createElement)(W, {
			name: "mentions",
			label: "Mention participant",
			options: rn($t),
			value: et,
			emptyLabel: "No mention",
			onChange: (e) => tt(e.target.value)
		}), (0, r.createElement)(Bt, {
			name: "relatedThreadId",
			label: "Related thread ID (optional)"
		})), (0, r.createElement)("p", { className: "ic-audience-note" }, $t === "HR" ? "Restricted HR workspace" : "Visible to APSGroup members")))) : (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Start a discussion in an available workspace."
		}), (0, r.createElement)(v, {
			title: "No posting workspace available",
			description: "This account does not have a native posting workspace in the current directory projection."
		}));
	}
	function Ln() {
		if (st || !M) return (0, r.createElement)(y, { label: "Loading discussion details…" });
		let e = M.thread, t = new Set(M.actions || []), n = (e) => t.has(e), i = M.personalState || {}, a = e.status === "Closed", o = M.replies.filter((e) => !e.hidden), s = Gt.filter((t) => t.id !== e.department_id && t.id === "HR" == (e.department_id === "HR")), d = M.resolutions.at(-1), f = (t) => M.canReassign ? (0, r.createElement)(W, {
			id: "ic-native-" + t + "-ownerId",
			name: "ownerId",
			label: "Owner",
			options: nn(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Unassigned"
		}) : null;
		return (0, r.createElement)("div", {
			className: "ic-page-stack",
			key: e.id + ":" + e.version
		}, (0, r.createElement)("div", { className: "ic-detail-back" }, (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => gn("feed")
		}, (0, r.createElement)(l, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, r.createElement)(g, {
			eyebrow: e.reference + " / " + tn(e.department_id),
			title: e.title,
			description: "Review the original post, replies and recorded workflow activity.",
			actions: (0, r.createElement)("div", { className: "ic-inline-actions" }, n("rename") ? (0, r.createElement)(u, {
				variant: "secondary",
				disabled: R,
				onClick: () => jn("rename", [e])
			}, (0, r.createElement)(l, {
				name: "pencil",
				size: 15
			}), "Rename") : null, n("delete") ? (0, r.createElement)(u, {
				variant: "danger",
				disabled: R,
				onClick: () => jn("delete", [e])
			}, (0, r.createElement)(l, {
				name: "trash-2",
				size: 15
			}), "Delete") : null, M.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => hn(() => pn(i.isFollowing ? "unfollow" : "follow", {}, e)),
				disabled: R
			}, (0, r.createElement)(l, {
				name: "bookmark",
				size: 15
			}), i.isFollowing ? "Following" : "Follow") : null, M.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => hn(() => pn(i.isUnread ? "mark-read" : "mark-unread", {}, e)),
				disabled: R
			}, (0, r.createElement)(l, {
				name: i.isUnread ? "mail-check" : "mail",
				size: 15
			}), i.isUnread ? "Mark read" : "Mark unread") : null, n("pin") ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => hn(() => pn("pin", {})),
				disabled: R
			}, (0, r.createElement)(l, {
				name: "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread") : null)
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Author: " + Lt(e.author_id, e.author_snapshot, Yt)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Owner: " + Lt(e.owner_id, null, Yt)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Due: " + (e.target_date || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + tn(e.department_id) + " · " + e.thread_type + " · " + e.priority + " · " + e.status), a ? (0, r.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : null, (0, r.createElement)("div", { className: "ic-detail-layout" }, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: "Thread overview" }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, It(e.created_at))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, It(e.last_activity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, Lt(e.owner_id, null, Yt))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.target_date || "Not set"))), (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(U, { value: e.body })), e.related_thread_id ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => wn(e.related_thread_id)
		}, "Open related thread") : null, e.next_action ? (0, r.createElement)("p", { className: "ic-next-action" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.next_action) : null, e.waiting_on ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waiting_on + " for " + e.waiting_for + " · Since " + Ft(e.waiting_since)) : null, M.revisionCount ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Edited · " + M.revisionCount + " prior revision(s)") : null), M.attachments?.length || n("attach") ? (0, r.createElement)(Et, {
			threadId: e.id,
			attachments: M.attachments || [],
			canUpload: !!c && n("attach") && !a,
			service: c,
			onUpload: (t, n) => mn(t, n, e)
		}) : null, d ? (0, r.createElement)(h, { title: "Latest resolution" }, (0, r.createElement)(m, { status: d.outcome }), (0, r.createElement)("p", null, d.summary), d.duplicateThreadId ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => wn(d.duplicateThreadId)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(Jt, {
			detail: M,
			people: Yt
		}), (0, r.createElement)(h, {
			title: "Resolution history",
			description: "Recorded outcomes for this discussion."
		}, M.resolutions.length ? M.resolutions.map((e) => (0, r.createElement)("article", {
			key: e.version,
			className: "ic-resolution-entry",
			tabIndex: -1,
			"data-native-target": String(e.version)
		}, (0, r.createElement)("strong", null, e.outcome + " · " + It(e.closedAt)), (0, r.createElement)("p", null, e.summary), e.credited ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Credited: " + e.credited.name) : null)) : (0, r.createElement)(v, {
			title: "No resolution recorded",
			description: "A resolution will appear here when the thread is closed."
		}))), (0, r.createElement)("aside", { className: "ic-detail-aside" }, (0, r.createElement)(h, { title: "Discussion" }, (0, r.createElement)("p", { className: "ic-muted-copy" }, o.length + " visible replies"), o.length ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Replies are shown in the activity timeline.") : (0, r.createElement)(v, {
			title: "No replies yet",
			description: "Replies will appear here after they are posted."
		})), n("reply") && !a ? (0, r.createElement)(h, { title: "Post a reply" }, (0, r.createElement)(Ut, {
			kind: "reply",
			onSubmit: (e) => Sn("reply", e),
			error: dt.reply,
			busy: R,
			submitLabel: "Post reply",
			submitIcon: "send"
		}, (0, r.createElement)(Vt, {
			id: "ic-native-reply-body",
			name: "body",
			label: "Reply"
		}), (0, r.createElement)(W, {
			name: "quotedReplyId",
			label: "Quote reply",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "No quote"
		}), (0, r.createElement)(W, {
			name: "mentions",
			label: "Mention participant",
			options: rn(e.department_id),
			emptyLabel: "No mention"
		}))) : null, n("edit") ? (0, r.createElement)(h, { title: "Edit description" }, (0, r.createElement)(Ut, {
			kind: "edit",
			onSubmit: (e) => Sn("edit", e),
			error: dt.edit,
			busy: R,
			submitLabel: "Save revision"
		}, (0, r.createElement)(Vt, {
			id: "ic-native-edit-body",
			name: "body",
			label: "Description",
			value: e.body
		}))) : null, n("hide-reply") && o.length ? (0, r.createElement)(h, { title: "Moderate reply" }, (0, r.createElement)(Ut, {
			kind: "hide-reply",
			onSubmit: (e) => Sn("hide-reply", e),
			error: dt["hide-reply"],
			busy: R,
			submitLabel: "Hide reply"
		}, (0, r.createElement)(W, {
			name: "replyId",
			label: "Reply to moderate",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "Choose reply",
			required: !0
		}), (0, r.createElement)(Vt, {
			name: "reason",
			label: "Moderation reason"
		}))) : null, n("update") ? (0, r.createElement)(h, { title: "Update workflow" }, (0, r.createElement)(Ut, {
			kind: "update",
			onSubmit: (e) => Sn("update", e),
			error: dt.update,
			busy: R,
			submitLabel: "Save progress"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(W, {
			id: "ic-native-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(W, {
			id: "ic-native-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), f("update"), (0, r.createElement)(Bt, {
			id: "ic-native-update-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}), (0, r.createElement)(Bt, {
			name: "nextAction",
			label: "Next action",
			value: e.next_action || ""
		}), (0, r.createElement)(Bt, {
			name: "waitingOn",
			label: "Waiting on",
			value: e.waiting_on || ""
		}), (0, r.createElement)(Bt, {
			name: "waitingFor",
			label: "Input needed",
			value: e.waiting_for || ""
		})))) : null, n("transfer") ? (0, r.createElement)(h, { title: "Transfer workspace" }, (0, r.createElement)(Ut, {
			kind: "transfer",
			onSubmit: (e) => Sn("transfer", e),
			error: dt.transfer,
			busy: R,
			submitLabel: "Transfer thread",
			submitIcon: "arrow-left-right"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(W, {
			id: "ic-native-transfer-departmentId",
			name: "departmentId",
			label: "Destination workspace",
			options: s,
			value: en,
			emptyLabel: "Choose destination",
			onChange: (e) => {
				nt(e.target.value), it("");
			},
			required: !0
		}), (0, r.createElement)(W, {
			id: "ic-native-transfer-ownerId",
			name: "ownerId",
			label: "Destination owner",
			options: nn(en),
			value: rt,
			emptyLabel: "Destination triage queue",
			onChange: (e) => it(e.target.value)
		})))) : null, n("request-close") ? (0, r.createElement)(h, { title: "Request closure" }, (0, r.createElement)(Ut, {
			kind: "request-close",
			onSubmit: (e) => Sn("request-close", e),
			error: dt["request-close"],
			busy: R,
			submitLabel: "Request closure"
		}, (0, r.createElement)(W, {
			id: "ic-native-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(Vt, {
			id: "ic-native-request-close-summary",
			name: "summary",
			label: "Proposed resolution"
		}))) : null, n("close") ? (0, r.createElement)(h, { title: "Close discussion" }, (0, r.createElement)(Ut, {
			kind: "close",
			onSubmit: (e) => Sn("close", e),
			error: dt.close,
			busy: R,
			submitLabel: "Close thread"
		}, (0, r.createElement)(W, {
			id: "ic-native-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(Vt, {
			id: "ic-native-close-summary",
			name: "summary",
			label: "Resolution summary"
		}), (0, r.createElement)(Bt, {
			name: "duplicateThreadId",
			label: "Canonical duplicate thread ID"
		}), (0, r.createElement)(W, {
			name: "creditedId",
			label: "Credited employee",
			options: rn(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(Bt, {
			name: "overrideReason",
			label: "Attribution override reason"
		}))) : null, n("request-reopen") ? (0, r.createElement)(h, { title: "Request reopening" }, (0, r.createElement)(Ut, {
			kind: "request-reopen",
			onSubmit: (e) => Sn("request-reopen", e),
			error: dt["request-reopen"],
			busy: R,
			submitLabel: "Request reopening"
		}, (0, r.createElement)(Vt, {
			id: "ic-native-request-reopen-reason",
			name: "reason",
			label: "Reason for requesting reopening"
		}))) : null, n("reopen") ? (0, r.createElement)(h, { title: "Reopen discussion" }, (0, r.createElement)(Ut, {
			kind: "reopen",
			onSubmit: (e) => Sn("reopen", e),
			error: dt.reopen,
			busy: R,
			submitLabel: "Reopen thread",
			submitIcon: "rotate-ccw"
		}, (0, r.createElement)(Vt, {
			id: "ic-native-reopen-reason",
			name: "reason",
			label: "Reopening reason"
		}), f("reopen"), (0, r.createElement)(Bt, {
			id: "ic-native-reopen-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}))) : null)));
	}
	function Rn() {
		return Ee ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Live workload counts from the native discussion repository. Scheduled snapshots are not available."
		}), (0, r.createElement)(h, {
			title: "Workload scope",
			description: "Filter live counts and the selected status queue."
		}, (0, r.createElement)(Ut, {
			kind: "toolbox",
			onSubmit: kn,
			error: dt.toolbox,
			busy: R,
			submitLabel: "Apply scope",
			submitIcon: "activity"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(W, {
			name: "departmentId",
			label: "Workspace",
			options: Gt.filter((e) => e.id !== "HR"),
			value: I.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(W, {
			name: "ownerId",
			label: "Owner",
			options: Yt,
			value: I.ownerId || "",
			emptyLabel: "All owners"
		})))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ne.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: F === e ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => yn(e),
			disabled: R
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), " · ", (0, r.createElement)("strong", { className: "ic-metric-card__value" }, Ee.counts?.[e] ?? 0)))), (0, r.createElement)("div", { className: "ic-metric-row" }, [
			["High priority", Ee.highPriority ?? 0],
			["Due / overdue", Ee.dueOrOverdue ?? 0],
			["Unassigned", Ee.unassigned ?? 0]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)("strong", { className: "ic-metric-card__value" }, t)))), (0, r.createElement)(h, { title: F + " queue" }, Pn(), A ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: Dn,
			disabled: R
		}, "Load more")) : null)) : (0, r.createElement)(y, { label: "Loading Daily Toolbox…" });
	}
	function zn(e) {
		return e.length ? (0, r.createElement)("div", { className: "ic-toolbox-list" }, e.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-toolbox-row"
		}, (0, r.createElement)("div", { className: "ic-toolbox-row__main" }, (0, r.createElement)("div", { className: "ic-toolbox-row__eyebrow" }, (0, r.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, r.createElement)(m, { status: e.status }), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority")), (0, r.createElement)("h3", { className: "ic-toolbox-row__title" }, e.title), (0, r.createElement)("div", { className: "ic-toolbox-row__meta" }, (0, r.createElement)("span", null, e.departmentName), (0, r.createElement)("span", null, "Owner: " + (e.ownerName || "Unassigned")), (0, r.createElement)("span", null, "Due: " + Ft(e.targetDate)), (0, r.createElement)("span", null, "Updated: " + It(e.lastActivity))), e.nextAction ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Next action: "), e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Waiting on: "), e.waitingOn || "Not specified", " · ", (0, r.createElement)("strong", null, "Input needed: "), e.waitingFor || "Not specified", " · ", e.waitingDays ?? 0, " day(s)") : null, e.status === "Closed" ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Resolution: "), e.resolutionSummary || e.outcome || "No summary recorded") : null), (0, r.createElement)("div", { className: "ic-toolbox-row__actions" }, e.recentlyClosed ? (0, r.createElement)(d, { tone: "success" }, "Recently closed") : null, (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => wn(e.id),
			disabled: R
		}, (0, r.createElement)(l, {
			name: "external-link",
			size: 15
		}), "Open current thread"))))) : (0, r.createElement)(v, {
			title: "No discussions in this queue",
			description: "There are no matching threads in the selected workspace and owner scope."
		});
	}
	function Bn() {
		if (Pe) return Rn();
		if (!Oe) return (0, r.createElement)(y, { label: "Loading Daily Toolbox briefing…" });
		let e = Oe, t = e.schedule, n = e.mode === "live", i = !!(e.briefingDate && e.asOf), a = Ae === "hr" ? "HR & Administration" : "All Group Workspaces", o = Ae === "hr" ? a : I.departmentId ? tn(I.departmentId) : a, s = e.rows.filter((e) => e.status === F), c = Ae === "hr" ? Yt.filter((e) => ["HR", "IT"].includes(e.departmentId)) : Yt, d;
		return d = n ? "Live workload as of " + It(e.liveAsOf) + ". Changes are reflected immediately." : e.mode === "fallback" ? "Today's scheduled briefing is pending. Showing the last successful snapshot from " + Ft(e.briefingDate) + ", captured " + It(e.asOf) + "." : "Stable snapshot captured " + It(e.asOf) + ". Thread links open the latest discussion state.", (0, r.createElement)("div", { className: "ic-page-stack" + (Ie ? " ic-toolbox-page--presentation" : "") }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Morning briefing for APSGroup workspaces, with saved status queues and live discussion links.",
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				size: "small",
				onClick: () => Le((e) => !e)
			}, (0, r.createElement)(l, {
				name: Ie ? "minimize-2" : "maximize-2",
				size: 15
			}), Ie ? "Exit presentation" : "Presentation mode")
		}), (0, r.createElement)(h, {
			title: n ? "Live workload" : e.mode === "fallback" ? "Last successful briefing" : "Morning briefing",
			description: d
		}, (0, r.createElement)("div", { className: "ic-toolbox-status" }, (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing scope"), (0, r.createElement)("strong", null, o)), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing date"), (0, r.createElement)("strong", null, e.briefingDate ? Ft(e.briefingDate) : "Not published")), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Status as of"), (0, r.createElement)("strong", null, It(n ? e.liveAsOf : e.asOf))), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Schedule"), (0, r.createElement)("strong", null, t.scheduleTime + " · Asia/Manila"))), e.lastError && t.canConfigure ? (0, r.createElement)("div", {
			className: "ic-toolbox-alert",
			role: "alert"
		}, (0, r.createElement)(l, {
			name: "alert-circle",
			size: 18
		}), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "Scheduled briefing needs attention"), (0, r.createElement)("p", null, e.lastError), (0, r.createElement)("span", null, "Last attempt: " + It(e.lastAttemptAt) + ". The scheduler retries automatically."))) : null, n && i ? (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => bn(!1),
			disabled: R
		}, (0, r.createElement)(l, {
			name: "calendar-check",
			size: 15
		}), "Return to saved briefing") : n ? null : (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => bn(!0),
			disabled: R
		}, (0, r.createElement)(l, {
			name: "activity",
			size: 15
		}), "Open live view")), (0, r.createElement)(h, {
			title: "Workload scope",
			description: "The group briefing excludes the restricted HR workspace. HR scope must be selected explicitly."
		}, (0, r.createElement)(Ut, {
			kind: "toolbox",
			onSubmit: kn,
			error: dt.toolbox,
			busy: R,
			submitLabel: "Apply scope",
			submitIcon: "sliders-horizontal"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(W, {
			name: "audience",
			label: "Briefing scope",
			options: [{
				id: "group",
				name: "All Group Workspaces"
			}, ...t.canReadHr ? [{
				id: "hr",
				name: "HR & Administration"
			}] : []],
			value: Ae
		}), Ae === "group" ? (0, r.createElement)(W, {
			name: "departmentId",
			label: "Workspace",
			options: Gt.filter((e) => !["HR", "OJT_PENDING"].includes(e.id)),
			value: I.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}) : (0, r.createElement)("div", { className: "ic-toolbox-scope-label" }, (0, r.createElement)("span", { className: "ic-ui-field__label" }, "Workspace"), (0, r.createElement)("strong", null, "HR & Administration"), (0, r.createElement)("span", null, "Restricted HR briefing")), (0, r.createElement)(W, {
			name: "ownerId",
			label: "Owner",
			options: c,
			value: I.ownerId || "",
			emptyLabel: "All owners"
		})))), t.canConfigure ? (0, r.createElement)(h, {
			title: "Morning briefing schedule",
			description: "IT can adjust the start time and workdays. The default is 7:00 a.m. Philippines time, Monday to Friday."
		}, (0, r.createElement)(Ut, {
			kind: "toolbox-settings",
			onSubmit: xn,
			error: dt["toolbox-settings"],
			busy: R,
			submitLabel: "Save schedule",
			submitIcon: "calendar-clock"
		}, (0, r.createElement)(Bt, {
			name: "scheduleTime",
			label: "Start time (Philippines time)",
			type: "time",
			value: t.scheduleTime,
			required: !0
		}), (0, r.createElement)("fieldset", { className: "ic-toolbox-workdays" }, (0, r.createElement)("legend", null, "Workdays"), At.map((e) => (0, r.createElement)("label", {
			key: e.id,
			className: "ic-check-field"
		}, (0, r.createElement)("input", {
			type: "checkbox",
			name: "workday" + e.id,
			value: String(e.id),
			defaultChecked: t.workdays.includes(e.id)
		}), e.label))))) : null, (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ne.map((t) => (0, r.createElement)(u, {
			key: t,
			variant: F === t ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => yn(t),
			disabled: R
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, t), " · ", (0, r.createElement)("strong", { className: "ic-metric-card__value" }, e.counts[t] ?? 0)))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, [
			["High priority", e.highPriority],
			["Due / overdue", e.dueOrOverdue],
			["Unassigned", e.unassigned],
			["Waiting for input", e.waitingForInput]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)("strong", { className: "ic-metric-card__value" }, t ?? 0)))), (0, r.createElement)(h, {
			title: F + " queue",
			description: jt[F]
		}, zn(s)));
	}
	function Vn() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: "Browse real native discussions in the departments available to the signed CRM account."
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, Gt.map((e) => (0, r.createElement)(u, {
			key: e.id,
			variant: We === e.id ? "primary" : "secondary",
			className: "ic-department-tile",
			onClick: () => vn(e.id),
			disabled: R
		}, (0, r.createElement)(l, {
			name: "building",
			size: 17
		}), (0, r.createElement)("span", null, e.name), (0, r.createElement)(d, { tone: e.canPost ? "success" : "neutral" }, e.canPost ? "Can post" : "Read")))), We ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, tn(We)), Qt.some((e) => e.id === We) ? (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => gn("new", We)
		}, (0, r.createElement)(l, {
			name: "plus",
			size: 15
		}), "New thread in this department") : null), ...[
			["Pinned threads", le.filter((e) => e.pinned)],
			["Active threads", le.filter((e) => !e.pinned && e.status !== "Closed")],
			["Closed threads", le.filter((e) => !e.pinned && e.status === "Closed")]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)(Wt, {
			items: t,
			people: Yt,
			departments: Gt,
			onOpen: wn
		}))), A ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: Dn,
			disabled: R
		}, "Load more")) : null) : (0, r.createElement)(v, {
			title: "Select a department",
			description: "Choose a department to view its pinned, active and closed discussions."
		}));
	}
	function Hn(e, t) {
		return (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", { key: e }, e)))), (0, r.createElement)("tbody", null, t.length ? t.map((e, t) => (0, r.createElement)("tr", { key: t }, e.map((e, t) => (0, r.createElement)("td", { key: t }, e ?? "—")))) : (0, r.createElement)("tr", null, (0, r.createElement)("td", { colSpan: e.length }, "No activity in this reporting range.")))));
	}
	function Un() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notification Inbox",
			description: "Mentions, assignments, replies and discussion lifecycle updates."
		}), (0, r.createElement)(h, {
			title: "Your notifications",
			description: he + " unread notification(s). Opening an item takes you to its exact discussion activity."
		}, (0, r.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Notification filters"
		}, (0, r.createElement)("div", { className: "ic-ui-section-nav__list" }, [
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
		].map((e) => (0, r.createElement)(u, {
			key: e.id,
			size: "small",
			variant: pe === e.id ? "primary" : "secondary",
			"aria-current": pe === e.id ? "page" : void 0,
			onClick: () => {
				pe !== e.id && hn(() => un(e.id));
			},
			disabled: R
		}, e.label)))), _e ? (0, r.createElement)(y, { label: "Loading notifications…" }) : de.length ? (0, r.createElement)("div", { className: "ic-notification-list" }, de.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-notification" + (e.isUnread ? " ic-notification--unread" : ""),
			"data-notification-id": e.id,
			"data-unread": e.isUnread ? "true" : "false"
		}, (0, r.createElement)("div", { className: "ic-notification__main" }, (0, r.createElement)("div", { className: "ic-notification__meta" }, (0, r.createElement)(d, { tone: e.isUnread ? "info" : "neutral" }, e.kind), e.isUnread ? (0, r.createElement)(d, { tone: "warning" }, "Unread") : null), (0, r.createElement)("p", { className: "ic-notification__title" }, Kt(e)), (0, r.createElement)("p", { className: "ic-notification__copy" }, e.threadReference + " · " + e.threadTitle), (0, r.createElement)("p", { className: "ic-notification__copy" }, Lt(e.actorId, e.actor, Yt) + " · " + (Nt[e.eventKind] || String(e.eventKind).replaceAll("-", " "))), (0, r.createElement)("time", {
			className: "ic-notification__time",
			dateTime: e.createdAt
		}, It(e.createdAt))), (0, r.createElement)("div", { className: "ic-notification__actions" }, (0, r.createElement)(u, {
			variant: "primary",
			size: "small",
			onClick: () => En(e),
			disabled: R
		}, "Open discussion"), (0, r.createElement)(u, {
			variant: "ghost",
			size: "small",
			onClick: () => Tn(e, e.isUnread),
			disabled: R
		}, e.isUnread ? "Mark read" : "Mark unread"))))) : (0, r.createElement)(v, {
			title: "No notifications",
			description: "New mentions, assignments, replies and lifecycle updates will appear here."
		}), de.length ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Showing " + de.length + " of " + Ce + " notification(s).") : null, xe ? (0, r.createElement)("div", { className: "ic-notification__more" }, (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: On,
			disabled: R || ye
		}, ye ? "Loading more…" : "Load more")) : null));
	}
	function Wn() {
		if (!se?.canReport) return (0, r.createElement)(v, {
			title: "Management Reports unavailable",
			description: "The native repository did not provide the reporting capability for this account."
		});
		if (!Re) return (0, r.createElement)(y, { label: "Loading Management Reports…" });
		let e = Re.people || [], t = [
			["Most Active Users", "total"],
			["Most Thread Creators", "threads"],
			["Most Replies", "replies"]
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / ANALYTICS",
			title: "Management Reports",
			description: "Published group activity. HR is excluded; office attribution and Monthly Top 3 finalization are not available."
		}), (0, r.createElement)(h, { title: "Reporting filters" }, (0, r.createElement)(Ut, {
			kind: "report",
			onSubmit: An,
			error: dt.report,
			busy: R,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(Ht, null, (0, r.createElement)(Bt, {
			name: "start",
			label: "Start",
			value: Je.start,
			type: "date",
			required: !0
		}), (0, r.createElement)(Bt, {
			name: "end",
			label: "End",
			value: Je.end,
			type: "date",
			required: !0
		}), (0, r.createElement)(W, {
			name: "departmentId",
			label: "Workspace",
			options: Gt.filter((e) => e.id !== "HR"),
			value: Je.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(W, {
			name: "company",
			label: "Company",
			options: [...new Set(Yt.map((e) => e.company).filter(Boolean))],
			value: Je.company || "",
			emptyLabel: "All companies"
		})))), (0, r.createElement)("p", { className: "ic-report-summary" }, (Re.contributors ?? 0) + " distinct contributors · Refreshed " + It(Re.refreshedAt)), (0, r.createElement)(h, { title: "Weekly activity" }, Hn([
			"Week starting",
			"Threads",
			"Replies"
		], (Re.weekly || []).map((e) => [
			e.week,
			e.threads,
			e.replies
		]))), t.map(([t, n]) => (0, r.createElement)(h, {
			key: n,
			title: t
		}, Hn([
			"Employee",
			"Threads",
			"Replies",
			"Total"
		], [...e].sort((e, t) => t[n] - e[n] || e.name.localeCompare(t.name) || String(e.author_id || "").localeCompare(String(t.author_id || ""))).map((e) => [
			e.name,
			e.threads,
			e.replies,
			e.total
		])))), (0, r.createElement)(h, { title: "Participation by Department" }, Hn([
			"Department",
			"Threads",
			"Replies",
			"Contributors"
		], (Re.departments || []).map((e) => [
			tn(e.department_id),
			e.threads,
			e.replies,
			e.contributors
		]))));
	}
	function Gn() {
		return N === "feed" ? Fn() : N === "notifications" ? Un() : N === "toolbox" ? Bn() : N === "departments" ? Vn() : N === "new" ? In() : N === "detail" ? Ln() : N === "reports" ? Wn() : (0, r.createElement)(v, { title: "Page unavailable" });
	}
	if (at && !se) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(y, { label: "Loading native INTRACOM data…" }));
	if (lt) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(b, {
		title: "Native INTRACOM could not load",
		description: lt,
		onRetry: () => E((e) => e + 1),
		retryLabel: "Retry INTRACOM"
	}));
	let Kn = N === "detail" ? { label: "Thread detail" } : Ot.find((e) => e.id === N) || Ot[0], qn = Ot.filter((e) => (e.id !== "reports" || se?.canReport) && (e.id !== "new" || Qt.length > 0));
	return (0, r.createElement)("section", {
		ref: re,
		className: "intracom ic-portal" + (N === "toolbox" && Ie ? " ic-portal--toolbox-presentation" : ""),
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native",
		"aria-busy": R ? "true" : "false"
	}, (0, r.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, r.createElement)("div", { className: "ic-portal__brand" }, (0, r.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "INTRACOM"), (0, r.createElement)("span", null, "Internal communications"))), (0, r.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, qn.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: N === e.id ? "secondary" : "ghost",
		className: "ic-portal__nav-item" + (N === e.id ? " is-active" : ""),
		"aria-current": N === e.id ? "page" : void 0,
		onClick: () => gn(e.id),
		disabled: R
	}, (0, r.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: e.icon,
		size: 18
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && he > 0 ? (0, r.createElement)("span", {
		className: "ic-portal__nav-count",
		"aria-label": he + " unread notifications"
	}, he > 99 ? "99+" : he) : null))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("span", null, Zt?.name || "Signed in employee"), (0, r.createElement)(d, { tone: "success" }, "Native CRM data"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Work Management"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, Kn.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, "Signed in as " + (Zt?.name || "employee")), (0, r.createElement)(u, {
		variant: "secondary",
		size: "small",
		onClick: Cn,
		disabled: R
	}, (0, r.createElement)(l, {
		name: "rotate-ccw",
		size: 15
	}), Xt(B)), Qt.length > 0 ? (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => gn("new"),
		disabled: R
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread") : null)), (0, r.createElement)("div", {
		className: "ic-portal__notice",
		role: "status",
		"aria-live": "polite"
	}, B || "Native CRM data · Changes are saved to the CRM."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Nn(), Gn()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Native repository integration.")));
}
function Xt(e) {
	return e === "Native CRM data refreshed." ? "Refreshed" : "Refresh";
}
// frontend/apps/Intracom/ui/IntracomApp.js
var Zt = class extends r.Component {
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
function Qt({ mode: e, props: t = {}, onReady: n }) {
	let [i, a] = (0, r.useState)(0);
	(0, r.useEffect)(() => {
		e !== "native" && n?.();
	}, [e, n]);
	function o() {
		a((e) => e + 1);
	}
	let s;
	return s = e === "demo" ? (0, r.createElement)(et, { accountId: t.accountId || "" }) : e === "native" ? (0, r.createElement)(Yt, {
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
	}, (0, r.createElement)(Zt, {
		resetKey: i,
		onRetry: o,
		onReady: n
	}, s));
}
// node_modules/scheduler/cjs/scheduler.production.js
var $t = /* @__PURE__ */ e(((e) => {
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
})), en = /* @__PURE__ */ e(((e, t) => {
	t.exports = $t();
})), tn = /* @__PURE__ */ e(((e) => {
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
})), nn = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = tn();
})), rn = /* @__PURE__ */ e(((e) => {
	var t = en(), r = n(), i = nn();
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
	var S = Object.assign, re = Symbol.for("react.element"), C = Symbol.for("react.transitional.element"), ie = Symbol.for("react.portal"), w = Symbol.for("react.fragment"), ae = Symbol.for("react.strict_mode"), T = Symbol.for("react.profiler"), E = Symbol.for("react.consumer"), D = Symbol.for("react.context"), oe = Symbol.for("react.forward_ref"), se = Symbol.for("react.suspense"), ce = Symbol.for("react.suspense_list"), le = Symbol.for("react.memo"), ue = Symbol.for("react.lazy"), de = Symbol.for("react.activity"), fe = Symbol.for("react.legacy_hidden"), pe = Symbol.for("react.memo_cache_sentinel"), me = Symbol.for("react.view_transition"), he = Symbol.for("react.recoverable"), ge = Symbol.iterator;
	function _e(e) {
		return typeof e != "object" || !e ? null : (e = ge && e[ge] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var ve = Symbol.for("react.client.reference");
	function ye(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === ve ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case w: return "Fragment";
			case T: return "Profiler";
			case ae: return "StrictMode";
			case se: return "Suspense";
			case ce: return "SuspenseList";
			case de: return "Activity";
			case me: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case ie: return "Portal";
			case D: return e.displayName || "Context";
			case E: return (e._context.displayName || "Context") + ".Consumer";
			case oe:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case le: return t = e.displayName || null, t === null ? ye(e.type) || "Memo" : t;
			case ue:
				t = e._payload, e = e._init;
				try {
					return ye(e(t));
				} catch {}
		}
		return null;
	}
	var be = Array.isArray, O = r.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, k = i.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, xe = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, Se = [], Ce = -1;
	function we(e) {
		return { current: e };
	}
	function A(e) {
		0 > Ce || (e.current = Se[Ce], Se[Ce] = null, Ce--);
	}
	function j(e, t) {
		Ce++, Se[Ce] = e.current, e.current = t;
	}
	var M = we(null), Te = we(null), Ee = we(null), De = we(null);
	function Oe(e, t) {
		switch (j(Ee, t), j(Te, e), j(M, null), t.nodeType) {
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
		A(M), j(M, e);
	}
	function ke() {
		A(M), A(Te), A(Ee);
	}
	function Ae(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, j(De, e)), t = M.current;
		var n = dp(t, e.type);
		t !== n && (j(Te, e), j(M, n));
	}
	function je(e) {
		Te.current === e && (A(M), A(Te)), De.current === e && (A(De), sh._currentValue = xe);
	}
	var Me, Ne;
	function Pe(e) {
		if (Me === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			Me = t && t[1] || "", Ne = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + Me + e + Ne;
	}
	var Fe = !1;
	function Ie(e, t) {
		if (!e || Fe) return "";
		Fe = !0;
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
			Fe = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? Pe(n) : "";
	}
	function Le(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return Pe(e.type);
			case 16: return Pe("Lazy");
			case 13: return e.child !== t && t !== null ? Pe("Suspense Fallback") : Pe("Suspense");
			case 19: return Pe("SuspenseList");
			case 0:
			case 15: return Ie(e.type, !1);
			case 11: return Ie(e.type.render, !1);
			case 1: return Ie(e.type, !0);
			case 31: return Pe("Activity");
			case 30: return Pe("ViewTransition");
			default: return "";
		}
	}
	function Re(e) {
		try {
			var t = "", n = null;
			do
				t += Le(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var ze = Object.prototype.hasOwnProperty, N = t.unstable_scheduleCallback, Be = t.unstable_cancelCallback, Ve = t.unstable_shouldYield, He = t.unstable_requestPaint, P = t.unstable_now, Ue = t.unstable_getCurrentPriorityLevel, We = t.unstable_ImmediatePriority, Ge = t.unstable_UserBlockingPriority, F = t.unstable_NormalPriority, Ke = t.unstable_LowPriority, I = t.unstable_IdlePriority, qe = t.log, Je = t.unstable_setDisableYieldValue, Ye = null, Xe = null;
	function Ze(e) {
		if (typeof qe == "function" && Je(e), Xe && typeof Xe.setStrictMode == "function") try {
			Xe.setStrictMode(Ye, e);
		} catch {}
	}
	var Qe = Math.clz32 ? Math.clz32 : tt, $e = Math.log, et = Math.LN2;
	function tt(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - ($e(e) / et | 0) | 0;
	}
	var L = 256, nt = 262144, rt = 4194304;
	function it(e) {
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
	function at(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = it(n))) : i = it(o) : i = it(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = it(n))) : i = it(o)) : i = it(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function ot(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function st(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - Qe(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function ct(e, t) {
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
	function R() {
		var e = rt;
		return rt <<= 1, !(rt & 62914560) && (rt = 4194304), e;
	}
	function z(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function B(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function V(e, t, n, r, i, a) {
		var o = e.pendingLanes;
		e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
		var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
		for (n = o & ~n; 0 < n;) {
			var u = 31 - Qe(n), d = 1 << u;
			s[u] = 0, c[u] = -1;
			var f = l[u];
			if (f !== null) for (l[u] = null, u = 0; u < f.length; u++) {
				var p = f[u];
				p !== null && (p.lane &= -536870913);
			}
			n &= ~d;
		}
		r !== 0 && lt(e, r, 0), a !== 0 && i === 0 && e.tag !== 0 && (e.suspendedLanes |= a & ~(o & ~t));
	}
	function lt(e, t, n) {
		e.pendingLanes |= t, e.suspendedLanes &= ~t;
		var r = 31 - Qe(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function ut(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - Qe(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function dt(e, t) {
		var n = t & -t;
		return n = n & 42 ? 1 : ft(n), (n & (e.suspendedLanes | t)) === 0 ? n : 0;
	}
	function ft(e) {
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
	function pt(e) {
		return e &= -e, 2 < e ? 8 < e ? e & 134217727 ? 32 : 268435456 : 8 : 2;
	}
	function mt() {
		var e = k.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function ht(e, t) {
		var n = k.p;
		try {
			return k.p = e, t();
		} finally {
			k.p = n;
		}
	}
	var gt = Math.random().toString(36).slice(2), _t = "__reactFiber$" + gt, vt = "__reactProps$" + gt, yt = "__reactContainer$" + gt, bt = "__reactEvents$" + gt, xt = "__reactListeners$" + gt, St = "__reactHandles$" + gt, Ct = "__reactResources$" + gt, wt = "__reactMarker$" + gt, Tt = "__reactLoad$" + gt;
	function Et(e) {
		delete e[_t], delete e[vt], delete e[xt], delete e[St];
	}
	function H(e) {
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
	function Dt(e) {
		if (e = e[_t] || e[yt]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function Ot(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(a(33));
	}
	function kt(e) {
		var t = e[Ct];
		return t ||= e[Ct] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function At(e) {
		e[wt] = !0;
	}
	function jt(e) {
		e[Tt] = void 0;
	}
	var Mt = /* @__PURE__ */ new Set(), Nt = {};
	function Pt(e, t) {
		Ft(e, t), Ft(e + "Capture", t);
	}
	function Ft(e, t) {
		for (Nt[e] = t, e = 0; e < t.length; e++) Mt.add(t[e]);
	}
	var It = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), Lt = {}, Rt = {};
	function zt(e) {
		return ze.call(Rt, e) ? !0 : ze.call(Lt, e) ? !1 : It.test(e) ? Rt[e] = !0 : (Lt[e] = !0, !1);
	}
	var U = !1;
	function Bt() {
		var e = U;
		return U = !1, e;
	}
	function W(e, t, n) {
		if (zt(t)) {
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
	function Vt(e, t, n) {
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
	function Ht(e, t, n, r) {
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
	function Ut(e) {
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
	function Wt(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function Gt(e, t, n) {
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
	function Kt(e) {
		if (!e._valueTracker) {
			var t = Wt(e) ? "checked" : "value";
			e._valueTracker = Gt(e, t, "" + e[t]);
		}
	}
	function qt(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Wt(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var Jt = /[\n"\\]/g;
	function Yt(e) {
		return e.replace(Jt, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function Xt(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + Ut(t)) : e.value !== "" + Ut(t) && (e.value = "" + Ut(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : Qt(e, Ut(n)) : o === "number" && e.value == t ? Qt(e, Ut(e.value)) : Qt(e, Ut(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + Ut(s) : e.removeAttribute("name");
	}
	function Zt(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				Kt(e);
				return;
			}
			n = n == null ? "" : "" + Ut(n), t = t == null ? n : "" + Ut(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), Kt(e);
	}
	function Qt(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function $t(e, t, n, r) {
		if (e = e.options, t) {
			t = {};
			for (var i = 0; i < n.length; i++) t["$" + n[i]] = !0;
			for (n = 0; n < e.length; n++) i = t.hasOwnProperty("$" + e[n].value), e[n].selected !== i && (e[n].selected = i), i && r && (e[n].defaultSelected = !0);
		} else {
			for (n = "" + Ut(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function tn(e, t, n) {
		t != null && (t = "" + Ut(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + Ut(n);
	}
	function rn(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(a(92));
				if (be(r)) {
					if (1 < r.length) throw Error(a(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = Ut(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), Kt(e);
	}
	function an(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var on = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function sn(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || on.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function cn(e, t, n) {
		if (t != null && typeof t != "object") throw Error(a(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", U = !0);
			for (var i in t) r = t[i], t.hasOwnProperty(i) && n[i] !== r && (sn(e, i, r), U = !0);
		} else for (var o in t) t.hasOwnProperty(o) && sn(e, o, t[o]);
	}
	function ln(e) {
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
	var un = /* @__PURE__ */ new Map([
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
	]), dn = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function fn(e) {
		return dn.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function pn() {}
	var mn = null;
	function hn(e) {
		return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var gn = null, _n = null;
	function vn(e) {
		var t = Dt(e);
		if (t && (e = t.stateNode)) {
			var n = e[vt] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (Xt(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + Yt("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var i = r[vt] || null;
								if (!i) throw Error(a(90));
								Xt(r, i.value, i.defaultValue, i.defaultValue, i.checked, i.defaultChecked, i.type, i.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && qt(r);
					}
					break a;
				case "textarea":
					tn(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && $t(e, !!n.multiple, t, !1);
			}
		}
	}
	var yn = !1;
	function bn(e, t, n) {
		if (yn) return e(t, n);
		yn = !0;
		try {
			return e(t);
		} finally {
			if (yn = !1, (gn !== null || _n !== null) && (Rd(), gn && (t = gn, e = _n, _n = gn = null, vn(t), e))) for (t = 0; t < e.length; t++) vn(e[t]);
		}
	}
	function xn(e, t) {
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
	var Sn = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, Cn = !1;
	if (Sn) try {
		var wn = {};
		Object.defineProperty(wn, "passive", { get: function() {
			Cn = !0;
		} }), window.addEventListener("test", wn, wn), window.removeEventListener("test", wn, wn);
	} catch {
		Cn = !1;
	}
	var Tn = null, En = null, Dn = null;
	function On() {
		if (Dn) return Dn;
		var e, t = En, n = t.length, r, i = "value" in Tn ? Tn.value : Tn.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return Dn = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function kn(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function An() {
		return !0;
	}
	function jn() {
		return !1;
	}
	function Mn(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? An : jn, this.isPropagationStopped = jn, this;
		}
		return S(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = An);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = An);
			},
			persist: function() {},
			isPersistent: An
		}), t;
	}
	var Nn = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, Pn = Mn(Nn), Fn = S({}, Nn, {
		view: 0,
		detail: 0
	}), In = Mn(Fn), Ln, Rn, zn, Bn = S({}, Fn, {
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
		getModifierState: Zn,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== zn && (zn && e.type === "mousemove" ? (Ln = e.screenX - zn.screenX, Rn = e.screenY - zn.screenY) : Rn = Ln = 0, zn = e), Ln);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : Rn;
		}
	}), Vn = Mn(Bn), Hn = Mn(S({}, Bn, { dataTransfer: 0 })), Un = Mn(S({}, Fn, { relatedTarget: 0 })), Wn = Mn(S({}, Nn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), Gn = Mn(S({}, Nn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Kn = Mn(S({}, Nn, { data: 0 })), qn = {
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
	}, Jn = {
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
	}, Yn = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function Xn(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = Yn[e]) ? !!t[e] : !1;
	}
	function Zn() {
		return Xn;
	}
	var Qn = Mn(S({}, Fn, {
		key: function(e) {
			if (e.key) {
				var t = qn[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = kn(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? Jn[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: Zn,
		charCode: function(e) {
			return e.type === "keypress" ? kn(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? kn(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), $n = Mn(S({}, Bn, {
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
	})), er = Mn(S({}, Nn, { submitter: 0 })), tr = Mn(S({}, Fn, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: Zn
	})), nr = Mn(S({}, Nn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), rr = Mn(S({}, Bn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), ir = Mn(S({}, Nn, {
		newState: 0,
		oldState: 0,
		source: 0
	})), ar = [
		9,
		13,
		27,
		32
	], or = Sn && "CompositionEvent" in window, sr = null;
	Sn && "documentMode" in document && (sr = document.documentMode);
	var cr = Sn && "TextEvent" in window && !sr, lr = Sn && (!or || sr && 8 < sr && 11 >= sr), ur = " ", dr = !1;
	function fr(e, t) {
		switch (e) {
			case "keyup": return ar.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function pr(e) {
		return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
	}
	var mr = !1;
	function hr(e, t) {
		switch (e) {
			case "compositionend": return pr(t);
			case "keypress": return t.which === 32 ? (dr = !0, ur) : null;
			case "textInput": return e = t.data, e === ur && dr ? null : e;
			default: return null;
		}
	}
	function gr(e, t) {
		if (mr) return e === "compositionend" || !or && fr(e, t) ? (e = On(), Dn = En = Tn = null, mr = !1, e) : null;
		switch (e) {
			case "paste": return null;
			case "keypress":
				if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
					if (t.char && 1 < t.char.length) return t.char;
					if (t.which) return String.fromCharCode(t.which);
				}
				return null;
			case "compositionend": return lr && t.locale !== "ko" ? null : t.data;
			default: return null;
		}
	}
	var _r = {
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
	function vr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!_r[e.type] : t === "textarea";
	}
	function yr(e, t, n, r) {
		gn ? _n ? _n.push(r) : _n = [r] : gn = r, t = qf(t, "onChange"), 0 < t.length && (n = new Pn("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var br = null, xr = null;
	function Sr(e) {
		Bf(e, 0);
	}
	function Cr(e) {
		if (qt(Ot(e))) return e;
	}
	function wr(e, t) {
		if (e === "change") return t;
	}
	var Tr = !1;
	if (Sn) {
		var Er;
		if (Sn) {
			var Dr = "oninput" in document;
			if (!Dr) {
				var Or = document.createElement("div");
				Or.setAttribute("oninput", "return;"), Dr = typeof Or.oninput == "function";
			}
			Er = Dr;
		} else Er = !1;
		Tr = Er && (!document.documentMode || 9 < document.documentMode);
	}
	function kr() {
		br && (br.detachEvent("onpropertychange", Ar), xr = br = null);
	}
	function Ar(e) {
		if (e.propertyName === "value" && Cr(xr)) {
			var t = [];
			yr(t, xr, e, hn(e)), bn(Sr, t);
		}
	}
	function jr(e, t, n) {
		e === "focusin" ? (kr(), br = t, xr = n, br.attachEvent("onpropertychange", Ar)) : e === "focusout" && kr();
	}
	function Mr(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return Cr(xr);
	}
	function Nr(e, t) {
		if (e === "click") return Cr(t);
	}
	function Pr(e, t) {
		if (e === "input" || e === "change") return Cr(t);
	}
	function Fr(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	}
	var Ir = typeof Object.is == "function" ? Object.is : Fr;
	function Lr(e, t) {
		if (Ir(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!ze.call(t, i) || !Ir(e[i], t[i])) return !1;
		}
		return !0;
	}
	function Rr(e) {
		if (e ||= typeof document < "u" ? document : void 0, e === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function zr(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function Br(e, t) {
		var n = zr(e);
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
			n = zr(n);
		}
	}
	function Vr(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? Vr(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function Hr(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = Rr(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = Rr(e.document);
		}
		return t;
	}
	function Ur(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var Wr = Sn && "documentMode" in document && 11 >= document.documentMode, Gr = null, Kr = null, qr = null, Jr = !1;
	function Yr(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		Jr || Gr == null || Gr !== Rr(r) || (r = Gr, "selectionStart" in r && Ur(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), qr && Lr(qr, r) || (qr = r, r = qf(Kr, "onSelect"), 0 < r.length && (t = new Pn("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = Gr)));
	}
	function Xr(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var Zr = {
		animationend: Xr("Animation", "AnimationEnd"),
		animationiteration: Xr("Animation", "AnimationIteration"),
		animationstart: Xr("Animation", "AnimationStart"),
		transitionrun: Xr("Transition", "TransitionRun"),
		transitionstart: Xr("Transition", "TransitionStart"),
		transitioncancel: Xr("Transition", "TransitionCancel"),
		transitionend: Xr("Transition", "TransitionEnd")
	}, Qr = {}, $r = {};
	Sn && ($r = document.createElement("div").style, "AnimationEvent" in window || (delete Zr.animationend.animation, delete Zr.animationiteration.animation, delete Zr.animationstart.animation), "TransitionEvent" in window || delete Zr.transitionend.transition);
	function ei(e) {
		if (Qr[e]) return Qr[e];
		if (!Zr[e]) return e;
		var t = Zr[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in $r) return Qr[e] = t[n];
		return e;
	}
	var ti = ei("animationend"), ni = ei("animationiteration"), ri = ei("animationstart"), ii = ei("transitionrun"), ai = ei("transitionstart"), oi = ei("transitioncancel"), si = ei("transitionend"), ci = /* @__PURE__ */ new Map(), li = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	li.push("scrollEnd");
	function ui(e, t) {
		ci.set(e, t), Pt(t, [e]);
	}
	var di = 0;
	function fi(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = yd.identifierPrefix;
		var n = di++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function pi(e) {
		if (e == null || typeof e == "string") return e;
		var t = null, n = Dd;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = e[n[r]];
			if (i != null) {
				if (i === "none") return "none";
				t = t == null ? i : t + (" " + i);
			}
		}
		return t ?? e.default;
	}
	function mi(e, t) {
		return e = pi(e), t = pi(t), t == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var hi = typeof reportError == "function" ? reportError : function(e) {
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
	}, gi = [], _i = 0, vi = 0;
	function yi() {
		for (var e = _i, t = vi = _i = 0; t < e;) {
			var n = gi[t];
			gi[t++] = null;
			var r = gi[t];
			gi[t++] = null;
			var i = gi[t];
			gi[t++] = null;
			var a = gi[t];
			if (gi[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && Ci(n, i, a);
		}
	}
	function bi(e, t, n, r) {
		gi[_i++] = e, gi[_i++] = t, gi[_i++] = n, gi[_i++] = r, vi |= r, e.lanes |= r, e = e.alternate, e !== null && (e.lanes |= r);
	}
	function xi(e, t, n, r) {
		return bi(e, t, n, r), wi(e);
	}
	function Si(e, t) {
		return bi(e, null, null, t), wi(e);
	}
	function Ci(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, r = a.alternate, r !== null && (r.childLanes |= n), a.tag === 22 && (e = a.stateNode, e === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - Qe(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function wi(e) {
		if (50 < Od) throw Od = 0, kd = null, Error(a(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var Ti = {};
	function Ei(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function Di(e, t, n, r) {
		return new Ei(e, t, n, r);
	}
	function Oi(e) {
		return e = e.prototype, !(!e || !e.isReactComponent);
	}
	function ki(e, t) {
		var n = e.alternate;
		return n === null ? (n = Di(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 1206910976, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function Ai(e, t) {
		e.flags &= 1206910978;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function ji(e, t, n, r, i, o) {
		var s = 0;
		if (r = e, typeof r == "function") Oi(r) && (s = 1);
		else if (typeof r == "string") s = qm(e, n, M.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case de: return e = Di(31, n, t, i), e.elementType = de, e.lanes = o, e;
			case w: return Mi(n.children, i, o, t);
			case ae:
				s = 8, i |= 24;
				break;
			case T: return e = Di(12, n, t, i | 2), e.elementType = T, e.lanes = o, e;
			case se: return e = Di(13, n, t, i), e.elementType = se, e.lanes = o, e;
			case ce: return e = Di(19, n, t, i), e.elementType = ce, e.lanes = o, e;
			case fe:
			case me: return e = i | 32, e = Di(30, n, t, e), e.elementType = me, e.lanes = o, e.stateNode = {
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
					case ue:
						s = 16, r = null;
						break a;
				}
				s = 29, n = Error(a(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = Di(s, n, t, i), t.elementType = e, t.type = r, t.lanes = o, t;
	}
	function Mi(e, t, n, r) {
		return e = Di(7, e, r, t), e.lanes = n, e;
	}
	function Ni(e, t, n) {
		return e = Di(6, e, null, t), e.lanes = n, e;
	}
	function Pi(e) {
		var t = Di(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function Fi(e, t, n) {
		return t = Di(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var Ii = /* @__PURE__ */ new WeakMap();
	function Li(e, t) {
		if (typeof e == "object" && e) {
			var n = Ii.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: Re(t)
			}, Ii.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: Re(t)
		};
	}
	var Ri = [], zi = 0, Bi = null, Vi = 0, Hi = [], Ui = 0, Wi = null, Gi = 1, Ki = "";
	function qi(e, t) {
		Ri[zi++] = Vi, Ri[zi++] = Bi, Bi = e, Vi = t;
	}
	function Ji(e, t, n) {
		Hi[Ui++] = Gi, Hi[Ui++] = Ki, Hi[Ui++] = Wi, Wi = e;
		var r = Gi;
		e = Ki;
		var i = 32 - Qe(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - Qe(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, Gi = 1 << 32 - Qe(t) + i | n << i | r, Ki = a + e;
		} else Gi = 1 << a | n << i | r, Ki = e;
	}
	function Yi(e) {
		e.return !== null && (qi(e, 1), Ji(e, 1, 0));
	}
	function Xi(e) {
		for (; e === Bi;) Bi = Ri[--zi], Ri[zi] = null, Vi = Ri[--zi], Ri[zi] = null;
		for (; e === Wi;) Wi = Hi[--Ui], Hi[Ui] = null, Ki = Hi[--Ui], Hi[Ui] = null, Gi = Hi[--Ui], Hi[Ui] = null;
	}
	function Zi(e, t) {
		Hi[Ui++] = Gi, Hi[Ui++] = Ki, Hi[Ui++] = Wi, Gi = t.id, Ki = t.overflow, Wi = e;
	}
	var Qi = null, $i = null, G = !1, ea = null, ta = !1, na = Error(a(519));
	function ra(e) {
		throw la(Li(Error(a(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), na;
	}
	function ia(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[_t] = e, t[vt] = r, n) {
			case "dialog":
				$("cancel", t), $("close", t);
				break;
			case "iframe":
			case "object":
			case "embed":
				$("load", t);
				break;
			case "video":
			case "audio":
				for (n = 0; n < Rf.length; n++) $(Rf[n], t);
				break;
			case "source":
				$("error", t);
				break;
			case "img":
			case "image":
			case "link":
				$("error", t), $("load", t);
				break;
			case "details":
				$("toggle", t);
				break;
			case "input":
				$("invalid", t), Zt(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				$("invalid", t);
				break;
			case "textarea": $("invalid", t), rn(t, r.value, r.defaultValue, r.children);
		}
		n = r.children, typeof n != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || $f(t.textContent, n) ? (r.popover != null && ($("beforetoggle", t), $("toggle", t)), r.onScroll != null && $("scroll", t), r.onScrollEnd != null && $("scrollend", t), r.onClick != null && (t.onclick = pn), t = !0) : t = !1, t || ra(e, !0);
	}
	function aa(e) {
		for (Qi = e.return; Qi;) switch (Qi.tag) {
			case 5:
			case 31:
			case 13:
				ta = !1;
				return;
			case 27:
			case 3:
				ta = !0;
				return;
			default: Qi = Qi.return;
		}
	}
	function oa(e) {
		if (e !== Qi) return !1;
		if (!G) return aa(e), G = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || pp(e.type, e.memoizedProps)), n = !n), n && $i && ra(e), aa(e), t === 13) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			$i = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			$i = dm(e);
		} else t === 27 ? (t = $i, Sp(e.type) ? (e = um, um = null, $i = e) : $i = t) : $i = Qi ? lm(e.stateNode.nextSibling) : null;
		return !0;
	}
	function sa() {
		$i = Qi = null, G = !1;
	}
	function ca() {
		var e = ea;
		return e !== null && (dd === null ? dd = e : dd.push.apply(dd, e), ea = null), e;
	}
	function la(e) {
		ea === null ? ea = [e] : ea.push(e);
	}
	var ua = we(null), da = null, fa = null;
	function pa(e, t, n) {
		j(ua, t._currentValue), t._currentValue = n;
	}
	function ma(e) {
		e._currentValue = ua.current, A(ua);
	}
	function ha(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function ga(e, t, n, r) {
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
						o.lanes |= n, c = o.alternate, c !== null && (c.lanes |= n), ha(o.return, n, e), r || (s = null);
						break a;
					}
					o = c.next;
				}
			} else if (i.tag === 18) {
				if (s = i.return, s === null) throw Error(a(341));
				s.lanes |= n, o = s.alternate, o !== null && (o.lanes |= n), ha(s, n, e), s = null;
			} else i.tag === 13 && i.memoizedState !== null && i.memoizedState.dehydrated === null ? (i.lanes |= n, s = i.alternate, s !== null && (s.lanes |= n), ha(i.return, n, e), s = i.child, s = s === null ? null : s.sibling) : s = i.child;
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
	function _a(e, t, n, r) {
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
					Ir(i.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (i === De.current) {
				if (s = i.alternate, s === null) throw Error(a(387));
				s.memoizedState.memoizedState !== i.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			i = i.return;
		}
		return e !== null && ga(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function va(e) {
		for (e = e.firstContext; e !== null;) {
			if (!Ir(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function ya(e) {
		da = e, fa = null, e = e.dependencies, e !== null && (e.firstContext = null);
	}
	function ba(e) {
		return Sa(da, e);
	}
	function xa(e, t) {
		return da === null && ya(e), Sa(e, t);
	}
	function Sa(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, fa === null) {
			if (e === null) throw Error(a(308));
			fa = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else fa = fa.next = t;
		return n;
	}
	var Ca = typeof AbortController < "u" ? AbortController : function() {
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
	}, wa = t.unstable_scheduleCallback, Ta = t.unstable_NormalPriority, Ea = {
		$$typeof: D,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function Da() {
		return {
			controller: new Ca(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function Oa(e) {
		e.refCount--, e.refCount === 0 && wa(Ta, function() {
			e.controller.abort();
		});
	}
	function ka(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var Aa = null;
	function ja(e) {
		var t = e.transitionTypes;
		return e.transitionTypes = null, t;
	}
	var Ma = null, Na = 0, Pa = 0, Fa = null;
	function Ia(e, t) {
		if (Ma === null) {
			var n = Ma = [];
			Na = 0, Pa = Nf(), Fa = {
				status: "pending",
				value: void 0,
				then: function(e) {
					n.push(e);
				}
			};
		}
		return Na++, t.then(La, La), t;
	}
	function La() {
		if (--Na === 0 && (Aa = null, Ma !== null)) {
			Fa !== null && (Fa.status = "fulfilled");
			var e = Ma;
			Ma = null, Pa = 0, Fa = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function Ra(e, t) {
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
	var za = O.S;
	O.S = function(e, t) {
		if (md = P(), typeof t == "object" && t && typeof t.then == "function" && Ia(e, t), Aa !== null) for (var n = yf; n !== null;) ka(n, Aa), n = n.next;
		if (n = e.types, n !== null) {
			for (var r = yf; r !== null;) ka(r, n), r = r.next;
			if (Pa !== 0) {
				r = Aa, r === null && (r = Aa = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		za !== null && za(e, t);
	};
	var Ba = we(null);
	function Va() {
		var e = Ba.current;
		return e === null ? Qu.pooledCache : e;
	}
	function Ha(e, t) {
		t === null ? j(Ba, Ba.current) : j(Ba, t.pool);
	}
	function Ua() {
		var e = Va();
		return e === null ? null : {
			parent: Ea._currentValue,
			pool: e
		};
	}
	var Wa = Error(a(460)), Ga = Error(a(474)), Ka = Error(a(542)), qa = { then: function() {} };
	function Ja(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function Ya(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(pn, pn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, $a(e), e === void 0 && !("reason" in t) ? Error(a(600)) : e;
			default:
				if (typeof t.status == "string") t.then(pn, pn);
				else {
					if (e = Qu, e !== null && 100 < e.shellSuspendCounter) throw Error(a(482));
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
					case "rejected": throw e = t.reason, $a(e), e;
				}
				throw Za = t, Wa;
		}
	}
	function Xa(e) {
		try {
			var t = e._init;
			return t(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? (Za = e, Wa) : e;
		}
	}
	var Za = null;
	function Qa() {
		if (Za === null) throw Error(a(459));
		var e = Za;
		return Za = null, e;
	}
	function $a(e) {
		if (e === Wa || e === Ka) throw Error(a(483));
	}
	var eo = null, to = 0;
	function no(e) {
		var t = to;
		return to += 1, eo === null && (eo = []), Ya(eo, e, t);
	}
	function ro(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function io(e, t) {
		throw t.$$typeof === re ? Error(a(525)) : (e = Object.prototype.toString.call(t), Error(a(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function ao(e) {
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
			return e = ki(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = Ni(n, e.mode, r), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var a = n.type;
			return a === w ? (e = d(e, t, n.props.children, r, n.key), ro(e, n), e) : t !== null && (t.elementType === a || typeof a == "object" && a && a.$$typeof === ue && Xa(a) === t.type) ? (t = i(t, n.props), ro(t, n), t.return = e, t) : (t = ji(n.type, n.key, n.props, null, e.mode, r), ro(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = Fi(n, e.mode, r), t.return = e, t) : (t = i(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, a) {
			return t === null || t.tag !== 7 ? (t = Mi(n, e.mode, r, a), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = Ni("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case C: return n = ji(t.type, t.key, t.props, null, e.mode, n), ro(n, t), n.return = e, n;
					case ie: return t = Fi(t, e.mode, n), t.return = e, t;
					case ue: return t = Xa(t), f(e, t, n);
				}
				if (be(t) || _e(t)) return t = Mi(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, no(t), n);
				if (t.$$typeof === D) return f(e, xa(e, t), n);
				io(e, t);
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
					case ue: return n = Xa(n), p(e, t, n, r);
				}
				if (be(n) || _e(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, no(n), r);
				if (n.$$typeof === D) return p(e, t, xa(e, n), r);
				io(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case C: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case ie: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case ue: return r = Xa(r), m(e, t, n, r, i);
				}
				if (be(r) || _e(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, no(r), i);
				if (r.$$typeof === D) return m(e, t, n, xa(t, r), i);
				io(t, r);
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
			if (h === s.length) return n(i, d), G && qi(i, h), l;
			if (d === null) {
				for (; h < s.length; h++) d = f(i, s[h], c), d !== null && (a = o(d, a, h), u === null ? l = d : u.sibling = d, u = d);
				return G && qi(i, h), l;
			}
			for (d = r(d); h < s.length; h++) g = m(d, i, h, s[h], c), g !== null && (e && (_ = g.alternate, _ !== null && d.delete(_.key === null ? h : _.key)), a = o(g, a, h), u === null ? l = g : u.sibling = g, u = g);
			return e && d.forEach(function(e) {
				return t(i, e);
			}), G && qi(i, h), l;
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
			if (v.done) return n(i, h), G && qi(i, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(i, v.value, l), v !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
				return G && qi(i, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, i, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(i, e);
			}), G && qi(i, g), u;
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
											n(e, r.sibling), c = i(r, o.props.children), ro(c, o), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === ue && Xa(l) === r.type) {
										n(e, r.sibling), c = i(r, o.props), ro(c, o), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							o.type === w ? (c = Mi(o.props.children, e.mode, c, o.key), ro(c, o), c.return = e, e = c) : (c = ji(o.type, o.key, o.props, null, e.mode, c), ro(c, o), c.return = e, e = c);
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
							c = Fi(o, e.mode, c), c.return = e, e = c;
						}
						return s(e);
					case ue: return o = Xa(o), _(e, r, o, c);
				}
				if (be(o)) return h(e, r, o, c);
				if (_e(o)) {
					if (l = _e(o), typeof l != "function") throw Error(a(150));
					return o = l.call(o), g(e, r, o, c);
				}
				if (typeof o.then == "function") return _(e, r, no(o), c);
				if (o.$$typeof === D) return _(e, r, xa(e, o), c);
				io(e, o);
			}
			return typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint" ? (o = "" + o, r !== null && r.tag === 6 ? (n(e, r.sibling), c = i(r, o), c.return = e, e = c) : (n(e, r), c = Ni(o, e.mode, c), c.return = e, e = c), s(e)) : n(e, r);
		}
		return function(e, t, n, r) {
			try {
				to = 0;
				var i = _(e, t, n, r);
				return eo = null, i;
			} catch (t) {
				if (t === Wa || t === Ka) throw t;
				var a = Di(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var oo = ao(!0), so = ao(!1), co = !1;
	function lo(e) {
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
	function uo(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function fo(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function po(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, J & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = wi(e), Ci(e, null, n), t;
		}
		return bi(e, r, t, n), wi(e);
	}
	function mo(e, t, n) {
		if (t = t.updateQueue, t !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	function ho(e, t) {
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
	var go = !1;
	function _o() {
		if (go) {
			var e = Fa;
			if (e !== null) throw e;
		}
	}
	function vo(e, t, n, r) {
		go = !1;
		var i = e.updateQueue;
		co = !1;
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
				if (p ? (X & f) === f : (r & f) === f) {
					f !== 0 && f === Pa && (go = !0), u !== null && (u = u.next = {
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
							case 2: co = !0;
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
			u === null && (c = d), i.baseState = c, i.firstBaseUpdate = l, i.lastBaseUpdate = u, a === null && (i.shared.lanes = 0), ad |= o, e.lanes = o, e.memoizedState = d;
		}
	}
	function yo(e, t) {
		if (typeof e != "function") throw Error(a(191, e));
		e.call(t);
	}
	function bo(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) yo(n[e], t);
	}
	var xo = we(null), So = we(0);
	function Co(e, t) {
		e = rd, j(So, e), j(xo, t), rd = e | t.baseLanes;
	}
	function wo() {
		j(So, rd), j(xo, xo.current);
	}
	function To() {
		rd = So.current, A(xo), A(So);
	}
	var Eo = we(null), Do = null;
	function Oo(e) {
		var t = e.alternate;
		j(No, No.current & 1), j(Eo, e), Do === null && (t === null || xo.current !== null || t.memoizedState !== null) && (Do = e);
	}
	function ko(e) {
		j(No, No.current), j(Eo, e), Do === null && (Do = e);
	}
	function Ao(e) {
		e.tag === 22 ? (j(No, No.current), j(Eo, e), Do === null && (Do = e)) : jo();
	}
	function jo() {
		j(No, No.current), j(Eo, Eo.current);
	}
	function Mo(e) {
		A(Eo), Do === e && (Do = null), A(No);
	}
	var No = we(0);
	function Po(e, t) {
		j(Eo, Eo.current), j(No, t);
	}
	function Fo(e) {
		A(No), A(Eo), Do === e && (Do = null);
	}
	function Io(e) {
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
	var Lo = 0, K = null, Ro = null, zo = null, Bo = !1, Vo = !1, Ho = !1, Uo = 0, Wo = 0, Go = null, Ko = 0;
	function qo() {
		throw Error(a(321));
	}
	function Jo(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Ir(e[n], t[n])) return !1;
		return !0;
	}
	function Yo(e, t, n, r, i, a) {
		return Lo = a, K = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, O.H = e === null || e.memoizedState === null ? fc : pc, Ho = !1, a = n(r, i), Ho = !1, Vo && (a = Zo(t, n, r, i)), Xo(e), a;
	}
	function Xo(e) {
		O.H = dc;
		var t = Ro !== null && Ro.next !== null;
		if (Lo = 0, zo = Ro = K = null, Bo = !1, Wo = 0, Go = null, t) throw Error(a(300));
		e === null || Ac || (e = e.dependencies, e !== null && va(e) && (Ac = !0));
	}
	function Zo(e, t, n, r) {
		K = e;
		var i = 0;
		do {
			if (Vo && (Go = null), Wo = 0, Vo = !1, 25 <= i) throw Error(a(301));
			if (i += 1, zo = Ro = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			O.H = mc, o = t(n, r);
		} while (Vo);
		return o;
	}
	function Qo() {
		var e = O.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? as(t) : t, e = e.useState()[0], (Ro === null ? null : Ro.memoizedState) !== e && (K.flags |= 1024), t;
	}
	function $o() {
		var e = Uo !== 0;
		return Uo = 0, e;
	}
	function es(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function ts(e) {
		if (Bo) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			Bo = !1;
		}
		Lo = 0, zo = Ro = K = null, Vo = !1, Wo = Uo = 0, Go = null;
	}
	function ns() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return zo === null ? K.memoizedState = zo = e : zo = zo.next = e, zo;
	}
	function rs() {
		if (Ro === null) {
			var e = K.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = Ro.next;
		var t = zo === null ? K.memoizedState : zo.next;
		if (t !== null) zo = t, Ro = e;
		else {
			if (e === null) throw K.alternate === null ? Error(a(467)) : Error(a(310));
			Ro = e, e = {
				memoizedState: Ro.memoizedState,
				baseState: Ro.baseState,
				baseQueue: Ro.baseQueue,
				queue: Ro.queue,
				next: null
			}, zo === null ? K.memoizedState = zo = e : zo = zo.next = e;
		}
		return zo;
	}
	function is() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function as(e) {
		var t = Wo;
		return Wo += 1, Go === null && (Go = []), e = Ya(Go, e, t), t = K, (zo === null ? t.memoizedState : zo.next) === null && (t = t.alternate, O.H = t === null || t.memoizedState === null ? fc : pc), e;
	}
	function os(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return as(e);
			if (e.$$typeof === he) return;
			if (e.$$typeof === D) return ba(e);
		}
		throw Error(a(438, String(e)));
	}
	function ss(e) {
		var t = null, n = K.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = K.alternate;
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
		}, n === null && (n = is(), K.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = pe;
		return t.index++, n;
	}
	function cs(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function ls(e) {
		return us(rs(), Ro, e);
	}
	function us(e, t, n) {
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
				if (f === u.lane ? (Lo & f) === f : (X & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === Pa && (d = !0);
					else if ((Lo & p) === p) {
						u = u.next, p === Pa && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, s = o) : l = l.next = f, K.lanes |= p, ad |= p;
					f = u.action, Ho && n(o, f), o = u.hasEagerState ? u.eagerState : n(o, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, s = o) : l = l.next = p, K.lanes |= f, ad |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? s = o : l.next = c, !Ir(o, e.memoizedState) && (Ac = !0, d && (n = Fa, n !== null))) throw n;
			e.memoizedState = o, e.baseState = s, e.baseQueue = l, r.lastRenderedState = o;
		}
		return i === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function ds(e) {
		var t = rs(), n = t.queue;
		if (n === null) throw Error(a(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, i = n.pending, o = t.memoizedState;
		if (i !== null) {
			n.pending = null;
			var s = i = i.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== i);
			Ir(o, t.memoizedState) || (Ac = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function fs(e, t, n) {
		var r = K, i = rs(), o = G;
		if (o) {
			if (n === void 0) throw Error(a(407));
			n = n();
		} else n = t();
		var s = !Ir((Ro || i).memoizedState, n);
		if (s && (i.memoizedState = n, Ac = !0), i = i.queue, Ls(hs.bind(null, r, i, e), [e]), e = i.getSnapshot !== t || s || zo !== null && !!(zo.memoizedState.tag & 1), Ms(e ? 9 : 8, { destroy: void 0 }, ms.bind(null, r, i, n, t), null), e) {
			if (r.flags |= 2048, Qu === null) throw Error(a(349));
			o || Lo & 127 || ps(r, t, n);
		}
		return n;
	}
	function ps(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, t = K.updateQueue, t === null ? (t = is(), K.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
	}
	function ms(e, t, n, r) {
		t.value = n, t.getSnapshot = r, gs(t) && _s(e);
	}
	function hs(e, t, n) {
		return n(function() {
			gs(t) && _s(e);
		});
	}
	function gs(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !Ir(e, n);
		} catch {
			return !0;
		}
	}
	function _s(e) {
		var t = Si(e, 2);
		t !== null && Nd(t, e, 2);
	}
	function vs(e) {
		var t = ns();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), Ho) {
				Ze(!0);
				try {
					n();
				} finally {
					Ze(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: cs,
			lastRenderedState: e
		}, t;
	}
	function ys(e, t, n, r) {
		return e.baseState = n, us(e, Ro, typeof r == "function" ? r : cs);
	}
	function bs(e, t, n, r, i) {
		if (cc(e)) throw Error(a(485));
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
			O.T === null ? o.isTransition = !1 : n(!0), r(o), n = t.pending, n === null ? (o.next = t.pending = o, xs(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function xs(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = O.T, o = {};
			o.types = a === null ? null : a.types, O.T = o;
			try {
				var s = n(i, r), c = O.S;
				c !== null && c(o, s), Ss(e, t, s);
			} catch (n) {
				ws(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), O.T = a;
			}
		} else try {
			a = n(i, r), Ss(e, t, a);
		} catch (n) {
			ws(e, t, n);
		}
	}
	function Ss(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			Cs(e, t, n);
		}, function(n) {
			return ws(e, t, n);
		}) : Cs(e, t, n);
	}
	function Cs(e, t, n) {
		t.status = "fulfilled", t.value = n, Ts(t), e.state = n, t = e.pending, t !== null && (n = t.next, n === t ? e.pending = null : (n = n.next, t.next = n, xs(e, n)));
	}
	function ws(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, Ts(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function Ts(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function Es(e, t) {
		return t;
	}
	function Ds(e, t) {
		if (G) {
			var n = Qu.formState;
			if (n !== null) {
				a: {
					var r = K;
					if (G) {
						if ($i) {
							b: {
								for (var i = $i, a = ta; i.nodeType !== 8;) if (!a || (i = lm(i.nextSibling), i === null)) {
									i = null;
									break b;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								$i = lm(i.nextSibling), r = i.data === "F!";
								break a;
							}
						}
						ra(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = ns(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: Es,
			lastRenderedState: t
		}, n.queue = r, n = ac.bind(null, K, r), r.dispatch = n, r = vs(!1), a = sc.bind(null, K, !1, r.queue), r = ns(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = bs.bind(null, K, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function Os(e) {
		return ks(rs(), Ro, e);
	}
	function ks(e, t, n) {
		if (t = us(e, t, Es)[0], e = ls(cs)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = as(t);
		} catch (e) {
			throw e === Wa ? Ka : e;
		}
		else r = t;
		t = rs();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (K.flags |= 2048, Ms(9, { destroy: void 0 }, As.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function As(e, t) {
		e.action = t;
	}
	function js(e) {
		var t = rs(), n = Ro;
		if (n !== null) return ks(t, n, e);
		rs(), t = t.memoizedState, n = rs();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function Ms(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, t = K.updateQueue, t === null && (t = is(), K.updateQueue = t), n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function Ns() {
		return rs().memoizedState;
	}
	function Ps(e, t, n, r) {
		var i = ns();
		K.flags |= e, i.memoizedState = Ms(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Fs(e, t, n, r) {
		var i = rs();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		Ro !== null && r !== null && Jo(r, Ro.memoizedState.deps) ? i.memoizedState = Ms(t, a, n, r) : (K.flags |= e, i.memoizedState = Ms(1 | t, a, n, r));
	}
	function Is(e, t) {
		Ps(8390656, 8, e, t);
	}
	function Ls(e, t) {
		Fs(2048, 8, e, t);
	}
	function Rs(e) {
		K.flags |= 4;
		var t = K.updateQueue;
		if (t === null) t = is(), K.updateQueue = t, t.events = [e];
		else {
			var n = t.events;
			n === null ? t.events = [e] : n.push(e);
		}
	}
	function zs(e) {
		var t = rs().memoizedState;
		return Rs({
			ref: t,
			nextImpl: e
		}), function() {
			if (J & 2) throw Error(a(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function Bs(e, t) {
		return Fs(4, 2, e, t);
	}
	function Vs(e, t) {
		return Fs(4, 4, e, t);
	}
	function Hs(e, t) {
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
	function Us(e, t, n) {
		n = n == null ? null : n.concat([e]), Fs(4, 4, Hs.bind(null, t, e), n);
	}
	function Ws() {}
	function Gs(e, t) {
		var n = rs();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && Jo(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function Ks(e, t) {
		var n = rs();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && Jo(t, r[1])) return r[0];
		if (r = e(), Ho) {
			Ze(!0);
			try {
				e();
			} finally {
				Ze(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function qs(e, t, n) {
		return n === void 0 || Lo & 1073741824 && !(X & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = jd(), K.lanes |= e, ad |= e, n);
	}
	function Js(e, t, n, r) {
		return Ir(n, t) ? n : xo.current === null ? !(Lo & 106) || Lo & 1073741824 && !(X & 261930) ? (Ac = !0, e.memoizedState = n) : (e = jd(), K.lanes |= e, ad |= e, t) : (e = qs(e, n, r), Ir(e, t) || (Ac = !0), e);
	}
	function Ys(e, t, n, r, i) {
		var a = k.p;
		k.p = a !== 0 && 8 > a ? a : 8;
		var o = O.T, s = {};
		s.types = o === null ? null : o.types, O.T = s, sc(e, !1, t, n);
		try {
			var c = i(), l = O.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? oc(e, t, Ra(c, r), Ad(e)) : oc(e, t, r, Ad(e));
		} catch (n) {
			oc(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, Ad());
		} finally {
			k.p = a, o !== null && s.types !== null && (o.types = s.types), O.T = o;
		}
	}
	function Xs() {}
	function Zs(e, t, n, r) {
		if (e.tag !== 5) throw Error(a(476));
		var i = Qs(e).queue;
		Ys(e, i, t, xe, n === null ? Xs : function() {
			return $s(e), n(r);
		});
	}
	function Qs(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: xe,
			baseState: xe,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: cs,
				lastRenderedState: xe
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
				lastRenderedReducer: cs,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, e = e.alternate, e !== null && (e.memoizedState = t), t;
	}
	function $s(e) {
		var t = Qs(e);
		t.next === null && (t = e.alternate.memoizedState), oc(e, t.next.queue, {}, Ad());
	}
	function ec() {
		return ba(sh);
	}
	function tc() {
		return rs().memoizedState;
	}
	function nc() {
		return rs().memoizedState;
	}
	function rc(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = Ad();
					e = fo(n);
					var r = po(t, e, n);
					r !== null && (Nd(r, t, n), mo(r, t, n)), t = { cache: Da() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function ic(e, t, n) {
		var r = Ad();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, cc(e) ? lc(t, n) : (n = xi(e, t, n, r), n !== null && (Nd(n, e, r), uc(n, t, r)));
	}
	function ac(e, t, n) {
		oc(e, t, n, Ad());
	}
	function oc(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (cc(e)) lc(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer, a !== null)) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, Ir(s, o)) return bi(e, t, i, 0), Qu === null && yi(), !1;
			} catch {}
			if (n = xi(e, t, i, r), n !== null) return Nd(n, e, r), uc(n, t, r), !0;
		}
		return !1;
	}
	function sc(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: Nf(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, cc(e)) {
			if (t) throw Error(a(479));
		} else t = xi(e, n, r, 2), t !== null && Nd(t, e, 2);
	}
	function cc(e) {
		var t = e.alternate;
		return e === K || t !== null && t === K;
	}
	function lc(e, t) {
		Vo = Bo = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function uc(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	var dc = {
		readContext: ba,
		use: os,
		useCallback: qo,
		useContext: qo,
		useEffect: qo,
		useImperativeHandle: qo,
		useLayoutEffect: qo,
		useInsertionEffect: qo,
		useMemo: qo,
		useReducer: qo,
		useRef: qo,
		useState: qo,
		useDebugValue: qo,
		useDeferredValue: qo,
		useTransition: qo,
		useSyncExternalStore: qo,
		useId: qo,
		useHostTransitionStatus: qo,
		useFormState: qo,
		useActionState: qo,
		useOptimistic: qo,
		useMemoCache: qo,
		useCacheRefresh: qo,
		useEffectEvent: qo
	}, fc = {
		readContext: ba,
		use: os,
		useCallback: function(e, t) {
			return ns().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: ba,
		useEffect: Is,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Ps(4194308, 4, Hs.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Ps(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Ps(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = ns();
			t = t === void 0 ? null : t;
			var r = e();
			if (Ho) {
				Ze(!0);
				try {
					e();
				} finally {
					Ze(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = ns();
			if (n !== void 0) {
				var i = n(t);
				if (Ho) {
					Ze(!0);
					try {
						n(t);
					} finally {
						Ze(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = ic.bind(null, K, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = ns();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = vs(e);
			var t = e.queue, n = ac.bind(null, K, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: Ws,
		useDeferredValue: function(e, t) {
			return qs(ns(), e, t);
		},
		useTransition: function() {
			var e = vs(!1);
			return e = Ys.bind(null, K, e.queue, !0, !1), ns().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = K, i = ns();
			if (G) {
				if (n === void 0) throw Error(a(407));
				n = n();
			} else {
				if (n = t(), Qu === null) throw Error(a(349));
				X & 127 || ps(r, t, n);
			}
			i.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return i.queue = o, Is(hs.bind(null, r, o, e), [e]), r.flags |= 2048, Ms(9, { destroy: void 0 }, ms.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = ns(), t = Qu.identifierPrefix;
			if (G) {
				var n = Ki, r = Gi;
				n = (r & ~(1 << 32 - Qe(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Uo++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = Ko++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: ec,
		useFormState: Ds,
		useActionState: Ds,
		useOptimistic: function(e) {
			var t = ns();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = sc.bind(null, K, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: ss,
		useCacheRefresh: function() {
			return ns().memoizedState = rc.bind(null, K);
		},
		useEffectEvent: function(e) {
			var t = ns(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (J & 2) throw Error(a(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, pc = {
		readContext: ba,
		use: os,
		useCallback: Gs,
		useContext: ba,
		useEffect: Ls,
		useImperativeHandle: Us,
		useInsertionEffect: Bs,
		useLayoutEffect: Vs,
		useMemo: Ks,
		useReducer: ls,
		useRef: Ns,
		useState: function() {
			return ls(cs);
		},
		useDebugValue: Ws,
		useDeferredValue: function(e, t) {
			return Js(rs(), Ro.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ls(cs)[0], t = rs().memoizedState;
			return [typeof e == "boolean" ? e : as(e), t];
		},
		useSyncExternalStore: fs,
		useId: tc,
		useHostTransitionStatus: ec,
		useFormState: Os,
		useActionState: Os,
		useOptimistic: function(e, t) {
			return ys(rs(), Ro, e, t);
		},
		useMemoCache: ss,
		useCacheRefresh: nc,
		useEffectEvent: zs
	}, mc = {
		readContext: ba,
		use: os,
		useCallback: Gs,
		useContext: ba,
		useEffect: Ls,
		useImperativeHandle: Us,
		useInsertionEffect: Bs,
		useLayoutEffect: Vs,
		useMemo: Ks,
		useReducer: ds,
		useRef: Ns,
		useState: function() {
			return ds(cs);
		},
		useDebugValue: Ws,
		useDeferredValue: function(e, t) {
			var n = rs();
			return Ro === null ? qs(n, e, t) : Js(n, Ro.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ds(cs)[0], t = rs().memoizedState;
			return [typeof e == "boolean" ? e : as(e), t];
		},
		useSyncExternalStore: fs,
		useId: tc,
		useHostTransitionStatus: ec,
		useFormState: js,
		useActionState: js,
		useOptimistic: function(e, t) {
			var n = rs();
			return Ro === null ? (n.baseState = e, [e, n.queue.dispatch]) : ys(n, Ro, e, t);
		},
		useMemoCache: ss,
		useCacheRefresh: nc,
		useEffectEvent: zs
	};
	function hc(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : S({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var gc = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = Ad(), i = fo(r);
			i.payload = t, n != null && (i.callback = n), t = po(e, i, r), t !== null && (Nd(t, e, r), mo(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = Ad(), i = fo(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), t = po(e, i, r), t !== null && (Nd(t, e, r), mo(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = Ad(), r = fo(n);
			r.tag = 2, t != null && (r.callback = t), t = po(e, r, n), t !== null && (Nd(t, e, n), mo(t, e, n));
		}
	};
	function _c(e, t, n, r, i, a, o) {
		return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !Lr(n, r) || !Lr(i, a) : !0;
	}
	function vc(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && gc.enqueueReplaceState(t, t.state, null);
	}
	function yc(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = S({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function bc(e) {
		hi(e);
	}
	function xc(e) {
		console.error(e);
	}
	function Sc(e) {
		hi(e);
	}
	function Cc(e, t) {
		try {
			var n = e.onUncaughtError;
			n(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function wc(e, t, n) {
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
	function Tc(e, t, n) {
		return n = fo(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			Cc(e, t);
		}, n;
	}
	function Ec(e) {
		return e = fo(e), e.tag = 3, e;
	}
	function Dc(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				wc(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			wc(t, n, r), typeof i != "function" && (_d === null ? _d = /* @__PURE__ */ new Set([this]) : _d.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function Oc(e, t, n, r, i) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && _a(t, n, i, !0), n = Eo.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return Do === null ? Gd() : n.alternate === null && id === 0 && (id = 3), n.flags &= -257, n.flags |= 65536, n.lanes = i, r === qa ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), pf(e, r, i)), !1;
					case 22: return n.flags |= 65536, r === qa ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), pf(e, r, i)), !1;
				}
				throw Error(a(435, n.tag));
			}
			return pf(e, r, i), Gd(), !1;
		}
		if (G) return t = Eo.current, t === null ? (r !== na && (t = Error(a(423), { cause: r }), la(Li(t, n))), e = e.current.alternate, e.flags |= 65536, i &= -i, e.lanes |= i, r = Li(r, n), i = Tc(e.stateNode, r, i), ho(e, i), id !== 4 && (id = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = i, r !== na && (e = Error(a(422), { cause: r }), la(Li(e, n)))), !1;
		var o = Error(a(520), { cause: r });
		if (o = Li(o, n), ud === null ? ud = [o] : ud.push(o), id !== 4 && (id = 2), t === null) return !0;
		r = Li(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = i & -i, n.lanes |= e, e = Tc(n.stateNode, r, e), ho(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (_d === null || !_d.has(o)))) return n.flags |= 65536, i &= -i, n.lanes |= i, i = Ec(i), Dc(i, e, n, r), ho(n, i), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var kc = Error(a(461)), Ac = !1;
	function jc(e, t, n, r) {
		t.child = e === null ? so(t, null, n, r) : oo(t, e.child, n, r);
	}
	function Mc(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return ya(t), r = Yo(e, t, n, o, a, i), s = $o(), e !== null && !Ac ? (es(e, t, i), ol(e, t, i)) : (G && s && Yi(t), t.flags |= 1, jc(e, t, r, i), t.child);
	}
	function Nc(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !Oi(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, Pc(e, t, a, r, i)) : (e = ji(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !sl(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? Lr : n, n(o, r) && e.ref === t.ref) return ol(e, t, i);
		}
		return t.flags |= 1, e = ki(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function Pc(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (Lr(a, r) && e.ref === t.ref) {
				if (Ac = !1, t.pendingProps = r = a, sl(e, i)) e.flags & 131072 && (Ac = !0);
				else return t.lanes = e.lanes, ol(e, t, i);
			}
		}
		return Hc(e, t, n, r, i);
	}
	function Fc(e, t, n, r) {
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
				return Lc(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && Ha(t, a === null ? null : a.cachePool), a === null ? wo() : Co(t, a), Ao(t);
			else return r = t.lanes = 536870912, Lc(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && Ha(t, null), wo(), jo()) : (Ha(t, a.cachePool), Co(t, a), jo(), t.memoizedState = null);
		return jc(e, t, i, n), t.child;
	}
	function Ic(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function Lc(e, t, n, r, i) {
		var a = Va();
		return a = a === null ? null : {
			parent: Ea._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && Ha(t, null), wo(), Ao(t), e !== null && _a(e, t, r, !0), t.childLanes = i, null;
	}
	function Rc(e, t) {
		return t = Zc({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function zc(e, t, n) {
		return oo(t, e.child, null, n), e = Rc(t, t.pendingProps), e.flags |= 2, Mo(t), t.memoizedState = null, e;
	}
	function Bc(e, t, n) {
		var r = t.pendingProps, i = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (G) {
				if (r.mode === "hidden") return e = Rc(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Ic(null, e);
				if (ko(t), (e = $i) ? (e = am(e, ta), e = e !== null && e.data === "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Wi === null ? null : {
						id: Gi,
						overflow: Ki
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Pi(e), n.return = t, t.child = n, Qi = t, $i = null)) : e = null, e === null) throw ra(t);
				return t.lanes = 536870912, null;
			}
			return Rc(t, r);
		}
		var o = e.memoizedState;
		if (o !== null) {
			var s = o.dehydrated;
			if (ko(t), i) {
				if (t.flags & 256) t.flags &= -257, t = zc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(a(558));
			} else if (Ac || _a(e, t, n, !1), i = (n & e.childLanes) !== 0, Ac || i) {
				if (xo.current === null) {
					if (r = Qu, r !== null && (s = dt(r, n), s !== 0 && s !== o.retryLane)) throw o.retryLane = s, Si(e, s), Nd(r, e, s), kc;
					Gd();
				}
				t = zc(e, t, n);
			} else e = o.treeContext, $i = lm(s.nextSibling), Qi = t, G = !0, ea = null, ta = !1, e !== null && Zi(t, e), t = Rc(t, r), t.flags |= 134221824;
			return t;
		}
		return e = ki(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function Vc(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(a(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function Hc(e, t, n, r, i) {
		return ya(t), n = Yo(e, t, n, r, void 0, i), r = $o(), e !== null && !Ac ? (es(e, t, i), ol(e, t, i)) : (G && r && Yi(t), t.flags |= 1, jc(e, t, n, i), t.child);
	}
	function Uc(e, t, n, r, i, a) {
		return ya(t), t.updateQueue = null, n = Zo(t, r, n, i), Xo(e), r = $o(), e !== null && !Ac ? (es(e, t, a), ol(e, t, a)) : (G && r && Yi(t), t.flags |= 1, jc(e, t, n, a), t.child);
	}
	function Wc(e, t, n, r, i) {
		if (ya(t), t.stateNode === null) {
			var a = Ti, o = n.contextType;
			typeof o == "object" && o && (a = ba(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = gc, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, lo(t), o = n.contextType, a.context = typeof o == "object" && o ? ba(o) : Ti, a.state = t.memoizedState, o = n.getDerivedStateFromProps, typeof o == "function" && (hc(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && gc.enqueueReplaceState(a, a.state, null), vo(t, r, a, i), _o(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = yc(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = Ti, typeof u == "object" && u && (o = ba(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && vc(t, a, r, o), co = !1;
			var f = t.memoizedState;
			a.state = f, vo(t, r, a, i), _o(), l = t.memoizedState, s || f !== l || co ? (typeof d == "function" && (hc(t, n, d, r), l = t.memoizedState), (c = co || _c(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, uo(e, t), o = t.memoizedProps, u = yc(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = Ti, typeof l == "object" && l && (c = ba(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && vc(t, a, r, c), co = !1, f = t.memoizedState, a.state = f, vo(t, r, a, i), _o();
			var p = t.memoizedState;
			o !== d || f !== p || co || e !== null && e.dependencies !== null && va(e.dependencies) ? (typeof s == "function" && (hc(t, n, s, r), p = t.memoizedState), (u = co || _c(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && va(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, Vc(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = oo(t, e.child, null, i), t.child = oo(t, null, n, i)) : jc(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = ol(e, t, i), e;
	}
	function Gc(e, t, n, r) {
		return sa(), t.flags |= 256, jc(e, t, n, r), t.child;
	}
	var Kc = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function qc(e) {
		return {
			baseLanes: e,
			cachePool: Ua()
		};
	}
	function Jc(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= cd), e;
	}
	function Yc(e, t, n) {
		var r = t.pendingProps, i = !1, a = !!(t.flags & 128), o;
		if ((o = a) || (o = e !== null && e.memoizedState === null ? !1 : !!(No.current & 2)), o && (i = !0, t.flags &= -129), o = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (G) {
				if (i ? Oo(t) : jo(), (e = $i) ? (e = am(e, ta), e = e !== null && e.data !== "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Wi === null ? null : {
						id: Gi,
						overflow: Ki
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Pi(e), n.return = t, t.child = n, Qi = t, $i = null)) : e = null, e === null) throw ra(t);
				return t.lanes = sm(e) ? 32 : 536870912, null;
			}
			return a = r.children, r = r.fallback, i ? (jo(), i = t.mode, a = Zc({
				mode: "hidden",
				children: a
			}, i), r = Mi(r, i, n, null), a.return = t, r.return = t, a.sibling = r, t.child = a, r = t.child, r.memoizedState = qc(n), r.childLanes = Jc(e, o, n), t.memoizedState = Kc, Ic(null, r)) : (Oo(t), Xc(t, a));
		}
		var s = e.memoizedState;
		if (s !== null) {
			var c = s.dehydrated;
			if (c !== null) return $c(e, t, a, o, r, c, s, n);
		}
		return i ? (jo(), i = r.fallback, a = t.mode, s = e.child, c = s.sibling, r = ki(s, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = s.subtreeFlags & 1206910976, c === null ? (i = Mi(i, a, n, null), i.flags |= 2) : i = ki(c, i), i.return = t, r.return = t, r.sibling = i, t.child = r, Ic(null, r), r = t.child, i = e.child.memoizedState, i === null ? i = qc(n) : (a = i.cachePool, a === null ? a = Ua() : (s = Ea._currentValue, a = a.parent === s ? a : {
			parent: s,
			pool: s
		}), i = {
			baseLanes: i.baseLanes | n,
			cachePool: a
		}), r.memoizedState = i, r.childLanes = Jc(e, o, n), t.memoizedState = Kc, Ic(e.child, r)) : (Oo(t), n = e.child, e = n.sibling, n = ki(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && (o = t.deletions, o === null ? (t.deletions = [e], t.flags |= 16) : o.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function Xc(e, t) {
		return t = Zc({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function Zc(e, t) {
		return e = Di(22, e, null, t), e.lanes = 0, e;
	}
	function Qc(e, t, n) {
		return oo(t, e.child, null, n), e = Xc(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function $c(e, t, n, r, i, o, s, c) {
		if (n) return t.flags & 256 ? (Oo(t), t.flags &= -257, Qc(e, t, c)) : t.memoizedState === null ? (jo(), o = i.fallback, s = t.mode, i = Zc({
			mode: "visible",
			children: i.children
		}, s), o = Mi(o, s, c, null), o.flags |= 2, i.return = t, o.return = t, i.sibling = o, t.child = i, oo(t, e.child, null, c), i = t.child, i.memoizedState = qc(c), i.childLanes = Jc(e, r, c), t.memoizedState = Kc, Ic(null, i)) : (jo(), t.child = e.child, t.flags |= 128, null);
		if (Oo(t), sm(o)) {
			if (r = o.nextSibling && o.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (i = Error(a(419)), i.stack = "", i.digest = r, la({
				value: i,
				source: null,
				stack: null
			})), Qc(e, t, c);
		}
		if (Ac || _a(e, t, c, !1), r = (c & e.childLanes) !== 0, Ac || r) {
			if (xo.current !== null) return Qc(e, t, c);
			if (r = Qu, r !== null && (i = dt(r, c), i !== 0 && i !== s.retryLane)) throw s.retryLane = i, Si(e, i), Nd(r, e, i), kc;
			return om(o) || Gd(), Qc(e, t, c);
		}
		return om(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, $i = lm(o.nextSibling), Qi = t, G = !0, ea = null, ta = !1, e !== null && Zi(t, e), t = Xc(t, i.children), t.flags |= 134221824, t);
	}
	function el(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), ha(e.return, t, n);
	}
	function tl(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && Io(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function nl(e, t, n, r, i, a) {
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
	function rl(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function il(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = No.current;
		if (t.flags & 128) return Po(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, Po(t, o), i === "backwards" && e !== null ? (rl(e), jc(e, t, r, n), rl(e)) : jc(e, t, r, n), r = G ? Vi : 0, !s && e !== null && e.flags & 128) a: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && el(e, n, t);
			else if (e.tag === 19) el(e, n, t);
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
				n = tl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, rl(t)), nl(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if (e = i.alternate, e !== null && Io(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				nl(t, !0, n, null, a, r);
				break;
			case "together":
				nl(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: n = tl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), nl(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function al(e, t, n) {
		var r = t.pendingProps;
		return pa(t, t.type, r.value), jc(e, t, r.children, n), t.child;
	}
	function ol(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), ad |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (_a(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(a(153));
		if (t.child !== null) {
			for (e = t.child, n = ki(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = ki(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function sl(e, t) {
		return (e.lanes & t) !== 0 || (e = e.dependencies, !!(e !== null && va(e)));
	}
	function cl(e, t, n) {
		switch (t.tag) {
			case 3:
				Oe(t, t.stateNode.containerInfo), pa(t, Ea, e.memoizedState.cache), sa();
				break;
			case 27:
			case 5:
				Ae(t);
				break;
			case 4:
				Oe(t, t.stateNode.containerInfo);
				break;
			case 10:
				pa(t, t.type, t.memoizedProps.value);
				break;
			case 31:
				if (t.memoizedState !== null) return t.flags |= 128, ko(t), null;
				break;
			case 13:
				var r = t.memoizedState;
				if (r !== null) {
					if (r.dehydrated !== null) return Oo(t), t.flags |= 128, null;
					r = _a(e, t, n, !1);
					var i = t.child.childLanes;
					return r || (n & i) !== 0 ? Yc(e, t, n) : (Oo(t), e = ol(e, t, n), e === null ? null : e.sibling);
				}
				Oo(t);
				break;
			case 19:
				if (t.flags & 128) return il(e, t, n);
				if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (_a(e, t, n, !1), (n & t.childLanes) !== 0), i) {
					if (r) return il(e, t, n);
					t.flags |= 128;
				}
				if (i = t.memoizedState, i !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), Po(t, No.current), r) break;
				return null;
			case 22: return t.lanes = 0, Fc(e, t, n, t.pendingProps);
			case 24: pa(t, Ea, e.memoizedState.cache);
		}
		return ol(e, t, n);
	}
	function ll(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) Ac = !0;
			else {
				if (!sl(e, n) && !(t.flags & 128)) return Ac = !1, cl(e, t, n);
				Ac = !!(e.flags & 131072);
			}
		} else Ac = !1, G && t.flags & 1048576 && Ji(t, Vi, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				a: {
					var r = t.pendingProps;
					if (e = Xa(t.elementType), t.type = e, typeof e == "function") Oi(e) ? (r = yc(e, r), t.tag = 1, t = Wc(null, t, e, r, n)) : (t.tag = 0, t = Hc(null, t, e, r, n));
					else {
						if (e != null) {
							var i = e.$$typeof;
							if (i === oe) {
								t.tag = 11, t = Mc(null, t, e, r, n);
								break a;
							}
							if (i === le) {
								t.tag = 14, t = Nc(null, t, e, r, n);
								break a;
							}
							if (i === D) {
								t.tag = 10, t.type = e, t = al(null, t, n);
								break a;
							}
						}
						throw t = ye(e) || e, Error(a(306, t, ""));
					}
				}
				return t;
			case 0: return Hc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, i = yc(r, t.pendingProps), Wc(e, t, r, i, n);
			case 3:
				a: {
					if (Oe(t, t.stateNode.containerInfo), e === null) throw Error(a(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					i = o.element, uo(e, t), vo(t, r, null, n);
					var s = t.memoizedState;
					if (r = s.cache, pa(t, Ea, r), r !== o.cache && ga(t, [Ea], n, !0), _o(), r = s.element, o.isDehydrated) {
						if (o = {
							element: r,
							isDehydrated: !1,
							cache: s.cache
						}, t.updateQueue.baseState = o, t.memoizedState = o, t.flags & 256) {
							t = Gc(e, t, r, n);
							break a;
						}
						if (r !== i) {
							i = Li(Error(a(424)), t), la(i), t = Gc(e, t, r, n);
							break a;
						}
						switch (e = t.stateNode.containerInfo, e.nodeType) {
							case 9:
								e = e.body;
								break;
							default: e = e.nodeName === "HTML" ? e.ownerDocument.body : e;
						}
						for ($i = lm(e.firstChild), Qi = t, G = !0, ea = null, ta = !0, n = so(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 134221824, n = n.sibling;
					} else {
						if (sa(), r === i) {
							t = ol(e, t, n);
							break a;
						}
						jc(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return Vc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : G || (t.stateNode = fp(t.type, t.pendingProps, Ee.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return Ae(t), e === null && G && (r = t.stateNode = hm(t.type, t.pendingProps, Ee.current), Qi = t, ta = !0, i = $i, Sp(t.type) ? (um = i, $i = lm(r.firstChild)) : $i = i), jc(e, t, t.pendingProps.children, n), Vc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && G && ((i = r = $i) && (r = rm(r, t.type, t.pendingProps, ta), r === null ? i = !1 : (t.stateNode = r, Qi = t, $i = lm(r.firstChild), ta = !1, i = !0)), i || ra(t)), Ae(t), i = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, pp(i, o) ? r = null : s !== null && pp(i, s) && (t.flags |= 32), t.memoizedState !== null && (i = Yo(e, t, Qo, null, null, n), sh._currentValue = i), Vc(e, t), jc(e, t, r, n), t.child;
			case 6: return e === null && G && ((e = n = $i) && (n = im(n, t.pendingProps, ta), n === null ? e = !1 : (t.stateNode = n, Qi = t, $i = null, e = !0)), e || ra(t)), null;
			case 13: return Yc(e, t, n);
			case 4: return Oe(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = oo(t, null, r, n) : jc(e, t, r, n), t.child;
			case 11: return Mc(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, Vc(e, t), jc(e, t, r, n), t.child;
			case 8: return jc(e, t, t.pendingProps.children, n), t.child;
			case 12: return jc(e, t, t.pendingProps.children, n), t.child;
			case 10: return al(e, t, n);
			case 9: return i = t.type._context, r = t.pendingProps.children, ya(t), i = ba(i), r = r(i), t.flags |= 1, jc(e, t, r, n), t.child;
			case 14: return Nc(e, t, t.type, t.pendingProps, n);
			case 15: return Pc(e, t, t.type, t.pendingProps, n);
			case 19: return il(e, t, n);
			case 31: return Bc(e, t, n);
			case 22: return Fc(e, t, n, t.pendingProps);
			case 24: return ya(t), r = ba(Ea), e === null ? (i = Va(), i === null && (i = Qu, o = Da(), i.pooledCache = o, o.refCount++, o !== null && (i.pooledCacheLanes |= n), i = o), t.memoizedState = {
				parent: r,
				cache: i
			}, lo(t), pa(t, Ea, i)) : ((e.lanes & n) !== 0 && (uo(e, t), vo(t, null, null, n), _o()), i = e.memoizedState, o = t.memoizedState, i.parent === r ? (r = o.cache, pa(t, Ea, r), r !== i.cache && ga(t, [Ea], n, !0)) : (i = {
				parent: r,
				cache: r
			}, t.memoizedState = i, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = i), pa(t, Ea, r))), jc(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : G && Yi(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : Vc(e, t), jc(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(a(156, t.tag));
	}
	function ul(e) {
		e.flags |= 4;
	}
	function dl(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? Jm(t, r) : Jm(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (Hd()) e.flags |= 8192;
				else throw Za = qa, Ga;
			}
		} else e.flags &= -16777217;
	}
	function fl(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !Ym(t)) {
			if (Hd()) e.flags |= 8192;
			else throw Za = qa, Ga;
		}
	}
	function pl(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : R(), e.lanes |= t, ld |= t);
	}
	function ml(e, t) {
		if (!G) switch (e.tailMode) {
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
	function hl(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 1206910976, r |= i.flags & 1206910976, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function gl(e, t, n) {
		var r = t.pendingProps;
		switch (Xi(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14: return hl(t), null;
			case 1: return hl(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), ma(Ea), ke(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (oa(t) ? ul(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, ca())), hl(t), null;
			case 26:
				var i = t.type, o = t.memoizedState;
				return e === null ? (ul(t), o === null ? (hl(t), dl(t, i, null, r, n)) : (hl(t), fl(t, o))) : o ? o === e.memoizedState ? (hl(t), t.flags &= -16777217) : (ul(t), hl(t), fl(t, o)) : (e = e.memoizedProps, e !== r && ul(t), hl(t), dl(t, i, e, r, n)), null;
			case 27:
				if (je(t), n = Ee.current, i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && ul(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return hl(t), t.subtreeFlags &= -33554433, null;
					}
					e = M.current, oa(t) ? ia(t, e) : (e = hm(i, r, n), t.stateNode = e, ul(t));
				}
				return hl(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (je(t), i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && ul(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return hl(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = M.current, oa(t)) ia(t, o);
					else {
						var s = lp(Ee.current);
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
						r && ul(t);
					}
				}
				return hl(t), t.subtreeFlags &= -33554433, dl(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && ul(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(a(166));
					if (e = Ee.current, oa(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, i = Qi, i !== null) switch (i.tag) {
							case 27:
							case 5: r = i.memoizedProps;
						}
						e[_t] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || $f(e.nodeValue, n)), e || ra(t, !0);
					} else e = lp(e).createTextNode(r), e[_t] = t, t.stateNode = e;
				}
				return hl(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = oa(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(a(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(557));
							e[_t] = t;
						} else sa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						hl(t), e = !1;
					} else n = ca(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (Mo(t), t) : (Mo(t), null);
					if (t.flags & 128) throw Error(a(558));
				}
				return hl(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (i = oa(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!i) throw Error(a(318));
							if (i = t.memoizedState, i = i === null ? null : i.dehydrated, !i) throw Error(a(317));
							i[_t] = t;
						} else sa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						hl(t), i = !1;
					} else i = ca(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = i), i = !0;
					if (!i) return t.flags & 256 ? (Mo(t), t) : (Mo(t), null);
				}
				return Mo(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, i = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (i = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== i && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), pl(t, t.updateQueue), hl(t), null);
			case 4: return ke(), e === null && Uf(t.stateNode.containerInfo), t.flags |= 67108864, hl(t), null;
			case 10: return ma(t.type), hl(t), null;
			case 19:
				if (Fo(t), r = t.memoizedState, r === null) return hl(t), null;
				if (i = !!(t.flags & 128), o = r.rendering, o === null) {
					if (i) ml(r, !1);
					else {
						if (id !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (o = Io(e), o !== null) {
								for (t.flags |= 128, ml(r, !1), e = o.updateQueue, t.updateQueue = e, pl(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Ai(n, e), n = n.sibling;
								return Po(t, No.current & 1 | 2), G && qi(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && P() > hd && (t.flags |= 128, i = !0, ml(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!i) {
						if (e = Io(o), e !== null) {
							if (t.flags |= 128, i = !0, e = e.updateQueue, t.updateQueue = e, pl(t, e), ml(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !G) return hl(t), null;
						} else 2 * P() - r.renderingStartTime > hd && n !== 536870912 && (t.flags |= 128, i = !0, ml(r, !1), t.lanes = 4194304);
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
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = P(), e.sibling = null, o = No.current, o = i ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || G ? Po(t, o) : (n = o, j(Eo, t), j(No, n), Do === null && (Do = t)), G && qi(t, r.treeForkCount), e;
				}
				return hl(t), null;
			case 22:
			case 23: return Mo(t), To(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (hl(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : hl(t), n = t.updateQueue, n !== null && pl(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && A(Ba), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), ma(Ea), hl(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, hl(t), null;
		}
		throw Error(a(156, t.tag));
	}
	function _l(e, t) {
		switch (Xi(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return ma(Ea), ke(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return je(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (Mo(t), t.alternate === null) throw Error(a(340));
					sa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (Mo(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(a(340));
					sa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return Fo(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return ke(), null;
			case 10: return ma(t.type), null;
			case 22:
			case 23: return Mo(t), To(), e !== null && A(Ba), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return ma(Ea), null;
			case 25: return null;
			default: return null;
		}
	}
	function vl(e, t) {
		switch (Xi(t), t.tag) {
			case 3:
				ma(Ea), ke();
				break;
			case 26:
			case 27:
			case 5:
				je(t);
				break;
			case 4:
				ke();
				break;
			case 31:
				t.memoizedState !== null && Mo(t);
				break;
			case 13:
				Mo(t);
				break;
			case 19:
				Fo(t);
				break;
			case 10:
				ma(t.type);
				break;
			case 22:
			case 23:
				Mo(t), To(), e !== null && A(Ba);
				break;
			case 24: ma(Ea);
		}
	}
	function yl(e, t) {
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
			Q(t, t.return, e);
		}
	}
	function bl(e, t, n) {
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
								Q(i, c, e);
							}
						}
					}
					r = r.next;
				} while (r !== a);
			}
		} catch (e) {
			Q(t, t.return, e);
		}
	}
	function xl(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				bo(t, n);
			} catch (t) {
				Q(e, e.return, t);
			}
		}
	}
	function Sl(e, t, n) {
		n.props = yc(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			Q(e, t, n);
		}
	}
	function Cl(e, t) {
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
						var i = e.stateNode, a = fi(e.memoizedProps, i);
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
			Q(e, t, n);
		}
	}
	function wl(e, t) {
		var n = e.ref, r = e.refCleanup;
		if (n !== null) {
			if (typeof r == "function") try {
				r();
			} catch (n) {
				Q(e, t, n);
			} finally {
				e.refCleanup = null, e = e.alternate, e != null && (e.refCleanup = null);
			}
			else if (typeof n == "function") try {
				n(null);
			} catch (n) {
				Q(e, t, n);
			}
			else n.current = null;
		}
	}
	function Tl(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) em(e.stateNode, t[n]);
	}
	function El(e) {
		for (var t = e.return; t !== null && (kl(t) && em(e.stateNode, t.stateNode), !Ol(t));) t = t.return;
	}
	function Dl(e) {
		for (var t = e.return; t !== null && (kl(t) && tm(e.stateNode, t.stateNode), !Ol(t));) t = t.return;
	}
	function Ol(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function kl(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function Al(e) {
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
			Q(e, e.return, t);
		}
	}
	function jl(e, t, n) {
		try {
			var r = e.stateNode;
			ip(r, e.type, n, t), r[vt] = t;
		} catch (t) {
			Q(e, e.return, t);
		}
	}
	function Ml(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && Sp(e.type) || e.tag === 4;
	}
	function Nl(e) {
		a: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || Ml(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && Sp(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue a;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function Pl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = pn)), Tl(e, r), U = !0;
		else if (i !== 4 && (i === 27 && (Tl(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Pl(e, t, n, r), e = e.sibling; e !== null;) Pl(e, t, n, r), e = e.sibling;
	}
	function Fl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), Tl(e, r), U = !0;
		else if (i !== 4 && (i === 27 && (Tl(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Fl(e, t, n, r), e = e.sibling; e !== null;) Fl(e, t, n, r), e = e.sibling;
	}
	function Il(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[_t] = e, t[vt] = n;
		} catch (t) {
			Q(e, e.return, t);
		}
	}
	var Ll = !1, Rl = null;
	function zl(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (Ll = !0);
	}
	var Bl = null;
	function Vl() {
		var e = Bl;
		return Bl = null, e;
	}
	var Hl = 0;
	function Ul(e, t, n, r, i) {
		return Hl = 0, Wl(e.child, t, n, r, i);
	}
	function Wl(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = Op(o);
					r.push(s), s.view && (a = !0);
				} else a || Op(o).view && (a = !0);
				Ll = !0, Tp(o, Hl === 0 ? t : t + "_" + Hl, n), Hl++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || Wl(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function Gl(e, t) {
		for (; e !== null;) e.tag === 5 ? Ep(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || Gl(e.child, t), e = e.sibling;
	}
	function Kl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (Kl(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(a(544));
				var n = t.name;
				t = mi(t.default, t.share), t !== "none" && (Ul(e, n, t, null, !1) || Gl(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function ql(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = fi(r, n), a = mi(r.default, n.paired ? r.share : r.enter);
			a === "none" ? Kl(e) : Ul(e, i, a, null, !1) ? (Kl(e), n.paired || t || Md(e, r.onEnter)) : Gl(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) ql(e, t), e = e.sibling;
		else Kl(e);
	}
	function Jl(e) {
		if (Rl !== null && Rl.size !== 0) {
			var t = Rl;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = mi(n.default, n.share);
								if (a !== "none" && (Ul(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, Md(e, n.onShare)) : Gl(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					Jl(e);
				}
				e = e.sibling;
			}
		}
	}
	function Yl(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = fi(t, e.stateNode), r = Rl === null ? void 0 : Rl.get(n), i = mi(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (Ul(e, n, i, null, !1) ? r === void 0 ? Md(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, Rl.delete(n), Md(e, t.onShare)) : Gl(e.child, !1)), Rl !== null && Jl(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Yl(e), e = e.sibling;
		else Rl !== null && Jl(e);
	}
	function Xl(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = fi(t, e.stateNode);
				t = mi(t.default, t.update), e.flags &= -5, t !== "none" && Ul(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && Xl(e);
			e = e.sibling;
		}
	}
	function Zl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, Gl(e.child, !1));
				}
				Zl(e);
			}
			e = e.sibling;
		}
	}
	function Ql(e) {
		if (e.tag === 30) e.stateNode.paired = null, Gl(e.child, !1), Zl(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Ql(e), e = e.sibling;
		else Zl(e);
	}
	function $l(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? Gl(e.child, !1) : e.subtreeFlags & 33554432 && $l(e), e = e.sibling;
	}
	function eu(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && Hl < a.length) {
					var l = a[Hl], u = Op(c);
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
				e.flags & 4 && Tp(c, Hl === 0 ? n : n + "_" + Hl, i), s && e.flags & 4 || (Bl === null && (Bl = []), Bl.push(c, Hl === 0 ? r : r + "_" + Hl, t.memoizedProps)), Hl++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : eu(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function tu(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = fi(n, r), a = mi(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(kp);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				Hl = 0, i = eu(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || Md(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && tu(e, t);
			e = e.sibling;
		}
	}
	var nu = !1, q = !1, ru = !1, iu = !1, au = typeof WeakSet == "function" ? WeakSet : Set, ou = null, su = !1, cu = !1, lu = !1, uu = !1;
	function du(e, t, n) {
		if (e = e.containerInfo, sp = gh, e = Hr(e), Ur(e)) {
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
		}, gh = !1, n = (n & 335544064) === n, ou = t, t = n ? 9270 : 1024; ou !== null;) {
			if (e = ou, n && (r = e.deletions, r !== null)) for (a = 0; a < r.length; a++) n && Yl(r[a]);
			if (e.alternate === null && e.flags & 2) n && zl(e), fu(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && Yl(r), fu(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && zl(e), fu(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, ou = r) : (n && Xl(e), fu(n));
			}
		}
		Rl = null;
	}
	function fu(e) {
		for (; ou !== null;) {
			var t = ou, n = e, r = t.alternate, i = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (i & 1024 && r !== null) {
						n = void 0, i = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = yc(t.type, i);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							Q(t, t.return, e);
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
					n && r !== null && (n = fi(r.memoizedProps, r.stateNode), i = t.memoizedProps, i = mi(i.default, i.update), i !== "none" && Ul(r, n, i, r.memoizedState = [], !0));
					break;
				default: if (i & 1024) throw Error(a(163));
			}
			if (r = t.sibling, r !== null) {
				r.return = t.return, ou = r;
				break;
			}
			ou = t.return;
		}
	}
	function pu(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				Nu(e, n), r & 4 && yl(5, n);
				break;
			case 1:
				if (Nu(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						Q(n, n.return, e);
					}
					else {
						var i = yc(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							Q(n, n.return, e);
						}
					}
				}
				r & 64 && xl(n), r & 512 && Cl(n, n.return);
				break;
			case 3:
				if (Nu(e, n), r & 64 && (e = n.updateQueue, e !== null)) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
							t = n.child.stateNode;
							break;
						case 1: t = n.child.stateNode;
					}
					try {
						bo(e, t);
					} catch (e) {
						Q(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && Il(n);
			case 26:
			case 5:
				Nu(e, n), t === null && r & 4 && Al(n), r & 512 && Cl(n, n.return);
				break;
			case 12:
				Nu(e, n);
				break;
			case 31:
				Nu(e, n), r & 4 && Su(e, n);
				break;
			case 13:
				Nu(e, n), r & 4 && Cu(e, n), r & 64 && (e = n.memoizedState, e !== null && (e = e.dehydrated, e !== null && (n = gf.bind(null, n), cm(e, n))));
				break;
			case 22:
				if (r = n.memoizedState !== null || nu, !r) {
					var a = t !== null && t.memoizedState !== null || q;
					t = nu, i = q, nu = r, (q = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), Fu(e, n, r)) : Nu(e, n), nu = t, q = i;
				}
				break;
			case 30:
				Nu(e, n), r & 512 && Cl(n, n.return);
				break;
			case 7: r & 512 && Cl(n, n.return);
			default: Nu(e, n);
		}
	}
	function mu(e, t) {
		for (e = e.child; e !== null;) hu(e, t), e = e.sibling;
	}
	function hu(e, t) {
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
					Q(e, e.return, t);
				}
				gu(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, U = !0;
				} catch (t) {
					Q(e, e.return, t);
				}
				break;
			case 18:
				try {
					var s = e.stateNode;
					t ? wp(s, !0) : wp(e.stateNode, !1);
				} catch (t) {
					Q(e, e.return, t);
				}
				break;
			case 22:
			case 23:
				e.memoizedState === null && mu(e, t);
				break;
			default: mu(e, t);
		}
	}
	function gu(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			a: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						hu(n, r);
						break a;
					case 22:
						n.memoizedState === null && gu(n, r);
						break a;
					default: gu(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function _u(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, _u(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && Et(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var vu = null, yu = !1;
	function bu(e, t, n) {
		for (n = n.child; n !== null;) xu(e, t, n), n = n.sibling;
	}
	function xu(e, t, n) {
		if (Xe && typeof Xe.onCommitFiberUnmount == "function") try {
			Xe.onCommitFiberUnmount(Ye, n);
		} catch {}
		switch (n.tag) {
			case 26:
				q || wl(n, t), bu(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !q && (n = n.stateNode, n.parentNode.removeChild(n));
				break;
			case 27:
				q || wl(n, t), Dl(n);
				var r = vu, i = yu;
				Sp(n.type) && (vu = n.stateNode, yu = !1), bu(e, t, n), gm(n.stateNode, n.type, n.memoizedProps), vu = r, yu = i;
				break;
			case 5: q || wl(n, t), Dl(n);
			case 6:
				if (n.tag === 6 && Dl(n), r = vu, i = yu, vu = null, bu(e, t, n), vu = r, yu = i, vu !== null) {
					if (yu) try {
						(vu.nodeType === 9 ? vu.body : vu.nodeName === "HTML" ? vu.ownerDocument.body : vu).removeChild(n.stateNode), U = !0;
					} catch (e) {
						Q(n, t, e);
					}
					else try {
						vu.removeChild(n.stateNode), U = !0;
					} catch (e) {
						Q(n, t, e);
					}
				}
				break;
			case 18:
				vu !== null && (yu ? (e = vu, Cp(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), Hh(e)) : Cp(vu, n.stateNode));
				break;
			case 4:
				r = vu, i = yu, vu = n.stateNode.containerInfo, yu = !0, bu(e, t, n), vu = r, yu = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				bl(2, n, t), q || bl(4, n, t), bu(e, t, n);
				break;
			case 1:
				q || (wl(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function" && Sl(n, t, r)), bu(e, t, n);
				break;
			case 21:
				bu(e, t, n);
				break;
			case 22:
				q = (r = q) || n.memoizedState !== null, bu(e, t, n), q = r;
				break;
			case 30:
				wl(n, t), bu(e, t, n);
				break;
			case 7:
				q || wl(n, t), bu(e, t, n);
				break;
			default: bu(e, t, n);
		}
	}
	function Su(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null))) {
			e = e.dehydrated;
			try {
				Hh(e);
			} catch (e) {
				Q(t, t.return, e);
			}
		}
	}
	function Cu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null && (e = e.dehydrated, e !== null)))) try {
			Hh(e);
		} catch (e) {
			Q(t, t.return, e);
		}
	}
	function wu(e) {
		switch (e.tag) {
			case 31:
			case 13:
			case 19:
				var t = e.stateNode;
				return t === null && (t = e.stateNode = new au()), t;
			case 22: return e = e.stateNode, t = e._retryCache, t === null && (t = e._retryCache = new au()), t;
			default: throw Error(a(435, e.tag));
		}
	}
	function Tu(e, t) {
		var n = wu(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = _f.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function Eu(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var i = 0; i < r.length; i++) {
			var o = r[i], s = e, c = t, l = c;
			a: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (Sp(l.type)) {
							vu = l.stateNode, yu = !1;
							break a;
						}
						break;
					case 5:
						vu = l.stateNode, yu = !1;
						break a;
					case 3:
					case 4:
						vu = l.stateNode.containerInfo, yu = !0;
						break a;
				}
				l = l.return;
			}
			if (vu === null) throw Error(a(160));
			xu(s, c, o), vu = null, yu = !1, s = o.alternate, s !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) Ou(t, e, n), t = t.sibling;
	}
	var Du = null;
	function Ou(e, t, n) {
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
				Eu(t, e, n), ku(e), i & 4 && (bl(3, e, e.return), yl(3, e), bl(5, e, e.return));
				break;
			case 1:
				Eu(t, e, n), ku(e), i & 512 && (q || r === null || wl(r, r.return)), i & 64 && nu && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (o = Du, Eu(t, e, n), ku(e), i & 512 && (q || r === null || wl(r, r.return)), i & 4) {
					if (i = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (nu) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, i = o.ownerDocument || o;
										b: switch (t) {
											case "title":
												r = i.getElementsByTagName("title")[0], (!r || r[wt] || r[_t] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = i.createElement(t), i.head.insertBefore(r, i.querySelector("head > title"))), np(r, t, n), r[_t] = e, At(r), t = r;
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
										r[_t] = e, At(r), t = r;
									}
									e.stateNode = t;
								}
							} else nu || Km(o, e.type, e.stateNode);
						} else e.stateNode = Bm(o, n, e.memoizedProps);
					} else i === n ? n === null && e.stateNode !== null && jl(e, e.memoizedProps, r.memoizedProps) : (i === null ? (t = r.stateNode, t === null || q || t.parentNode.removeChild(t)) : i.count--, n === null ? nu || Km(o, e.type, e.stateNode) : Bm(o, n, e.memoizedProps));
				}
				break;
			case 27:
				Eu(t, e, n), ku(e), i & 512 && (q || r === null || wl(r, r.return)), r !== null && i & 4 && jl(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = ru, ru = !1, Eu(t, e, n), ru = o, ku(e), i & 512 && (q || r === null || wl(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						an(t, ""), U = !0;
					} catch (t) {
						Q(e, e.return, t);
					}
				}
				i & 4 && e.stateNode != null && (t = e.memoizedProps, jl(e, t, r === null ? t : r.memoizedProps)), i & 1024 && (iu = !0);
				break;
			case 6:
				if (Eu(t, e, n), ku(e), i & 4) {
					if (e.stateNode === null) throw Error(a(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, U = !0;
					} catch (t) {
						Q(e, e.return, t);
					}
				}
				break;
			case 3:
				if (U = !1, Wm = null, o = Du, Du = bm(t.containerInfo), Eu(t, e, n), Du = o, ku(e), i & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					Q(e, e.return, t);
				}
				iu && (iu = !1, Au(e)), U = !1;
				break;
			case 4:
				i = ru, ru = nu, r = Bt(), o = Du, Du = bm(e.stateNode.containerInfo), Eu(t, e, n), ku(e), Du = o, U && cu && (lu = !0), U = r, ru = i;
				break;
			case 12:
				Eu(t, e, n), ku(e);
				break;
			case 31:
				Eu(t, e, n), ku(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Tu(e, t)));
				break;
			case 13:
				Eu(t, e, n), ku(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (pd = P()), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Tu(e, t)));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = nu, l = q, u = ru;
				nu = c || o, ru = u || o, q = l || s, Eu(t, e, n), q = l, ru = u, nu = c, ku(e), i & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || nu || q || (t = s || q, n = nu, r = q, nu = o || nu, q = t, Pu(e, 2), nu = n, q = r), !o && ru || mu(e, o)), i & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, Tu(e, n))));
				break;
			case 19:
				Eu(t, e, n), ku(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Tu(e, t)));
				break;
			case 30:
				i & 512 && (q || r === null || wl(r, r.return)), i = Bt(), o = cu, s = (n & 335544064) === n, c = e.memoizedProps, cu = s && mi(c.default, c.update) !== "none", Eu(t, e, n), ku(e), s && r !== null && U && (e.flags |= 4), cu = o, U = i;
				break;
			case 21: break;
			case 7: i & 512 && (q || r === null || wl(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: Eu(t, e, n), ku(e);
		}
	}
	function ku(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (Ml(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var i = e.return; i !== null;) {
					if (kl(i)) {
						var o = i.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (Ol(i)) break;
					i = i.return;
				}
				var s = r;
				if (n == null) throw Error(a(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						Fl(e, Nl(e), c, s);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (an(l, ""), n.flags &= -33), Fl(e, Nl(e), l, s);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						Pl(e, Nl(e), u, s);
						break;
					default: throw Error(a(161));
				}
			} catch (t) {
				Q(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function Au(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			Au(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, gh = !0, t.reset(), gh = !1), e = e.sibling;
		}
	}
	function ju(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) Mu(t, e), t = t.sibling;
		else tu(t, !1);
	}
	function Mu(e, t) {
		var n = e.alternate;
		if (n === null) ql(e, !1);
		else switch (e.tag) {
			case 3:
				if (uu = su = !1, Vl(), ju(t, e), !su && !lu) {
					if (e = Bl, e !== null) for (var r = 0; r < e.length; r += 3) {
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
					})), uu = !0;
				}
				Bl = null;
				break;
			case 5:
				ju(t, e);
				break;
			case 4:
				r = su, su = !1, ju(t, e), su && (lu = !0), su = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? ju(t, e) : ql(e, !1));
				break;
			case 30:
				r = su, i = Vl(), su = !1, ju(t, e), su && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = fi(a, o), o = fi(n.memoizedProps, o);
				var s = mi(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, Hl = 0, t = eu(e, n, t, o, s, a, !0), Hl !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (Md(e, e.memoizedProps.onUpdate), Bl = i) : i !== null && (i.push.apply(i, Bl), Bl = i), su = e.flags & 32 ? !0 : r;
				break;
			default: ju(t, e);
		}
	}
	function Nu(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) pu(e, t.alternate, t), t = t.sibling;
	}
	function Pu(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					bl(4, n, n.return), Pu(n, r);
					break;
				case 1:
					wl(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && Sl(n, n.return, i), Pu(n, r);
					break;
				case 27: r & 2 && gm(n.stateNode, n.type, n.memoizedProps);
				case 5:
					wl(n, n.return), n.tag !== 5 && n.tag !== 27 || Dl(n), Pu(n, r);
					break;
				case 6:
					Dl(n);
					break;
				case 26:
					wl(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || q || i.parentNode.removeChild(i), Pu(n, r);
					break;
				case 22:
					n.memoizedState === null && Pu(n, r);
					break;
				case 30:
					wl(n, n.return), Pu(n, r);
					break;
				case 7: wl(n, n.return);
				default: Pu(n, r);
			}
			e = e.sibling;
		}
	}
	function Fu(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					Fu(i, a, n), yl(4, a);
					break;
				case 1:
					if (Fu(i, a, n), r = a, i = r.stateNode, typeof i.componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						Q(r, r.return, e);
					}
					if (r = a, i = r.updateQueue, i !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) yo(l[i], c);
						} catch (e) {
							Q(r, r.return, e);
						}
					}
					s && o & 64 && xl(a), Cl(a, a.return);
					break;
				case 27: n & 2 && Il(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || El(a), Fu(i, a, n), s && r === null && o & 4 && Al(a), Cl(a, a.return);
					break;
				case 6:
					El(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || nu || Km(bm(c.ownerDocument), a.type, c), Fu(i, a, n), s && r === null && o & 4 && Al(a), Cl(a, a.return);
					break;
				case 12:
					Fu(i, a, n);
					break;
				case 31:
					Fu(i, a, n), s && o & 4 && Su(i, a);
					break;
				case 13:
					Fu(i, a, n), s && o & 4 && Cu(i, a);
					break;
				case 22:
					a.memoizedState === null && Fu(i, a, n), Cl(a, a.return);
					break;
				case 30:
					Fu(i, a, n), Cl(a, a.return);
					break;
				case 7: Cl(a, a.return);
				default: Fu(i, a, n);
			}
			t = t.sibling;
		}
	}
	function Iu(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && Oa(n));
	}
	function Lu(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== e && (t.refCount++, e != null && Oa(e));
	}
	function Ru(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) zu(e, t, n, r), t = t.sibling;
		else i && $l(t);
	}
	function zu(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && Ql(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				Ru(e, t, n, r), a & 2048 && yl(9, t);
				break;
			case 1:
				Ru(e, t, n, r);
				break;
			case 3:
				Ru(e, t, n, r), i && uu && (e = e.containerInfo, e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, e.style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), e = e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== a && (t.refCount++, a != null && Oa(a)));
				break;
			case 12:
				if (a & 2048) {
					Ru(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						Q(t, t.return, e);
					}
				} else Ru(e, t, n, r);
				break;
			case 31:
				Ru(e, t, n, r);
				break;
			case 13:
				Ru(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && Ql(t), o._visibility & 2 ? Ru(e, t, n, r) : (o._visibility |= 2, Bu(e, t, n, r, !!(t.subtreeFlags & 10256) || !1))) : (i && s !== null && s.memoizedState === null && Ql(s), o._visibility & 2 ? Ru(e, t, n, r) : Vu(e, t)), a & 2048 && Iu(s, t);
				break;
			case 24:
				Ru(e, t, n, r), a & 2048 && Lu(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate, a !== null && (Gl(a.child, !0), Gl(t.child, !0))), Ru(e, t, n, r);
				break;
			default: Ru(e, t, n, r);
		}
	}
	function Bu(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256) || !1, t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					Bu(a, o, s, c, i), yl(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, Bu(a, o, s, c, i)) : u._visibility & 2 ? Bu(a, o, s, c, i) : Vu(a, o), i && l & 2048 && Iu(o.alternate, o);
					break;
				case 24:
					Bu(a, o, s, c, i), i && l & 2048 && Lu(o.alternate, o);
					break;
				default: Bu(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function Vu(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					Vu(n, r), i & 2048 && Iu(r.alternate, r);
					break;
				case 24:
					Vu(n, r), i & 2048 && Lu(r.alternate, r);
					break;
				default: Vu(n, r);
			}
			t = t.sibling;
		}
	}
	var Hu = 8192;
	function Uu(e, t, n) {
		if (e.subtreeFlags & Hu) for (e = e.child; e !== null;) Wu(e, t, n), e = e.sibling;
	}
	function Wu(e, t, n) {
		switch (e.tag) {
			case 26:
				Uu(e, t, n), e.flags & Hu && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && Zm(n, e)) : Qm(n, Du, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				Uu(e, t, n), e.flags & Hu && (e = e.stateNode, (t & 335544128) === t && Zm(n, e));
				break;
			case 3:
			case 4:
				var r = Du;
				Du = bm(e.stateNode.containerInfo), Uu(e, t, n), Du = r;
				break;
			case 22:
				e.memoizedState === null && (r = e.alternate, r !== null && r.memoizedState !== null ? (r = Hu, Hu = 16777216, Uu(e, t, n), Hu = r) : Uu(e, t, n));
				break;
			case 30:
				if ((e.flags & Hu) !== 0 && (r = e.memoizedProps.name, r != null && r !== "auto")) {
					var i = e.stateNode;
					i.paired = null, Rl === null && (Rl = /* @__PURE__ */ new Map()), Rl.set(r, i);
				}
				Uu(e, t, n);
				break;
			default: Uu(e, t, n);
		}
	}
	function Gu(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child, e !== null)) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function Ku(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				ou = r, Yu(r, e);
			}
			Gu(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) qu(e), e = e.sibling;
	}
	function qu(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				Ku(e), e.flags & 2048 && bl(9, e, e.return);
				break;
			case 3:
				Ku(e);
				break;
			case 12:
				Ku(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, Ju(e)) : Ku(e);
				break;
			default: Ku(e);
		}
	}
	function Ju(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				ou = r, Yu(r, e);
			}
			Gu(e);
		}
		for (e = e.child; e !== null;) {
			switch (t = e, t.tag) {
				case 0:
				case 11:
				case 15:
					bl(8, t, t.return), Ju(t);
					break;
				case 22:
					n = t.stateNode, n._visibility & 2 && (n._visibility &= -3, Ju(t));
					break;
				default: Ju(t);
			}
			e = e.sibling;
		}
	}
	function Yu(e, t) {
		for (; ou !== null;) {
			var n = ou;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					bl(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: Oa(n.memoizedState.cache);
			}
			if (r = n.child, r !== null) r.return = n, ou = r;
			else a: for (n = e; ou !== null;) {
				r = ou;
				var i = r.sibling, a = r.return;
				if (_u(r), r === n) {
					ou = null;
					break a;
				}
				if (i !== null) {
					i.return = a, ou = i;
					break a;
				}
				ou = a;
			}
		}
	}
	var Xu = {
		getCacheForType: function(e) {
			var t = ba(Ea), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return ba(Ea).controller.signal;
		}
	}, Zu = typeof WeakMap == "function" ? WeakMap : Map, J = 0, Qu = null, Y = null, X = 0, Z = 0, $u = null, ed = !1, td = !1, nd = !1, rd = 0, id = 0, ad = 0, od = 0, sd = 0, cd = 0, ld = 0, ud = null, dd = null, fd = !1, pd = 0, md = 0, hd = Infinity, gd = null, _d = null, vd = 0, yd = null, bd = null, xd = 0, Sd = 0, Cd = null, wd = null, Td = null, Ed = null, Dd = null, Od = 0, kd = null;
	function Ad() {
		return J & 2 && X !== 0 ? X & -X : O.T === null ? mt() : Nf();
	}
	function jd() {
		if (cd === 0) {
			if (!(X & 536870912) || G) {
				var e = nt;
				nt <<= 1, !(nt & 3932160) && (nt = 262144), cd = e;
			} else cd = 536870912;
		}
		return e = Eo.current, e !== null && (e.flags |= 32), cd;
	}
	function Md(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = Pp(fi(e.memoizedProps, n))), Ed === null && (Ed = []), Ed.push(t.bind(null, r));
		}
	}
	function Nd(e, t, n) {
		(e === Qu && (Z === 2 || Z === 9) || e.cancelPendingCommit !== null) && (Bd(e, 0), Ld(e, X, cd, !1)), B(e, n), J & 2 && e === Qu || (e === Qu && (!(J & 2) && (od |= n), id === 4 && Ld(e, X, cd, !1)), Tf(e));
	}
	function Pd(e, t, n) {
		if (J & 6) throw Error(a(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || ot(e, t), i = r ? Jd(e, t) : Kd(e, t, !0), o = r;
		do {
			if (i === 0) {
				td && !r && Ld(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !Id(n)) i = Kd(e, t, !1), o = !1;
			else {
				if (i === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						a: {
							var c = e;
							i = ud;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (Bd(c, s).flags |= 256), s = Kd(c, s, !1), s !== 2 && s !== 6) {
								if (nd && !l) {
									c.errorRecoveryDisabledLanes |= o, od |= o, i = 4;
									break a;
								}
								o = dd, dd = i, o !== null && (dd === null ? dd = o : dd.push.apply(dd, o));
							}
							i = s;
						}
						if (o = !1, i !== 2) continue;
					}
				}
				if (i === 1) {
					Bd(e, 0), Ld(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, o = i, o) {
						case 0:
						case 1: throw Error(a(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Ld(r, t, cd, !ed);
							break a;
						case 2:
							dd = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(a(329));
					}
					if ((t & 62914560) === t && (i = pd + 300 - P(), 10 < i)) {
						if (Ld(r, t, cd, !ed), at(r, 0, !0) !== 0) break a;
						xd = t, r.timeoutHandle = gp(Fd.bind(null, r, n, dd, gd, fd, t, cd, od, ld, ed, o, "Throttled", -0, 0), i);
						break a;
					}
					Fd(r, n, dd, gd, fd, t, cd, od, ld, ed, o, null, -0, 0);
				}
				break;
			}
		} while (1);
		Tf(e);
	}
	function Fd(e, t, n, r, i, a, o, s, c, l, u, d, f, p) {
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
			unsuspend: pn
		}, Rl = null, Wu(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? pd - P() : (a & 4194048) === a ? md - P() : 0, m = eh(d, m), m !== null) ? (xd = a, e.cancelPendingCommit = m(tf.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Ld(e, a, o, !l)) : tf(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function Id(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue, n !== null && (n = n.stores, n !== null))) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!Ir(a(), i)) return !1;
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
	function Ld(e, t, n, r) {
		t = st(e, t), t &= ~sd, t &= ~od, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - Qe(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && lt(e, n, t);
	}
	function Rd() {
		return J & 6 ? !0 : (Ef(0, !1), !1);
	}
	function zd() {
		if (Y !== null) {
			if (Z === 0) var e = Y.return;
			else e = Y, fa = da = null, ts(e), eo = null, to = 0, e = Y;
			for (; e !== null;) vl(e.alternate, e), e = e.return;
			Y = null;
		}
	}
	function Bd(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), xd = 0, zd(), Qu = e, Y = n = ki(e.current, null), X = t, Z = 0, $u = null, ed = !1, td = ot(e, t), nd = !1, ld = cd = sd = od = ad = id = 0, dd = ud = null, fd = !1, rd = st(e, t), yi(), n;
	}
	function Vd(e, t) {
		K = null, O.H = dc, t === Wa || t === Ka ? (t = Qa(), Z = 3) : t === Ga ? (t = Qa(), Z = 4) : Z = t === kc ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, $u = t, Y === null && (id = 1, Cc(e, Li(t, e.current)));
	}
	function Hd() {
		var e = Eo.current;
		return e === null ? !0 : (X & 4194048) === X ? Do === null : (X & 62914560) === X || X & 536870912 ? e === Do : !1;
	}
	function Ud() {
		var e = O.H;
		return O.H = dc, e === null ? dc : e;
	}
	function Wd() {
		var e = O.A;
		return O.A = Xu, e;
	}
	function Gd() {
		id = 4, ed || (X & 4194048) !== X && Eo.current !== null || (td = !0), !(ad & 134217727) && !(od & 134217727) || Qu === null || Ld(Qu, X, cd, !1);
	}
	function Kd(e, t, n) {
		var r = J;
		J |= 2;
		var i = Ud(), a = Wd();
		(Qu !== e || X !== t) && (gd = null, Bd(e, t)), t = !1;
		var o = id;
		a: do
			try {
				if (Z !== 0 && Y !== null) {
					var s = Y, c = $u;
					switch (Z) {
						case 8:
							zd(), o = 6;
							break a;
						case 3:
						case 2:
						case 9:
						case 6:
							Eo.current === null && (t = !0);
							var l = Z;
							if (Z = 0, $u = null, Qd(e, s, c, l), n && td) {
								o = 0;
								break a;
							}
							break;
						default: l = Z, Z = 0, $u = null, Qd(e, s, c, l);
					}
				}
				qd(), o = id;
				break;
			} catch (t) {
				Vd(e, t);
			}
		while (1);
		return t && e.shellSuspendCounter++, fa = da = null, J = r, O.H = i, O.A = a, Y === null && (Qu = null, X = 0, yi()), o;
	}
	function qd() {
		for (; Y !== null;) Xd(Y);
	}
	function Jd(e, t) {
		var n = J;
		J |= 2;
		var r = Ud(), i = Wd();
		Qu !== e || X !== t ? (gd = null, hd = P() + 500, Bd(e, t)) : td = ot(e, t);
		a: do
			try {
				if (Z !== 0 && Y !== null) {
					t = Y;
					var o = $u;
					b: switch (Z) {
						case 1:
							Z = 0, $u = null, Qd(e, t, o, 1);
							break;
						case 2:
						case 9:
							if (Ja(o)) {
								Z = 0, $u = null, Zd(t);
								break;
							}
							t = function() {
								Z !== 2 && Z !== 9 || Qu !== e || (Z = 7), Tf(e);
							}, o.then(t, t);
							break a;
						case 3:
							Z = 7;
							break a;
						case 4:
							Z = 5;
							break a;
						case 7:
							Ja(o) ? (Z = 0, $u = null, Zd(t)) : (Z = 0, $u = null, Qd(e, t, o, 7));
							break;
						case 5:
							var s = null;
							switch (Y.tag) {
								case 26: s = Y.memoizedState;
								case 5:
								case 27:
									var c = Y;
									if (s ? Ym(s) : c.stateNode.complete) {
										Z = 0, $u = null;
										var l = c.sibling;
										if (l !== null) Y = l;
										else {
											var u = c.return;
											u === null ? Y = null : (Y = u, $d(u));
										}
										break b;
									}
							}
							Z = 0, $u = null, Qd(e, t, o, 5);
							break;
						case 6:
							Z = 0, $u = null, Qd(e, t, o, 6);
							break;
						case 8:
							zd(), id = 6;
							break a;
						default: throw Error(a(462));
					}
				}
				Yd();
				break;
			} catch (t) {
				Vd(e, t);
			}
		while (1);
		return fa = da = null, O.H = r, O.A = i, J = n, Y === null ? (Qu = null, X = 0, yi(), id) : 0;
	}
	function Yd() {
		for (; Y !== null && !Ve();) Xd(Y);
	}
	function Xd(e) {
		var t = ll(e.alternate, e, rd);
		e.memoizedProps = e.pendingProps, t === null ? $d(e) : Y = t;
	}
	function Zd(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = Uc(n, t, t.pendingProps, t.type, void 0, X);
				break;
			case 11:
				t = Uc(n, t, t.pendingProps, t.type.render, t.ref, X);
				break;
			case 5:
				ts(t);
				var r = t;
				r === Qi && (G ? (aa(r), r.tag === 5 && r.stateNode != null && ($i = r.stateNode)) : (aa(r), G = !0));
			default: vl(n, t), t = Y = Ai(t, rd), t = ll(n, t, rd);
		}
		e.memoizedProps = e.pendingProps, t === null ? $d(e) : Y = t;
	}
	function Qd(e, t, n, r) {
		fa = da = null, ts(t), eo = null, to = 0;
		var i = t.return;
		try {
			if (Oc(e, i, t, n, X)) {
				id = 1, Cc(e, Li(n, e.current)), Y = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw Y = i, t;
			id = 1, Cc(e, Li(n, e.current)), Y = null;
			return;
		}
		t.flags & 32768 ? (G || r === 1 ? e = !0 : td || X & 536870912 ? e = !1 : (ed = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = Eo.current, r !== null && r.tag === 13 && (r.flags |= 16384))), ef(t, e)) : $d(t);
	}
	function $d(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				ef(t, ed);
				return;
			}
			e = t.return;
			var n = gl(t.alternate, t, rd);
			if (n !== null) {
				Y = n;
				return;
			}
			if (t = t.sibling, t !== null) {
				Y = t;
				return;
			}
			Y = t = e;
		} while (t !== null);
		id === 0 && (id = 5);
	}
	function ef(e, t) {
		do {
			var n = _l(e.alternate, e);
			if (n !== null) {
				n.flags &= 32767, Y = n;
				return;
			}
			if (n = e.return, n !== null && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null), !t && (e = e.sibling, e !== null)) {
				Y = e;
				return;
			}
			Y = e = n;
		} while (e !== null);
		id = 6, Y = null;
	}
	function tf(e, t, n, r, i, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			uf();
		while (vd !== 0);
		if (J & 6) throw Error(a(327));
		if (t !== null) {
			if (t === e.current) throw Error(a(177));
			e === Qu && (Y = Qu = null, X = 0), bd = t, yd = e, xd = n, Cd = i, wd = r, nf(e, t, n, s, c, l, f);
		}
	}
	function nf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (Sd = s, s |= vi, V(e, n, s, r, i, a), Ed = null, (n & 335544064) === n ? (Dd = ja(e), r = 10262) : (Dd = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, vf(F, function() {
			return df(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), Ll = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = O.T, O.T = null, i = k.p, k.p = 2, a = J, J |= 4;
			try {
				du(e, t, n);
			} finally {
				J = a, k.p = i, O.T = r;
			}
		}
		vd = 1, Ll ? Td = Mp(o, e.containerInfo, Dd, of, sf, af, cf, df, rf, null, null) : (of(), sf(), cf());
	}
	function rf(e) {
		if (vd !== 0) {
			var t = yd.onRecoverableError;
			t(e, { componentStack: null });
		}
	}
	function af() {
		vd === 3 && (vd = 0, Mu(bd, yd), vd = 4);
	}
	function of() {
		if (vd === 1) {
			vd = 0;
			var e = yd, t = bd, n = xd, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = O.T, O.T = null;
				var i = k.p;
				k.p = 2;
				var a = J;
				J |= 4;
				try {
					cu = lu = !1, Ou(t, e, n), n = cp;
					var o = Hr(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && Vr(s.ownerDocument.documentElement, s)) {
						if (c !== null && Ur(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = Br(s, h), v = Br(s, g);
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
					J = a, k.p = i, O.T = r;
				}
			}
			e.current = t, vd = 2;
		}
	}
	function sf() {
		if (vd === 2) {
			vd = 0;
			var e = yd, t = bd, n = !!(t.flags & 8772);
			if (t.subtreeFlags & 8772 || n) {
				n = O.T, O.T = null;
				var r = k.p;
				k.p = 2;
				var i = J;
				J |= 4;
				try {
					pu(e, t.alternate, t);
				} finally {
					J = i, k.p = r, O.T = n;
				}
			}
			vd = 3;
		}
	}
	function cf() {
		if (vd === 4 || vd === 3) {
			vd = 0;
			var e = Td;
			Td = null, He();
			var t = yd, n = bd, r = xd, i = wd, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? vd = 5 : (vd = 0, bd = yd = null, lf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (_d = null), pt(r), n = n.stateNode, Xe && typeof Xe.onCommitFiberRoot == "function") try {
				Xe.onCommitFiberRoot(Ye, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = O.T, a = k.p, k.p = 2, O.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					O.T = n, k.p = a;
				}
			}
			if (i = Ed, o = Dd, Dd = null, i !== null && (Ed = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) n = (0, i[c])(o), n !== void 0 && e.finished.finally(n);
			xd & 3 && uf(), Tf(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === kd ? Od++ : (Od = 0, kd = t) : (Od = 0, kd = null), Ef(0, !1);
		}
	}
	function lf(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache, t != null && (e.pooledCache = null, Oa(t)));
	}
	function uf() {
		return Td !== null && (Td.skipTransition(), Td = null), of(), sf(), cf(), df();
	}
	function df() {
		if (vd !== 5) return !1;
		var e = yd, t = Sd;
		Sd = 0;
		var n = pt(xd), r = O.T, i = k.p;
		try {
			k.p = 32 > n ? 32 : n, O.T = null, n = Cd, Cd = null;
			var o = yd, s = xd;
			if (vd = 0, bd = yd = null, xd = 0, J & 6) throw Error(a(331));
			var c = J;
			if (J |= 4, qu(o.current), zu(o, o.current, s, n), J = c, Ef(0, !1), Xe && typeof Xe.onPostCommitFiberRoot == "function") try {
				Xe.onPostCommitFiberRoot(Ye, o);
			} catch {}
			return !0;
		} finally {
			k.p = i, O.T = r, lf(e, t);
		}
	}
	function ff(e, t, n) {
		t = Li(n, t), t = Tc(e.stateNode, t, 2), e = po(e, t, 2), e !== null && (B(e, 2), Tf(e));
	}
	function Q(e, t, n) {
		if (e.tag === 3) ff(e, e, n);
		else for (; t !== null;) {
			if (t.tag === 3) {
				ff(t, e, n);
				break;
			}
			if (t.tag === 1) {
				var r = t.stateNode;
				if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (_d === null || !_d.has(r))) {
					e = Li(n, e), n = Ec(2), r = po(t, n, 2), r !== null && (Dc(n, r, t, e), B(r, 2), Tf(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function pf(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new Zu();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else i = r.get(t), i === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (nd = !0, i.add(n), e = mf.bind(null, e, t, n), t.then(e, e));
	}
	function mf(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, Qu === e && (X & n) === n && (id === 4 || id === 3 && (X & 62914560) === X && 300 > P() - pd ? J & 2 ? sd |= n : Bd(e, 0) : sd |= n, ld === X && (ld = 0)), Tf(e);
	}
	function hf(e, t) {
		t === 0 && (t = R()), e = Si(e, t), e !== null && (B(e, t), Tf(e));
	}
	function gf(e) {
		var t = e.memoizedState, n = 0;
		t !== null && (n = t.retryLane), hf(e, n);
	}
	function _f(e, t) {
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
		r !== null && r.delete(t), hf(e, n);
	}
	function vf(e, t) {
		return N(e, t);
	}
	var yf = null, bf = null, xf = !1, Sf = !1, Cf = !1, wf = 0;
	function Tf(e) {
		e !== bf && e.next === null && (bf === null ? yf = bf = e : bf = bf.next = e), Sf = !0, xf || (xf = !0, Mf());
	}
	function Ef(e, t) {
		if (!Cf && Sf) {
			Cf = !0;
			do
				for (var n = !1, r = yf; r !== null;) {
					if (!t) {
						if (e !== 0) {
							var i = r.pendingLanes;
							if (i === 0) var a = 0;
							else {
								var o = r.suspendedLanes, s = r.pingedLanes;
								a = (1 << 31 - Qe(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, jf(r, a));
						} else a = X, a = at(r, r === Qu ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || ot(r, a) || (n = !0, jf(r, a));
					}
					r = r.next;
				}
			while (n);
			Cf = !1;
		}
	}
	function Df() {
		Of();
	}
	function Of() {
		Sf = xf = !1;
		var e = 0;
		wf !== 0 && hp() && (e = wf);
		for (var t = P(), n = null, r = yf; r !== null;) {
			var i = r.next, a = kf(r, t);
			a === 0 ? (r.next = null, n === null ? yf = i : n.next = i, i === null && (bf = n)) : (n = r, (e !== 0 || a & 3) && (Sf = !0)), r = i;
		}
		vd !== 0 && vd !== 5 || Ef(e, !1), wf !== 0 && (wf = 0);
	}
	function kf(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - Qe(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = ct(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = Qu, n = X, n = at(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (Z === 2 || Z === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && Be(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || ot(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && Be(r), pt(n)) {
				case 2:
				case 8:
					n = Ge;
					break;
				case 32:
					n = F;
					break;
				case 268435456:
					n = I;
					break;
				default: n = F;
			}
			return r = Af.bind(null, e), n = N(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && Be(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function Af(e, t) {
		if (vd !== 0 && vd !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (uf() && e.callbackNode !== n) return null;
		var r = X;
		return r = at(e, e === Qu ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Pd(e, r, t), kf(e, P()), e.callbackNode != null && e.callbackNode === n ? Af.bind(null, e) : null);
	}
	function jf(e, t) {
		if (uf()) return null;
		Pd(e, t, !0);
	}
	function Mf() {
		bp(function() {
			J & 6 ? N(We, Df) : Of();
		});
	}
	function Nf() {
		if (wf === 0) {
			var e = Pa;
			e === 0 && (e = L, L <<= 1, !(L & 261888) && (L = 256)), wf = e;
		}
		return wf;
	}
	function Pf(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : fn(e);
	}
	function Ff(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Pf((i[vt] || null).action), o = r.submitter;
			o && (t = (t = o[vt] || null) ? Pf(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
			var s = new Pn("action", "action", null, r, i);
			e.push({
				event: s,
				listeners: [{
					instance: null,
					listener: function() {
						if (r.defaultPrevented) {
							if (wf !== 0) {
								var e = new FormData(i, o);
								Zs(n, {
									pending: !0,
									data: e,
									method: i.method,
									action: a
								}, null, e);
							}
						} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), Zs(n, {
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
	for (var If = 0; If < li.length; If++) {
		var Lf = li[If];
		ui(Lf.toLowerCase(), "on" + (Lf[0].toUpperCase() + Lf.slice(1)));
	}
	ui(ti, "onAnimationEnd"), ui(ni, "onAnimationIteration"), ui(ri, "onAnimationStart"), ui("dblclick", "onDoubleClick"), ui("focusin", "onFocus"), ui("focusout", "onBlur"), ui(ii, "onTransitionRun"), ui(ai, "onTransitionStart"), ui(oi, "onTransitionCancel"), ui(si, "onTransitionEnd"), Ft("onMouseEnter", ["mouseout", "mouseover"]), Ft("onMouseLeave", ["mouseout", "mouseover"]), Ft("onPointerEnter", ["pointerout", "pointerover"]), Ft("onPointerLeave", ["pointerout", "pointerover"]), Pt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Pt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Pt("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), Pt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), Pt("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), Pt("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
	var Rf = "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "), zf = new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(Rf));
	function Bf(e, t) {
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
						hi(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						hi(e);
					}
					i.currentTarget = null, a = c;
				}
			}
		}
	}
	function $(e, t) {
		var n = t[bt];
		n === void 0 && (n = t[bt] = /* @__PURE__ */ new Set());
		var r = e + "__bubble";
		n.has(r) || (Wf(t, e, 2, !1), n.add(r));
	}
	function Vf(e, t, n) {
		var r = 0;
		t && (r |= 4), Wf(n, e, r, t);
	}
	var Hf = "_reactListening" + Math.random().toString(36).slice(2);
	function Uf(e) {
		if (!e[Hf]) {
			e[Hf] = !0, Mt.forEach(function(t) {
				t !== "selectionchange" && (zf.has(t) || Vf(t, !1, e), Vf(t, !0, e));
			});
			var t = e.nodeType === 9 ? e : e.ownerDocument;
			t === null || t[Hf] || (t[Hf] = !0, Vf("selectionchange", !1, t));
		}
	}
	function Wf(e, t, n, r) {
		switch (Ch(t)) {
			case 2:
				var i = _h;
				break;
			case 8:
				i = vh;
				break;
			default: i = yh;
		}
		n = i.bind(null, t, n, e), i = void 0, !Cn || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
			capture: !0,
			passive: i
		}) : i === void 0 ? e.addEventListener(t, n, !1) : e.addEventListener(t, n, { passive: i });
	}
	function Gf(e, t, n, r, i) {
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
					if (o = H(c), o === null) return;
					if (l = o.tag, l === 5 || l === 6 || l === 26 || l === 27) {
						r = a = o;
						continue a;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		bn(function() {
			var r = a, i = hn(n), o = [];
			a: {
				var c = ci.get(e);
				if (c !== void 0) {
					var l = Pn, u = e;
					switch (e) {
						case "keypress": if (kn(n) === 0) break a;
						case "keydown":
						case "keyup":
							l = Qn;
							break;
						case "focusin":
							u = "focus", l = Un;
							break;
						case "focusout":
							u = "blur", l = Un;
							break;
						case "beforeblur":
						case "afterblur":
							l = Un;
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
							l = Vn;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							l = Hn;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							l = tr;
							break;
						case ti:
						case ni:
						case ri:
							l = Wn;
							break;
						case si:
							l = nr;
							break;
						case "scroll":
						case "scrollend":
							l = In;
							break;
						case "wheel":
							l = rr;
							break;
						case "copy":
						case "cut":
						case "paste":
							l = Gn;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							l = $n;
							break;
						case "submit":
							l = er;
							break;
						case "toggle":
						case "beforetoggle": l = ir;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? c === null ? null : c + "Capture" : c;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, g = g.tag, g !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = xn(m, p), g != null && d.push(Kf(m, g, h))), f) break;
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
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== mn && (u = n.relatedTarget || n.fromElement) && (H(u) || u[yt])) break a;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, l = l ? H(l) : null, l !== null && (f = s(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = Vn, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = $n, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : Ot(c), h = l == null ? u : Ot(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, H(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? ne(c, l, Jf) : null, c !== null && Yf(o, u, c, d, !1), l !== null && f !== null && Yf(o, f, l, d, !0)));
				}
				a: {
					if (c = r ? Ot(r) : window, l = c.nodeName && c.nodeName.toLowerCase(), l === "select" || l === "input" && c.type === "file") var _ = wr;
					else if (vr(c)) {
						if (Tr) _ = Pr;
						else {
							_ = Mr;
							var v = jr;
						}
					} else l = c.nodeName, !l || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && ln(r.elementType) && (_ = wr) : _ = Nr;
					if (_ &&= _(e, r)) {
						yr(o, _, n, i);
						break a;
					}
					v && v(e, c, r);
				}
				switch (v = r ? Ot(r) : window, e) {
					case "focusin":
						(vr(v) || v.contentEditable === "true") && (Gr = v, Kr = r, qr = null);
						break;
					case "focusout":
						qr = Kr = Gr = null;
						break;
					case "mousedown":
						Jr = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						Jr = !1, Yr(o, n, i);
						break;
					case "selectionchange": if (Wr) break;
					case "keydown":
					case "keyup": Yr(o, n, i);
				}
				var y;
				if (or) b: {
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
				else mr ? fr(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (lr && n.locale !== "ko" && (mr || b !== "onCompositionStart" ? b === "onCompositionEnd" && mr && (y = On()) : (Tn = i, En = "value" in Tn ? Tn.value : Tn.textContent, mr = !0)), v = qf(r, b), 0 < v.length && (b = new Kn(b, e, null, n, i), o.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = pr(n), y !== null && (b.data = y)))), (y = cr ? hr(e, n) : gr(e, n)) && (b = qf(r, "onBeforeInput"), 0 < b.length && (v = new Kn("onBeforeInput", "beforeinput", null, n, i), o.push({
					event: v,
					listeners: b
				}), v.data = y)), Ff(o, e, r, n, i);
			}
			Bf(o, t);
		});
	}
	function Kf(e, t, n) {
		return {
			instance: e,
			listener: t,
			currentTarget: n
		};
	}
	function qf(e, t) {
		for (var n = t + "Capture", r = []; e !== null;) {
			var i = e, a = i.stateNode;
			if (i = i.tag, i !== 5 && i !== 26 && i !== 27 || a === null || (i = xn(e, n), i != null && r.unshift(Kf(e, i, a)), i = xn(e, t), i != null && r.push(Kf(e, i, a))), e.tag === 3) return r;
			e = e.return;
		}
		return [];
	}
	function Jf(e) {
		if (e === null) return null;
		do
			e = e.return;
		while (e && e.tag !== 5 && e.tag !== 27);
		return e || null;
	}
	function Yf(e, t, n, r, i) {
		for (var a = t._reactName, o = []; n !== null && n !== r;) {
			var s = n, c = s.alternate, l = s.stateNode;
			if (s = s.tag, c !== null && c === r) break;
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = xn(n, a), l != null && o.unshift(Kf(n, l, c))) : i || (l = xn(n, a), l != null && o.push(Kf(n, l, c)))), n = n.return;
		}
		o.length !== 0 && e.push({
			event: t,
			listeners: o
		});
	}
	var Xf = /\r\n?/g, Zf = /\u0000|\uFFFD/g;
	function Qf(e) {
		return (typeof e == "string" ? e : "" + e).replace(Xf, "\n").replace(Zf, "");
	}
	function $f(e, t) {
		return t = Qf(t), Qf(e) === t;
	}
	function ep(e, t, n, r, i, o) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || an(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && an(e, "" + r);
				else return;
				break;
			case "className":
				Vt(e, "class", r);
				break;
			case "tabIndex":
				Vt(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				Vt(e, n, r);
				break;
			case "style":
				cn(e, r, o);
				return;
			case "data": if (t !== "object") {
				Vt(e, "data", r);
				break;
			}
			case "src":
			case "href":
				if (r === "" && (t !== "a" || n !== "href") || r == null || typeof r == "function" || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = fn(r), e.setAttribute(n, r);
				break;
			case "action":
			case "formAction":
				if (typeof r == "function") {
					e.setAttribute(n, "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");
					break;
				}
				if (typeof o == "function" && (n === "formAction" ? (t !== "input" && ep(e, t, "name", i.name, i, null), ep(e, t, "formEncType", i.formEncType, i, null), ep(e, t, "formMethod", i.formMethod, i, null), ep(e, t, "formTarget", i.formTarget, i, null)) : (ep(e, t, "encType", i.encType, i, null), ep(e, t, "method", i.method, i, null), ep(e, t, "target", i.target, i, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = fn(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = pn);
				return;
			case "onScroll":
				r != null && $("scroll", e);
				return;
			case "onScrollEnd":
				r != null && $("scrollend", e);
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
				n = fn(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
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
				$("beforetoggle", e), $("toggle", e), W(e, "popover", r);
				break;
			case "xlinkActuate":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				Ht(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				Ht(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				Ht(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				Ht(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				W(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = un.get(n) || n, W(e, n, r);
			else return;
		}
		U = !0;
	}
	function tp(e, t, n, r, i, o) {
		switch (n) {
			case "style":
				cn(e, r, o);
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
				if (typeof r == "string") an(e, r);
				else if (typeof r == "number" || typeof r == "bigint") an(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && $("scroll", e);
				return;
			case "onScrollEnd":
				r != null && $("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = pn);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref": return;
			case "innerText":
			case "textContent": return;
			default:
				if (!Nt.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (i = n.endsWith("Capture"), o = n.slice(2, i ? n.length - 7 : void 0), t = e[vt] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(o, t, i), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(o, r, i);
						break a;
					}
					U = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : W(e, n, r);
				}
				return;
		}
		U = !0;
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
				$("error", e), $("load", e);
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
						default: ep(e, t, o, s, n, null);
					}
				}
				i && ep(e, t, "srcSet", n.srcSet, n, null), r && ep(e, t, "src", n.src, n, null);
				return;
			case "input":
				$("invalid", e);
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
						default: ep(e, t, r, d, n, null);
					}
				}
				Zt(e, o, c, l, u, s, i, !1);
				return;
			case "select":
				for (i in $("invalid", e), r = s = o = null, n) if (n.hasOwnProperty(i) && (c = n[i], c != null)) switch (i) {
					case "value":
						o = c;
						break;
					case "defaultValue":
						s = c;
						break;
					case "multiple": r = c;
					default: ep(e, t, i, c, n, null);
				}
				t = o, n = s, e.multiple = !!r, t == null ? n != null && $t(e, !!r, n, !0) : $t(e, !!r, t, !1);
				return;
			case "textarea":
				for (s in $("invalid", e), o = i = r = null, n) if (n.hasOwnProperty(s) && (c = n[s], c != null)) switch (s) {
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
					default: ep(e, t, s, c, n, null);
				}
				rn(e, r, i, o);
				return;
			case "option":
				for (l in n) if (n.hasOwnProperty(l) && (r = n[l], r != null)) switch (l) {
					case "selected":
						e.selected = r && typeof r != "function" && typeof r != "symbol";
						break;
					default: ep(e, t, l, r, n, null);
				}
				return;
			case "dialog":
				$("beforetoggle", e), $("toggle", e), $("cancel", e), $("close", e);
				break;
			case "iframe":
			case "object":
				$("load", e);
				break;
			case "video":
			case "audio":
				for (r = 0; r < Rf.length; r++) $(Rf[r], e);
				break;
			case "image":
				$("error", e), $("load", e);
				break;
			case "details":
				$("toggle", e);
				break;
			case "embed":
			case "source":
			case "link": $("error", e), $("load", e);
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
					default: ep(e, t, u, r, n, null);
				}
				return;
			default: if (ln(t)) {
				for (d in n) n.hasOwnProperty(d) && (r = n[d], r !== void 0 && tp(e, t, d, r, n, void 0));
				return;
			}
		}
		for (c in n) n.hasOwnProperty(c) && (r = n[c], r != null && ep(e, t, c, r, n, null));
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
						default: r.hasOwnProperty(m) || ep(e, t, m, null, r, f);
					}
				}
				for (var p in r) {
					var m = r[p];
					if (f = n[p], r.hasOwnProperty(p) && (m != null || f != null)) switch (p) {
						case "type":
							m !== f && (U = !0), o = m;
							break;
						case "name":
							m !== f && (U = !0), i = m;
							break;
						case "checked":
							m !== f && (U = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (U = !0), d = m;
							break;
						case "value":
							m !== f && (U = !0), s = m;
							break;
						case "defaultValue":
							m !== f && (U = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(a(137, t));
							break;
						default: m !== f && ep(e, t, p, m, r, f);
					}
				}
				Xt(e, s, c, l, u, d, o, i);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || ep(e, t, o, null, r, l);
				}
				for (i in r) if (o = r[i], l = n[i], r.hasOwnProperty(i) && (o != null || l != null)) switch (i) {
					case "value":
						o !== l && (U = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (U = !0), c = o;
						break;
					case "multiple": o !== l && (U = !0), s = o;
					default: o !== l && ep(e, t, i, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? $t(e, !!n, n ? [] : "", !1) : $t(e, !!n, t, !0)) : $t(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (i = n[c], n.hasOwnProperty(c) && i != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: ep(e, t, c, null, r, i);
				}
				for (s in r) if (i = r[s], o = n[s], r.hasOwnProperty(s) && (i != null || o != null)) switch (s) {
					case "value":
						i !== o && (U = !0), p = i;
						break;
					case "defaultValue":
						i !== o && (U = !0), m = i;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (i != null) throw Error(a(91));
						break;
					default: i !== o && ep(e, t, s, i, r, o);
				}
				tn(e, p, m);
				return;
			case "option":
				for (var h in n) if (p = n[h], n.hasOwnProperty(h) && p != null && !r.hasOwnProperty(h)) switch (h) {
					case "selected":
						e.selected = !1;
						break;
					default: ep(e, t, h, null, r, p);
				}
				for (l in r) if (p = r[l], m = n[l], r.hasOwnProperty(l) && p !== m && (p != null || m != null)) switch (l) {
					case "selected":
						p !== m && (U = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
						break;
					default: ep(e, t, l, p, r, m);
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
				for (var g in n) p = n[g], n.hasOwnProperty(g) && p != null && !r.hasOwnProperty(g) && ep(e, t, g, null, r, p);
				for (u in r) if (p = r[u], m = n[u], r.hasOwnProperty(u) && p !== m && (p != null || m != null)) switch (u) {
					case "children":
					case "dangerouslySetInnerHTML":
						if (p != null) throw Error(a(137, t));
						break;
					default: ep(e, t, u, p, r, m);
				}
				return;
			default: if (ln(t)) {
				for (var _ in n) p = n[_], n.hasOwnProperty(_) && p !== void 0 && !r.hasOwnProperty(_) && tp(e, t, _, void 0, r, p);
				for (d in r) p = r[d], m = n[d], !r.hasOwnProperty(d) || p === m || p === void 0 && m === void 0 || tp(e, t, d, p, r, m);
				return;
			}
		}
		for (var v in n) p = n[v], n.hasOwnProperty(v) && p != null && !r.hasOwnProperty(v) && ep(e, t, v, null, r, p);
		for (f in r) p = r[f], m = n[f], !r.hasOwnProperty(f) || p === m || p == null && m == null || ep(e, t, f, p, r, m);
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
		return n = lp(n).createElement(e), n[_t] = r, n[vt] = t, np(n, e, t), At(n), n;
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
		var a = H(i);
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
			n.hasOwnProperty(r) && i != null && ep(e, t, r, null, rp, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === pn && (e.onclick = null), Et(e);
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
	var xm = k.d;
	k.d = {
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
		var e = xm.f(), t = Rd();
		return e || t;
	}
	function Cm(e) {
		var t = Dt(e);
		t !== null && t.tag === 5 && t.type === "form" ? $s(t) : xm.r(e);
	}
	var wm = typeof document > "u" ? null : document;
	function Tm(e, t, n) {
		var r = wm;
		if (r && typeof t == "string" && t) {
			var i = Yt(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), ym.has(i) || (ym.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), np(t, "link", e), At(t), r.head.appendChild(t)));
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
			var i = "link[rel=\"preload\"][as=\"" + Yt(t) + "\"]";
			t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + Yt(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + Yt(n.imageSizes) + "\"]")) : i += "[href=\"" + Yt(e) + "\"]";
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
					jt(o);
				}), At(o), r.head.appendChild(o);
			}
		}
	}
	function km(e, t) {
		xm.m(e, t);
		var n = wm;
		if (n && e) {
			var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + Yt(r) + "\"][href=\"" + Yt(e) + "\"]", a = i;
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
				r = n.createElement("link"), np(r, "link", e), At(r), n.head.appendChild(r);
			}
		}
	}
	function Am(e, t, n) {
		xm.S(e, t, n);
		var r = wm;
		if (r && e) {
			var i = kt(r).hoistableStyles, a = Pm(e);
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
					At(c), np(c, "link", e), c._p = new Promise(function(e, t) {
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
			var r = kt(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), At(a), np(a, "link", e), n.head.appendChild(a)), a = {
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
			var r = kt(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0,
				type: "module"
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), At(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Nm(e, t, n, r) {
		var i = (i = Ee.current) ? bm(i) : null;
		if (!i) throw Error(a(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = kt(i).hoistableStyles, r = t.get(n), r || (r = {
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
					var o = kt(i).hoistableStyles, s = o.get(e);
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
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = kt(i).hoistableScripts, r = t.get(n), r || (r = {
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
		return "href=\"" + Yt(e) + "\"";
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
		} else t = e.createElement("link"), t[Tt] = !0, t.onload = t.onerror = jt.bind(null, t), np(t, "link", n), At(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function Rm(e) {
		return "[src=\"" + Yt(e) + "\"]";
	}
	function zm(e) {
		return "script[async]" + e;
	}
	function Bm(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + Yt(n.href) + "\"]");
				if (r) return t.instance = r, At(r), r;
				var i = S({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), At(r), np(r, "style", i), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				i = Pm(n.href);
				var o = e.querySelector(Fm(i));
				if (o) return t.state.loading |= 4, t.instance = o, At(o), o;
				r = Im(n), (i = vm.get(i)) && Hm(r, i), o = (e.ownerDocument || e).createElement("link"), At(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), np(o, "link", r), t.state.loading |= 4, Vm(o, n.precedence, e), t.instance = o;
			case "script": return o = Rm(n.src), (i = e.querySelector(zm(o))) ? (t.instance = i, At(i), i) : (r = n, (i = vm.get(o)) && (r = S({}, n), Um(r, i)), e = e.ownerDocument || e, i = e.createElement("script"), At(i), np(i, "link", r), e.head.appendChild(i), t.instance = i);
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
					t = a._p, typeof t == "object" && t && typeof t.then == "function" && (e.count++, e = nh.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, At(a);
					return;
				}
				a = t.ownerDocument || t, r = Im(r), (i = vm.get(i)) && Hm(r, i), a = a.createElement("link"), At(a);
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
		_currentValue: xe,
		_currentValue2: xe,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = z(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = z(0), this.hiddenUpdates = z(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function lh(e, t, n, r, i, a, o, s, c, l, u, d) {
		return e = new ch(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = Di(3, null, null, t), e.current = a, a.stateNode = e, t = Da(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
			element: r,
			isDehydrated: n,
			cache: t
		}, lo(a), e;
	}
	function uh(e) {
		return e ? (e = Ti, e) : Ti;
	}
	function dh(e, t, n, r, i, a) {
		i = uh(i), r.context === null ? r.context = i : r.pendingContext = i, r = fo(t), r.payload = { element: n }, a = a === void 0 ? null : a, a !== null && (r.callback = a), n = po(e, r, t), n !== null && (Nd(n, e, t), mo(n, e, t));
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
			var t = Si(e, 67108864);
			t !== null && Nd(t, e, 67108864), ph(e, 67108864);
		}
	}
	function hh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = Ad();
			t = ft(t);
			var n = Si(e, t);
			n !== null && Nd(n, e, t), ph(e, t);
		}
	}
	var gh = !0;
	function _h(e, t, n, r) {
		var i = O.T;
		O.T = null;
		var a = k.p;
		try {
			k.p = 2, yh(e, t, n, r);
		} finally {
			k.p = a, O.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = O.T;
		O.T = null;
		var a = k.p;
		try {
			k.p = 8, yh(e, t, n, r);
		} finally {
			k.p = a, O.T = i;
		}
	}
	function yh(e, t, n, r) {
		if (gh) {
			var i = bh(r);
			if (i === null) Gf(e, t, r, xh, n), Mh(e, r);
			else if (Ph(i, e, t, n, r)) r.stopPropagation();
			else if (Mh(e, r), t & 4 && -1 < jh.indexOf(e)) {
				for (; i !== null;) {
					var a = Dt(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if (a = a.stateNode, a.current.memoizedState.isDehydrated) {
								var o = it(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - Qe(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Tf(a), !(J & 6) && (hd = P() + 500, Ef(0, !1));
								}
							}
							break;
						case 31:
						case 13: s = Si(a, 2), s !== null && Nd(s, a, 2), Rd(), ph(a, 2);
					}
					if (a = bh(r), a === null && Gf(e, t, r, xh, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else Gf(e, t, r, null, n);
		}
	}
	function bh(e) {
		return e = hn(e), Sh(e);
	}
	var xh = null;
	function Sh(e) {
		if (xh = null, e = H(e), e !== null) {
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
			case "message": switch (Ue()) {
				case We: return 2;
				case Ge: return 8;
				case F:
				case Ke: return 32;
				case I: return 268435456;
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
		}, t !== null && (t = Dt(t), t !== null && mh(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i), e);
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
		var t = H(e.target);
		if (t !== null) {
			var n = s(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = c(n), t !== null) {
						e.blockedOn = t, ht(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = l(n), t !== null) {
						e.blockedOn = t, ht(e.priority, function() {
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
				mn = r, n.target.dispatchEvent(r), mn = null;
			} else return t = Dt(n), t !== null && mh(t), e.blockedOn = n, !1;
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
				var a = Dt(n);
				a !== null && (e.splice(t, 3), t -= 3, Zs(a, {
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
		dh(n, Ad(), e, t, null, null);
	}, Gh.prototype.unmount = Wh.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			dh(e.current, 2, null, e, null, null), Rd(), t[yt] = null;
		}
	};
	function Gh(e) {
		this._internalRoot = e;
	}
	Gh.prototype.unstable_scheduleHydration = function(e) {
		if (e) {
			var t = mt();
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
	k.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(a(188)) : (e = Object.keys(e).join(","), Error(a(268, e)));
		return e = d(t), e = e === null ? null : f(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: O,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			Ye = Jh.inject(qh), Xe = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!o(e)) throw Error(a(299));
		var n = !1, r = "", i = bc, s = xc, c = Sc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (i = t.onUncaughtError), t.onCaughtError !== void 0 && (s = t.onCaughtError), t.onRecoverableError !== void 0 && (c = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, i, s, c, Uh), e[yt] = t.current, Uf(e), new Wh(t);
	};
})), an = (/* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = rn();
})))();
function on({ createElement: e, createRoot: t, flushSync: n } = {}) {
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
var sn = on({
	createElement: r.createElement,
	createRoot: an.createRoot
});
// frontend/apps/Intracom/ui/mount.js
function cn(e, { module: t, mode: n = "demo", props: r = {} } = {}) {
	return sn(e, Qt, {
		module: t,
		mode: n,
		props: r
	});
}
export { cn as mountIntracomReactHost };
