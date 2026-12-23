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
	}, C = Object.prototype.hasOwnProperty;
	function w(e, n, r) {
		var i = r.ref;
		return {
			$$typeof: t,
			type: e,
			key: n,
			ref: i === void 0 ? null : i,
			props: r
		};
	}
	function T(e, t) {
		return w(e.type, t, e.props);
	}
	function E(e) {
		return typeof e == "object" && !!e && e.$$typeof === t;
	}
	function re(e) {
		var t = {
			"=": "=0",
			":": "=2"
		};
		return "$" + e.replace(/[=:]/g, function(e) {
			return t[e];
		});
	}
	var D = /\/+/g;
	function O(e, t) {
		return typeof e == "object" && e && e.key != null ? re("" + e.key) : t.toString(36);
	}
	function k(e) {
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
	function ie(e, r, i, a, o) {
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
				case d: return c = e._init, ie(c(e._payload), r, i, a, o);
			}
		}
		if (c) return o = o(e), c = a === "" ? "." + O(e, 0) : a, te(o) ? (i = "", c != null && (i = c.replace(D, "$&/") + "/"), ie(o, r, i, "", function(e) {
			return e;
		})) : o != null && (E(o) && (o = T(o, i + (o.key == null || e && e.key === o.key ? "" : ("" + o.key).replace(D, "$&/") + "/") + c)), r.push(o)), 1;
		c = 0;
		var l = a === "" ? "." : a + ":";
		if (te(e)) for (var u = 0; u < e.length; u++) a = e[u], s = l + O(a, u), c += ie(a, r, i, s, o);
		else if (u = h(e), typeof u == "function") for (e = u.call(e), u = 0; !(a = e.next()).done;) a = a.value, s = l + O(a, u++), c += ie(a, r, i, s, o);
		else if (s === "object") {
			if (typeof e.then == "function") return ie(k(e), r, i, a, o);
			throw r = String(e), Error("Objects are not valid as a React child (found: " + (r === "[object Object]" ? "object with keys {" + Object.keys(e).join(", ") + "}" : r) + "). If you meant to render a collection of children, use an array instead.");
		}
		return c;
	}
	function ae(e, t, n) {
		if (e == null) return e;
		var r = [], i = 0;
		return ie(e, r, "", "", function(e) {
			return t.call(n, e, i++);
		}), r;
	}
	function oe(e) {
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
	var se = typeof reportError == "function" ? reportError : function(e) {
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
	function ce(e) {
		var t = S.T, n = {};
		n.types = t === null ? null : t.types, S.T = n;
		try {
			var r = e(), i = S.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(ne, se);
		} catch (e) {
			se(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), S.T = t;
		}
	}
	function le(e) {
		var t = S.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else ce(le.bind(null, e));
	}
	var ue = {
		map: ae,
		forEach: function(e, t, n) {
			ae(e, function() {
				t.apply(this, arguments);
			}, n);
		},
		count: function(e) {
			var t = 0;
			return ae(e, function() {
				t++;
			}), t;
		},
		toArray: function(e) {
			return ae(e, function(e) {
				return e;
			}) || [];
		},
		only: function(e) {
			if (!E(e)) throw Error("React.Children.only expected to receive a single React element child.");
			return e;
		}
	};
	e.Activity = f, e.Children = ue, e.Component = y, e.Fragment = r, e.Profiler = a, e.PureComponent = x, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = S, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return S.H.useMemoCache(e);
		}
	}, e.addTransitionType = le, e.cache = function(e) {
		return function() {
			return e.apply(null, arguments);
		};
	}, e.cacheSignal = function() {
		return null;
	}, e.cloneElement = function(e, t, n) {
		if (e == null) throw Error("The argument must be a React element, but you passed " + e + ".");
		var r = _({}, e.props), i = e.key;
		if (t != null) for (a in t.key !== void 0 && (i = "" + t.key), t) !C.call(t, a) || a === "key" || a === "__self" || a === "__source" || a === "ref" && t.ref === void 0 || (r[a] = t[a]);
		var a = arguments.length - 2;
		if (a === 1) r.children = n;
		else if (1 < a) {
			for (var o = Array(a), s = 0; s < a; s++) o[s] = arguments[s + 2];
			r.children = o;
		}
		return w(e.type, i, r);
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
		if (t != null) for (r in t.key !== void 0 && (a = "" + t.key), t) C.call(t, r) && r !== "key" && r !== "__self" && r !== "__source" && (i[r] = t[r]);
		var o = arguments.length - 2;
		if (o === 1) i.children = n;
		else if (1 < o) {
			for (var s = Array(o), c = 0; c < o; c++) s[c] = arguments[c + 2];
			i.children = s;
		}
		if (e && e.defaultProps) for (r in o = e.defaultProps, o) i[r] === void 0 && (i[r] = o[r]);
		return w(e, a, i);
	}, e.createRef = function() {
		return { current: null };
	}, e.forwardRef = function(e) {
		return {
			$$typeof: c,
			render: e
		};
	}, e.isValidElement = E, e.lazy = function(e) {
		return {
			$$typeof: d,
			_payload: {
				_status: -1,
				_result: e
			},
			_init: oe
		};
	}, e.memo = function(e, t) {
		return {
			$$typeof: u,
			type: e,
			compare: t === void 0 ? null : t
		};
	}, e.startTransition = ce, e.unstable_useCacheRefresh = function() {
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
]), C = Object.freeze(S.slice(0, 3)), w = Object.freeze([
	"Management",
	"Sales & Marketing",
	"Engineering & Technical Services",
	"IT",
	"HR & Administration",
	"Finance & Accounting",
	"Procurement & Logistics"
]), T = "HR & Administration", E = Object.freeze([
	{
		id: "demo-1",
		name: "Demo Sales",
		department: w[1],
		company: "Watchdog Automation Sales & Services",
		office: "Cebu"
	},
	{
		id: "demo-2",
		name: "Demo Engineer",
		department: w[2],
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
		department: T,
		company: "Watchdog Automation OPC",
		office: "Cebu"
	}
]), re = (e = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
}).format(new Date(e)), D = (e) => String(e ?? "").trim(), O = (e, t) => {
	if (!e) throw Error(t);
}, k = (e) => E.find((t) => t.id === e), ie = (e) => !e || /^\d{4}-\d{2}-\d{2}$/.test(e) && !Number.isNaN(Date.parse(e)) && new Date(e).toISOString().slice(0, 10) === e, ae = (e) => new Date(e).toISOString(), oe = (e) => e.department !== T, se = (e, t) => oe(e) === oe(t), ce = (e, t, n, r, i = "") => ({
	id: e.id + ":" + (e.history.length + 1),
	kind: t,
	actor: n,
	at: r,
	detail: i
});
function le(e, t, n, r, i, a = {}) {
	return {
		...e,
		...a,
		readBy: [n],
		lastActivity: r,
		history: [...e.history, ce(e, t, n, r, i)]
	};
}
function ue(e, { id: t, actor: n, now: r = /* @__PURE__ */ new Date() } = {}) {
	let i = ae(r);
	return O(t && k(n), "Select a synthetic author."), O(w.includes(e.department), "Choose an owning workspace."), O(ee.includes(e.type), "Choose a thread type."), O(D(e.title) && D(e.body), "Title and description are required."), O(te.includes(e.priority || "Normal"), "Choose a priority."), O(!e.owner || k(e.owner), "Choose a synthetic owner."), O(ie(e.targetDate), "Enter a valid target date."), le({
		id: t,
		reference: "IC-" + t,
		department: e.department,
		publicationDepartment: e.department,
		type: e.type,
		title: D(e.title),
		body: D(e.body),
		priority: e.priority || "Normal",
		tags: D(e.tags).split(",").map(D).filter(Boolean),
		related: D(e.related),
		attachment: D(e.attachment),
		mentions: [...new Set((Array.isArray(e.mentions) ? e.mentions : [e.mentions]).filter((e) => k(e)))],
		revisions: [],
		status: "Open",
		author: n,
		owner: e.owner || "",
		targetDate: e.targetDate || "",
		nextAction: D(e.nextAction),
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
function de(e, t, n, r = /* @__PURE__ */ new Date()) {
	O(e.status !== "Closed", "Closed threads are read-only."), O(k(n) && D(t.body), "Reply text is required."), O(!t.quote || e.replies.some((e) => e.id === t.quote && !e.hidden), "Choose an existing visible reply.");
	let i = ae(r), a = {
		id: e.id + ":reply:" + (e.replies.length + 1),
		author: n,
		body: D(t.body),
		quote: t.quote || "",
		at: i,
		hidden: !1,
		attachment: D(t.attachment),
		mentions: [...new Set((Array.isArray(t.mentions) ? t.mentions : [t.mentions]).filter((e) => k(e)))],
		publicationDepartment: e.department
	};
	return le(e, "Reply", n, i, a.id, { replies: [...e.replies, a] });
}
function fe(e, t, { actor: n, now: r = /* @__PURE__ */ new Date(), threads: i = [] } = {}) {
	O(k(n), "Select a synthetic actor.");
	let a = ae(r);
	if (t.action === "pin") return le(e, e.pinned ? "Unpinned" : "Pinned", n, a, "Demo workspace pin changed.", { pinned: !e.pinned });
	if (t.action === "request-reopen") return O(e.status === "Closed" && D(t.reason), "A closed thread and reopening reason are required."), le(e, "Reopening requested", n, a, D(t.reason));
	if (t.action === "reopen") return O(e.status === "Closed", "Only closed threads can reopen."), O(D(t.reason), "A reopening reason is required."), O(!t.owner || k(t.owner), "Choose a synthetic owner."), O(ie(t.targetDate), "Enter a valid target date."), le(e, "Reopened", n, a, D(t.reason), {
		status: "Open",
		owner: t.owner ?? e.owner,
		targetDate: t.targetDate ?? e.targetDate,
		waitingOn: "",
		waitingFor: "",
		waitingSince: ""
	});
	if (O(e.status !== "Closed", "Closed threads are read-only."), t.action === "request-close") return O(S.includes(t.outcome) && D(t.summary), "Choose a proposed outcome and summary."), le(e, "Closure requested", n, a, t.outcome + ": " + D(t.summary));
	if (t.action === "edit") return O(D(t.body), "Description is required."), le(e, "Edited", n, a, "Description revised.", {
		body: D(t.body),
		revisions: [...e.revisions, {
			body: e.body,
			actor: n,
			at: a
		}]
	});
	if (t.action === "hide-reply") return O(D(t.reason) && e.replies.some((e) => e.id === t.reply && !e.hidden), "Choose a visible reply and enter a moderation reason."), le(e, "Reply hidden", n, a, D(t.reason), { replies: e.replies.map((e) => e.id === t.reply ? {
		...e,
		hidden: !0,
		hiddenBy: n,
		hiddenAt: a,
		hiddenReason: D(t.reason)
	} : e) });
	if (t.action === "close") {
		O(S.includes(t.outcome) && D(t.summary), "Choose an outcome and enter a resolution summary."), t.outcome === "Duplicate" && O(i.some((n) => n.id === t.duplicate && n.id !== e.id && se(e, n)), "Choose a different canonical thread in the same audience.");
		let r = C.includes(t.outcome), o = r ? t.credited || e.owner : "";
		O(!r || k(o), "Choose the employee credited with the outcome."), O(!r || o === e.owner || D(t.overrideReason), "Explain the attribution override.");
		let s = {
			id: e.id + ":closure:" + (e.resolutions.length + 1),
			outcome: t.outcome,
			summary: D(t.summary),
			duplicate: t.outcome === "Duplicate" ? t.duplicate : "",
			credited: o,
			overrideReason: D(t.overrideReason),
			closer: n,
			at: a
		};
		return le(e, "Closed", n, a, s.summary, {
			status: "Closed",
			resolutions: [...e.resolutions, s]
		});
	}
	if (t.action === "transfer") return O(w.includes(t.department) && se(e, { department: t.department }), "Choose a destination in the same demo audience."), O(!t.owner || k(t.owner)?.department === t.department, "Choose a destination owner or leave unassigned."), le(e, "Transferred", n, a, e.department + " → " + t.department, {
		department: t.department,
		owner: t.owner || "",
		status: "Open",
		waitingOn: "",
		waitingFor: "",
		waitingSince: "",
		followers: [...new Set([...e.followers, t.owner].filter(Boolean))]
	});
	O(t.action === "update", "Choose a workflow action.");
	let o = t.status ?? e.status, s = t.owner ?? e.owner, c = t.priority ?? e.priority;
	O(te.includes(c), "Choose a priority."), O(ne.slice(0, 3).includes(o), "Choose an active status."), O(!s || k(s), "Choose a synthetic owner."), O(o !== "In Progress" || e.type !== "Issue" || s, "Assign an owner before starting an issue."), O(ie(t.targetDate), "Enter a valid target date.");
	let l = D(t.waitingOn ?? e.waitingOn), u = D(t.waitingFor ?? e.waitingFor);
	return O(o !== "Waiting for Input" || l && u, "Waiting for Input requires a person/team and input description."), le(e, "Updated", n, a, o, {
		status: o,
		owner: s,
		priority: c,
		targetDate: t.targetDate ?? e.targetDate,
		nextAction: D(t.nextAction ?? e.nextAction),
		waitingOn: o === "Waiting for Input" ? l : "",
		waitingFor: o === "Waiting for Input" ? u : "",
		waitingSince: o === "Waiting for Input" ? e.waitingSince || a : "",
		followers: [...new Set([...e.followers, s].filter(Boolean))]
	});
}
function pe(e, t = {}) {
	let n = D(t.query).toLowerCase();
	return e.filter((e) => {
		if (t.groupOnly && !oe(e)) return !1;
		for (let n of [
			"department",
			"type",
			"priority",
			"status",
			"owner"
		]) if (t[n] && e[n] !== t[n]) return !1;
		if (t.start && re(e.createdAt) < t.start || t.end && re(e.createdAt) > t.end) return !1;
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
function me(e, t = /* @__PURE__ */ new Date()) {
	return {
		asOf: ae(t),
		rows: structuredClone(e.filter(oe))
	};
}
function he(e, { department: t = "", owner: n = "" } = {}) {
	let r = e.rows.filter((e) => (!t || e.department === t) && (!n || e.owner === n)), i = re(e.asOf), a = (e) => e.targetDate ? e.targetDate < i ? 2 : +(e.targetDate === i) : 0, o = (e) => e.resolutions.at(-1)?.at || e.lastActivity;
	function s(e, t, n) {
		return e === "Closed" ? o(n).localeCompare(o(t)) || t.id.localeCompare(n.id) : e === "Open" ? Number(n.priority === "High") - Number(t.priority === "High") || Number(!n.owner) - Number(!t.owner) || n.createdAt.localeCompare(t.createdAt) || t.id.localeCompare(n.id) : e === "Waiting for Input" ? t.waitingSince.localeCompare(n.waitingSince) || t.id.localeCompare(n.id) : a(n) - a(t) || n.lastActivity.localeCompare(t.lastActivity) || t.id.localeCompare(n.id);
	}
	return Object.fromEntries(ne.map((e) => [e, r.filter((t) => t.status === e).sort((t, n) => s(e, t, n))]));
}
function ge(e, { start: t = "", end: n = "", department: r = "", company: i = "", office: a = "" } = {}) {
	let o = /* @__PURE__ */ new Map(), s = /* @__PURE__ */ new Set();
	function c(e, c, l, u, d) {
		let f = k(c), p = re(l);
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
	for (let t of e.filter(oe)) {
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
	for (let r of e.filter(oe)) {
		if (n.includes(r.id) || r.history.filter((e) => re(e.at) <= a).filter((e) => ["Closed", "Reopened"].includes(e.kind)).at(-1)?.kind !== "Closed") continue;
		let e = r.resolutions.filter((e) => re(e.at) <= a).at(-1);
		if (!e || re(e.at).slice(0, 7) !== t || !C.includes(e.outcome)) continue;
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
var ve = "demo-2";
function A(e = /* @__PURE__ */ new Date()) {
	let t = re(e), n = /* @__PURE__ */ new Date(t + "T00:00:00+08:00"), r = (e, r, i, a, o, s, c = "", l = "Normal") => ue({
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
	}), i = (e, t) => fe(e, t, {
		actor: ve,
		now: n
	}), a = (e, t) => {
		let a = r(e, w[2], "Issue", t, "Synthetic demonstration only.", ve, ve);
		for (let e = 1; e <= 3; e++) a = de(a, { body: "Demo progress update " + e }, ve, n);
		return i(a, {
			action: "close",
			outcome: "Resolved",
			summary: "Sample outcome recorded.",
			credited: ve
		});
	};
	return [
		r("0001", w[1], "Issue", "Site survey information missing", "Sample request for site photos.", "demo-1", "", "High"),
		i(r("0002", w[2], "Issue", "Prepare installation plan", "Synthetic installation discussion.", "demo-1", ve), {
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
		r("0006", T, "Topic", "Fictional HR sample", "No real employee information.", "demo-4", "demo-4")
	];
}
// frontend/apps/Intracom/notifications.js
function j(e, t, n, { previous: r = null, preferences: i = {} } = {}) {
	let a = /* @__PURE__ */ new Set(), o = (e) => {
		e && e !== n && E.some((t) => t.id === e) && a.add(e);
	}, s = () => E.filter((t) => t.department === e.department).forEach((e) => o(e.id));
	if (t === "Published" && (s(), o(e.owner), e.mentions.forEach(o)), t === "Reply") {
		let t = e.replies.at(-1);
		t?.mentions.forEach(o), t?.quote && o(e.replies.find((e) => e.id === t.quote)?.author);
	}
	return (t === "Transferred" || r && r.owner !== e.owner) && (o(e.owner), o(r?.owner), s()), ["Closed", "Reopened"].includes(t) && (o(e.author), o(e.owner)), ["Closure requested", "Reopening requested"].includes(t) && s(), t !== "Published" && e.followers.filter((t) => !e.muted.includes(t) && !i[t]?.mute).forEach(o), [...a].sort();
}
// frontend/apps/Intracom/storage.js
var ye = new Set(E.map((e) => e.id));
function be(e) {
	return typeof e == "object" && !!e && !Array.isArray(e);
}
function xe(e, t = "") {
	return typeof e == "string" ? e : t;
}
function M(e) {
	return Array.isArray(e) ? e.filter((e) => typeof e == "string") : [];
}
function N(e) {
	return M(e).filter((e) => ye.has(e));
}
function P(e) {
	return typeof e == "string" && Number.isFinite(Date.parse(e));
}
function Se(e) {
	return e === "" || typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) && Number.isFinite(Date.parse(e + "T00:00:00Z"));
}
function Ce(e, t, n) {
	return !be(e) || typeof e.body != "string" ? null : {
		...e,
		actor: ye.has(e.actor) ? e.actor : t,
		at: P(e.at) ? e.at : n
	};
}
function we(e, t, n, r) {
	return !be(e) || typeof e.id != "string" || typeof e.body != "string" ? null : {
		...e,
		author: ye.has(e.author) ? e.author : t,
		quote: xe(e.quote),
		at: P(e.at) ? e.at : r,
		hidden: e.hidden === !0,
		attachment: xe(e.attachment),
		mentions: N(e.mentions),
		publicationDepartment: w.includes(e.publicationDepartment) ? e.publicationDepartment : n
	};
}
function F(e, t, n, r, i) {
	return be(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":legacy:" + (i + 1),
		kind: xe(e.kind, "Updated"),
		actor: ye.has(e.actor) ? e.actor : t,
		at: P(e.at) ? e.at : n,
		detail: xe(e.detail)
	} : null;
}
function Te(e, t, n, r, i) {
	return be(e) ? {
		...e,
		id: typeof e.id == "string" && e.id ? e.id : r + ":resolution:" + (i + 1),
		outcome: S.includes(e.outcome) ? e.outcome : "Discussion Completed",
		summary: xe(e.summary),
		duplicate: xe(e.duplicate),
		credited: ye.has(e.credited) ? e.credited : "",
		overrideReason: xe(e.overrideReason),
		closer: ye.has(e.closer) ? e.closer : t,
		at: P(e.at) ? e.at : n
	} : null;
}
function Ee(e, t) {
	if (!be(e)) return null;
	let n = w.includes(e.department) ? e.department : null, r = ye.has(e.author) ? e.author : null;
	if (typeof e.id != "string" || !e.id || typeof e.reference != "string" || !e.reference || !n || !ee.includes(e.type) || !r || typeof e.title != "string" || !e.title.trim() || typeof e.body != "string" || !e.body.trim()) return null;
	let i = P(e.createdAt) ? e.createdAt : t, a = P(e.lastActivity) ? e.lastActivity : i, o = ye.has(e.owner) ? e.owner : "";
	return {
		...e,
		publicationDepartment: w.includes(e.publicationDepartment) ? e.publicationDepartment : n,
		priority: te.includes(e.priority) ? e.priority : "Normal",
		tags: M(e.tags),
		related: xe(e.related),
		attachment: xe(e.attachment),
		mentions: N(e.mentions),
		revisions: Array.isArray(e.revisions) ? e.revisions.map((e) => Ce(e, r, a)).filter(Boolean) : [],
		status: ne.includes(e.status) ? e.status : "Open",
		author: r,
		owner: o,
		targetDate: Se(e.targetDate) ? e.targetDate : "",
		nextAction: xe(e.nextAction),
		waitingOn: xe(e.waitingOn),
		waitingFor: xe(e.waitingFor),
		waitingSince: P(e.waitingSince) ? e.waitingSince : "",
		createdAt: i,
		lastActivity: a,
		replies: Array.isArray(e.replies) ? e.replies.map((e) => we(e, r, n, a)).filter(Boolean) : [],
		history: Array.isArray(e.history) ? e.history.map((t, n) => F(t, r, a, e.id, n)).filter(Boolean) : [],
		resolutions: Array.isArray(e.resolutions) ? e.resolutions.map((t, n) => Te(t, r, a, e.id, n)).filter(Boolean) : [],
		followers: N(e.followers).length ? N(e.followers) : [...new Set([r, o].filter(Boolean))],
		muted: N(e.muted),
		readBy: N(e.readBy),
		pinned: e.pinned === !0
	};
}
function De(e, t = /* @__PURE__ */ new Date()) {
	if (!be(e) || e.version !== 1 || !Array.isArray(e.threads) || !Array.isArray(e.notifications)) return null;
	let n = t.toISOString(), r = e.threads.map((e) => Ee(e, n)).filter(Boolean);
	if (e.threads.length > 0 && r.length === 0) return null;
	let i = e.notifications.filter(be), a = r.reduce((e, t) => {
		let n = Number.parseInt(t.id, 10);
		return Number.isSafeInteger(n) ? Math.max(e, n) : e;
	}, 0), o = Number.isSafeInteger(e.nextId) && e.nextId >= 7 ? e.nextId : 7;
	return {
		...e,
		version: 1,
		threads: r,
		notifications: i,
		nextId: Math.max(o, a + 1, 7),
		drafts: be(e.drafts) ? e.drafts : {},
		preferences: be(e.preferences) ? e.preferences : {}
	};
}
function Oe(e, t) {
	let n = t ? "intracom-demo:v1:" + t : "";
	return {
		load() {
			if (!n) return null;
			try {
				return De(JSON.parse(e.getItem(n)));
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
function ke(e, t) {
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
function Ae(e, t = /* @__PURE__ */ new Date()) {
	return e.status !== "Waiting for Input" || !e.waitingSince ? 0 : Math.max(0, Math.round((Date.parse(re(t)) - Date.parse(re(e.waitingSince))) / 864e5));
}
function je(e, t = /* @__PURE__ */ new Date()) {
	if (e.status === "Closed" || !e.targetDate) return "";
	let n = re(t);
	return e.targetDate < n ? "Overdue" : e.targetDate === n ? "Due today" : "";
}
function Me(e, t) {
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
function Ne(e) {
	return {
		pinned: e.filter((e) => e.pinned),
		active: e.filter((e) => !e.pinned && e.status !== "Closed"),
		closed: e.filter((e) => !e.pinned && e.status === "Closed")
	};
}
// frontend/apps/Intracom/ui/DemoPortal.js
var Pe = [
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
], Fe = {
	feed: "Follow discussions, find open work and keep cross-team actions moving.",
	toolbox: "Review the daily workload and agree on the next actions.",
	departments: "Browse pinned, active and closed discussions by workspace.",
	new: "Start a discussion and make the requested outcome clear.",
	notifications: "Review mentions, assignments and discussion activity.",
	reports: "Understand participation across group-visible workspaces.",
	admin: "Review the prototype directory and workspace configuration.",
	detail: "Read the discussion, review its history and update the next action."
};
function Ie(e) {
	let t = re(), n = /* @__PURE__ */ new Date(t + "T00:00:00Z");
	return n.setUTCDate(n.getUTCDate() - e + 1), {
		start: n.toISOString().slice(0, 10),
		end: t
	};
}
function Le(e) {
	return E.find((t) => t.id === e)?.name || "Unassigned";
}
function Re(e) {
	return e ? re(e) : "—";
}
function ze(e) {
	return e ? new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(e)) : "—";
}
function I(e, t) {
	return (0, r.createElement)("span", { className: "ic-card-heading" }, (0, r.createElement)(l, {
		name: e,
		size: 17
	}), (0, r.createElement)("span", null, t));
}
function Be(e) {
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
function Ve(e, t) {
	let n = e.revisions.findIndex((e) => e.actor === t.actor && e.at === t.at);
	return e.revisions[n + 1]?.body || e.body;
}
function He(e) {
	try {
		let t = new URL(e);
		return ["http:", "https:"].includes(t.protocol) && !t.username && !t.password ? t.href : "";
	} catch {
		return "";
	}
}
function Ue({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = He(n[2]);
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
function L({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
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
function We({ id: e, name: t, label: n, value: i = "", required: a = !1, hint: o = "", rows: s = 4, placeholder: c = "", onChange: l }) {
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
function R({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", hint: s = "", onChange: c }) {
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
function Ge({ children: e, className: t = "" }) {
	return (0, r.createElement)("div", { className: ["ic-field-grid", t].filter(Boolean).join(" ") }, e);
}
function Ke({ formKey: e, title: t, description: n, submitLabel: i, submitIcon: a = "", onSubmit: o, error: s, children: c, actions: d, className: f = "", onChange: p }) {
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
function qe({ tags: e = [] }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-tag-list" }, e.map((e) => (0, r.createElement)(d, {
		key: e,
		tone: "neutral"
	}, e))) : null;
}
function Je({ thread: e, actor: t, query: n = "", onOpen: i, asOf: a = /* @__PURE__ */ new Date() }) {
	let o = je(e, a), s = ke(e, n), c = Le(e.owner);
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
	}, (0, r.createElement)("strong", null, t.label + ": "), t.excerpt))) : null, (0, r.createElement)(qe, { tags: e.tags })), (0, r.createElement)("div", { className: "ic-thread-card__side" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, c)), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Re(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", { className: o ? "ic-due-label" : "" }, (e.targetDate || "—") + (o ? " · " + o : ""))), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, "Next: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + (e.waitingOn || "—") + " · " + (e.waitingFor || "Input needed") + " · " + Ae(e, a) + " day(s)") : null, e.status === "Closed" && e.resolutions.at(-1) ? (0, r.createElement)("p", { className: "ic-thread-card__resolution" }, e.resolutions.at(-1).outcome + " · " + e.resolutions.at(-1).summary) : null));
}
function Ye({ threads: e, actor: t, query: n, onOpen: i, asOf: a }) {
	return e.length ? (0, r.createElement)("div", { className: "ic-thread-list" }, e.map((e) => (0, r.createElement)(Je, {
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
function Xe({ label: e, value: t, tone: n = "neutral", onClick: i }) {
	return (0, r.createElement)("button", {
		type: "button",
		className: "ic-metric-card",
		"aria-label": e + " · " + String(t),
		onClick: i
	}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, String(t)), (0, r.createElement)(d, { tone: n }, "View list"));
}
function Ze({ columns: e, rows: t, emptyLabel: n = "No activity in this period." }) {
	return t.length ? (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", {
		key: e.key,
		scope: "col"
	}, e.label)))), (0, r.createElement)("tbody", null, t.map((t) => (0, r.createElement)("tr", { key: t.id || t.week || t.name }, e.map((e) => (0, r.createElement)("td", { key: e.key }, e.render ? e.render(t) : t[e.key]))))))) : (0, r.createElement)("p", { className: "ic-muted-copy" }, n);
}
function Qe({ accountId: e = "" }) {
	let [t] = (0, r.useState)(() => {
		let t;
		try {
			t = globalThis.localStorage;
		} catch {
			t = null;
		}
		let n = Oe(t, e), r = n.load(), i = r?.threads || A();
		return {
			storage: n,
			saved: r,
			threads: i,
			snapshot: me(i)
		};
	}), [n, i] = (0, r.useState)(t.threads), [a, o] = (0, r.useState)(t.saved?.notifications || []), [s, c] = (0, r.useState)(t.saved?.nextId || 7), [f, p] = (0, r.useState)(t.saved?.drafts || {}), [y, b] = (0, r.useState)(t.saved?.preferences || {}), [x, C] = (0, r.useState)(ve), [D, O] = (0, r.useState)("feed"), [k, ie] = (0, r.useState)("All Departments"), [ae, oe] = (0, r.useState)(""), [se, ce] = (0, r.useState)(""), [le, ye] = (0, r.useState)(""), [be, xe] = (0, r.useState)({ sort: "latest" }), [M, N] = (0, r.useState)(t.saved?.drafts?.["demo-2"] || {}), [P, Se] = (0, r.useState)(""), [Ce, we] = (0, r.useState)(""), [F, Te] = (0, r.useState)({}), [Ee, De] = (0, r.useState)("Open"), [ke, Ae] = (0, r.useState)(!1), [je, He] = (0, r.useState)(!1), [Je, Qe] = (0, r.useState)(() => Ie(30)), [$e, z] = (0, r.useState)("Participation"), [et, tt] = (0, r.useState)(re().slice(0, 7)), [nt, rt] = (0, r.useState)(!1), [it, at] = (0, r.useState)({}), [ot, st] = (0, r.useState)({}), [ct, B] = (0, r.useState)("");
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
		if (D !== "detail" || !le) return;
		let e = Array.from(document.querySelectorAll("[data-ic-target]")).find((e) => e.dataset.icTarget === le);
		e && (e.focus(), e.scrollIntoView({ block: "nearest" })), ye("");
	}, [
		D,
		ae,
		le
	]);
	let V = E.find((e) => e.id === x) || E[0], lt = n.find((e) => e.id === ae), ut = a.filter((e) => e.recipient === x), H = ut.filter((e) => !e.read).length, dt = (0, r.useMemo)(() => pe(n.filter((e) => k === "My Department" ? e.department === V.department : k === "Assigned to Me" ? e.owner === x : k === "Following" ? e.followers.includes(x) : k === "Closed" ? e.status === "Closed" : e.department !== T), be), [
		n,
		k,
		V.department,
		x,
		be
	]), ft = (0, r.useMemo)(() => ge(n, Je), [n, Je]), pt = (0, r.useMemo)(() => _e(n, et), [n, et]), mt = Pe.find((e) => e.id === D) || Pe[0];
	function ht(e, t = "") {
		let r = n.find((t) => t.id === e);
		r && (oe(e), ce(r.department), i((t) => t.map((t) => t.id === e ? {
			...t,
			readBy: [.../* @__PURE__ */ new Set([...t.readBy || [], x])]
		} : t)), ye(t), B(""), O("detail"), He(!1));
	}
	function gt(e, t, n = null) {
		let r = e.history.at(-1)?.kind || t, i = j(e, r, x, {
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
	function U(e, t) {
		let r = n.find((t) => t.id === e.id);
		i((t) => t.map((t) => t.id === e.id ? e : t)), gt(e, t, r);
	}
	function _t(e) {
		e === "new" && D !== "new" && N(f[x] || M), O(e), He(!1), at({});
	}
	function vt(e, r = "") {
		if (e === "page") _t(r);
		else if (e === "feed") ie(r), xe({ sort: "latest" }), O("feed");
		else if (e === "thread") ht(r);
		else if (e === "target") {
			let [e, t] = JSON.parse(r);
			ht(e, t);
		} else if (e === "pin" && lt) U(fe(lt, { action: "pin" }, {
			actor: x,
			threads: n
		}), "pin");
		else if (e === "department") we(r), O("departments");
		else if (e === "department-new") {
			let e = {
				...M,
				department: r
			};
			N(e), p((t) => ({
				...t,
				[x]: e
			})), O("new");
		} else if (e === "queue") De(r);
		else if (e === "live") Ae((e) => !e);
		else if (e === "meeting") He((e) => !e);
		else if (e === "report-tab") z(r);
		else if (e === "report-all") rt((e) => !e);
		else if (e === "draft") {
			let e = t.storage.save({
				threads: n,
				notifications: a,
				nextId: s,
				drafts: f,
				preferences: y
			});
			Se(e ? "Draft saved in this browser." : "Draft retained in this demo session.");
		} else if (e === "range") Qe((e) => ({
			...e,
			...Ie(Number(r))
		}));
		else if (e === "notice") {
			let e = ut.find((e) => String(e.id) === r);
			e && (o((t) => t.map((t) => t.id === e.id ? {
				...t,
				read: !0
			} : t)), ht(e.thread, e.target));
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
	function yt(e) {
		let t = Object.fromEntries(new FormData(e.currentTarget).entries());
		N(t), p((e) => ({
			...e,
			[x]: t
		}));
	}
	function bt(e, t, n, r) {
		let i = t + ":" + e;
		st((e) => ({
			...e,
			[i]: {
				...e[i] || {},
				[n]: r
			}
		})), B("");
	}
	function xt(e) {
		let t = e.target.value;
		C(t), N(f[t] || {}), Se(""), O("feed"), xe({ sort: "latest" }), at({});
	}
	function St(e, t) {
		t.preventDefault();
		let r = Object.fromEntries(new FormData(t.currentTarget).entries());
		at((t) => ({
			...t,
			[e]: ""
		}));
		try {
			if (e === "filter") xe(r);
			else if (e === "toolbox") Te(r);
			else if (e === "report") {
				if (r.start && r.end && r.start > r.end) throw Error("Start must be on or before end.");
				Qe(r);
			} else if (e === "month") {
				if (!/^\d{4}-\d{2}$/.test(r.month)) throw Error("Choose a month.");
				tt(r.month);
			} else if (e === "preferences") b((e) => ({
				...e,
				[x]: {
					mute: !!r.mute,
					digest: !!r.digest
				}
			}));
			else if (e === "create") {
				if (N(r), p((e) => ({
					...e,
					[x]: r
				})), r.related && !n.some((e) => e.id === r.related && e.department === "HR & Administration" == (r.department === "HR & Administration"))) throw Error("Choose a related thread in the same demo audience.");
				let e = ue(r, {
					id: String(s).padStart(4, "0"),
					actor: x
				});
				c((e) => e + 1), i((t) => [...t, e]), gt(e, "Published"), N({}), p((e) => {
					let t = { ...e };
					return delete t[x], t;
				}), Se(""), oe(e.id), O("detail");
			} else if (e === "reply") {
				if (!lt) throw Error("Open a discussion before posting a reply.");
				U(de(lt, r, x), "Reply"), st((e) => {
					let t = { ...e };
					return delete t[x + ":" + lt.id], t;
				}), B("Reply posted in this synthetic demo session.");
			} else {
				if (!lt) throw Error("Open a discussion before updating it.");
				U(fe(lt, {
					...r,
					action: e
				}, {
					actor: x,
					threads: n
				}), e);
			}
			at((t) => ({
				...t,
				[e]: ""
			}));
		} catch (t) {
			at((n) => ({
				...n,
				[e]: t?.message || "The action could not be completed."
			}));
		}
	}
	function Ct(e, t = "", n = /* @__PURE__ */ new Date()) {
		return (0, r.createElement)(Ye, {
			threads: e,
			actor: x,
			query: t,
			onOpen: ht,
			asOf: n
		});
	}
	function wt() {
		let e = [
			"All Departments",
			"My Department",
			"Assigned to Me",
			"Following",
			"Closed"
		], t = ne.map((e) => ({
			status: e,
			count: dt.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: Fe.feed,
			actions: (0, r.createElement)(u, {
				variant: "primary",
				onClick: () => _t("new")
			}, (0, r.createElement)(l, {
				name: "plus",
				size: 16
			}), "New thread")
		}), (0, r.createElement)(_, {
			items: e.map((e) => ({
				id: e,
				label: e
			})),
			activeId: k,
			onSelect: (e) => vt("feed", e),
			label: "Discussion feed views"
		}), (0, r.createElement)("div", { className: "ic-metric-row" }, t.map((e) => (0, r.createElement)(Xe, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => xe((t) => ({
				...t,
				status: t.status === e.status ? "" : e.status
			}))
		}))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)("form", {
			key: k + ":" + JSON.stringify(be),
			className: "ic-form",
			"data-ic-form": "filter",
			onSubmit: (e) => St("filter", e)
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(L, {
			id: "ic-filter-query",
			name: "query",
			label: "Search",
			value: be.query,
			placeholder: "Search discussions…"
		}), (0, r.createElement)(R, {
			id: "ic-filter-department",
			name: "department",
			label: "Department",
			options: w.filter((e) => e !== T),
			value: be.department,
			emptyLabel: "All departments"
		}), (0, r.createElement)(R, {
			id: "ic-filter-type",
			name: "type",
			label: "Type",
			options: ee,
			value: be.type,
			emptyLabel: "All types"
		}), (0, r.createElement)(R, {
			id: "ic-filter-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: be.priority,
			emptyLabel: "All priorities"
		}), (0, r.createElement)(R, {
			id: "ic-filter-status",
			name: "status",
			label: "Status",
			options: ne,
			value: be.status,
			emptyLabel: "All statuses"
		}), (0, r.createElement)(R, {
			id: "ic-filter-owner",
			name: "owner",
			label: "Owner",
			options: E,
			value: be.owner,
			emptyLabel: "All owners"
		}), (0, r.createElement)(L, {
			id: "ic-filter-start",
			name: "start",
			label: "From",
			type: "date",
			value: be.start
		}), (0, r.createElement)(L, {
			id: "ic-filter-end",
			name: "end",
			label: "To",
			type: "date",
			value: be.end
		}), (0, r.createElement)(R, {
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
			value: be.sort || "latest"
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			type: "submit",
			variant: "primary"
		}, "Apply filters"), (0, r.createElement)(u, {
			type: "button",
			variant: "ghost",
			onClick: () => xe({ sort: "latest" })
		}, "Clear")))), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, "Discussions"), (0, r.createElement)("span", { className: "ic-muted-copy" }, dt.length + " result(s)")), Ct(dt, be.query));
	}
	function Tt() {
		let e = M.department || V.department, t = n.filter((t) => t.department === T == (e === T)).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), i = e === "HR & Administration" ? "Restricted to authorized HR and IT staff (simulated audience only)." : "Visible to all APSGroup users (simulated audience only).";
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / COMPOSE",
			title: "New Thread",
			description: Fe.new
		}), (0, r.createElement)(Ke, {
			formKey: "create",
			title: "Thread details",
			description: "Drafts and published records in this screen use synthetic demo data only.",
			submitLabel: "Publish thread",
			onSubmit: (e) => St("create", e),
			onChange: yt,
			error: it.create
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-create-type",
			name: "type",
			label: "Type",
			options: ee,
			value: M.type || "Topic"
		}), (0, r.createElement)(R, {
			id: "ic-create-department",
			name: "department",
			label: "Owning workspace",
			options: w,
			value: M.department || V.department
		}), (0, r.createElement)(R, {
			id: "ic-create-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: M.priority || "Normal"
		}), (0, r.createElement)(R, {
			id: "ic-create-owner",
			name: "owner",
			label: "Owner (optional)",
			options: E,
			value: M.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(L, {
			id: "ic-create-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: M.targetDate
		})), (0, r.createElement)(L, {
			id: "ic-create-title",
			name: "title",
			label: "Title",
			value: M.title,
			required: !0
		}), (0, r.createElement)(We, {
			id: "ic-create-body",
			name: "body",
			label: "Description",
			value: M.body,
			required: !0,
			hint: "For issues, describe what happened, the affected team or site, the impact and the requested action."
		}), (0, r.createElement)(Ge, null, (0, r.createElement)(L, {
			id: "ic-create-tags",
			name: "tags",
			label: "Tags",
			value: M.tags,
			placeholder: "Comma-separated tags"
		}), (0, r.createElement)(L, {
			id: "ic-create-next-action",
			name: "nextAction",
			label: "Next action",
			value: M.nextAction
		}), (0, r.createElement)(R, {
			id: "ic-create-mentions",
			name: "mentions",
			label: "Mention demo participant",
			options: E,
			value: M.mentions,
			emptyLabel: "No mention"
		}), (0, r.createElement)(R, {
			id: "ic-create-related",
			name: "related",
			label: "Related thread",
			options: t,
			value: M.related,
			emptyLabel: "No related thread"
		}), (0, r.createElement)(L, {
			id: "ic-create-attachment",
			name: "attachment",
			label: "Attachment name",
			value: M.attachment,
			hint: "Prototype only; this field does not upload a file."
		})), (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, { onClick: () => vt("draft") }, "Save draft")), (0, r.createElement)("p", {
			className: "ic-audience-note",
			role: "status"
		}, i), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Formatting supported in the prototype: **bold**, *italic* and [label](https://example.com)."), P ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, P) : null));
	}
	function Et() {
		if (!lt) return (0, r.createElement)(v, {
			title: "Discussion unavailable",
			description: "The selected discussion may have been removed from this demo session.",
			action: (0, r.createElement)(u, { onClick: () => _t("feed") }, "Back to feed")
		});
		let e = lt, t = e.status === "Closed", i = e.resolutions.at(-1), a = x + ":" + e.id, o = ot[a] || {}, s = [...e.history].sort((e, t) => e.at.localeCompare(t.at)), c = n.filter((t) => t.id !== e.id && t.department === "HR & Administration" == (e.department === "HR & Administration")).map((e) => ({
			id: e.id,
			name: e.reference + " · " + e.title
		})), f = [
			(0, r.createElement)(u, {
				key: "follow",
				variant: "secondary",
				onClick: () => vt("follow")
			}, (0, r.createElement)(l, {
				name: "bookmark",
				size: 15
			}), e.followers.includes(x) ? "Unfollow" : "Follow"),
			(0, r.createElement)(u, {
				key: "mute",
				variant: "secondary",
				onClick: () => vt("mute")
			}, (0, r.createElement)(l, {
				name: "volume-x",
				size: 15
			}), e.muted.includes(x) ? "Unmute" : "Mute"),
			(0, r.createElement)(u, {
				key: "pin",
				variant: "secondary",
				onClick: () => vt("pin")
			}, (0, r.createElement)(l, {
				name: e.pinned ? "pin-off" : "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread")
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-detail-back" }, (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => _t("feed")
		}, (0, r.createElement)(l, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, r.createElement)(g, {
			eyebrow: e.reference + " / " + e.department,
			title: e.title,
			description: Fe.detail,
			actions: f
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority"), (0, r.createElement)(d, { tone: "neutral" }, e.type), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "users",
			size: 14
		}), "Author: " + Le(e.author) + " · Owner: " + Le(e.owner)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, (0, r.createElement)(l, {
			name: "calendar-days",
			size: 14
		}), "Due: " + (e.targetDate || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + e.department + " · " + e.type + " · " + e.priority + " · " + e.status), (0, r.createElement)("div", {
			key: e.id + ":" + e.lastActivity,
			className: "ic-detail-layout"
		}, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: I("file-plus", "Thread overview") }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, ze(e.createdAt))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, ze(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, Le(e.owner))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.targetDate || "Not set"))), e.revisions.length ? (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(Ue, { value: e.body })) : null, e.nextAction ? (0, r.createElement)("p", { className: "ic-next-action ic-inline-icon" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waitingOn + " for " + e.waitingFor + " · Since " + Re(e.waitingSince)) : null, e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "paperclip",
			size: 14
		}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
			name: "at-sign",
			size: 14
		}), "Mentions: " + e.mentions.map(Le).join(", ")) : null, e.related ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => ht(e.related)
		}, (0, r.createElement)(l, {
			name: "arrow-up-right",
			size: 15
		}), "Open related discussion") : null, (0, r.createElement)(qe, { tags: e.tags })), t && i ? (0, r.createElement)(h, {
			title: "Resolution",
			description: i.outcome
		}, (0, r.createElement)(Ue, { value: i.summary }), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Closed by " + Le(i.closer) + " · " + Re(i.at) + " · Credited: " + Le(i.credited)), i.duplicate ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => ht(i.duplicate)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(h, {
			title: I("activity", "Activity timeline"),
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
				name: Be(t.kind),
				size: 16
			})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, t.kind === "Published" ? "Thread published" : t.kind), (0, r.createElement)("span", null, Le(t.actor))), (0, r.createElement)("time", { dateTime: t.at }, ze(t.at))), t.kind === "Published" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)(Ue, { value: e.revisions[0]?.body || e.body }), e.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + e.attachment) : null, e.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + e.mentions.map(Le).join(", ")) : null, (0, r.createElement)(qe, { tags: e.tags })) : t.kind === "Edited" ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, (0, r.createElement)("p", null, t.detail || "Description revised."), (0, r.createElement)("strong", { className: "ic-timeline-item__revision-label" }, "Updated description"), (0, r.createElement)(Ue, { value: Ve(e, t) })) : t.kind === "Reply" ? n ? (0, r.createElement)("div", {
				className: "ic-timeline-item__body",
				tabIndex: -1,
				"data-ic-target": n.id
			}, n.hidden ? (0, r.createElement)(d, { tone: "warning" }, "Reply hidden by demo moderator") : (0, r.createElement)("div", { className: "ic-reply__body" }, n.quote ? (0, r.createElement)("blockquote", null, (0, r.createElement)(Ue, { value: e.replies.find((e) => e.id === n.quote && !e.hidden)?.body || "Quoted reply unavailable." })) : null, (0, r.createElement)(Ue, { value: n.body }), n.attachment ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "paperclip",
				size: 14
			}), "Demo attachment reference: " + n.attachment) : null, n.mentions.length ? (0, r.createElement)("p", { className: "ic-muted-copy ic-inline-icon" }, (0, r.createElement)(l, {
				name: "at-sign",
				size: 14
			}), "Mentions: " + n.mentions.map(Le).join(", ")) : null), n.hidden ? null : (0, r.createElement)("div", { className: "ic-timeline-item__actions" }, (0, r.createElement)(u, {
				size: "small",
				variant: "ghost",
				onClick: () => {
					bt(e.id, x, "quote", n.id), ye("ic-reply-composer");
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
		}, (0, r.createElement)(Ke, {
			formKey: "reply",
			title: I("message-square", "Write a reply"),
			submitLabel: "Post reply",
			submitIcon: "send",
			onSubmit: (e) => St("reply", e),
			error: it.reply
		}, (0, r.createElement)(We, {
			id: "ic-reply-body",
			name: "body",
			label: "Reply",
			value: o.body || "",
			onChange: (t) => bt(e.id, x, "body", t.target.value),
			required: !0,
			rows: 5,
			placeholder: "Share an update or ask a follow-up question…"
		}), (0, r.createElement)("div", { className: "ic-reply-composer__toolbar" }, (0, r.createElement)("span", { className: "ic-reply-composer__hint" }, "Formatting: **bold**, *italic* and [link](https://example.com)."), (0, r.createElement)("span", {
			className: "ic-reply-composer__count",
			"aria-live": "polite"
		}, (o.body || "").length + " characters")), (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-reply-quote",
			name: "quote",
			label: "Quote reply",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			value: o.quote || "",
			onChange: (t) => bt(e.id, x, "quote", t.target.value),
			emptyLabel: "No quote"
		}), (0, r.createElement)(R, {
			id: "ic-reply-mention",
			name: "mentions",
			label: "Mention demo participant",
			options: E,
			value: o.mentions || "",
			onChange: (t) => bt(e.id, x, "mentions", t.target.value),
			emptyLabel: "No mention"
		}), (0, r.createElement)(L, {
			id: "ic-reply-attachment",
			name: "attachment",
			label: "Attachment reference",
			value: o.attachment || "",
			onChange: (t) => bt(e.id, x, "attachment", t.target.value),
			hint: "Demo reference only; no file is uploaded."
		})))), ct ? (0, r.createElement)("p", {
			className: "ic-success-note",
			role: "status"
		}, ct) : null, (0, r.createElement)("details", { className: "ic-disclosure" }, (0, r.createElement)("summary", null, "Description revisions and resolution history"), (0, r.createElement)(h, { title: "Description revisions" }, e.revisions.length ? e.revisions.map((e, t) => (0, r.createElement)("p", { key: t }, Re(e.at) + " · " + e.body)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No description revisions.")), (0, r.createElement)(h, { title: "Resolution history" }, e.resolutions.length ? e.resolutions.map((e) => (0, r.createElement)("p", {
			key: e.id,
			tabIndex: -1,
			"data-ic-target": e.id
		}, e.outcome + " · " + e.summary)) : (0, r.createElement)("p", { className: "ic-muted-copy" }, "No resolution recorded.")))), (0, r.createElement)("aside", {
			className: "ic-detail-aside",
			"aria-label": "Discussion workflow"
		}, t ? (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Ke, {
			formKey: "request-reopen",
			title: I("rotate-ccw", "Request reopening"),
			submitLabel: "Request reopening",
			onSubmit: (e) => St("request-reopen", e),
			error: it["request-reopen"]
		}, (0, r.createElement)(We, {
			id: "ic-request-reopen-reason",
			name: "reason",
			label: "Reason",
			required: !0
		})), (0, r.createElement)(Ke, {
			formKey: "reopen",
			title: I("rotate-ccw", "Reopen discussion"),
			submitLabel: "Reopen thread",
			onSubmit: (e) => St("reopen", e),
			error: it.reopen
		}, (0, r.createElement)(We, {
			id: "ic-reopen-reason",
			name: "reason",
			label: "Reopening reason",
			required: !0
		}), (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-reopen-owner",
			name: "owner",
			label: "Owner",
			options: E,
			value: e.owner,
			emptyLabel: "Keep current owner"
		}), (0, r.createElement)(L, {
			id: "ic-reopen-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, "Reopening restores the active discussion and preserves previous resolution history."))) : (0, r.createElement)("div", { className: "ic-workflow-forms" }, (0, r.createElement)(Ke, {
			formKey: "update",
			title: "Update progress",
			submitLabel: "Save progress",
			onSubmit: (e) => St("update", e),
			error: it.update
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(R, {
			id: "ic-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), (0, r.createElement)(R, {
			id: "ic-update-owner",
			name: "owner",
			label: "Owner",
			options: E,
			value: e.owner,
			emptyLabel: "Unassigned"
		}), (0, r.createElement)(L, {
			id: "ic-update-date",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.targetDate
		}), (0, r.createElement)(L, {
			id: "ic-update-next",
			name: "nextAction",
			label: "Next action",
			value: e.nextAction
		}), (0, r.createElement)(L, {
			id: "ic-update-waiting-on",
			name: "waitingOn",
			label: "Waiting on",
			value: e.waitingOn
		}), (0, r.createElement)(L, {
			id: "ic-update-waiting-for",
			name: "waitingFor",
			label: "Input needed",
			value: e.waitingFor
		}))), (0, r.createElement)(Ke, {
			formKey: "transfer",
			title: "Transfer discussion",
			submitLabel: "Transfer thread",
			onSubmit: (e) => St("transfer", e),
			error: it.transfer
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-transfer-department",
			name: "department",
			label: "Destination workspace",
			options: w.filter((t) => t === T == (e.department === T)),
			value: se || e.department,
			onChange: (e) => ce(e.target.value)
		}), (0, r.createElement)(R, {
			id: "ic-transfer-owner",
			name: "owner",
			label: "Destination owner",
			options: E.filter((t) => t.department === (se || e.department)),
			value: "",
			emptyLabel: "Destination triage queue"
		}))), (0, r.createElement)(Ke, {
			formKey: "request-close",
			title: "Request closure",
			submitLabel: "Request closure",
			onSubmit: (e) => St("request-close", e),
			error: it["request-close"]
		}, (0, r.createElement)(R, {
			id: "ic-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(We, {
			id: "ic-request-close-summary",
			name: "summary",
			label: "Proposed resolution",
			required: !0
		})), (0, r.createElement)(Ke, {
			formKey: "close",
			title: "Close discussion",
			submitLabel: "Close thread",
			onSubmit: (e) => St("close", e),
			error: it.close
		}, (0, r.createElement)(R, {
			id: "ic-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome"
		}), (0, r.createElement)(We, {
			id: "ic-close-summary",
			name: "summary",
			label: "Resolution summary",
			required: !0
		}), (0, r.createElement)(R, {
			id: "ic-close-duplicate",
			name: "duplicate",
			label: "Canonical duplicate",
			options: c,
			emptyLabel: "Not applicable"
		}), (0, r.createElement)(R, {
			id: "ic-close-credited",
			name: "credited",
			label: "Credited employee",
			options: E,
			value: e.owner,
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(L, {
			id: "ic-close-override",
			name: "overrideReason",
			label: "Attribution override reason"
		})), (0, r.createElement)(Ke, {
			formKey: "edit",
			title: "Edit description",
			submitLabel: "Save revision",
			onSubmit: (e) => St("edit", e),
			error: it.edit
		}, (0, r.createElement)(We, {
			id: "ic-edit-body",
			name: "body",
			label: "Edit description",
			value: e.body,
			required: !0
		})), e.replies.some((e) => !e.hidden) ? (0, r.createElement)(Ke, {
			formKey: "hide-reply",
			title: "Moderate a reply",
			submitLabel: "Hide reply",
			onSubmit: (e) => St("hide-reply", e),
			error: it["hide-reply"]
		}, (0, r.createElement)(R, {
			id: "ic-hide-reply-id",
			name: "reply",
			label: "Reply to moderate",
			options: e.replies.filter((e) => !e.hidden).map((e) => ({
				id: e.id,
				name: e.body.slice(0, 72)
			})),
			emptyLabel: "Choose reply"
		}), (0, r.createElement)(We, {
			id: "ic-hide-reply-reason",
			name: "reason",
			label: "Moderation reason",
			required: !0
		})) : null))));
	}
	function Dt() {
		let e = ke ? me(n) : t.snapshot, i = he(e, F), a = i[Ee] || [], o = ne.map((e) => ({
			status: e,
			count: i[e].length
		})), s = Object.values(i).flat(), c = s.filter((e) => e.status !== "Closed" && e.priority === "High").length, l = s.filter((t) => t.status !== "Closed" && t.targetDate && t.targetDate <= re(e.asOf)).length, f = s.filter((e) => e.status !== "Closed" && !e.owner).length;
		return (0, r.createElement)("div", { className: ["ic-page-stack", je ? "ic-meeting-mode" : ""].filter(Boolean).join(" ") }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DAILY BRIEFING",
			title: "Daily Toolbox",
			description: "Status as of " + new Date(e.asOf).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT · " + (F.department || "All Group Workspaces"),
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => vt("meeting")
			}, je ? "Exit meeting view" : "Meeting view")
		}), (0, r.createElement)("div", { className: "ic-toolbar-row" }, (0, r.createElement)(d, { tone: ke ? "success" : "info" }, ke ? "Live view" : "Entry snapshot"), (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => vt("live")
		}, ke ? "Show snapshot" : "Show live")), (0, r.createElement)(Ke, {
			formKey: "toolbox",
			title: "Briefing scope",
			submitLabel: "Apply scope",
			onSubmit: (e) => St("toolbox", e),
			error: it.toolbox
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(R, {
			id: "ic-toolbox-department",
			name: "department",
			label: "Workspace",
			options: w.filter((e) => e !== T),
			value: F.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(R, {
			id: "ic-toolbox-owner",
			name: "owner",
			label: "Owner",
			options: E.filter((e) => e.department !== T),
			value: F.owner,
			emptyLabel: "All owners"
		}))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, o.map((e) => (0, r.createElement)(Xe, {
			key: e.status,
			label: e.status,
			value: e.count,
			tone: e.status === "Closed" ? "success" : e.status === "Waiting for Input" ? "warning" : "neutral",
			onClick: () => vt("queue", e.status)
		}))), (0, r.createElement)("div", { className: "ic-briefing-highlights" }, (0, r.createElement)(d, { tone: "warning" }, "High priority · " + c), (0, r.createElement)(d, { tone: l ? "warning" : "neutral" }, "Due / overdue · " + l), (0, r.createElement)(d, { tone: f ? "info" : "neutral" }, "Unassigned · " + f), (0, r.createElement)(d, { tone: "warning" }, "Waiting · " + i["Waiting for Input"].length)), (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, Ee), (0, r.createElement)("span", { className: "ic-muted-copy" }, a.length + " item(s)")), Ct(a, "", e.asOf));
	}
	function Ot() {
		let e = Ne(pe(n, { department: Ce })), t = [
			["Pinned threads", e.pinned],
			["Active threads", e.active],
			["Closed threads", e.closed]
		];
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: Fe.departments
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, w.map((e) => {
			let t = n.filter((t) => t.department === e).length;
			return (0, r.createElement)(u, {
				key: e,
				variant: Ce === e ? "primary" : "secondary",
				className: "ic-department-tile",
				"aria-label": e + " · " + t,
				onClick: () => we(Ce === e ? "" : e)
			}, (0, r.createElement)("span", null, e), (0, r.createElement)(d, { tone: "neutral" }, String(t)));
		})), Ce ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, Ce), (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => vt("department-new", Ce)
		}, "New thread")), t.map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e + " · " + t.length,
			description: t.length + " discussion(s)"
		}, Ct(t, "")))) : (0, r.createElement)(v, {
			title: "Choose a department",
			description: "Select a workspace above to browse its pinned, active and closed discussions."
		}));
	}
	function kt() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notifications",
			description: "Review activity for the selected synthetic demo participant.",
			actions: (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => vt("read-all")
			}, "Mark all read")
		}), ut.length ? (0, r.createElement)("div", { className: "ic-notification-list" }, ut.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-notification"
		}, (0, r.createElement)("div", null, (0, r.createElement)(u, {
			variant: "ghost",
			className: "ic-notification__title",
			onClick: () => vt("notice", String(e.id))
		}, e.text), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.read ? "Read" : "Unread"))))) : (0, r.createElement)(v, {
			title: "You're all caught up",
			description: "New mentions, assignments and discussion activity will appear here in the demo."
		}), (0, r.createElement)(Ke, {
			formKey: "preferences",
			title: "Notification preferences",
			description: "These preferences affect synthetic demo events only.",
			submitLabel: "Save preferences",
			onSubmit: (e) => St("preferences", e),
			error: it.preferences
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
	function At() {
		let e = nt ? ft.length : 10, t = Me(n, Je), i = pt[2], a = pt.filter((e, t) => t < 3 || i && e.points === i.points && e.closures === i.closures && e.total === i.total), o = (e, t) => (0, r.createElement)(Ze, {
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
			activeId: $e,
			onSelect: (e) => vt("report-tab", e),
			label: "Management report views"
		}), $e === "Monthly Top 3" ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(Ke, {
			formKey: "month",
			title: "Recognition month",
			submitLabel: "Apply month",
			onSubmit: (e) => St("month", e),
			error: it.month
		}, (0, r.createElement)(L, {
			id: "ic-report-month",
			name: "month",
			label: "Month",
			type: "month",
			value: et,
			required: !0
		})), (0, r.createElement)("p", { className: "ic-muted-copy" }, et + (et === re().slice(0, 7) ? " · Preliminary" : " · Demo historical result")), a.length ? a.map((e) => (0, r.createElement)(h, {
			key: e.id,
			title: e.name + " · " + e.points + " points",
			description: e.department
		}, (0, r.createElement)("p", null, e.threads + " threads · " + e.replies + " replies · " + e.closures + " qualifying closures" + (e.tied ? " · Tie" : "")), (0, r.createElement)("div", { className: "ic-inline-actions" }, e.evidence.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: "ghost",
			onClick: () => ht(e)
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
			onClick: () => vt("range", e)
		}, e + " days"))), (0, r.createElement)(Ke, {
			formKey: "report",
			title: "Report filters",
			submitLabel: "Apply filters",
			onSubmit: (e) => St("report", e),
			error: it.report
		}, (0, r.createElement)(Ge, null, (0, r.createElement)(L, {
			id: "ic-report-start",
			name: "start",
			label: "Start",
			type: "date",
			value: Je.start
		}), (0, r.createElement)(L, {
			id: "ic-report-end",
			name: "end",
			label: "End",
			type: "date",
			value: Je.end
		}), (0, r.createElement)(R, {
			id: "ic-report-department",
			name: "department",
			label: "Workspace",
			options: w.filter((e) => e !== T),
			value: Je.department,
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(R, {
			id: "ic-report-company",
			name: "company",
			label: "Company",
			options: [...new Set(E.map((e) => e.company))],
			value: Je.company,
			emptyLabel: "All companies"
		}), (0, r.createElement)(R, {
			id: "ic-report-office",
			name: "office",
			label: "Office",
			options: [...new Set(E.map((e) => e.office))],
			value: Je.office,
			emptyLabel: "All offices"
		}))), (0, r.createElement)("p", { className: "ic-muted-copy" }, ft.length + " distinct contributors · " + Je.start + " to " + Je.end + " · Refreshed " + (/* @__PURE__ */ new Date()).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) + " PHT"), (0, r.createElement)(h, { title: "Weekly activity" }, (0, r.createElement)(Ze, {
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
			onClick: () => vt("report-all")
		}, nt ? "Show top 10" : "View all")), (0, r.createElement)(h, { title: "Most Active Users" }, o(ft.slice(0, e), "total")), (0, r.createElement)(h, { title: "Most Thread Creators" }, o([...ft].sort((e, t) => t.threads - e.threads || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "threads")), (0, r.createElement)(h, { title: "Most Replies" }, o([...ft].sort((e, t) => t.replies - e.replies || e.name.localeCompare(t.name) || e.id.localeCompare(t.id)).slice(0, e), "replies")), (0, r.createElement)(h, { title: "Participation by Department" }, w.filter((e) => e !== "HR & Administration" && (!Je.department || e === Je.department)).map((e) => {
			let t = ge(n, {
				...Je,
				department: e
			});
			return (0, r.createElement)("p", { key: e }, e + " · " + t.reduce((e, t) => e + t.total, 0) + " contributions · " + t.length + " contributors");
		}))));
	}
	function jt() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / CONFIGURATION",
			title: "Administration",
			description: "Read-only synthetic directory and workspace preview. No CRM role or membership changes are made here."
		}), (0, r.createElement)(h, {
			title: "Demo directory",
			description: "Fictional participants used by the frontend prototype."
		}, (0, r.createElement)("div", { className: "ic-directory-grid" }, E.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-directory-person"
		}, (0, r.createElement)("span", { className: "ic-avatar" }, e.name.split(" ").map((e) => e[0]).slice(0, 2).join("")), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, e.name), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.department), (0, r.createElement)("p", { className: "ic-muted-copy" }, e.company + " · " + e.office)))))), (0, r.createElement)(h, { title: "Workspace audiences" }, w.map((e) => (0, r.createElement)("div", {
			key: e,
			className: "ic-workspace-audience"
		}, (0, r.createElement)("strong", null, e), (0, r.createElement)(d, { tone: e === "HR & Administration" ? "warning" : "success" }, e === "HR & Administration" ? "Restricted HR · prototype" : "Group")))));
	}
	function Mt() {
		return D === "feed" ? wt() : D === "toolbox" ? Dt() : D === "departments" ? Ot() : D === "new" ? Tt() : D === "detail" ? Et() : D === "notifications" ? kt() : D === "reports" ? At() : jt();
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
	}, Pe.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: D === e.id ? "secondary" : "ghost",
		className: ["ic-portal__nav-item", D === e.id ? "is-active" : ""].filter(Boolean).join(" "),
		"aria-current": D === e.id ? "page" : void 0,
		onClick: () => _t(e.id)
	}, (0, r.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: e.icon,
		size: 18
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && H ? (0, r.createElement)("span", { className: "ic-portal__nav-count" }, String(H)) : null))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("label", { htmlFor: "ic-demo-participant" }, "Demo participant"), (0, r.createElement)("select", {
		id: "ic-demo-participant",
		value: x,
		onChange: xt
	}, E.map((e) => (0, r.createElement)("option", {
		key: e.id,
		value: e.id
	}, e.name))), (0, r.createElement)(d, { tone: "warning" }, "Synthetic data only"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Workspace"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, mt.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, V.name), (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => _t("new")
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread"))), (0, r.createElement)("div", { className: "ic-portal__notice" }, "Frontend prototype · Synthetic demo records only. No CRM backend writes, real employee data or file uploads are performed."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Mt()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Discuss issues. Assign actions. Track resolutions.")));
}
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var $e = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function z(e) {
	return typeof e == "string" && $e.test(e);
}
// frontend/apps/Intracom/native-repository.js
var et = /* @__PURE__ */ new Set([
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
]), tt = /* @__PURE__ */ new Set([
	"follow",
	"unfollow",
	"mark-read",
	"mark-unread"
]), nt = /* @__PURE__ */ new Set([
	"Open",
	"In Progress",
	"Waiting for Input",
	"Closed"
]), rt = /* @__PURE__ */ new Set([
	"Low",
	"Normal",
	"High"
]), it = /* @__PURE__ */ new Set([
	"Topic",
	"Issue",
	"Request",
	"Decision"
]), at = (e) => typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e), ot = (e) => typeof e == "string" && Number.isFinite(Date.parse(e)), st = (e, t) => e === null || t(e), ct = (e) => typeof e == "object" && !!e && !Array.isArray(e);
function B(e, t) {
	if (!e) throw Error(t);
}
var V = (e) => typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e), lt = (e) => typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
function ut(e, t, n) {
	return ct(e) && z(e.id) && z(e.uploaderId) && ct(e.uploader) && e.uploader.id === e.uploaderId && V(e.fileName) && lt(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		n,
		t,
		e.uploaderId,
		e.id
	].join("/") && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt));
}
function H(e, t, n, r) {
	return z(e.attachmentId) && V(e.fileName) && lt(e.contentType) && Number.isSafeInteger(e.sizeBytes) && e.sizeBytes >= 0 && e.sizeBytes <= 20971520 && /^[0-9a-f]{64}$/.test(e.sha256 || "") && e.objectPath === [
		r,
		t,
		n,
		e.attachmentId
	].join("/");
}
function dt({ auth: e, api: t, workspaceId: n } = {}) {
	let r = e?.userId;
	B(e?.isSignedIn && z(r) && n === "00000000-0000-4000-8000-000000000001" && typeof t?.rpc == "function", "INTRACOM requires the existing signed Work Management session.");
	function i() {
		B(e.isSignedIn && e.userId === r, "INTRACOM session changed.");
	}
	async function a(e, r, a) {
		i();
		let o = await t.rpc(e, {
			p_workspace_id: n,
			...r
		});
		return i(), B(ct(o) && o.contract === a && o.workspaceId === n, "INTRACOM server returned an unexpected contract."), o;
	}
	return {
		async loadDirectory() {
			let e = await a("intracom_directory_v1", {}, "intracom-directory-v1");
			return B(e.actor?.id === r && Array.isArray(e.departments) && Array.isArray(e.people) && typeof e.officeAvailable == "boolean", "Invalid INTRACOM directory response."), e;
		},
		async listThreads(e = {}, { limit: t = 50, cursor: n = null } = {}) {
			B(ct(e) && Number.isInteger(t) && t >= 1 && t <= 100 && (n === null || ct(n)), "Invalid discussion filter or page size.");
			let r = await a("intracom_list_v1", {
				p_filter: e,
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1");
			return B(Array.isArray(r.items) && r.items.every((e) => ct(e) ? ![
				"isFollowing",
				"isUnread",
				"unreadCount",
				"lastReadVersion"
			].some((t) => t in e) || typeof e.isFollowing == "boolean" && typeof e.isUnread == "boolean" && Number.isSafeInteger(e.unreadCount) && e.unreadCount >= 0 && Number.isSafeInteger(e.lastReadVersion) && e.lastReadVersion >= 0 : !1) && (r.nextCursor === null || ct(r.nextCursor)), "Invalid INTRACOM discussion list."), r;
		},
		async loadNotifications({ kind: e = "all", limit: t = 50, cursor: n = null } = {}) {
			let r = /* @__PURE__ */ new Set([
				"all",
				"unread",
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			]), i = n === null || ct(n) && Object.keys(n).length === 2 && z(n.id) && typeof n.createdAt == "string" && Number.isFinite(Date.parse(n.createdAt));
			B(r.has(e) && Number.isInteger(t) && t >= 1 && t <= 50 && i, "Invalid INTRACOM notification filter, cursor or page size.");
			let o = await a("intracom_list_v1", {
				p_filter: {
					notificationInbox: !0,
					notificationKind: e
				},
				p_limit: t,
				p_cursor: n
			}, "intracom-list-v1"), s = o?.nextCursor === null || ct(o?.nextCursor) && Object.keys(o.nextCursor).length === 2 && z(o.nextCursor.id) && typeof o.nextCursor.createdAt == "string" && Number.isFinite(Date.parse(o.nextCursor.createdAt));
			return B(ct(o) && Array.isArray(o.notifications) && o.notifications.length <= t && Number.isSafeInteger(o.unreadCount) && o.unreadCount >= 0 && Number.isSafeInteger(o.totalCount) && o.totalCount >= o.notifications.length && typeof o.hasMore == "boolean" && s && o.hasMore === (o.nextCursor !== null) && o.notifications.every((e) => ct(e) && z(e.id) && [
				"mention",
				"assignment",
				"reply",
				"lifecycle"
			].includes(e.kind) && typeof e.eventKind == "string" && e.eventKind.length > 0 && z(e.threadId) && typeof e.threadReference == "string" && typeof e.threadTitle == "string" && typeof e.departmentId == "string" && Number.isSafeInteger(e.eventVersion) && e.eventVersion > 0 && z(e.actorId) && ct(e.actor) && (e.replyId === null || z(e.replyId)) && typeof e.createdAt == "string" && Number.isFinite(Date.parse(e.createdAt)) && (e.readAt === null || typeof e.readAt == "string" && Number.isFinite(Date.parse(e.readAt))) && typeof e.isUnread == "boolean" && e.isUnread === (e.readAt === null)), "Invalid INTRACOM notification inbox response."), o;
		},
		async loadThread(e) {
			B(z(e), "Invalid discussion identifier.");
			let t = await a("intracom_detail_v1", { p_thread_id: e }, "intracom-detail-v1"), r = t.attachments === void 0 ? [] : t.attachments;
			return B(t.thread?.id === e && Number.isSafeInteger(t.thread.version) && t.thread.version > 0 && Array.isArray(t.replies) && Array.isArray(t.events) && Array.isArray(t.resolutions) && Array.isArray(r) && r.every((t) => ut(t, e, n)) && (t.personalState === void 0 || ct(t.personalState) && typeof t.personalState.isFollowing == "boolean" && typeof t.personalState.isUnread == "boolean" && Number.isSafeInteger(t.personalState.unreadCount) && t.personalState.unreadCount >= 0 && Number.isSafeInteger(t.personalState.lastReadVersion) && t.personalState.lastReadVersion >= 0), "Invalid INTRACOM discussion detail."), {
				...t,
				attachments: r
			};
		},
		async submit(e) {
			B(ct(e) && et.has(e.action) && z(e.requestId) && ct(e.record), "Invalid INTRACOM command.");
			let t = e.action === "create";
			B(t ? e.threadId == null && e.expectedVersion == null : z(e.threadId) && Number.isSafeInteger(e.expectedVersion) && e.expectedVersion >= 1, "Invalid INTRACOM thread version.");
			let i = ["delete", "delete-batch"].includes(e.action), o = [];
			if (e.action === "rename" && B(Object.keys(e.record).length === 1 && typeof e.record.title == "string" && e.record.title.trim().length > 0, "A non-empty discussion title is required."), e.action === "delete" && (B(Object.keys(e.record).length === 0, "Invalid deletion payload."), o = [e.threadId]), e.action === "delete-batch") {
				let t = e.record.targets;
				B(Object.keys(e.record).length === 1 && Array.isArray(t) && t.length >= 1 && t.length <= 50 && t.every((e) => ct(e) && Object.keys(e).length === 2 && z(e.id) && Number.isSafeInteger(e.version) && e.version > 0) && new Set(t.map((e) => e.id)).size === t.length && t.some((t) => t.id === e.threadId && t.version === e.expectedVersion), "Invalid batch deletion targets."), o = t.map((e) => e.id);
			}
			if (e.action === "attach" && B(H(e.record, e.threadId, r, n), "Invalid INTRACOM attachment command."), tt.has(e.action)) {
				let t = Object.keys(e.record).length === 0, n = ["mark-read", "mark-unread"].includes(e.action) && Object.keys(e.record).length === 1 && z(e.record.notificationId);
				B(t || n, "Personal thread-state commands do not accept arbitrary record payloads; only an empty record or a notification ID is allowed.");
			}
			let s = await a("intracom_submit_v1", {
				p_request_id: e.requestId,
				p_thread_id: e.threadId ?? null,
				p_expected_version: e.expectedVersion ?? null,
				p_action: e.action,
				p_record: e.record
			}, "intracom-command-v1");
			return B(s.requestId === e.requestId && z(s.threadId) && (t || s.threadId === e.threadId) && s.version === (t ? 1 : tt.has(e.action) ? e.expectedVersion : e.expectedVersion + 1) && typeof s.replayed == "boolean", "INTRACOM server did not acknowledge this command."), i && B(Array.isArray(s.deletedThreadIds) && s.deletedThreadIds.length === o.length && new Set(s.deletedThreadIds).size === o.length && o.every((e) => s.deletedThreadIds.includes(e)), "INTRACOM server did not acknowledge every deletion target."), s;
		},
		async loadReceipt(e) {
			B(z(e), "Invalid command receipt identifier.");
			let t = await a("intracom_receipt_v1", { p_request_id: e }, "intracom-command-receipt-v1");
			return B(t.requestId === e && typeof t.found == "boolean", "Invalid INTRACOM command receipt response."), t.found ? B(ct(t.response) && t.response.contract === "intracom-command-v1" && t.response.workspaceId === n && t.response.requestId === e && z(t.response.threadId) && t.response.replayed === !0 && (t.response.deletedThreadIds === void 0 || Array.isArray(t.response.deletedThreadIds) && t.response.deletedThreadIds.length >= 1 && t.response.deletedThreadIds.length <= 50 && t.response.deletedThreadIds.every(z) && new Set(t.response.deletedThreadIds).size === t.response.deletedThreadIds.length && t.response.deletedThreadIds.includes(t.response.threadId)), "Invalid recovered INTRACOM command acknowledgement.") : B(t.response === null, "Invalid missing INTRACOM command receipt response."), t;
		},
		async loadToolbox({ departmentId: e = null, ownerId: t = null } = {}) {
			let n = await a("intracom_toolbox_v1", {
				p_department_id: e,
				p_owner_id: t
			}, "intracom-toolbox-v1");
			return B(ct(n.counts) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(n.counts[e]) && n.counts[e] >= 0), "Invalid INTRACOM toolbox counts."), n;
		},
		async loadToolboxBriefing({ audience: e = "group", departmentId: t = null, ownerId: n = null, live: r = !1 } = {}) {
			B(["group", "hr"].includes(e) && (t === null || typeof t == "string" && t.length > 0) && (n === null || z(n)) && typeof r == "boolean", "Invalid INTRACOM briefing scope.");
			let i = await a("intracom_toolbox_briefing_v1", {
				p_audience: e,
				p_department_id: t,
				p_owner_id: n,
				p_live: r
			}, "intracom-toolbox-briefing-v1"), o = i.counts, s = i.schedule, c = ct(s) && s.contract === "intracom-toolbox-settings-v1" && s.timezone === "Asia/Manila" && /^\d{2}:\d{2}$/.test(s.scheduleTime || "") && Array.isArray(s.workdays) && s.workdays.length >= 1 && s.workdays.length <= 7 && s.workdays.every((e) => Number.isInteger(e) && e >= 1 && e <= 7) && new Set(s.workdays).size === s.workdays.length && typeof s.enabled == "boolean" && typeof s.canConfigure == "boolean" && typeof s.canReadHr == "boolean";
			return B([
				"live",
				"snapshot",
				"fallback"
			].includes(i.mode) && i.audience === e && st(i.briefingDate, at) && st(i.asOf, ot) && st(i.previousBriefingAt, ot) && ot(i.liveAsOf) && ct(o) && [
				"Open",
				"In Progress",
				"Waiting for Input",
				"Closed"
			].every((e) => Number.isSafeInteger(o[e]) && o[e] >= 0) && [
				"highPriority",
				"dueOrOverdue",
				"unassigned",
				"waitingForInput"
			].every((e) => Number.isSafeInteger(i[e]) && i[e] >= 0) && Array.isArray(i.rows) && i.rows.every((e) => ct(e) && z(e.id) && typeof e.reference == "string" && typeof e.departmentId == "string" && typeof e.departmentName == "string" && it.has(e.type) && typeof e.title == "string" && nt.has(e.status) && rt.has(e.priority) && (e.ownerId === null || z(e.ownerId)) && st(e.ownerName, (e) => typeof e == "string") && ot(e.createdAt) && ot(e.lastActivity) && st(e.targetDate, at) && typeof e.nextAction == "string" && st(e.waitingOn, (e) => typeof e == "string") && st(e.waitingFor, (e) => typeof e == "string") && st(e.waitingSince, ot) && (e.waitingDays === null || Number.isSafeInteger(e.waitingDays) && e.waitingDays >= 0) && st(e.outcome, (e) => typeof e == "string") && st(e.resolutionSummary, (e) => typeof e == "string") && st(e.closedAt, ot) && typeof e.recentlyClosed == "boolean") && c && st(i.lastError, (e) => typeof e == "string") && st(i.lastAttemptAt, ot), "Invalid INTRACOM toolbox briefing response."), i;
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
var ft = "https://jtlusodorfnyzgyuewkz.supabase.co", pt = "sb_publishable_CrkvaTRYTYAMVbieywNMyg_a0F7HpB6", mt = /* @__PURE__ */ new Set([
	"image/avif",
	"image/gif",
	"image/jpeg",
	"image/png",
	"image/webp"
]);
function ht(e) {
	return typeof e == "string" && e.length > 0 && e.length <= 250 && e !== "." && e !== ".." && !/[\u0000-\u001f\u007f/\\]/.test(e);
}
function gt(e) {
	return typeof e == "string" && e === e.toLowerCase() && /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(e);
}
function U(e) {
	if (!e || typeof e.arrayBuffer != "function") throw Error("Choose a file to attach.");
	if (!ht(e.name)) throw Error("The file name is invalid.");
	if (!Number.isSafeInteger(e.size) || e.size < 0 || e.size > 20971520) throw Error("Each attachment must be 20 MB or smaller.");
	let t = String(e.type || "application/octet-stream").split(";")[0].trim().toLowerCase();
	if (!gt(t)) throw Error("The file type could not be identified.");
	return {
		fileName: e.name,
		contentType: t,
		sizeBytes: e.size
	};
}
function _t(e) {
	let t = String(e || "").split(";")[0].trim().toLowerCase();
	return t === "application/pdf" || mt.has(t);
}
async function vt(e) {
	if (!globalThis.crypto?.subtle) throw Error("This browser cannot verify file integrity.");
	let t = await globalThis.crypto.subtle.digest("SHA-256", e);
	return Array.from(new Uint8Array(t), (e) => e.toString(16).padStart(2, "0")).join("");
}
function yt(e, t) {
	if (e.byteLength !== t.byteLength) return !1;
	let n = new Uint8Array(e), r = new Uint8Array(t);
	for (let e = 0; e < n.length; e += 1) if (n[e] !== r[e]) return !1;
	return !0;
}
function bt(e, t, n) {
	return !e || typeof e != "object" || !z(e.id) || !z(e.uploaderId) || !ht(e.fileName) || !gt(e.contentType) || !Number.isSafeInteger(e.sizeBytes) || e.sizeBytes < 0 || e.sizeBytes > 20971520 || !/^[0-9a-f]{64}$/.test(e.sha256 || "") ? !1 : e.objectPath === [
		t,
		n,
		e.uploaderId,
		e.id
	].join("/");
}
function xt({ auth: e, workspaceId: t, baseUrl: n = ft, apiKey: r = pt, fetchImpl: i = globalThis.fetch } = {}) {
	if (t !== "00000000-0000-4000-8000-000000000001" || !e?.isSignedIn || !z(e.userId) || typeof e.token != "function" || typeof n != "string" || !n || typeof r != "string" || !r || typeof i != "function") throw Error("INTRACOM attachments require the signed Work Management session.");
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
		if (!z(e) || !z(r)) throw Error("The discussion or attachment identifier is invalid.");
		let i = U(n), a = await n.arrayBuffer(), c = await vt(a), l = [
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
			if (!yt(a, t)) throw Error("Attachment retry does not match the original file.");
		}
		let u = await (await s(l, "GET")).arrayBuffer();
		if (!yt(a, u) || await vt(u) !== c) throw Error("Uploaded attachment failed integrity verification.");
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
		if (!z(n) || !bt(r, t, n)) throw Error("The saved attachment metadata is invalid.");
		let i = await (await s(r.objectPath, "GET")).arrayBuffer();
		if (!e.isSignedIn || e.userId !== o) throw Error("CRM session changed.");
		if (i.byteLength !== r.sizeBytes) throw Error("Attachment size does not match its saved metadata.");
		if (await vt(i) !== r.sha256) throw Error("Attachment checksum verification failed.");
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
function wt({ threadId: e, attachments: t = [], canUpload: n = !1, service: i, onUpload: a }) {
	let [o, s] = (0, r.useState)([]), [c, l] = (0, r.useState)(!1), [u, d] = (0, r.useState)(""), [f, p] = (0, r.useState)(null), [m, h] = (0, r.useState)("");
	(0, r.useEffect)(() => () => {
		f?.url && URL.revokeObjectURL(f.url);
	}, [f]);
	function g(e) {
		let t = Array.from(e.currentTarget.files || []), n = [], r = [];
		for (let e of t) try {
			U(e), n.push({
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
	})), o.length ? (0, r.createElement)("div", { className: "ic-attachment-pending" }, (0, r.createElement)("span", null, o[0].file.name + " · " + St(o[0].file.size)), (0, r.createElement)("button", {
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
	}, (0, r.createElement)("div", { className: "ic-attachment-row__details" }, (0, r.createElement)("strong", { className: "ic-attachment-row__name" }, e.fileName), (0, r.createElement)("div", { className: "ic-attachment-row__meta" }, (0, r.createElement)("span", null, e.contentType), (0, r.createElement)("span", null, St(e.sizeBytes)), (0, r.createElement)("span", null, Ct(e.createdAt)), (0, r.createElement)("span", null, "Uploaded by " + (e.uploader?.name || e.uploader?.displayName || "Portal member")))), (0, r.createElement)("div", { className: "ic-attachment-actions" }, _t(e.contentType) ? (0, r.createElement)("button", {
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
function Tt({ storage: e = null, workspaceId: t, userId: n } = {}) {
	let r = z(t) && z(n) ? "intracom.pending-command:" + t + ":" + n + ":" : "", i = !!r && typeof e?.setItem == "function" && typeof e?.removeItem == "function" && typeof e?.key == "function";
	return {
		remember(t) {
			if (!i || !z(t)) return !1;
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
					z(a) && t.push(a);
				}
				return [...new Set(t)].sort();
			} catch {
				return [];
			}
		},
		clear(t) {
			if (!i || !z(t)) return !1;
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
function W({ value: e }) {
	let t = String(e ?? "").split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((e, t) => {
		if (e.startsWith("**") && e.endsWith("**") && e.length > 4) return (0, r.createElement)("strong", { key: t }, e.slice(2, -2));
		if (e.startsWith("*") && e.endsWith("*") && e.length > 2) return (0, r.createElement)("em", { key: t }, e.slice(1, -1));
		let n = e.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
		if (n) {
			let e = Rt(n[2]);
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
function zt({ id: e, name: t, label: n, value: i = "", type: a = "text", required: o = !1, hint: s = "", placeholder: c = "", onChange: l }) {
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
function G({ id: e, name: t, label: n, options: i = [], value: a = "", emptyLabel: o = "", required: s = !1, onChange: c }) {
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
function Bt({ id: e, name: t, label: n, value: i = "", required: a = !0, hint: o = "", rows: s = 4 }) {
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
function Vt({ children: e }) {
	return (0, r.createElement)("div", { className: "ic-fields" }, e);
}
function Ht({ kind: e, onSubmit: t, error: n, busy: i, submitLabel: a, submitIcon: o = "circle-check", children: s }) {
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
function Ut({ items: e, people: t, departments: n, onOpen: i, onManage: a, selectionMode: o, selectedIds: s, onSelect: c, busy: f }) {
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
	}), "Delete") : null) : null, (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Owner"), (0, r.createElement)("strong", null, It(e.ownerId, null, t))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Pt(e.lastActivity))), (0, r.createElement)("div", { className: "ic-thread-card__detail" }, (0, r.createElement)("span", null, "Due date"), (0, r.createElement)("strong", null, e.targetDate || "—")), e.nextAction ? (0, r.createElement)("p", { className: "ic-thread-card__next" }, (0, r.createElement)(l, {
		name: "flag",
		size: 14
	}), e.nextAction) : null, e.waitingOn ? (0, r.createElement)("p", { className: "ic-thread-card__waiting" }, "Waiting on " + e.waitingOn + " · " + e.waitingFor + " · " + Pt(e.waitingSince)) : null)))) : (0, r.createElement)(v, {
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
	})), (0, r.createElement)("article", { className: "ic-timeline-item__panel" }, (0, r.createElement)("header", { className: "ic-timeline-item__header" }, (0, r.createElement)("div", { className: "ic-timeline-item__heading" }, (0, r.createElement)("strong", null, (0, r.createElement)(Wt, { kind: e.kind })), (0, r.createElement)("span", null, It(e.actorId, e.actor, t))), (0, r.createElement)("time", { dateTime: e.recordedAt || "" }, Ft(e.recordedAt))), e.original ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Initial publication recorded. The current description is shown in the thread overview.") : null, e.kind === "reply" ? e.reply?.hidden ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply hidden by moderator.") : e.reply ? (0, r.createElement)("div", { className: "ic-timeline-item__body" }, e.reply.quotedReplyId ? (0, r.createElement)("blockquote", null, i.find((t) => t.id === e.reply.quotedReplyId && !t.hidden)?.body || "Quoted reply unavailable.") : null, (0, r.createElement)(W, { value: e.reply.body })) : (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "Reply details are unavailable.") : null, e.kind === "close" && e.resolution ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, e.resolution.outcome + ": " + e.resolution.summary) : null, e.kind === "edit" ? (0, r.createElement)("p", { className: "ic-timeline-item__body" }, "The thread description was updated.") : null)))));
}
function K({ auth: e, api: t, workspaceId: n, realtime: i = null, onReady: a, navigation: o = null, onNavigation: s }) {
	let c = e?.userId, f = (0, r.useMemo)(() => dt({
		auth: e,
		api: t,
		workspaceId: n
	}), [
		e,
		t,
		n
	]), p = (0, r.useMemo)(() => typeof e?.token == "function" ? xt({
		auth: e,
		workspaceId: n
	}) : null, [e, n]), _ = (0, r.useMemo)(() => Et({
		workspaceId: n,
		userId: c
	}), [n, c]), x = (0, r.useRef)(!1), C = (0, r.useRef)(null), w = (0, r.useRef)(!1), T = (0, r.useRef)(null), E = (0, r.useRef)(null), re = (0, r.useRef)(null), D = (0, r.useRef)(null), O = (0, r.useRef)(!1), k = (0, r.useRef)({
		running: !1,
		pending: !1,
		latestEvent: null
	}), [ie, ae] = (0, r.useState)(0), [oe, se] = (0, r.useState)(""), [ce, le] = (0, r.useState)(null), [ue, de] = (0, r.useState)([]), [fe, pe] = (0, r.useState)([]), [me, he] = (0, r.useState)("all"), [ge, _e] = (0, r.useState)(0), [ve, A] = (0, r.useState)(!1), [j, ye] = (0, r.useState)(!1), [be, xe] = (0, r.useState)(null), [M, N] = (0, r.useState)(!1), [P, Se] = (0, r.useState)(0), [Ce, we] = (0, r.useState)(null), [F, Te] = (0, r.useState)(null), [Ee, De] = (0, r.useState)(null), [Oe, ke] = (0, r.useState)(null), [Ae, je] = (0, r.useState)("group"), [Me, Ne] = (0, r.useState)(!1), [Pe, Fe] = (0, r.useState)(!1), [Ie, Le] = (0, r.useState)(!1), [Re, ze] = (0, r.useState)(null), [I, Be] = (0, r.useState)("feed"), [Ve, He] = (0, r.useState)("All Departments"), [Ue, L] = (0, r.useState)({ groupOnly: !0 }), [We, R] = (0, r.useState)(""), [Ge, Ke] = (0, r.useState)("Open"), [qe, Je] = (0, r.useState)({
		departmentId: null,
		ownerId: null
	}), [Ye, Xe] = (0, r.useState)(() => Nt()), [Ze, Qe] = (0, r.useState)(""), [$e, z] = (0, r.useState)(""), [et, tt] = (0, r.useState)(""), [nt, rt] = (0, r.useState)(""), [it, at] = (0, r.useState)(""), [ot, st] = (0, r.useState)(!0), [ct, B] = (0, r.useState)(!1), [V, lt] = (0, r.useState)(!1), [ut, H] = (0, r.useState)(""), [ft, pt] = (0, r.useState)(""), [mt, ht] = (0, r.useState)({}), [gt, U] = (0, r.useState)(null), [_t, vt] = (0, r.useState)(!1), [yt, bt] = (0, r.useState)([]), [St, Ct] = (0, r.useState)(!1), [Tt, Rt] = (0, r.useState)(null), Wt = (0, r.useMemo)(() => {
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
			!t || !n.test(t.id || "") || !n.test(t.threadId || "") || typeof t.kind != "string" || typeof t.eventKind != "string" || !Number.isSafeInteger(t.eventVersion) || t.eventVersion < 1 || t.replyId && !n.test(t.replyId) || Rt(t);
		};
		return window.addEventListener("apsyntra:intracom:open", e), () => window.removeEventListener("apsyntra:intracom:open", e);
	}, []);
	let K = (0, r.useCallback)(() => e?.isSignedIn === !0 && e.userId === c, [e, c]), Yt = (0, r.useCallback)(async () => {
		let e = _.pending();
		if (!e.length) return Ct(!1), !0;
		Ct(!0);
		let t = [], n = 0, r = 0, i = 0, a = !1;
		for (let o of e) try {
			let e = await f.loadReceipt(o);
			if (!K()) return !1;
			if (!e.found) {
				C.current?.command?.requestId === o && (C.current = null), _.clear(o), n += 1;
				continue;
			}
			if (e.response.deletedThreadIds?.length) {
				C.current?.command?.requestId === o && (C.current = null), _.clear(o), r += e.response.deletedThreadIds.length;
				continue;
			}
			let i = await f.loadThread(e.response.threadId);
			if (!K()) return !1;
			C.current?.command?.requestId === o && (C.current = null), _.clear(o), t.push(i);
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
			].includes(t) && H("A previous submission could not be confirmed with the current session or access. Select Refresh after restoring access before submitting another command.");
		}
		return Ct(!1), i > 0 ? (H("A previous submission could not be confirmed. Select Refresh to retry before starting another command."), !1) : a ? (Ct(!1), H("A previous submission is awaiting confirmation. Receipt recovery is not deployed yet. Do not submit the same action again; select Refresh after the backend update."), !0) : (t.length ? (Te(t[t.length - 1]), Be("detail"), H(t.length === 1 ? "Recovered a previously committed submission." : "Recovered " + t.length + " previously committed submissions.")) : r ? (Te(null), Be("feed"), U(null), bt([]), vt(!1), H("Recovered deletion of " + r + " discussion(s).")) : n && H(n === 1 ? "A previous submission did not commit. You can safely submit it again." : "Previous submissions did not commit. You can safely submit them again."), !0);
	}, [
		K,
		_,
		f
	]), Xt = ce?.departments || [], Zt = ce?.people || [], Qt = ce?.actor || null, $t = Xt.filter((e) => e.canPost), en = Ze || $t.find((e) => e.id === Qt?.departmentId)?.id || $t[0]?.id || "", tn = nt, nn = (e) => Xt.find((t) => t.id === e)?.name || e || "—", rn = (e) => Zt.filter((t) => (t.eligibleDepartments || []).includes(e)), an = (e) => Zt.filter((t) => e !== "HR" || t.hrReadable);
	(0, r.useEffect)(() => {
		let e = !1;
		st(!0), pt("");
		async function t() {
			try {
				let t = await f.loadDirectory();
				if (e || !K()) return;
				le(t);
				let n = _.pending().length > 0;
				if (await Yt(), e || !K()) return;
				let r = await f.listThreads({ groupOnly: !0 });
				if (e || !K()) return;
				de(r.items), we(r.nextCursor), await un(() => !e && K()), L({ groupOnly: !0 }), n || H("Connected to native CRM data.");
			} catch (t) {
				!e && K() && pt(t?.message || "INTRACOM could not load native CRM data.");
			} finally {
				!e && K() && st(!1), !e && !x.current && (x.current = !0, a?.());
			}
		}
		return t(), () => {
			e = !0;
		};
	}, [
		f,
		K,
		ie,
		a,
		Yt
	]), (0, r.useEffect)(() => {
		E.current && I === "detail" && F && oe && ([...E.current.querySelectorAll("[data-native-target]")].find((e) => e.dataset.nativeTarget === oe)?.focus(), se(""));
	}, [
		I,
		F,
		oe
	]);
	function on() {
		return St ? (H("A previous submission is still being checked. Select Refresh to retry."), !0) : C.current ? (H("Retry the unchanged submission before navigating or starting another command."), !0) : !1;
	}
	async function sn(e = Ue, t = !1) {
		let n = await f.listThreads(e, { cursor: t ? Ce : null });
		K() && (t || bt([]), de((e) => t ? [...e, ...n.items.filter((t) => !e.some((e) => e.id === t.id))] : n.items), we(n.nextCursor));
	}
	async function cn(e = qe, t = Ge, n = Ae, r = Me) {
		let i = n === "hr" ? "hr" : "group", a = i === "hr" ? {
			departmentId: "HR",
			ownerId: e.ownerId
		} : e;
		try {
			let n = await f.loadToolboxBriefing({
				audience: i,
				departmentId: i === "group" ? e.departmentId : null,
				ownerId: e.ownerId,
				live: r
			});
			if (!K()) return;
			ke(n), De(null), Fe(!1), je(i), Ne(n.mode === "live"), L({
				...a,
				status: t,
				groupOnly: i === "group"
			}), de([]), we(null);
		} catch (n) {
			if (!Lt(n)) throw n;
			let r = i === "group" ? e : {
				departmentId: null,
				ownerId: e.ownerId
			}, a = await f.loadToolbox(r);
			if (!K()) return;
			De(a), ke(null), Fe(!0), je("group"), Ne(!0), L({
				...r,
				status: t,
				groupOnly: !0
			}), await sn({
				...r,
				status: t,
				groupOnly: !0
			});
		}
	}
	async function ln(e = Ye) {
		let t = await f.loadParticipation(e);
		K() && ze(t);
	}
	async function un(e = () => !0) {
		let t = await f.loadNotifications({
			kind: "all",
			limit: 1
		});
		e() && K() && _e(t.unreadCount);
	}
	async function dn(e = me, { append: t = !1 } = {}) {
		t ? ye(!0) : A(!0);
		let n = t ? be : null;
		try {
			let r = await f.loadNotifications({
				kind: e,
				limit: 50,
				cursor: n
			});
			if (!K()) return;
			pe((e) => t ? [...e, ...r.notifications] : r.notifications), _e(r.unreadCount), Se(r.totalCount), xe(r.nextCursor), N(r.hasMore), he(e);
		} finally {
			K() && (t ? ye(!1) : A(!1));
		}
	}
	async function fn(e = ce) {
		if (I === "detail" && F?.thread?.id) try {
			let e = await f.loadThread(F.thread.id);
			K() && Te(e);
		} catch (e) {
			if (String(e?.code) !== "P0002") throw e;
			if (!K()) return;
			Te(null), U(null), Be("feed"), L({ groupOnly: !0 }), await sn({ groupOnly: !0 }), H("This discussion is no longer available.");
		}
		else if (I === "feed") await sn(Ue);
		else if (I === "departments" && We) {
			let e = {
				departmentId: We,
				groupOnly: !1
			};
			L(e), await sn(e);
		} else I === "toolbox" ? await cn(qe, Ge) : I === "notifications" ? await dn(me) : I === "reports" && e?.canReport && await ln(Ye);
	}
	D.current = async (e = () => !0) => {
		I === "notifications" ? await dn(me) : (await un(e), e() && K() && await fn());
	}, re.current = async (e, t) => {
		if (!t() || !K()) return;
		if (I === "notifications") {
			await dn(me);
			return;
		}
		if (un(t).catch(() => {}), !t() || !K()) return;
		if (I === "detail") {
			if (F?.thread?.id !== e.thread_id || C.current?.command?.threadId === e.thread_id) return;
			try {
				let n = await f.loadThread(e.thread_id);
				if (!t() || !K()) return;
				Te(n);
			} catch (e) {
				if (String(e?.code) !== "P0002") throw e;
				if (!t() || !K()) return;
				Te(null), U(null), Be("feed"), L({ groupOnly: !0 }), await sn({ groupOnly: !0 }), H("This discussion is no longer available.");
			}
			return;
		}
		let n = Ue;
		if (I === "departments" && We) n = {
			departmentId: We,
			groupOnly: !1
		};
		else if (I === "toolbox") {
			if (!Pe) {
				await cn(qe, Ge, Ae, Me);
				return;
			}
			let e = await f.loadToolbox(qe);
			if (!t() || !K()) return;
			De(e), n = {
				...qe,
				status: Ge,
				groupOnly: !0
			};
		} else if (I !== "feed") return;
		let r = await f.listThreads(n);
		t() && K() && (I !== "feed" && L(n), de(r.items), we(r.nextCursor));
	}, (0, r.useEffect)(() => {
		if (typeof i?.subscribePrivateTopic != "function" || !c) return;
		let e = !1, t = i.subscribePrivateTopic("chatroom:user:" + c, (t) => {
			if (t?.kind !== "intracom" || typeof t.thread_id != "string" || !Number.isSafeInteger(t.event_version) || t.event_version < 1 || !["activity", "personal-state"].includes(t.change_type) || e || !K()) return;
			let n = k.current;
			n.latestEvent = t, n.running ? n.pending = !0 : (n.running = !0, (async () => {
				try {
					do
						n.pending = !1, await re.current?.(n.latestEvent, () => !e && K());
					while (n.pending && !e && K());
				} catch {
					!e && K() && H("A live discussion update could not be loaded. Select Refresh to reconcile.");
				} finally {
					n.running = !1;
				}
			})());
		}, {
			userId: c,
			workspaceId: n,
			onReconnect: () => {
				D.current?.(() => !e && K()).catch(() => {
					!e && K() && H("Live updates reconnected, but the latest portal data could not be refreshed. Select Refresh to reconcile.");
				});
			}
		});
		return () => {
			e = !0, t?.(), k.current = {
				running: !1,
				pending: !1,
				latestEvent: null
			};
		};
	}, [
		i,
		c,
		n,
		K
	]);
	function pn(e) {
		let t = Object.fromEntries(new FormData(e));
		return "mentions" in t && (t.mentions = t.mentions ? [t.mentions] : []), "tags" in t && (t.tags = t.tags.split(",").map((e) => e.trim()).filter(Boolean)), t;
	}
	async function mn(e, t, n = null, r = {}) {
		let i = e === "create" ? null : n || F?.thread;
		if (e !== "create" && !i) throw Error("Open a discussion before updating it.");
		if (!C.current && _.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Select Refresh after receipt recovery is available before submitting another command.");
		let a = JSON.stringify([
			e,
			i?.id ?? null,
			i?.version ?? null,
			t
		]);
		if (C.current && C.current.key !== a) throw Error("A previous command has an uncertain outcome. Retry the same submission before making another change.");
		let o = !!C.current;
		if (!C.current) {
			let n = {
				requestId: globalThis.crypto.randomUUID(),
				threadId: i?.id ?? null,
				expectedVersion: i?.version ?? null,
				action: e,
				record: t
			};
			C.current = {
				key: a,
				command: n
			}, _.remember(n.requestId) || H("This browser could not save the recovery reference. Keep this tab open until the submission is confirmed.");
		}
		let s;
		try {
			s = await f.submit(C.current.command);
		} catch (e) {
			throw !o && /^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(String(e?.code || "")) && (_.clear(C.current.command.requestId), C.current = null), e;
		}
		_.clear(C.current.command.requestId), C.current = null;
		let c = {
			follow: "Following this discussion.",
			unfollow: "Stopped following this discussion.",
			"mark-read": t.notificationId ? "Notification marked as read." : "Discussion marked as read.",
			"mark-unread": t.notificationId ? "Notification marked as unread." : "Discussion marked as unread.",
			attach: "Attachment added."
		};
		if (H(c[e] || "Saved to CRM."), ht({}), s.deletedThreadIds?.length) {
			de((e) => e.filter((e) => !s.deletedThreadIds.includes(e.id))), Te(null), U(null), bt([]), vt(!1), Be("feed"), H("Deleted " + s.deletedThreadIds.length + " discussion(s).");
			let e = I === "detail" ? { groupOnly: !0 } : Ue;
			L(e);
			try {
				await sn(e);
			} catch {
				H("Deletion saved. Refresh to reload the discussion feed.");
			}
			un().catch(() => {});
		} else if (e === "rename" && (U(null), H("Thread renamed."), I !== "detail")) try {
			await sn(Ue);
		} catch {
			H("Rename saved. Refresh to reload the discussion feed.");
		}
		else if (t.notificationId && !r.keepPage && un().catch(() => {}), r.keepPage) await dn(me);
		else if (r.keepDetail) try {
			let e = await f.loadThread(s.threadId);
			K() && Te(e);
		} catch {
			K() && H("Attachment saved to CRM. Refresh to load the attachment list.");
		}
		else {
			Be("detail"), Te(null), B(!0);
			try {
				let e = await f.loadThread(s.threadId);
				K() && Te(e);
			} catch {
				K() && (Be("feed"), de([]), we(null), H("Saved to CRM. Refresh to load the committed record."));
			} finally {
				K() && B(!1);
			}
		}
	}
	async function hn(e, t, n) {
		if (w.current || !K()) throw Error("Another INTRACOM action is still processing.");
		let r = C.current;
		if (r && (r.command.action !== "attach" || r.command.record?.attachmentId !== t)) throw Error("Retry the previous INTRACOM submission before adding another file.");
		if (!r && _.pending().length > 0) throw Error("A previous submission is awaiting confirmation. Refresh before attaching another file.");
		w.current = !0, lt(!0), H("");
		try {
			let i = n, a;
			if (r) i = {
				...n,
				version: r.command.expectedVersion
			}, a = r.command.record;
			else {
				let r = await f.loadThread(n.id);
				if (!K()) throw Error("INTRACOM session changed.");
				i = r.thread, a = await p.upload(n.id, e, t);
			}
			await mn("attach", a, i, { keepDetail: !0 });
		} catch (e) {
			throw K() && e?.code === "PT409" ? H("The discussion changed. Retry the attachment to use the latest version.") : K() && H(e?.message || "Attachment upload failed."), e;
		} finally {
			w.current = !1, K() && lt(!1);
		}
	}
	async function gn(e, t = "") {
		if (!w.current && K()) {
			w.current = !0, lt(!0), H("");
			try {
				await e();
			} catch (e) {
				if (K()) {
					let n = String(e?.code || ""), r = e?.message || "INTRACOM request failed.";
					[
						"42501",
						"28000",
						"P0002"
					].includes(n) ? (le(null), Te(null), de([]), we(null), ze(null), De(null), ke(null), je("group"), Ne(!1), Fe(!1), Le(!1), Be("feed"), L({ groupOnly: !0 }), C.current = null, H(r)) : t ? ht((e) => ({
						...e,
						[t]: r
					})) : H(r);
				}
			} finally {
				w.current = !1, K() && lt(!1);
			}
		}
	}
	function _n(e, t = "", n = !1) {
		return w.current || on() ? !1 : (gn(async () => {
			if (ht({}), U(null), bt([]), vt(!1), Be(e), e !== "toolbox" && Le(!1), e === "feed") {
				n || He("All Departments");
				let e = n ? Ue : { groupOnly: !0 };
				L(e), await sn(e);
			} else e === "toolbox" ? await cn(qe, Ge) : e === "notifications" ? await dn("all") : e === "departments" ? (R(""), de([]), we(null)) : e === "new" ? (t && Qe(t), z(""), tt("")) : e === "reports" && ce?.canReport && await ln(Ye);
		}), !0);
	}
	async function vn(e) {
		U(null), bt([]), vt(!1), He(e);
		let t = { groupOnly: e === "All Departments" };
		if (e === "My Department") {
			if (!Qt?.departmentId) {
				L(t), de([]), we(null);
				return;
			}
			t = {
				departmentId: Qt.departmentId,
				groupOnly: !1
			};
		} else e === "Assigned to Me" ? t = {
			ownerId: Qt?.id || "",
			groupOnly: !1
		} : e === "Closed" && (t = {
			status: "Closed",
			groupOnly: !1
		});
		L(t), await sn(t);
	}
	function yn(e) {
		if (on() || !K()) return;
		if (T.current) {
			T.current.next = e;
			return;
		}
		if (w.current) return;
		let t = { next: e };
		T.current = t, gn(async () => {
			for (; t.next && K();) {
				let e = t.next;
				t.next = null, await vn(e);
			}
		}).finally(() => {
			T.current === t && (T.current = null);
		});
	}
	function bn(e) {
		on() || gn(async () => {
			R(e), Be("departments");
			let t = {
				departmentId: e,
				groupOnly: !1
			};
			L(t), await sn(t);
		});
	}
	function xn(e) {
		on() || (Ke(e), (I !== "toolbox" || Pe) && gn(async () => {
			let t = {
				...qe,
				status: e,
				groupOnly: !0
			};
			L(t), await sn(t);
		}));
	}
	function Sn(e) {
		on() || gn(async () => {
			await cn(qe, Ge, Ae, e);
		});
	}
	function Cn(e) {
		wn("toolbox-settings", e);
	}
	function wn(e, t) {
		t.preventDefault();
		let n = pn(t.currentTarget);
		C.current && ![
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
		].includes(e) ? on() : gn(async () => {
			if (e === "filter") {
				let e = {
					...n,
					groupOnly: !n.departmentId && Ve === "All Departments"
				};
				if (Ve === "My Department") {
					if (!Qt?.departmentId) {
						de([]), we(null);
						return;
					}
					e = {
						...e,
						departmentId: Qt.departmentId
					};
				} else Ve === "Assigned to Me" ? e = {
					...e,
					ownerId: Qt?.id || ""
				} : Ve === "Closed" && (e = {
					...e,
					status: "Closed"
				});
				L(e), await sn(e);
			} else if (e === "toolbox") {
				let e = n.audience === "hr" ? "hr" : "group", t = {
					departmentId: e === "group" && n.departmentId || null,
					ownerId: n.ownerId || null
				};
				Je(t), je(e), await cn(t, Ge, e, !1);
			} else if (e === "toolbox-settings") {
				let e = kt.filter((e) => !!n["workday" + e.id]).map((e) => e.id);
				await f.saveToolboxSettings({
					scheduleTime: n.scheduleTime,
					workdays: e
				}), await cn(qe, Ge, Ae, Me), H("Morning briefing schedule saved.");
			} else if (e === "report") {
				let e = {
					start: n.start,
					end: n.end,
					departmentId: n.departmentId || null,
					company: n.company || null
				};
				Xe(e), await ln(e);
			} else await mn(e, n);
		}, e);
	}
	function Tn() {
		St || _.pending().length > 0 ? gn(async () => {
			if (!await Yt() || !K()) return;
			let e = await f.loadDirectory();
			K() && (le(e), await fn(e));
		}) : on() || gn(async () => {
			let e = await f.loadDirectory();
			K() && (le(e), await fn(e), H("Native CRM data refreshed."));
		});
	}
	function En(e, t = "") {
		on() || gn(async () => {
			U(null), bt([]), vt(!1), B(!0), Le(!1), rt(""), at("");
			try {
				let n = await f.loadThread(e);
				if (!K()) return;
				Te(n), Be("detail"), se(t || ""), n.personalState?.isUnread && await mn("mark-read", {}, n.thread);
			} finally {
				K() && B(!1);
			}
		});
	}
	function Dn(e, t) {
		on() || gn(async () => {
			let n = await f.loadThread(e.threadId);
			K() && await mn(t ? "mark-read" : "mark-unread", { notificationId: e.id }, n.thread, { keepPage: !0 });
		});
	}
	function On(e) {
		on() || gn(async () => {
			B(!0);
			try {
				let t = await f.loadThread(e.threadId);
				if (!K() || e.isUnread && (await mn("mark-read", { notificationId: e.id }, t.thread, { keepPage: !0 }), !K() || (t = await f.loadThread(e.threadId), !K())) || t.personalState?.isUnread && (await mn("mark-read", {}, t.thread, { keepPage: !0 }), !K() || (t = await f.loadThread(e.threadId), !K()))) return;
				Te(t), Be("detail"), se(Kt(e));
			} finally {
				K() && B(!1);
			}
		});
	}
	(0, r.useEffect)(() => {
		if (Tt) {
			if (ot || St || !ce || !K()) return;
			O.current = !0, Rt(null), On(Tt);
		} else Wt && !O.current && !ot && !St && ce && K() && (O.current = !0, On(Wt));
	}, [
		Tt,
		Wt,
		ot,
		St,
		ce,
		K
	]);
	function kn() {
		on() || gn(async () => {
			await sn(Ue, !0);
		});
	}
	function An() {
		on() || !M || j || gn(async () => {
			await dn(me, { append: !0 });
		});
	}
	function jn(e) {
		wn("toolbox", e);
	}
	function Mn(e) {
		wn("report", e);
	}
	(0, r.useEffect)(() => {
		if (!gt?.targets) return;
		let e = E.current?.querySelector("[data-native-form=\"thread-management\"]");
		e?.scrollIntoView({ block: "nearest" }), e?.querySelector("input, button")?.focus();
	}, [gt?.targets]);
	function Nn(e, t) {
		on() || V || !t.length || (ht({}), U({
			action: e,
			targets: t,
			title: t[0].title
		}));
	}
	function Pn(e) {
		bt((t) => t.includes(e) ? t.filter((t) => t !== e) : t.length < 50 ? [...t, e] : t);
	}
	function Fn() {
		if (!gt) return null;
		let { action: e, targets: t, title: n } = gt, i = e === "rename";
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
				gn(() => mn(e, a, t[0]), "thread-management");
			}
		}, i ? (0, r.createElement)(zt, {
			name: "thread-title",
			label: "Thread title",
			value: n,
			required: !0,
			onChange: (e) => {
				C.current || U((t) => ({
					...t,
					title: e.target.value
				}));
			}
		}) : (0, r.createElement)("ul", null, t.map((e) => (0, r.createElement)("li", { key: e.id }, e.reference + " · " + e.title))), mt["thread-management"] ? (0, r.createElement)("p", {
			className: "ic-form-error",
			role: "alert"
		}, mt["thread-management"]) : null, (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			disabled: V || !!C.current,
			onClick: () => U(null)
		}, "Cancel"), (0, r.createElement)(u, {
			type: "submit",
			variant: i ? "primary" : "danger",
			disabled: V || i && !n.trim()
		}, (0, r.createElement)(l, {
			name: i ? "pencil" : "trash-2",
			size: 16
		}), i ? "Save title" : "Confirm delete (" + t.length + ")"))));
	}
	function In(e = ue) {
		return (0, r.createElement)(Ut, {
			items: e,
			people: Zt,
			departments: Xt,
			onOpen: En,
			onManage: I === "feed" ? Nn : null,
			selectionMode: I === "feed" && _t,
			selectedIds: yt,
			onSelect: Pn,
			busy: V
		});
	}
	function Ln() {
		let e = ue.filter((e) => e.actions?.includes("delete")), t = e.filter((e) => yt.includes(e.id)), n = ne.map((e) => ({
			status: e,
			count: ue.filter((t) => t.status === e).length
		}));
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "Discussion Feed",
			description: "Find discussions, track active work and keep cross-team actions moving.",
			actions: $t.length > 0 ? (0, r.createElement)(u, {
				variant: "primary",
				onClick: () => _n("new")
			}, (0, r.createElement)(l, {
				name: "plus",
				size: 16
			}), "New thread") : null
		}), (0, r.createElement)("nav", {
			className: "ic-ui-section-nav",
			"aria-label": "Discussion feed views"
		}, (0, r.createElement)("div", { className: "ic-ui-section-nav__list" }, Ot.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: Ve === e ? "secondary" : "ghost",
			className: "ic-ui-section-nav__item",
			"aria-current": Ve === e ? "page" : void 0,
			onClick: () => yn(e)
		}, e)))), (0, r.createElement)("div", { className: "ic-metric-row" }, n.map((e) => (0, r.createElement)(u, {
			key: e.status,
			variant: Ue.status === e.status ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => {
				if (on()) return;
				let t = {
					...Ue,
					status: Ue.status === e.status ? "" : e.status
				};
				L(t), gn(() => sn(t));
			}
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e.status), (0, r.createElement)("strong", { className: "ic-metric-card__value" }, e.count)))), (0, r.createElement)(h, {
			title: "Find a discussion",
			description: "Search by reference, title, description, replies or resolution."
		}, (0, r.createElement)(Ht, {
			key: Ve + ":" + JSON.stringify(Ue),
			kind: "filter",
			onSubmit: (e) => wn("filter", e),
			error: mt.filter,
			busy: V,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(zt, {
			name: "query",
			label: "Search",
			value: Ue.query || "",
			placeholder: "Search discussions…"
		}), (0, r.createElement)(G, {
			name: "departmentId",
			label: "Department",
			options: Xt,
			value: Ue.departmentId || "",
			emptyLabel: "All departments"
		}), (0, r.createElement)(G, {
			name: "type",
			label: "Type",
			options: ee,
			value: Ue.type || "",
			emptyLabel: "All types"
		}), (0, r.createElement)(G, {
			name: "priority",
			label: "Priority",
			options: te,
			value: Ue.priority || "",
			emptyLabel: "All priorities"
		}), (0, r.createElement)(G, {
			name: "status",
			label: "Status",
			options: ne,
			value: Ue.status || "",
			emptyLabel: "All statuses"
		}), (0, r.createElement)(G, {
			name: "ownerId",
			label: "Owner",
			options: Zt,
			value: Ue.ownerId || "",
			emptyLabel: "All owners"
		}), (0, r.createElement)(zt, {
			name: "start",
			label: "From",
			value: Ue.start || "",
			type: "date"
		}), (0, r.createElement)(zt, {
			name: "end",
			label: "To",
			value: Ue.end || "",
			type: "date"
		}), (0, r.createElement)(G, {
			name: "sort",
			label: "Sort",
			options: jt,
			value: Ue.sort || "latest"
		})))), e.length > 0 ? (0, r.createElement)("div", { className: "ic-inline-actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			disabled: V,
			onClick: () => {
				vt(!_t), bt([]);
			}
		}, _t ? "Cancel selection" : "Select threads"), _t ? (0, r.createElement)(u, {
			variant: "secondary",
			disabled: V,
			onClick: () => bt(e.slice(0, 50).map((e) => e.id))
		}, "Select visible (up to 50)") : null, _t ? (0, r.createElement)(u, {
			variant: "danger",
			disabled: V || !t.length,
			onClick: () => Nn("delete-batch", t)
		}, (0, r.createElement)(l, {
			name: "trash-2",
			size: 16
		}), "Delete selected (" + t.length + ")") : null) : null, In(), Ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			variant: "secondary",
			onClick: kn,
			disabled: V
		}, (0, r.createElement)(l, {
			name: "chevron-right",
			size: 16
		}), "Load more")) : null);
	}
	function Rn() {
		return en ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Create a persistent discussion in an available native workspace."
		}), (0, r.createElement)(h, { title: "Discussion details" }, (0, r.createElement)(Ht, {
			kind: "create",
			onSubmit: (e) => wn("create", e),
			error: mt.create,
			busy: V,
			submitLabel: "Publish thread",
			submitIcon: "send"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(G, {
			name: "type",
			label: "Type",
			options: ee,
			value: "Topic"
		}), (0, r.createElement)(G, {
			name: "departmentId",
			label: "Owning workspace",
			options: $t,
			value: en,
			onChange: (e) => {
				Qe(e.target.value), z(""), tt("");
			}
		}), (0, r.createElement)(G, {
			name: "priority",
			label: "Priority",
			options: te,
			value: "Normal"
		}), (0, r.createElement)(G, {
			name: "ownerId",
			label: "Owner (optional)",
			options: rn(en),
			value: $e,
			emptyLabel: "Unassigned",
			onChange: (e) => z(e.target.value)
		}), (0, r.createElement)(zt, {
			name: "targetDate",
			label: "Target date",
			type: "date"
		})), (0, r.createElement)(zt, {
			name: "title",
			label: "Title",
			required: !0
		}), (0, r.createElement)(Bt, {
			name: "body",
			label: "Description"
		}), (0, r.createElement)(Vt, null, (0, r.createElement)(zt, {
			name: "tags",
			label: "Tags (comma separated)"
		}), (0, r.createElement)(zt, {
			name: "nextAction",
			label: "Next action"
		}), (0, r.createElement)(G, {
			name: "mentions",
			label: "Mention participant",
			options: an(en),
			value: et,
			emptyLabel: "No mention",
			onChange: (e) => tt(e.target.value)
		}), (0, r.createElement)(zt, {
			name: "relatedThreadId",
			label: "Related thread ID (optional)"
		})), (0, r.createElement)("p", { className: "ic-audience-note" }, en === "HR" ? "Restricted HR workspace" : "Visible to APSGroup members")))) : (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / DISCUSSIONS",
			title: "New Thread",
			description: "Start a discussion in an available workspace."
		}), (0, r.createElement)(v, {
			title: "No posting workspace available",
			description: "This account does not have a native posting workspace in the current directory projection."
		}));
	}
	function zn() {
		if (ct || !F) return (0, r.createElement)(y, { label: "Loading discussion details…" });
		let e = F.thread, t = new Set(F.actions || []), n = (e) => t.has(e), i = F.personalState || {}, a = e.status === "Closed", o = F.replies.filter((e) => !e.hidden), s = Xt.filter((t) => t.id !== e.department_id && t.id === "HR" == (e.department_id === "HR")), c = F.resolutions.at(-1), d = (t) => F.canReassign ? (0, r.createElement)(G, {
			id: "ic-native-" + t + "-ownerId",
			name: "ownerId",
			label: "Owner",
			options: rn(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Unassigned"
		}) : null;
		return (0, r.createElement)("div", {
			className: "ic-page-stack",
			key: e.id + ":" + e.version
		}, (0, r.createElement)("div", { className: "ic-detail-back" }, (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => _n("feed")
		}, (0, r.createElement)(l, {
			name: "arrow-left",
			size: 16
		}), "Back to discussion feed")), (0, r.createElement)(g, {
			eyebrow: e.reference + " / " + nn(e.department_id),
			title: e.title,
			description: "Review the original post, replies and recorded workflow activity.",
			actions: (0, r.createElement)("div", { className: "ic-inline-actions" }, n("rename") ? (0, r.createElement)(u, {
				variant: "secondary",
				disabled: V,
				onClick: () => Nn("rename", [e])
			}, (0, r.createElement)(l, {
				name: "pencil",
				size: 15
			}), "Rename") : null, n("delete") ? (0, r.createElement)(u, {
				variant: "danger",
				disabled: V,
				onClick: () => Nn("delete", [e])
			}, (0, r.createElement)(l, {
				name: "trash-2",
				size: 15
			}), "Delete") : null, F.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => gn(() => mn(i.isFollowing ? "unfollow" : "follow", {}, e)),
				disabled: V
			}, (0, r.createElement)(l, {
				name: "bookmark",
				size: 15
			}), i.isFollowing ? "Following" : "Follow") : null, F.personalState ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => gn(() => mn(i.isUnread ? "mark-read" : "mark-unread", {}, e)),
				disabled: V
			}, (0, r.createElement)(l, {
				name: i.isUnread ? "mail-check" : "mail",
				size: 15
			}), i.isUnread ? "Mark read" : "Mark unread") : null, n("pin") ? (0, r.createElement)(u, {
				variant: "secondary",
				onClick: () => gn(() => mn("pin", {})),
				disabled: V
			}, (0, r.createElement)(l, {
				name: "pin",
				size: 15
			}), e.pinned ? "Unpin thread" : "Pin thread") : null)
		}), (0, r.createElement)("div", { className: "ic-detail-meta" }, (0, r.createElement)(m, { status: e.status }), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Author: " + It(e.author_id, e.author_snapshot, Zt)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Owner: " + It(e.owner_id, null, Zt)), (0, r.createElement)("span", { className: "ic-detail-meta__item" }, "Due: " + (e.target_date || "—"))), (0, r.createElement)("p", { className: "ic-thread-detail-summary" }, e.reference + " · " + nn(e.department_id) + " · " + e.thread_type + " · " + e.priority + " · " + e.status), a ? (0, r.createElement)("p", { className: "ic-audience-note" }, "This thread is closed and read-only.") : null, (0, r.createElement)("div", { className: "ic-detail-layout" }, (0, r.createElement)("div", { className: "ic-detail-main" }, (0, r.createElement)(h, { title: "Thread overview" }, (0, r.createElement)("div", { className: "ic-thread-overview-grid" }, (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Created"), (0, r.createElement)("strong", null, Ft(e.created_at))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Last activity"), (0, r.createElement)("strong", null, Ft(e.last_activity))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Assigned owner"), (0, r.createElement)("strong", null, It(e.owner_id, null, Zt))), (0, r.createElement)("div", { className: "ic-thread-overview-item" }, (0, r.createElement)("span", null, "Target date"), (0, r.createElement)("strong", null, e.target_date || "Not set"))), (0, r.createElement)("div", { className: "ic-thread-current-description" }, (0, r.createElement)("strong", null, "Current description"), (0, r.createElement)(W, { value: e.body })), e.related_thread_id ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => En(e.related_thread_id)
		}, "Open related thread") : null, e.next_action ? (0, r.createElement)("p", { className: "ic-next-action" }, (0, r.createElement)(l, {
			name: "flag",
			size: 15
		}), "Next action: " + e.next_action) : null, e.waiting_on ? (0, r.createElement)("p", { className: "ic-audience-note" }, "Waiting on " + e.waiting_on + " for " + e.waiting_for + " · Since " + Pt(e.waiting_since)) : null, F.revisionCount ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Edited · " + F.revisionCount + " prior revision(s)") : null), F.attachments?.length || n("attach") ? (0, r.createElement)(wt, {
			threadId: e.id,
			attachments: F.attachments || [],
			canUpload: !!p && n("attach") && !a,
			service: p,
			onUpload: (t, n) => hn(t, n, e)
		}) : null, c ? (0, r.createElement)(h, { title: "Latest resolution" }, (0, r.createElement)(m, { status: c.outcome }), (0, r.createElement)("p", null, c.summary), c.duplicateThreadId ? (0, r.createElement)(u, {
			variant: "ghost",
			onClick: () => En(c.duplicateThreadId)
		}, "Open canonical discussion") : null) : null, (0, r.createElement)(qt, {
			detail: F,
			people: Zt
		}), (0, r.createElement)(h, {
			title: "Resolution history",
			description: "Recorded outcomes for this discussion."
		}, F.resolutions.length ? F.resolutions.map((e) => (0, r.createElement)("article", {
			key: e.version,
			className: "ic-resolution-entry",
			tabIndex: -1,
			"data-native-target": String(e.version)
		}, (0, r.createElement)("strong", null, e.outcome + " · " + Ft(e.closedAt)), (0, r.createElement)("p", null, e.summary), e.credited ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Credited: " + e.credited.name) : null)) : (0, r.createElement)(v, {
			title: "No resolution recorded",
			description: "A resolution will appear here when the thread is closed."
		}))), (0, r.createElement)("aside", { className: "ic-detail-aside" }, (0, r.createElement)(h, { title: "Discussion" }, (0, r.createElement)("p", { className: "ic-muted-copy" }, o.length + " visible replies"), o.length ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Replies are shown in the activity timeline.") : (0, r.createElement)(v, {
			title: "No replies yet",
			description: "Replies will appear here after they are posted."
		})), n("reply") && !a ? (0, r.createElement)(h, { title: "Post a reply" }, (0, r.createElement)(Ht, {
			kind: "reply",
			onSubmit: (e) => wn("reply", e),
			error: mt.reply,
			busy: V,
			submitLabel: "Post reply",
			submitIcon: "send"
		}, (0, r.createElement)(Bt, {
			id: "ic-native-reply-body",
			name: "body",
			label: "Reply"
		}), (0, r.createElement)(G, {
			name: "quotedReplyId",
			label: "Quote reply",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "No quote"
		}), (0, r.createElement)(G, {
			name: "mentions",
			label: "Mention participant",
			options: an(e.department_id),
			emptyLabel: "No mention"
		}))) : null, n("edit") ? (0, r.createElement)(h, { title: "Edit description" }, (0, r.createElement)(Ht, {
			kind: "edit",
			onSubmit: (e) => wn("edit", e),
			error: mt.edit,
			busy: V,
			submitLabel: "Save revision"
		}, (0, r.createElement)(Bt, {
			id: "ic-native-edit-body",
			name: "body",
			label: "Description",
			value: e.body
		}))) : null, n("hide-reply") && o.length ? (0, r.createElement)(h, { title: "Moderate reply" }, (0, r.createElement)(Ht, {
			kind: "hide-reply",
			onSubmit: (e) => wn("hide-reply", e),
			error: mt["hide-reply"],
			busy: V,
			submitLabel: "Hide reply"
		}, (0, r.createElement)(G, {
			name: "replyId",
			label: "Reply to moderate",
			options: o.map((e) => ({
				id: e.id,
				name: String(e.body || "").slice(0, 80)
			})),
			emptyLabel: "Choose reply",
			required: !0
		}), (0, r.createElement)(Bt, {
			name: "reason",
			label: "Moderation reason"
		}))) : null, n("update") ? (0, r.createElement)(h, { title: "Update workflow" }, (0, r.createElement)(Ht, {
			kind: "update",
			onSubmit: (e) => wn("update", e),
			error: mt.update,
			busy: V,
			submitLabel: "Save progress"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(G, {
			id: "ic-native-update-status",
			name: "status",
			label: "Status",
			options: ne.slice(0, 3),
			value: e.status
		}), (0, r.createElement)(G, {
			id: "ic-native-update-priority",
			name: "priority",
			label: "Priority",
			options: te,
			value: e.priority
		}), d("update"), (0, r.createElement)(zt, {
			id: "ic-native-update-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}), (0, r.createElement)(zt, {
			name: "nextAction",
			label: "Next action",
			value: e.next_action || ""
		}), (0, r.createElement)(zt, {
			name: "waitingOn",
			label: "Waiting on",
			value: e.waiting_on || ""
		}), (0, r.createElement)(zt, {
			name: "waitingFor",
			label: "Input needed",
			value: e.waiting_for || ""
		})))) : null, n("transfer") ? (0, r.createElement)(h, { title: "Transfer workspace" }, (0, r.createElement)(Ht, {
			kind: "transfer",
			onSubmit: (e) => wn("transfer", e),
			error: mt.transfer,
			busy: V,
			submitLabel: "Transfer thread",
			submitIcon: "arrow-left-right"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(G, {
			id: "ic-native-transfer-departmentId",
			name: "departmentId",
			label: "Destination workspace",
			options: s,
			value: tn,
			emptyLabel: "Choose destination",
			onChange: (e) => {
				rt(e.target.value), at("");
			},
			required: !0
		}), (0, r.createElement)(G, {
			id: "ic-native-transfer-ownerId",
			name: "ownerId",
			label: "Destination owner",
			options: rn(tn),
			value: it,
			emptyLabel: "Destination triage queue",
			onChange: (e) => at(e.target.value)
		})))) : null, n("request-close") ? (0, r.createElement)(h, { title: "Request closure" }, (0, r.createElement)(Ht, {
			kind: "request-close",
			onSubmit: (e) => wn("request-close", e),
			error: mt["request-close"],
			busy: V,
			submitLabel: "Request closure"
		}, (0, r.createElement)(G, {
			id: "ic-native-request-close-outcome",
			name: "outcome",
			label: "Proposed outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(Bt, {
			id: "ic-native-request-close-summary",
			name: "summary",
			label: "Proposed resolution"
		}))) : null, n("close") ? (0, r.createElement)(h, { title: "Close discussion" }, (0, r.createElement)(Ht, {
			kind: "close",
			onSubmit: (e) => wn("close", e),
			error: mt.close,
			busy: V,
			submitLabel: "Close thread"
		}, (0, r.createElement)(G, {
			id: "ic-native-close-outcome",
			name: "outcome",
			label: "Closing outcome",
			options: S,
			emptyLabel: "Choose outcome",
			required: !0
		}), (0, r.createElement)(Bt, {
			id: "ic-native-close-summary",
			name: "summary",
			label: "Resolution summary"
		}), (0, r.createElement)(zt, {
			name: "duplicateThreadId",
			label: "Canonical duplicate thread ID"
		}), (0, r.createElement)(G, {
			name: "creditedId",
			label: "Credited employee",
			options: an(e.department_id),
			value: e.owner_id || "",
			emptyLabel: "Choose employee"
		}), (0, r.createElement)(zt, {
			name: "overrideReason",
			label: "Attribution override reason"
		}))) : null, n("request-reopen") ? (0, r.createElement)(h, { title: "Request reopening" }, (0, r.createElement)(Ht, {
			kind: "request-reopen",
			onSubmit: (e) => wn("request-reopen", e),
			error: mt["request-reopen"],
			busy: V,
			submitLabel: "Request reopening"
		}, (0, r.createElement)(Bt, {
			id: "ic-native-request-reopen-reason",
			name: "reason",
			label: "Reason for requesting reopening"
		}))) : null, n("reopen") ? (0, r.createElement)(h, { title: "Reopen discussion" }, (0, r.createElement)(Ht, {
			kind: "reopen",
			onSubmit: (e) => wn("reopen", e),
			error: mt.reopen,
			busy: V,
			submitLabel: "Reopen thread",
			submitIcon: "rotate-ccw"
		}, (0, r.createElement)(Bt, {
			id: "ic-native-reopen-reason",
			name: "reason",
			label: "Reopening reason"
		}), d("reopen"), (0, r.createElement)(zt, {
			id: "ic-native-reopen-targetDate",
			name: "targetDate",
			label: "Target date",
			type: "date",
			value: e.target_date || ""
		}))) : null)));
	}
	function Bn() {
		return Ee ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / OPERATIONS",
			title: "Daily Toolbox",
			description: "Live workload counts from the native discussion repository. Scheduled snapshots are not available."
		}), (0, r.createElement)(h, {
			title: "Workload scope",
			description: "Filter live counts and the selected status queue."
		}, (0, r.createElement)(Ht, {
			kind: "toolbox",
			onSubmit: jn,
			error: mt.toolbox,
			busy: V,
			submitLabel: "Apply scope",
			submitIcon: "activity"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(G, {
			name: "departmentId",
			label: "Workspace",
			options: Xt.filter((e) => e.id !== "HR"),
			value: qe.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(G, {
			name: "ownerId",
			label: "Owner",
			options: Zt,
			value: qe.ownerId || "",
			emptyLabel: "All owners"
		})))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ne.map((e) => (0, r.createElement)(u, {
			key: e,
			variant: Ge === e ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => xn(e),
			disabled: V
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, e), " · ", (0, r.createElement)("strong", { className: "ic-metric-card__value" }, Ee.counts?.[e] ?? 0)))), (0, r.createElement)("div", { className: "ic-metric-row" }, [
			["High priority", Ee.highPriority ?? 0],
			["Due / overdue", Ee.dueOrOverdue ?? 0],
			["Unassigned", Ee.unassigned ?? 0]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)("strong", { className: "ic-metric-card__value" }, t)))), (0, r.createElement)(h, { title: Ge + " queue" }, In(), Ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: kn,
			disabled: V
		}, "Load more")) : null)) : (0, r.createElement)(y, { label: "Loading Daily Toolbox…" });
	}
	function Vn(e) {
		return e.length ? (0, r.createElement)("div", { className: "ic-toolbox-list" }, e.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-toolbox-row"
		}, (0, r.createElement)("div", { className: "ic-toolbox-row__main" }, (0, r.createElement)("div", { className: "ic-toolbox-row__eyebrow" }, (0, r.createElement)("span", { className: "ic-thread-reference" }, e.reference), (0, r.createElement)(m, { status: e.status }), (0, r.createElement)(d, { tone: e.priority === "High" ? "warning" : "neutral" }, e.priority + " priority")), (0, r.createElement)("h3", { className: "ic-toolbox-row__title" }, e.title), (0, r.createElement)("div", { className: "ic-toolbox-row__meta" }, (0, r.createElement)("span", null, e.departmentName), (0, r.createElement)("span", null, "Owner: " + (e.ownerName || "Unassigned")), (0, r.createElement)("span", null, "Due: " + Pt(e.targetDate)), (0, r.createElement)("span", null, "Updated: " + Ft(e.lastActivity))), e.nextAction ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Next action: "), e.nextAction) : null, e.status === "Waiting for Input" ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Waiting on: "), e.waitingOn || "Not specified", " · ", (0, r.createElement)("strong", null, "Input needed: "), e.waitingFor || "Not specified", " · ", e.waitingDays ?? 0, " day(s)") : null, e.status === "Closed" ? (0, r.createElement)("p", { className: "ic-toolbox-row__detail" }, (0, r.createElement)("strong", null, "Resolution: "), e.resolutionSummary || e.outcome || "No summary recorded") : null), (0, r.createElement)("div", { className: "ic-toolbox-row__actions" }, e.recentlyClosed ? (0, r.createElement)(d, { tone: "success" }, "Recently closed") : null, (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => En(e.id),
			disabled: V
		}, (0, r.createElement)(l, {
			name: "external-link",
			size: 15
		}), "Open current thread"))))) : (0, r.createElement)(v, {
			title: "No discussions in this queue",
			description: "There are no matching threads in the selected workspace and owner scope."
		});
	}
	function Hn() {
		if (Pe) return Bn();
		if (!Oe) return (0, r.createElement)(y, { label: "Loading Daily Toolbox briefing…" });
		let e = Oe, t = e.schedule, n = e.mode === "live", i = !!(e.briefingDate && e.asOf), a = Ae === "hr" ? "HR & Administration" : "All Group Workspaces", o = Ae === "hr" ? a : qe.departmentId ? nn(qe.departmentId) : a, s = e.rows.filter((e) => e.status === Ge), c = Ae === "hr" ? Zt.filter((e) => ["HR", "IT"].includes(e.departmentId)) : Zt, d;
		return d = n ? "Live workload as of " + Ft(e.liveAsOf) + ". Changes are reflected immediately." : e.mode === "fallback" ? "Today's scheduled briefing is pending. Showing the last successful snapshot from " + Pt(e.briefingDate) + ", captured " + Ft(e.asOf) + "." : "Stable snapshot captured " + Ft(e.asOf) + ". Thread links open the latest discussion state.", (0, r.createElement)("div", { className: "ic-page-stack" + (Ie ? " ic-toolbox-page--presentation" : "") }, (0, r.createElement)(g, {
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
		}, (0, r.createElement)("div", { className: "ic-toolbox-status" }, (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing scope"), (0, r.createElement)("strong", null, o)), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Briefing date"), (0, r.createElement)("strong", null, e.briefingDate ? Pt(e.briefingDate) : "Not published")), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Status as of"), (0, r.createElement)("strong", null, Ft(n ? e.liveAsOf : e.asOf))), (0, r.createElement)("div", null, (0, r.createElement)("span", { className: "ic-toolbox-status__label" }, "Schedule"), (0, r.createElement)("strong", null, t.scheduleTime + " · Asia/Manila"))), e.lastError && t.canConfigure ? (0, r.createElement)("div", {
			className: "ic-toolbox-alert",
			role: "alert"
		}, (0, r.createElement)(l, {
			name: "alert-circle",
			size: 18
		}), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "Scheduled briefing needs attention"), (0, r.createElement)("p", null, e.lastError), (0, r.createElement)("span", null, "Last attempt: " + Ft(e.lastAttemptAt) + ". The scheduler retries automatically."))) : null, n && i ? (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => Sn(!1),
			disabled: V
		}, (0, r.createElement)(l, {
			name: "calendar-check",
			size: 15
		}), "Return to saved briefing") : n ? null : (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: () => Sn(!0),
			disabled: V
		}, (0, r.createElement)(l, {
			name: "activity",
			size: 15
		}), "Open live view")), (0, r.createElement)(h, {
			title: "Workload scope",
			description: "The group briefing excludes the restricted HR workspace. HR scope must be selected explicitly."
		}, (0, r.createElement)(Ht, {
			kind: "toolbox",
			onSubmit: jn,
			error: mt.toolbox,
			busy: V,
			submitLabel: "Apply scope",
			submitIcon: "sliders-horizontal"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(G, {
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
		}), Ae === "group" ? (0, r.createElement)(G, {
			name: "departmentId",
			label: "Workspace",
			options: Xt.filter((e) => !["HR", "OJT_PENDING"].includes(e.id)),
			value: qe.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}) : (0, r.createElement)("div", { className: "ic-toolbox-scope-label" }, (0, r.createElement)("span", { className: "ic-ui-field__label" }, "Workspace"), (0, r.createElement)("strong", null, "HR & Administration"), (0, r.createElement)("span", null, "Restricted HR briefing")), (0, r.createElement)(G, {
			name: "ownerId",
			label: "Owner",
			options: c,
			value: qe.ownerId || "",
			emptyLabel: "All owners"
		})))), t.canConfigure ? (0, r.createElement)(h, {
			title: "Morning briefing schedule",
			description: "IT can adjust the start time and workdays. The default is 7:00 a.m. Philippines time, Monday to Friday."
		}, (0, r.createElement)(Ht, {
			kind: "toolbox-settings",
			onSubmit: Cn,
			error: mt["toolbox-settings"],
			busy: V,
			submitLabel: "Save schedule",
			submitIcon: "calendar-clock"
		}, (0, r.createElement)(zt, {
			name: "scheduleTime",
			label: "Start time (Philippines time)",
			type: "time",
			value: t.scheduleTime,
			required: !0
		}), (0, r.createElement)("fieldset", { className: "ic-toolbox-workdays" }, (0, r.createElement)("legend", null, "Workdays"), kt.map((e) => (0, r.createElement)("label", {
			key: e.id,
			className: "ic-check-field"
		}, (0, r.createElement)("input", {
			type: "checkbox",
			name: "workday" + e.id,
			value: String(e.id),
			defaultChecked: t.workdays.includes(e.id)
		}), e.label))))) : null, (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, ne.map((t) => (0, r.createElement)(u, {
			key: t,
			variant: Ge === t ? "primary" : "secondary",
			className: "ic-metric-card",
			onClick: () => xn(t),
			disabled: V
		}, (0, r.createElement)("span", { className: "ic-metric-card__label" }, t), " · ", (0, r.createElement)("strong", { className: "ic-metric-card__value" }, e.counts[t] ?? 0)))), (0, r.createElement)("div", { className: "ic-metric-row ic-metric-row--four" }, [
			["High priority", e.highPriority],
			["Due / overdue", e.dueOrOverdue],
			["Unassigned", e.unassigned],
			["Waiting for input", e.waitingForInput]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)("strong", { className: "ic-metric-card__value" }, t ?? 0)))), (0, r.createElement)(h, {
			title: Ge + " queue",
			description: At[Ge]
		}, Vn(s)));
	}
	function Un() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / WORKSPACES",
			title: "Department Workspaces",
			description: "Browse real native discussions in the departments available to the signed CRM account."
		}), (0, r.createElement)("div", { className: "ic-department-grid" }, Xt.map((e) => (0, r.createElement)(u, {
			key: e.id,
			variant: We === e.id ? "primary" : "secondary",
			className: "ic-department-tile",
			onClick: () => bn(e.id),
			disabled: V
		}, (0, r.createElement)(l, {
			name: "building",
			size: 17
		}), (0, r.createElement)("span", null, e.name), (0, r.createElement)(d, { tone: e.canPost ? "success" : "neutral" }, e.canPost ? "Can post" : "Read")))), We ? (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)("div", { className: "ic-list-heading" }, (0, r.createElement)("h2", null, nn(We)), $t.some((e) => e.id === We) ? (0, r.createElement)(u, {
			variant: "primary",
			onClick: () => _n("new", We)
		}, (0, r.createElement)(l, {
			name: "plus",
			size: 15
		}), "New thread in this department") : null), ...[
			["Pinned threads", ue.filter((e) => e.pinned)],
			["Active threads", ue.filter((e) => !e.pinned && e.status !== "Closed")],
			["Closed threads", ue.filter((e) => !e.pinned && e.status === "Closed")]
		].map(([e, t]) => (0, r.createElement)(h, {
			key: e,
			title: e
		}, (0, r.createElement)(Ut, {
			items: t,
			people: Zt,
			departments: Xt,
			onOpen: En
		}))), Ce ? (0, r.createElement)("div", { className: "ic-form__actions" }, (0, r.createElement)(u, {
			onClick: kn,
			disabled: V
		}, "Load more")) : null) : (0, r.createElement)(v, {
			title: "Select a department",
			description: "Choose a department to view its pinned, active and closed discussions."
		}));
	}
	function Wn(e, t) {
		return (0, r.createElement)("div", { className: "ic-table-wrap" }, (0, r.createElement)("table", { className: "ic-data-table" }, (0, r.createElement)("thead", null, (0, r.createElement)("tr", null, e.map((e) => (0, r.createElement)("th", { key: e }, e)))), (0, r.createElement)("tbody", null, t.length ? t.map((e, t) => (0, r.createElement)("tr", { key: t }, e.map((e, t) => (0, r.createElement)("td", { key: t }, e ?? "—")))) : (0, r.createElement)("tr", null, (0, r.createElement)("td", { colSpan: e.length }, "No activity in this reporting range.")))));
	}
	function Gn() {
		return (0, r.createElement)("div", { className: "ic-page-stack" }, (0, r.createElement)(g, {
			eyebrow: "INTRACOM / INBOX",
			title: "Notification Inbox",
			description: "Mentions, assignments, replies and discussion lifecycle updates."
		}), (0, r.createElement)(h, {
			title: "Your notifications",
			description: ge + " unread notification(s). Opening an item takes you to its exact discussion activity."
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
			variant: me === e.id ? "primary" : "secondary",
			"aria-current": me === e.id ? "page" : void 0,
			onClick: () => {
				me !== e.id && gn(() => dn(e.id));
			},
			disabled: V
		}, e.label)))), ve ? (0, r.createElement)(y, { label: "Loading notifications…" }) : fe.length ? (0, r.createElement)("div", { className: "ic-notification-list" }, fe.map((e) => (0, r.createElement)("article", {
			key: e.id,
			className: "ic-notification" + (e.isUnread ? " ic-notification--unread" : ""),
			"data-notification-id": e.id,
			"data-unread": e.isUnread ? "true" : "false"
		}, (0, r.createElement)("div", { className: "ic-notification__main" }, (0, r.createElement)("div", { className: "ic-notification__meta" }, (0, r.createElement)(d, { tone: e.isUnread ? "info" : "neutral" }, e.kind), e.isUnread ? (0, r.createElement)(d, { tone: "warning" }, "Unread") : null), (0, r.createElement)("p", { className: "ic-notification__title" }, Gt(e)), (0, r.createElement)("p", { className: "ic-notification__copy" }, e.threadReference + " · " + e.threadTitle), (0, r.createElement)("p", { className: "ic-notification__copy" }, It(e.actorId, e.actor, Zt) + " · " + (Mt[e.eventKind] || String(e.eventKind).replaceAll("-", " "))), (0, r.createElement)("time", {
			className: "ic-notification__time",
			dateTime: e.createdAt
		}, Ft(e.createdAt))), (0, r.createElement)("div", { className: "ic-notification__actions" }, (0, r.createElement)(u, {
			variant: "primary",
			size: "small",
			onClick: () => On(e),
			disabled: V
		}, "Open discussion"), (0, r.createElement)(u, {
			variant: "ghost",
			size: "small",
			onClick: () => Dn(e, e.isUnread),
			disabled: V
		}, e.isUnread ? "Mark read" : "Mark unread"))))) : (0, r.createElement)(v, {
			title: "No notifications",
			description: "New mentions, assignments, replies and lifecycle updates will appear here."
		}), fe.length ? (0, r.createElement)("p", { className: "ic-muted-copy" }, "Showing " + fe.length + " of " + P + " notification(s).") : null, M ? (0, r.createElement)("div", { className: "ic-notification__more" }, (0, r.createElement)(u, {
			variant: "secondary",
			size: "small",
			onClick: An,
			disabled: V || j
		}, j ? "Loading more…" : "Load more")) : null));
	}
	function Kn() {
		if (!ce?.canReport) return (0, r.createElement)(v, {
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
		}), (0, r.createElement)(h, { title: "Reporting filters" }, (0, r.createElement)(Ht, {
			kind: "report",
			onSubmit: Mn,
			error: mt.report,
			busy: V,
			submitLabel: "Apply filters",
			submitIcon: "activity"
		}, (0, r.createElement)(Vt, null, (0, r.createElement)(zt, {
			name: "start",
			label: "Start",
			value: Ye.start,
			type: "date",
			required: !0
		}), (0, r.createElement)(zt, {
			name: "end",
			label: "End",
			value: Ye.end,
			type: "date",
			required: !0
		}), (0, r.createElement)(G, {
			name: "departmentId",
			label: "Workspace",
			options: Xt.filter((e) => e.id !== "HR"),
			value: Ye.departmentId || "",
			emptyLabel: "All Group Workspaces"
		}), (0, r.createElement)(G, {
			name: "company",
			label: "Company",
			options: [...new Set(Zt.map((e) => e.company).filter(Boolean))],
			value: Ye.company || "",
			emptyLabel: "All companies"
		})))), (0, r.createElement)("p", { className: "ic-report-summary" }, (Re.contributors ?? 0) + " distinct contributors · Refreshed " + Ft(Re.refreshedAt)), (0, r.createElement)(h, { title: "Weekly activity" }, Wn([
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
		}, Wn([
			"Employee",
			"Threads",
			"Replies",
			"Total"
		], [...e].sort((e, t) => t[n] - e[n] || e.name.localeCompare(t.name) || String(e.author_id || "").localeCompare(String(t.author_id || ""))).map((e) => [
			e.name,
			e.threads,
			e.replies,
			e.total
		])))), (0, r.createElement)(h, { title: "Participation by Department" }, Wn([
			"Department",
			"Threads",
			"Replies",
			"Contributors"
		], (Re.departments || []).map((e) => [
			nn(e.department_id),
			e.threads,
			e.replies,
			e.contributors
		]))));
	}
	function qn() {
		return I === "feed" ? Ln() : I === "notifications" ? Gn() : I === "toolbox" ? Hn() : I === "departments" ? Un() : I === "new" ? Rn() : I === "detail" ? zn() : I === "reports" ? Kn() : (0, r.createElement)(v, { title: "Page unavailable" });
	}
	let Jn = Dt.filter((e) => (e.id !== "reports" || ce?.canReport) && (e.id !== "new" || $t.length > 0));
	if ((0, r.useEffect)(() => {
		if (!o || !K()) return;
		if (!ce) {
			!ot && ft && s?.({ unavailable: !0 });
			return;
		}
		let e = Jn.filter((e) => e.id !== "new"), t = (t) => e.some((e) => e.id === t) ? t === I ? !0 : [...E.current?.querySelectorAll("form textarea, form input[name=\"title\"], form input[type=\"file\"]") || []].some((e) => e.type === "file" ? e.files?.length : e.value.trim()) || gt || ct ? (H("Finish or cancel the open form or thread action before switching sections."), !1) : _n(t, "", !0) : !1;
		o.select = t;
		let n = o.pending;
		return o.pending = null, n && I !== "detail" && n !== I && t(n) || s?.({
			selected: e.some((e) => e.id === I) ? I : null,
			sections: e.map(({ id: e, label: t }) => ({
				id: e,
				label: t
			})),
			unread: ge
		}), () => {
			o.select === t && (o.select = null);
		};
	}), ot && !ce) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(y, { label: "Loading native INTRACOM data…" }));
	if (ft) return (0, r.createElement)("section", {
		className: "intracom ic-portal",
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native"
	}, (0, r.createElement)(b, {
		title: "Native INTRACOM could not load",
		description: ft,
		onRetry: () => ae((e) => e + 1),
		retryLabel: "Retry INTRACOM"
	}));
	let Yn = I === "detail" ? { label: "Thread detail" } : Dt.find((e) => e.id === I) || Dt[0];
	return (0, r.createElement)("section", {
		ref: E,
		className: "intracom ic-portal" + (I === "toolbox" && Ie ? " ic-portal--toolbox-presentation" : ""),
		"aria-label": "INTRACOM Portal",
		"data-ic-renderer": "react-native",
		"aria-busy": V ? "true" : "false"
	}, (0, r.createElement)("aside", {
		className: "ic-portal__sidebar",
		"aria-label": "INTRACOM navigation"
	}, (0, r.createElement)("div", { className: "ic-portal__brand" }, (0, r.createElement)("span", {
		className: "ic-portal__brand-mark",
		"aria-hidden": "true"
	}, "IC"), (0, r.createElement)("div", null, (0, r.createElement)("strong", null, "INTRACOM"), (0, r.createElement)("span", null, "Internal communications"))), (0, r.createElement)("nav", {
		className: "ic-portal__nav",
		"aria-label": "Portal sections"
	}, Jn.map((e) => (0, r.createElement)(u, {
		key: e.id,
		variant: I === e.id ? "secondary" : "ghost",
		className: "ic-portal__nav-item" + (I === e.id ? " is-active" : ""),
		"aria-current": I === e.id ? "page" : void 0,
		onClick: () => _n(e.id),
		disabled: V
	}, (0, r.createElement)("span", {
		className: "ic-portal__nav-icon",
		"aria-hidden": "true"
	}, (0, r.createElement)(l, {
		name: e.icon,
		size: 18
	})), (0, r.createElement)("span", { className: "ic-portal__nav-label" }, e.label), e.id === "notifications" && ge > 0 ? (0, r.createElement)("span", {
		className: "ic-portal__nav-count",
		"aria-label": ge + " unread notifications"
	}, ge > 99 ? "99+" : ge) : null))), (0, r.createElement)("div", { className: "ic-portal__sidebar-footer" }, (0, r.createElement)("span", null, Qt?.name || "Signed in employee"), (0, r.createElement)(d, { tone: "success" }, "Native CRM data"))), (0, r.createElement)("div", { className: "ic-portal__main" }, (0, r.createElement)("header", { className: "ic-portal__topbar" }, (0, r.createElement)("div", { className: "ic-portal__breadcrumb" }, (0, r.createElement)("span", null, "Work Management"), (0, r.createElement)(l, {
		name: "chevron-right",
		size: 14
	}), (0, r.createElement)("strong", null, Yn.label)), (0, r.createElement)("div", { className: "ic-portal__topbar-actions" }, (0, r.createElement)("span", { className: "ic-portal__actor" }, "Signed in as " + (Qt?.name || "employee")), (0, r.createElement)(u, {
		variant: "secondary",
		size: "small",
		onClick: Tn,
		disabled: V
	}, (0, r.createElement)(l, {
		name: "rotate-ccw",
		size: 15
	}), Jt(ut)), $t.length > 0 ? (0, r.createElement)(u, {
		variant: "primary",
		size: "small",
		onClick: () => _n("new"),
		disabled: V
	}, (0, r.createElement)(l, {
		name: "plus",
		size: 15
	}), "New thread") : null)), (0, r.createElement)("div", {
		className: "ic-portal__notice",
		role: "status",
		"aria-live": "polite"
	}, ut || "Native CRM data · Changes are saved to the CRM."), (0, r.createElement)("main", {
		className: "ic-portal__content",
		id: "ic-main-content"
	}, Fn(), qn()), (0, r.createElement)("footer", { className: "ic-portal__footer" }, "INTRACOM Portal · Native repository integration.")));
}
function Jt(e) {
	return e === "Native CRM data refreshed." ? "Refreshed" : "Refresh";
}
// frontend/apps/Intracom/ui/IntracomApp.js
var Yt = class extends r.Component {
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
function Xt({ mode: e, props: t = {}, onReady: n }) {
	let [i, a] = (0, r.useState)(0);
	(0, r.useEffect)(() => {
		e !== "native" && n?.();
	}, [e, n]);
	function o() {
		a((e) => e + 1);
	}
	let s;
	return s = e === "demo" ? (0, r.createElement)(Qe, { accountId: t.accountId || "" }) : e === "native" ? (0, r.createElement)(K, {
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
	}, (0, r.createElement)(Yt, {
		resetKey: i,
		onRetry: o,
		onReady: n
	}, s));
}
// node_modules/scheduler/cjs/scheduler.production.js
var Zt = /* @__PURE__ */ e(((e) => {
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
			if (n(c) !== null) m = !0, ee || (ee = !0, T());
			else {
				var t = n(l);
				t !== null && D(x, t.startTime - e);
			}
		}
	}
	var ee = !1, te = -1, ne = 5, S = -1;
	function C() {
		return g ? !0 : !(e.unstable_now() - S < ne);
	}
	function w() {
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
							for (b(t), d = n(c); d !== null && !(d.expirationTime > t && C());) {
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
								u !== null && D(x, u.startTime - t), i = !1;
							}
						}
						break a;
					} finally {
						d = null, f = a, p = !1;
					}
					i = void 0;
				}
			} finally {
				i ? T() : ee = !1;
			}
		}
	}
	var T;
	if (typeof y == "function") T = function() {
		y(w);
	};
	else if (typeof MessageChannel < "u") {
		var E = new MessageChannel(), re = E.port2;
		E.port1.onmessage = w, T = function() {
			re.postMessage(null);
		};
	} else T = function() {
		_(w, 0);
	};
	function D(t, n) {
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
		}, a > o ? (r.sortIndex = a, t(l, r), n(c) === null && r === n(l) && (h ? (v(te), te = -1) : h = !0, D(x, a - o))) : (r.sortIndex = s, t(c, r), m || p || (m = !0, ee || (ee = !0, T()))), r;
	}, e.unstable_shouldYield = C, e.unstable_wrapCallback = function(e) {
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
})), Qt = /* @__PURE__ */ e(((e, t) => {
	t.exports = Zt();
})), $t = /* @__PURE__ */ e(((e) => {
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
})), en = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = $t();
})), tn = /* @__PURE__ */ e(((e) => {
	var t = Qt(), r = n(), i = en();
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
	var S = Object.assign, C = Symbol.for("react.element"), w = Symbol.for("react.transitional.element"), T = Symbol.for("react.portal"), E = Symbol.for("react.fragment"), re = Symbol.for("react.strict_mode"), D = Symbol.for("react.profiler"), O = Symbol.for("react.consumer"), k = Symbol.for("react.context"), ie = Symbol.for("react.forward_ref"), ae = Symbol.for("react.suspense"), oe = Symbol.for("react.suspense_list"), se = Symbol.for("react.memo"), ce = Symbol.for("react.lazy"), le = Symbol.for("react.activity"), ue = Symbol.for("react.legacy_hidden"), de = Symbol.for("react.memo_cache_sentinel"), fe = Symbol.for("react.view_transition"), pe = Symbol.for("react.recoverable"), me = Symbol.iterator;
	function he(e) {
		return typeof e != "object" || !e ? null : (e = me && e[me] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var ge = Symbol.for("react.client.reference");
	function _e(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === ge ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case E: return "Fragment";
			case D: return "Profiler";
			case re: return "StrictMode";
			case ae: return "Suspense";
			case oe: return "SuspenseList";
			case le: return "Activity";
			case fe: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case T: return "Portal";
			case k: return e.displayName || "Context";
			case O: return (e._context.displayName || "Context") + ".Consumer";
			case ie:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case se: return t = e.displayName || null, t === null ? _e(e.type) || "Memo" : t;
			case ce:
				t = e._payload, e = e._init;
				try {
					return _e(e(t));
				} catch {}
		}
		return null;
	}
	var ve = Array.isArray, A = r.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, j = i.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, ye = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, be = [], xe = -1;
	function M(e) {
		return { current: e };
	}
	function N(e) {
		0 > xe || (e.current = be[xe], be[xe] = null, xe--);
	}
	function P(e, t) {
		xe++, be[xe] = e.current, e.current = t;
	}
	var Se = M(null), Ce = M(null), we = M(null), F = M(null);
	function Te(e, t) {
		switch (P(we, t), P(Ce, e), P(Se, null), t.nodeType) {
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
		N(Se), P(Se, e);
	}
	function Ee() {
		N(Se), N(Ce), N(we);
	}
	function De(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, P(F, e)), t = Se.current;
		var n = dp(t, e.type);
		t !== n && (P(Ce, e), P(Se, n));
	}
	function Oe(e) {
		Ce.current === e && (N(Se), N(Ce)), F.current === e && (N(F), sh._currentValue = ye);
	}
	var ke, Ae;
	function je(e) {
		if (ke === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			ke = t && t[1] || "", Ae = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + ke + e + Ae;
	}
	var Me = !1;
	function Ne(e, t) {
		if (!e || Me) return "";
		Me = !0;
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
			Me = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? je(n) : "";
	}
	function Pe(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return je(e.type);
			case 16: return je("Lazy");
			case 13: return e.child !== t && t !== null ? je("Suspense Fallback") : je("Suspense");
			case 19: return je("SuspenseList");
			case 0:
			case 15: return Ne(e.type, !1);
			case 11: return Ne(e.type.render, !1);
			case 1: return Ne(e.type, !0);
			case 31: return je("Activity");
			case 30: return je("ViewTransition");
			default: return "";
		}
	}
	function Fe(e) {
		try {
			var t = "", n = null;
			do
				t += Pe(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var Ie = Object.prototype.hasOwnProperty, Le = t.unstable_scheduleCallback, Re = t.unstable_cancelCallback, ze = t.unstable_shouldYield, I = t.unstable_requestPaint, Be = t.unstable_now, Ve = t.unstable_getCurrentPriorityLevel, He = t.unstable_ImmediatePriority, Ue = t.unstable_UserBlockingPriority, L = t.unstable_NormalPriority, We = t.unstable_LowPriority, R = t.unstable_IdlePriority, Ge = t.log, Ke = t.unstable_setDisableYieldValue, qe = null, Je = null;
	function Ye(e) {
		if (typeof Ge == "function" && Ke(e), Je && typeof Je.setStrictMode == "function") try {
			Je.setStrictMode(qe, e);
		} catch {}
	}
	var Xe = Math.clz32 ? Math.clz32 : $e, Ze = Math.log, Qe = Math.LN2;
	function $e(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - (Ze(e) / Qe | 0) | 0;
	}
	var z = 256, et = 262144, tt = 4194304;
	function nt(e) {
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
	function rt(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = nt(n))) : i = nt(o) : i = nt(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = nt(n))) : i = nt(o)) : i = nt(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function it(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function at(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - Xe(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function ot(e, t) {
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
	function st() {
		var e = tt;
		return tt <<= 1, !(tt & 62914560) && (tt = 4194304), e;
	}
	function ct(e) {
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
			var u = 31 - Xe(n), d = 1 << u;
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
		var r = 31 - Xe(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function ut(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - Xe(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function H(e, t) {
		var n = t & -t;
		return n = n & 42 ? 1 : dt(n), (n & (e.suspendedLanes | t)) === 0 ? n : 0;
	}
	function dt(e) {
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
	function ft(e) {
		return e &= -e, 2 < e ? 8 < e ? e & 134217727 ? 32 : 268435456 : 8 : 2;
	}
	function pt() {
		var e = j.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function mt(e, t) {
		var n = j.p;
		try {
			return j.p = e, t();
		} finally {
			j.p = n;
		}
	}
	var ht = Math.random().toString(36).slice(2), gt = "__reactFiber$" + ht, U = "__reactProps$" + ht, _t = "__reactContainer$" + ht, vt = "__reactEvents$" + ht, yt = "__reactListeners$" + ht, bt = "__reactHandles$" + ht, xt = "__reactResources$" + ht, St = "__reactMarker$" + ht, Ct = "__reactLoad$" + ht;
	function wt(e) {
		delete e[gt], delete e[U], delete e[yt], delete e[bt];
	}
	function Tt(e) {
		var t;
		if (t = e[gt]) return t;
		for (var n = e.parentNode; n;) {
			if (t = n[_t] || n[gt]) {
				if (n = t.alternate, t.child !== null || n !== null && n.child !== null) for (e = fm(e); e !== null;) {
					if (n = e[gt]) return n;
					e = fm(e);
				}
				return t;
			}
			e = n, n = e.parentNode;
		}
		return null;
	}
	function Et(e) {
		if (e = e[gt] || e[_t]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function Dt(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(a(33));
	}
	function Ot(e) {
		var t = e[xt];
		return t ||= e[xt] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function kt(e) {
		e[St] = !0;
	}
	function At(e) {
		e[Ct] = void 0;
	}
	var jt = /* @__PURE__ */ new Set(), Mt = {};
	function Nt(e, t) {
		Pt(e, t), Pt(e + "Capture", t);
	}
	function Pt(e, t) {
		for (Mt[e] = t, e = 0; e < t.length; e++) jt.add(t[e]);
	}
	var Ft = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), It = {}, Lt = {};
	function Rt(e) {
		return Ie.call(Lt, e) ? !0 : Ie.call(It, e) ? !1 : Ft.test(e) ? Lt[e] = !0 : (It[e] = !0, !1);
	}
	var W = !1;
	function zt() {
		var e = W;
		return W = !1, e;
	}
	function G(e, t, n) {
		if (Rt(t)) {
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
	function Bt(e, t, n) {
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
	function Vt(e, t, n, r) {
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
	function Ht(e) {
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
	function Ut(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function Wt(e, t, n) {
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
	function Gt(e) {
		if (!e._valueTracker) {
			var t = Ut(e) ? "checked" : "value";
			e._valueTracker = Wt(e, t, "" + e[t]);
		}
	}
	function Kt(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Ut(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var qt = /[\n"\\]/g;
	function K(e) {
		return e.replace(qt, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function Jt(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + Ht(t)) : e.value !== "" + Ht(t) && (e.value = "" + Ht(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : Xt(e, Ht(n)) : o === "number" && e.value == t ? Xt(e, Ht(e.value)) : Xt(e, Ht(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + Ht(s) : e.removeAttribute("name");
	}
	function Yt(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				Gt(e);
				return;
			}
			n = n == null ? "" : "" + Ht(n), t = t == null ? n : "" + Ht(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), Gt(e);
	}
	function Xt(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function Zt(e, t, n, r) {
		if (e = e.options, t) {
			t = {};
			for (var i = 0; i < n.length; i++) t["$" + n[i]] = !0;
			for (n = 0; n < e.length; n++) i = t.hasOwnProperty("$" + e[n].value), e[n].selected !== i && (e[n].selected = i), i && r && (e[n].defaultSelected = !0);
		} else {
			for (n = "" + Ht(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function $t(e, t, n) {
		t != null && (t = "" + Ht(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + Ht(n);
	}
	function tn(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(a(92));
				if (ve(r)) {
					if (1 < r.length) throw Error(a(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = Ht(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), Gt(e);
	}
	function nn(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var rn = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function an(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || rn.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function on(e, t, n) {
		if (t != null && typeof t != "object") throw Error(a(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", W = !0);
			for (var i in t) r = t[i], t.hasOwnProperty(i) && n[i] !== r && (an(e, i, r), W = !0);
		} else for (var o in t) t.hasOwnProperty(o) && an(e, o, t[o]);
	}
	function sn(e) {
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
	var cn = /* @__PURE__ */ new Map([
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
	]), ln = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function un(e) {
		return ln.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function dn() {}
	var fn = null;
	function pn(e) {
		return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var mn = null, hn = null;
	function gn(e) {
		var t = Et(e);
		if (t && (e = t.stateNode)) {
			var n = e[U] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (Jt(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + K("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var i = r[U] || null;
								if (!i) throw Error(a(90));
								Jt(r, i.value, i.defaultValue, i.defaultValue, i.checked, i.defaultChecked, i.type, i.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && Kt(r);
					}
					break a;
				case "textarea":
					$t(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && Zt(e, !!n.multiple, t, !1);
			}
		}
	}
	var _n = !1;
	function vn(e, t, n) {
		if (_n) return e(t, n);
		_n = !0;
		try {
			return e(t);
		} finally {
			if (_n = !1, (mn !== null || hn !== null) && (Ld(), mn && (t = mn, e = hn, hn = mn = null, gn(t), e))) for (t = 0; t < e.length; t++) gn(e[t]);
		}
	}
	function yn(e, t) {
		var n = e.stateNode;
		if (n === null) return null;
		var r = n[U] || null;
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
	var bn = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, xn = !1;
	if (bn) try {
		var Sn = {};
		Object.defineProperty(Sn, "passive", { get: function() {
			xn = !0;
		} }), window.addEventListener("test", Sn, Sn), window.removeEventListener("test", Sn, Sn);
	} catch {
		xn = !1;
	}
	var Cn = null, wn = null, Tn = null;
	function En() {
		if (Tn) return Tn;
		var e, t = wn, n = t.length, r, i = "value" in Cn ? Cn.value : Cn.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return Tn = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function Dn(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function On() {
		return !0;
	}
	function kn() {
		return !1;
	}
	function An(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? On : kn, this.isPropagationStopped = kn, this;
		}
		return S(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = On);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = On);
			},
			persist: function() {},
			isPersistent: On
		}), t;
	}
	var jn = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, Mn = An(jn), Nn = S({}, jn, {
		view: 0,
		detail: 0
	}), Pn = An(Nn), Fn, In, Ln, Rn = S({}, Nn, {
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
		getModifierState: Yn,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== Ln && (Ln && e.type === "mousemove" ? (Fn = e.screenX - Ln.screenX, In = e.screenY - Ln.screenY) : In = Fn = 0, Ln = e), Fn);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : In;
		}
	}), zn = An(Rn), Bn = An(S({}, Rn, { dataTransfer: 0 })), Vn = An(S({}, Nn, { relatedTarget: 0 })), Hn = An(S({}, jn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), Un = An(S({}, jn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Wn = An(S({}, jn, { data: 0 })), Gn = {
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
	}, Kn = {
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
	}, qn = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function Jn(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = qn[e]) ? !!t[e] : !1;
	}
	function Yn() {
		return Jn;
	}
	var Xn = An(S({}, Nn, {
		key: function(e) {
			if (e.key) {
				var t = Gn[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = Dn(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? Kn[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: Yn,
		charCode: function(e) {
			return e.type === "keypress" ? Dn(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? Dn(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), Zn = An(S({}, Rn, {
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
	})), Qn = An(S({}, jn, { submitter: 0 })), $n = An(S({}, Nn, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: Yn
	})), er = An(S({}, jn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), tr = An(S({}, Rn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), nr = An(S({}, jn, {
		newState: 0,
		oldState: 0,
		source: 0
	})), rr = [
		9,
		13,
		27,
		32
	], ir = bn && "CompositionEvent" in window, ar = null;
	bn && "documentMode" in document && (ar = document.documentMode);
	var or = bn && "TextEvent" in window && !ar, sr = bn && (!ir || ar && 8 < ar && 11 >= ar), cr = " ", lr = !1;
	function ur(e, t) {
		switch (e) {
			case "keyup": return rr.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function dr(e) {
		return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
	}
	var fr = !1;
	function pr(e, t) {
		switch (e) {
			case "compositionend": return dr(t);
			case "keypress": return t.which === 32 ? (lr = !0, cr) : null;
			case "textInput": return e = t.data, e === cr && lr ? null : e;
			default: return null;
		}
	}
	function mr(e, t) {
		if (fr) return e === "compositionend" || !ir && ur(e, t) ? (e = En(), Tn = wn = Cn = null, fr = !1, e) : null;
		switch (e) {
			case "paste": return null;
			case "keypress":
				if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
					if (t.char && 1 < t.char.length) return t.char;
					if (t.which) return String.fromCharCode(t.which);
				}
				return null;
			case "compositionend": return sr && t.locale !== "ko" ? null : t.data;
			default: return null;
		}
	}
	var hr = {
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
	function gr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!hr[e.type] : t === "textarea";
	}
	function _r(e, t, n, r) {
		mn ? hn ? hn.push(r) : hn = [r] : mn = r, t = qf(t, "onChange"), 0 < t.length && (n = new Mn("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var vr = null, yr = null;
	function br(e) {
		Bf(e, 0);
	}
	function xr(e) {
		if (Kt(Dt(e))) return e;
	}
	function Sr(e, t) {
		if (e === "change") return t;
	}
	var Cr = !1;
	if (bn) {
		var wr;
		if (bn) {
			var Tr = "oninput" in document;
			if (!Tr) {
				var Er = document.createElement("div");
				Er.setAttribute("oninput", "return;"), Tr = typeof Er.oninput == "function";
			}
			wr = Tr;
		} else wr = !1;
		Cr = wr && (!document.documentMode || 9 < document.documentMode);
	}
	function Dr() {
		vr && (vr.detachEvent("onpropertychange", Or), yr = vr = null);
	}
	function Or(e) {
		if (e.propertyName === "value" && xr(yr)) {
			var t = [];
			_r(t, yr, e, pn(e)), vn(br, t);
		}
	}
	function kr(e, t, n) {
		e === "focusin" ? (Dr(), vr = t, yr = n, vr.attachEvent("onpropertychange", Or)) : e === "focusout" && Dr();
	}
	function Ar(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return xr(yr);
	}
	function jr(e, t) {
		if (e === "click") return xr(t);
	}
	function Mr(e, t) {
		if (e === "input" || e === "change") return xr(t);
	}
	function Nr(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	}
	var Pr = typeof Object.is == "function" ? Object.is : Nr;
	function Fr(e, t) {
		if (Pr(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!Ie.call(t, i) || !Pr(e[i], t[i])) return !1;
		}
		return !0;
	}
	function Ir(e) {
		if (e ||= typeof document < "u" ? document : void 0, e === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function Lr(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function Rr(e, t) {
		var n = Lr(e);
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
			n = Lr(n);
		}
	}
	function zr(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? zr(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function Br(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = Ir(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = Ir(e.document);
		}
		return t;
	}
	function Vr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var Hr = bn && "documentMode" in document && 11 >= document.documentMode, Ur = null, Wr = null, Gr = null, Kr = !1;
	function qr(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		Kr || Ur == null || Ur !== Ir(r) || (r = Ur, "selectionStart" in r && Vr(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), Gr && Fr(Gr, r) || (Gr = r, r = qf(Wr, "onSelect"), 0 < r.length && (t = new Mn("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = Ur)));
	}
	function Jr(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var Yr = {
		animationend: Jr("Animation", "AnimationEnd"),
		animationiteration: Jr("Animation", "AnimationIteration"),
		animationstart: Jr("Animation", "AnimationStart"),
		transitionrun: Jr("Transition", "TransitionRun"),
		transitionstart: Jr("Transition", "TransitionStart"),
		transitioncancel: Jr("Transition", "TransitionCancel"),
		transitionend: Jr("Transition", "TransitionEnd")
	}, Xr = {}, Zr = {};
	bn && (Zr = document.createElement("div").style, "AnimationEvent" in window || (delete Yr.animationend.animation, delete Yr.animationiteration.animation, delete Yr.animationstart.animation), "TransitionEvent" in window || delete Yr.transitionend.transition);
	function Qr(e) {
		if (Xr[e]) return Xr[e];
		if (!Yr[e]) return e;
		var t = Yr[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in Zr) return Xr[e] = t[n];
		return e;
	}
	var $r = Qr("animationend"), ei = Qr("animationiteration"), ti = Qr("animationstart"), ni = Qr("transitionrun"), ri = Qr("transitionstart"), ii = Qr("transitioncancel"), ai = Qr("transitionend"), oi = /* @__PURE__ */ new Map(), si = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	si.push("scrollEnd");
	function ci(e, t) {
		oi.set(e, t), Nt(t, [e]);
	}
	var li = 0;
	function ui(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = vd.identifierPrefix;
		var n = li++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function di(e) {
		if (e == null || typeof e == "string") return e;
		var t = null, n = Ed;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = e[n[r]];
			if (i != null) {
				if (i === "none") return "none";
				t = t == null ? i : t + (" " + i);
			}
		}
		return t ?? e.default;
	}
	function fi(e, t) {
		return e = di(e), t = di(t), t == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var pi = typeof reportError == "function" ? reportError : function(e) {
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
	}, mi = [], hi = 0, gi = 0;
	function _i() {
		for (var e = hi, t = gi = hi = 0; t < e;) {
			var n = mi[t];
			mi[t++] = null;
			var r = mi[t];
			mi[t++] = null;
			var i = mi[t];
			mi[t++] = null;
			var a = mi[t];
			if (mi[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && xi(n, i, a);
		}
	}
	function vi(e, t, n, r) {
		mi[hi++] = e, mi[hi++] = t, mi[hi++] = n, mi[hi++] = r, gi |= r, e.lanes |= r, e = e.alternate, e !== null && (e.lanes |= r);
	}
	function yi(e, t, n, r) {
		return vi(e, t, n, r), Si(e);
	}
	function bi(e, t) {
		return vi(e, null, null, t), Si(e);
	}
	function xi(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, r = a.alternate, r !== null && (r.childLanes |= n), a.tag === 22 && (e = a.stateNode, e === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - Xe(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function Si(e) {
		if (50 < Dd) throw Dd = 0, Od = null, Error(a(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var Ci = {};
	function wi(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function Ti(e, t, n, r) {
		return new wi(e, t, n, r);
	}
	function Ei(e) {
		return e = e.prototype, !(!e || !e.isReactComponent);
	}
	function Di(e, t) {
		var n = e.alternate;
		return n === null ? (n = Ti(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 1206910976, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function Oi(e, t) {
		e.flags &= 1206910978;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function ki(e, t, n, r, i, o) {
		var s = 0;
		if (r = e, typeof r == "function") Ei(r) && (s = 1);
		else if (typeof r == "string") s = qm(e, n, Se.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case le: return e = Ti(31, n, t, i), e.elementType = le, e.lanes = o, e;
			case E: return Ai(n.children, i, o, t);
			case re:
				s = 8, i |= 24;
				break;
			case D: return e = Ti(12, n, t, i | 2), e.elementType = D, e.lanes = o, e;
			case ae: return e = Ti(13, n, t, i), e.elementType = ae, e.lanes = o, e;
			case oe: return e = Ti(19, n, t, i), e.elementType = oe, e.lanes = o, e;
			case ue:
			case fe: return e = i | 32, e = Ti(30, n, t, e), e.elementType = fe, e.lanes = o, e.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}, e;
			default:
				if (typeof r == "object" && r) switch (r.$$typeof) {
					case k:
						s = 10;
						break a;
					case O:
						s = 9;
						break a;
					case ie:
						s = 11;
						break a;
					case se:
						s = 14;
						break a;
					case ce:
						s = 16, r = null;
						break a;
				}
				s = 29, n = Error(a(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = Ti(s, n, t, i), t.elementType = e, t.type = r, t.lanes = o, t;
	}
	function Ai(e, t, n, r) {
		return e = Ti(7, e, r, t), e.lanes = n, e;
	}
	function ji(e, t, n) {
		return e = Ti(6, e, null, t), e.lanes = n, e;
	}
	function Mi(e) {
		var t = Ti(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function Ni(e, t, n) {
		return t = Ti(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var Pi = /* @__PURE__ */ new WeakMap();
	function Fi(e, t) {
		if (typeof e == "object" && e) {
			var n = Pi.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: Fe(t)
			}, Pi.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: Fe(t)
		};
	}
	var Ii = [], Li = 0, Ri = null, zi = 0, Bi = [], Vi = 0, Hi = null, Ui = 1, Wi = "";
	function Gi(e, t) {
		Ii[Li++] = zi, Ii[Li++] = Ri, Ri = e, zi = t;
	}
	function Ki(e, t, n) {
		Bi[Vi++] = Ui, Bi[Vi++] = Wi, Bi[Vi++] = Hi, Hi = e;
		var r = Ui;
		e = Wi;
		var i = 32 - Xe(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - Xe(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, Ui = 1 << 32 - Xe(t) + i | n << i | r, Wi = a + e;
		} else Ui = 1 << a | n << i | r, Wi = e;
	}
	function qi(e) {
		e.return !== null && (Gi(e, 1), Ki(e, 1, 0));
	}
	function Ji(e) {
		for (; e === Ri;) Ri = Ii[--Li], Ii[Li] = null, zi = Ii[--Li], Ii[Li] = null;
		for (; e === Hi;) Hi = Bi[--Vi], Bi[Vi] = null, Wi = Bi[--Vi], Bi[Vi] = null, Ui = Bi[--Vi], Bi[Vi] = null;
	}
	function Yi(e, t) {
		Bi[Vi++] = Ui, Bi[Vi++] = Wi, Bi[Vi++] = Hi, Ui = t.id, Wi = t.overflow, Hi = e;
	}
	var Xi = null, Zi = null, q = !1, Qi = null, $i = !1, ea = Error(a(519));
	function ta(e) {
		throw sa(Fi(Error(a(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), ea;
	}
	function na(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[gt] = e, t[U] = r, n) {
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
				$("invalid", t), Yt(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				$("invalid", t);
				break;
			case "textarea": $("invalid", t), tn(t, r.value, r.defaultValue, r.children);
		}
		n = r.children, typeof n != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || $f(t.textContent, n) ? (r.popover != null && ($("beforetoggle", t), $("toggle", t)), r.onScroll != null && $("scroll", t), r.onScrollEnd != null && $("scrollend", t), r.onClick != null && (t.onclick = dn), t = !0) : t = !1, t || ta(e, !0);
	}
	function ra(e) {
		for (Xi = e.return; Xi;) switch (Xi.tag) {
			case 5:
			case 31:
			case 13:
				$i = !1;
				return;
			case 27:
			case 3:
				$i = !0;
				return;
			default: Xi = Xi.return;
		}
	}
	function ia(e) {
		if (e !== Xi) return !1;
		if (!q) return ra(e), q = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || pp(e.type, e.memoizedProps)), n = !n), n && Zi && ta(e), ra(e), t === 13) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			Zi = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(317));
			Zi = dm(e);
		} else t === 27 ? (t = Zi, Sp(e.type) ? (e = um, um = null, Zi = e) : Zi = t) : Zi = Xi ? lm(e.stateNode.nextSibling) : null;
		return !0;
	}
	function aa() {
		Zi = Xi = null, q = !1;
	}
	function oa() {
		var e = Qi;
		return e !== null && (ud === null ? ud = e : ud.push.apply(ud, e), Qi = null), e;
	}
	function sa(e) {
		Qi === null ? Qi = [e] : Qi.push(e);
	}
	var ca = M(null), la = null, ua = null;
	function da(e, t, n) {
		P(ca, t._currentValue), t._currentValue = n;
	}
	function fa(e) {
		e._currentValue = ca.current, N(ca);
	}
	function pa(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function ma(e, t, n, r) {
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
						o.lanes |= n, c = o.alternate, c !== null && (c.lanes |= n), pa(o.return, n, e), r || (s = null);
						break a;
					}
					o = c.next;
				}
			} else if (i.tag === 18) {
				if (s = i.return, s === null) throw Error(a(341));
				s.lanes |= n, o = s.alternate, o !== null && (o.lanes |= n), pa(s, n, e), s = null;
			} else i.tag === 13 && i.memoizedState !== null && i.memoizedState.dehydrated === null ? (i.lanes |= n, s = i.alternate, s !== null && (s.lanes |= n), pa(i.return, n, e), s = i.child, s = s === null ? null : s.sibling) : s = i.child;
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
	function ha(e, t, n, r) {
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
					Pr(i.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (i === F.current) {
				if (s = i.alternate, s === null) throw Error(a(387));
				s.memoizedState.memoizedState !== i.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			i = i.return;
		}
		return e !== null && ma(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function ga(e) {
		for (e = e.firstContext; e !== null;) {
			if (!Pr(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function _a(e) {
		la = e, ua = null, e = e.dependencies, e !== null && (e.firstContext = null);
	}
	function va(e) {
		return ba(la, e);
	}
	function ya(e, t) {
		return la === null && _a(e), ba(e, t);
	}
	function ba(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, ua === null) {
			if (e === null) throw Error(a(308));
			ua = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else ua = ua.next = t;
		return n;
	}
	var xa = typeof AbortController < "u" ? AbortController : function() {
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
	}, Sa = t.unstable_scheduleCallback, Ca = t.unstable_NormalPriority, wa = {
		$$typeof: k,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function Ta() {
		return {
			controller: new xa(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function Ea(e) {
		e.refCount--, e.refCount === 0 && Sa(Ca, function() {
			e.controller.abort();
		});
	}
	function Da(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var Oa = null;
	function ka(e) {
		var t = e.transitionTypes;
		return e.transitionTypes = null, t;
	}
	var Aa = null, ja = 0, Ma = 0, Na = null;
	function Pa(e, t) {
		if (Aa === null) {
			var n = Aa = [];
			ja = 0, Ma = Nf(), Na = {
				status: "pending",
				value: void 0,
				then: function(e) {
					n.push(e);
				}
			};
		}
		return ja++, t.then(Fa, Fa), t;
	}
	function Fa() {
		if (--ja === 0 && (Oa = null, Aa !== null)) {
			Na !== null && (Na.status = "fulfilled");
			var e = Aa;
			Aa = null, Ma = 0, Na = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function Ia(e, t) {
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
	var La = A.S;
	A.S = function(e, t) {
		if (pd = Be(), typeof t == "object" && t && typeof t.then == "function" && Pa(e, t), Oa !== null) for (var n = yf; n !== null;) Da(n, Oa), n = n.next;
		if (n = e.types, n !== null) {
			for (var r = yf; r !== null;) Da(r, n), r = r.next;
			if (Ma !== 0) {
				r = Oa, r === null && (r = Oa = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		La !== null && La(e, t);
	};
	var Ra = M(null);
	function za() {
		var e = Ra.current;
		return e === null ? Xu.pooledCache : e;
	}
	function Ba(e, t) {
		t === null ? P(Ra, Ra.current) : P(Ra, t.pool);
	}
	function Va() {
		var e = za();
		return e === null ? null : {
			parent: wa._currentValue,
			pool: e
		};
	}
	var Ha = Error(a(460)), Ua = Error(a(474)), Wa = Error(a(542)), Ga = { then: function() {} };
	function Ka(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function qa(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(dn, dn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, Za(e), e === void 0 && !("reason" in t) ? Error(a(600)) : e;
			default:
				if (typeof t.status == "string") t.then(dn, dn);
				else {
					if (e = Xu, e !== null && 100 < e.shellSuspendCounter) throw Error(a(482));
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
					case "rejected": throw e = t.reason, Za(e), e;
				}
				throw Ya = t, Ha;
		}
	}
	function Ja(e) {
		try {
			var t = e._init;
			return t(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? (Ya = e, Ha) : e;
		}
	}
	var Ya = null;
	function Xa() {
		if (Ya === null) throw Error(a(459));
		var e = Ya;
		return Ya = null, e;
	}
	function Za(e) {
		if (e === Ha || e === Wa) throw Error(a(483));
	}
	var Qa = null, $a = 0;
	function eo(e) {
		var t = $a;
		return $a += 1, Qa === null && (Qa = []), qa(Qa, e, t);
	}
	function to(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function no(e, t) {
		throw t.$$typeof === C ? Error(a(525)) : (e = Object.prototype.toString.call(t), Error(a(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function ro(e) {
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
			return e = Di(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = ji(n, e.mode, r), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var a = n.type;
			return a === E ? (e = d(e, t, n.props.children, r, n.key), to(e, n), e) : t !== null && (t.elementType === a || typeof a == "object" && a && a.$$typeof === ce && Ja(a) === t.type) ? (t = i(t, n.props), to(t, n), t.return = e, t) : (t = ki(n.type, n.key, n.props, null, e.mode, r), to(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = Ni(n, e.mode, r), t.return = e, t) : (t = i(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, a) {
			return t === null || t.tag !== 7 ? (t = Ai(n, e.mode, r, a), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = ji("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case w: return n = ki(t.type, t.key, t.props, null, e.mode, n), to(n, t), n.return = e, n;
					case T: return t = Ni(t, e.mode, n), t.return = e, t;
					case ce: return t = Ja(t), f(e, t, n);
				}
				if (ve(t) || he(t)) return t = Ai(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, eo(t), n);
				if (t.$$typeof === k) return f(e, ya(e, t), n);
				no(e, t);
			}
			return null;
		}
		function p(e, t, n, r) {
			var i = t === null ? null : t.key;
			if (typeof n == "string" && n !== "" || typeof n == "number" || typeof n == "bigint") return i === null ? c(e, t, "" + n, r) : null;
			if (typeof n == "object" && n) {
				switch (n.$$typeof) {
					case w: return n.key === i ? l(e, t, n, r) : null;
					case T: return n.key === i ? u(e, t, n, r) : null;
					case ce: return n = Ja(n), p(e, t, n, r);
				}
				if (ve(n) || he(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, eo(n), r);
				if (n.$$typeof === k) return p(e, t, ya(e, n), r);
				no(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case w: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case T: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case ce: return r = Ja(r), m(e, t, n, r, i);
				}
				if (ve(r) || he(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, eo(r), i);
				if (r.$$typeof === k) return m(e, t, n, ya(t, r), i);
				no(t, r);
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
			if (h === s.length) return n(i, d), q && Gi(i, h), l;
			if (d === null) {
				for (; h < s.length; h++) d = f(i, s[h], c), d !== null && (a = o(d, a, h), u === null ? l = d : u.sibling = d, u = d);
				return q && Gi(i, h), l;
			}
			for (d = r(d); h < s.length; h++) g = m(d, i, h, s[h], c), g !== null && (e && (_ = g.alternate, _ !== null && d.delete(_.key === null ? h : _.key)), a = o(g, a, h), u === null ? l = g : u.sibling = g, u = g);
			return e && d.forEach(function(e) {
				return t(i, e);
			}), q && Gi(i, h), l;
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
			if (v.done) return n(i, h), q && Gi(i, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(i, v.value, l), v !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
				return q && Gi(i, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, i, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(i, e);
			}), q && Gi(i, g), u;
		}
		function _(e, r, o, c) {
			if (typeof o == "object" && o && o.type === E && o.key === null && o.props.ref === void 0 && (o = o.props.children), typeof o == "object" && o) {
				switch (o.$$typeof) {
					case w:
						a: {
							for (var l = o.key; r !== null;) {
								if (r.key === l) {
									if (l = o.type, l === E) {
										if (r.tag === 7) {
											n(e, r.sibling), c = i(r, o.props.children), to(c, o), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === ce && Ja(l) === r.type) {
										n(e, r.sibling), c = i(r, o.props), to(c, o), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							o.type === E ? (c = Ai(o.props.children, e.mode, c, o.key), to(c, o), c.return = e, e = c) : (c = ki(o.type, o.key, o.props, null, e.mode, c), to(c, o), c.return = e, e = c);
						}
						return s(e);
					case T:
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
							c = Ni(o, e.mode, c), c.return = e, e = c;
						}
						return s(e);
					case ce: return o = Ja(o), _(e, r, o, c);
				}
				if (ve(o)) return h(e, r, o, c);
				if (he(o)) {
					if (l = he(o), typeof l != "function") throw Error(a(150));
					return o = l.call(o), g(e, r, o, c);
				}
				if (typeof o.then == "function") return _(e, r, eo(o), c);
				if (o.$$typeof === k) return _(e, r, ya(e, o), c);
				no(e, o);
			}
			return typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint" ? (o = "" + o, r !== null && r.tag === 6 ? (n(e, r.sibling), c = i(r, o), c.return = e, e = c) : (n(e, r), c = ji(o, e.mode, c), c.return = e, e = c), s(e)) : n(e, r);
		}
		return function(e, t, n, r) {
			try {
				$a = 0;
				var i = _(e, t, n, r);
				return Qa = null, i;
			} catch (t) {
				if (t === Ha || t === Wa) throw t;
				var a = Ti(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var io = ro(!0), ao = ro(!1), oo = !1;
	function so(e) {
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
	function co(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function lo(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function uo(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, X & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = Si(e), xi(e, null, n), t;
		}
		return vi(e, r, t, n), Si(e);
	}
	function fo(e, t, n) {
		if (t = t.updateQueue, t !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	function po(e, t) {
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
	var mo = !1;
	function ho() {
		if (mo) {
			var e = Na;
			if (e !== null) throw e;
		}
	}
	function go(e, t, n, r) {
		mo = !1;
		var i = e.updateQueue;
		oo = !1;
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
				if (p ? (Q & f) === f : (r & f) === f) {
					f !== 0 && f === Ma && (mo = !0), u !== null && (u = u.next = {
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
							case 2: oo = !0;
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
			u === null && (c = d), i.baseState = c, i.firstBaseUpdate = l, i.lastBaseUpdate = u, a === null && (i.shared.lanes = 0), id |= o, e.lanes = o, e.memoizedState = d;
		}
	}
	function _o(e, t) {
		if (typeof e != "function") throw Error(a(191, e));
		e.call(t);
	}
	function vo(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) _o(n[e], t);
	}
	var yo = M(null), bo = M(0);
	function xo(e, t) {
		e = nd, P(bo, e), P(yo, t), nd = e | t.baseLanes;
	}
	function So() {
		P(bo, nd), P(yo, yo.current);
	}
	function Co() {
		nd = bo.current, N(yo), N(bo);
	}
	var wo = M(null), To = null;
	function Eo(e) {
		var t = e.alternate;
		P(jo, jo.current & 1), P(wo, e), To === null && (t === null || yo.current !== null || t.memoizedState !== null) && (To = e);
	}
	function Do(e) {
		P(jo, jo.current), P(wo, e), To === null && (To = e);
	}
	function Oo(e) {
		e.tag === 22 ? (P(jo, jo.current), P(wo, e), To === null && (To = e)) : ko();
	}
	function ko() {
		P(jo, jo.current), P(wo, wo.current);
	}
	function Ao(e) {
		N(wo), To === e && (To = null), N(jo);
	}
	var jo = M(0);
	function Mo(e, t) {
		P(wo, wo.current), P(jo, t);
	}
	function No(e) {
		N(jo), N(wo), To === e && (To = null);
	}
	function Po(e) {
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
	var Fo = 0, J = null, Io = null, Lo = null, Ro = !1, zo = !1, Bo = !1, Vo = 0, Ho = 0, Uo = null, Wo = 0;
	function Go() {
		throw Error(a(321));
	}
	function Ko(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Pr(e[n], t[n])) return !1;
		return !0;
	}
	function qo(e, t, n, r, i, a) {
		return Fo = a, J = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, A.H = e === null || e.memoizedState === null ? uc : dc, Bo = !1, a = n(r, i), Bo = !1, zo && (a = Yo(t, n, r, i)), Jo(e), a;
	}
	function Jo(e) {
		A.H = lc;
		var t = Io !== null && Io.next !== null;
		if (Fo = 0, Lo = Io = J = null, Ro = !1, Ho = 0, Uo = null, t) throw Error(a(300));
		e === null || Oc || (e = e.dependencies, e !== null && ga(e) && (Oc = !0));
	}
	function Yo(e, t, n, r) {
		J = e;
		var i = 0;
		do {
			if (zo && (Uo = null), Ho = 0, zo = !1, 25 <= i) throw Error(a(301));
			if (i += 1, Lo = Io = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			A.H = fc, o = t(n, r);
		} while (zo);
		return o;
	}
	function Xo() {
		var e = A.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? rs(t) : t, e = e.useState()[0], (Io === null ? null : Io.memoizedState) !== e && (J.flags |= 1024), t;
	}
	function Zo() {
		var e = Vo !== 0;
		return Vo = 0, e;
	}
	function Qo(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function $o(e) {
		if (Ro) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			Ro = !1;
		}
		Fo = 0, Lo = Io = J = null, zo = !1, Ho = Vo = 0, Uo = null;
	}
	function es() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return Lo === null ? J.memoizedState = Lo = e : Lo = Lo.next = e, Lo;
	}
	function ts() {
		if (Io === null) {
			var e = J.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = Io.next;
		var t = Lo === null ? J.memoizedState : Lo.next;
		if (t !== null) Lo = t, Io = e;
		else {
			if (e === null) throw J.alternate === null ? Error(a(467)) : Error(a(310));
			Io = e, e = {
				memoizedState: Io.memoizedState,
				baseState: Io.baseState,
				baseQueue: Io.baseQueue,
				queue: Io.queue,
				next: null
			}, Lo === null ? J.memoizedState = Lo = e : Lo = Lo.next = e;
		}
		return Lo;
	}
	function ns() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function rs(e) {
		var t = Ho;
		return Ho += 1, Uo === null && (Uo = []), e = qa(Uo, e, t), t = J, (Lo === null ? t.memoizedState : Lo.next) === null && (t = t.alternate, A.H = t === null || t.memoizedState === null ? uc : dc), e;
	}
	function is(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return rs(e);
			if (e.$$typeof === pe) return;
			if (e.$$typeof === k) return va(e);
		}
		throw Error(a(438, String(e)));
	}
	function as(e) {
		var t = null, n = J.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = J.alternate;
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
		}, n === null && (n = ns(), J.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = de;
		return t.index++, n;
	}
	function os(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function ss(e) {
		return cs(ts(), Io, e);
	}
	function cs(e, t, n) {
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
				if (f === u.lane ? (Fo & f) === f : (Q & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === Ma && (d = !0);
					else if ((Fo & p) === p) {
						u = u.next, p === Ma && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, s = o) : l = l.next = f, J.lanes |= p, id |= p;
					f = u.action, Bo && n(o, f), o = u.hasEagerState ? u.eagerState : n(o, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, s = o) : l = l.next = p, J.lanes |= f, id |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? s = o : l.next = c, !Pr(o, e.memoizedState) && (Oc = !0, d && (n = Na, n !== null))) throw n;
			e.memoizedState = o, e.baseState = s, e.baseQueue = l, r.lastRenderedState = o;
		}
		return i === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function ls(e) {
		var t = ts(), n = t.queue;
		if (n === null) throw Error(a(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, i = n.pending, o = t.memoizedState;
		if (i !== null) {
			n.pending = null;
			var s = i = i.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== i);
			Pr(o, t.memoizedState) || (Oc = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function us(e, t, n) {
		var r = J, i = ts(), o = q;
		if (o) {
			if (n === void 0) throw Error(a(407));
			n = n();
		} else n = t();
		var s = !Pr((Io || i).memoizedState, n);
		if (s && (i.memoizedState = n, Oc = !0), i = i.queue, Fs(ps.bind(null, r, i, e), [e]), e = i.getSnapshot !== t || s || Lo !== null && !!(Lo.memoizedState.tag & 1), As(e ? 9 : 8, { destroy: void 0 }, fs.bind(null, r, i, n, t), null), e) {
			if (r.flags |= 2048, Xu === null) throw Error(a(349));
			o || Fo & 127 || ds(r, t, n);
		}
		return n;
	}
	function ds(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, t = J.updateQueue, t === null ? (t = ns(), J.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
	}
	function fs(e, t, n, r) {
		t.value = n, t.getSnapshot = r, ms(t) && hs(e);
	}
	function ps(e, t, n) {
		return n(function() {
			ms(t) && hs(e);
		});
	}
	function ms(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !Pr(e, n);
		} catch {
			return !0;
		}
	}
	function hs(e) {
		var t = bi(e, 2);
		t !== null && Md(t, e, 2);
	}
	function gs(e) {
		var t = es();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), Bo) {
				Ye(!0);
				try {
					n();
				} finally {
					Ye(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: os,
			lastRenderedState: e
		}, t;
	}
	function _s(e, t, n, r) {
		return e.baseState = n, cs(e, Io, typeof r == "function" ? r : os);
	}
	function vs(e, t, n, r, i) {
		if (oc(e)) throw Error(a(485));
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
			A.T === null ? o.isTransition = !1 : n(!0), r(o), n = t.pending, n === null ? (o.next = t.pending = o, ys(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function ys(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = A.T, o = {};
			o.types = a === null ? null : a.types, A.T = o;
			try {
				var s = n(i, r), c = A.S;
				c !== null && c(o, s), bs(e, t, s);
			} catch (n) {
				Ss(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), A.T = a;
			}
		} else try {
			a = n(i, r), bs(e, t, a);
		} catch (n) {
			Ss(e, t, n);
		}
	}
	function bs(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			xs(e, t, n);
		}, function(n) {
			return Ss(e, t, n);
		}) : xs(e, t, n);
	}
	function xs(e, t, n) {
		t.status = "fulfilled", t.value = n, Cs(t), e.state = n, t = e.pending, t !== null && (n = t.next, n === t ? e.pending = null : (n = n.next, t.next = n, ys(e, n)));
	}
	function Ss(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, Cs(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function Cs(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function ws(e, t) {
		return t;
	}
	function Ts(e, t) {
		if (q) {
			var n = Xu.formState;
			if (n !== null) {
				a: {
					var r = J;
					if (q) {
						if (Zi) {
							b: {
								for (var i = Zi, a = $i; i.nodeType !== 8;) if (!a || (i = lm(i.nextSibling), i === null)) {
									i = null;
									break b;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								Zi = lm(i.nextSibling), r = i.data === "F!";
								break a;
							}
						}
						ta(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = es(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: ws,
			lastRenderedState: t
		}, n.queue = r, n = rc.bind(null, J, r), r.dispatch = n, r = gs(!1), a = ac.bind(null, J, !1, r.queue), r = es(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = vs.bind(null, J, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function Es(e) {
		return Ds(ts(), Io, e);
	}
	function Ds(e, t, n) {
		if (t = cs(e, t, ws)[0], e = ss(os)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = rs(t);
		} catch (e) {
			throw e === Ha ? Wa : e;
		}
		else r = t;
		t = ts();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (J.flags |= 2048, As(9, { destroy: void 0 }, Os.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function Os(e, t) {
		e.action = t;
	}
	function ks(e) {
		var t = ts(), n = Io;
		if (n !== null) return Ds(t, n, e);
		ts(), t = t.memoizedState, n = ts();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function As(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, t = J.updateQueue, t === null && (t = ns(), J.updateQueue = t), n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function js() {
		return ts().memoizedState;
	}
	function Ms(e, t, n, r) {
		var i = es();
		J.flags |= e, i.memoizedState = As(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Ns(e, t, n, r) {
		var i = ts();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		Io !== null && r !== null && Ko(r, Io.memoizedState.deps) ? i.memoizedState = As(t, a, n, r) : (J.flags |= e, i.memoizedState = As(1 | t, a, n, r));
	}
	function Ps(e, t) {
		Ms(8390656, 8, e, t);
	}
	function Fs(e, t) {
		Ns(2048, 8, e, t);
	}
	function Is(e) {
		J.flags |= 4;
		var t = J.updateQueue;
		if (t === null) t = ns(), J.updateQueue = t, t.events = [e];
		else {
			var n = t.events;
			n === null ? t.events = [e] : n.push(e);
		}
	}
	function Ls(e) {
		var t = ts().memoizedState;
		return Is({
			ref: t,
			nextImpl: e
		}), function() {
			if (X & 2) throw Error(a(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function Rs(e, t) {
		return Ns(4, 2, e, t);
	}
	function zs(e, t) {
		return Ns(4, 4, e, t);
	}
	function Bs(e, t) {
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
	function Vs(e, t, n) {
		n = n == null ? null : n.concat([e]), Ns(4, 4, Bs.bind(null, t, e), n);
	}
	function Hs() {}
	function Us(e, t) {
		var n = ts();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && Ko(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function Ws(e, t) {
		var n = ts();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && Ko(t, r[1])) return r[0];
		if (r = e(), Bo) {
			Ye(!0);
			try {
				e();
			} finally {
				Ye(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function Gs(e, t, n) {
		return n === void 0 || Fo & 1073741824 && !(Q & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = Ad(), J.lanes |= e, id |= e, n);
	}
	function Ks(e, t, n, r) {
		return Pr(n, t) ? n : yo.current === null ? !(Fo & 106) || Fo & 1073741824 && !(Q & 261930) ? (Oc = !0, e.memoizedState = n) : (e = Ad(), J.lanes |= e, id |= e, t) : (e = Gs(e, n, r), Pr(e, t) || (Oc = !0), e);
	}
	function qs(e, t, n, r, i) {
		var a = j.p;
		j.p = a !== 0 && 8 > a ? a : 8;
		var o = A.T, s = {};
		s.types = o === null ? null : o.types, A.T = s, ac(e, !1, t, n);
		try {
			var c = i(), l = A.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? ic(e, t, Ia(c, r), kd(e)) : ic(e, t, r, kd(e));
		} catch (n) {
			ic(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, kd());
		} finally {
			j.p = a, o !== null && s.types !== null && (o.types = s.types), A.T = o;
		}
	}
	function Js() {}
	function Ys(e, t, n, r) {
		if (e.tag !== 5) throw Error(a(476));
		var i = Xs(e).queue;
		qs(e, i, t, ye, n === null ? Js : function() {
			return Zs(e), n(r);
		});
	}
	function Xs(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: ye,
			baseState: ye,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: os,
				lastRenderedState: ye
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
				lastRenderedReducer: os,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, e = e.alternate, e !== null && (e.memoizedState = t), t;
	}
	function Zs(e) {
		var t = Xs(e);
		t.next === null && (t = e.alternate.memoizedState), ic(e, t.next.queue, {}, kd());
	}
	function Qs() {
		return va(sh);
	}
	function $s() {
		return ts().memoizedState;
	}
	function ec() {
		return ts().memoizedState;
	}
	function tc(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = kd();
					e = lo(n);
					var r = uo(t, e, n);
					r !== null && (Md(r, t, n), fo(r, t, n)), t = { cache: Ta() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function nc(e, t, n) {
		var r = kd();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, oc(e) ? sc(t, n) : (n = yi(e, t, n, r), n !== null && (Md(n, e, r), cc(n, t, r)));
	}
	function rc(e, t, n) {
		ic(e, t, n, kd());
	}
	function ic(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (oc(e)) sc(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer, a !== null)) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, Pr(s, o)) return vi(e, t, i, 0), Xu === null && _i(), !1;
			} catch {}
			if (n = yi(e, t, i, r), n !== null) return Md(n, e, r), cc(n, t, r), !0;
		}
		return !1;
	}
	function ac(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: Nf(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, oc(e)) {
			if (t) throw Error(a(479));
		} else t = yi(e, n, r, 2), t !== null && Md(t, e, 2);
	}
	function oc(e) {
		var t = e.alternate;
		return e === J || t !== null && t === J;
	}
	function sc(e, t) {
		zo = Ro = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function cc(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	var lc = {
		readContext: va,
		use: is,
		useCallback: Go,
		useContext: Go,
		useEffect: Go,
		useImperativeHandle: Go,
		useLayoutEffect: Go,
		useInsertionEffect: Go,
		useMemo: Go,
		useReducer: Go,
		useRef: Go,
		useState: Go,
		useDebugValue: Go,
		useDeferredValue: Go,
		useTransition: Go,
		useSyncExternalStore: Go,
		useId: Go,
		useHostTransitionStatus: Go,
		useFormState: Go,
		useActionState: Go,
		useOptimistic: Go,
		useMemoCache: Go,
		useCacheRefresh: Go,
		useEffectEvent: Go
	}, uc = {
		readContext: va,
		use: is,
		useCallback: function(e, t) {
			return es().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: va,
		useEffect: Ps,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Ms(4194308, 4, Bs.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Ms(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Ms(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = es();
			t = t === void 0 ? null : t;
			var r = e();
			if (Bo) {
				Ye(!0);
				try {
					e();
				} finally {
					Ye(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = es();
			if (n !== void 0) {
				var i = n(t);
				if (Bo) {
					Ye(!0);
					try {
						n(t);
					} finally {
						Ye(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = nc.bind(null, J, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = es();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = gs(e);
			var t = e.queue, n = rc.bind(null, J, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: Hs,
		useDeferredValue: function(e, t) {
			return Gs(es(), e, t);
		},
		useTransition: function() {
			var e = gs(!1);
			return e = qs.bind(null, J, e.queue, !0, !1), es().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = J, i = es();
			if (q) {
				if (n === void 0) throw Error(a(407));
				n = n();
			} else {
				if (n = t(), Xu === null) throw Error(a(349));
				Q & 127 || ds(r, t, n);
			}
			i.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return i.queue = o, Ps(ps.bind(null, r, o, e), [e]), r.flags |= 2048, As(9, { destroy: void 0 }, fs.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = es(), t = Xu.identifierPrefix;
			if (q) {
				var n = Wi, r = Ui;
				n = (r & ~(1 << 32 - Xe(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Vo++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = Wo++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: Qs,
		useFormState: Ts,
		useActionState: Ts,
		useOptimistic: function(e) {
			var t = es();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = ac.bind(null, J, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: as,
		useCacheRefresh: function() {
			return es().memoizedState = tc.bind(null, J);
		},
		useEffectEvent: function(e) {
			var t = es(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (X & 2) throw Error(a(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, dc = {
		readContext: va,
		use: is,
		useCallback: Us,
		useContext: va,
		useEffect: Fs,
		useImperativeHandle: Vs,
		useInsertionEffect: Rs,
		useLayoutEffect: zs,
		useMemo: Ws,
		useReducer: ss,
		useRef: js,
		useState: function() {
			return ss(os);
		},
		useDebugValue: Hs,
		useDeferredValue: function(e, t) {
			return Ks(ts(), Io.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ss(os)[0], t = ts().memoizedState;
			return [typeof e == "boolean" ? e : rs(e), t];
		},
		useSyncExternalStore: us,
		useId: $s,
		useHostTransitionStatus: Qs,
		useFormState: Es,
		useActionState: Es,
		useOptimistic: function(e, t) {
			return _s(ts(), Io, e, t);
		},
		useMemoCache: as,
		useCacheRefresh: ec,
		useEffectEvent: Ls
	}, fc = {
		readContext: va,
		use: is,
		useCallback: Us,
		useContext: va,
		useEffect: Fs,
		useImperativeHandle: Vs,
		useInsertionEffect: Rs,
		useLayoutEffect: zs,
		useMemo: Ws,
		useReducer: ls,
		useRef: js,
		useState: function() {
			return ls(os);
		},
		useDebugValue: Hs,
		useDeferredValue: function(e, t) {
			var n = ts();
			return Io === null ? Gs(n, e, t) : Ks(n, Io.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ls(os)[0], t = ts().memoizedState;
			return [typeof e == "boolean" ? e : rs(e), t];
		},
		useSyncExternalStore: us,
		useId: $s,
		useHostTransitionStatus: Qs,
		useFormState: ks,
		useActionState: ks,
		useOptimistic: function(e, t) {
			var n = ts();
			return Io === null ? (n.baseState = e, [e, n.queue.dispatch]) : _s(n, Io, e, t);
		},
		useMemoCache: as,
		useCacheRefresh: ec,
		useEffectEvent: Ls
	};
	function pc(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : S({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var mc = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = kd(), i = lo(r);
			i.payload = t, n != null && (i.callback = n), t = uo(e, i, r), t !== null && (Md(t, e, r), fo(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = kd(), i = lo(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), t = uo(e, i, r), t !== null && (Md(t, e, r), fo(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = kd(), r = lo(n);
			r.tag = 2, t != null && (r.callback = t), t = uo(e, r, n), t !== null && (Md(t, e, n), fo(t, e, n));
		}
	};
	function hc(e, t, n, r, i, a, o) {
		return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !Fr(n, r) || !Fr(i, a) : !0;
	}
	function gc(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && mc.enqueueReplaceState(t, t.state, null);
	}
	function _c(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = S({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function vc(e) {
		pi(e);
	}
	function yc(e) {
		console.error(e);
	}
	function bc(e) {
		pi(e);
	}
	function xc(e, t) {
		try {
			var n = e.onUncaughtError;
			n(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function Sc(e, t, n) {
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
	function Cc(e, t, n) {
		return n = lo(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			xc(e, t);
		}, n;
	}
	function wc(e) {
		return e = lo(e), e.tag = 3, e;
	}
	function Tc(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				Sc(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			Sc(t, n, r), typeof i != "function" && (gd === null ? gd = /* @__PURE__ */ new Set([this]) : gd.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function Ec(e, t, n, r, i) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && ha(t, n, i, !0), n = wo.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return To === null ? Wd() : n.alternate === null && rd === 0 && (rd = 3), n.flags &= -257, n.flags |= 65536, n.lanes = i, r === Ga ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), pf(e, r, i)), !1;
					case 22: return n.flags |= 65536, r === Ga ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), pf(e, r, i)), !1;
				}
				throw Error(a(435, n.tag));
			}
			return pf(e, r, i), Wd(), !1;
		}
		if (q) return t = wo.current, t === null ? (r !== ea && (t = Error(a(423), { cause: r }), sa(Fi(t, n))), e = e.current.alternate, e.flags |= 65536, i &= -i, e.lanes |= i, r = Fi(r, n), i = Cc(e.stateNode, r, i), po(e, i), rd !== 4 && (rd = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = i, r !== ea && (e = Error(a(422), { cause: r }), sa(Fi(e, n)))), !1;
		var o = Error(a(520), { cause: r });
		if (o = Fi(o, n), ld === null ? ld = [o] : ld.push(o), rd !== 4 && (rd = 2), t === null) return !0;
		r = Fi(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = i & -i, n.lanes |= e, e = Cc(n.stateNode, r, e), po(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (gd === null || !gd.has(o)))) return n.flags |= 65536, i &= -i, n.lanes |= i, i = wc(i), Tc(i, e, n, r), po(n, i), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var Dc = Error(a(461)), Oc = !1;
	function kc(e, t, n, r) {
		t.child = e === null ? ao(t, null, n, r) : io(t, e.child, n, r);
	}
	function Ac(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return _a(t), r = qo(e, t, n, o, a, i), s = Zo(), e !== null && !Oc ? (Qo(e, t, i), il(e, t, i)) : (q && s && qi(t), t.flags |= 1, kc(e, t, r, i), t.child);
	}
	function jc(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !Ei(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, Mc(e, t, a, r, i)) : (e = ki(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !al(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? Fr : n, n(o, r) && e.ref === t.ref) return il(e, t, i);
		}
		return t.flags |= 1, e = Di(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function Mc(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (Fr(a, r) && e.ref === t.ref) {
				if (Oc = !1, t.pendingProps = r = a, al(e, i)) e.flags & 131072 && (Oc = !0);
				else return t.lanes = e.lanes, il(e, t, i);
			}
		}
		return Bc(e, t, n, r, i);
	}
	function Nc(e, t, n, r) {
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
				return Fc(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && Ba(t, a === null ? null : a.cachePool), a === null ? So() : xo(t, a), Oo(t);
			else return r = t.lanes = 536870912, Fc(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && Ba(t, null), So(), ko()) : (Ba(t, a.cachePool), xo(t, a), ko(), t.memoizedState = null);
		return kc(e, t, i, n), t.child;
	}
	function Pc(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function Fc(e, t, n, r, i) {
		var a = za();
		return a = a === null ? null : {
			parent: wa._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && Ba(t, null), So(), Oo(t), e !== null && ha(e, t, r, !0), t.childLanes = i, null;
	}
	function Ic(e, t) {
		return t = Yc({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function Lc(e, t, n) {
		return io(t, e.child, null, n), e = Ic(t, t.pendingProps), e.flags |= 2, Ao(t), t.memoizedState = null, e;
	}
	function Rc(e, t, n) {
		var r = t.pendingProps, i = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (q) {
				if (r.mode === "hidden") return e = Ic(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Pc(null, e);
				if (Do(t), (e = Zi) ? (e = am(e, $i), e = e !== null && e.data === "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Hi === null ? null : {
						id: Ui,
						overflow: Wi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Mi(e), n.return = t, t.child = n, Xi = t, Zi = null)) : e = null, e === null) throw ta(t);
				return t.lanes = 536870912, null;
			}
			return Ic(t, r);
		}
		var o = e.memoizedState;
		if (o !== null) {
			var s = o.dehydrated;
			if (Do(t), i) {
				if (t.flags & 256) t.flags &= -257, t = Lc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(a(558));
			} else if (Oc || ha(e, t, n, !1), i = (n & e.childLanes) !== 0, Oc || i) {
				if (yo.current === null) {
					if (r = Xu, r !== null && (s = H(r, n), s !== 0 && s !== o.retryLane)) throw o.retryLane = s, bi(e, s), Md(r, e, s), Dc;
					Wd();
				}
				t = Lc(e, t, n);
			} else e = o.treeContext, Zi = lm(s.nextSibling), Xi = t, q = !0, Qi = null, $i = !1, e !== null && Yi(t, e), t = Ic(t, r), t.flags |= 134221824;
			return t;
		}
		return e = Di(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function zc(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(a(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function Bc(e, t, n, r, i) {
		return _a(t), n = qo(e, t, n, r, void 0, i), r = Zo(), e !== null && !Oc ? (Qo(e, t, i), il(e, t, i)) : (q && r && qi(t), t.flags |= 1, kc(e, t, n, i), t.child);
	}
	function Vc(e, t, n, r, i, a) {
		return _a(t), t.updateQueue = null, n = Yo(t, r, n, i), Jo(e), r = Zo(), e !== null && !Oc ? (Qo(e, t, a), il(e, t, a)) : (q && r && qi(t), t.flags |= 1, kc(e, t, n, a), t.child);
	}
	function Hc(e, t, n, r, i) {
		if (_a(t), t.stateNode === null) {
			var a = Ci, o = n.contextType;
			typeof o == "object" && o && (a = va(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = mc, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, so(t), o = n.contextType, a.context = typeof o == "object" && o ? va(o) : Ci, a.state = t.memoizedState, o = n.getDerivedStateFromProps, typeof o == "function" && (pc(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && mc.enqueueReplaceState(a, a.state, null), go(t, r, a, i), ho(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = _c(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = Ci, typeof u == "object" && u && (o = va(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && gc(t, a, r, o), oo = !1;
			var f = t.memoizedState;
			a.state = f, go(t, r, a, i), ho(), l = t.memoizedState, s || f !== l || oo ? (typeof d == "function" && (pc(t, n, d, r), l = t.memoizedState), (c = oo || hc(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, co(e, t), o = t.memoizedProps, u = _c(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = Ci, typeof l == "object" && l && (c = va(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && gc(t, a, r, c), oo = !1, f = t.memoizedState, a.state = f, go(t, r, a, i), ho();
			var p = t.memoizedState;
			o !== d || f !== p || oo || e !== null && e.dependencies !== null && ga(e.dependencies) ? (typeof s == "function" && (pc(t, n, s, r), p = t.memoizedState), (u = oo || hc(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && ga(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, zc(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = io(t, e.child, null, i), t.child = io(t, null, n, i)) : kc(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = il(e, t, i), e;
	}
	function Uc(e, t, n, r) {
		return aa(), t.flags |= 256, kc(e, t, n, r), t.child;
	}
	var Wc = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function Gc(e) {
		return {
			baseLanes: e,
			cachePool: Va()
		};
	}
	function Kc(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= sd), e;
	}
	function qc(e, t, n) {
		var r = t.pendingProps, i = !1, a = !!(t.flags & 128), o;
		if ((o = a) || (o = e !== null && e.memoizedState === null ? !1 : !!(jo.current & 2)), o && (i = !0, t.flags &= -129), o = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (q) {
				if (i ? Eo(t) : ko(), (e = Zi) ? (e = am(e, $i), e = e !== null && e.data !== "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Hi === null ? null : {
						id: Ui,
						overflow: Wi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Mi(e), n.return = t, t.child = n, Xi = t, Zi = null)) : e = null, e === null) throw ta(t);
				return t.lanes = sm(e) ? 32 : 536870912, null;
			}
			return a = r.children, r = r.fallback, i ? (ko(), i = t.mode, a = Yc({
				mode: "hidden",
				children: a
			}, i), r = Ai(r, i, n, null), a.return = t, r.return = t, a.sibling = r, t.child = a, r = t.child, r.memoizedState = Gc(n), r.childLanes = Kc(e, o, n), t.memoizedState = Wc, Pc(null, r)) : (Eo(t), Jc(t, a));
		}
		var s = e.memoizedState;
		if (s !== null) {
			var c = s.dehydrated;
			if (c !== null) return Zc(e, t, a, o, r, c, s, n);
		}
		return i ? (ko(), i = r.fallback, a = t.mode, s = e.child, c = s.sibling, r = Di(s, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = s.subtreeFlags & 1206910976, c === null ? (i = Ai(i, a, n, null), i.flags |= 2) : i = Di(c, i), i.return = t, r.return = t, r.sibling = i, t.child = r, Pc(null, r), r = t.child, i = e.child.memoizedState, i === null ? i = Gc(n) : (a = i.cachePool, a === null ? a = Va() : (s = wa._currentValue, a = a.parent === s ? a : {
			parent: s,
			pool: s
		}), i = {
			baseLanes: i.baseLanes | n,
			cachePool: a
		}), r.memoizedState = i, r.childLanes = Kc(e, o, n), t.memoizedState = Wc, Pc(e.child, r)) : (Eo(t), n = e.child, e = n.sibling, n = Di(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && (o = t.deletions, o === null ? (t.deletions = [e], t.flags |= 16) : o.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function Jc(e, t) {
		return t = Yc({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function Yc(e, t) {
		return e = Ti(22, e, null, t), e.lanes = 0, e;
	}
	function Xc(e, t, n) {
		return io(t, e.child, null, n), e = Jc(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function Zc(e, t, n, r, i, o, s, c) {
		if (n) return t.flags & 256 ? (Eo(t), t.flags &= -257, Xc(e, t, c)) : t.memoizedState === null ? (ko(), o = i.fallback, s = t.mode, i = Yc({
			mode: "visible",
			children: i.children
		}, s), o = Ai(o, s, c, null), o.flags |= 2, i.return = t, o.return = t, i.sibling = o, t.child = i, io(t, e.child, null, c), i = t.child, i.memoizedState = Gc(c), i.childLanes = Kc(e, r, c), t.memoizedState = Wc, Pc(null, i)) : (ko(), t.child = e.child, t.flags |= 128, null);
		if (Eo(t), sm(o)) {
			if (r = o.nextSibling && o.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (i = Error(a(419)), i.stack = "", i.digest = r, sa({
				value: i,
				source: null,
				stack: null
			})), Xc(e, t, c);
		}
		if (Oc || ha(e, t, c, !1), r = (c & e.childLanes) !== 0, Oc || r) {
			if (yo.current !== null) return Xc(e, t, c);
			if (r = Xu, r !== null && (i = H(r, c), i !== 0 && i !== s.retryLane)) throw s.retryLane = i, bi(e, i), Md(r, e, i), Dc;
			return om(o) || Wd(), Xc(e, t, c);
		}
		return om(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, Zi = lm(o.nextSibling), Xi = t, q = !0, Qi = null, $i = !1, e !== null && Yi(t, e), t = Jc(t, i.children), t.flags |= 134221824, t);
	}
	function Qc(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), pa(e.return, t, n);
	}
	function $c(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && Po(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function el(e, t, n, r, i, a) {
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
	function tl(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function nl(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = jo.current;
		if (t.flags & 128) return Mo(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, Mo(t, o), i === "backwards" && e !== null ? (tl(e), kc(e, t, r, n), tl(e)) : kc(e, t, r, n), r = q ? zi : 0, !s && e !== null && e.flags & 128) a: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && Qc(e, n, t);
			else if (e.tag === 19) Qc(e, n, t);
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
				n = $c(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, tl(t)), el(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if (e = i.alternate, e !== null && Po(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				el(t, !0, n, null, a, r);
				break;
			case "together":
				el(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: n = $c(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), el(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function rl(e, t, n) {
		var r = t.pendingProps;
		return da(t, t.type, r.value), kc(e, t, r.children, n), t.child;
	}
	function il(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), id |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (ha(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(a(153));
		if (t.child !== null) {
			for (e = t.child, n = Di(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = Di(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function al(e, t) {
		return (e.lanes & t) !== 0 || (e = e.dependencies, !!(e !== null && ga(e)));
	}
	function ol(e, t, n) {
		switch (t.tag) {
			case 3:
				Te(t, t.stateNode.containerInfo), da(t, wa, e.memoizedState.cache), aa();
				break;
			case 27:
			case 5:
				De(t);
				break;
			case 4:
				Te(t, t.stateNode.containerInfo);
				break;
			case 10:
				da(t, t.type, t.memoizedProps.value);
				break;
			case 31:
				if (t.memoizedState !== null) return t.flags |= 128, Do(t), null;
				break;
			case 13:
				var r = t.memoizedState;
				if (r !== null) {
					if (r.dehydrated !== null) return Eo(t), t.flags |= 128, null;
					r = ha(e, t, n, !1);
					var i = t.child.childLanes;
					return r || (n & i) !== 0 ? qc(e, t, n) : (Eo(t), e = il(e, t, n), e === null ? null : e.sibling);
				}
				Eo(t);
				break;
			case 19:
				if (t.flags & 128) return nl(e, t, n);
				if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (ha(e, t, n, !1), (n & t.childLanes) !== 0), i) {
					if (r) return nl(e, t, n);
					t.flags |= 128;
				}
				if (i = t.memoizedState, i !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), Mo(t, jo.current), r) break;
				return null;
			case 22: return t.lanes = 0, Nc(e, t, n, t.pendingProps);
			case 24: da(t, wa, e.memoizedState.cache);
		}
		return il(e, t, n);
	}
	function sl(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) Oc = !0;
			else {
				if (!al(e, n) && !(t.flags & 128)) return Oc = !1, ol(e, t, n);
				Oc = !!(e.flags & 131072);
			}
		} else Oc = !1, q && t.flags & 1048576 && Ki(t, zi, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				a: {
					var r = t.pendingProps;
					if (e = Ja(t.elementType), t.type = e, typeof e == "function") Ei(e) ? (r = _c(e, r), t.tag = 1, t = Hc(null, t, e, r, n)) : (t.tag = 0, t = Bc(null, t, e, r, n));
					else {
						if (e != null) {
							var i = e.$$typeof;
							if (i === ie) {
								t.tag = 11, t = Ac(null, t, e, r, n);
								break a;
							}
							if (i === se) {
								t.tag = 14, t = jc(null, t, e, r, n);
								break a;
							}
							if (i === k) {
								t.tag = 10, t.type = e, t = rl(null, t, n);
								break a;
							}
						}
						throw t = _e(e) || e, Error(a(306, t, ""));
					}
				}
				return t;
			case 0: return Bc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, i = _c(r, t.pendingProps), Hc(e, t, r, i, n);
			case 3:
				a: {
					if (Te(t, t.stateNode.containerInfo), e === null) throw Error(a(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					i = o.element, co(e, t), go(t, r, null, n);
					var s = t.memoizedState;
					if (r = s.cache, da(t, wa, r), r !== o.cache && ma(t, [wa], n, !0), ho(), r = s.element, o.isDehydrated) {
						if (o = {
							element: r,
							isDehydrated: !1,
							cache: s.cache
						}, t.updateQueue.baseState = o, t.memoizedState = o, t.flags & 256) {
							t = Uc(e, t, r, n);
							break a;
						}
						if (r !== i) {
							i = Fi(Error(a(424)), t), sa(i), t = Uc(e, t, r, n);
							break a;
						}
						switch (e = t.stateNode.containerInfo, e.nodeType) {
							case 9:
								e = e.body;
								break;
							default: e = e.nodeName === "HTML" ? e.ownerDocument.body : e;
						}
						for (Zi = lm(e.firstChild), Xi = t, q = !0, Qi = null, $i = !0, n = ao(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 134221824, n = n.sibling;
					} else {
						if (aa(), r === i) {
							t = il(e, t, n);
							break a;
						}
						kc(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return zc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : q || (t.stateNode = fp(t.type, t.pendingProps, we.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return De(t), e === null && q && (r = t.stateNode = hm(t.type, t.pendingProps, we.current), Xi = t, $i = !0, i = Zi, Sp(t.type) ? (um = i, Zi = lm(r.firstChild)) : Zi = i), kc(e, t, t.pendingProps.children, n), zc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && q && ((i = r = Zi) && (r = rm(r, t.type, t.pendingProps, $i), r === null ? i = !1 : (t.stateNode = r, Xi = t, Zi = lm(r.firstChild), $i = !1, i = !0)), i || ta(t)), De(t), i = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, pp(i, o) ? r = null : s !== null && pp(i, s) && (t.flags |= 32), t.memoizedState !== null && (i = qo(e, t, Xo, null, null, n), sh._currentValue = i), zc(e, t), kc(e, t, r, n), t.child;
			case 6: return e === null && q && ((e = n = Zi) && (n = im(n, t.pendingProps, $i), n === null ? e = !1 : (t.stateNode = n, Xi = t, Zi = null, e = !0)), e || ta(t)), null;
			case 13: return qc(e, t, n);
			case 4: return Te(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = io(t, null, r, n) : kc(e, t, r, n), t.child;
			case 11: return Ac(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, zc(e, t), kc(e, t, r, n), t.child;
			case 8: return kc(e, t, t.pendingProps.children, n), t.child;
			case 12: return kc(e, t, t.pendingProps.children, n), t.child;
			case 10: return rl(e, t, n);
			case 9: return i = t.type._context, r = t.pendingProps.children, _a(t), i = va(i), r = r(i), t.flags |= 1, kc(e, t, r, n), t.child;
			case 14: return jc(e, t, t.type, t.pendingProps, n);
			case 15: return Mc(e, t, t.type, t.pendingProps, n);
			case 19: return nl(e, t, n);
			case 31: return Rc(e, t, n);
			case 22: return Nc(e, t, n, t.pendingProps);
			case 24: return _a(t), r = va(wa), e === null ? (i = za(), i === null && (i = Xu, o = Ta(), i.pooledCache = o, o.refCount++, o !== null && (i.pooledCacheLanes |= n), i = o), t.memoizedState = {
				parent: r,
				cache: i
			}, so(t), da(t, wa, i)) : ((e.lanes & n) !== 0 && (co(e, t), go(t, null, null, n), ho()), i = e.memoizedState, o = t.memoizedState, i.parent === r ? (r = o.cache, da(t, wa, r), r !== i.cache && ma(t, [wa], n, !0)) : (i = {
				parent: r,
				cache: r
			}, t.memoizedState = i, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = i), da(t, wa, r))), kc(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : q && qi(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : zc(e, t), kc(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(a(156, t.tag));
	}
	function cl(e) {
		e.flags |= 4;
	}
	function ll(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? Jm(t, r) : Jm(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (Vd()) e.flags |= 8192;
				else throw Ya = Ga, Ua;
			}
		} else e.flags &= -16777217;
	}
	function ul(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !Ym(t)) {
			if (Vd()) e.flags |= 8192;
			else throw Ya = Ga, Ua;
		}
	}
	function dl(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : st(), e.lanes |= t, cd |= t);
	}
	function fl(e, t) {
		if (!q) switch (e.tailMode) {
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
	function pl(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 1206910976, r |= i.flags & 1206910976, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function ml(e, t, n) {
		var r = t.pendingProps;
		switch (Ji(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14: return pl(t), null;
			case 1: return pl(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), fa(wa), Ee(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (ia(t) ? cl(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, oa())), pl(t), null;
			case 26:
				var i = t.type, o = t.memoizedState;
				return e === null ? (cl(t), o === null ? (pl(t), ll(t, i, null, r, n)) : (pl(t), ul(t, o))) : o ? o === e.memoizedState ? (pl(t), t.flags &= -16777217) : (cl(t), pl(t), ul(t, o)) : (e = e.memoizedProps, e !== r && cl(t), pl(t), ll(t, i, e, r, n)), null;
			case 27:
				if (Oe(t), n = we.current, i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && cl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return pl(t), t.subtreeFlags &= -33554433, null;
					}
					e = Se.current, ia(t) ? na(t, e) : (e = hm(i, r, n), t.stateNode = e, cl(t));
				}
				return pl(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (Oe(t), i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && cl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(a(166));
						return pl(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = Se.current, ia(t)) na(t, o);
					else {
						var s = lp(we.current);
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
						o[gt] = t, o[U] = r;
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
						r && cl(t);
					}
				}
				return pl(t), t.subtreeFlags &= -33554433, ll(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && cl(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(a(166));
					if (e = we.current, ia(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, i = Xi, i !== null) switch (i.tag) {
							case 27:
							case 5: r = i.memoizedProps;
						}
						e[gt] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || $f(e.nodeValue, n)), e || ta(t, !0);
					} else e = lp(e).createTextNode(r), e[gt] = t, t.stateNode = e;
				}
				return pl(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = ia(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(a(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(a(557));
							e[gt] = t;
						} else aa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						pl(t), e = !1;
					} else n = oa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (Ao(t), t) : (Ao(t), null);
					if (t.flags & 128) throw Error(a(558));
				}
				return pl(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (i = ia(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!i) throw Error(a(318));
							if (i = t.memoizedState, i = i === null ? null : i.dehydrated, !i) throw Error(a(317));
							i[gt] = t;
						} else aa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						pl(t), i = !1;
					} else i = oa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = i), i = !0;
					if (!i) return t.flags & 256 ? (Ao(t), t) : (Ao(t), null);
				}
				return Ao(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, i = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (i = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== i && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), dl(t, t.updateQueue), pl(t), null);
			case 4: return Ee(), e === null && Uf(t.stateNode.containerInfo), t.flags |= 67108864, pl(t), null;
			case 10: return fa(t.type), pl(t), null;
			case 19:
				if (No(t), r = t.memoizedState, r === null) return pl(t), null;
				if (i = !!(t.flags & 128), o = r.rendering, o === null) {
					if (i) fl(r, !1);
					else {
						if (rd !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (o = Po(e), o !== null) {
								for (t.flags |= 128, fl(r, !1), e = o.updateQueue, t.updateQueue = e, dl(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Oi(n, e), n = n.sibling;
								return Mo(t, jo.current & 1 | 2), q && Gi(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && Be() > md && (t.flags |= 128, i = !0, fl(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!i) {
						if (e = Po(o), e !== null) {
							if (t.flags |= 128, i = !0, e = e.updateQueue, t.updateQueue = e, dl(t, e), fl(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !q) return pl(t), null;
						} else 2 * Be() - r.renderingStartTime > md && n !== 536870912 && (t.flags |= 128, i = !0, fl(r, !1), t.lanes = 4194304);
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
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = Be(), e.sibling = null, o = jo.current, o = i ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || q ? Mo(t, o) : (n = o, P(wo, t), P(jo, n), To === null && (To = t)), q && Gi(t, r.treeForkCount), e;
				}
				return pl(t), null;
			case 22:
			case 23: return Ao(t), Co(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (pl(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : pl(t), n = t.updateQueue, n !== null && dl(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && N(Ra), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), fa(wa), pl(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, pl(t), null;
		}
		throw Error(a(156, t.tag));
	}
	function hl(e, t) {
		switch (Ji(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return fa(wa), Ee(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return Oe(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (Ao(t), t.alternate === null) throw Error(a(340));
					aa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (Ao(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(a(340));
					aa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return No(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return Ee(), null;
			case 10: return fa(t.type), null;
			case 22:
			case 23: return Ao(t), Co(), e !== null && N(Ra), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return fa(wa), null;
			case 25: return null;
			default: return null;
		}
	}
	function gl(e, t) {
		switch (Ji(t), t.tag) {
			case 3:
				fa(wa), Ee();
				break;
			case 26:
			case 27:
			case 5:
				Oe(t);
				break;
			case 4:
				Ee();
				break;
			case 31:
				t.memoizedState !== null && Ao(t);
				break;
			case 13:
				Ao(t);
				break;
			case 19:
				No(t);
				break;
			case 10:
				fa(t.type);
				break;
			case 22:
			case 23:
				Ao(t), Co(), e !== null && N(Ra);
				break;
			case 24: fa(wa);
		}
	}
	function _l(e, t) {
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
			ff(t, t.return, e);
		}
	}
	function vl(e, t, n) {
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
								ff(i, c, e);
							}
						}
					}
					r = r.next;
				} while (r !== a);
			}
		} catch (e) {
			ff(t, t.return, e);
		}
	}
	function yl(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				vo(t, n);
			} catch (t) {
				ff(e, e.return, t);
			}
		}
	}
	function bl(e, t, n) {
		n.props = _c(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			ff(e, t, n);
		}
	}
	function xl(e, t) {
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
						var i = e.stateNode, a = ui(e.memoizedProps, i);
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
			ff(e, t, n);
		}
	}
	function Sl(e, t) {
		var n = e.ref, r = e.refCleanup;
		if (n !== null) {
			if (typeof r == "function") try {
				r();
			} catch (n) {
				ff(e, t, n);
			} finally {
				e.refCleanup = null, e = e.alternate, e != null && (e.refCleanup = null);
			}
			else if (typeof n == "function") try {
				n(null);
			} catch (n) {
				ff(e, t, n);
			}
			else n.current = null;
		}
	}
	function Cl(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) em(e.stateNode, t[n]);
	}
	function wl(e) {
		for (var t = e.return; t !== null && (Dl(t) && em(e.stateNode, t.stateNode), !El(t));) t = t.return;
	}
	function Tl(e) {
		for (var t = e.return; t !== null && (Dl(t) && tm(e.stateNode, t.stateNode), !El(t));) t = t.return;
	}
	function El(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function Dl(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function Ol(e) {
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
			ff(e, e.return, t);
		}
	}
	function kl(e, t, n) {
		try {
			var r = e.stateNode;
			ip(r, e.type, n, t), r[U] = t;
		} catch (t) {
			ff(e, e.return, t);
		}
	}
	function Al(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && Sp(e.type) || e.tag === 4;
	}
	function jl(e) {
		a: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || Al(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && Sp(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue a;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function Ml(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = dn)), Cl(e, r), W = !0;
		else if (i !== 4 && (i === 27 && (Cl(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Ml(e, t, n, r), e = e.sibling; e !== null;) Ml(e, t, n, r), e = e.sibling;
	}
	function Nl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), Cl(e, r), W = !0;
		else if (i !== 4 && (i === 27 && (Cl(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Nl(e, t, n, r), e = e.sibling; e !== null;) Nl(e, t, n, r), e = e.sibling;
	}
	function Pl(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[gt] = e, t[U] = n;
		} catch (t) {
			ff(e, e.return, t);
		}
	}
	var Fl = !1, Il = null;
	function Ll(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (Fl = !0);
	}
	var Rl = null;
	function zl() {
		var e = Rl;
		return Rl = null, e;
	}
	var Bl = 0;
	function Vl(e, t, n, r, i) {
		return Bl = 0, Hl(e.child, t, n, r, i);
	}
	function Hl(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = Op(o);
					r.push(s), s.view && (a = !0);
				} else a || Op(o).view && (a = !0);
				Fl = !0, Tp(o, Bl === 0 ? t : t + "_" + Bl, n), Bl++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || Hl(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function Ul(e, t) {
		for (; e !== null;) e.tag === 5 ? Ep(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || Ul(e.child, t), e = e.sibling;
	}
	function Wl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (Wl(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(a(544));
				var n = t.name;
				t = fi(t.default, t.share), t !== "none" && (Vl(e, n, t, null, !1) || Ul(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function Gl(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = ui(r, n), a = fi(r.default, n.paired ? r.share : r.enter);
			a === "none" ? Wl(e) : Vl(e, i, a, null, !1) ? (Wl(e), n.paired || t || jd(e, r.onEnter)) : Ul(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Gl(e, t), e = e.sibling;
		else Wl(e);
	}
	function Kl(e) {
		if (Il !== null && Il.size !== 0) {
			var t = Il;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = fi(n.default, n.share);
								if (a !== "none" && (Vl(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, jd(e, n.onShare)) : Ul(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					Kl(e);
				}
				e = e.sibling;
			}
		}
	}
	function ql(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = ui(t, e.stateNode), r = Il === null ? void 0 : Il.get(n), i = fi(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (Vl(e, n, i, null, !1) ? r === void 0 ? jd(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, Il.delete(n), jd(e, t.onShare)) : Ul(e.child, !1)), Il !== null && Kl(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) ql(e), e = e.sibling;
		else Il !== null && Kl(e);
	}
	function Jl(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = ui(t, e.stateNode);
				t = fi(t.default, t.update), e.flags &= -5, t !== "none" && Vl(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && Jl(e);
			e = e.sibling;
		}
	}
	function Yl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, Ul(e.child, !1));
				}
				Yl(e);
			}
			e = e.sibling;
		}
	}
	function Xl(e) {
		if (e.tag === 30) e.stateNode.paired = null, Ul(e.child, !1), Yl(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Xl(e), e = e.sibling;
		else Yl(e);
	}
	function Zl(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? Ul(e.child, !1) : e.subtreeFlags & 33554432 && Zl(e), e = e.sibling;
	}
	function Ql(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && Bl < a.length) {
					var l = a[Bl], u = Op(c);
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
				e.flags & 4 && Tp(c, Bl === 0 ? n : n + "_" + Bl, i), s && e.flags & 4 || (Rl === null && (Rl = []), Rl.push(c, Bl === 0 ? r : r + "_" + Bl, t.memoizedProps)), Bl++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : Ql(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function $l(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = ui(n, r), a = fi(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(kp);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				Bl = 0, i = Ql(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || jd(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && $l(e, t);
			e = e.sibling;
		}
	}
	var eu = !1, Y = !1, tu = !1, nu = !1, ru = typeof WeakSet == "function" ? WeakSet : Set, iu = null, au = !1, ou = !1, su = !1, cu = !1;
	function lu(e, t, n) {
		if (e = e.containerInfo, sp = gh, e = Br(e), Vr(e)) {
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
		}, gh = !1, n = (n & 335544064) === n, iu = t, t = n ? 9270 : 1024; iu !== null;) {
			if (e = iu, n && (r = e.deletions, r !== null)) for (a = 0; a < r.length; a++) n && ql(r[a]);
			if (e.alternate === null && e.flags & 2) n && Ll(e), uu(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && ql(r), uu(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && Ll(e), uu(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, iu = r) : (n && Jl(e), uu(n));
			}
		}
		Il = null;
	}
	function uu(e) {
		for (; iu !== null;) {
			var t = iu, n = e, r = t.alternate, i = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (i & 1024 && r !== null) {
						n = void 0, i = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = _c(t.type, i);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							ff(t, t.return, e);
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
					n && r !== null && (n = ui(r.memoizedProps, r.stateNode), i = t.memoizedProps, i = fi(i.default, i.update), i !== "none" && Vl(r, n, i, r.memoizedState = [], !0));
					break;
				default: if (i & 1024) throw Error(a(163));
			}
			if (r = t.sibling, r !== null) {
				r.return = t.return, iu = r;
				break;
			}
			iu = t.return;
		}
	}
	function du(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				ju(e, n), r & 4 && _l(5, n);
				break;
			case 1:
				if (ju(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						ff(n, n.return, e);
					}
					else {
						var i = _c(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							ff(n, n.return, e);
						}
					}
				}
				r & 64 && yl(n), r & 512 && xl(n, n.return);
				break;
			case 3:
				if (ju(e, n), r & 64 && (e = n.updateQueue, e !== null)) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
							t = n.child.stateNode;
							break;
						case 1: t = n.child.stateNode;
					}
					try {
						vo(e, t);
					} catch (e) {
						ff(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && Pl(n);
			case 26:
			case 5:
				ju(e, n), t === null && r & 4 && Ol(n), r & 512 && xl(n, n.return);
				break;
			case 12:
				ju(e, n);
				break;
			case 31:
				ju(e, n), r & 4 && bu(e, n);
				break;
			case 13:
				ju(e, n), r & 4 && xu(e, n), r & 64 && (e = n.memoizedState, e !== null && (e = e.dehydrated, e !== null && (n = gf.bind(null, n), cm(e, n))));
				break;
			case 22:
				if (r = n.memoizedState !== null || eu, !r) {
					var a = t !== null && t.memoizedState !== null || Y;
					t = eu, i = Y, eu = r, (Y = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), Nu(e, n, r)) : ju(e, n), eu = t, Y = i;
				}
				break;
			case 30:
				ju(e, n), r & 512 && xl(n, n.return);
				break;
			case 7: r & 512 && xl(n, n.return);
			default: ju(e, n);
		}
	}
	function fu(e, t) {
		for (e = e.child; e !== null;) pu(e, t), e = e.sibling;
	}
	function pu(e, t) {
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
					ff(e, e.return, t);
				}
				mu(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, W = !0;
				} catch (t) {
					ff(e, e.return, t);
				}
				break;
			case 18:
				try {
					var s = e.stateNode;
					t ? wp(s, !0) : wp(e.stateNode, !1);
				} catch (t) {
					ff(e, e.return, t);
				}
				break;
			case 22:
			case 23:
				e.memoizedState === null && fu(e, t);
				break;
			default: fu(e, t);
		}
	}
	function mu(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			a: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						pu(n, r);
						break a;
					case 22:
						n.memoizedState === null && mu(n, r);
						break a;
					default: mu(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function hu(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, hu(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && wt(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var gu = null, _u = !1;
	function vu(e, t, n) {
		for (n = n.child; n !== null;) yu(e, t, n), n = n.sibling;
	}
	function yu(e, t, n) {
		if (Je && typeof Je.onCommitFiberUnmount == "function") try {
			Je.onCommitFiberUnmount(qe, n);
		} catch {}
		switch (n.tag) {
			case 26:
				Y || Sl(n, t), vu(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !Y && (n = n.stateNode, n.parentNode.removeChild(n));
				break;
			case 27:
				Y || Sl(n, t), Tl(n);
				var r = gu, i = _u;
				Sp(n.type) && (gu = n.stateNode, _u = !1), vu(e, t, n), gm(n.stateNode, n.type, n.memoizedProps), gu = r, _u = i;
				break;
			case 5: Y || Sl(n, t), Tl(n);
			case 6:
				if (n.tag === 6 && Tl(n), r = gu, i = _u, gu = null, vu(e, t, n), gu = r, _u = i, gu !== null) {
					if (_u) try {
						(gu.nodeType === 9 ? gu.body : gu.nodeName === "HTML" ? gu.ownerDocument.body : gu).removeChild(n.stateNode), W = !0;
					} catch (e) {
						ff(n, t, e);
					}
					else try {
						gu.removeChild(n.stateNode), W = !0;
					} catch (e) {
						ff(n, t, e);
					}
				}
				break;
			case 18:
				gu !== null && (_u ? (e = gu, Cp(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), Hh(e)) : Cp(gu, n.stateNode));
				break;
			case 4:
				r = gu, i = _u, gu = n.stateNode.containerInfo, _u = !0, vu(e, t, n), gu = r, _u = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				vl(2, n, t), Y || vl(4, n, t), vu(e, t, n);
				break;
			case 1:
				Y || (Sl(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function" && bl(n, t, r)), vu(e, t, n);
				break;
			case 21:
				vu(e, t, n);
				break;
			case 22:
				Y = (r = Y) || n.memoizedState !== null, vu(e, t, n), Y = r;
				break;
			case 30:
				Sl(n, t), vu(e, t, n);
				break;
			case 7:
				Y || Sl(n, t), vu(e, t, n);
				break;
			default: vu(e, t, n);
		}
	}
	function bu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null))) {
			e = e.dehydrated;
			try {
				Hh(e);
			} catch (e) {
				ff(t, t.return, e);
			}
		}
	}
	function xu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null && (e = e.dehydrated, e !== null)))) try {
			Hh(e);
		} catch (e) {
			ff(t, t.return, e);
		}
	}
	function Su(e) {
		switch (e.tag) {
			case 31:
			case 13:
			case 19:
				var t = e.stateNode;
				return t === null && (t = e.stateNode = new ru()), t;
			case 22: return e = e.stateNode, t = e._retryCache, t === null && (t = e._retryCache = new ru()), t;
			default: throw Error(a(435, e.tag));
		}
	}
	function Cu(e, t) {
		var n = Su(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = _f.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function wu(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var i = 0; i < r.length; i++) {
			var o = r[i], s = e, c = t, l = c;
			a: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (Sp(l.type)) {
							gu = l.stateNode, _u = !1;
							break a;
						}
						break;
					case 5:
						gu = l.stateNode, _u = !1;
						break a;
					case 3:
					case 4:
						gu = l.stateNode.containerInfo, _u = !0;
						break a;
				}
				l = l.return;
			}
			if (gu === null) throw Error(a(160));
			yu(s, c, o), gu = null, _u = !1, s = o.alternate, s !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) Eu(t, e, n), t = t.sibling;
	}
	var Tu = null;
	function Eu(e, t, n) {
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
				wu(t, e, n), Du(e), i & 4 && (vl(3, e, e.return), _l(3, e), vl(5, e, e.return));
				break;
			case 1:
				wu(t, e, n), Du(e), i & 512 && (Y || r === null || Sl(r, r.return)), i & 64 && eu && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (o = Tu, wu(t, e, n), Du(e), i & 512 && (Y || r === null || Sl(r, r.return)), i & 4) {
					if (i = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (eu) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, i = o.ownerDocument || o;
										b: switch (t) {
											case "title":
												r = i.getElementsByTagName("title")[0], (!r || r[St] || r[gt] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = i.createElement(t), i.head.insertBefore(r, i.querySelector("head > title"))), np(r, t, n), r[gt] = e, kt(r), t = r;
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
										r[gt] = e, kt(r), t = r;
									}
									e.stateNode = t;
								}
							} else eu || Km(o, e.type, e.stateNode);
						} else e.stateNode = Bm(o, n, e.memoizedProps);
					} else i === n ? n === null && e.stateNode !== null && kl(e, e.memoizedProps, r.memoizedProps) : (i === null ? (t = r.stateNode, t === null || Y || t.parentNode.removeChild(t)) : i.count--, n === null ? eu || Km(o, e.type, e.stateNode) : Bm(o, n, e.memoizedProps));
				}
				break;
			case 27:
				wu(t, e, n), Du(e), i & 512 && (Y || r === null || Sl(r, r.return)), r !== null && i & 4 && kl(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = tu, tu = !1, wu(t, e, n), tu = o, Du(e), i & 512 && (Y || r === null || Sl(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						nn(t, ""), W = !0;
					} catch (t) {
						ff(e, e.return, t);
					}
				}
				i & 4 && e.stateNode != null && (t = e.memoizedProps, kl(e, t, r === null ? t : r.memoizedProps)), i & 1024 && (nu = !0);
				break;
			case 6:
				if (wu(t, e, n), Du(e), i & 4) {
					if (e.stateNode === null) throw Error(a(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, W = !0;
					} catch (t) {
						ff(e, e.return, t);
					}
				}
				break;
			case 3:
				if (W = !1, Wm = null, o = Tu, Tu = bm(t.containerInfo), wu(t, e, n), Tu = o, Du(e), i & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					ff(e, e.return, t);
				}
				nu && (nu = !1, Ou(e)), W = !1;
				break;
			case 4:
				i = tu, tu = eu, r = zt(), o = Tu, Tu = bm(e.stateNode.containerInfo), wu(t, e, n), Du(e), Tu = o, W && ou && (su = !0), W = r, tu = i;
				break;
			case 12:
				wu(t, e, n), Du(e);
				break;
			case 31:
				wu(t, e, n), Du(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 13:
				wu(t, e, n), Du(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (fd = Be()), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = eu, l = Y, u = tu;
				eu = c || o, tu = u || o, Y = l || s, wu(t, e, n), Y = l, tu = u, eu = c, Du(e), i & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || eu || Y || (t = s || Y, n = eu, r = Y, eu = o || eu, Y = t, Mu(e, 2), eu = n, Y = r), !o && tu || fu(e, o)), i & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, Cu(e, n))));
				break;
			case 19:
				wu(t, e, n), Du(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 30:
				i & 512 && (Y || r === null || Sl(r, r.return)), i = zt(), o = ou, s = (n & 335544064) === n, c = e.memoizedProps, ou = s && fi(c.default, c.update) !== "none", wu(t, e, n), Du(e), s && r !== null && W && (e.flags |= 4), ou = o, W = i;
				break;
			case 21: break;
			case 7: i & 512 && (Y || r === null || Sl(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: wu(t, e, n), Du(e);
		}
	}
	function Du(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (Al(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var i = e.return; i !== null;) {
					if (Dl(i)) {
						var o = i.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (El(i)) break;
					i = i.return;
				}
				var s = r;
				if (n == null) throw Error(a(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						Nl(e, jl(e), c, s);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (nn(l, ""), n.flags &= -33), Nl(e, jl(e), l, s);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						Ml(e, jl(e), u, s);
						break;
					default: throw Error(a(161));
				}
			} catch (t) {
				ff(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function Ou(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			Ou(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, gh = !0, t.reset(), gh = !1), e = e.sibling;
		}
	}
	function ku(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) Au(t, e), t = t.sibling;
		else $l(t, !1);
	}
	function Au(e, t) {
		var n = e.alternate;
		if (n === null) Gl(e, !1);
		else switch (e.tag) {
			case 3:
				if (cu = au = !1, zl(), ku(t, e), !au && !su) {
					if (e = Rl, e !== null) for (var r = 0; r < e.length; r += 3) {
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
					})), cu = !0;
				}
				Rl = null;
				break;
			case 5:
				ku(t, e);
				break;
			case 4:
				r = au, au = !1, ku(t, e), au && (su = !0), au = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? ku(t, e) : Gl(e, !1));
				break;
			case 30:
				r = au, i = zl(), au = !1, ku(t, e), au && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = ui(a, o), o = ui(n.memoizedProps, o);
				var s = fi(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, Bl = 0, t = Ql(e, n, t, o, s, a, !0), Bl !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (jd(e, e.memoizedProps.onUpdate), Rl = i) : i !== null && (i.push.apply(i, Rl), Rl = i), au = e.flags & 32 ? !0 : r;
				break;
			default: ku(t, e);
		}
	}
	function ju(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) du(e, t.alternate, t), t = t.sibling;
	}
	function Mu(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					vl(4, n, n.return), Mu(n, r);
					break;
				case 1:
					Sl(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && bl(n, n.return, i), Mu(n, r);
					break;
				case 27: r & 2 && gm(n.stateNode, n.type, n.memoizedProps);
				case 5:
					Sl(n, n.return), n.tag !== 5 && n.tag !== 27 || Tl(n), Mu(n, r);
					break;
				case 6:
					Tl(n);
					break;
				case 26:
					Sl(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || Y || i.parentNode.removeChild(i), Mu(n, r);
					break;
				case 22:
					n.memoizedState === null && Mu(n, r);
					break;
				case 30:
					Sl(n, n.return), Mu(n, r);
					break;
				case 7: Sl(n, n.return);
				default: Mu(n, r);
			}
			e = e.sibling;
		}
	}
	function Nu(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					Nu(i, a, n), _l(4, a);
					break;
				case 1:
					if (Nu(i, a, n), r = a, i = r.stateNode, typeof i.componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						ff(r, r.return, e);
					}
					if (r = a, i = r.updateQueue, i !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) _o(l[i], c);
						} catch (e) {
							ff(r, r.return, e);
						}
					}
					s && o & 64 && yl(a), xl(a, a.return);
					break;
				case 27: n & 2 && Pl(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || wl(a), Nu(i, a, n), s && r === null && o & 4 && Ol(a), xl(a, a.return);
					break;
				case 6:
					wl(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || eu || Km(bm(c.ownerDocument), a.type, c), Nu(i, a, n), s && r === null && o & 4 && Ol(a), xl(a, a.return);
					break;
				case 12:
					Nu(i, a, n);
					break;
				case 31:
					Nu(i, a, n), s && o & 4 && bu(i, a);
					break;
				case 13:
					Nu(i, a, n), s && o & 4 && xu(i, a);
					break;
				case 22:
					a.memoizedState === null && Nu(i, a, n), xl(a, a.return);
					break;
				case 30:
					Nu(i, a, n), xl(a, a.return);
					break;
				case 7: xl(a, a.return);
				default: Nu(i, a, n);
			}
			t = t.sibling;
		}
	}
	function Pu(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && Ea(n));
	}
	function Fu(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== e && (t.refCount++, e != null && Ea(e));
	}
	function Iu(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) Lu(e, t, n, r), t = t.sibling;
		else i && Zl(t);
	}
	function Lu(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && Xl(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				Iu(e, t, n, r), a & 2048 && _l(9, t);
				break;
			case 1:
				Iu(e, t, n, r);
				break;
			case 3:
				Iu(e, t, n, r), i && cu && (e = e.containerInfo, e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, e.style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), e = e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== a && (t.refCount++, a != null && Ea(a)));
				break;
			case 12:
				if (a & 2048) {
					Iu(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						ff(t, t.return, e);
					}
				} else Iu(e, t, n, r);
				break;
			case 31:
				Iu(e, t, n, r);
				break;
			case 13:
				Iu(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && Xl(t), o._visibility & 2 ? Iu(e, t, n, r) : (o._visibility |= 2, Ru(e, t, n, r, !!(t.subtreeFlags & 10256) || !1))) : (i && s !== null && s.memoizedState === null && Xl(s), o._visibility & 2 ? Iu(e, t, n, r) : zu(e, t)), a & 2048 && Pu(s, t);
				break;
			case 24:
				Iu(e, t, n, r), a & 2048 && Fu(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate, a !== null && (Ul(a.child, !0), Ul(t.child, !0))), Iu(e, t, n, r);
				break;
			default: Iu(e, t, n, r);
		}
	}
	function Ru(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256) || !1, t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					Ru(a, o, s, c, i), _l(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, Ru(a, o, s, c, i)) : u._visibility & 2 ? Ru(a, o, s, c, i) : zu(a, o), i && l & 2048 && Pu(o.alternate, o);
					break;
				case 24:
					Ru(a, o, s, c, i), i && l & 2048 && Fu(o.alternate, o);
					break;
				default: Ru(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function zu(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					zu(n, r), i & 2048 && Pu(r.alternate, r);
					break;
				case 24:
					zu(n, r), i & 2048 && Fu(r.alternate, r);
					break;
				default: zu(n, r);
			}
			t = t.sibling;
		}
	}
	var Bu = 8192;
	function Vu(e, t, n) {
		if (e.subtreeFlags & Bu) for (e = e.child; e !== null;) Hu(e, t, n), e = e.sibling;
	}
	function Hu(e, t, n) {
		switch (e.tag) {
			case 26:
				Vu(e, t, n), e.flags & Bu && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && Zm(n, e)) : Qm(n, Tu, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				Vu(e, t, n), e.flags & Bu && (e = e.stateNode, (t & 335544128) === t && Zm(n, e));
				break;
			case 3:
			case 4:
				var r = Tu;
				Tu = bm(e.stateNode.containerInfo), Vu(e, t, n), Tu = r;
				break;
			case 22:
				e.memoizedState === null && (r = e.alternate, r !== null && r.memoizedState !== null ? (r = Bu, Bu = 16777216, Vu(e, t, n), Bu = r) : Vu(e, t, n));
				break;
			case 30:
				if ((e.flags & Bu) !== 0 && (r = e.memoizedProps.name, r != null && r !== "auto")) {
					var i = e.stateNode;
					i.paired = null, Il === null && (Il = /* @__PURE__ */ new Map()), Il.set(r, i);
				}
				Vu(e, t, n);
				break;
			default: Vu(e, t, n);
		}
	}
	function Uu(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child, e !== null)) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function Wu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				iu = r, qu(r, e);
			}
			Uu(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) Gu(e), e = e.sibling;
	}
	function Gu(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				Wu(e), e.flags & 2048 && vl(9, e, e.return);
				break;
			case 3:
				Wu(e);
				break;
			case 12:
				Wu(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, Ku(e)) : Wu(e);
				break;
			default: Wu(e);
		}
	}
	function Ku(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				iu = r, qu(r, e);
			}
			Uu(e);
		}
		for (e = e.child; e !== null;) {
			switch (t = e, t.tag) {
				case 0:
				case 11:
				case 15:
					vl(8, t, t.return), Ku(t);
					break;
				case 22:
					n = t.stateNode, n._visibility & 2 && (n._visibility &= -3, Ku(t));
					break;
				default: Ku(t);
			}
			e = e.sibling;
		}
	}
	function qu(e, t) {
		for (; iu !== null;) {
			var n = iu;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					vl(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: Ea(n.memoizedState.cache);
			}
			if (r = n.child, r !== null) r.return = n, iu = r;
			else a: for (n = e; iu !== null;) {
				r = iu;
				var i = r.sibling, a = r.return;
				if (hu(r), r === n) {
					iu = null;
					break a;
				}
				if (i !== null) {
					i.return = a, iu = i;
					break a;
				}
				iu = a;
			}
		}
	}
	var Ju = {
		getCacheForType: function(e) {
			var t = va(wa), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return va(wa).controller.signal;
		}
	}, Yu = typeof WeakMap == "function" ? WeakMap : Map, X = 0, Xu = null, Z = null, Q = 0, Zu = 0, Qu = null, $u = !1, ed = !1, td = !1, nd = 0, rd = 0, id = 0, ad = 0, od = 0, sd = 0, cd = 0, ld = null, ud = null, dd = !1, fd = 0, pd = 0, md = Infinity, hd = null, gd = null, _d = 0, vd = null, yd = null, bd = 0, xd = 0, Sd = null, Cd = null, wd = null, Td = null, Ed = null, Dd = 0, Od = null;
	function kd() {
		return X & 2 && Q !== 0 ? Q & -Q : A.T === null ? pt() : Nf();
	}
	function Ad() {
		if (sd === 0) {
			if (!(Q & 536870912) || q) {
				var e = et;
				et <<= 1, !(et & 3932160) && (et = 262144), sd = e;
			} else sd = 536870912;
		}
		return e = wo.current, e !== null && (e.flags |= 32), sd;
	}
	function jd(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = Pp(ui(e.memoizedProps, n))), Td === null && (Td = []), Td.push(t.bind(null, r));
		}
	}
	function Md(e, t, n) {
		(e === Xu && (Zu === 2 || Zu === 9) || e.cancelPendingCommit !== null) && (zd(e, 0), Id(e, Q, sd, !1)), B(e, n), X & 2 && e === Xu || (e === Xu && (!(X & 2) && (ad |= n), rd === 4 && Id(e, Q, sd, !1)), Tf(e));
	}
	function Nd(e, t, n) {
		if (X & 6) throw Error(a(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || it(e, t), i = r ? qd(e, t) : Gd(e, t, !0), o = r;
		do {
			if (i === 0) {
				ed && !r && Id(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !Fd(n)) i = Gd(e, t, !1), o = !1;
			else {
				if (i === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						a: {
							var c = e;
							i = ld;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (zd(c, s).flags |= 256), s = Gd(c, s, !1), s !== 2 && s !== 6) {
								if (td && !l) {
									c.errorRecoveryDisabledLanes |= o, ad |= o, i = 4;
									break a;
								}
								o = ud, ud = i, o !== null && (ud === null ? ud = o : ud.push.apply(ud, o));
							}
							i = s;
						}
						if (o = !1, i !== 2) continue;
					}
				}
				if (i === 1) {
					zd(e, 0), Id(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, o = i, o) {
						case 0:
						case 1: throw Error(a(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Id(r, t, sd, !$u);
							break a;
						case 2:
							ud = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(a(329));
					}
					if ((t & 62914560) === t && (i = fd + 300 - Be(), 10 < i)) {
						if (Id(r, t, sd, !$u), rt(r, 0, !0) !== 0) break a;
						bd = t, r.timeoutHandle = gp(Pd.bind(null, r, n, ud, hd, dd, t, sd, ad, cd, $u, o, "Throttled", -0, 0), i);
						break a;
					}
					Pd(r, n, ud, hd, dd, t, sd, ad, cd, $u, o, null, -0, 0);
				}
				break;
			}
		} while (1);
		Tf(e);
	}
	function Pd(e, t, n, r, i, a, o, s, c, l, u, d, f, p) {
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
			unsuspend: dn
		}, Il = null, Hu(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? fd - Be() : (a & 4194048) === a ? pd - Be() : 0, m = eh(d, m), m !== null) ? (bd = a, e.cancelPendingCommit = m(ef.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Id(e, a, o, !l)) : ef(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function Fd(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue, n !== null && (n = n.stores, n !== null))) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!Pr(a(), i)) return !1;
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
	function Id(e, t, n, r) {
		t = at(e, t), t &= ~od, t &= ~ad, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - Xe(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && lt(e, n, t);
	}
	function Ld() {
		return X & 6 ? !0 : (Ef(0, !1), !1);
	}
	function Rd() {
		if (Z !== null) {
			if (Zu === 0) var e = Z.return;
			else e = Z, ua = la = null, $o(e), Qa = null, $a = 0, e = Z;
			for (; e !== null;) gl(e.alternate, e), e = e.return;
			Z = null;
		}
	}
	function zd(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), bd = 0, Rd(), Xu = e, Z = n = Di(e.current, null), Q = t, Zu = 0, Qu = null, $u = !1, ed = it(e, t), td = !1, cd = sd = od = ad = id = rd = 0, ud = ld = null, dd = !1, nd = at(e, t), _i(), n;
	}
	function Bd(e, t) {
		J = null, A.H = lc, t === Ha || t === Wa ? (t = Xa(), Zu = 3) : t === Ua ? (t = Xa(), Zu = 4) : Zu = t === Dc ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, Qu = t, Z === null && (rd = 1, xc(e, Fi(t, e.current)));
	}
	function Vd() {
		var e = wo.current;
		return e === null ? !0 : (Q & 4194048) === Q ? To === null : (Q & 62914560) === Q || Q & 536870912 ? e === To : !1;
	}
	function Hd() {
		var e = A.H;
		return A.H = lc, e === null ? lc : e;
	}
	function Ud() {
		var e = A.A;
		return A.A = Ju, e;
	}
	function Wd() {
		rd = 4, $u || (Q & 4194048) !== Q && wo.current !== null || (ed = !0), !(id & 134217727) && !(ad & 134217727) || Xu === null || Id(Xu, Q, sd, !1);
	}
	function Gd(e, t, n) {
		var r = X;
		X |= 2;
		var i = Hd(), a = Ud();
		(Xu !== e || Q !== t) && (hd = null, zd(e, t)), t = !1;
		var o = rd;
		a: do
			try {
				if (Zu !== 0 && Z !== null) {
					var s = Z, c = Qu;
					switch (Zu) {
						case 8:
							Rd(), o = 6;
							break a;
						case 3:
						case 2:
						case 9:
						case 6:
							wo.current === null && (t = !0);
							var l = Zu;
							if (Zu = 0, Qu = null, Zd(e, s, c, l), n && ed) {
								o = 0;
								break a;
							}
							break;
						default: l = Zu, Zu = 0, Qu = null, Zd(e, s, c, l);
					}
				}
				Kd(), o = rd;
				break;
			} catch (t) {
				Bd(e, t);
			}
		while (1);
		return t && e.shellSuspendCounter++, ua = la = null, X = r, A.H = i, A.A = a, Z === null && (Xu = null, Q = 0, _i()), o;
	}
	function Kd() {
		for (; Z !== null;) Yd(Z);
	}
	function qd(e, t) {
		var n = X;
		X |= 2;
		var r = Hd(), i = Ud();
		Xu !== e || Q !== t ? (hd = null, md = Be() + 500, zd(e, t)) : ed = it(e, t);
		a: do
			try {
				if (Zu !== 0 && Z !== null) {
					t = Z;
					var o = Qu;
					b: switch (Zu) {
						case 1:
							Zu = 0, Qu = null, Zd(e, t, o, 1);
							break;
						case 2:
						case 9:
							if (Ka(o)) {
								Zu = 0, Qu = null, Xd(t);
								break;
							}
							t = function() {
								Zu !== 2 && Zu !== 9 || Xu !== e || (Zu = 7), Tf(e);
							}, o.then(t, t);
							break a;
						case 3:
							Zu = 7;
							break a;
						case 4:
							Zu = 5;
							break a;
						case 7:
							Ka(o) ? (Zu = 0, Qu = null, Xd(t)) : (Zu = 0, Qu = null, Zd(e, t, o, 7));
							break;
						case 5:
							var s = null;
							switch (Z.tag) {
								case 26: s = Z.memoizedState;
								case 5:
								case 27:
									var c = Z;
									if (s ? Ym(s) : c.stateNode.complete) {
										Zu = 0, Qu = null;
										var l = c.sibling;
										if (l !== null) Z = l;
										else {
											var u = c.return;
											u === null ? Z = null : (Z = u, Qd(u));
										}
										break b;
									}
							}
							Zu = 0, Qu = null, Zd(e, t, o, 5);
							break;
						case 6:
							Zu = 0, Qu = null, Zd(e, t, o, 6);
							break;
						case 8:
							Rd(), rd = 6;
							break a;
						default: throw Error(a(462));
					}
				}
				Jd();
				break;
			} catch (t) {
				Bd(e, t);
			}
		while (1);
		return ua = la = null, A.H = r, A.A = i, X = n, Z === null ? (Xu = null, Q = 0, _i(), rd) : 0;
	}
	function Jd() {
		for (; Z !== null && !ze();) Yd(Z);
	}
	function Yd(e) {
		var t = sl(e.alternate, e, nd);
		e.memoizedProps = e.pendingProps, t === null ? Qd(e) : Z = t;
	}
	function Xd(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = Vc(n, t, t.pendingProps, t.type, void 0, Q);
				break;
			case 11:
				t = Vc(n, t, t.pendingProps, t.type.render, t.ref, Q);
				break;
			case 5:
				$o(t);
				var r = t;
				r === Xi && (q ? (ra(r), r.tag === 5 && r.stateNode != null && (Zi = r.stateNode)) : (ra(r), q = !0));
			default: gl(n, t), t = Z = Oi(t, nd), t = sl(n, t, nd);
		}
		e.memoizedProps = e.pendingProps, t === null ? Qd(e) : Z = t;
	}
	function Zd(e, t, n, r) {
		ua = la = null, $o(t), Qa = null, $a = 0;
		var i = t.return;
		try {
			if (Ec(e, i, t, n, Q)) {
				rd = 1, xc(e, Fi(n, e.current)), Z = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw Z = i, t;
			rd = 1, xc(e, Fi(n, e.current)), Z = null;
			return;
		}
		t.flags & 32768 ? (q || r === 1 ? e = !0 : ed || Q & 536870912 ? e = !1 : ($u = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = wo.current, r !== null && r.tag === 13 && (r.flags |= 16384))), $d(t, e)) : Qd(t);
	}
	function Qd(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				$d(t, $u);
				return;
			}
			e = t.return;
			var n = ml(t.alternate, t, nd);
			if (n !== null) {
				Z = n;
				return;
			}
			if (t = t.sibling, t !== null) {
				Z = t;
				return;
			}
			Z = t = e;
		} while (t !== null);
		rd === 0 && (rd = 5);
	}
	function $d(e, t) {
		do {
			var n = hl(e.alternate, e);
			if (n !== null) {
				n.flags &= 32767, Z = n;
				return;
			}
			if (n = e.return, n !== null && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null), !t && (e = e.sibling, e !== null)) {
				Z = e;
				return;
			}
			Z = e = n;
		} while (e !== null);
		rd = 6, Z = null;
	}
	function ef(e, t, n, r, i, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			lf();
		while (_d !== 0);
		if (X & 6) throw Error(a(327));
		if (t !== null) {
			if (t === e.current) throw Error(a(177));
			e === Xu && (Z = Xu = null, Q = 0), yd = t, vd = e, bd = n, Sd = i, Cd = r, tf(e, t, n, s, c, l, f);
		}
	}
	function tf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (xd = s, s |= gi, V(e, n, s, r, i, a), Td = null, (n & 335544064) === n ? (Ed = ka(e), r = 10262) : (Ed = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, vf(L, function() {
			return uf(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), Fl = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = A.T, A.T = null, i = j.p, j.p = 2, a = X, X |= 4;
			try {
				lu(e, t, n);
			} finally {
				X = a, j.p = i, A.T = r;
			}
		}
		_d = 1, Fl ? wd = Mp(o, e.containerInfo, Ed, af, of, rf, sf, uf, nf, null, null) : (af(), of(), sf());
	}
	function nf(e) {
		if (_d !== 0) {
			var t = vd.onRecoverableError;
			t(e, { componentStack: null });
		}
	}
	function rf() {
		_d === 3 && (_d = 0, Au(yd, vd), _d = 4);
	}
	function af() {
		if (_d === 1) {
			_d = 0;
			var e = vd, t = yd, n = bd, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = A.T, A.T = null;
				var i = j.p;
				j.p = 2;
				var a = X;
				X |= 4;
				try {
					ou = su = !1, Eu(t, e, n), n = cp;
					var o = Br(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && zr(s.ownerDocument.documentElement, s)) {
						if (c !== null && Vr(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = Rr(s, h), v = Rr(s, g);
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
					X = a, j.p = i, A.T = r;
				}
			}
			e.current = t, _d = 2;
		}
	}
	function of() {
		if (_d === 2) {
			_d = 0;
			var e = vd, t = yd, n = !!(t.flags & 8772);
			if (t.subtreeFlags & 8772 || n) {
				n = A.T, A.T = null;
				var r = j.p;
				j.p = 2;
				var i = X;
				X |= 4;
				try {
					du(e, t.alternate, t);
				} finally {
					X = i, j.p = r, A.T = n;
				}
			}
			_d = 3;
		}
	}
	function sf() {
		if (_d === 4 || _d === 3) {
			_d = 0;
			var e = wd;
			wd = null, I();
			var t = vd, n = yd, r = bd, i = Cd, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? _d = 5 : (_d = 0, yd = vd = null, cf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (gd = null), ft(r), n = n.stateNode, Je && typeof Je.onCommitFiberRoot == "function") try {
				Je.onCommitFiberRoot(qe, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = A.T, a = j.p, j.p = 2, A.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					A.T = n, j.p = a;
				}
			}
			if (i = Td, o = Ed, Ed = null, i !== null && (Td = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) n = (0, i[c])(o), n !== void 0 && e.finished.finally(n);
			bd & 3 && lf(), Tf(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === Od ? Dd++ : (Dd = 0, Od = t) : (Dd = 0, Od = null), Ef(0, !1);
		}
	}
	function cf(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache, t != null && (e.pooledCache = null, Ea(t)));
	}
	function lf() {
		return wd !== null && (wd.skipTransition(), wd = null), af(), of(), sf(), uf();
	}
	function uf() {
		if (_d !== 5) return !1;
		var e = vd, t = xd;
		xd = 0;
		var n = ft(bd), r = A.T, i = j.p;
		try {
			j.p = 32 > n ? 32 : n, A.T = null, n = Sd, Sd = null;
			var o = vd, s = bd;
			if (_d = 0, yd = vd = null, bd = 0, X & 6) throw Error(a(331));
			var c = X;
			if (X |= 4, Gu(o.current), Lu(o, o.current, s, n), X = c, Ef(0, !1), Je && typeof Je.onPostCommitFiberRoot == "function") try {
				Je.onPostCommitFiberRoot(qe, o);
			} catch {}
			return !0;
		} finally {
			j.p = i, A.T = r, cf(e, t);
		}
	}
	function df(e, t, n) {
		t = Fi(n, t), t = Cc(e.stateNode, t, 2), e = uo(e, t, 2), e !== null && (B(e, 2), Tf(e));
	}
	function ff(e, t, n) {
		if (e.tag === 3) df(e, e, n);
		else for (; t !== null;) {
			if (t.tag === 3) {
				df(t, e, n);
				break;
			}
			if (t.tag === 1) {
				var r = t.stateNode;
				if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (gd === null || !gd.has(r))) {
					e = Fi(n, e), n = wc(2), r = uo(t, n, 2), r !== null && (Tc(n, r, t, e), B(r, 2), Tf(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function pf(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new Yu();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else i = r.get(t), i === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (td = !0, i.add(n), e = mf.bind(null, e, t, n), t.then(e, e));
	}
	function mf(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, Xu === e && (Q & n) === n && (rd === 4 || rd === 3 && (Q & 62914560) === Q && 300 > Be() - fd ? X & 2 ? od |= n : zd(e, 0) : od |= n, cd === Q && (cd = 0)), Tf(e);
	}
	function hf(e, t) {
		t === 0 && (t = st()), e = bi(e, t), e !== null && (B(e, t), Tf(e));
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
		return Le(e, t);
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
								a = (1 << 31 - Xe(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, jf(r, a));
						} else a = Q, a = rt(r, r === Xu ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || it(r, a) || (n = !0, jf(r, a));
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
		for (var t = Be(), n = null, r = yf; r !== null;) {
			var i = r.next, a = kf(r, t);
			a === 0 ? (r.next = null, n === null ? yf = i : n.next = i, i === null && (bf = n)) : (n = r, (e !== 0 || a & 3) && (Sf = !0)), r = i;
		}
		_d !== 0 && _d !== 5 || Ef(e, !1), wf !== 0 && (wf = 0);
	}
	function kf(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - Xe(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = ot(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = Xu, n = Q, n = rt(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (Zu === 2 || Zu === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && Re(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || it(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && Re(r), ft(n)) {
				case 2:
				case 8:
					n = Ue;
					break;
				case 32:
					n = L;
					break;
				case 268435456:
					n = R;
					break;
				default: n = L;
			}
			return r = Af.bind(null, e), n = Le(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && Re(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function Af(e, t) {
		if (_d !== 0 && _d !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (lf() && e.callbackNode !== n) return null;
		var r = Q;
		return r = rt(e, e === Xu ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Nd(e, r, t), kf(e, Be()), e.callbackNode != null && e.callbackNode === n ? Af.bind(null, e) : null);
	}
	function jf(e, t) {
		if (lf()) return null;
		Nd(e, t, !0);
	}
	function Mf() {
		bp(function() {
			X & 6 ? Le(He, Df) : Of();
		});
	}
	function Nf() {
		if (wf === 0) {
			var e = Ma;
			e === 0 && (e = z, z <<= 1, !(z & 261888) && (z = 256)), wf = e;
		}
		return wf;
	}
	function Pf(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : un(e);
	}
	function Ff(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Pf((i[U] || null).action), o = r.submitter;
			o && (t = (t = o[U] || null) ? Pf(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
			var s = new Mn("action", "action", null, r, i);
			e.push({
				event: s,
				listeners: [{
					instance: null,
					listener: function() {
						if (r.defaultPrevented) {
							if (wf !== 0) {
								var e = new FormData(i, o);
								Ys(n, {
									pending: !0,
									data: e,
									method: i.method,
									action: a
								}, null, e);
							}
						} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), Ys(n, {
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
	for (var If = 0; If < si.length; If++) {
		var Lf = si[If];
		ci(Lf.toLowerCase(), "on" + (Lf[0].toUpperCase() + Lf.slice(1)));
	}
	ci($r, "onAnimationEnd"), ci(ei, "onAnimationIteration"), ci(ti, "onAnimationStart"), ci("dblclick", "onDoubleClick"), ci("focusin", "onFocus"), ci("focusout", "onBlur"), ci(ni, "onTransitionRun"), ci(ri, "onTransitionStart"), ci(ii, "onTransitionCancel"), ci(ai, "onTransitionEnd"), Pt("onMouseEnter", ["mouseout", "mouseover"]), Pt("onMouseLeave", ["mouseout", "mouseover"]), Pt("onPointerEnter", ["pointerout", "pointerover"]), Pt("onPointerLeave", ["pointerout", "pointerover"]), Nt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Nt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Nt("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), Nt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), Nt("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), Nt("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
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
						pi(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						pi(e);
					}
					i.currentTarget = null, a = c;
				}
			}
		}
	}
	function $(e, t) {
		var n = t[vt];
		n === void 0 && (n = t[vt] = /* @__PURE__ */ new Set());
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
			e[Hf] = !0, jt.forEach(function(t) {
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
		n = i.bind(null, t, n, e), i = void 0, !xn || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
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
					if (o = Tt(c), o === null) return;
					if (l = o.tag, l === 5 || l === 6 || l === 26 || l === 27) {
						r = a = o;
						continue a;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		vn(function() {
			var r = a, i = pn(n), o = [];
			a: {
				var c = oi.get(e);
				if (c !== void 0) {
					var l = Mn, u = e;
					switch (e) {
						case "keypress": if (Dn(n) === 0) break a;
						case "keydown":
						case "keyup":
							l = Xn;
							break;
						case "focusin":
							u = "focus", l = Vn;
							break;
						case "focusout":
							u = "blur", l = Vn;
							break;
						case "beforeblur":
						case "afterblur":
							l = Vn;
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
							l = zn;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							l = Bn;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							l = $n;
							break;
						case $r:
						case ei:
						case ti:
							l = Hn;
							break;
						case ai:
							l = er;
							break;
						case "scroll":
						case "scrollend":
							l = Pn;
							break;
						case "wheel":
							l = tr;
							break;
						case "copy":
						case "cut":
						case "paste":
							l = Un;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							l = Zn;
							break;
						case "submit":
							l = Qn;
							break;
						case "toggle":
						case "beforetoggle": l = nr;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? c === null ? null : c + "Capture" : c;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, g = g.tag, g !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = yn(m, p), g != null && d.push(Kf(m, g, h))), f) break;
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
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== fn && (u = n.relatedTarget || n.fromElement) && (Tt(u) || u[_t])) break a;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, l = l ? Tt(l) : null, l !== null && (f = s(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = zn, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = Zn, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : Dt(c), h = l == null ? u : Dt(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, Tt(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? ne(c, l, Jf) : null, c !== null && Yf(o, u, c, d, !1), l !== null && f !== null && Yf(o, f, l, d, !0)));
				}
				a: {
					if (c = r ? Dt(r) : window, l = c.nodeName && c.nodeName.toLowerCase(), l === "select" || l === "input" && c.type === "file") var _ = Sr;
					else if (gr(c)) {
						if (Cr) _ = Mr;
						else {
							_ = Ar;
							var v = kr;
						}
					} else l = c.nodeName, !l || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && sn(r.elementType) && (_ = Sr) : _ = jr;
					if (_ &&= _(e, r)) {
						_r(o, _, n, i);
						break a;
					}
					v && v(e, c, r);
				}
				switch (v = r ? Dt(r) : window, e) {
					case "focusin":
						(gr(v) || v.contentEditable === "true") && (Ur = v, Wr = r, Gr = null);
						break;
					case "focusout":
						Gr = Wr = Ur = null;
						break;
					case "mousedown":
						Kr = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						Kr = !1, qr(o, n, i);
						break;
					case "selectionchange": if (Hr) break;
					case "keydown":
					case "keyup": qr(o, n, i);
				}
				var y;
				if (ir) b: {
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
				else fr ? ur(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (sr && n.locale !== "ko" && (fr || b !== "onCompositionStart" ? b === "onCompositionEnd" && fr && (y = En()) : (Cn = i, wn = "value" in Cn ? Cn.value : Cn.textContent, fr = !0)), v = qf(r, b), 0 < v.length && (b = new Wn(b, e, null, n, i), o.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = dr(n), y !== null && (b.data = y)))), (y = or ? pr(e, n) : mr(e, n)) && (b = qf(r, "onBeforeInput"), 0 < b.length && (v = new Wn("onBeforeInput", "beforeinput", null, n, i), o.push({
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
			if (i = i.tag, i !== 5 && i !== 26 && i !== 27 || a === null || (i = yn(e, n), i != null && r.unshift(Kf(e, i, a)), i = yn(e, t), i != null && r.push(Kf(e, i, a))), e.tag === 3) return r;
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
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = yn(n, a), l != null && o.unshift(Kf(n, l, c))) : i || (l = yn(n, a), l != null && o.push(Kf(n, l, c)))), n = n.return;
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
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || nn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && nn(e, "" + r);
				else return;
				break;
			case "className":
				Bt(e, "class", r);
				break;
			case "tabIndex":
				Bt(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				Bt(e, n, r);
				break;
			case "style":
				on(e, r, o);
				return;
			case "data": if (t !== "object") {
				Bt(e, "data", r);
				break;
			}
			case "src":
			case "href":
				if (r === "" && (t !== "a" || n !== "href") || r == null || typeof r == "function" || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = un(r), e.setAttribute(n, r);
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
				r = un(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = dn);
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
				n = un(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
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
				$("beforetoggle", e), $("toggle", e), G(e, "popover", r);
				break;
			case "xlinkActuate":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				Vt(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				Vt(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				Vt(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				Vt(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				G(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = cn.get(n) || n, G(e, n, r);
			else return;
		}
		W = !0;
	}
	function tp(e, t, n, r, i, o) {
		switch (n) {
			case "style":
				on(e, r, o);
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
				if (typeof r == "string") nn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") nn(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && $("scroll", e);
				return;
			case "onScrollEnd":
				r != null && $("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = dn);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref": return;
			case "innerText":
			case "textContent": return;
			default:
				if (!Mt.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (i = n.endsWith("Capture"), o = n.slice(2, i ? n.length - 7 : void 0), t = e[U] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(o, t, i), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(o, r, i);
						break a;
					}
					W = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : G(e, n, r);
				}
				return;
		}
		W = !0;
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
				Yt(e, o, c, l, u, s, i, !1);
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
				t = o, n = s, e.multiple = !!r, t == null ? n != null && Zt(e, !!r, n, !0) : Zt(e, !!r, t, !1);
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
				tn(e, r, i, o);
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
			default: if (sn(t)) {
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
							m !== f && (W = !0), o = m;
							break;
						case "name":
							m !== f && (W = !0), i = m;
							break;
						case "checked":
							m !== f && (W = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (W = !0), d = m;
							break;
						case "value":
							m !== f && (W = !0), s = m;
							break;
						case "defaultValue":
							m !== f && (W = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(a(137, t));
							break;
						default: m !== f && ep(e, t, p, m, r, f);
					}
				}
				Jt(e, s, c, l, u, d, o, i);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || ep(e, t, o, null, r, l);
				}
				for (i in r) if (o = r[i], l = n[i], r.hasOwnProperty(i) && (o != null || l != null)) switch (i) {
					case "value":
						o !== l && (W = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (W = !0), c = o;
						break;
					case "multiple": o !== l && (W = !0), s = o;
					default: o !== l && ep(e, t, i, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? Zt(e, !!n, n ? [] : "", !1) : Zt(e, !!n, t, !0)) : Zt(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (i = n[c], n.hasOwnProperty(c) && i != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: ep(e, t, c, null, r, i);
				}
				for (s in r) if (i = r[s], o = n[s], r.hasOwnProperty(s) && (i != null || o != null)) switch (s) {
					case "value":
						i !== o && (W = !0), p = i;
						break;
					case "defaultValue":
						i !== o && (W = !0), m = i;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (i != null) throw Error(a(91));
						break;
					default: i !== o && ep(e, t, s, i, r, o);
				}
				$t(e, p, m);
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
						p !== m && (W = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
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
			default: if (sn(t)) {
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
		return n = lp(n).createElement(e), n[gt] = r, n[U] = t, np(n, e, t), kt(n), n;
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
						a[St] || s === "SCRIPT" || s === "STYLE" || s === "LINK" && a.rel.toLowerCase() === "stylesheet" || n.removeChild(a), a = o;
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
		var a = Tt(i);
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
					nm(n), wt(n);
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
			} else if (!e[St]) switch (t) {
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
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === dn && (e.onclick = null), wt(e);
	}
	function _m(e) {
		for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
		wt(e);
	}
	var vm = /* @__PURE__ */ new Map(), ym = /* @__PURE__ */ new Set();
	function bm(e) {
		if (typeof e.getRootNode == "function") {
			var t = e.getRootNode();
			if (t.nodeType === 9 || t.nodeType === 11) return t;
		}
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	var xm = j.d;
	j.d = {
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
		var e = xm.f(), t = Ld();
		return e || t;
	}
	function Cm(e) {
		var t = Et(e);
		t !== null && t.tag === 5 && t.type === "form" ? Zs(t) : xm.r(e);
	}
	var wm = typeof document > "u" ? null : document;
	function Tm(e, t, n) {
		var r = wm;
		if (r && typeof t == "string" && t) {
			var i = K(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), ym.has(i) || (ym.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), np(t, "link", e), kt(t), r.head.appendChild(t)));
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
			var i = "link[rel=\"preload\"][as=\"" + K(t) + "\"]";
			t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + K(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + K(n.imageSizes) + "\"]")) : i += "[href=\"" + K(e) + "\"]";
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
				np(o, "link", e), t === "style" && (o[Ct] = !0, o.onload = o.onerror = function() {
					At(o);
				}), kt(o), r.head.appendChild(o);
			}
		}
	}
	function km(e, t) {
		xm.m(e, t);
		var n = wm;
		if (n && e) {
			var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + K(r) + "\"][href=\"" + K(e) + "\"]", a = i;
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
				r = n.createElement("link"), np(r, "link", e), kt(r), n.head.appendChild(r);
			}
		}
	}
	function Am(e, t, n) {
		xm.S(e, t, n);
		var r = wm;
		if (r && e) {
			var i = Ot(r).hoistableStyles, a = Pm(e);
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
					kt(c), np(c, "link", e), c._p = new Promise(function(e, t) {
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
			var r = Ot(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), kt(a), np(a, "link", e), n.head.appendChild(a)), a = {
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
			var r = Ot(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = S({
				src: e,
				async: !0,
				type: "module"
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), kt(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Nm(e, t, n, r) {
		var i = (i = we.current) ? bm(i) : null;
		if (!i) throw Error(a(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = Ot(i).hoistableStyles, r = t.get(n), r || (r = {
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
					var o = Ot(i).hoistableStyles, s = o.get(e);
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
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = Ot(i).hoistableScripts, r = t.get(n), r || (r = {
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
		return "href=\"" + K(e) + "\"";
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
			if (!0 !== t[Ct]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[Ct] = !0, t.onload = t.onerror = At.bind(null, t), np(t, "link", n), kt(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function Rm(e) {
		return "[src=\"" + K(e) + "\"]";
	}
	function zm(e) {
		return "script[async]" + e;
	}
	function Bm(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + K(n.href) + "\"]");
				if (r) return t.instance = r, kt(r), r;
				var i = S({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), kt(r), np(r, "style", i), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				i = Pm(n.href);
				var o = e.querySelector(Fm(i));
				if (o) return t.state.loading |= 4, t.instance = o, kt(o), o;
				r = Im(n), (i = vm.get(i)) && Hm(r, i), o = (e.ownerDocument || e).createElement("link"), kt(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), np(o, "link", r), t.state.loading |= 4, Vm(o, n.precedence, e), t.instance = o;
			case "script": return o = Rm(n.src), (i = e.querySelector(zm(o))) ? (t.instance = i, kt(i), i) : (r = n, (i = vm.get(o)) && (r = S({}, n), Um(r, i)), e = e.ownerDocument || e, i = e.createElement("script"), kt(i), np(i, "link", r), e.head.appendChild(i), t.instance = i);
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
			if (!(a[St] || a[gt] || e === "link" && a.getAttribute("rel") === "stylesheet") && a.namespaceURI !== "http://www.w3.org/2000/svg") {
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
					t = a._p, typeof t == "object" && t && typeof t.then == "function" && (e.count++, e = nh.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, kt(a);
					return;
				}
				a = t.ownerDocument || t, r = Im(r), (i = vm.get(i)) && Hm(r, i), a = a.createElement("link"), kt(a);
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
		$$typeof: k,
		Provider: null,
		Consumer: null,
		_currentValue: ye,
		_currentValue2: ye,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = ct(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = ct(0), this.hiddenUpdates = ct(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function lh(e, t, n, r, i, a, o, s, c, l, u, d) {
		return e = new ch(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = Ti(3, null, null, t), e.current = a, a.stateNode = e, t = Ta(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
			element: r,
			isDehydrated: n,
			cache: t
		}, so(a), e;
	}
	function uh(e) {
		return e ? (e = Ci, e) : Ci;
	}
	function dh(e, t, n, r, i, a) {
		i = uh(i), r.context === null ? r.context = i : r.pendingContext = i, r = lo(t), r.payload = { element: n }, a = a === void 0 ? null : a, a !== null && (r.callback = a), n = uo(e, r, t), n !== null && (Md(n, e, t), fo(n, e, t));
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
			var t = bi(e, 67108864);
			t !== null && Md(t, e, 67108864), ph(e, 67108864);
		}
	}
	function hh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = kd();
			t = dt(t);
			var n = bi(e, t);
			n !== null && Md(n, e, t), ph(e, t);
		}
	}
	var gh = !0;
	function _h(e, t, n, r) {
		var i = A.T;
		A.T = null;
		var a = j.p;
		try {
			j.p = 2, yh(e, t, n, r);
		} finally {
			j.p = a, A.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = A.T;
		A.T = null;
		var a = j.p;
		try {
			j.p = 8, yh(e, t, n, r);
		} finally {
			j.p = a, A.T = i;
		}
	}
	function yh(e, t, n, r) {
		if (gh) {
			var i = bh(r);
			if (i === null) Gf(e, t, r, xh, n), Mh(e, r);
			else if (Ph(i, e, t, n, r)) r.stopPropagation();
			else if (Mh(e, r), t & 4 && -1 < jh.indexOf(e)) {
				for (; i !== null;) {
					var a = Et(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if (a = a.stateNode, a.current.memoizedState.isDehydrated) {
								var o = nt(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - Xe(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Tf(a), !(X & 6) && (md = Be() + 500, Ef(0, !1));
								}
							}
							break;
						case 31:
						case 13: s = bi(a, 2), s !== null && Md(s, a, 2), Ld(), ph(a, 2);
					}
					if (a = bh(r), a === null && Gf(e, t, r, xh, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else Gf(e, t, r, null, n);
		}
	}
	function bh(e) {
		return e = pn(e), Sh(e);
	}
	var xh = null;
	function Sh(e) {
		if (xh = null, e = Tt(e), e !== null) {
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
			case "message": switch (Ve()) {
				case He: return 2;
				case Ue: return 8;
				case L:
				case We: return 32;
				case R: return 268435456;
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
		}, t !== null && (t = Et(t), t !== null && mh(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i), e);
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
		var t = Tt(e.target);
		if (t !== null) {
			var n = s(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = c(n), t !== null) {
						e.blockedOn = t, mt(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = l(n), t !== null) {
						e.blockedOn = t, mt(e.priority, function() {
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
				fn = r, n.target.dispatchEvent(r), fn = null;
			} else return t = Et(n), t !== null && mh(t), e.blockedOn = n, !1;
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
				var a = Et(n);
				a !== null && (e.splice(t, 3), t -= 3, Ys(a, {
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
			var i = n[r], a = n[r + 1], o = i[U] || null;
			if (typeof a == "function") o || Vh(n);
			else if (o) {
				var s = null;
				if (a && a.hasAttribute("formAction")) {
					if (i = a, o = a[U] || null) s = o.formAction;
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
		dh(n, kd(), e, t, null, null);
	}, Gh.prototype.unmount = Wh.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			dh(e.current, 2, null, e, null, null), Ld(), t[_t] = null;
		}
	};
	function Gh(e) {
		this._internalRoot = e;
	}
	Gh.prototype.unstable_scheduleHydration = function(e) {
		if (e) {
			var t = pt();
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
	j.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(a(188)) : (e = Object.keys(e).join(","), Error(a(268, e)));
		return e = d(t), e = e === null ? null : f(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: A,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			qe = Jh.inject(qh), Je = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!o(e)) throw Error(a(299));
		var n = !1, r = "", i = vc, s = yc, c = bc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (i = t.onUncaughtError), t.onCaughtError !== void 0 && (s = t.onCaughtError), t.onRecoverableError !== void 0 && (c = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, i, s, c, Uh), e[_t] = t.current, Uf(e), new Wh(t);
	};
})), nn = (/* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = tn();
})))();
function rn({ createElement: e, createRoot: t, flushSync: n } = {}) {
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
var an = rn({
	createElement: r.createElement,
	createRoot: nn.createRoot
});
// frontend/apps/Intracom/ui/mount.js
function on(e, { module: t, mode: n = "demo", props: r = {} } = {}) {
	return an(e, Xt, {
		module: t,
		mode: n,
		props: r
	});
}
export { on as mountIntracomReactHost };
