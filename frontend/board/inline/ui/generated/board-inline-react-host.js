// \0rolldown/runtime.js
var e = Object.create, t = Object.defineProperty, n = Object.getOwnPropertyDescriptor, r = Object.getOwnPropertyNames, i = Object.getPrototypeOf, a = Object.prototype.hasOwnProperty, o = (e, t) => () => (t || (e((t = { exports: {} }).exports, t, t.exports), e = null), t.exports), s = (e, i, o, s) => {
	if (i && typeof i == "object" || typeof i == "function") for (var c = r(i), l = 0, u = c.length, d; l < u; l++) d = c[l], !a.call(e, d) && d !== o && t(e, d, {
		get: ((e) => i[e]).bind(null, d),
		enumerable: !(s = n(i, d)) || s.enumerable
	});
	return e;
}, c = (n, r, o) => (o = n == null ? {} : e(i(n)), s(r || !n || !n.__esModule || !a.call(n, "default") ? t(o, "default", {
	value: n,
	enumerable: !0
}) : o, n)), l = /* @__PURE__ */ o(((e) => {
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
	var S = x.prototype = new b();
	S.constructor = x, _(S, y.prototype), S.isPureReactComponent = !0;
	var C = Array.isArray;
	function w() {}
	var T = {
		H: null,
		A: null,
		T: null,
		S: null
	}, E = Object.prototype.hasOwnProperty;
	function D(e, n, r) {
		var i = r.ref;
		return {
			$$typeof: t,
			type: e,
			key: n,
			ref: i === void 0 ? null : i,
			props: r
		};
	}
	function O(e, t) {
		return D(e.type, t, e.props);
	}
	function k(e) {
		return typeof e == "object" && !!e && e.$$typeof === t;
	}
	function A(e) {
		var t = {
			"=": "=0",
			":": "=2"
		};
		return "$" + e.replace(/[=:]/g, function(e) {
			return t[e];
		});
	}
	var j = /\/+/g;
	function M(e, t) {
		return typeof e == "object" && e && e.key != null ? A("" + e.key) : t.toString(36);
	}
	function N(e) {
		switch (e.status) {
			case "fulfilled": return e.value;
			case "rejected": throw e.reason;
			default: switch (typeof e.status == "string" ? e.then(w, w) : (e.status = "pending", e.then(function(t) {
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
	function P(e, r, i, a, o) {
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
				case d: return c = e._init, P(c(e._payload), r, i, a, o);
			}
		}
		if (c) return o = o(e), c = a === "" ? "." + M(e, 0) : a, C(o) ? (i = "", c != null && (i = c.replace(j, "$&/") + "/"), P(o, r, i, "", function(e) {
			return e;
		})) : o != null && (k(o) && (o = O(o, i + (o.key == null || e && e.key === o.key ? "" : ("" + o.key).replace(j, "$&/") + "/") + c)), r.push(o)), 1;
		c = 0;
		var l = a === "" ? "." : a + ":";
		if (C(e)) for (var u = 0; u < e.length; u++) a = e[u], s = l + M(a, u), c += P(a, r, i, s, o);
		else if (u = h(e), typeof u == "function") for (e = u.call(e), u = 0; !(a = e.next()).done;) a = a.value, s = l + M(a, u++), c += P(a, r, i, s, o);
		else if (s === "object") {
			if (typeof e.then == "function") return P(N(e), r, i, a, o);
			throw r = String(e), Error("Objects are not valid as a React child (found: " + (r === "[object Object]" ? "object with keys {" + Object.keys(e).join(", ") + "}" : r) + "). If you meant to render a collection of children, use an array instead.");
		}
		return c;
	}
	function F(e, t, n) {
		if (e == null) return e;
		var r = [], i = 0;
		return P(e, r, "", "", function(e) {
			return t.call(n, e, i++);
		}), r;
	}
	function ee(e) {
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
	var I = typeof reportError == "function" ? reportError : function(e) {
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
	function L(e) {
		var t = T.T, n = {};
		n.types = t === null ? null : t.types, T.T = n;
		try {
			var r = e(), i = T.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(w, I);
		} catch (e) {
			I(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), T.T = t;
		}
	}
	function R(e) {
		var t = T.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else L(R.bind(null, e));
	}
	var z = {
		map: F,
		forEach: function(e, t, n) {
			F(e, function() {
				t.apply(this, arguments);
			}, n);
		},
		count: function(e) {
			var t = 0;
			return F(e, function() {
				t++;
			}), t;
		},
		toArray: function(e) {
			return F(e, function(e) {
				return e;
			}) || [];
		},
		only: function(e) {
			if (!k(e)) throw Error("React.Children.only expected to receive a single React element child.");
			return e;
		}
	};
	e.Activity = f, e.Children = z, e.Component = y, e.Fragment = r, e.Profiler = a, e.PureComponent = x, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = T, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return T.H.useMemoCache(e);
		}
	}, e.addTransitionType = R, e.cache = function(e) {
		return function() {
			return e.apply(null, arguments);
		};
	}, e.cacheSignal = function() {
		return null;
	}, e.cloneElement = function(e, t, n) {
		if (e == null) throw Error("The argument must be a React element, but you passed " + e + ".");
		var r = _({}, e.props), i = e.key;
		if (t != null) for (a in t.key !== void 0 && (i = "" + t.key), t) !E.call(t, a) || a === "key" || a === "__self" || a === "__source" || a === "ref" && t.ref === void 0 || (r[a] = t[a]);
		var a = arguments.length - 2;
		if (a === 1) r.children = n;
		else if (1 < a) {
			for (var o = Array(a), s = 0; s < a; s++) o[s] = arguments[s + 2];
			r.children = o;
		}
		return D(e.type, i, r);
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
		if (t != null) for (r in t.key !== void 0 && (a = "" + t.key), t) E.call(t, r) && r !== "key" && r !== "__self" && r !== "__source" && (i[r] = t[r]);
		var o = arguments.length - 2;
		if (o === 1) i.children = n;
		else if (1 < o) {
			for (var s = Array(o), c = 0; c < o; c++) s[c] = arguments[c + 2];
			i.children = s;
		}
		if (e && e.defaultProps) for (r in o = e.defaultProps, o) i[r] === void 0 && (i[r] = o[r]);
		return D(e, a, i);
	}, e.createRef = function() {
		return { current: null };
	}, e.forwardRef = function(e) {
		return {
			$$typeof: c,
			render: e
		};
	}, e.isValidElement = k, e.lazy = function(e) {
		return {
			$$typeof: d,
			_payload: {
				_status: -1,
				_result: e
			},
			_init: ee
		};
	}, e.memo = function(e, t) {
		return {
			$$typeof: u,
			type: e,
			compare: t === void 0 ? null : t
		};
	}, e.startTransition = L, e.unstable_useCacheRefresh = function() {
		return T.H.useCacheRefresh();
	}, e.use = function(e) {
		return T.H.use(e);
	}, e.useActionState = function(e, t, n) {
		return T.H.useActionState(e, t, n);
	}, e.useCallback = function(e, t) {
		return T.H.useCallback(e, t);
	}, e.useContext = function(e) {
		return T.H.useContext(e);
	}, e.useDebugValue = function() {}, e.useDeferredValue = function(e, t) {
		return T.H.useDeferredValue(e, t);
	}, e.useEffect = function(e, t) {
		return T.H.useEffect(e, t);
	}, e.useEffectEvent = function(e) {
		return T.H.useEffectEvent(e);
	}, e.useId = function() {
		return T.H.useId();
	}, e.useImperativeHandle = function(e, t, n) {
		return T.H.useImperativeHandle(e, t, n);
	}, e.useInsertionEffect = function(e, t) {
		return T.H.useInsertionEffect(e, t);
	}, e.useLayoutEffect = function(e, t) {
		return T.H.useLayoutEffect(e, t);
	}, e.useMemo = function(e, t) {
		return T.H.useMemo(e, t);
	}, e.useOptimistic = function(e, t) {
		return T.H.useOptimistic(e, t);
	}, e.useReducer = function(e, t, n) {
		return T.H.useReducer(e, t, n);
	}, e.useRef = function(e) {
		return T.H.useRef(e);
	}, e.useState = function(e) {
		return T.H.useState(e);
	}, e.useSyncExternalStore = function(e, t, n) {
		return T.H.useSyncExternalStore(e, t, n);
	}, e.useTransition = function() {
		return T.H.useTransition();
	}, e.version = "19.3.1";
})), u = /* @__PURE__ */ o(((e, t) => {
	t.exports = l();
})), d = /* @__PURE__ */ o(((e) => {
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
			if (n(c) !== null) m = !0, S || (S = !0, O());
			else {
				var t = n(l);
				t !== null && j(x, t.startTime - e);
			}
		}
	}
	var S = !1, C = -1, w = 5, T = -1;
	function E() {
		return g ? !0 : !(e.unstable_now() - T < w);
	}
	function D() {
		if (g = !1, S) {
			var t = e.unstable_now();
			T = t;
			var i = !0;
			try {
				a: {
					m = !1, h && (h = !1, v(C), C = -1), p = !0;
					var a = f;
					try {
						b: {
							for (b(t), d = n(c); d !== null && !(d.expirationTime > t && E());) {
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
								u !== null && j(x, u.startTime - t), i = !1;
							}
						}
						break a;
					} finally {
						d = null, f = a, p = !1;
					}
					i = void 0;
				}
			} finally {
				i ? O() : S = !1;
			}
		}
	}
	var O;
	if (typeof y == "function") O = function() {
		y(D);
	};
	else if (typeof MessageChannel < "u") {
		var k = new MessageChannel(), A = k.port2;
		k.port1.onmessage = D, O = function() {
			A.postMessage(null);
		};
	} else O = function() {
		_(D, 0);
	};
	function j(t, n) {
		C = _(function() {
			t(e.unstable_now());
		}, n);
	}
	e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e.unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority = 2, e.unstable_cancelCallback = function(e) {
		e.callback = null;
	}, e.unstable_forceFrameRate = function(e) {
		0 > e || 125 < e ? console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported") : w = 0 < e ? Math.floor(1e3 / e) : 5;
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
		}, a > o ? (r.sortIndex = a, t(l, r), n(c) === null && r === n(l) && (h ? (v(C), C = -1) : h = !0, j(x, a - o))) : (r.sortIndex = s, t(c, r), m || p || (m = !0, S || (S = !0, O()))), r;
	}, e.unstable_shouldYield = E, e.unstable_wrapCallback = function(e) {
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
})), f = /* @__PURE__ */ o(((e, t) => {
	t.exports = d();
})), p = /* @__PURE__ */ o(((e) => {
	var t = u();
	function n(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function r() {}
	var i = {
		d: {
			f: r,
			r: function() {
				throw Error(n(522));
			},
			D: r,
			C: r,
			L: r,
			m: r,
			X: r,
			S: r,
			M: r
		},
		p: 0,
		findDOMNode: null
	}, a = Symbol.for("react.portal"), o = Symbol.for("react.recoverable"), s = Symbol.for("react.optimistic_key");
	function c(e, t, n) {
		var r = 3 < arguments.length && arguments[3] !== void 0 ? arguments[3] : null;
		return {
			$$typeof: a,
			key: r == null ? null : r === s ? s : "" + r,
			children: e,
			containerInfo: t,
			implementation: n
		};
	}
	var l = t.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
	function d(e, t) {
		if (e === "font") return "";
		if (typeof t == "string") return t === "use-credentials" ? t : "";
	}
	e.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = i, e.browser = function(e) {
		return {
			$$typeof: o,
			_reason: e
		};
	}, e.createPortal = function(e, t) {
		var r = 2 < arguments.length && arguments[2] !== void 0 ? arguments[2] : null;
		if (!t || t.nodeType !== 1 && t.nodeType !== 9 && t.nodeType !== 11) throw Error(n(299));
		return c(e, t, null, r);
	}, e.flushSync = function(e) {
		var t = l.T, n = i.p;
		try {
			if (l.T = null, i.p = 2, e) return e();
		} finally {
			l.T = t, i.p = n, i.d.f();
		}
	}, e.preconnect = function(e, t) {
		typeof e == "string" && (t ? (t = t.crossOrigin, t = typeof t == "string" ? t === "use-credentials" ? t : "" : void 0) : t = null, i.d.C(e, t));
	}, e.prefetchDNS = function(e) {
		typeof e == "string" && i.d.D(e);
	}, e.preinit = function(e, t) {
		if (typeof e == "string" && t && typeof t.as == "string") {
			var n = t.as, r = d(n, t.crossOrigin), a = typeof t.integrity == "string" ? t.integrity : void 0, o = typeof t.fetchPriority == "string" ? t.fetchPriority : void 0;
			n === "style" ? i.d.S(e, typeof t.precedence == "string" ? t.precedence : void 0, {
				crossOrigin: r,
				integrity: a,
				fetchPriority: o
			}) : n === "script" && i.d.X(e, {
				crossOrigin: r,
				integrity: a,
				fetchPriority: o,
				nonce: typeof t.nonce == "string" ? t.nonce : void 0
			});
		}
	}, e.preinitModule = function(e, t) {
		if (typeof e == "string") {
			if (typeof t == "object" && t) {
				if (t.as == null || t.as === "script") {
					var n = d(t.as, t.crossOrigin);
					i.d.M(e, {
						crossOrigin: n,
						integrity: typeof t.integrity == "string" ? t.integrity : void 0,
						nonce: typeof t.nonce == "string" ? t.nonce : void 0,
						fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
					});
				}
			} else t ?? i.d.M(e);
		}
	}, e.preload = function(e, t) {
		if (typeof e == "string" && typeof t == "object" && t && typeof t.as == "string") {
			var n = t.as, r = d(n, t.crossOrigin);
			i.d.L(e, n, {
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
				i.d.m(e, {
					as: typeof t.as == "string" && t.as !== "script" ? t.as : void 0,
					crossOrigin: n,
					integrity: typeof t.integrity == "string" ? t.integrity : void 0,
					nonce: typeof t.nonce == "string" ? t.nonce : void 0,
					fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
				});
			} else i.d.m(e);
		}
	}, e.requestFormReset = function(e) {
		i.d.r(e);
	}, e.unstable_batchedUpdates = function(e, t) {
		return e(t);
	}, e.useFormState = function(e, t, n) {
		return l.H.useFormState(e, t, n);
	}, e.useFormStatus = function() {
		return l.H.useHostTransitionStatus();
	}, e.version = "19.3.1";
})), m = /* @__PURE__ */ o(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = p();
})), h = /* @__PURE__ */ o(((e) => {
	var t = f(), n = u(), r = m();
	function i(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function a(e) {
		return !(!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11);
	}
	function o(e) {
		for (var t = e, n = t; n && !n.alternate;) t = n, t.flags & 4098 && (e = t.return), n = t.return;
		for (; t.return;) t = t.return;
		return t.tag === 3 ? e : null;
	}
	function s(e) {
		if (e.tag === 13) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function c(e) {
		if (e.tag === 31) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function l(e) {
		if (o(e) !== e) throw Error(i(188));
	}
	function d(e) {
		var t = e.alternate;
		if (!t) {
			if (t = o(e), t === null) throw Error(i(188));
			return t === e ? e : null;
		}
		for (var n = e, r = t;;) {
			var a = n.return;
			if (a === null) break;
			var s = a.alternate;
			if (s === null) {
				if (r = a.return, r !== null) {
					n = r;
					continue;
				}
				break;
			}
			if (a.child === s.child) {
				for (s = a.child; s;) {
					if (s === n) return l(a), e;
					if (s === r) return l(a), t;
					s = s.sibling;
				}
				throw Error(i(188));
			}
			if (n.return !== r.return) n = a, r = s;
			else {
				for (var c = !1, u = a.child; u;) {
					if (u === n) {
						c = !0, n = a, r = s;
						break;
					}
					if (u === r) {
						c = !0, r = a, n = s;
						break;
					}
					u = u.sibling;
				}
				if (!c) {
					for (u = s.child; u;) {
						if (u === n) {
							c = !0, n = s, r = a;
							break;
						}
						if (u === r) {
							c = !0, r = s, n = a;
							break;
						}
						u = u.sibling;
					}
					if (!c) throw Error(i(189));
				}
			}
			if (n.alternate !== r) throw Error(i(190));
		}
		if (n.tag !== 3) throw Error(i(188));
		return n.stateNode.current === n ? e : t;
	}
	function p(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e;
		for (e = e.child; e !== null;) {
			if (t = p(e), t !== null) return t;
			e = e.sibling;
		}
		return null;
	}
	function h(e, t, n, r, i, a) {
		for (; e !== null;) {
			if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && n(e, r, i, a) || (e.tag !== 22 || e.memoizedState === null) && (t || e.tag !== 5 && e.tag !== 27) && h(e.child, t, n, r, i, a)) return !0;
			e = e.sibling;
		}
		return !1;
	}
	function g(e) {
		for (e = e.return; e !== null;) {
			if (e.tag === 3 || e.tag === 5 || e.tag === 27) return e;
			e = e.return;
		}
		return null;
	}
	function _(e) {
		var t = !1;
		for (e = e.return; e !== null && (e.tag === 4 && (t = !0), e.tag !== 3 && e.tag !== 5 && e.tag !== 27);) e = e.return;
		return t;
	}
	function v(e) {
		var t = [null, null], n = g(e);
		return n === null || y(t, e, n.child, { foundSelf: !1 }), t;
	}
	function y(e, t, n, r) {
		for (; n !== null;) {
			if (n === t) r.foundSelf = !0;
			else if (n.tag === 5 || n.tag === 27 || n.tag === 6) {
				if (r.foundSelf) return e[1] = n, !0;
				e[0] = n;
			} else if ((n.tag !== 22 || n.memoizedState === null) && y(e, t, n.child, r)) return !0;
			n = n.sibling;
		}
		return !1;
	}
	function b(e) {
		switch (e.tag) {
			case 5:
			case 27:
			case 6: return e.stateNode;
			case 3: return e.stateNode.containerInfo;
			default: throw Error(i(559));
		}
	}
	var x = null, S = null;
	function C(e, t, n) {
		return e === n || e === t && (x = e, !0);
	}
	function w(e, t, n) {
		return e === n ? (S = e, !1) : e === t && (S !== null && (x = e), !0);
	}
	function T(e) {
		if (e === null) return null;
		do
			e = e === null ? null : e.return;
		while (e && e.tag !== 5 && e.tag !== 27 && e.tag !== 3);
		return e || null;
	}
	function E(e, t, n) {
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
	var D = Object.assign, O = Symbol.for("react.element"), k = Symbol.for("react.transitional.element"), A = Symbol.for("react.portal"), j = Symbol.for("react.fragment"), M = Symbol.for("react.strict_mode"), N = Symbol.for("react.profiler"), P = Symbol.for("react.consumer"), F = Symbol.for("react.context"), ee = Symbol.for("react.forward_ref"), I = Symbol.for("react.suspense"), L = Symbol.for("react.suspense_list"), R = Symbol.for("react.memo"), z = Symbol.for("react.lazy"), B = Symbol.for("react.activity"), te = Symbol.for("react.legacy_hidden"), ne = Symbol.for("react.memo_cache_sentinel"), re = Symbol.for("react.view_transition"), ie = Symbol.for("react.recoverable"), ae = Symbol.iterator;
	function V(e) {
		return typeof e != "object" || !e ? null : (e = ae && e[ae] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var oe = Symbol.for("react.client.reference");
	function se(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === oe ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case j: return "Fragment";
			case N: return "Profiler";
			case M: return "StrictMode";
			case I: return "Suspense";
			case L: return "SuspenseList";
			case B: return "Activity";
			case re: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case A: return "Portal";
			case F: return e.displayName || "Context";
			case P: return (e._context.displayName || "Context") + ".Consumer";
			case ee:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case R: return t = e.displayName || null, t === null ? se(e.type) || "Memo" : t;
			case z:
				t = e._payload, e = e._init;
				try {
					return se(e(t));
				} catch {}
		}
		return null;
	}
	var ce = Array.isArray, H = n.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, U = r.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, le = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, ue = [], de = -1;
	function fe(e) {
		return { current: e };
	}
	function pe(e) {
		0 > de || (e.current = ue[de], ue[de] = null, de--);
	}
	function W(e, t) {
		de++, ue[de] = e.current, e.current = t;
	}
	var me = fe(null), he = fe(null), ge = fe(null), _e = fe(null);
	function ve(e, t) {
		switch (W(ge, t), W(he, e), W(me, null), t.nodeType) {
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
		pe(me), W(me, e);
	}
	function ye() {
		pe(me), pe(he), pe(ge);
	}
	function be(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, W(_e, e)), t = me.current;
		var n = dp(t, e.type);
		t !== n && (W(he, e), W(me, n));
	}
	function xe(e) {
		he.current === e && (pe(me), pe(he)), _e.current === e && (pe(_e), sh._currentValue = le);
	}
	var Se, Ce;
	function we(e) {
		if (Se === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			Se = t && t[1] || "", Ce = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + Se + e + Ce;
	}
	var Te = !1;
	function Ee(e, t) {
		if (!e || Te) return "";
		Te = !0;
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
			Te = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? we(n) : "";
	}
	function De(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return we(e.type);
			case 16: return we("Lazy");
			case 13: return e.child !== t && t !== null ? we("Suspense Fallback") : we("Suspense");
			case 19: return we("SuspenseList");
			case 0:
			case 15: return Ee(e.type, !1);
			case 11: return Ee(e.type.render, !1);
			case 1: return Ee(e.type, !0);
			case 31: return we("Activity");
			case 30: return we("ViewTransition");
			default: return "";
		}
	}
	function Oe(e) {
		try {
			var t = "", n = null;
			do
				t += De(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var ke = Object.prototype.hasOwnProperty, Ae = t.unstable_scheduleCallback, je = t.unstable_cancelCallback, Me = t.unstable_shouldYield, Ne = t.unstable_requestPaint, Pe = t.unstable_now, Fe = t.unstable_getCurrentPriorityLevel, Ie = t.unstable_ImmediatePriority, Le = t.unstable_UserBlockingPriority, Re = t.unstable_NormalPriority, ze = t.unstable_LowPriority, Be = t.unstable_IdlePriority, Ve = t.log, He = t.unstable_setDisableYieldValue, Ue = null, We = null;
	function Ge(e) {
		if (typeof Ve == "function" && He(e), We && typeof We.setStrictMode == "function") try {
			We.setStrictMode(Ue, e);
		} catch {}
	}
	var Ke = Math.clz32 ? Math.clz32 : Ye, qe = Math.log, Je = Math.LN2;
	function Ye(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - (qe(e) / Je | 0) | 0;
	}
	var Xe = 256, Ze = 262144, Qe = 4194304;
	function $e(e) {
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
	function et(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = $e(n))) : i = $e(o) : i = $e(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = $e(n))) : i = $e(o)) : i = $e(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function tt(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function nt(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - Ke(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function rt(e, t) {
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
	function it() {
		var e = Qe;
		return Qe <<= 1, !(Qe & 62914560) && (Qe = 4194304), e;
	}
	function at(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function ot(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function st(e, t, n, r, i, a) {
		var o = e.pendingLanes;
		e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
		var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
		for (n = o & ~n; 0 < n;) {
			var u = 31 - Ke(n), d = 1 << u;
			s[u] = 0, c[u] = -1;
			var f = l[u];
			if (f !== null) for (l[u] = null, u = 0; u < f.length; u++) {
				var p = f[u];
				p !== null && (p.lane &= -536870913);
			}
			n &= ~d;
		}
		r !== 0 && ct(e, r, 0), a !== 0 && i === 0 && e.tag !== 0 && (e.suspendedLanes |= a & ~(o & ~t));
	}
	function ct(e, t, n) {
		e.pendingLanes |= t, e.suspendedLanes &= ~t;
		var r = 31 - Ke(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function lt(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - Ke(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function ut(e, t) {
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
		var e = U.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function mt(e, t) {
		var n = U.p;
		try {
			return U.p = e, t();
		} finally {
			U.p = n;
		}
	}
	var ht = Math.random().toString(36).slice(2), gt = "__reactFiber$" + ht, _t = "__reactProps$" + ht, vt = "__reactContainer$" + ht, yt = "__reactEvents$" + ht, bt = "__reactListeners$" + ht, xt = "__reactHandles$" + ht, St = "__reactResources$" + ht, Ct = "__reactMarker$" + ht, wt = "__reactLoad$" + ht;
	function Tt(e) {
		delete e[gt], delete e[_t], delete e[bt], delete e[xt];
	}
	function Et(e) {
		var t;
		if (t = e[gt]) return t;
		for (var n = e.parentNode; n;) {
			if (t = n[vt] || n[gt]) {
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
	function Dt(e) {
		if (e = e[gt] || e[vt]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function Ot(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(i(33));
	}
	function kt(e) {
		var t = e[St];
		return t ||= e[St] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function At(e) {
		e[Ct] = !0;
	}
	function jt(e) {
		e[wt] = void 0;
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
		return ke.call(Rt, e) ? !0 : ke.call(Lt, e) ? !1 : It.test(e) ? Rt[e] = !0 : (Lt[e] = !0, !1);
	}
	var G = !1;
	function Bt() {
		var e = G;
		return G = !1, e;
	}
	function Vt(e, t, n) {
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
	function Ht(e, t, n) {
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
	function Ut(e, t, n, r) {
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
	function Wt(e) {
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
	function Gt(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function K(e, t, n) {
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
			var t = Gt(e) ? "checked" : "value";
			e._valueTracker = K(e, t, "" + e[t]);
		}
	}
	function qt(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Gt(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var Jt = /[\n"\\]/g;
	function Yt(e) {
		return e.replace(Jt, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function Xt(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + Wt(t)) : e.value !== "" + Wt(t) && (e.value = "" + Wt(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : Qt(e, Wt(n)) : o === "number" && e.value == t ? Qt(e, Wt(e.value)) : Qt(e, Wt(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + Wt(s) : e.removeAttribute("name");
	}
	function Zt(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				Kt(e);
				return;
			}
			n = n == null ? "" : "" + Wt(n), t = t == null ? n : "" + Wt(t), s || t === e.value || (e.value = t), e.defaultValue = t;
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
			for (n = "" + Wt(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function en(e, t, n) {
		t != null && (t = "" + Wt(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + Wt(n);
	}
	function tn(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(i(92));
				if (ce(r)) {
					if (1 < r.length) throw Error(i(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = Wt(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), Kt(e);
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
		if (t != null && typeof t != "object") throw Error(i(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", G = !0);
			for (var a in t) r = t[a], t.hasOwnProperty(a) && n[a] !== r && (an(e, a, r), G = !0);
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
		var t = Dt(e);
		if (t && (e = t.stateNode)) {
			var n = e[_t] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (Xt(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + Yt("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var a = r[_t] || null;
								if (!a) throw Error(i(90));
								Xt(r, a.value, a.defaultValue, a.defaultValue, a.checked, a.defaultChecked, a.type, a.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && qt(r);
					}
					break a;
				case "textarea":
					en(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && $t(e, !!n.multiple, t, !1);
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
		var r = n[_t] || null;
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
		if (n && typeof n != "function") throw Error(i(231, t, typeof n));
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
		return D(t.prototype, {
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
	}, Mn = An(jn), Nn = D({}, jn, {
		view: 0,
		detail: 0
	}), Pn = An(Nn), Fn, In, Ln, Rn = D({}, Nn, {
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
	}), zn = An(Rn), Bn = An(D({}, Rn, { dataTransfer: 0 })), Vn = An(D({}, Nn, { relatedTarget: 0 })), Hn = An(D({}, jn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), Un = An(D({}, jn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Wn = An(D({}, jn, { data: 0 })), Gn = {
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
	var Xn = An(D({}, Nn, {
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
	})), Zn = An(D({}, Rn, {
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
	})), Qn = An(D({}, jn, { submitter: 0 })), $n = An(D({}, Nn, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: Yn
	})), er = An(D({}, jn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), tr = An(D({}, Rn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), nr = An(D({}, jn, {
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
		if (qt(Ot(e))) return e;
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
			if (!ke.call(t, i) || !Pr(e[i], t[i])) return !1;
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
		oi.set(e, t), Pt(t, [e]);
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
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - Ke(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function Si(e) {
		if (50 < Dd) throw Dd = 0, Od = null, Error(i(185));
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
	function ki(e, t, n, r, a, o) {
		var s = 0;
		if (r = e, typeof r == "function") Ei(r) && (s = 1);
		else if (typeof r == "string") s = qm(e, n, me.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case B: return e = Ti(31, n, t, a), e.elementType = B, e.lanes = o, e;
			case j: return Ai(n.children, a, o, t);
			case M:
				s = 8, a |= 24;
				break;
			case N: return e = Ti(12, n, t, a | 2), e.elementType = N, e.lanes = o, e;
			case I: return e = Ti(13, n, t, a), e.elementType = I, e.lanes = o, e;
			case L: return e = Ti(19, n, t, a), e.elementType = L, e.lanes = o, e;
			case te:
			case re: return e = a | 32, e = Ti(30, n, t, e), e.elementType = re, e.lanes = o, e.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}, e;
			default:
				if (typeof r == "object" && r) switch (r.$$typeof) {
					case F:
						s = 10;
						break a;
					case P:
						s = 9;
						break a;
					case ee:
						s = 11;
						break a;
					case R:
						s = 14;
						break a;
					case z:
						s = 16, r = null;
						break a;
				}
				s = 29, n = Error(i(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = Ti(s, n, t, a), t.elementType = e, t.type = r, t.lanes = o, t;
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
				stack: Oe(t)
			}, Pi.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: Oe(t)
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
		var i = 32 - Ke(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - Ke(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, Ui = 1 << 32 - Ke(t) + i | n << i | r, Wi = a + e;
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
	var Xi = null, Zi = null, q = !1, Qi = null, $i = !1, ea = Error(i(519));
	function ta(e) {
		throw sa(Fi(Error(i(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), ea;
	}
	function na(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[gt] = e, t[_t] = r, n) {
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
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(317));
			Zi = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(317));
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
	var ca = fe(null), la = null, ua = null;
	function da(e, t, n) {
		W(ca, t._currentValue), t._currentValue = n;
	}
	function fa(e) {
		e._currentValue = ca.current, pe(ca);
	}
	function pa(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function ma(e, t, n, r) {
		var a = e.child;
		for (a !== null && (a.return = e); a !== null;) {
			var o = a.dependencies;
			if (o !== null) {
				var s = a.child;
				o = o.firstContext;
				a: for (; o !== null;) {
					var c = o;
					o = a;
					for (var l = 0; l < t.length; l++) if (c.context === t[l]) {
						o.lanes |= n, c = o.alternate, c !== null && (c.lanes |= n), pa(o.return, n, e), r || (s = null);
						break a;
					}
					o = c.next;
				}
			} else if (a.tag === 18) {
				if (s = a.return, s === null) throw Error(i(341));
				s.lanes |= n, o = s.alternate, o !== null && (o.lanes |= n), pa(s, n, e), s = null;
			} else a.tag === 13 && a.memoizedState !== null && a.memoizedState.dehydrated === null ? (a.lanes |= n, s = a.alternate, s !== null && (s.lanes |= n), pa(a.return, n, e), s = a.child, s = s === null ? null : s.sibling) : s = a.child;
			if (s !== null) s.return = a;
			else for (s = a; s !== null;) {
				if (s === e) {
					s = null;
					break;
				}
				if (a = s.sibling, a !== null) {
					a.return = s.return, s = a;
					break;
				}
				s = s.return;
			}
			a = s;
		}
	}
	function ha(e, t, n, r) {
		e = null;
		for (var a = t, o = !1; a !== null;) {
			if (!o) {
				if (a.flags & 524288) o = !0;
				else if (a.flags & 262144) break;
			}
			if (a.tag === 10) {
				var s = a.alternate;
				if (s === null) throw Error(i(387));
				if (s = s.memoizedProps, s !== null) {
					var c = a.type;
					Pr(a.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (a === _e.current) {
				if (s = a.alternate, s === null) throw Error(i(387));
				s.memoizedState.memoizedState !== a.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			a = a.return;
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
			if (e === null) throw Error(i(308));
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
		$$typeof: F,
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
	var La = H.S;
	H.S = function(e, t) {
		if (pd = Pe(), typeof t == "object" && t && typeof t.then == "function" && Pa(e, t), Oa !== null) for (var n = yf; n !== null;) Da(n, Oa), n = n.next;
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
	var Ra = fe(null);
	function za() {
		var e = Ra.current;
		return e === null ? Xu.pooledCache : e;
	}
	function Ba(e, t) {
		t === null ? W(Ra, Ra.current) : W(Ra, t.pool);
	}
	function Va() {
		var e = za();
		return e === null ? null : {
			parent: wa._currentValue,
			pool: e
		};
	}
	var Ha = Error(i(460)), Ua = Error(i(474)), Wa = Error(i(542)), Ga = { then: function() {} };
	function Ka(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function qa(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(dn, dn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, Za(e), e === void 0 && !("reason" in t) ? Error(i(600)) : e;
			default:
				if (typeof t.status == "string") t.then(dn, dn);
				else {
					if (e = Xu, e !== null && 100 < e.shellSuspendCounter) throw Error(i(482));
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
		if (Ya === null) throw Error(i(459));
		var e = Ya;
		return Ya = null, e;
	}
	function Za(e) {
		if (e === Ha || e === Wa) throw Error(i(483));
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
		throw t.$$typeof === O ? Error(i(525)) : (e = Object.prototype.toString.call(t), Error(i(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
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
		function a(e, t) {
			return e = Di(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = ji(n, e.mode, r), t.return = e, t) : (t = a(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var i = n.type;
			return i === j ? (e = d(e, t, n.props.children, r, n.key), to(e, n), e) : t !== null && (t.elementType === i || typeof i == "object" && i && i.$$typeof === z && Ja(i) === t.type) ? (t = a(t, n.props), to(t, n), t.return = e, t) : (t = ki(n.type, n.key, n.props, null, e.mode, r), to(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = Ni(n, e.mode, r), t.return = e, t) : (t = a(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, i) {
			return t === null || t.tag !== 7 ? (t = Ai(n, e.mode, r, i), t.return = e, t) : (t = a(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = ji("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case k: return n = ki(t.type, t.key, t.props, null, e.mode, n), to(n, t), n.return = e, n;
					case A: return t = Ni(t, e.mode, n), t.return = e, t;
					case z: return t = Ja(t), f(e, t, n);
				}
				if (ce(t) || V(t)) return t = Ai(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, eo(t), n);
				if (t.$$typeof === F) return f(e, ya(e, t), n);
				no(e, t);
			}
			return null;
		}
		function p(e, t, n, r) {
			var i = t === null ? null : t.key;
			if (typeof n == "string" && n !== "" || typeof n == "number" || typeof n == "bigint") return i === null ? c(e, t, "" + n, r) : null;
			if (typeof n == "object" && n) {
				switch (n.$$typeof) {
					case k: return n.key === i ? l(e, t, n, r) : null;
					case A: return n.key === i ? u(e, t, n, r) : null;
					case z: return n = Ja(n), p(e, t, n, r);
				}
				if (ce(n) || V(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, eo(n), r);
				if (n.$$typeof === F) return p(e, t, ya(e, n), r);
				no(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case k: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case A: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case z: return r = Ja(r), m(e, t, n, r, i);
				}
				if (ce(r) || V(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, eo(r), i);
				if (r.$$typeof === F) return m(e, t, n, ya(t, r), i);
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
		function g(a, s, c, l) {
			if (c == null) throw Error(i(151));
			for (var u = null, d = null, h = s, g = s = 0, _ = null, v = c.next(); h !== null && !v.done; g++, v = c.next()) {
				h.index > g ? (_ = h, h = null) : _ = h.sibling;
				var y = p(a, h, v.value, l);
				if (y === null) {
					h === null && (h = _);
					break;
				}
				e && h && y.alternate === null && t(a, h), s = o(y, s, g), d === null ? u = y : d.sibling = y, d = y, h = _;
			}
			if (v.done) return n(a, h), q && Gi(a, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(a, v.value, l), v !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
				return q && Gi(a, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, a, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(a, e);
			}), q && Gi(a, g), u;
		}
		function _(e, r, o, c) {
			if (typeof o == "object" && o && o.type === j && o.key === null && o.props.ref === void 0 && (o = o.props.children), typeof o == "object" && o) {
				switch (o.$$typeof) {
					case k:
						a: {
							for (var l = o.key; r !== null;) {
								if (r.key === l) {
									if (l = o.type, l === j) {
										if (r.tag === 7) {
											n(e, r.sibling), c = a(r, o.props.children), to(c, o), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === z && Ja(l) === r.type) {
										n(e, r.sibling), c = a(r, o.props), to(c, o), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							o.type === j ? (c = Ai(o.props.children, e.mode, c, o.key), to(c, o), c.return = e, e = c) : (c = ki(o.type, o.key, o.props, null, e.mode, c), to(c, o), c.return = e, e = c);
						}
						return s(e);
					case A:
						a: {
							for (l = o.key; r !== null;) {
								if (r.key === l) {
									if (r.tag === 4 && r.stateNode.containerInfo === o.containerInfo && r.stateNode.implementation === o.implementation) {
										n(e, r.sibling), c = a(r, o.children || []), c.return = e, e = c;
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
					case z: return o = Ja(o), _(e, r, o, c);
				}
				if (ce(o)) return h(e, r, o, c);
				if (V(o)) {
					if (l = V(o), typeof l != "function") throw Error(i(150));
					return o = l.call(o), g(e, r, o, c);
				}
				if (typeof o.then == "function") return _(e, r, eo(o), c);
				if (o.$$typeof === F) return _(e, r, ya(e, o), c);
				no(e, o);
			}
			return typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint" ? (o = "" + o, r !== null && r.tag === 6 ? (n(e, r.sibling), c = a(r, o), c.return = e, e = c) : (n(e, r), c = ji(o, e.mode, c), c.return = e, e = c), s(e)) : n(e, r);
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
			r &= e.pendingLanes, n |= r, t.lanes = n, lt(e, n);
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
								d = D({}, d, f);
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
		if (typeof e != "function") throw Error(i(191, e));
		e.call(t);
	}
	function vo(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) _o(n[e], t);
	}
	var yo = fe(null), bo = fe(0);
	function xo(e, t) {
		e = nd, W(bo, e), W(yo, t), nd = e | t.baseLanes;
	}
	function So() {
		W(bo, nd), W(yo, yo.current);
	}
	function Co() {
		nd = bo.current, pe(yo), pe(bo);
	}
	var wo = fe(null), To = null;
	function Eo(e) {
		var t = e.alternate;
		W(jo, jo.current & 1), W(wo, e), To === null && (t === null || yo.current !== null || t.memoizedState !== null) && (To = e);
	}
	function Do(e) {
		W(jo, jo.current), W(wo, e), To === null && (To = e);
	}
	function Oo(e) {
		e.tag === 22 ? (W(jo, jo.current), W(wo, e), To === null && (To = e)) : ko();
	}
	function ko() {
		W(jo, jo.current), W(wo, wo.current);
	}
	function Ao(e) {
		pe(wo), To === e && (To = null), pe(jo);
	}
	var jo = fe(0);
	function Mo(e, t) {
		W(wo, wo.current), W(jo, t);
	}
	function No(e) {
		pe(jo), pe(wo), To === e && (To = null);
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
		throw Error(i(321));
	}
	function Ko(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Pr(e[n], t[n])) return !1;
		return !0;
	}
	function qo(e, t, n, r, i, a) {
		return Fo = a, J = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, H.H = e === null || e.memoizedState === null ? uc : dc, Bo = !1, a = n(r, i), Bo = !1, zo && (a = Yo(t, n, r, i)), Jo(e), a;
	}
	function Jo(e) {
		H.H = lc;
		var t = Io !== null && Io.next !== null;
		if (Fo = 0, Lo = Io = J = null, Ro = !1, Ho = 0, Uo = null, t) throw Error(i(300));
		e === null || Oc || (e = e.dependencies, e !== null && ga(e) && (Oc = !0));
	}
	function Yo(e, t, n, r) {
		J = e;
		var a = 0;
		do {
			if (zo && (Uo = null), Ho = 0, zo = !1, 25 <= a) throw Error(i(301));
			if (a += 1, Lo = Io = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			H.H = fc, o = t(n, r);
		} while (zo);
		return o;
	}
	function Xo() {
		var e = H.H, t = e.useState()[0];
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
			if (e === null) throw J.alternate === null ? Error(i(467)) : Error(i(310));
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
		return Ho += 1, Uo === null && (Uo = []), e = qa(Uo, e, t), t = J, (Lo === null ? t.memoizedState : Lo.next) === null && (t = t.alternate, H.H = t === null || t.memoizedState === null ? uc : dc), e;
	}
	function is(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return rs(e);
			if (e.$$typeof === ie) return;
			if (e.$$typeof === F) return va(e);
		}
		throw Error(i(438, String(e)));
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
		}, n === null && (n = ns(), J.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = ne;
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
		if (r === null) throw Error(i(311));
		r.lastRenderedReducer = n;
		var a = e.baseQueue, o = r.pending;
		if (o !== null) {
			if (a !== null) {
				var s = a.next;
				a.next = o.next, o.next = s;
			}
			t.baseQueue = a = o, r.pending = null;
		}
		if (o = e.baseState, a === null) e.memoizedState = o;
		else {
			t = a.next;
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
		return a === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function ls(e) {
		var t = ts(), n = t.queue;
		if (n === null) throw Error(i(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, a = n.pending, o = t.memoizedState;
		if (a !== null) {
			n.pending = null;
			var s = a = a.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== a);
			Pr(o, t.memoizedState) || (Oc = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function us(e, t, n) {
		var r = J, a = ts(), o = q;
		if (o) {
			if (n === void 0) throw Error(i(407));
			n = n();
		} else n = t();
		var s = !Pr((Io || a).memoizedState, n);
		if (s && (a.memoizedState = n, Oc = !0), a = a.queue, Fs(ps.bind(null, r, a, e), [e]), e = a.getSnapshot !== t || s || Lo !== null && !!(Lo.memoizedState.tag & 1), As(e ? 9 : 8, { destroy: void 0 }, fs.bind(null, r, a, n, t), null), e) {
			if (r.flags |= 2048, Xu === null) throw Error(i(349));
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
				Ge(!0);
				try {
					n();
				} finally {
					Ge(!1);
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
	function vs(e, t, n, r, a) {
		if (oc(e)) throw Error(i(485));
		if (e = t.action, e !== null) {
			var o = {
				payload: a,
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
			H.T === null ? o.isTransition = !1 : n(!0), r(o), n = t.pending, n === null ? (o.next = t.pending = o, ys(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function ys(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = H.T, o = {};
			o.types = a === null ? null : a.types, H.T = o;
			try {
				var s = n(i, r), c = H.S;
				c !== null && c(o, s), bs(e, t, s);
			} catch (n) {
				Ss(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), H.T = a;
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
			if (X & 2) throw Error(i(440));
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
			Ge(!0);
			try {
				e();
			} finally {
				Ge(!1);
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
		var a = U.p;
		U.p = a !== 0 && 8 > a ? a : 8;
		var o = H.T, s = {};
		s.types = o === null ? null : o.types, H.T = s, ac(e, !1, t, n);
		try {
			var c = i(), l = H.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? ic(e, t, Ia(c, r), kd(e)) : ic(e, t, r, kd(e));
		} catch (n) {
			ic(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, kd());
		} finally {
			U.p = a, o !== null && s.types !== null && (o.types = s.types), H.T = o;
		}
	}
	function Js() {}
	function Ys(e, t, n, r) {
		if (e.tag !== 5) throw Error(i(476));
		var a = Xs(e).queue;
		qs(e, a, t, le, n === null ? Js : function() {
			return Zs(e), n(r);
		});
	}
	function Xs(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: le,
			baseState: le,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: os,
				lastRenderedState: le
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
			if (t) throw Error(i(479));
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
			r &= e.pendingLanes, n |= r, t.lanes = n, lt(e, n);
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
				Ge(!0);
				try {
					e();
				} finally {
					Ge(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = es();
			if (n !== void 0) {
				var i = n(t);
				if (Bo) {
					Ge(!0);
					try {
						n(t);
					} finally {
						Ge(!1);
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
			var r = J, a = es();
			if (q) {
				if (n === void 0) throw Error(i(407));
				n = n();
			} else {
				if (n = t(), Xu === null) throw Error(i(349));
				Q & 127 || ds(r, t, n);
			}
			a.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return a.queue = o, Ps(ps.bind(null, r, o, e), [e]), r.flags |= 2048, As(9, { destroy: void 0 }, fs.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = es(), t = Xu.identifierPrefix;
			if (q) {
				var n = Wi, r = Ui;
				n = (r & ~(1 << 32 - Ke(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Vo++, 0 < n && (t += "H" + n.toString(32)), t += "_";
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
				if (X & 2) throw Error(i(440));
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
		t = e.memoizedState, n = n(r, t), n = n == null ? t : D({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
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
		if (e = e.defaultProps) for (var i in n === t && (n = D({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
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
	function Ec(e, t, n, r, a) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && ha(t, n, a, !0), n = wo.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return To === null ? Wd() : n.alternate === null && rd === 0 && (rd = 3), n.flags &= -257, n.flags |= 65536, n.lanes = a, r === Ga ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), pf(e, r, a)), !1;
					case 22: return n.flags |= 65536, r === Ga ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), pf(e, r, a)), !1;
				}
				throw Error(i(435, n.tag));
			}
			return pf(e, r, a), Wd(), !1;
		}
		if (q) return t = wo.current, t === null ? (r !== ea && (t = Error(i(423), { cause: r }), sa(Fi(t, n))), e = e.current.alternate, e.flags |= 65536, a &= -a, e.lanes |= a, r = Fi(r, n), a = Cc(e.stateNode, r, a), po(e, a), rd !== 4 && (rd = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = a, r !== ea && (e = Error(i(422), { cause: r }), sa(Fi(e, n)))), !1;
		var o = Error(i(520), { cause: r });
		if (o = Fi(o, n), ld === null ? ld = [o] : ld.push(o), rd !== 4 && (rd = 2), t === null) return !0;
		r = Fi(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = a & -a, n.lanes |= e, e = Cc(n.stateNode, r, e), po(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (gd === null || !gd.has(o)))) return n.flags |= 65536, a &= -a, n.lanes |= a, a = wc(a), Tc(a, e, n, r), po(n, a), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var Dc = Error(i(461)), Oc = !1;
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
		var r = t.pendingProps, a = !!(t.flags & 128);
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
			if (Do(t), a) {
				if (t.flags & 256) t.flags &= -257, t = Lc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(i(558));
			} else if (Oc || ha(e, t, n, !1), a = (n & e.childLanes) !== 0, Oc || a) {
				if (yo.current === null) {
					if (r = Xu, r !== null && (s = ut(r, n), s !== 0 && s !== o.retryLane)) throw o.retryLane = s, bi(e, s), Md(r, e, s), Dc;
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
			if (typeof n != "function" && typeof n != "object") throw Error(i(284));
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
	function Zc(e, t, n, r, a, o, s, c) {
		if (n) return t.flags & 256 ? (Eo(t), t.flags &= -257, Xc(e, t, c)) : t.memoizedState === null ? (ko(), o = a.fallback, s = t.mode, a = Yc({
			mode: "visible",
			children: a.children
		}, s), o = Ai(o, s, c, null), o.flags |= 2, a.return = t, o.return = t, a.sibling = o, t.child = a, io(t, e.child, null, c), a = t.child, a.memoizedState = Gc(c), a.childLanes = Kc(e, r, c), t.memoizedState = Wc, Pc(null, a)) : (ko(), t.child = e.child, t.flags |= 128, null);
		if (Eo(t), sm(o)) {
			if (r = o.nextSibling && o.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (a = Error(i(419)), a.stack = "", a.digest = r, sa({
				value: a,
				source: null,
				stack: null
			})), Xc(e, t, c);
		}
		if (Oc || ha(e, t, c, !1), r = (c & e.childLanes) !== 0, Oc || r) {
			if (yo.current !== null) return Xc(e, t, c);
			if (r = Xu, r !== null && (a = ut(r, c), a !== 0 && a !== s.retryLane)) throw s.retryLane = a, bi(e, a), Md(r, e, a), Dc;
			return om(o) || Wd(), Xc(e, t, c);
		}
		return om(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, Zi = lm(o.nextSibling), Xi = t, q = !0, Qi = null, $i = !1, e !== null && Yi(t, e), t = Jc(t, a.children), t.flags |= 134221824, t);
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
		if (e !== null && t.child !== e.child) throw Error(i(153));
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
				ve(t, t.stateNode.containerInfo), da(t, wa, e.memoizedState.cache), aa();
				break;
			case 27:
			case 5:
				be(t);
				break;
			case 4:
				ve(t, t.stateNode.containerInfo);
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
							var a = e.$$typeof;
							if (a === ee) {
								t.tag = 11, t = Ac(null, t, e, r, n);
								break a;
							}
							if (a === R) {
								t.tag = 14, t = jc(null, t, e, r, n);
								break a;
							}
							if (a === F) {
								t.tag = 10, t.type = e, t = rl(null, t, n);
								break a;
							}
						}
						throw t = se(e) || e, Error(i(306, t, ""));
					}
				}
				return t;
			case 0: return Bc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, a = _c(r, t.pendingProps), Hc(e, t, r, a, n);
			case 3:
				a: {
					if (ve(t, t.stateNode.containerInfo), e === null) throw Error(i(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					a = o.element, co(e, t), go(t, r, null, n);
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
						if (r !== a) {
							a = Fi(Error(i(424)), t), sa(a), t = Uc(e, t, r, n);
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
						if (aa(), r === a) {
							t = il(e, t, n);
							break a;
						}
						kc(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return zc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : q || (t.stateNode = fp(t.type, t.pendingProps, ge.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return be(t), e === null && q && (r = t.stateNode = hm(t.type, t.pendingProps, ge.current), Xi = t, $i = !0, a = Zi, Sp(t.type) ? (um = a, Zi = lm(r.firstChild)) : Zi = a), kc(e, t, t.pendingProps.children, n), zc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && q && ((a = r = Zi) && (r = rm(r, t.type, t.pendingProps, $i), r === null ? a = !1 : (t.stateNode = r, Xi = t, Zi = lm(r.firstChild), $i = !1, a = !0)), a || ta(t)), be(t), a = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, pp(a, o) ? r = null : s !== null && pp(a, s) && (t.flags |= 32), t.memoizedState !== null && (a = qo(e, t, Xo, null, null, n), sh._currentValue = a), zc(e, t), kc(e, t, r, n), t.child;
			case 6: return e === null && q && ((e = n = Zi) && (n = im(n, t.pendingProps, $i), n === null ? e = !1 : (t.stateNode = n, Xi = t, Zi = null, e = !0)), e || ta(t)), null;
			case 13: return qc(e, t, n);
			case 4: return ve(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = io(t, null, r, n) : kc(e, t, r, n), t.child;
			case 11: return Ac(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, zc(e, t), kc(e, t, r, n), t.child;
			case 8: return kc(e, t, t.pendingProps.children, n), t.child;
			case 12: return kc(e, t, t.pendingProps.children, n), t.child;
			case 10: return rl(e, t, n);
			case 9: return a = t.type._context, r = t.pendingProps.children, _a(t), a = va(a), r = r(a), t.flags |= 1, kc(e, t, r, n), t.child;
			case 14: return jc(e, t, t.type, t.pendingProps, n);
			case 15: return Mc(e, t, t.type, t.pendingProps, n);
			case 19: return nl(e, t, n);
			case 31: return Rc(e, t, n);
			case 22: return Nc(e, t, n, t.pendingProps);
			case 24: return _a(t), r = va(wa), e === null ? (a = za(), a === null && (a = Xu, o = Ta(), a.pooledCache = o, o.refCount++, o !== null && (a.pooledCacheLanes |= n), a = o), t.memoizedState = {
				parent: r,
				cache: a
			}, so(t), da(t, wa, a)) : ((e.lanes & n) !== 0 && (co(e, t), go(t, null, null, n), ho()), a = e.memoizedState, o = t.memoizedState, a.parent === r ? (r = o.cache, da(t, wa, r), r !== a.cache && ma(t, [wa], n, !0)) : (a = {
				parent: r,
				cache: r
			}, t.memoizedState = a, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = a), da(t, wa, r))), kc(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : q && qi(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : zc(e, t), kc(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(i(156, t.tag));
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
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : it(), e.lanes |= t, cd |= t);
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
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), fa(wa), ye(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (ia(t) ? cl(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, oa())), pl(t), null;
			case 26:
				var a = t.type, o = t.memoizedState;
				return e === null ? (cl(t), o === null ? (pl(t), ll(t, a, null, r, n)) : (pl(t), ul(t, o))) : o ? o === e.memoizedState ? (pl(t), t.flags &= -16777217) : (cl(t), pl(t), ul(t, o)) : (e = e.memoizedProps, e !== r && cl(t), pl(t), ll(t, a, e, r, n)), null;
			case 27:
				if (xe(t), n = ge.current, a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && cl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return pl(t), t.subtreeFlags &= -33554433, null;
					}
					e = me.current, ia(t) ? na(t, e) : (e = hm(a, r, n), t.stateNode = e, cl(t));
				}
				return pl(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (xe(t), a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && cl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return pl(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = me.current, ia(t)) na(t, o);
					else {
						var s = lp(ge.current);
						switch (o) {
							case 1:
								o = s.createElementNS("http://www.w3.org/2000/svg", a);
								break;
							case 2:
								o = s.createElementNS("http://www.w3.org/1998/Math/MathML", a);
								break;
							default: switch (a) {
								case "svg":
									o = s.createElementNS("http://www.w3.org/2000/svg", a);
									break;
								case "math":
									o = s.createElementNS("http://www.w3.org/1998/Math/MathML", a);
									break;
								case "script":
									o = s.createElement("div"), o.innerHTML = "<script><\/script>", o = o.removeChild(o.firstChild);
									break;
								case "select":
									o = typeof r.is == "string" ? s.createElement("select", { is: r.is }) : s.createElement("select"), r.multiple ? o.multiple = !0 : r.size && (o.size = r.size);
									break;
								default: o = typeof r.is == "string" ? s.createElement(a, { is: r.is }) : s.createElement(a);
							}
						}
						o[gt] = t, o[_t] = r;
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
						a: switch (np(o, a, r), a) {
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
					if (typeof r != "string" && t.stateNode === null) throw Error(i(166));
					if (e = ge.current, ia(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, a = Xi, a !== null) switch (a.tag) {
							case 27:
							case 5: r = a.memoizedProps;
						}
						e[gt] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || $f(e.nodeValue, n)), e || ta(t, !0);
					} else e = lp(e).createTextNode(r), e[gt] = t, t.stateNode = e;
				}
				return pl(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = ia(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(i(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(557));
							e[gt] = t;
						} else aa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						pl(t), e = !1;
					} else n = oa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (Ao(t), t) : (Ao(t), null);
					if (t.flags & 128) throw Error(i(558));
				}
				return pl(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (a = ia(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!a) throw Error(i(318));
							if (a = t.memoizedState, a = a === null ? null : a.dehydrated, !a) throw Error(i(317));
							a[gt] = t;
						} else aa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						pl(t), a = !1;
					} else a = oa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = a), a = !0;
					if (!a) return t.flags & 256 ? (Ao(t), t) : (Ao(t), null);
				}
				return Ao(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, a = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (a = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== a && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), dl(t, t.updateQueue), pl(t), null);
			case 4: return ye(), e === null && Uf(t.stateNode.containerInfo), t.flags |= 67108864, pl(t), null;
			case 10: return fa(t.type), pl(t), null;
			case 19:
				if (No(t), r = t.memoizedState, r === null) return pl(t), null;
				if (a = !!(t.flags & 128), o = r.rendering, o === null) {
					if (a) fl(r, !1);
					else {
						if (rd !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (o = Po(e), o !== null) {
								for (t.flags |= 128, fl(r, !1), e = o.updateQueue, t.updateQueue = e, dl(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Oi(n, e), n = n.sibling;
								return Mo(t, jo.current & 1 | 2), q && Gi(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && Pe() > md && (t.flags |= 128, a = !0, fl(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!a) {
						if (e = Po(o), e !== null) {
							if (t.flags |= 128, a = !0, e = e.updateQueue, t.updateQueue = e, dl(t, e), fl(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !q) return pl(t), null;
						} else 2 * Pe() - r.renderingStartTime > md && n !== 536870912 && (t.flags |= 128, a = !0, fl(r, !1), t.lanes = 4194304);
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
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = Pe(), e.sibling = null, o = jo.current, o = a ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || q ? Mo(t, o) : (n = o, W(wo, t), W(jo, n), To === null && (To = t)), q && Gi(t, r.treeForkCount), e;
				}
				return pl(t), null;
			case 22:
			case 23: return Ao(t), Co(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (pl(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : pl(t), n = t.updateQueue, n !== null && dl(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && pe(Ra), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), fa(wa), pl(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, pl(t), null;
		}
		throw Error(i(156, t.tag));
	}
	function hl(e, t) {
		switch (Ji(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return fa(wa), ye(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return xe(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (Ao(t), t.alternate === null) throw Error(i(340));
					aa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (Ao(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(i(340));
					aa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return No(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return ye(), null;
			case 10: return fa(t.type), null;
			case 22:
			case 23: return Ao(t), Co(), e !== null && pe(Ra), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return fa(wa), null;
			case 25: return null;
			default: return null;
		}
	}
	function gl(e, t) {
		switch (Ji(t), t.tag) {
			case 3:
				fa(wa), ye();
				break;
			case 26:
			case 27:
			case 5:
				xe(t);
				break;
			case 4:
				ye();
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
				Ao(t), Co(), e !== null && pe(Ra);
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
							h(e.child, !1, Qp, o, void 0, void 0), e.stateNode = o;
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
			ip(r, e.type, n, t), r[_t] = t;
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
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = dn)), Cl(e, r), G = !0;
		else if (i !== 4 && (i === 27 && (Cl(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Ml(e, t, n, r), e = e.sibling; e !== null;) Ml(e, t, n, r), e = e.sibling;
	}
	function Nl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), Cl(e, r), G = !0;
		else if (i !== 4 && (i === 27 && (Cl(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Nl(e, t, n, r), e = e.sibling; e !== null;) Nl(e, t, n, r), e = e.sibling;
	}
	function Pl(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[gt] = e, t[_t] = n;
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
				if (t.name == null || t.name === "auto") throw Error(i(544));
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
			var t = iu, n = e, r = t.alternate, a = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (a & 1024 && r !== null) {
						n = void 0, a = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = _c(t.type, a);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							ff(t, t.return, e);
						}
					}
					break;
				case 3:
					if (a & 1024) {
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
					n && r !== null && (n = ui(r.memoizedProps, r.stateNode), a = t.memoizedProps, a = fi(a.default, a.update), a !== "none" && Vl(r, n, a, r.memoizedState = [], !0));
					break;
				default: if (a & 1024) throw Error(i(163));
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
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, G = !0;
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
		t !== null && (e.alternate = null, hu(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && Tt(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var gu = null, _u = !1;
	function vu(e, t, n) {
		for (n = n.child; n !== null;) yu(e, t, n), n = n.sibling;
	}
	function yu(e, t, n) {
		if (We && typeof We.onCommitFiberUnmount == "function") try {
			We.onCommitFiberUnmount(Ue, n);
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
						(gu.nodeType === 9 ? gu.body : gu.nodeName === "HTML" ? gu.ownerDocument.body : gu).removeChild(n.stateNode), G = !0;
					} catch (e) {
						ff(n, t, e);
					}
					else try {
						gu.removeChild(n.stateNode), G = !0;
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
			default: throw Error(i(435, e.tag));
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
		if (r !== null) for (var a = 0; a < r.length; a++) {
			var o = r[a], s = e, c = t, l = c;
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
			if (gu === null) throw Error(i(160));
			yu(s, c, o), gu = null, _u = !1, s = o.alternate, s !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) Eu(t, e, n), t = t.sibling;
	}
	var Tu = null;
	function Eu(e, t, n) {
		var r = e.alternate, a = e.flags;
		switch (e.tag) {
			case 0:
			case 11:
			case 14:
			case 15:
				if (a & 4 && (r = e.updateQueue, r = r === null ? null : r.events, r !== null)) for (var o = 0; o < r.length; o++) {
					var s = r[o];
					s.ref.impl = s.nextImpl;
				}
				wu(t, e, n), Du(e), a & 4 && (vl(3, e, e.return), _l(3, e), vl(5, e, e.return));
				break;
			case 1:
				wu(t, e, n), Du(e), a & 512 && (Y || r === null || Sl(r, r.return)), a & 64 && eu && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (o = Tu, wu(t, e, n), Du(e), a & 512 && (Y || r === null || Sl(r, r.return)), a & 4) {
					if (a = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (eu) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, a = o.ownerDocument || o;
										b: switch (t) {
											case "title":
												r = a.getElementsByTagName("title")[0], (!r || r[Ct] || r[gt] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = a.createElement(t), a.head.insertBefore(r, a.querySelector("head > title"))), np(r, t, n), r[gt] = e, At(r), t = r;
												break a;
											case "link":
												if (o = Gm("link", "href", a).get(t + (n.href || ""))) {
													for (s = 0; s < o.length; s++) if (r = o[s], r.getAttribute("href") === (n.href == null || n.href === "" ? null : n.href) && r.getAttribute("rel") === (n.rel == null ? null : n.rel) && r.getAttribute("title") === (n.title == null ? null : n.title) && r.getAttribute("crossorigin") === (n.crossOrigin == null ? null : n.crossOrigin)) {
														o.splice(s, 1);
														break b;
													}
												}
												r = a.createElement(t), np(r, t, n), a.head.appendChild(r);
												break;
											case "meta":
												if (o = Gm("meta", "content", a).get(t + (n.content || ""))) {
													for (s = 0; s < o.length; s++) if (r = o[s], r.getAttribute("content") === (n.content == null ? null : "" + n.content) && r.getAttribute("name") === (n.name == null ? null : n.name) && r.getAttribute("property") === (n.property == null ? null : n.property) && r.getAttribute("http-equiv") === (n.httpEquiv == null ? null : n.httpEquiv) && r.getAttribute("charset") === (n.charSet == null ? null : n.charSet)) {
														o.splice(s, 1);
														break b;
													}
												}
												r = a.createElement(t), np(r, t, n), a.head.appendChild(r);
												break;
											default: throw Error(i(468, t));
										}
										r[gt] = e, At(r), t = r;
									}
									e.stateNode = t;
								}
							} else eu || Km(o, e.type, e.stateNode);
						} else e.stateNode = Bm(o, n, e.memoizedProps);
					} else a === n ? n === null && e.stateNode !== null && kl(e, e.memoizedProps, r.memoizedProps) : (a === null ? (t = r.stateNode, t === null || Y || t.parentNode.removeChild(t)) : a.count--, n === null ? eu || Km(o, e.type, e.stateNode) : Bm(o, n, e.memoizedProps));
				}
				break;
			case 27:
				wu(t, e, n), Du(e), a & 512 && (Y || r === null || Sl(r, r.return)), r !== null && a & 4 && kl(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = tu, tu = !1, wu(t, e, n), tu = o, Du(e), a & 512 && (Y || r === null || Sl(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						nn(t, ""), G = !0;
					} catch (t) {
						ff(e, e.return, t);
					}
				}
				a & 4 && e.stateNode != null && (t = e.memoizedProps, kl(e, t, r === null ? t : r.memoizedProps)), a & 1024 && (nu = !0);
				break;
			case 6:
				if (wu(t, e, n), Du(e), a & 4) {
					if (e.stateNode === null) throw Error(i(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, G = !0;
					} catch (t) {
						ff(e, e.return, t);
					}
				}
				break;
			case 3:
				if (G = !1, Wm = null, o = Tu, Tu = bm(t.containerInfo), wu(t, e, n), Tu = o, Du(e), a & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					ff(e, e.return, t);
				}
				nu && (nu = !1, Ou(e)), G = !1;
				break;
			case 4:
				a = tu, tu = eu, r = Bt(), o = Tu, Tu = bm(e.stateNode.containerInfo), wu(t, e, n), Du(e), Tu = o, G && ou && (su = !0), G = r, tu = a;
				break;
			case 12:
				wu(t, e, n), Du(e);
				break;
			case 31:
				wu(t, e, n), Du(e), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 13:
				wu(t, e, n), Du(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (fd = Pe()), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = eu, l = Y, u = tu;
				eu = c || o, tu = u || o, Y = l || s, wu(t, e, n), Y = l, tu = u, eu = c, Du(e), a & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || eu || Y || (t = s || Y, n = eu, r = Y, eu = o || eu, Y = t, Mu(e, 2), eu = n, Y = r), !o && tu || fu(e, o)), a & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, Cu(e, n))));
				break;
			case 19:
				wu(t, e, n), Du(e), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Cu(e, t)));
				break;
			case 30:
				a & 512 && (Y || r === null || Sl(r, r.return)), a = Bt(), o = ou, s = (n & 335544064) === n, c = e.memoizedProps, ou = s && fi(c.default, c.update) !== "none", wu(t, e, n), Du(e), s && r !== null && G && (e.flags |= 4), ou = o, G = a;
				break;
			case 21: break;
			case 7: a & 512 && (Y || r === null || Sl(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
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
				for (var a = e.return; a !== null;) {
					if (Dl(a)) {
						var o = a.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (El(a)) break;
					a = a.return;
				}
				var s = r;
				if (n == null) throw Error(i(160));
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
					default: throw Error(i(161));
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
		return X & 2 && Q !== 0 ? Q & -Q : H.T === null ? pt() : Nf();
	}
	function Ad() {
		if (sd === 0) {
			if (!(Q & 536870912) || q) {
				var e = Ze;
				Ze <<= 1, !(Ze & 3932160) && (Ze = 262144), sd = e;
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
		(e === Xu && (Zu === 2 || Zu === 9) || e.cancelPendingCommit !== null) && (zd(e, 0), Id(e, Q, sd, !1)), ot(e, n), X & 2 && e === Xu || (e === Xu && (!(X & 2) && (ad |= n), rd === 4 && Id(e, Q, sd, !1)), Tf(e));
	}
	function Nd(e, t, n) {
		if (X & 6) throw Error(i(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || tt(e, t), a = r ? qd(e, t) : Gd(e, t, !0), o = r;
		do {
			if (a === 0) {
				ed && !r && Id(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !Fd(n)) a = Gd(e, t, !1), o = !1;
			else {
				if (a === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						a: {
							var c = e;
							a = ld;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (zd(c, s).flags |= 256), s = Gd(c, s, !1), s !== 2 && s !== 6) {
								if (td && !l) {
									c.errorRecoveryDisabledLanes |= o, ad |= o, a = 4;
									break a;
								}
								o = ud, ud = a, o !== null && (ud === null ? ud = o : ud.push.apply(ud, o));
							}
							a = s;
						}
						if (o = !1, a !== 2) continue;
					}
				}
				if (a === 1) {
					zd(e, 0), Id(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, o = a, o) {
						case 0:
						case 1: throw Error(i(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Id(r, t, sd, !$u);
							break a;
						case 2:
							ud = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(i(329));
					}
					if ((t & 62914560) === t && (a = fd + 300 - Pe(), 10 < a)) {
						if (Id(r, t, sd, !$u), et(r, 0, !0) !== 0) break a;
						bd = t, r.timeoutHandle = gp(Pd.bind(null, r, n, ud, hd, dd, t, sd, ad, cd, $u, o, "Throttled", -0, 0), a);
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
		}, Il = null, Hu(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? fd - Pe() : (a & 4194048) === a ? pd - Pe() : 0, m = eh(d, m), m !== null) ? (bd = a, e.cancelPendingCommit = m(ef.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Id(e, a, o, !l)) : ef(e, t, a, n, r, i, o, s, c, l, u, d);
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
		t = nt(e, t), t &= ~od, t &= ~ad, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - Ke(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && ct(e, n, t);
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
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), bd = 0, Rd(), Xu = e, Z = n = Di(e.current, null), Q = t, Zu = 0, Qu = null, $u = !1, ed = tt(e, t), td = !1, cd = sd = od = ad = id = rd = 0, ud = ld = null, dd = !1, nd = nt(e, t), _i(), n;
	}
	function Bd(e, t) {
		J = null, H.H = lc, t === Ha || t === Wa ? (t = Xa(), Zu = 3) : t === Ua ? (t = Xa(), Zu = 4) : Zu = t === Dc ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, Qu = t, Z === null && (rd = 1, xc(e, Fi(t, e.current)));
	}
	function Vd() {
		var e = wo.current;
		return e === null ? !0 : (Q & 4194048) === Q ? To === null : (Q & 62914560) === Q || Q & 536870912 ? e === To : !1;
	}
	function Hd() {
		var e = H.H;
		return H.H = lc, e === null ? lc : e;
	}
	function Ud() {
		var e = H.A;
		return H.A = Ju, e;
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
		return t && e.shellSuspendCounter++, ua = la = null, X = r, H.H = i, H.A = a, Z === null && (Xu = null, Q = 0, _i()), o;
	}
	function Kd() {
		for (; Z !== null;) Yd(Z);
	}
	function qd(e, t) {
		var n = X;
		X |= 2;
		var r = Hd(), a = Ud();
		Xu !== e || Q !== t ? (hd = null, md = Pe() + 500, zd(e, t)) : ed = tt(e, t);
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
						default: throw Error(i(462));
					}
				}
				Jd();
				break;
			} catch (t) {
				Bd(e, t);
			}
		while (1);
		return ua = la = null, H.H = r, H.A = a, X = n, Z === null ? (Xu = null, Q = 0, _i(), rd) : 0;
	}
	function Jd() {
		for (; Z !== null && !Me();) Yd(Z);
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
	function ef(e, t, n, r, a, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			lf();
		while (_d !== 0);
		if (X & 6) throw Error(i(327));
		if (t !== null) {
			if (t === e.current) throw Error(i(177));
			e === Xu && (Z = Xu = null, Q = 0), yd = t, vd = e, bd = n, Sd = a, Cd = r, tf(e, t, n, s, c, l, f);
		}
	}
	function tf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (xd = s, s |= gi, st(e, n, s, r, i, a), Td = null, (n & 335544064) === n ? (Ed = ka(e), r = 10262) : (Ed = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, vf(Re, function() {
			return uf(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), Fl = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = H.T, H.T = null, i = U.p, U.p = 2, a = X, X |= 4;
			try {
				lu(e, t, n);
			} finally {
				X = a, U.p = i, H.T = r;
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
				r = H.T, H.T = null;
				var i = U.p;
				U.p = 2;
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
					X = a, U.p = i, H.T = r;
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
				n = H.T, H.T = null;
				var r = U.p;
				U.p = 2;
				var i = X;
				X |= 4;
				try {
					du(e, t.alternate, t);
				} finally {
					X = i, U.p = r, H.T = n;
				}
			}
			_d = 3;
		}
	}
	function sf() {
		if (_d === 4 || _d === 3) {
			_d = 0;
			var e = wd;
			wd = null, Ne();
			var t = vd, n = yd, r = bd, i = Cd, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? _d = 5 : (_d = 0, yd = vd = null, cf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (gd = null), ft(r), n = n.stateNode, We && typeof We.onCommitFiberRoot == "function") try {
				We.onCommitFiberRoot(Ue, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = H.T, a = U.p, U.p = 2, H.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					H.T = n, U.p = a;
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
		var n = ft(bd), r = H.T, a = U.p;
		try {
			U.p = 32 > n ? 32 : n, H.T = null, n = Sd, Sd = null;
			var o = vd, s = bd;
			if (_d = 0, yd = vd = null, bd = 0, X & 6) throw Error(i(331));
			var c = X;
			if (X |= 4, Gu(o.current), Lu(o, o.current, s, n), X = c, Ef(0, !1), We && typeof We.onPostCommitFiberRoot == "function") try {
				We.onPostCommitFiberRoot(Ue, o);
			} catch {}
			return !0;
		} finally {
			U.p = a, H.T = r, cf(e, t);
		}
	}
	function df(e, t, n) {
		t = Fi(n, t), t = Cc(e.stateNode, t, 2), e = uo(e, t, 2), e !== null && (ot(e, 2), Tf(e));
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
					e = Fi(n, e), n = wc(2), r = uo(t, n, 2), r !== null && (Tc(n, r, t, e), ot(r, 2), Tf(r));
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
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, Xu === e && (Q & n) === n && (rd === 4 || rd === 3 && (Q & 62914560) === Q && 300 > Pe() - fd ? X & 2 ? od |= n : zd(e, 0) : od |= n, cd === Q && (cd = 0)), Tf(e);
	}
	function hf(e, t) {
		t === 0 && (t = it()), e = bi(e, t), e !== null && (ot(e, t), Tf(e));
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
				var r = e.stateNode, a = e.memoizedState;
				a !== null && (n = a.retryLane);
				break;
			case 19:
				r = e.stateNode;
				break;
			case 22:
				r = e.stateNode._retryCache;
				break;
			default: throw Error(i(314));
		}
		r !== null && r.delete(t), hf(e, n);
	}
	function vf(e, t) {
		return Ae(e, t);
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
								a = (1 << 31 - Ke(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, jf(r, a));
						} else a = Q, a = et(r, r === Xu ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || tt(r, a) || (n = !0, jf(r, a));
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
		for (var t = Pe(), n = null, r = yf; r !== null;) {
			var i = r.next, a = kf(r, t);
			a === 0 ? (r.next = null, n === null ? yf = i : n.next = i, i === null && (bf = n)) : (n = r, (e !== 0 || a & 3) && (Sf = !0)), r = i;
		}
		_d !== 0 && _d !== 5 || Ef(e, !1), wf !== 0 && (wf = 0);
	}
	function kf(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - Ke(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = rt(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = Xu, n = Q, n = et(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (Zu === 2 || Zu === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && je(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || tt(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && je(r), ft(n)) {
				case 2:
				case 8:
					n = Le;
					break;
				case 32:
					n = Re;
					break;
				case 268435456:
					n = Be;
					break;
				default: n = Re;
			}
			return r = Af.bind(null, e), n = Ae(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && je(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function Af(e, t) {
		if (_d !== 0 && _d !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (lf() && e.callbackNode !== n) return null;
		var r = Q;
		return r = et(e, e === Xu ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Nd(e, r, t), kf(e, Pe()), e.callbackNode != null && e.callbackNode === n ? Af.bind(null, e) : null);
	}
	function jf(e, t) {
		if (lf()) return null;
		Nd(e, t, !0);
	}
	function Mf() {
		bp(function() {
			X & 6 ? Ae(Ie, Df) : Of();
		});
	}
	function Nf() {
		if (wf === 0) {
			var e = Ma;
			e === 0 && (e = Xe, Xe <<= 1, !(Xe & 261888) && (Xe = 256)), wf = e;
		}
		return wf;
	}
	function Pf(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : un(e);
	}
	function Ff(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Pf((i[_t] || null).action), o = r.submitter;
			o && (t = (t = o[_t] || null) ? Pf(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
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
	ci($r, "onAnimationEnd"), ci(ei, "onAnimationIteration"), ci(ti, "onAnimationStart"), ci("dblclick", "onDoubleClick"), ci("focusin", "onFocus"), ci("focusout", "onBlur"), ci(ni, "onTransitionRun"), ci(ri, "onTransitionStart"), ci(ii, "onTransitionCancel"), ci(ai, "onTransitionEnd"), Ft("onMouseEnter", ["mouseout", "mouseover"]), Ft("onMouseLeave", ["mouseout", "mouseover"]), Ft("onPointerEnter", ["pointerout", "pointerover"]), Ft("onPointerLeave", ["pointerout", "pointerover"]), Pt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Pt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Pt("onBeforeInput", [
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
		var n = t[yt];
		n === void 0 && (n = t[yt] = /* @__PURE__ */ new Set());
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
		n = i.bind(null, t, n, e), i = void 0, !xn || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
			capture: !0,
			passive: i
		}) : i === void 0 ? e.addEventListener(t, n, !1) : e.addEventListener(t, n, { passive: i });
	}
	function Gf(e, t, n, r, i) {
		var a = r;
		if (!(t & 1) && !(t & 2) && r !== null) a: for (;;) {
			if (r === null) return;
			var s = r.tag;
			if (s === 3 || s === 4) {
				var c = r.stateNode.containerInfo;
				if (c === i) break;
				if (s === 4) for (s = r.return; s !== null;) {
					var l = s.tag;
					if ((l === 3 || l === 4) && s.stateNode.containerInfo === i) return;
					s = s.return;
				}
				for (; c !== null;) {
					if (s = Et(c), s === null) return;
					if (l = s.tag, l === 5 || l === 6 || l === 26 || l === 27) {
						r = a = s;
						continue a;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		vn(function() {
			var r = a, i = pn(n), s = [];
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
					0 < d.length && (c = new l(c, u, null, n, i), s.push({
						event: c,
						listeners: d
					}));
				}
			}
			if (!(t & 7)) {
				a: {
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== fn && (u = n.relatedTarget || n.fromElement) && (Et(u) || u[vt])) break a;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, l = l ? Et(l) : null, l !== null && (f = o(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = zn, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = Zn, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : Ot(c), h = l == null ? u : Ot(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, Et(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? E(c, l, Jf) : null, c !== null && Yf(s, u, c, d, !1), l !== null && f !== null && Yf(s, f, l, d, !0)));
				}
				a: {
					if (c = r ? Ot(r) : window, l = c.nodeName && c.nodeName.toLowerCase(), l === "select" || l === "input" && c.type === "file") var _ = Sr;
					else if (gr(c)) {
						if (Cr) _ = Mr;
						else {
							_ = Ar;
							var v = kr;
						}
					} else l = c.nodeName, !l || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && sn(r.elementType) && (_ = Sr) : _ = jr;
					if (_ &&= _(e, r)) {
						_r(s, _, n, i);
						break a;
					}
					v && v(e, c, r);
				}
				switch (v = r ? Ot(r) : window, e) {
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
						Kr = !1, qr(s, n, i);
						break;
					case "selectionchange": if (Hr) break;
					case "keydown":
					case "keyup": qr(s, n, i);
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
				b && (sr && n.locale !== "ko" && (fr || b !== "onCompositionStart" ? b === "onCompositionEnd" && fr && (y = En()) : (Cn = i, wn = "value" in Cn ? Cn.value : Cn.textContent, fr = !0)), v = qf(r, b), 0 < v.length && (b = new Wn(b, e, null, n, i), s.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = dr(n), y !== null && (b.data = y)))), (y = or ? pr(e, n) : mr(e, n)) && (b = qf(r, "onBeforeInput"), 0 < b.length && (v = new Wn("onBeforeInput", "beforeinput", null, n, i), s.push({
					event: v,
					listeners: b
				}), v.data = y)), Ff(s, e, r, n, i);
			}
			Bf(s, t);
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
	function ep(e, t, n, r, a, o) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || nn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && nn(e, "" + r);
				else return;
				break;
			case "className":
				Ht(e, "class", r);
				break;
			case "tabIndex":
				Ht(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				Ht(e, n, r);
				break;
			case "style":
				on(e, r, o);
				return;
			case "data": if (t !== "object") {
				Ht(e, "data", r);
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
				if (typeof o == "function" && (n === "formAction" ? (t !== "input" && ep(e, t, "name", a.name, a, null), ep(e, t, "formEncType", a.formEncType, a, null), ep(e, t, "formMethod", a.formMethod, a, null), ep(e, t, "formTarget", a.formTarget, a, null)) : (ep(e, t, "encType", a.encType, a, null), ep(e, t, "method", a.method, a, null), ep(e, t, "target", a.target, a, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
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
					if (typeof r != "object" || !("__html" in r)) throw Error(i(61));
					if (n = r.__html, n != null) {
						if (a.children != null) throw Error(i(60));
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
				$("beforetoggle", e), $("toggle", e), Vt(e, "popover", r);
				break;
			case "xlinkActuate":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				Ut(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				Ut(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				Ut(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				Ut(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				Vt(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = cn.get(n) || n, Vt(e, n, r);
			else return;
		}
		G = !0;
	}
	function tp(e, t, n, r, a, o) {
		switch (n) {
			case "style":
				on(e, r, o);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(i(61));
					if (n = r.__html, n != null) {
						if (a.children != null) throw Error(i(60));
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
				if (!Nt.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (a = n.endsWith("Capture"), o = n.slice(2, a ? n.length - 7 : void 0), t = e[_t] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(o, t, a), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(o, r, a);
						break a;
					}
					G = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : Vt(e, n, r);
				}
				return;
		}
		G = !0;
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
				var r = !1, a = !1, o;
				for (o in n) if (n.hasOwnProperty(o)) {
					var s = n[o];
					if (s != null) switch (o) {
						case "src":
							r = !0;
							break;
						case "srcSet":
							a = !0;
							break;
						case "children":
						case "dangerouslySetInnerHTML": throw Error(i(137, t));
						default: ep(e, t, o, s, n, null);
					}
				}
				a && ep(e, t, "srcSet", n.srcSet, n, null), r && ep(e, t, "src", n.src, n, null);
				return;
			case "input":
				$("invalid", e);
				var c = o = s = a = null, l = null, u = null;
				for (r in n) if (n.hasOwnProperty(r)) {
					var d = n[r];
					if (d != null) switch (r) {
						case "name":
							a = d;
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
							if (d != null) throw Error(i(137, t));
							break;
						default: ep(e, t, r, d, n, null);
					}
				}
				Zt(e, o, c, l, u, s, a, !1);
				return;
			case "select":
				for (a in $("invalid", e), r = s = o = null, n) if (n.hasOwnProperty(a) && (c = n[a], c != null)) switch (a) {
					case "value":
						o = c;
						break;
					case "defaultValue":
						s = c;
						break;
					case "multiple": r = c;
					default: ep(e, t, a, c, n, null);
				}
				t = o, n = s, e.multiple = !!r, t == null ? n != null && $t(e, !!r, n, !0) : $t(e, !!r, t, !1);
				return;
			case "textarea":
				for (s in $("invalid", e), o = a = r = null, n) if (n.hasOwnProperty(s) && (c = n[s], c != null)) switch (s) {
					case "value":
						r = c;
						break;
					case "defaultValue":
						a = c;
						break;
					case "children":
						o = c;
						break;
					case "dangerouslySetInnerHTML":
						if (c != null) throw Error(i(91));
						break;
					default: ep(e, t, s, c, n, null);
				}
				tn(e, r, a, o);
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
					case "dangerouslySetInnerHTML": throw Error(i(137, t));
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
				var a = null, o = null, s = null, c = null, l = null, u = null, d = null;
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
							m !== f && (G = !0), o = m;
							break;
						case "name":
							m !== f && (G = !0), a = m;
							break;
						case "checked":
							m !== f && (G = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (G = !0), d = m;
							break;
						case "value":
							m !== f && (G = !0), s = m;
							break;
						case "defaultValue":
							m !== f && (G = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(i(137, t));
							break;
						default: m !== f && ep(e, t, p, m, r, f);
					}
				}
				Xt(e, s, c, l, u, d, o, a);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || ep(e, t, o, null, r, l);
				}
				for (a in r) if (o = r[a], l = n[a], r.hasOwnProperty(a) && (o != null || l != null)) switch (a) {
					case "value":
						o !== l && (G = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (G = !0), c = o;
						break;
					case "multiple": o !== l && (G = !0), s = o;
					default: o !== l && ep(e, t, a, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? $t(e, !!n, n ? [] : "", !1) : $t(e, !!n, t, !0)) : $t(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (a = n[c], n.hasOwnProperty(c) && a != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: ep(e, t, c, null, r, a);
				}
				for (s in r) if (a = r[s], o = n[s], r.hasOwnProperty(s) && (a != null || o != null)) switch (s) {
					case "value":
						a !== o && (G = !0), p = a;
						break;
					case "defaultValue":
						a !== o && (G = !0), m = a;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (a != null) throw Error(i(91));
						break;
					default: a !== o && ep(e, t, s, a, r, o);
				}
				en(e, p, m);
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
						p !== m && (G = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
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
						if (p != null) throw Error(i(137, t));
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
		return n = lp(n).createElement(e), n[gt] = r, n[_t] = t, np(n, e, t), At(n), n;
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
						a[Ct] || s === "SCRIPT" || s === "STYLE" || s === "LINK" && a.rel.toLowerCase() === "stylesheet" || n.removeChild(a), a = o;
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
		return t = typeof t == "number" ? { duration: t } : D({}, t), t.pseudoElement = this._selector, this._scope.animate(e, t);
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
				}), h(this._fragmentFiber.child, !1, Ip, e, s, r);
			}
			this._eventListeners = a;
		}
	};
	function Ip(e, t, n, r) {
		return b(e).addEventListener(t, n, r), !1;
	}
	Fp.prototype.removeEventListener = function(e, t, n) {
		var r = this._eventListeners;
		if (r !== null && (t = Bp(r, e, t, n), t !== -1)) {
			var i = r[t];
			n = i.attachedListener;
			var a = i.cleanup;
			i = Rp(i.optionsOrUseCapture), h(this._fragmentFiber.child, !1, Lp, e, n, i), r.splice(t, 1), a !== null && a();
		}
	};
	function Lp(e, t, n, r) {
		return b(e).removeEventListener(t, n, r), !1;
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
		var t = g(this._fragmentFiber);
		if (t === null) return !0;
		t = b(t);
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
		h(this._fragmentFiber.child, !0, Vp, e, void 0, void 0);
	};
	function Vp(e, t) {
		return e.tag !== 6 && (e = b(e), pm(e, t));
	}
	Fp.prototype.focusLast = function(e) {
		var t = [];
		h(this._fragmentFiber.child, !0, Hp, t, void 0, void 0);
		for (var n = t.length - 1; 0 <= n && !Vp(t[n], e); n--);
	};
	function Hp(e, t) {
		return t.push(e), !1;
	}
	Fp.prototype.blur = function() {
		var e = g(this._fragmentFiber);
		e !== null && (e = b(e), e = lp(e).activeElement, e !== null && h(this._fragmentFiber.child, !1, Up, e, void 0, void 0));
	};
	function Up(e, t) {
		return e.tag !== 6 && (e = b(e), e === t || e.contains(t) ? (t.blur(), !0) : !1);
	}
	Fp.prototype.observeUsing = function(e) {
		this._observers === null && (this._observers = /* @__PURE__ */ new Set()), this._observers.add(e), h(this._fragmentFiber.child, !1, Wp, e, void 0, void 0);
	};
	function Wp(e, t) {
		return e.tag === 6 || (e = b(e), t.observe(e)), !1;
	}
	Fp.prototype.unobserveUsing = function(e) {
		var t = this._observers;
		if (t !== null && t.has(e)) {
			t.delete(e), h(this._fragmentFiber.child, !1, Gp, e, void 0, void 0);
			for (var n = t = 0; n < Kp.length; n++) {
				var r = Kp[n];
				r.fragmentInstance === this && r.observer === e ? e.unobserve(r.instance) : Kp[t++] = r;
			}
			Kp.length = t;
		}
	};
	function Gp(e, t) {
		return e.tag === 6 || (e = b(e), t.unobserve(e)), !1;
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
		return h(this._fragmentFiber.child, !1, Yp, e, void 0, void 0), e;
	};
	function Yp(e, t) {
		if (e.tag === 6) {
			e = e.stateNode;
			var n = e.ownerDocument.createRange();
			n.selectNodeContents(e), t.push.apply(t, n.getClientRects());
		} else e = b(e), t.push.apply(t, e.getClientRects());
		return !1;
	}
	Fp.prototype.getRootNode = function(e) {
		var t = g(this._fragmentFiber);
		return t === null ? this : b(t).getRootNode(e);
	}, Fp.prototype.compareDocumentPosition = function(e) {
		var t = g(this._fragmentFiber);
		if (t === null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		var n = [];
		h(this._fragmentFiber.child, !1, Hp, n, void 0, void 0);
		var r = b(t);
		if (n.length === 0) {
			if (n = r, _(this._fragmentFiber)) {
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
			return n === e ? i = Node.DOCUMENT_POSITION_CONTAINS : r & Node.DOCUMENT_POSITION_CONTAINED_BY && (n = v(t)[1], n === null ? i = Node.DOCUMENT_POSITION_PRECEDING : (e = b(n).compareDocumentPosition(e), i = e === 0 || e & Node.DOCUMENT_POSITION_FOLLOWING ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING)), i |= Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
		}
		t = b(n[0]), i = b(n[n.length - 1]);
		var a = _(this._fragmentFiber) ? t.parentElement : r;
		if (a == null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		r = a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_CONTAINED_BY, a = a.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_CONTAINED_BY;
		var o = t.compareDocumentPosition(e), s = i.compareDocumentPosition(e), c = o & Node.DOCUMENT_POSITION_CONTAINED_BY || s & Node.DOCUMENT_POSITION_CONTAINED_BY;
		return s = r && a && o & Node.DOCUMENT_POSITION_FOLLOWING && s & Node.DOCUMENT_POSITION_PRECEDING, t = r && t === e || a && i === e || c || s ? Node.DOCUMENT_POSITION_CONTAINED_BY : !r && t === e || !a && i === e ? Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC : o, t & Node.DOCUMENT_POSITION_DISCONNECTED || t & Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC || Xp(t, this._fragmentFiber, n[0], n[n.length - 1], e) ? t : Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
	};
	function Xp(e, t, n, r, i) {
		var a = Et(i);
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
				for (a = t, t = g(t); a !== null;) {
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
		return e & Node.DOCUMENT_POSITION_PRECEDING ? ((t = !!a) && !(t = a === n) && (t = E(n, a, T), t === null ? t = !1 : (h(t, !0, C, a, n), a = x, x = null, t = a !== null)), t) : e & Node.DOCUMENT_POSITION_FOLLOWING ? ((t = !!a) && !(t = a === r) && (t = E(r, a, T), t === null ? t = !1 : (h(t, !0, w, a, r), a = x, S = x = null, t = a !== null)), t) : !1;
	}
	function Zp(e, t) {
		var n = e.ownerDocument.createRange();
		n.selectNodeContents(e), e = n.getBoundingClientRect(), window.scrollTo(window.scrollX + e.left, t ? window.scrollY + e.top : window.scrollY + e.bottom - window.innerHeight);
	}
	Fp.prototype.scrollIntoView = function(e) {
		if (typeof e == "object") throw Error(i(566));
		var t = [];
		h(this._fragmentFiber.child, !1, Hp, t, void 0, void 0);
		var n = !1 !== e;
		if (t.length === 0) {
			var r = v(this._fragmentFiber);
			if (r = n ? r[1] || r[0] || g(this._fragmentFiber) : r[0] || r[1], r === null) return;
			if (r.tag === 6) {
				e = b(r), Zp(e, n);
				return;
			}
			if (r = b(r), r.nodeType !== 9) {
				if (r.nodeType === 11) {
					n = "host" in r ? r.host : null, n !== null && n.scrollIntoView(e);
					return;
				}
				r.scrollIntoView(e);
			}
		}
		for (r = n ? t.length - 1 : 0; r !== (n ? -1 : t.length);) {
			var a = t[r];
			a.tag === 6 ? (a = b(a), Zp(a, n)) : b(a).scrollIntoView(e), r += n ? -1 : 1;
		}
	};
	function Qp(e, t) {
		return e = b(e), $p(e, t), !1;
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
					nm(n), Tt(n);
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
			} else if (!e[Ct]) switch (t) {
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
				if (e = t.documentElement, !e) throw Error(i(452));
				return e;
			case "head":
				if (e = t.head, !e) throw Error(i(453));
				return e;
			case "body":
				if (e = t.body, !e) throw Error(i(454));
				return e;
			default: throw Error(i(451));
		}
	}
	function gm(e, t, n) {
		for (var r in n) {
			var i = n[r];
			n.hasOwnProperty(r) && i != null && ep(e, t, r, null, rp, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === dn && (e.onclick = null), Tt(e);
	}
	function _m(e) {
		for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
		Tt(e);
	}
	var vm = /* @__PURE__ */ new Map(), ym = /* @__PURE__ */ new Set();
	function bm(e) {
		if (typeof e.getRootNode == "function") {
			var t = e.getRootNode();
			if (t.nodeType === 9 || t.nodeType === 11) return t;
		}
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	var xm = U.d;
	U.d = {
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
		var t = Dt(e);
		t !== null && t.tag === 5 && t.type === "form" ? Zs(t) : xm.r(e);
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
			if (!(vm.has(a) || (e = D({
				rel: "preload",
				href: t === "image" && n && n.imageSrcSet ? void 0 : e,
				as: t
			}, n), vm.set(a, e), r.querySelector(i) !== null || t === "style" && r.querySelector(Fm(a)) || t === "script" && r.querySelector(zm(a))))) {
				var o = r.createElement("link");
				np(o, "link", e), t === "style" && (o[wt] = !0, o.onload = o.onerror = function() {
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
			if (!vm.has(a) && (e = D({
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
					e = D({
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
			a || (a = n.querySelector(zm(i)), a || (e = D({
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
			a || (a = n.querySelector(zm(i)), a || (e = D({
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
		var a = (a = ge.current) ? bm(a) : null;
		if (!a) throw Error(i(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = kt(a).hoistableStyles, r = t.get(n), r || (r = {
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
					var o = kt(a).hoistableStyles, s = o.get(e);
					if (s || (a = a.ownerDocument || a, s = {
						type: "stylesheet",
						instance: null,
						count: 0,
						state: {
							loading: 0,
							preload: null
						}
					}, o.set(e, s), (o = a.querySelector(Fm(e))) ? o._p || (s.instance = o, s.state.loading = 5) : (o = vm.get(e), o || (o = {
						rel: "preload",
						as: "style",
						href: n.href,
						crossOrigin: n.crossOrigin,
						integrity: n.integrity,
						media: n.media,
						hrefLang: n.hrefLang,
						referrerPolicy: n.referrerPolicy
					}, vm.set(e, o)), Lm(a, e, o, s.state))), t && r === null) throw Error(i(528, ""));
					return s;
				}
				if (t && r !== null) throw Error(i(529, ""));
				return null;
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = kt(a).hoistableScripts, r = t.get(n), r || (r = {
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
			default: throw Error(i(444, e));
		}
	}
	function Pm(e) {
		return "href=\"" + Yt(e) + "\"";
	}
	function Fm(e) {
		return "link[rel=\"stylesheet\"][" + e + "]";
	}
	function Im(e) {
		return D({}, e, {
			"data-precedence": e.precedence,
			precedence: null
		});
	}
	function Lm(e, t, n, r) {
		if (t = e.querySelector("link[rel=\"preload\"][as=\"style\"][" + t + "]")) {
			if (!0 !== t[wt]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[wt] = !0, t.onload = t.onerror = jt.bind(null, t), np(t, "link", n), At(t), e.head.appendChild(t);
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
				var a = D({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), At(r), np(r, "style", a), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				a = Pm(n.href);
				var o = e.querySelector(Fm(a));
				if (o) return t.state.loading |= 4, t.instance = o, At(o), o;
				r = Im(n), (a = vm.get(a)) && Hm(r, a), o = (e.ownerDocument || e).createElement("link"), At(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), np(o, "link", r), t.state.loading |= 4, Vm(o, n.precedence, e), t.instance = o;
			case "script": return o = Rm(n.src), (a = e.querySelector(zm(o))) ? (t.instance = a, At(a), a) : (r = n, (a = vm.get(o)) && (r = D({}, n), Um(r, a)), e = e.ownerDocument || e, a = e.createElement("script"), At(a), np(a, "link", r), e.head.appendChild(a), t.instance = a);
			case "void": return null;
			default: throw Error(i(443, t.type));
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
			if (!(a[Ct] || a[gt] || e === "link" && a.getAttribute("rel") === "stylesheet") && a.namespaceURI !== "http://www.w3.org/2000/svg") {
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
		$$typeof: F,
		Provider: null,
		Consumer: null,
		_currentValue: le,
		_currentValue2: le,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = at(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = at(0), this.hiddenUpdates = at(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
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
		var i = H.T;
		H.T = null;
		var a = U.p;
		try {
			U.p = 2, yh(e, t, n, r);
		} finally {
			U.p = a, H.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = H.T;
		H.T = null;
		var a = U.p;
		try {
			U.p = 8, yh(e, t, n, r);
		} finally {
			U.p = a, H.T = i;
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
								var o = $e(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - Ke(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Tf(a), !(X & 6) && (md = Pe() + 500, Ef(0, !1));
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
		if (xh = null, e = Et(e), e !== null) {
			var t = o(e);
			if (t === null) e = null;
			else {
				var n = t.tag;
				if (n === 13) {
					if (e = s(t), e !== null) return e;
					e = null;
				} else if (n === 31) {
					if (e = c(t), e !== null) return e;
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
			case "message": switch (Fe()) {
				case Ie: return 2;
				case Le: return 8;
				case Re:
				case ze: return 32;
				case Be: return 268435456;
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
		var t = Et(e.target);
		if (t !== null) {
			var n = o(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = s(n), t !== null) {
						e.blockedOn = t, mt(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = c(n), t !== null) {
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
			var i = n[r], a = n[r + 1], o = i[_t] || null;
			if (typeof a == "function") o || Vh(n);
			else if (o) {
				var s = null;
				if (a && a.hasAttribute("formAction")) {
					if (i = a, o = a[_t] || null) s = o.formAction;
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
		if (t === null) throw Error(i(409));
		var n = t.current;
		dh(n, kd(), e, t, null, null);
	}, Gh.prototype.unmount = Wh.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			dh(e.current, 2, null, e, null, null), Ld(), t[vt] = null;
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
	var Kh = n.version;
	if (Kh !== "19.3.1") throw Error(i(527, Kh, "19.3.1"));
	U.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(i(188)) : (e = Object.keys(e).join(","), Error(i(268, e)));
		return e = d(t), e = e === null ? null : p(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: H,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			Ue = Jh.inject(qh), We = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!a(e)) throw Error(i(299));
		var n = !1, r = "", o = vc, s = yc, c = bc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (o = t.onUncaughtError), t.onCaughtError !== void 0 && (s = t.onCaughtError), t.onRecoverableError !== void 0 && (c = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, o, s, c, Uh), e[vt] = t.current, Uf(e), new Wh(t);
	};
})), g = /* @__PURE__ */ o(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = h();
})), _ = (e) => (e.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
// node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
function v(e, t, n = []) {
	if (t == null) throw Error("[lucide]: iconNode is required when icon name is used");
	return {
		name: _(e),
		size: 24,
		node: t,
		...n.length > 0 ? { aliases: n } : {}
	};
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var y = (e) => {
	let t = "", n = !1;
	for (let r of e) r === "-" || r === "_" || r <= " " ? n = t.length > 0 : (t.length === 0 ? t += r.toLowerCase() : t += n ? r.toUpperCase() : r, n = !1);
	return t;
}, b = (e) => {
	let t = y(e);
	return t.charAt(0).toUpperCase() + t.slice(1);
}, x = (...e) => {
	let t = /* @__PURE__ */ new Set();
	for (let n of e) if (typeof n == "string") for (let e of n.split(/\s+/)) e && t.add(e);
	return [...t].join(" ");
}, S = {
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
function C(e) {
	return e != null;
}
function w(e, t = {}) {
	let n = t.attributeNames ?? {}, r = (e) => n[e] ?? e, i = e.size ?? e.width ?? S.width, a = e.size ?? e.height ?? S.height, o = e.aliases?.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => `lucide-${e}`) ?? [], s = [...e.name ? [`lucide-${e.name}`] : [], ...o], c = t.className?.split(" ").filter(Boolean) ?? [], l = t.includeDefaultClasses === !1 ? x(...c) : x("lucide", ...s, ...c), u = t.strokeWidth ?? S["stroke-width"];
	if (t.absoluteStrokeWidth) {
		let n = Number(u) * Number(e.size ?? e.width ?? S.width) / Number(t.size ?? t.width ?? S.width);
		Number.isFinite(n) && (u = n);
	}
	return [
		"svg",
		{
			...Object.entries(S).reduce((e, [t, n]) => (e[r(t)] = n, e), {}),
			..."color" in t && t.color && { [r("stroke")]: t.color },
			..."size" in t && C(t.size) && {
				[r("width")]: t.size,
				[r("height")]: t.size
			},
			..."width" in t && C(t.width) && { [r("width")]: t.width },
			..."height" in t && C(t.height) && { [r("height")]: t.height },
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
function T(e, t = {}) {
	return w(e, {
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
var E = (e) => {
	if (typeof e != "object" || !e) return !1;
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t) && (t.startsWith("aria-") || t === "role" || t === "title") && e[t] != null) return !0;
	return !1;
}, D = /* @__PURE__ */ c(u(), 1), O = (0, D.createContext)({}), k = () => (0, D.useContext)(O), A = (0, D.forwardRef)(({ color: e, size: t, width: n, height: r, strokeWidth: i, absoluteStrokeWidth: a, nonScalingStroke: o, className: s = "", children: c, iconNode: l = [], icon: u = {
	node: l,
	aliases: [],
	size: 24
}, ...d }, f) => {
	let { size: p = 24, strokeWidth: m = 2, absoluteStrokeWidth: h = !1, nonScalingStroke: g = !1, color: _ = "currentColor", className: v = "" } = k() ?? {}, y = E(d), [b, S, C = []] = T(u, {
		color: e ?? _,
		width: n ?? t ?? p,
		height: r ?? t ?? p,
		strokeWidth: i ?? m,
		absoluteStrokeWidth: a ?? h,
		nonScalingStroke: o ?? g,
		className: x(v, s),
		hasA11yProp: y,
		attributes: d
	});
	return (0, D.createElement)(b, {
		ref: f,
		...S
	}, [...C.map(([e, t]) => (0, D.createElement)(e, t)), ...Array.isArray(c) ? c : [c]]);
});
// node_modules/lucide-react/dist/esm/createLucideIcon.mjs
function j(e, t = [], n = []) {
	let r = typeof e == "string" ? v(e, t, n) : e, i = (0, D.forwardRef)(({ className: e, ...t }, n) => (0, D.createElement)(A, {
		ref: n,
		icon: r,
		className: e,
		...t
	}));
	return r.name && (i.displayName = b(r.name)), i;
}
// node_modules/lucide-react/dist/esm/icons/activity.mjs
var M = {
	name: "activity",
	size: 24,
	node: [["path", {
		d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
		key: "169zse"
	}]]
};
M.node;
var N = j(M), P = {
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
P.node;
var F = j(P), ee = {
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
ee.node;
var I = j(ee), L = {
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
L.node;
var R = j(L), z = {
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
z.node;
var B = j(z), te = {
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
te.node;
var ne = j(te), re = {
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
re.node;
var ie = j(re), ae = {
	name: "bookmark",
	size: 24,
	node: [["path", {
		d: "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z",
		key: "oz39mx"
	}]]
};
ae.node;
var V = j(ae), oe = {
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
oe.node;
var se = j(oe), ce = {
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
ce.node;
var H = j(ce), U = {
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
U.node;
var le = j(U), ue = {
	name: "check",
	size: 24,
	node: [["path", {
		d: "M20 6 9 17l-5-5",
		key: "1gmf2c"
	}]]
};
ue.node;
var de = j(ue), fe = {
	name: "chevron-down",
	size: 24,
	node: [["path", {
		d: "m6 9 6 6 6-6",
		key: "qrunsl"
	}]]
};
fe.node;
var pe = j(fe), W = {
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
W.node;
var me = j(W), he = {
	name: "cloud",
	size: 24,
	node: [["path", {
		d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9",
		key: "1dankx"
	}]]
};
he.node;
var ge = j(he), _e = {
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
_e.node;
var ve = j(_e), ye = {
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
ye.node;
var be = j(ye), xe = {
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
xe.node;
var Se = j(xe), Ce = {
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
Ce.node;
var we = j(Ce), Te = {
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
Te.node;
var Ee = j(Te), De = {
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
De.node;
var Oe = j(De), ke = {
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
ke.node;
var Ae = j(ke), je = {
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
je.node;
var Me = j(je), Ne = {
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
Ne.node;
var Pe = j(Ne), Fe = {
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
Fe.node;
var Ie = j(Fe), Le = {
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
Le.node;
var Re = j(Le), ze = {
	name: "heart",
	size: 24,
	node: [["path", {
		d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
		key: "mvr1a0"
	}]]
};
ze.node;
var Be = j(ze), Ve = {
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
Ve.node;
var He = j(Ve), Ue = {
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
Ue.node;
var We = j(Ue), Ge = {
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
Ge.node;
var Ke = j(Ge), qe = {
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
qe.node;
var Je = j(qe), Ye = {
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
Ye.node;
var Xe = j(Ye), Ze = {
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
Ze.node;
var Qe = j(Ze), $e = {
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
$e.node;
var et = j($e), tt = {
	name: "message-circle",
	size: 24,
	node: [["path", {
		d: "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
		key: "1sd12s"
	}]]
};
tt.node;
var nt = j(tt), rt = {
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
rt.node;
var it = j(rt), at = {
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
at.node;
var ot = j(at), st = {
	name: "paperclip",
	size: 24,
	node: [["path", {
		d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
		key: "1miecu"
	}]]
};
st.node;
var ct = j(st), lt = {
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
lt.node;
var ut = j(lt), dt = {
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
dt.node;
var ft = j(dt), pt = {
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
pt.node;
var mt = j(pt), ht = {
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
ht.node;
var gt = j(ht), _t = {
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
_t.node;
var vt = j(_t), yt = {
	name: "play",
	size: 24,
	node: [["path", {
		d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
		key: "10ikf1"
	}]]
};
yt.node;
var bt = j(yt), xt = {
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
xt.node;
var St = j(xt), Ct = {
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
Ct.node;
var wt = j(Ct), Tt = {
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
Tt.node;
var Et = j(Tt), Dt = {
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
Dt.node;
var Ot = j(Dt), kt = {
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
kt.node;
var At = j(kt), jt = {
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
jt.node;
var Mt = j(jt), Nt = {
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
Nt.node;
var Pt = j(Nt), Ft = {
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
Ft.node;
var It = j(Ft), Lt = {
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
Lt.node;
var Rt = j(Lt), zt = {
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
zt.node;
var G = j(zt), Bt = {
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
Bt.node;
var Vt = j(Bt), Ht = /* @__PURE__ */ o(((e) => {
	var t = Symbol.for("react.transitional.element"), n = Symbol.for("react.fragment");
	function r(e, n, r) {
		var i = null;
		if (r !== void 0 && (i = "" + r), n.key !== void 0 && (i = "" + n.key), "key" in n) for (var a in r = {}, n) a !== "key" && (r[a] = n[a]);
		else r = n;
		return n = r.ref, {
			$$typeof: t,
			type: e,
			key: i,
			ref: n === void 0 ? null : n,
			props: r
		};
	}
	e.Fragment = n, e.jsx = r, e.jsxs = r;
})), Ut = /* @__PURE__ */ o(((e, t) => {
	t.exports = Ht();
})), Wt = m(), Gt = g(), K = Ut();
function Kt(e) {
	(0, D.useLayoutEffect)(() => {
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
function qt(e) {
	let { options: t, name: n, value: r, required: i, type: a } = e, o = (0, D.useRef)(null), s = (0, D.useRef)(null), c = (0, D.useRef)(null), [l, u] = (0, D.useState)(""), [d, f] = (0, D.useState)(0), p = t.find((e) => e.id === r), m = a === "people" || a === "dropdown", h = [...i ? [] : [{
		id: "",
		label: "Clear selection"
	}], ...t].filter((e) => !l || e.label.toLocaleLowerCase().includes(l.toLocaleLowerCase()));
	Kt(s), (0, D.useLayoutEffect)(() => {
		(c.current || s.current?.querySelector("button"))?.focus({ preventScroll: !0 });
	}, []);
	function g(e) {
		let t = o.current;
		t?.form && (t.value = e, t.form.requestSubmit());
	}
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [
			/* @__PURE__ */ (0, K.jsx)("input", {
				ref: o,
				type: "hidden",
				name: "value",
				defaultValue: r
			}),
			/* @__PURE__ */ (0, K.jsxs)("span", {
				className: "board-cell-choice-current",
				children: [/* @__PURE__ */ (0, K.jsx)("span", { children: p?.label || "—" }), /* @__PURE__ */ (0, K.jsx)(pe, {
					size: 14,
					"aria-hidden": "true"
				})]
			}),
			/* @__PURE__ */ (0, K.jsxs)("div", {
				ref: s,
				popover: "manual",
				className: "board-cell-picker",
				"aria-label": n,
				children: [m && /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "board-cell-choice-search",
					children: [/* @__PURE__ */ (0, K.jsx)(Et, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, K.jsx)("input", {
						ref: c,
						role: "combobox",
						"aria-label": "Find " + n,
						"aria-expanded": "true",
						"aria-controls": "board-cell-options",
						"aria-autocomplete": "list",
						value: l,
						placeholder: "Search",
						onChange: (e) => {
							u(e.target.value), f(0);
						},
						onKeyDown: (e) => {
							e.nativeEvent.isComposing || (e.key === "ArrowDown" || e.key === "ArrowUp" ? (e.preventDefault(), f((t) => Math.max(0, Math.min(h.length - 1, t + (e.key === "ArrowDown" ? 1 : -1))))) : e.key === "Enter" && (e.preventDefault(), h[d] && g(h[d].id)));
						}
					})]
				}), /* @__PURE__ */ (0, K.jsxs)("div", {
					id: "board-cell-options",
					role: "listbox",
					"aria-label": n,
					className: "board-cell-choice-options",
					children: [h.map((e, t) => /* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						role: "option",
						"aria-selected": e.id === r,
						className: "board-cell-choice-option" + (t === d && m ? " highlighted" : ""),
						onClick: () => g(e.id),
						children: [
							"color" in e && e.color && /^#[0-9a-f]{6}$/i.test(e.color) && /* @__PURE__ */ (0, K.jsx)("span", {
								className: "board-cell-option-color",
								style: { backgroundColor: e.color },
								"aria-hidden": "true"
							}),
							/* @__PURE__ */ (0, K.jsx)("span", { children: e.label }),
							e.id === r ? /* @__PURE__ */ (0, K.jsx)(de, {
								size: 14,
								"aria-hidden": "true"
							}) : e.id ? null : /* @__PURE__ */ (0, K.jsx)(Vt, {
								size: 14,
								"aria-hidden": "true"
							})
						]
					}, e.id)), !h.length && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "No matching options"
					})]
				})]
			})
		]
	});
}
function Jt(e) {
	let t = (0, D.useRef)(null), n = (0, D.useRef)(null), [r, i] = (0, D.useState)(e.value.length);
	return Kt(t), (0, D.useLayoutEffect)(() => {
		n.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ (0, K.jsx)("span", {
			className: "board-cell-choice-current",
			children: e.value || "—"
		}), /* @__PURE__ */ (0, K.jsxs)("div", {
			ref: t,
			popover: "manual",
			className: "board-cell-picker board-cell-long-text",
			"aria-label": e.name,
			children: [/* @__PURE__ */ (0, K.jsx)("textarea", {
				ref: n,
				name: "value",
				"aria-label": e.name,
				required: e.required,
				defaultValue: e.value,
				maxLength: 5e3,
				rows: 4,
				onInput: (e) => i(e.currentTarget.value.length)
			}), /* @__PURE__ */ (0, K.jsxs)("span", {
				className: "board-cell-character-count",
				"aria-live": "off",
				children: [r, " / 5000"]
			})]
		})]
	});
}
function Yt({ name: e, required: t, start: n, end: r }) {
	let i = (0, D.useRef)(null), a = (0, D.useRef)(null);
	return Kt(i), (0, D.useLayoutEffect)(() => {
		a.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ (0, K.jsx)("span", {
			className: "board-cell-choice-current",
			children: n && r ? n + " → " + r : "—"
		}), /* @__PURE__ */ (0, K.jsx)("div", {
			ref: i,
			popover: "manual",
			className: "board-cell-picker",
			"aria-label": e,
			children: /* @__PURE__ */ (0, K.jsxs)("div", {
				className: "board-inline-range",
				children: [/* @__PURE__ */ (0, K.jsxs)("label", { children: [
					"Start",
					" ",
					/* @__PURE__ */ (0, K.jsx)("input", {
						ref: a,
						name: "start",
						type: "date",
						"aria-label": e + " start",
						defaultValue: n,
						required: t
					})
				] }), /* @__PURE__ */ (0, K.jsxs)("label", { children: [
					"End",
					" ",
					/* @__PURE__ */ (0, K.jsx)("input", {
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
function Xt(e) {
	let t = String(e ?? "").replace(/[\s,]/g, ""), n = t.startsWith("-");
	t = t.replace(/[^0-9.]/g, "");
	let r = t.indexOf(".");
	return r >= 0 && (t = t.slice(0, r + 1) + t.slice(r + 1).replace(/\./g, "")), (n ? "-" : "") + t;
}
function Zt({ name: e, required: t, value: n }) {
	let r = (0, D.useRef)(null);
	return (0, D.useLayoutEffect)(() => {
		r.current?.focus({ preventScroll: !0 }), r.current?.select();
	}, []), /* @__PURE__ */ (0, K.jsx)("input", {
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
			let t = e.currentTarget, n = t.selectionStart ?? t.value.length, r = t.selectionEnd ?? t.value.length, i = Xt(t.value.slice(0, n) + e.clipboardData.getData("text") + t.value.slice(r));
			t.value = i, t.setSelectionRange(i.length, i.length);
		}
	});
}
function Qt(e) {
	let { name: t, required: n, value: r, maxLength: i, suggestions: a = [] } = e, o = (0, D.useRef)(null), s = (0, D.useRef)(null), [c, l] = (0, D.useState)(r), [u, d] = (0, D.useState)(-1), f = c.trim().toLocaleLowerCase(), p = a.filter((e) => e.toLocaleLowerCase() !== f && (!f || e.toLocaleLowerCase().includes(f))).slice(0, 6);
	(0, D.useLayoutEffect)(() => {
		o.current?.focus({ preventScroll: !0 }), o.current?.select();
	}, []), (0, D.useLayoutEffect)(() => {
		let e = s.current;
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
	}, [p.length > 0]);
	function m(e) {
		let t = o.current;
		t?.form && (t.value = e, t.form.requestSubmit());
	}
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "board-cell-text-anchor",
		children: [/* @__PURE__ */ (0, K.jsx)("input", {
			ref: o,
			name: "value",
			type: "text",
			"aria-label": t,
			defaultValue: r,
			required: n,
			maxLength: i,
			autoComplete: "off",
			role: p.length ? "combobox" : void 0,
			"aria-expanded": p.length ? !0 : void 0,
			"aria-controls": p.length ? "board-cell-text-suggestions" : void 0,
			"aria-autocomplete": "list",
			onChange: (e) => {
				l(e.target.value), d(-1);
			},
			onKeyDown: (e) => {
				p.length && !e.nativeEvent.isComposing && (e.key === "ArrowDown" || e.key === "ArrowUp" ? (e.preventDefault(), d((t) => Math.max(-1, Math.min(p.length - 1, t + (e.key === "ArrowDown" ? 1 : -1))))) : e.key === "Enter" && u >= 0 && (e.preventDefault(), m(p[u])));
			}
		}), p.length > 0 && /* @__PURE__ */ (0, K.jsx)("div", {
			ref: s,
			popover: "manual",
			className: "board-cell-picker board-cell-text-suggestions",
			id: "board-cell-text-suggestions",
			role: "listbox",
			"aria-label": "Earlier " + t + " values",
			children: p.map((e, t) => /* @__PURE__ */ (0, K.jsx)("button", {
				type: "button",
				role: "option",
				"aria-selected": t === u,
				className: "board-cell-choice-option" + (t === u ? " highlighted" : ""),
				onMouseDown: (e) => e.preventDefault(),
				onClick: () => m(e),
				children: /* @__PURE__ */ (0, K.jsx)("span", { children: e })
			}, e))
		})]
	});
}
function $t(e) {
	let { name: t, type: n, required: r, value: i, checked: a, maxLength: o, step: s } = e;
	if ([
		"status",
		"dropdown",
		"people",
		"rating"
	].includes(n)) return /* @__PURE__ */ (0, K.jsx)(qt, { ...e });
	if (n === "long_text") return /* @__PURE__ */ (0, K.jsx)(Jt, { ...e });
	if (n === "checkbox") return /* @__PURE__ */ (0, K.jsxs)("label", {
		className: "board-inline-boolean",
		children: [
			/* @__PURE__ */ (0, K.jsx)("input", {
				autoFocus: !0,
				name: "value",
				type: "checkbox",
				defaultChecked: a,
				"aria-label": t
			}),
			" ",
			"Yes"
		]
	});
	if (n === "timeline") return /* @__PURE__ */ (0, K.jsx)(Yt, { ...e });
	if (n === "number") return /* @__PURE__ */ (0, K.jsx)(Zt, { ...e });
	if (n === "text" && e.suggestions?.length) return /* @__PURE__ */ (0, K.jsx)(Qt, { ...e });
	let c = {
		number: "number",
		date: "date",
		email: "email",
		url: "url",
		phone: "tel",
		percentage: "number"
	}[n] || "text";
	return /* @__PURE__ */ (0, K.jsx)("input", {
		autoFocus: !0,
		name: "value",
		type: c,
		"aria-label": t,
		defaultValue: i,
		required: r,
		maxLength: o,
		step: s,
		inputMode: ["number", "percentage"].includes(n) ? "decimal" : void 0,
		min: n === "percentage" ? 0 : void 0,
		max: n === "percentage" ? 100 : void 0
	});
}
var en = [
	"gray",
	"red",
	"orange",
	"green",
	"blue",
	"purple"
], tn = [
	12,
	14,
	16,
	18,
	20,
	24,
	28,
	32
], nn = ["ltr", "rtl"], rn = [
	"left",
	"center",
	"right",
	"justify"
], an = [
	"bold",
	"italic",
	"underline",
	"strike",
	"code"
], on = (e) => typeof e == "object" && !!e && !Array.isArray(e), sn = (e, t) => typeof e == "string" && t.includes(e), cn = (e, t) => {
	if (Object.keys(e).some((e) => !t.includes(e))) throw Error("Unknown rich document property.");
}, ln = (e, t, n) => typeof e == "number" && Number.isInteger(e) && e >= t && e <= n;
function un(e) {
	if (!on(e)) throw Error("Invalid rich text mark.");
	if (cn(e, ["type", "attrs"]), sn(e.type, an)) {
		if (e.attrs !== void 0 && (!on(e.attrs) || Object.keys(e.attrs).length)) throw Error("Unexpected formatting attributes.");
		return { type: e.type };
	}
	if (!on(e.attrs)) throw Error("Missing rich text attributes.");
	if (e.type === "textColor") {
		if (cn(e.attrs, ["color"]), !sn(e.attrs.color, en)) throw Error("Unsupported color.");
		return {
			type: e.type,
			attrs: { color: e.attrs.color }
		};
	}
	if (e.type === "textSize") {
		if (cn(e.attrs, ["size"]), !tn.includes(e.attrs.size)) throw Error("Unsupported font size.");
		return {
			type: e.type,
			attrs: { size: e.attrs.size }
		};
	}
	if (e.type === "link") {
		cn(e.attrs, [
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
var dn = [
	"paragraph",
	"heading",
	"blockquote",
	"codeBlock",
	"bulletList",
	"orderedList",
	"taskList",
	"horizontalRule"
], fn = [
	"text",
	"hardBreak",
	"attachmentImage"
], pn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, mn = {
	doc: [...dn, "table"],
	paragraph: fn,
	heading: fn,
	blockquote: dn,
	codeBlock: ["text"],
	bulletList: ["listItem"],
	orderedList: ["listItem"],
	taskList: ["taskItem"],
	listItem: ["paragraph", ...dn.filter((e) => e !== "paragraph")],
	taskItem: ["paragraph", ...dn.filter((e) => e !== "paragraph")],
	table: ["tableRow"],
	tableRow: ["tableCell", "tableHeader"],
	tableCell: ["paragraph"],
	tableHeader: ["paragraph"]
};
function hn(e, t) {
	if (t ??= {}, !on(t)) throw Error("Invalid node attributes.");
	if (e === "heading" || e === "paragraph") {
		cn(t, e === "heading" ? [
			"level",
			"textAlign",
			"direction"
		] : ["textAlign", "direction"]);
		let n = {};
		if (e === "heading") {
			if (!ln(t.level, 1, 3)) throw Error("Invalid heading level.");
			n.level = t.level;
		}
		if (t.textAlign != null) {
			if (!sn(t.textAlign, rn)) throw Error("Invalid alignment.");
			t.textAlign !== "left" && (n.textAlign = t.textAlign);
		}
		if (t.direction != null) {
			if (!sn(t.direction, nn)) throw Error("Invalid text direction.");
			n.direction = t.direction;
		}
		return Object.keys(n).length ? n : void 0;
	}
	if (e === "tableCell" || e === "tableHeader") {
		if (cn(t, [
			"colspan",
			"rowspan",
			"colwidth"
		]), t.colspan !== void 0 && t.colspan !== 1 || t.rowspan !== void 0 && t.rowspan !== 1 || t.colwidth != null) throw Error("Only unmerged table cells are supported.");
	} else {
		if (e === "attachmentImage") {
			if (cn(t, [
				"fileKey",
				"width",
				"alt"
			]), typeof t.fileKey != "string" || !pn.test(t.fileKey) || !ln(t.width, 25, 100) || typeof t.alt != "string" || Array.from(t.alt).length > 240 || /[\u0000-\u001f\u007f]/.test(t.alt)) throw Error("Invalid inline image.");
			return {
				fileKey: t.fileKey,
				width: t.width,
				alt: t.alt
			};
		}
		if (e === "taskItem") {
			if (cn(t, ["checked"]), typeof t.checked != "boolean") throw Error("Invalid checklist state.");
			return { checked: t.checked };
		}
		if (e === "orderedList") {
			cn(t, ["start", "type"]);
			let e = t.start ?? 1;
			if (!ln(e, 1, 999999) || t.type != null) throw Error("Invalid ordered list.");
			return { start: e };
		}
		if (e === "codeBlock") {
			if (cn(t, ["language"]), t.language != null) throw Error("Only plain code blocks are supported.");
		} else cn(t, []);
	}
}
function gn(e, t, n, r) {
	if (++r.nodes > 1500 || n > 12 || !on(e) || e.type !== t) throw Error("Invalid or oversized rich document.");
	cn(e, [
		"type",
		"attrs",
		"text",
		"marks",
		"content"
	]);
	let i = hn(t, e.attrs), a = {
		type: t,
		...i ? { attrs: i } : {}
	};
	if (t === "text") {
		if (typeof e.text != "string" || !e.text || e.content !== void 0 || e.text.includes("\0")) throw Error("Invalid rich text.");
		if (a.text = e.text, e.marks !== void 0) {
			if (!Array.isArray(e.marks) || e.marks.length > 8) throw Error("Invalid rich marks.");
			let t = e.marks.map(un);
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
	let o = e.content ?? [], s = mn[t];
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
	if (["listItem", "taskItem"].includes(t) && (!on(o[0]) || o[0].type !== "paragraph")) throw Error("List items require a paragraph.");
	if (["table", "tableRow"].includes(t) && o.length > 10) throw Error("Tables support up to 10 rows and 10 columns.");
	if (a.content = o.map((e) => {
		if (!on(e) || !sn(e.type, s)) throw Error("Unsupported rich document node.");
		let i = gn(e, e.type, n + 1, r);
		if (t === "codeBlock" && i.marks?.length) throw Error("Code blocks cannot contain inline marks.");
		return i;
	}), t === "table" && a.content.some((e) => e.content?.length !== a.content?.[0]?.content?.length)) throw Error("Table rows must have equal column counts.");
	return a;
}
function _n(e) {
	if (e.type === "text") return e.text ?? "";
	if (e.type === "hardBreak") return "\n";
	if (e.type === "horizontalRule") return "";
	if (e.type === "attachmentImage") return "[Image]";
	let t = [
		"paragraph",
		"heading",
		"codeBlock"
	].includes(e.type);
	return (e.content ?? []).map(_n).join(t ? "" : e.type === "tableRow" ? "	" : "\n");
}
function vn(e) {
	let t = gn(e, "doc", 0, { nodes: 0 }), n = yn(t);
	if (n.length > 20 || new Set(n).size !== n.length) throw Error("Use each inline image once, up to 20.");
	let r = _n(t).trim();
	if (!r || Array.from(r).length > 5e3) throw Error("Update must contain 1–5000 characters.");
	let i = {
		version: 1,
		document: t,
		plainText: r
	};
	if (new TextEncoder().encode(JSON.stringify(i)).length > 65536) throw Error("Formatted update is too large.");
	return i;
}
function yn(e) {
	return e ? e.type === "attachmentImage" && typeof e.attrs?.fileKey == "string" ? [e.attrs.fileKey] : (e.content ?? []).flatMap(yn) : [];
}
// frontend/board/collaboration/ui/BoardInlineImageDisplay.tsx
var bn = [
	"image/png",
	"image/jpeg",
	"image/webp",
	"image/gif"
];
function xn(e, t, n) {
	let r = (e ?? []).filter((e) => e.storagePath.endsWith("-" + t) && bn.includes(e.mimeType));
	if (r.length !== 1 || !n) return Promise.resolve(null);
	let i = r[0];
	return n(i).then((e) => new Blob([e], { type: i.mimeType }));
}
function Sn(e, t) {
	return e.find((e) => e.id === t && bn.includes(e.mimeType))?.file ?? null;
}
function Cn(e, t, n) {
	let [r, i] = (0, D.useState)(null), [a, o] = (0, D.useState)(!1), s = (0, D.useRef)(t);
	return s.current = t, (0, D.useEffect)(() => {
		if (!n || !s.current) return;
		let t = !0, r = null;
		return i(null), o(!1), Promise.resolve().then(() => s.current?.(e)).then((e) => {
			t && (!e || !bn.includes(e.type) ? o(!0) : (r = URL.createObjectURL(e), i(r)));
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
function wn({ attrs: e, resolve: t }) {
	let n = (0, D.useRef)(null), [r, i] = (0, D.useState)(!1);
	(0, D.useEffect)(() => {
		if (!n.current || !t) return;
		if (typeof IntersectionObserver > "u") {
			i(!0);
			return;
		}
		let e = new IntersectionObserver((t) => {
			t.some((e) => e.isIntersecting) && (i(!0), e.disconnect());
		}, { rootMargin: "80px" });
		return e.observe(n.current), () => e.disconnect();
	}, [!!t, e.fileKey]);
	let { url: a, failed: o, setFailed: s } = Cn(e.fileKey, t, r);
	return /* @__PURE__ */ (0, K.jsx)("span", {
		ref: n,
		className: "bu-inline-image",
		"data-inline-image": e.fileKey,
		style: { width: e.width + "%" },
		children: a && !o ? /* @__PURE__ */ (0, K.jsx)("img", {
			src: a,
			alt: e.alt || "Inline image",
			draggable: !1,
			onError: () => s(!0)
		}) : /* @__PURE__ */ (0, K.jsxs)("span", {
			className: "bu-inline-image-placeholder",
			children: [
				/* @__PURE__ */ (0, K.jsx)(He, { size: 17 }),
				o ? "Image unavailable" : "Inline image",
				e.alt ? " · " + e.alt : ""
			]
		})
	});
}
// frontend/board/collaboration/ui/BoardUpdateRichContent.tsx
function Tn(e, t) {
	switch (t.type) {
		case "bold": return /* @__PURE__ */ (0, K.jsx)("strong", { children: e });
		case "italic": return /* @__PURE__ */ (0, K.jsx)("em", { children: e });
		case "underline": return /* @__PURE__ */ (0, K.jsx)("u", { children: e });
		case "strike": return /* @__PURE__ */ (0, K.jsx)("s", { children: e });
		case "code": return /* @__PURE__ */ (0, K.jsx)("code", { children: e });
		case "textSize": return /* @__PURE__ */ (0, K.jsx)("span", {
			"data-bu-size": String(t.attrs?.size),
			children: e
		});
		case "textColor": return /* @__PURE__ */ (0, K.jsx)("span", {
			"data-bu-color": String(t.attrs?.color),
			children: e
		});
		case "link": return /* @__PURE__ */ (0, K.jsx)("a", {
			href: String(t.attrs?.href),
			target: "_blank",
			rel: "noopener noreferrer",
			children: e
		});
		default: return e;
	}
}
function En(e, t, n, r, i) {
	let a = e.content?.map((e, t) => En(e, t, [...n, t], r, i)), o = typeof e.attrs?.textAlign == "string" ? e.attrs.textAlign : void 0, s = e.attrs?.direction === "ltr" || e.attrs?.direction === "rtl" ? e.attrs.direction : void 0;
	switch (e.type) {
		case "attachmentImage": return /* @__PURE__ */ (0, K.jsx)(wn, {
			attrs: e.attrs,
			resolve: i
		}, t);
		case "text": return /* @__PURE__ */ (0, K.jsx)("span", { children: (e.marks ?? []).reduce(Tn, e.text ?? "") }, t);
		case "hardBreak": return /* @__PURE__ */ (0, K.jsx)("br", {}, t);
		case "horizontalRule": return /* @__PURE__ */ (0, K.jsx)("hr", {}, t);
		case "paragraph": return /* @__PURE__ */ (0, K.jsx)("p", {
			"data-bu-align": o,
			dir: s,
			children: a
		}, t);
		case "heading": {
			let n = e.attrs?.level === 1 ? "h3" : e.attrs?.level === 2 ? "h4" : "h5";
			return /* @__PURE__ */ (0, K.jsx)(n, {
				"data-bu-align": o,
				dir: s,
				children: a
			}, t);
		}
		case "table": return /* @__PURE__ */ (0, K.jsx)("div", {
			className: "bu-table-scroll",
			children: /* @__PURE__ */ (0, K.jsx)("table", { children: /* @__PURE__ */ (0, K.jsx)("tbody", { children: a }) })
		}, t);
		case "tableRow": return /* @__PURE__ */ (0, K.jsx)("tr", { children: a }, t);
		case "tableCell": return /* @__PURE__ */ (0, K.jsx)("td", { children: a }, t);
		case "tableHeader": return /* @__PURE__ */ (0, K.jsx)("th", {
			scope: "col",
			children: a
		}, t);
		case "blockquote": return /* @__PURE__ */ (0, K.jsx)("blockquote", { children: a }, t);
		case "codeBlock": return /* @__PURE__ */ (0, K.jsx)("pre", { children: /* @__PURE__ */ (0, K.jsx)("code", { children: a }) }, t);
		case "bulletList": return /* @__PURE__ */ (0, K.jsx)("ul", { children: a }, t);
		case "orderedList": return /* @__PURE__ */ (0, K.jsx)("ol", {
			start: Number(e.attrs?.start ?? 1),
			children: a
		}, t);
		case "taskList": return /* @__PURE__ */ (0, K.jsx)("ul", {
			className: "bu-rich-checklist",
			children: a
		}, t);
		case "listItem": return /* @__PURE__ */ (0, K.jsx)("li", { children: a }, t);
		case "taskItem": {
			let i = e.attrs?.checked === !0;
			return /* @__PURE__ */ (0, K.jsxs)("li", {
				className: "bu-rich-task",
				children: [/* @__PURE__ */ (0, K.jsx)("input", {
					type: "checkbox",
					checked: i,
					disabled: !r,
					onChange: (e) => r?.(n, e.target.checked),
					"aria-label": i ? "Completed task" : "Incomplete task"
				}), /* @__PURE__ */ (0, K.jsx)("div", { children: a })]
			}, t);
		}
		default: return /* @__PURE__ */ (0, K.jsx)("div", { children: a }, t);
	}
}
function Dn({ document: e, body: t, toggle: n, resolveImage: r }) {
	try {
		let i = vn(e);
		if (i.plainText !== t) throw Error("Rich update and plain fallback differ.");
		return /* @__PURE__ */ (0, K.jsx)("div", {
			className: "bu-rich-content",
			children: i.document.content?.map((e, t) => En(e, t, [t], n, r))
		});
	} catch {
		return /* @__PURE__ */ (0, K.jsx)("p", {
			className: "bu-body",
			children: t
		});
	}
}
// frontend/board/collaboration/ui/BoardUpdateAttachments.tsx
function On(e) {
	return e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB";
}
var kn = [
	["From Google Drive", Re],
	["From Dropbox", se],
	["From Box", se],
	["From OneDrive & SharePoint", ge]
];
function An({ files: e, busy: t, progress: n, onChoose: r, onRemove: i, inputLabel: a = "Choose update attachments", buttonLabel: o = "Attach files" }) {
	let s = (0, D.useRef)(null), c = (0, D.useRef)(null), [l, u] = (0, D.useState)(!1);
	return (0, D.useEffect)(() => {
		if (!l) return;
		let e = (e) => {
			c.current?.contains(e.target) || u(!1);
		}, t = (e) => {
			e.key === "Escape" && (e.stopPropagation(), u(!1));
		};
		return document.addEventListener("pointerdown", e, !0), document.addEventListener("keydown", t, !0), () => {
			document.removeEventListener("pointerdown", e, !0), document.removeEventListener("keydown", t, !0);
		};
	}, [l]), /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-attachment-picker",
		ref: c,
		children: [
			/* @__PURE__ */ (0, K.jsx)("input", {
				ref: s,
				type: "file",
				multiple: !0,
				className: "bu-sr",
				"aria-label": a,
				disabled: t,
				tabIndex: -1,
				onChange: (e) => {
					let t = Array.from(e.target.files ?? []);
					t.length && r(t), e.target.value = "";
				}
			}),
			/* @__PURE__ */ (0, K.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-attach-button",
				disabled: t,
				"aria-haspopup": "menu",
				"aria-expanded": l,
				title: "Add file",
				onClick: () => u((e) => !e),
				children: [/* @__PURE__ */ (0, K.jsx)(ct, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, K.jsx)("span", {
					className: "bu-tool-label",
					children: o
				})]
			}),
			l && /* @__PURE__ */ (0, K.jsxs)("ul", {
				className: "bu-attach-menu",
				"data-aps-dark-skip": "",
				role: "menu",
				"aria-label": "Add file from",
				children: [/* @__PURE__ */ (0, K.jsx)("li", {
					role: "none",
					children: /* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						role: "menuitem",
						onClick: () => {
							u(!1), s.current?.click();
						},
						children: [/* @__PURE__ */ (0, K.jsx)(ot, {
							size: 16,
							"aria-hidden": "true"
						}), "From Computer"]
					})
				}), kn.map(([e, t]) => /* @__PURE__ */ (0, K.jsx)("li", {
					role: "none",
					children: /* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						role: "menuitem",
						"aria-disabled": "true",
						title: e + " needs to be connected first",
						onClick: (e) => e.preventDefault(),
						children: [/* @__PURE__ */ (0, K.jsx)(t, {
							size: 16,
							"aria-hidden": "true"
						}), e]
					})
				}, e))]
			}),
			!!e.length && /* @__PURE__ */ (0, K.jsx)("ul", {
				className: "bu-attachment-list",
				"aria-label": "Selected attachments",
				children: e.map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [
					/* @__PURE__ */ (0, K.jsx)(Ae, {
						size: 17,
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-attachment-meta",
						children: [/* @__PURE__ */ (0, K.jsx)("strong", {
							title: e.fileName,
							children: e.fileName
						}), /* @__PURE__ */ (0, K.jsx)("small", { children: On(e.sizeBytes) })]
					}),
					/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-icon bu-attach-action",
						disabled: t,
						onClick: () => i(e.id),
						"aria-label": "Remove " + e.fileName,
						children: /* @__PURE__ */ (0, K.jsx)(Vt, {
							size: 17,
							"aria-hidden": "true"
						})
					})
				] }, e.id))
			}),
			n && /* @__PURE__ */ (0, K.jsxs)("p", {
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
function jn({ files: e, onDownload: t }) {
	let [n, r] = (0, D.useState)(null), i = (0, D.useRef)(!1), [a, o] = (0, D.useState)(null);
	async function s(e) {
		if (!i.current) {
			i.current = !0, r(e.id), o(null);
			try {
				await t(e);
			} catch {
				o({
					id: e.id,
					message: "The private attachment could not be downloaded and verified. Please try again."
				});
			} finally {
				i.current = !1, r(null);
			}
		}
	}
	return e.length ? /* @__PURE__ */ (0, K.jsx)("ul", {
		className: "bu-attachment-list",
		"aria-label": "Update attachments",
		children: e.map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [
			/* @__PURE__ */ (0, K.jsx)(Ae, {
				size: 17,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-attachment-meta",
				children: [
					/* @__PURE__ */ (0, K.jsx)("strong", {
						title: e.fileName,
						children: e.fileName
					}),
					/* @__PURE__ */ (0, K.jsx)("small", { children: On(e.sizeBytes) }),
					a?.id === e.id && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						className: "bu-feedback",
						children: a.message
					})
				]
			}),
			/* @__PURE__ */ (0, K.jsx)("button", {
				type: "button",
				className: "bu-icon bu-attach-action",
				disabled: n !== null,
				"aria-label": "Download " + e.fileName,
				onClick: () => void s(e),
				children: /* @__PURE__ */ (0, K.jsx)(ve, {
					size: 17,
					"aria-hidden": "true"
				})
			})
		] }, e.id))
	}) : null;
}
// frontend/board/collaboration/ui/BoardUpdateEmojiPicker.tsx
var Mn = [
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
function Nn({ disabled: e, label: t, choose: n }) {
	let [r, i] = (0, D.useState)(!1), [a, o] = (0, D.useState)(""), [s, c] = (0, D.useState)(Mn[0].id), [l, u] = (0, D.useState)(null), d = (0, D.useRef)(null), f = (0, D.useRef)(null);
	(0, D.useEffect)(() => {
		if (!r) return;
		f.current?.focus({ preventScroll: !0 });
		let e = (e) => {
			d.current?.contains(e.target) || i(!1);
		}, t = (e) => {
			e.key === "Escape" && (e.stopPropagation(), i(!1));
		};
		return document.addEventListener("pointerdown", e, !0), document.addEventListener("keydown", t, !0), () => {
			document.removeEventListener("pointerdown", e, !0), document.removeEventListener("keydown", t, !0);
		};
	}, [r]);
	let p = a.trim().toLowerCase(), m = (0, D.useMemo)(() => p ? [{
		id: "search",
		label: "Search results",
		entries: Mn.flatMap((e) => e.entries).filter(([, e], t, n) => e.includes(p) && n.findIndex(([, t]) => t === e) === t)
	}] : Mn.filter((e) => e.id === s), [p, s]);
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-reply-emoji",
		ref: d,
		children: [/* @__PURE__ */ (0, K.jsxs)("button", {
			type: "button",
			className: "bu-secondary bu-emoji-trigger",
			disabled: e,
			"aria-expanded": r,
			"aria-haspopup": "dialog",
			title: "Emoji",
			onMouseDown: (e) => e.preventDefault(),
			onClick: () => {
				i((e) => !e), o("");
			},
			children: [/* @__PURE__ */ (0, K.jsx)(Ee, {
				size: 16,
				"aria-hidden": "true"
			}), /* @__PURE__ */ (0, K.jsx)("span", {
				className: "bu-tool-label",
				children: "Emoji"
			})]
		}), r && /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-emoji-panel",
			"data-aps-dark-skip": "",
			role: "dialog",
			"aria-label": t,
			children: [
				/* @__PURE__ */ (0, K.jsx)("div", {
					className: "bu-emoji-tabs",
					role: "tablist",
					"aria-label": "Emoji categories",
					children: Mn.map((e) => /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						role: "tab",
						"aria-selected": !p && s === e.id,
						title: e.label,
						onMouseDown: (e) => e.preventDefault(),
						onClick: () => {
							c(e.id), o("");
						},
						children: e.entries[0][0]
					}, e.id))
				}),
				/* @__PURE__ */ (0, K.jsxs)("label", {
					className: "bu-emoji-search",
					children: [/* @__PURE__ */ (0, K.jsx)(Et, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, K.jsx)("input", {
						ref: f,
						type: "text",
						role: "searchbox",
						placeholder: "Search",
						"aria-label": "Search emojis",
						value: a,
						maxLength: 40,
						onChange: (e) => o(e.target.value)
					})]
				}),
				/* @__PURE__ */ (0, K.jsx)("div", {
					className: "bu-emoji-body",
					children: m.map((t) => /* @__PURE__ */ (0, K.jsxs)("section", {
						"aria-label": t.label,
						children: [/* @__PURE__ */ (0, K.jsx)("h4", { children: t.label }), t.entries.length ? /* @__PURE__ */ (0, K.jsx)("div", {
							className: "bu-emoji-grid",
							children: t.entries.map(([r, a]) => /* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								"aria-label": a,
								disabled: e,
								onMouseEnter: () => u([r, a]),
								onFocus: () => u([r, a]),
								onMouseDown: (e) => e.preventDefault(),
								onClick: () => {
									n(r), i(!1);
								},
								children: r
							}, t.id + r + a))
						}) : /* @__PURE__ */ (0, K.jsx)("p", {
							className: "bu-emoji-none",
							children: "No emojis match this search."
						})]
					}, t.id))
				}),
				/* @__PURE__ */ (0, K.jsx)("div", {
					className: "bu-emoji-preview",
					"aria-hidden": "true",
					children: l ? /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("span", { children: l[0] }), l[1].replace(/^./, (e) => e.toUpperCase())] }) : null
				})
			]
		})]
	});
}
var Pn = "2.119.2", Fn = 3e4;
3 * Fn, 2 * Fn, `${Pn}`;
var In = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split(""), Ln = " 	\n\r=".split("");
(() => {
	let e = Array(128);
	for (let t = 0; t < e.length; t += 1) e[t] = -1;
	for (let t = 0; t < Ln.length; t += 1) e[Ln[t].charCodeAt(0)] = -2;
	for (let t = 0; t < In.length; t += 1) e[In[t].charCodeAt(0)] = t;
	return e;
})();
var Rn = () => typeof window < "u" && typeof document < "u", zn = {
	tested: !1,
	writable: !1
};
globalThis && (() => {
	if (!Rn()) return !1;
	try {
		if (typeof globalThis.localStorage != "object") return !1;
	} catch {
		return !1;
	}
	if (zn.tested) return zn.writable;
	let e = `lswt-${Math.random()}${Math.random()}`;
	try {
		globalThis.localStorage.setItem(e, e), globalThis.localStorage.removeItem(e), zn.tested = !0, zn.writable = !0;
	} catch {
		zn.tested = !0, zn.writable = !1;
	}
	return zn.writable;
})() && globalThis.localStorage && globalThis.localStorage.getItem("supabase.gotrue-js.locks.debug");
function Bn() {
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
}(), Bn();
var Vn = "00000000-0000-4000-8000-000000000001";
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var Hn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function Un(e) {
	return typeof e == "string" && Hn.test(e);
}
// frontend/apps/ProjectLeads/registration.js
var Wn = Object.freeze({
	id: "project-leads",
	moduleId: "project-leads",
	name: "Project Leads Pre-Design Engineering",
	route: "#/project-leads",
	ownerWorkspaceId: Vn,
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
}), Gn = "daily-department-activity", Kn = Object.freeze({
	id: Gn,
	moduleKey: null,
	name: "WorkTracer Portal",
	label: "WorkTracer Portal",
	routeKind: "auxiliary",
	route: "#/" + Gn,
	navigationOrder: 160,
	boardId: null,
	ownerWorkspaceId: Vn
}), qn = "#/employee-evaluation";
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
var Jn = "#/chatroom", Yn = [
	"not_started",
	"in_progress",
	"blocked",
	"done"
], Xn = Object.freeze([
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
Object.freeze(Yn);
// frontend/workspace-application-ownership.js
var Zn = Object.freeze({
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
}), Qn = Object.freeze({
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
		route: qn,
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
}), $n = Object.freeze(Xn.map((e) => {
	let t = Qn[e.key], n = Zn[e.key];
	if (!t || !Un(n)) throw Error(`Workspace application ownership is incomplete for ${e.key}.`);
	return Object.freeze({
		id: e.key,
		moduleKey: e.key,
		name: e.name,
		label: t.label,
		routeKind: t.kind,
		route: t.route,
		navigationOrder: t.order,
		boardId: n,
		ownerWorkspaceId: Vn
	});
})), er = Object.freeze([
	Kn,
	Wn,
	Object.freeze({
		id: "inventory",
		moduleKey: null,
		name: "WASS/PSTI Inventory",
		label: "WASS/PSTI Inventory",
		routeKind: "auxiliary",
		route: "#/inventory",
		navigationOrder: 180,
		boardId: null,
		ownerWorkspaceId: Vn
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
		ownerWorkspaceId: Vn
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
		ownerWorkspaceId: Vn
	}),
	Object.freeze({
		id: "chatroom",
		moduleKey: null,
		name: "Chatroom",
		label: "Chatroom",
		routeKind: "auxiliary",
		route: Jn,
		navigationOrder: 75,
		boardId: null,
		ownerWorkspaceId: Vn
	})
]), tr = Object.freeze([...$n, ...er].sort((e, t) => e.navigationOrder - t.navigationOrder));
Object.freeze([
	"fm1-ticketing",
	"paseo-de-lomboy",
	"chatroom",
	"daily-department-activity",
	"intracom",
	"inventory"
]), new Map(tr.map((e) => [e.id, e])), Object.freeze({
	"time-tracker": Object.freeze({
		boardId: Zn.timetracker,
		workspaceId: Vn,
		name: "TimeTracker Attendance",
		marker: "[APSYNTRA:MODULE:timetracker:v1]"
	}),
	"fund-released-tracker": Object.freeze({
		boardId: Zn.frt,
		workspaceId: Vn,
		name: "Fund Released Tracker",
		marker: "[APSYNTRA:MODULE:frt:v1]"
	}),
	"fueltrack-plus": Object.freeze({
		boardId: Zn.fueltrack,
		workspaceId: Vn,
		name: "FuelTrack+ v3",
		marker: "[APSYNTRA:MODULE:fueltrack:v1]"
	}),
	tradelink: Object.freeze({
		boardId: Zn.tradelink,
		workspaceId: Vn,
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
function nr(e) {
	let t = typeof e == "number" ? e : Date.parse(e);
	if (!Number.isFinite(t)) throw Error("Invalid schedule time.");
	return new Date(t + 288e5).toISOString().slice(0, 16);
}
function rr(e, t = Date.now()) {
	if (typeof e != "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e)) throw Error("Choose a Manila date and time.");
	let n = Date.parse(e + ":00+08:00");
	if (!Number.isFinite(n) || nr(n) !== e || n <= t) throw Error("Choose a valid future Manila time.");
	return new Date(n).toISOString();
}
// frontend/board/collaboration/ui/BoardUpdateSchedule.tsx
var ir = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), ar = (e) => ir.format(new Date(e)) + " PHT", or = () => nr(Date.now() + 36e5), sr = (e) => e !== "reminder", cr = (e) => e === "reply" ? "reply" : "update";
function lr({ kind: e, disabled: t, build: n, callbacks: r, onReceipt: i, onLock: a }) {
	let [o, s] = (0, D.useState)(!1), [c, l] = (0, D.useState)(or), [u, d] = (0, D.useState)(""), [f, p] = (0, D.useState)(!1), [m, h] = (0, D.useState)(!1), g = (0, D.useRef)(null), _ = (0, D.useRef)(!1), v = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (v.current = !0, () => {
		v.current = !1;
	}), []);
	let y = () => v.current && r.current();
	async function b() {
		if (!_.current && r.current()) {
			if (d(""), !g.current) try {
				g.current = n(crypto.randomUUID(), rr(c));
			} catch (e) {
				d(e instanceof Error ? e.message : "Choose a future Manila time.");
				return;
			}
			_.current = !0, p(!0), a?.(!0);
			try {
				let t = await r.change("create", g.current);
				if (!y()) return;
				g.current = null, h(!1), a?.(!1), s(!1), i?.(t), d(e === "reply" ? "Reply scheduled." : e === "post" ? "Update scheduled." : "Reminder scheduled.");
			} catch (e) {
				if (!y()) return;
				let t = e.status;
				t && t >= 400 && t < 500 && t !== 408 ? (g.current = null, h(!1), a?.(!1), d("Schedule not saved. Check access, the future date, or an existing reminder.")) : (h(!0), d("Schedule not confirmed. Retry the same request to avoid duplicates."));
			} finally {
				_.current = !1, y() && p(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-schedule-create",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				"aria-label": sr(e) ? "Schedule " + cr(e) : "Remind me",
				"aria-expanded": o,
				disabled: t || f,
				onClick: () => {
					s((e) => !e), !o && !m && (l(or()), d(""));
				},
				title: sr(e) ? "Schedule " + cr(e) : "Remind me",
				children: [sr(e) ? /* @__PURE__ */ (0, K.jsx)(H, { size: 17 }) : /* @__PURE__ */ (0, K.jsx)(ie, { size: 17 }), /* @__PURE__ */ (0, K.jsxs)("span", {
					className: "bu-tool-label",
					children: [" ", sr(e) ? "Schedule" : "Remind me"]
				})]
			}),
			o && /* @__PURE__ */ (0, K.jsxs)("div", {
				role: "group",
				className: "bu-schedule-form",
				"aria-label": sr(e) ? "Schedule " + cr(e) : "Set update reminder",
				onKeyDown: (e) => {
					e.key === "Enter" && e.target instanceof HTMLInputElement && (e.preventDefault(), e.stopPropagation(), b());
				},
				children: [/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ (0, K.jsx)("input", {
					type: "datetime-local",
					value: c,
					onChange: (e) => l(e.target.value),
					disabled: f || m,
					required: !0
				})] }), /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-schedule-actions",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: f || m,
						onClick: () => {
							g.current = null, s(!1), d("");
						},
						children: "Cancel"
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-primary",
						disabled: f,
						onClick: () => void b(),
						children: f ? "Saving…" : m ? "Retry same schedule" : sr(e) ? "Schedule " + cr(e) : "Set reminder"
					})]
				})]
			}),
			u && /* @__PURE__ */ (0, K.jsx)("p", {
				role: "status",
				className: "bu-feedback",
				children: u
			})
		]
	});
}
function ur({ callbacks: e, openUpdate: t, refreshKey: n = 0 }) {
	let [r, i] = (0, D.useState)([]), [a, o] = (0, D.useState)(!1), [s, c] = (0, D.useState)(!0), [l, u] = (0, D.useState)(""), [d, f] = (0, D.useState)(0), [p, m] = (0, D.useState)(null), [h, g] = (0, D.useState)(""), [_, v] = (0, D.useState)(""), [y, b] = (0, D.useState)(!1), x = (0, D.useRef)(!1), S = (0, D.useRef)(!0), C = (0, D.useRef)(null), [w, T] = (0, D.useState)(!1), [E, O] = (0, D.useState)(!1), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(""), [N, P] = (0, D.useState)(!1), [F, ee] = (0, D.useState)([]), [I, L] = (0, D.useState)([]), R = (0, D.useRef)(F), z = (0, D.useRef)(I), B = (0, D.useRef)(null);
	R.current = F, z.current = I;
	let te = (0, D.useRef)(null);
	function ne(t) {
		if (x.current || w || !e.selectAttachments) return [];
		try {
			let n = e.selectAttachments(t), r = [...z.current, ...n];
			if (R.current.length + r.length > 20) throw Error("Choose up to 20 files.");
			return z.current = r, L(r), n;
		} catch (e) {
			return u(e instanceof Error ? e.message : "File selection failed."), [];
		}
	}
	(0, D.useEffect)(() => {
		if (!p || !E || !e.loadRichEditor) return;
		let t = !0;
		P(!0), e.prepareRichStyle?.();
		let n = k?.document ?? p.richContent?.document ?? {
			type: "doc",
			content: (_ ?? "").split("\n").map((e) => ({
				type: "paragraph",
				...e ? { content: [{
					type: "text",
					text: e
				}] } : {}
			}))
		};
		return e.loadRichEditor().then((r) => {
			t && S.current && e.current() && B.current && (te.current = r.mountBoardUpdateRichEditor(B.current, {
				initialDocument: n,
				disabled: x.current,
				replyMode: p.kind === "reply",
				resolveInlineImage: (t) => Sn(z.current, t) ?? xn(R.current, t, (t) => e.preview(p, t)),
				onInsertImages: e.selectAttachments ? (e) => ne(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				onChange: (n, r) => {
					t && S.current && e.current() && (A(n), M(r));
				}
			}), P(!1));
		}).catch(() => {
			t && (P(!1), M("Formatting editor could not load. Original schedule retained."));
		}), () => {
			t = !1, te.current?.dispose(), te.current = null;
		};
	}, [
		p?.id,
		E,
		e.loadRichEditor
	]), (0, D.useEffect)(() => te.current?.setDisabled(y || w), [y, w]), (0, D.useEffect)(() => (S.current = !0, () => {
		S.current = !1;
	}), []), (0, D.useEffect)(() => {
		let t = !0;
		return c(!0), u(""), e.list().then((n) => {
			t && e.current() && (i(n.items), o(n.hasMore), n.items.some((e) => e.attachments?.length) && e.prepareRichStyle?.());
		}).catch(() => {
			t && e.current() && u("Schedules could not be loaded. Retry.");
		}).finally(() => {
			t && e.current() && c(!1);
		}), () => {
			t = !1;
		};
	}, [
		e,
		d,
		n
	]);
	async function re() {
		if (!x.current && e.current() && a && r.length) {
			x.current = !0, b(!0), u("");
			try {
				let t = await e.list(r.at(-1));
				if (!S.current || !e.current()) return;
				if (t.items.some((e) => r.some((t) => t.id === e.id))) throw Error("Overlapping page.");
				i((e) => [...e, ...t.items]), o(t.hasMore);
			} catch {
				S.current && e.current() && u("Earlier schedules could not be loaded. Retry.");
			} finally {
				x.current = !1, S.current && e.current() && b(!1);
			}
		}
	}
	let ae = (t) => {
		m(t), g(nr(t.dueAt)), v(t.body ?? ""), u(""), C.current = null, T(!1), O(!!t.richContent && !!e.loadRichEditor), A(t.richContent ? vn(t.richContent.document) : null), M(""), R.current = t.attachments ?? [], z.current = [], ee(R.current), L([]);
	};
	async function V(t, n) {
		if (x.current || !e.current()) return;
		let r = n;
		if (C.current) t = C.current.action, r = C.current.request;
		else if (t === "edit") try {
			if (E && (j || N)) throw Error("Complete the rich editor before saving.");
			let e = F.length + I.length, t = sr(n.kind) ? (E ? k?.plainText ?? "" : _.trim()) || (e ? "Attached files (" + e + ")" : "") : null, i = E && k ? {
				version: 1,
				document: k.document
			} : t === n.body && !E ? n.richContent : null;
			if (r = {
				...n,
				dueAt: rr(h),
				body: t,
				richContent: i,
				...n.attachments !== void 0 || I.length ? {
					attachments: [...F],
					selectedFiles: [...I]
				} : {}
			}, sr(n.kind) && !t) throw Error("Enter an update or attach a file.");
		} catch (e) {
			u(e instanceof Error ? e.message : "Invalid schedule.");
			return;
		}
		C.current = {
			action: t,
			request: r
		}, x.current = !0, b(!0), u("");
		try {
			let n = await e.change(t, r);
			if (!S.current || !e.current()) return;
			i((e) => e.map((e) => e.id === n.id ? n : e)), t === "edit" && f((e) => e + 1), m(null), C.current = null, T(!1), u(n.cleanupWarning ? "Schedule saved; unused private attachments could not be cleaned up." : t === "edit" ? "Schedule updated." : "Schedule cancelled.");
		} catch (t) {
			if (S.current && e.current()) {
				let e = t.status;
				e && e >= 400 && e < 500 && e !== 408 ? (C.current = null, T(!1), u("Schedule changed or access was denied. Refresh before retrying.")) : (T(!0), u("Action not confirmed. Retry the same request."));
			}
		} finally {
			x.current = !1, S.current && e.current() && b(!1);
		}
	}
	return /* @__PURE__ */ (0, K.jsxs)("section", {
		className: "bu-schedule-list",
		"aria-label": "Scheduled updates and reminders",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ (0, K.jsx)("h3", { children: "Scheduled updates & reminders" }), /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Refresh schedules",
					disabled: y || w || s,
					onClick: () => f((e) => e + 1),
					children: /* @__PURE__ */ (0, K.jsx)(St, { size: 17 })
				})]
			}),
			s ? /* @__PURE__ */ (0, K.jsx)("p", {
				role: "status",
				children: "Loading signed schedules…"
			}) : r.length ? /* @__PURE__ */ (0, K.jsx)("ul", { children: r.map((n) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-schedule-row",
					children: [
						/* @__PURE__ */ (0, K.jsx)("span", { children: sr(n.kind) ? /* @__PURE__ */ (0, K.jsx)(H, { size: 18 }) : /* @__PURE__ */ (0, K.jsx)(ie, { size: 18 }) }),
						/* @__PURE__ */ (0, K.jsxs)("div", { children: [
							/* @__PURE__ */ (0, K.jsx)("strong", { children: n.kind === "reply" ? "Scheduled reply" : n.kind === "post" ? "Scheduled update" : "Update reminder" }),
							/* @__PURE__ */ (0, K.jsxs)("small", { children: [
								n.boardName,
								" · ",
								n.itemTitle
							] }),
							/* @__PURE__ */ (0, K.jsx)("time", { children: ar(n.dueAt) })
						] }),
						/* @__PURE__ */ (0, K.jsx)("span", {
							className: "bu-schedule-status",
							"data-status": n.status,
							children: n.status
						})
					]
				}),
				n.body && (n.richContent ? /* @__PURE__ */ (0, K.jsx)(Dn, {
					body: n.body,
					document: n.richContent.document,
					resolveImage: (t) => xn(n.attachments, t, e.preview ? (t) => e.preview(n, t) : void 0)
				}) : /* @__PURE__ */ (0, K.jsx)("p", { children: n.body })),
				!!n.attachments?.length && e.download && n.status !== "cancelled" && /* @__PURE__ */ (0, K.jsx)(jn, {
					files: n.attachments,
					onDownload: (t) => e.download(n, t)
				}),
				n.failure && /* @__PURE__ */ (0, K.jsx)("p", {
					role: "status",
					children: n.failure
				}),
				n.cleanupWarning && e.cleanup && /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					disabled: y || w,
					onClick: () => void e.cleanup(n).then((e) => {
						e ? i((e) => e.map((e) => e.id === n.id ? {
							...e,
							cleanupWarning: !1
						} : e)) : u("Private cleanup still pending.");
					}),
					children: "Retry attachment cleanup"
				}),
				n.status === "delivered" && t && (n.postedUpdateId || n.targetUpdateId) && /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => t(n.boardId, n.itemId, n.postedUpdateId || n.targetUpdateId),
					children: n.kind === "reply" ? "Open reply thread" : "Open update"
				}),
				(n.status === "pending" || n.status === "failed") && p?.id !== n.id && /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-schedule-actions",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y || w,
						onClick: () => ae(n),
						children: "Edit schedule"
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y || w,
						onClick: () => {
							ae(n), V("cancel", n);
						},
						children: "Cancel schedule"
					})]
				}),
				p?.id === n.id && /* @__PURE__ */ (0, K.jsxs)("form", {
					"aria-label": "Edit scheduled action",
					className: "bu-schedule-form",
					onSubmit: (e) => {
						e.preventDefault(), V("edit", n);
					},
					children: [
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ (0, K.jsx)("input", {
							type: "datetime-local",
							value: h,
							onChange: (e) => g(e.target.value),
							disabled: y || w,
							required: !0
						})] }),
						sr(n.kind) && /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
							E ? /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
								N && /* @__PURE__ */ (0, K.jsx)("p", {
									role: "status",
									children: "Loading formatting editor…"
								}),
								/* @__PURE__ */ (0, K.jsx)("div", { ref: B }),
								j && /* @__PURE__ */ (0, K.jsx)("p", {
									role: "alert",
									children: j
								})
							] }) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsxs)("label", { children: [n.kind === "reply" ? "Scheduled reply" : "Scheduled update", /* @__PURE__ */ (0, K.jsx)("textarea", {
								value: _,
								readOnly: y || w,
								onChange: (e) => v(e.target.value),
								maxLength: 5e3
							})] }), e.loadRichEditor && /* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								disabled: y || w,
								onClick: () => {
									A(_.trim() ? vn({
										type: "doc",
										content: _.split("\n").map((e) => ({
											type: "paragraph",
											...e ? { content: [{
												type: "text",
												text: e
											}] } : {}
										}))
									}) : null), O(!0);
								},
								children: n.kind === "reply" ? "Format scheduled reply" : "Format scheduled update"
							})] }),
							!!F.length && /* @__PURE__ */ (0, K.jsx)("ul", {
								className: "bu-attachment-list",
								"aria-label": "Existing scheduled attachments",
								children: F.map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [/* @__PURE__ */ (0, K.jsx)("span", { children: e.fileName }), /* @__PURE__ */ (0, K.jsx)("button", {
									type: "button",
									className: "bu-icon",
									"aria-label": "Remove " + e.fileName,
									disabled: y || w,
									onClick: () => {
										yn(k?.document).includes(e.id) ? u("Remove the inline image from the editor first.") : ee((t) => t.filter((t) => t.id !== e.id));
									},
									children: /* @__PURE__ */ (0, K.jsx)(Vt, { size: 16 })
								})] }, e.id))
							}),
							e.mediaEnabled && /* @__PURE__ */ (0, K.jsx)(An, {
								files: I,
								busy: y || w,
								onChoose: ne,
								onRemove: (e) => {
									yn(k?.document).includes(e) ? u("Remove the inline image from the editor first.") : L((t) => t.filter((t) => t.id !== e));
								}
							})
						] }),
						/* @__PURE__ */ (0, K.jsxs)("div", {
							className: "bu-schedule-actions",
							children: [/* @__PURE__ */ (0, K.jsxs)("button", {
								type: "button",
								className: "bu-secondary",
								disabled: y || w,
								onClick: () => m(null),
								children: [/* @__PURE__ */ (0, K.jsx)(Vt, { size: 16 }), " Close"]
							}), /* @__PURE__ */ (0, K.jsx)("button", {
								type: "submit",
								className: "bu-primary",
								disabled: y,
								children: y ? "Saving…" : w ? "Retry same action" : "Save schedule"
							})]
						})
					]
				})
			] }, n.id)) }) : /* @__PURE__ */ (0, K.jsx)("p", {
				className: "bu-view-only",
				children: "No scheduled updates or reminders."
			}),
			a && /* @__PURE__ */ (0, K.jsx)("button", {
				type: "button",
				className: "bu-secondary",
				disabled: y || w || s,
				onClick: () => void re(),
				children: "Load earlier schedules"
			}),
			l && /* @__PURE__ */ (0, K.jsx)("p", {
				className: "bu-feedback",
				role: "status",
				children: l
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateMentions.tsx
function dr({ people: e }) {
	return e?.length ? /* @__PURE__ */ (0, K.jsx)("div", {
		className: "bu-mention-labels",
		"aria-label": "Mentioned people",
		children: e.map((e) => /* @__PURE__ */ (0, K.jsxs)("span", { children: ["@", e.label] }, (e.kind ?? "person") + e.id))
	}) : null;
}
function fr({ people: e, onChange: t, find: n, disabled: r, trigger: i = 0 }) {
	let [a, o] = (0, D.useState)(!1), [s, c] = (0, D.useState)(""), [l, u] = (0, D.useState)([]), [d, f] = (0, D.useState)(!1), [p, m] = (0, D.useState)(!1), h = (0, D.useRef)(null), g = (0, D.useRef)(i), _ = (0, D.useRef)(0);
	return (0, D.useEffect)(() => {
		g.current !== i && !r && (g.current = i, o(!0), c(""));
	}, [i, r]), (0, D.useEffect)(() => {
		a && h.current?.focus();
	}, [a]), (0, D.useEffect)(() => {
		if (!a || r) return;
		let e = ++_.current;
		f(!0), m(!1);
		let t = setTimeout(() => void n(s).then((t) => {
			_.current === e && (u(t), f(!1));
		}).catch(() => {
			_.current === e && (m(!0), u([]), f(!1));
		}), 180);
		return () => {
			clearTimeout(t), _.current++;
		};
	}, [
		a,
		s,
		r,
		n
	]), /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-mentions",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				title: "Mention",
				"aria-expanded": a,
				disabled: r,
				onClick: () => {
					o((e) => !e), c("");
				},
				children: [/* @__PURE__ */ (0, K.jsx)(B, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, K.jsx)("span", {
					className: "bu-tool-label",
					children: "Mention"
				})]
			}),
			!!e.length && /* @__PURE__ */ (0, K.jsx)("div", {
				className: "bu-mention-labels",
				"aria-label": "Selected mentions",
				children: e.map((n) => /* @__PURE__ */ (0, K.jsxs)("span", { children: [
					"@",
					n.label,
					/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						"aria-label": "Remove mention " + n.label,
						disabled: r,
						onClick: () => t(e.filter((e) => e.id !== n.id || e.kind !== n.kind)),
						children: /* @__PURE__ */ (0, K.jsx)(Vt, {
							size: 14,
							"aria-hidden": "true"
						})
					})
				] }, (n.kind ?? "person") + n.id))
			}),
			a && !r && /* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-mention-picker",
				role: "group",
				"aria-label": "Mention people",
				children: [
					/* @__PURE__ */ (0, K.jsxs)("label", { children: [/* @__PURE__ */ (0, K.jsx)(Et, {
						size: 16,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, K.jsx)("input", {
						ref: h,
						type: "search",
						placeholder: "Search people",
						"aria-label": "Search people",
						value: s,
						maxLength: 100,
						onChange: (e) => c(e.target.value)
					})] }),
					d ? /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "Finding people…"
					}) : p ? /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "People could not be loaded. Close and retry."
					}) : l.length === 0 ? /* @__PURE__ */ (0, K.jsx)("p", { children: "No one matches this search." }) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("h4", {
						className: "bu-mention-heading",
						children: "People"
					}), /* @__PURE__ */ (0, K.jsx)("ul", { children: l.map((n) => /* @__PURE__ */ (0, K.jsx)("li", { children: /* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						disabled: e.some((e) => e.id === n.id && e.kind === n.kind) || e.length >= 50,
						onClick: () => {
							t([...e, n]), c(""), o(!1);
						},
						children: [
							"@",
							n.label,
							n.kind === "team" ? " (team)" : ""
						]
					}) }, (n.kind ?? "person") + n.id)) })] }),
					/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => o(!1),
						children: "Close mentions"
					})
				]
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateSocial.tsx
var pr = [
	{
		key: "like",
		label: "Like",
		icon: It
	},
	{
		key: "love",
		label: "Love",
		icon: Be
	},
	{
		key: "celebrate",
		label: "Celebrate",
		icon: ut
	},
	{
		key: "support",
		label: "Support",
		icon: Ie
	},
	{
		key: "insightful",
		label: "Insightful",
		icon: Je
	},
	{
		key: "eyes",
		label: "Eyes",
		icon: we
	}
], mr = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function hr({ row: e, download: t, preview: n, current: r }) {
	let [i, a] = (0, D.useState)(null), [o, s] = (0, D.useState)(""), [c, l] = (0, D.useState)(!1), u = (0, D.useRef)(null), d = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (d.current = !0, () => {
		d.current = !1, u.current && URL.revokeObjectURL(u.current);
	}), []);
	async function f(e) {
		if (n && !c && r()) {
			l(!0), s("");
			try {
				let t = await n(e);
				if (!d.current || !r()) return;
				u.current && URL.revokeObjectURL(u.current);
				let i = URL.createObjectURL(new Blob([t], { type: e.mimeType }));
				u.current = i, a({
					id: e.id,
					url: i
				});
			} catch {
				d.current && r() && s("Image could not be verified. Retry or download the file.");
			} finally {
				d.current && r() && l(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		e.richContent ? /* @__PURE__ */ (0, K.jsx)(Dn, {
			document: e.richContent.document,
			body: e.body,
			resolveImage: (t) => xn(e.attachments, t, n)
		}) : /* @__PURE__ */ (0, K.jsx)("p", { children: e.body }),
		/* @__PURE__ */ (0, K.jsx)(dr, { people: e.teams?.map((e) => ({
			...e,
			kind: "team"
		})) }),
		/* @__PURE__ */ (0, K.jsx)(dr, { people: e.mentions }),
		!!e.attachments?.length && /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
			/* @__PURE__ */ (0, K.jsx)(jn, {
				files: e.attachments,
				onDownload: t
			}),
			n && e.attachments.filter((t) => [
				"image/png",
				"image/jpeg",
				"image/webp",
				"image/gif"
			].includes(t.mimeType) && !yn(e.richContent?.document).some((e) => t.storagePath.endsWith("-" + e))).map((e) => /* @__PURE__ */ (0, K.jsx)("div", {
				className: "bu-reply-image",
				children: i?.id === e.id ? /* @__PURE__ */ (0, K.jsx)("img", {
					src: i.url,
					alt: e.fileName,
					onError: () => {
						s("This image could not be displayed."), a(null);
					}
				}) : /* @__PURE__ */ (0, K.jsxs)("button", {
					className: "bu-secondary",
					type: "button",
					disabled: c,
					onClick: () => void f(e),
					children: ["Preview ", e.fileName]
				})
			}, e.id)),
			o && /* @__PURE__ */ (0, K.jsx)("p", {
				role: "status",
				children: o
			})
		] })
	] });
}
function gr({ id: e, summary: t, callbacks: n, canPost: r, authorNames: i, actorId: a, current: o, onSummary: s, focusReply: c, loadRichEditor: l, downloadAttachment: u, scheduling: d, boardId: f, itemId: p }) {
	let [m, h] = (0, D.useState)(!!c), [g, _] = (0, D.useState)(!1), [v, y] = (0, D.useState)(null), [b, x] = (0, D.useState)([]), [S, C] = (0, D.useState)(0), [w, T] = (0, D.useState)(""), [E, O] = (0, D.useState)(""), [k, A] = (0, D.useState)(!1), [j, M] = (0, D.useState)(!1), [N, P] = (0, D.useState)(!1), [F, ee] = (0, D.useState)(!1), [I, L] = (0, D.useState)(!1), [R, z] = (0, D.useState)(!1), [B, te] = (0, D.useState)(null), [ne, re] = (0, D.useState)(""), [ie, ae] = (0, D.useState)(!1), [V, oe] = (0, D.useState)([]), [se, ce] = (0, D.useState)(void 0), [H, U] = (0, D.useState)(!1), le = (0, D.useRef)(V);
	le.current = V;
	let [ue, de] = (0, D.useState)(null), [fe, pe] = (0, D.useState)(""), W = (0, D.useRef)(null), me = (0, D.useRef)(null), he = (0, D.useRef)(void 0), ge = (0, D.useRef)(!1), _e = (0, D.useRef)(!1), ve = (0, D.useRef)(!1), ye = (0, D.useRef)(!1), be = (0, D.useRef)(null), xe = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (xe.current = !0, () => {
		xe.current = !1;
	}), []);
	let Se = () => xe.current && o(), Ce = v?.richRepliesEnabled === !0 && !!n.richReply, Te = j || F || I, De = (0, D.useRef)(Te);
	De.current = Te;
	let Oe = (R ? !!B && !ne && !ie : !!w.trim() && Array.from(w.trim()).length <= 5e3) || !ne && !ie && !w.trim() && V.length > 0;
	(0, D.useEffect)(() => {
		if (!m || !R || !r) return;
		let e = !0;
		return ae(!0), l().then((t) => {
			e && Se() && W.current && (me.current = t.mountBoardUpdateRichEditor(W.current, {
				initialDocument: he.current,
				disabled: Te,
				autoFocus: !0,
				replyMode: !0,
				onInsertImages: Ce ? (e) => ke(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => Sn(le.current, e),
				onMentionTrigger: n.mentionDirectory ? () => C((e) => e + 1) : void 0,
				onChange: (t, n) => {
					e && Se() && (te(t), re(n), (t || !n) && T(t?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					pe(""), de(() => e);
				}
			}), ae(!1));
		}).catch(() => {
			e && Se() && (ae(!1), z(!1), O("Formatting could not be loaded. Your text is retained."));
		}), () => {
			e = !1, me.current?.dispose(), me.current = null;
		};
	}, [
		m,
		R,
		r,
		l
	]), (0, D.useEffect)(() => me.current?.setDisabled(Te || !r), [Te, r]), (0, D.useEffect)(() => () => {
		ge.current && be.current && !_e.current && n.cleanupAttachments?.(be.current).catch(() => {});
	}, []);
	function ke(e) {
		if (!Ce || De.current || !n.selectAttachments) return [];
		try {
			let t = n.selectAttachments(e), r = [...le.current, ...t];
			if (r.length > 20) throw Error("Choose up to 20 files.");
			return le.current = r, oe(r), t;
		} catch (e) {
			return O(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	function Ae() {
		let e = w.split("\n").map((e) => ({
			type: "paragraph",
			...e ? { content: [{
				type: "text",
				text: e
			}] } : {}
		}));
		if (he.current = {
			type: "doc",
			content: e
		}, w.trim()) try {
			te(vn(he.current));
		} catch (e) {
			re(e instanceof Error ? e.message : "Invalid reply.");
		}
		z(!0);
	}
	async function je(t = !1) {
		if (!(ve.current || _e.current)) {
			ve.current = !0, A(!0), O("");
			try {
				let r = await n.loadThread(e, t ? v?.replies.at(-1) : void 0);
				if (!Se()) return;
				if (t && v) {
					let e = new Set(v.replies.map((e) => e.id));
					if (r.replies.some((t) => e.has(t.id))) throw Error("Overlapping reply page");
					y({
						...r,
						replies: [...v.replies, ...r.replies]
					});
				} else y(r);
				s(r.social, "reply");
			} catch {
				Se() && O("Replies could not be loaded. Try again.");
			} finally {
				ve.current = !1, Se() && A(!1);
			}
		}
	}
	async function Me(t) {
		if (r && o() && !ye.current) {
			ye.current = !0, P(!0), O("");
			try {
				let r = await n.react(e, t);
				Se() && (s(r, "reaction"), _(!1));
			} catch {
				Se() && O("Reaction not confirmed. Try the same selection again.");
			} finally {
				ye.current = !1, Se() && P(!1);
			}
		}
	}
	async function Ne(t) {
		if (t.preventDefault(), t.stopPropagation(), r && o() && !_e.current && !ve.current && !I && Oe) {
			_e.current = !0, M(!0), O(""), be.current ||= crypto.randomUUID();
			try {
				let t = b.filter((e) => e.kind !== "team").map((e) => e.id), r = b.filter((e) => e.kind === "team").map((e) => e.id), i;
				if (Ce && (R || V.length || r.length) ? (ge.current = V.length > 0, i = await n.richReply(e, be.current, w, R ? B : null, V, t, r, (e, t) => {
					Se() && ce({
						done: e,
						total: t
					});
				})) : i = await n.reply(e, be.current, w, t), !Se()) return;
				v && !v.hasMore ? y({
					...v,
					replies: [...v.replies.filter((e) => e.id !== i.reply.id), i.reply],
					social: i.social
				}) : y(null), s(i.social, "reply"), T(""), x([]), oe([]), te(null), z(!1), ce(void 0), de(null), be.current = null, ge.current = !1, ee(!1), O("Reply posted.");
			} catch {
				Se() && (ee(!0), O("Reply not confirmed. Retry the same reply; your draft is retained."));
			} finally {
				_e.current = !1, Se() && M(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-social",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-social-bar",
				children: [
					r && /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsxs)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": t.myReaction === "like" ? "Remove like" : "Like update",
						"aria-pressed": t.myReaction === "like",
						disabled: N,
						onClick: () => void Me(t.myReaction === "like" ? null : "like"),
						children: [
							/* @__PURE__ */ (0, K.jsx)(It, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Like",
							t.reactions.like ? " " + t.reactions.like : ""
						]
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": "Choose reaction",
						"aria-expanded": g,
						disabled: N,
						onClick: () => _((e) => !e),
						children: /* @__PURE__ */ (0, K.jsx)(Ee, {
							size: 18,
							"aria-hidden": "true"
						})
					})] }),
					/* @__PURE__ */ (0, K.jsxs)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-expanded": m,
						"aria-label": m ? "Hide replies" : "Show replies",
						disabled: I,
						onClick: () => {
							m && B && (he.current = B.document), h(!m), !m && !v && je();
						},
						children: [
							/* @__PURE__ */ (0, K.jsx)(nt, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Reply",
							t.replyCount > 0 && /* @__PURE__ */ (0, K.jsx)("span", {
								className: "bu-reply-count",
								children: t.replyCount
							})
						]
					}),
					/* @__PURE__ */ (0, K.jsxs)("span", {
						className: "bu-seen",
						title: t.seenByMe ? "You have seen this update" : "Read receipts from signed viewers",
						children: [
							/* @__PURE__ */ (0, K.jsx)(we, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Seen by ",
							t.seenCount
						]
					})
				]
			}),
			g && r && /* @__PURE__ */ (0, K.jsx)("div", {
				className: "bu-reaction-picker",
				role: "group",
				"aria-label": "Choose an update reaction",
				children: pr.map(({ key: e, label: n, icon: r }) => /* @__PURE__ */ (0, K.jsxs)("button", {
					className: "bu-secondary bu-social-action",
					type: "button",
					"aria-pressed": t.myReaction === e,
					disabled: N,
					onClick: () => void Me(t.myReaction === e ? null : e),
					children: [/* @__PURE__ */ (0, K.jsx)(r, {
						size: 18,
						"aria-hidden": "true"
					}), n]
				}, e))
			}),
			pr.some((e) => t.reactions[e.key]) && /* @__PURE__ */ (0, K.jsx)("div", {
				className: "bu-reaction-summary",
				"aria-label": "Update reactions",
				children: pr.filter((e) => t.reactions[e.key]).map(({ key: e, label: n, icon: r }) => /* @__PURE__ */ (0, K.jsxs)("span", {
					title: n,
					children: [/* @__PURE__ */ (0, K.jsx)(r, {
						size: 14,
						"aria-hidden": "true"
					}), t.reactions[e]]
				}, e))
			}),
			m && /* @__PURE__ */ (0, K.jsxs)("section", {
				"aria-label": "Update replies",
				className: "bu-thread",
				children: [
					c && !v?.replies.some((e) => e.id === c.id) && /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-mention-focus",
						children: [/* @__PURE__ */ (0, K.jsx)("strong", { children: "Mentioned reply" }), /* @__PURE__ */ (0, K.jsx)(hr, {
							row: c,
							download: u,
							preview: n.previewAttachment,
							current: o
						})]
					}),
					k && !v && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "Loading replies…"
					}),
					v && /* @__PURE__ */ (0, K.jsx)("ol", {
						className: "bu-reply-list",
						children: v.replies.map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [/* @__PURE__ */ (0, K.jsxs)("div", { children: [
							/* @__PURE__ */ (0, K.jsx)("span", {
								className: "bu-reply-avatar",
								"aria-hidden": "true",
								children: (i[e.authorId] || (e.authorId === a ? "You" : "Board member")).split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
							}),
							/* @__PURE__ */ (0, K.jsx)("strong", { children: i[e.authorId] || (e.authorId === a ? "You" : "Board member") }),
							/* @__PURE__ */ (0, K.jsx)("time", {
								dateTime: e.createdAt,
								children: mr.format(new Date(e.createdAt))
							})
						] }), /* @__PURE__ */ (0, K.jsx)(hr, {
							row: e,
							download: u,
							preview: n.previewAttachment,
							current: o
						})] }, e.id))
					}),
					v && !v.replies.length && /* @__PURE__ */ (0, K.jsx)("p", {
						className: "bu-view-only",
						children: "No replies yet."
					}),
					v?.hasMore && /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: k || j,
						onClick: () => void je(!0),
						children: "Load more replies"
					}),
					!v && !k && /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => void je(),
						children: "Load replies"
					}),
					r && /* @__PURE__ */ (0, K.jsxs)("form", {
						className: "bu-reply-composer",
						onSubmit: Ne,
						onPaste: (e) => {
							let t = Array.from(e.clipboardData.files);
							!e.defaultPrevented && !R && Ce && t.length && (e.preventDefault(), ke(t));
						},
						children: [
							R ? /* @__PURE__ */ (0, K.jsx)("div", {
								ref: W,
								className: "bu-reply-rich-host"
							}) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("label", {
								className: "bu-sr",
								htmlFor: "bu-reply-" + e,
								children: "Write a reply"
							}), /* @__PURE__ */ (0, K.jsx)("textarea", {
								id: "bu-reply-" + e,
								placeholder: "Write a reply…",
								value: w,
								readOnly: Te,
								maxLength: 1e4,
								onChange: (e) => {
									let t = e.target.value;
									n.mentionDirectory && /(^|\s)@$/.test(t) && !w.endsWith("@") ? (T(t.slice(0, -1)), C((e) => e + 1)) : T(t);
								}
							})] }),
							Ce && !R && /* @__PURE__ */ (0, K.jsxs)("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ (0, K.jsxs)("button", {
										className: "bu-secondary",
										type: "button",
										disabled: Te,
										onClick: Ae,
										children: [/* @__PURE__ */ (0, K.jsx)(G, { size: 16 }), " Format reply"]
									}),
									/* @__PURE__ */ (0, K.jsxs)("button", {
										className: "bu-secondary",
										type: "button",
										"aria-expanded": H,
										disabled: Te,
										onClick: () => U((e) => !e),
										children: [/* @__PURE__ */ (0, K.jsx)(Ee, { size: 16 }), " Emoji"]
									}),
									H && /* @__PURE__ */ (0, K.jsx)("div", {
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
										].map((e) => /* @__PURE__ */ (0, K.jsx)("button", {
											className: "bu-secondary",
											type: "button",
											disabled: Te,
											onClick: () => {
												T((t) => t + e), U(!1);
											},
											children: e
										}, e))
									})
								]
							}),
							ue && /* @__PURE__ */ (0, K.jsxs)("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ (0, K.jsx)("input", {
										"aria-label": "Reply link URL",
										value: fe,
										onChange: (e) => pe(e.target.value),
										disabled: Te
									}),
									/* @__PURE__ */ (0, K.jsx)("button", {
										className: "bu-secondary",
										type: "button",
										disabled: Te,
										onClick: () => {
											ue(fe) ? de(null) : O("Enter a valid link.");
										},
										children: "Add link"
									}),
									/* @__PURE__ */ (0, K.jsx)("button", {
										className: "bu-secondary",
										type: "button",
										onClick: () => de(null),
										children: "Cancel link"
									})
								]
							}),
							Ce && /* @__PURE__ */ (0, K.jsx)(An, {
								files: V,
								busy: Te,
								progress: se,
								onChoose: ke,
								onRemove: (e) => {
									yn(B?.document).includes(e) ? O("Remove the inline image in the editor before removing the file.") : oe((t) => t.filter((t) => t.id !== e));
								}
							}),
							ne && /* @__PURE__ */ (0, K.jsx)("p", {
								role: "status",
								children: ne
							}),
							n.mentionDirectory && /* @__PURE__ */ (0, K.jsx)(fr, {
								people: b,
								onChange: x,
								find: Ce && n.teamDirectory ? n.teamDirectory : n.mentionDirectory,
								disabled: Te,
								trigger: S
							}),
							v?.scheduledRepliesEnabled && d && f && p && /* @__PURE__ */ (0, K.jsx)(lr, {
								kind: "reply",
								callbacks: d,
								disabled: j || F || k || !Oe && !I,
								onLock: L,
								build: (t, n) => {
									if (!Oe) throw Error("Enter a valid reply or attach a file.");
									return {
										id: t,
										dueAt: n,
										boardId: f,
										itemId: p,
										kind: "reply",
										targetUpdateId: e,
										body: R && B ? B.plainText : w.trim() || "Attached files (" + V.length + ")",
										richContent: R && B ? {
											version: 1,
											document: B.document
										} : null,
										recipients: b.filter((e) => e.kind !== "team").map((e) => e.id),
										teamIds: b.filter((e) => e.kind === "team").map((e) => e.id),
										selectedFiles: [...V]
									};
								},
								onReceipt: () => {
									ge.current && be.current && n.cleanupAttachments?.(be.current).catch(() => {}), T(""), x([]), oe([]), le.current = [], te(null), z(!1), re(""), ce(void 0), de(null), be.current = null, ge.current = !1, ee(!1), O("");
								}
							}),
							/* @__PURE__ */ (0, K.jsxs)("button", {
								className: "bu-primary",
								type: "submit",
								disabled: j || I || k || !Oe,
								children: [/* @__PURE__ */ (0, K.jsx)(Ot, {
									size: 15,
									"aria-hidden": "true"
								}), j ? "Posting…" : F ? "Retry same reply" : "Reply"]
							})
						]
					})
				]
			}),
			E && /* @__PURE__ */ (0, K.jsx)("p", {
				className: "bu-feedback",
				role: "status",
				children: E
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateManagement.tsx
function _r({ entry: e, callbacks: t, current: n, canEdit: r, locked: i, loadRichEditor: a, resolveImage: o, onReceipt: s, children: c }) {
	let l = e.management, [u, d] = (0, D.useState)(!1), [f, p] = (0, D.useState)(null), [m, h] = (0, D.useState)(e.body), [g, _] = (0, D.useState)(null), [v, y] = (0, D.useState)(!1), [b, x] = (0, D.useState)(""), [S, C] = (0, D.useState)(!1), [w, T] = (0, D.useState)(""), [E, O] = (0, D.useState)(""), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(""), N = (0, D.useRef)(null), P = (0, D.useRef)(null), F = (0, D.useRef)(null), ee = (0, D.useRef)(null), I = (0, D.useRef)(!1), L = (0, D.useRef)(!0), R = (0, D.useRef)(e), z = () => L.current && n();
	(0, D.useEffect)(() => (L.current = !0, () => {
		L.current = !1;
	}), []), (0, D.useEffect)(() => {
		if (!u) return;
		let e = (e) => {
			N.current?.contains(e.target) || d(!1);
		};
		return document.addEventListener("pointerdown", e), () => document.removeEventListener("pointerdown", e);
	}, [u]), (0, D.useEffect)(() => {
		if (f !== "edit" || !R.current.richContent) return;
		let e = !0;
		return y(!0), a().then((t) => {
			e && z() && ee.current && (F.current = t.mountBoardUpdateRichEditor(ee.current, {
				initialDocument: R.current.richContent.document,
				disabled: I.current,
				resolveInlineImage: o,
				onChange: (t, n) => {
					e && z() && (_(t), x(n));
				},
				onRequestLink: (e) => {
					A(() => e), M("");
				}
			}), y(!1));
		}).catch(() => {
			e && z() && (x("The formatting editor could not load. Your original update is unchanged."), y(!1));
		}), () => {
			e = !1, F.current?.dispose(), F.current = null;
		};
	}, [f, a]), (0, D.useEffect)(() => F.current?.setDisabled(S || i || !r), [
		S,
		i,
		r
	]);
	function B() {
		R.current = e, h(e.body), x(""), A(null), _(e.richContent ? vn(e.richContent.document) : null), d(!1), p("edit"), T("");
	}
	function te() {
		I.current || (p(null), A(null), T(""), P.current?.focus());
	}
	async function ne(a, o = {}) {
		if (!(I.current || i || !n() || a !== "bookmark" && !r)) {
			I.current = !0, C(!0), d(!1), T("");
			try {
				let n = await t.manage(a === "edit" ? R.current : e, a, o);
				if (!z()) return;
				p(null), A(null), T(a === "edit" ? "Update saved." : a === "delete" ? "Update deleted." : a === "pin" ? o.desired ? "Update pinned." : "Update unpinned." : o.desired ? "Update bookmarked." : "Bookmark removed."), s(n, a);
			} catch (e) {
				z() && T(e?.code === "40001" ? "This update changed. Your draft is retained; reopen the item to review the latest version." : "Change not confirmed. Retry the same action; your draft is retained.");
			} finally {
				I.current = !1, z() && C(!1);
			}
		}
	}
	async function re() {
		let n = t.link(e.id);
		d(!1), O(""), T("");
		try {
			await navigator.clipboard.writeText(n), z() && T("Update link copied.");
		} catch {
			z() && (O(n), T("Select and copy the link below."));
		}
	}
	let ie = R.current.richContent ? g?.plainText ?? "" : m.trim(), ae = !!ie && Array.from(ie).length <= 5e3 && !b && !v;
	return /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		/* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-management",
			ref: N,
			onKeyDown: (e) => {
				e.key === "Escape" && (u || f) && !S && (e.stopPropagation(), e.preventDefault(), u ? (d(!1), P.current?.focus()) : te());
			},
			children: [
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-management-meta",
					children: [l.pinned && /* @__PURE__ */ (0, K.jsxs)("span", {
						title: "Pinned update",
						children: [/* @__PURE__ */ (0, K.jsx)(vt, {
							size: 15,
							"aria-hidden": "true"
						}), " Pinned"]
					}), l.bookmarked && /* @__PURE__ */ (0, K.jsx)("span", {
						title: "Bookmarked by you",
						children: /* @__PURE__ */ (0, K.jsx)(V, {
							size: 15,
							"aria-hidden": "true"
						})
					})]
				}),
				/* @__PURE__ */ (0, K.jsx)("button", {
					ref: P,
					type: "button",
					className: "bu-icon bu-management-trigger",
					"aria-label": "Update actions",
					"aria-expanded": u,
					disabled: S || i,
					onClick: () => d((e) => !e),
					children: /* @__PURE__ */ (0, K.jsx)(be, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				u && /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-management-menu",
					role: "group",
					"aria-label": "Update actions",
					children: [
						l.canEdit && r && /* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							onClick: B,
							children: [/* @__PURE__ */ (0, K.jsx)(mt, {
								size: 16,
								"aria-hidden": "true"
							}), " Edit update"]
						}),
						l.canPin && r && /* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							onClick: () => void ne("pin", { desired: !l.pinned }),
							children: [l.pinned ? /* @__PURE__ */ (0, K.jsx)(gt, {
								size: 16,
								"aria-hidden": "true"
							}) : /* @__PURE__ */ (0, K.jsx)(vt, {
								size: 16,
								"aria-hidden": "true"
							}), l.pinned ? "Unpin update" : "Pin update"]
						}),
						/* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							onClick: () => void ne("bookmark", { desired: !l.bookmarked }),
							children: [/* @__PURE__ */ (0, K.jsx)(V, {
								size: 16,
								"aria-hidden": "true"
							}), l.bookmarked ? "Remove bookmark" : "Bookmark update"]
						}),
						/* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							onClick: () => void re(),
							children: [/* @__PURE__ */ (0, K.jsx)(Xe, {
								size: 16,
								"aria-hidden": "true"
							}), " Copy update link"]
						}),
						l.canDelete && r && /* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							className: "bu-management-danger",
							onClick: () => {
								d(!1), T(""), p("delete");
							},
							children: [/* @__PURE__ */ (0, K.jsx)(Rt, {
								size: 16,
								"aria-hidden": "true"
							}), " Delete update"]
						})
					]
				})
			]
		}),
		f === "edit" ? /* @__PURE__ */ (0, K.jsxs)("form", {
			className: "bu-edit-form",
			"aria-label": "Edit update",
			onSubmit: (e) => {
				e.preventDefault(), e.stopPropagation(), ae && ne("edit", {
					body: ie,
					draft: R.current.richContent ? g : null
				});
			},
			children: [
				R.current.richContent ? /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
					v && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "Loading formatting editor…"
					}),
					/* @__PURE__ */ (0, K.jsx)("div", { ref: ee }),
					b && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "alert",
						children: b
					}),
					k && /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-rich-link",
						children: [
							/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Link address ", /* @__PURE__ */ (0, K.jsx)("input", {
								type: "url",
								value: j,
								onChange: (e) => M(e.target.value)
							})] }),
							/* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => {
									k(j.trim()) ? A(null) : T("Enter a valid link.");
								},
								children: "Apply link"
							}),
							/* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => A(null),
								children: "Cancel link"
							})
						]
					})
				] }) : /* @__PURE__ */ (0, K.jsx)("textarea", {
					"aria-label": "Edit update text",
					value: m,
					onChange: (e) => h(e.target.value),
					readOnly: S || i,
					maxLength: 1e4,
					autoFocus: !0
				}),
				/* @__PURE__ */ (0, K.jsx)("p", {
					className: "bu-view-only",
					children: "Existing mentions, attachments and replies are preserved."
				}),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: S,
						onClick: te,
						children: "Cancel"
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						type: "submit",
						className: "bu-primary",
						disabled: !ae || S || i || !r,
						children: S ? "Saving…" : "Save update"
					})]
				})
			]
		}) : c,
		f === "delete" && /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-delete-confirm",
			role: "group",
			"aria-label": "Confirm delete update",
			children: [
				/* @__PURE__ */ (0, K.jsx)("strong", { children: "Delete this update and its replies?" }),
				/* @__PURE__ */ (0, K.jsx)("p", { children: "Attached files remain on the Board item. This removes the discussion from Updates." }),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: S,
						onClick: te,
						children: "Cancel"
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary bu-management-danger",
						disabled: S || i || !r,
						onClick: () => void ne("delete"),
						children: S ? "Deleting…" : "Delete permanently"
					})]
				})
			]
		}),
		E && /* @__PURE__ */ (0, K.jsx)("input", {
			className: "bu-copy-link",
			"aria-label": "Update link",
			readOnly: !0,
			value: E,
			onFocus: (e) => e.target.select()
		}),
		w && /* @__PURE__ */ (0, K.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: w
		})
	] });
}
// frontend/board/collaboration/ui/BoardFileCommentComposer.tsx
function vr({ label: e, submitLabel: t, initialBody: n = "", initialDocument: r, locked: i, tools: a, allowFiles: o = !0, allowMentions: s = !0, submit: c, cancel: l, focusRef: u, children: d }) {
	let [f, p] = (0, D.useState)(n), [m, h] = (0, D.useState)(!!r && !!a), [g, _] = (0, D.useState)(null), [v, y] = (0, D.useState)(""), [b, x] = (0, D.useState)(!1), [S, C] = (0, D.useState)([]), [w, T] = (0, D.useState)([]), [E, O] = (0, D.useState)(0), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(""), N = (0, D.useRef)(null), P = (0, D.useRef)(null), F = (0, D.useRef)(r), ee = (0, D.useRef)(i);
	ee.current = i;
	let I = (0, D.useRef)(a);
	I.current = a, (0, D.useEffect)(() => {
		if (!m || !I.current) return;
		let e = !0;
		return x(!0), I.current.prepareRichStyle(), I.current.loadRichEditor().then((n) => {
			e && N.current && (P.current = n.mountBoardUpdateRichEditor(N.current, {
				initialDocument: F.current,
				disabled: ee.current,
				autoFocus: !0,
				replyMode: t === "Reply",
				onChange: (t, n) => {
					e && (_(t), y(n), t ? p(t.plainText) : n || p(""));
				},
				onMentionTrigger: s ? () => O((e) => e + 1) : void 0,
				onRequestLink: (e) => {
					M(""), A(() => e);
				}
			}), x(!1));
		}).catch(() => {
			e && (x(!1), h(!1), y("Formatting could not load. Your text is retained."));
		}), () => {
			e = !1;
			let t = P.current;
			P.current = null, queueMicrotask(() => t?.dispose());
		};
	}, [
		m,
		s,
		t
	]), (0, D.useEffect)(() => P.current?.setDisabled(i), [i]);
	let L = (e) => {
		if (a && !i) try {
			let t = [...S, ...a.selectAttachments(e)];
			if (t.length > 20) throw Error("Choose up to 20 files.");
			C(t), y("");
		} catch (e) {
			y(e instanceof Error ? e.message : "Files could not be selected.");
		}
	}, R = () => {
		F.current = {
			type: "doc",
			content: f.split("\n").map((e) => ({
				type: "paragraph",
				...e ? { content: [{
					type: "text",
					text: e
				}] } : {}
			}))
		}, y(""), h(!0);
	}, z = !b && (m ? !!g && !v : !!f.trim() || S.length > 0);
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-file-comment-composer",
		children: [
			m ? /* @__PURE__ */ (0, K.jsx)("div", { ref: N }) : /* @__PURE__ */ (0, K.jsx)("textarea", {
				ref: u,
				"aria-label": e,
				placeholder: e + "…",
				value: f,
				maxLength: 5e3,
				disabled: i,
				onChange: (e) => p(e.target.value)
			}),
			b && /* @__PURE__ */ (0, K.jsx)("p", {
				role: "status",
				children: "Loading formatting…"
			}),
			v && /* @__PURE__ */ (0, K.jsx)("p", {
				role: "alert",
				children: v
			}),
			k && /* @__PURE__ */ (0, K.jsxs)("div", { children: [
				/* @__PURE__ */ (0, K.jsx)("input", {
					"aria-label": "Link URL",
					value: j,
					onChange: (e) => M(e.target.value),
					disabled: i
				}),
				/* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					disabled: i,
					onClick: () => {
						k(j) ? A(null) : y("Enter a valid link.");
					},
					children: "Apply link"
				}),
				/* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					onClick: () => A(null),
					children: "Cancel link"
				})
			] }),
			a && s && /* @__PURE__ */ (0, K.jsx)(fr, {
				people: w,
				onChange: T,
				find: a.findMentions,
				disabled: i,
				trigger: E
			}),
			a && o && /* @__PURE__ */ (0, K.jsx)(An, {
				files: S,
				busy: i,
				onChoose: L,
				onRemove: (e) => C((t) => t.filter((t) => t.id !== e)),
				inputLabel: "Choose file comment attachments",
				buttonLabel: "Add file"
			}),
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-file-comment-compose-actions",
				children: [
					a && !m && /* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						className: "bu-secondary",
						"aria-label": "Format file comment",
						disabled: i,
						onClick: R,
						children: [/* @__PURE__ */ (0, K.jsx)(G, { size: 16 }), " Format"]
					}),
					!m && /* @__PURE__ */ (0, K.jsx)(Nn, {
						label: t === "Reply" ? "Reply emojis" : "Update emojis",
						disabled: i,
						choose: (e) => p((t) => t + e)
					}),
					/* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-primary",
						disabled: i || !z,
						onClick: () => c({
							body: m && g ? g.plainText : f.trim(),
							...a ? {
								richContent: m && g ? {
									version: 1,
									document: g.document
								} : null,
								mentions: w.map((e) => e.id),
								selected: S
							} : {}
						}),
						children: t
					}),
					l && /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: i,
						onClick: l,
						children: "Cancel"
					}),
					d
				]
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardFileComments.tsx
var yr = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), br = /* @__PURE__ */ new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
]), xr = /* @__PURE__ */ new Set(["video/mp4", "video/webm"]), Sr = (e) => {
	let t = Math.floor(e / 1e3);
	return Math.floor(t / 60).toString().padStart(2, "0") + ":" + (t % 60).toString().padStart(2, "0");
};
function Cr({ file: e, url: t, text: n, current: r, close: i, callbacks: a, canEdit: o, focusId: s }) {
	let [c, l] = (0, D.useState)(""), [u, d] = (0, D.useState)(0), [f, p] = (0, D.useState)(0), [m, h] = (0, D.useState)(!1), [g, _] = (0, D.useState)(null), [v, y] = (0, D.useState)(!0), [b, x] = (0, D.useState)(""), [S, C] = (0, D.useState)(!1), [w, T] = (0, D.useState)(null), [E, O] = (0, D.useState)(0), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(!1), [N, P] = (0, D.useState)(!0), [F, ee] = (0, D.useState)(null), [I, L] = (0, D.useState)(null), [R, z] = (0, D.useState)(null), [B, te] = (0, D.useState)(null), ne = (0, D.useRef)(null), re = (0, D.useRef)(null), ie = (0, D.useRef)(null), ae = (0, D.useRef)(null), V = (0, D.useRef)(null), oe = (0, D.useRef)(!0), se = (0, D.useRef)(!1), ce = (0, D.useRef)(!1), H = (0, D.useRef)(r);
	H.current = r;
	let U = (0, D.useRef)(a);
	U.current = a;
	let le = () => oe.current && H.current(), ue = o && g?.canComment === !0 && !v && !S && !w, fe = v || S || !!w, pe = g?.richEnabled ? a.tools : void 0, W = br.has(e.mimeType) && !!t, he = xr.has(e.mimeType) && !!t, ge = he && g?.videoAnnotations === !0 && u > 0, _e = (g?.comments ?? []).filter((e) => e.parentId === null).slice().reverse(), ve = !!g;
	async function ye() {
		y(!0), x("");
		try {
			let t = await U.current.load(e.id);
			le() && _(t);
		} catch {
			le() && x("File comments could not be loaded. Retry.");
		} finally {
			le() && y(!1);
		}
	}
	(0, D.useEffect)(() => {
		oe.current = !0;
		let e = document.activeElement;
		return re.current?.focus(), ye(), () => {
			oe.current = !1, e?.isConnected && e.focus();
		};
	}, [e.id]);
	function be(e) {
		let t = ae.current;
		t && u && (t.pause(), t.currentTime = Math.min(u, Math.max(0, e)) / 1e3, p(Math.min(u, Math.max(0, e))));
	}
	function xe(e) {
		ee(e);
		let t = g?.comments.find((t) => t.id === e);
		t?.timestampMs !== void 0 && be(t.timestampMs), document.getElementById("bu-file-comment-" + e)?.scrollIntoView({ block: "nearest" });
	}
	(0, D.useEffect)(() => {
		s && g?.comments.some((e) => e.id === s && e.parentId === null) && xe(s);
	}, [
		s,
		g,
		u
	]);
	async function Ce(e) {
		if (e.updateId && a.link) try {
			await navigator.clipboard.writeText(a.link(e.updateId)), l(e.id);
		} catch {
			x("Could not copy the comment link.");
		}
	}
	async function Te(t) {
		if (!se.current && le()) {
			se.current = !0, C(!0), x("");
			try {
				let n = await U.current.mutate(e.id, t.request, t.type, t.data, t.rich, t.selected);
				if (!le()) return;
				_(n), T(null), t.done?.(), t.rich && (ce.current = !0);
			} catch {
				le() && (T(t), x("The signed change was not confirmed. Retry the same request; your draft is retained."));
			} finally {
				se.current = !1, le() && C(!1);
			}
		}
	}
	function Ee(e, t, n, r) {
		ue && Te({
			type: e,
			data: t,
			request: crypto.randomUUID(),
			rich: g?.richEnabled === !0,
			selected: r,
			done: n
		});
	}
	function De(e) {
		if (!ue || !j) return;
		let t = W ? ie.current : ae.current;
		if (!t) return;
		let n = t.getBoundingClientRect();
		if (!n.width || !n.height) return;
		let r = (e.clientX - n.left) / n.width, i = (e.clientY - n.top) / n.height;
		r < 0 || r > 1 || i < 0 || i > 1 || (he ? (ae.current?.pause(), A({
			x: r,
			y: i,
			timestampMs: Math.round((ae.current?.currentTime ?? 0) * 1e3)
		})) : A({
			x: r,
			y: i
		}), V.current?.focus());
	}
	function Oe() {
		ue && (W || ge) && (M((e) => !e), j ? A(null) : (he && ae.current?.pause(), A({
			x: .5,
			y: .5,
			...he ? { timestampMs: Math.round((ae.current?.currentTime ?? 0) * 1e3) } : {}
		}), P(!0), V.current?.focus()));
	}
	function ke() {
		S || (w?.selected?.length && U.current.cleanup && U.current.cleanup(w.request).catch(() => {}), ce.current && U.current.onChanged?.(), i());
	}
	function Ae(e) {
		if (e.key === "Escape") {
			e.preventDefault(), e.stopPropagation(), S || ke();
			return;
		}
		if (e.key !== "Tab") return;
		let t = [...ne.current?.querySelectorAll("button:not([disabled]),textarea:not([disabled]),[contenteditable=\"true\"],input:not([disabled]),[tabindex=\"0\"]") ?? []].filter((e) => e.getClientRects().length);
		t.length && (e.shiftKey ? document.activeElement === t[0] : document.activeElement === t.at(-1)) && (e.preventDefault(), e.stopPropagation(), (e.shiftKey ? t.at(-1) : t[0])?.focus());
	}
	function je(e) {
		let { selected: t, ...n } = e;
		Ee("post", {
			...n,
			x: k?.x ?? null,
			y: k?.y ?? null,
			...k?.timestampMs === void 0 ? {} : { timestampMs: k.timestampMs }
		}, () => {
			O((e) => e + 1), A(null), M(!1);
		}, t);
	}
	function Me(e) {
		if (!I) return;
		let { selected: t, ...n } = e;
		Ee("reply", {
			id: I,
			...n
		}, () => L(null), t);
	}
	function Ne(e) {
		if (!R) return;
		let { selected: t, ...n } = e;
		Ee("edit", {
			id: R.id,
			revision: R.revision,
			...R.updatedAt ? { updatedAt: R.updatedAt } : {},
			...n
		}, () => z(null), t);
	}
	let Pe = (e, t) => /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-file-comment-actions",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ue,
				"aria-pressed": e.liked,
				onClick: () => Ee("like", {
					id: e.id,
					desired: !e.liked
				}),
				children: [
					/* @__PURE__ */ (0, K.jsx)(It, { size: 16 }),
					" ",
					e.likes || "Like"
				]
			}),
			/* @__PURE__ */ (0, K.jsxs)("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ue,
				onClick: () => {
					L(t.id);
				},
				children: [/* @__PURE__ */ (0, K.jsx)(wt, { size: 16 }), " Reply"]
			}),
			e.parentId === null && /* @__PURE__ */ (0, K.jsxs)("button", {
				className: "bu-secondary",
				type: "button",
				disabled: !ue,
				"aria-pressed": e.resolved,
				onClick: () => Ee("resolve", {
					id: e.id,
					desired: !e.resolved
				}),
				children: [
					/* @__PURE__ */ (0, K.jsx)(de, { size: 16 }),
					" ",
					e.resolved ? "Resolved" : "Resolve"
				]
			}),
			e.parentId === null && e.updateId && a.link && /* @__PURE__ */ (0, K.jsx)("button", {
				type: "button",
				className: "bu-icon",
				"aria-label": "Copy link to comment",
				onClick: () => void Ce(e),
				children: /* @__PURE__ */ (0, K.jsx)(Xe, { size: 16 })
			}),
			c === e.id && /* @__PURE__ */ (0, K.jsx)("span", {
				role: "status",
				children: "Link copied."
			}),
			e.authorId === g?.actorId && /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("button", {
				className: "bu-icon",
				"aria-label": "Edit comment",
				type: "button",
				disabled: !ue,
				onClick: () => {
					z(e);
				},
				children: /* @__PURE__ */ (0, K.jsx)(mt, { size: 16 })
			}), /* @__PURE__ */ (0, K.jsx)("button", {
				className: "bu-icon",
				"aria-label": "Delete comment",
				type: "button",
				disabled: !ue,
				onClick: () => te(e),
				children: /* @__PURE__ */ (0, K.jsx)(Rt, { size: 16 })
			})] })
		]
	}), Fe = (e, t) => /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-file-comment-content",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("header", { children: [/* @__PURE__ */ (0, K.jsx)("strong", { children: e.authorName }), /* @__PURE__ */ (0, K.jsx)("time", {
				dateTime: e.createdAt,
				children: yr.format(new Date(e.createdAt))
			})] }),
			e.pin !== null && /* @__PURE__ */ (0, K.jsx)("button", {
				className: "bu-file-comment-number",
				type: "button",
				onClick: () => {
					P(!0), xe(e.id);
				},
				"aria-label": "Select annotation " + e.pin,
				children: e.pin
			}),
			e.timestampMs !== void 0 && /* @__PURE__ */ (0, K.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-file-time",
				onClick: () => {
					P(!0), xe(e.id);
				},
				"aria-label": "Seek to " + Sr(e.timestampMs),
				children: [
					/* @__PURE__ */ (0, K.jsx)(me, { size: 14 }),
					" ",
					Sr(e.timestampMs)
				]
			}),
			R?.id === e.id ? /* @__PURE__ */ (0, K.jsx)(vr, {
				label: "Edit file comment",
				submitLabel: "Update",
				initialBody: e.body,
				initialDocument: e.richContent?.document,
				locked: fe,
				tools: e.updateId ? pe : void 0,
				allowFiles: !1,
				allowMentions: !1,
				submit: Ne,
				cancel: () => z(null)
			}) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
				e.richContent ? /* @__PURE__ */ (0, K.jsx)(Dn, {
					document: e.richContent.document,
					body: e.body
				}) : /* @__PURE__ */ (0, K.jsx)("p", { children: e.body }),
				/* @__PURE__ */ (0, K.jsx)(dr, { people: e.mentions }),
				a.download && e.attachments?.length ? /* @__PURE__ */ (0, K.jsx)(jn, {
					files: e.attachments,
					onDownload: a.download
				}) : null
			] }),
			Pe(e, t)
		]
	}, e.id);
	return /* @__PURE__ */ (0, K.jsxs)("section", {
		ref: ne,
		className: "bu-file-annotation-modal",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "File preview",
		onKeyDown: Ae,
		children: [/* @__PURE__ */ (0, K.jsxs)("header", {
			className: "bu-file-annotation-header",
			children: [/* @__PURE__ */ (0, K.jsx)("strong", { children: e.fileName }), /* @__PURE__ */ (0, K.jsx)("button", {
				ref: re,
				className: "bu-icon",
				type: "button",
				"aria-label": "Close preview",
				disabled: S,
				onClick: ke,
				children: /* @__PURE__ */ (0, K.jsx)(Vt, { size: 20 })
			})]
		}), /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-file-annotation-layout",
			children: [/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-file-annotation-viewer",
				children: [
					n === void 0 ? e.mimeType === "application/pdf" ? /* @__PURE__ */ (0, K.jsx)("iframe", {
						src: t,
						title: e.fileName,
						sandbox: ""
					}) : /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-file-annotation-image" + (he ? " bu-file-annotation-video" : "") + (j ? " bu-file-annotating" : ""),
						onClick: De,
						children: [
							he ? /* @__PURE__ */ (0, K.jsx)("video", {
								ref: ae,
								src: t,
								playsInline: !0,
								preload: "metadata",
								"aria-label": "Video preview",
								onLoadedMetadata: (e) => {
									let t = e.currentTarget.duration;
									Number.isFinite(t) && t > 0 && d(Math.round(t * 1e3));
								},
								onTimeUpdate: (e) => p(Math.round(e.currentTarget.currentTime * 1e3)),
								onPlay: () => h(!0),
								onPause: () => h(!1),
								onEnded: () => h(!1),
								onError: () => x("This video cannot be played. Download the original file.")
							}) : /* @__PURE__ */ (0, K.jsx)("img", {
								ref: ie,
								src: t,
								alt: e.fileName
							}),
							N && _e.filter((e) => e.pin !== null && (!he || e.timestampMs !== void 0 && Math.abs(e.timestampMs - f) < 500)).map((e) => /* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								"aria-label": "Annotation " + e.pin,
								"aria-pressed": F === e.id,
								className: "bu-file-pin" + (e.resolved ? " is-resolved" : ""),
								style: {
									left: (e.x ?? 0) * 100 + "%",
									top: (e.y ?? 0) * 100 + "%"
								},
								onClick: (t) => {
									t.stopPropagation(), xe(e.id);
								},
								children: e.pin
							}, e.id)),
							k && N && (!he || Math.abs((k.timestampMs ?? 0) - f) < 500) && /* @__PURE__ */ (0, K.jsx)("span", {
								className: "bu-file-pin bu-file-pending-pin",
								style: {
									left: k.x * 100 + "%",
									top: k.y * 100 + "%"
								},
								"aria-label": "Draft annotation point",
								children: "+"
							})
						]
					}) : /* @__PURE__ */ (0, K.jsx)("pre", { children: n }),
					he && /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-video-controls",
						"aria-label": "Video controls",
						children: [/* @__PURE__ */ (0, K.jsxs)("div", { children: [
							/* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-icon",
								type: "button",
								disabled: !u,
								"aria-label": m ? "Pause video" : "Play video",
								onClick: () => {
									let e = ae.current;
									e && (m ? e.pause() : e.play().catch(() => x("Video playback unavailable.")));
								},
								children: m ? /* @__PURE__ */ (0, K.jsx)(ft, { size: 18 }) : /* @__PURE__ */ (0, K.jsx)(bt, { size: 18 })
							}),
							/* @__PURE__ */ (0, K.jsxs)("span", { children: [
								Sr(f),
								" / ",
								Sr(u)
							] }),
							/* @__PURE__ */ (0, K.jsx)("input", {
								"aria-label": "Seek video",
								type: "range",
								min: 0,
								max: u || 1,
								step: 1,
								value: Math.min(f, u),
								disabled: !u,
								onChange: (e) => be(Number(e.target.value))
							})
						] }), u > 0 && N && _e.some((e) => e.timestampMs !== void 0) && /* @__PURE__ */ (0, K.jsx)("div", {
							className: "bu-video-markers",
							"aria-label": "Video annotation timeline",
							children: _e.filter((e) => e.timestampMs !== void 0).map((e) => /* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								className: "bu-video-marker",
								style: { left: Math.min(100, (e.timestampMs ?? 0) / u * 100) + "%" },
								"aria-label": "Annotation " + e.pin + " at " + Sr(e.timestampMs ?? 0),
								title: Sr(e.timestampMs ?? 0),
								onClick: () => xe(e.id),
								children: e.pin
							}, e.id))
						})]
					}),
					(W || ge) && /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-file-annotation-toolbar",
						children: [/* @__PURE__ */ (0, K.jsxs)("button", {
							className: "bu-secondary",
							type: "button",
							disabled: !ue,
							"aria-pressed": j,
							onClick: Oe,
							children: [/* @__PURE__ */ (0, K.jsx)(et, { size: 18 }), " Comment"]
						}), /* @__PURE__ */ (0, K.jsx)("button", {
							className: "bu-icon",
							type: "button",
							"aria-label": N ? "Hide annotations" : "Show annotations",
							"aria-pressed": N,
							onClick: () => P((e) => !e),
							children: N ? /* @__PURE__ */ (0, K.jsx)(Se, { size: 18 }) : /* @__PURE__ */ (0, K.jsx)(we, { size: 18 })
						})]
					})
				]
			}), /* @__PURE__ */ (0, K.jsxs)("aside", {
				className: "bu-file-comment-sidebar",
				"aria-label": "File comments",
				children: [
					/* @__PURE__ */ (0, K.jsxs)("header", { children: [/* @__PURE__ */ (0, K.jsxs)("h3", { children: [
						/* @__PURE__ */ (0, K.jsx)(nt, { size: 20 }),
						" Comments ",
						_e.length ? `(${_e.length})` : ""
					] }), /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-icon",
						type: "button",
						"aria-label": "Refresh comments",
						disabled: fe,
						onClick: () => void ye(),
						children: /* @__PURE__ */ (0, K.jsx)(St, { size: 17 })
					})] }),
					v && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "status",
						children: "Loading signed comments…"
					}),
					b && /* @__PURE__ */ (0, K.jsx)("p", {
						role: "alert",
						children: b
					}),
					w && /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-primary",
						type: "button",
						disabled: S,
						onClick: () => void Te(w),
						children: "Retry same change"
					}),
					ve && g.canComment && o && /* @__PURE__ */ (0, K.jsxs)(vr, {
						focusRef: V,
						label: k ? he ? "Write video annotation" : "Write image annotation" : "Write a file comment",
						submitLabel: "Update",
						locked: fe,
						tools: pe,
						submit: je,
						children: [k?.timestampMs !== void 0 && /* @__PURE__ */ (0, K.jsxs)("span", { children: ["At ", Sr(k.timestampMs)] }), k && /* @__PURE__ */ (0, K.jsx)("button", {
							className: "bu-secondary",
							type: "button",
							disabled: fe,
							onClick: () => {
								A(null), M(!1);
							},
							children: "Remove point"
						})]
					}, E),
					/* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-file-comment-list",
						children: [ve && !_e.length && /* @__PURE__ */ (0, K.jsx)("p", { children: "No comments yet on this asset." }), _e.map((e) => /* @__PURE__ */ (0, K.jsxs)("article", {
							id: "bu-file-comment-" + e.id,
							className: F === e.id ? "bu-file-thread is-active" : "bu-file-thread",
							children: [
								Fe(e, e),
								(g?.comments ?? []).filter((t) => t.parentId === e.id).map((t) => Fe(t, e)),
								I === e.id && /* @__PURE__ */ (0, K.jsx)(vr, {
									label: "Write a file reply",
									submitLabel: "Reply",
									locked: fe,
									tools: e.updateId ? pe : void 0,
									submit: Me,
									cancel: () => L(null)
								})
							]
						}, e.id))]
					}),
					B && /* @__PURE__ */ (0, K.jsxs)("div", {
						role: "alertdialog",
						"aria-label": "Delete file comment",
						className: "bu-file-comment-confirm",
						children: [
							/* @__PURE__ */ (0, K.jsx)("p", { children: B.parentId ? "Delete this reply?" : "Delete this entire comment thread?" }),
							/* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								disabled: fe,
								onClick: () => te(null),
								children: "Cancel"
							}),
							/* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-primary",
								type: "button",
								disabled: !ue,
								onClick: () => Ee("delete", {
									id: B.id,
									revision: B.revision,
									...B.updatedAt ? { updatedAt: B.updatedAt } : {}
								}, () => te(null)),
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
var wr = Uint8Array, Tr = Uint16Array, Er = Int32Array, Dr = new wr([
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
]), Or = new wr([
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
]), kr = new wr([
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
]), Ar = function(e, t) {
	for (var n = new Tr(31), r = 0; r < 31; ++r) n[r] = t += 1 << e[r - 1];
	for (var i = new Er(n[30]), r = 1; r < 30; ++r) for (var a = n[r]; a < n[r + 1]; ++a) i[a] = a - n[r] << 5 | r;
	return {
		b: n,
		r: i
	};
}, jr = Ar(Dr, 2), Mr = jr.b, Nr = jr.r;
Mr[28] = 258, Nr[258] = 28;
var Pr = Ar(Or, 0);
Pr.b;
for (var Fr = Pr.r, Ir = new Tr(32768), Lr = 0; Lr < 32768; ++Lr) {
	var Rr = (Lr & 43690) >> 1 | (Lr & 21845) << 1;
	Rr = (Rr & 52428) >> 2 | (Rr & 13107) << 2, Rr = (Rr & 61680) >> 4 | (Rr & 3855) << 4, Ir[Lr] = ((Rr & 65280) >> 8 | (Rr & 255) << 8) >> 1;
}
for (var zr = (function(e, t, n) {
	for (var r = e.length, i = 0, a = new Tr(t); i < r; ++i) e[i] && ++a[e[i] - 1];
	var o = new Tr(t);
	for (i = 1; i < t; ++i) o[i] = o[i - 1] + a[i - 1] << 1;
	var s;
	if (n) {
		s = new Tr(1 << t);
		var c = 15 - t;
		for (i = 0; i < r; ++i) if (e[i]) for (var l = i << 4 | e[i], u = t - e[i], d = o[e[i] - 1]++ << u, f = d | (1 << u) - 1; d <= f; ++d) s[Ir[d] >> c] = l;
	} else for (s = new Tr(r), i = 0; i < r; ++i) e[i] && (s[i] = Ir[o[e[i] - 1]++] >> 15 - e[i]);
	return s;
}), Br = new wr(288), Lr = 0; Lr < 144; ++Lr) Br[Lr] = 8;
for (var Lr = 144; Lr < 256; ++Lr) Br[Lr] = 9;
for (var Lr = 256; Lr < 280; ++Lr) Br[Lr] = 7;
for (var Lr = 280; Lr < 288; ++Lr) Br[Lr] = 8;
for (var Vr = new wr(32), Lr = 0; Lr < 32; ++Lr) Vr[Lr] = 5;
var Hr = /*#__PURE__*/ zr(Br, 9, 0), Ur = /*#__PURE__*/ zr(Vr, 5, 0), Wr = function(e) {
	return (e + 7) / 8 | 0;
}, Gr = function(e, t, n) {
	return (t == null || t < 0) && (t = 0), (n == null || n > e.length) && (n = e.length), new wr(e.subarray(t, n));
}, Kr = [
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
], qr = function(e, t, n) {
	var r = Error(t || Kr[e]);
	if (r.code = e, Error.captureStackTrace && Error.captureStackTrace(r, qr), !n) throw r;
	return r;
}, Jr = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8;
}, Yr = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8, e[r + 2] |= n >> 16;
}, Xr = function(e, t) {
	for (var n = [], r = 0; r < e.length; ++r) e[r] && n.push({
		s: r,
		f: e[r]
	});
	var i = n.length, a = n.slice();
	if (!i) return {
		t: ri,
		l: 0
	};
	if (i == 1) {
		var o = new wr(n[0].s + 1);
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
	var p = new Tr(f + 1), m = Zr(n[u - 1], p, 0);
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
		t: new wr(p),
		l: m
	};
}, Zr = function(e, t, n) {
	return e.s == -1 ? Math.max(Zr(e.l, t, n + 1), Zr(e.r, t, n + 1)) : t[e.s] = n;
}, Qr = function(e) {
	for (var t = e.length; t && !e[--t];);
	for (var n = new Tr(++t), r = 0, i = e[0], a = 1, o = function(e) {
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
}, $r = function(e, t) {
	for (var n = 0, r = 0; r < t.length; ++r) n += e[r] * t[r];
	return n;
}, ei = function(e, t, n) {
	var r = n.length, i = Wr(t + 2);
	e[i] = r & 255, e[i + 1] = r >> 8, e[i + 2] = e[i] ^ 255, e[i + 3] = e[i + 1] ^ 255;
	for (var a = 0; a < r; ++a) e[i + a + 4] = n[a];
	return (i + 4 + r) * 8;
}, ti = function(e, t, n, r, i, a, o, s, c, l, u) {
	Jr(t, u++, n), ++i[256];
	for (var d = Xr(i, 15), f = d.t, p = d.l, m = Xr(a, 15), h = m.t, g = m.l, _ = Qr(f), v = _.c, y = _.n, b = Qr(h), x = b.c, S = b.n, C = new Tr(19), w = 0; w < v.length; ++w) ++C[v[w] & 31];
	for (var w = 0; w < x.length; ++w) ++C[x[w] & 31];
	for (var T = Xr(C, 7), E = T.t, D = T.l, O = 19; O > 4 && !E[kr[O - 1]]; --O);
	var k = l + 5 << 3, A = $r(i, Br) + $r(a, Vr) + o, j = $r(i, f) + $r(a, h) + o + 14 + 3 * O + $r(C, E) + 2 * C[16] + 3 * C[17] + 7 * C[18];
	if (c >= 0 && k <= A && k <= j) return ei(t, u, e.subarray(c, c + l));
	var M, N, P, F;
	if (Jr(t, u, 1 + (j < A)), u += 2, j < A) {
		M = zr(f, p, 0), N = f, P = zr(h, g, 0), F = h;
		var ee = zr(E, D, 0);
		Jr(t, u, y - 257), Jr(t, u + 5, S - 1), Jr(t, u + 10, O - 4), u += 14;
		for (var w = 0; w < O; ++w) Jr(t, u + 3 * w, E[kr[w]]);
		u += 3 * O;
		for (var I = [v, x], L = 0; L < 2; ++L) for (var R = I[L], w = 0; w < R.length; ++w) {
			var z = R[w] & 31;
			Jr(t, u, ee[z]), u += E[z], z > 15 && (Jr(t, u, R[w] >> 5 & 127), u += R[w] >> 12);
		}
	} else M = Hr, N = Br, P = Ur, F = Vr;
	for (var w = 0; w < s; ++w) {
		var B = r[w];
		if (B > 255) {
			var z = B >> 18 & 31;
			Yr(t, u, M[z + 257]), u += N[z + 257], z > 7 && (Jr(t, u, B >> 23 & 31), u += Dr[z]);
			var te = B & 31;
			Yr(t, u, P[te]), u += F[te], te > 3 && (Yr(t, u, B >> 5 & 8191), u += Or[te]);
		} else Yr(t, u, M[B]), u += N[B];
	}
	return Yr(t, u, M[256]), u + N[256];
}, ni = /*#__PURE__*/ new Er([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]), ri = /*#__PURE__*/ new wr(0), ii = function(e, t, n, r, i, a) {
	var o = a.z || e.length, s = new wr(r + o + 5 * (1 + Math.ceil(o / 7e3)) + i), c = s.subarray(r, s.length - i), l = a.l, u = (a.r || 0) & 7;
	if (t) {
		u && (c[0] = a.r >> 3);
		for (var d = ni[t - 1], f = d >> 13, p = d & 8191, m = (1 << n) - 1, h = a.p || new Tr(32768), g = a.h || new Tr(m + 1), _ = Math.ceil(n / 3), v = 2 * _, y = function(t) {
			return (e[t] ^ e[t + 1] << _ ^ e[t + 2] << v) & m;
		}, b = new Er(25e3), x = new Tr(288), S = new Tr(32), C = 0, w = 0, T = a.i || 0, E = 0, D = a.w || 0, O = 0; T + 2 < o; ++T) {
			var k = y(T), A = T & 32767, j = g[k];
			if (h[A] = j, g[k] = A, D <= T) {
				var M = o - T;
				if ((C > 7e3 || E > 24576) && (M > 423 || !l)) {
					u = ti(e, c, 0, b, x, S, w, E, O, T - O, u), E = C = w = 0, O = T;
					for (var N = 0; N < 286; ++N) x[N] = 0;
					for (var N = 0; N < 30; ++N) S[N] = 0;
				}
				var P = 2, F = 0, ee = p, I = A - j & 32767;
				if (M > 2 && k == y(T - I)) for (var L = Math.min(f, M) - 1, R = Math.min(32767, T), z = Math.min(258, M); I <= R && --ee && A != j;) {
					if (e[T + P] == e[T + P - I]) {
						for (var B = 0; B < z && e[T + B] == e[T + B - I]; ++B);
						if (B > P) {
							if (P = B, F = I, B > L) break;
							for (var te = Math.min(I, B - 2), ne = 0, N = 0; N < te; ++N) {
								var re = T - I + N & 32767, ie = re - h[re] & 32767;
								ie > ne && (ne = ie, j = re);
							}
						}
					}
					A = j, j = h[A], I += A - j & 32767;
				}
				if (F) {
					b[E++] = 268435456 | Nr[P] << 18 | Fr[F];
					var ae = Nr[P] & 31, V = Fr[F] & 31;
					w += Dr[ae] + Or[V], ++x[257 + ae], ++S[V], D = T + P, ++C;
				} else b[E++] = e[T], ++x[e[T]];
			}
		}
		for (T = Math.max(T, D); T < o; ++T) b[E++] = e[T], ++x[e[T]];
		u = ti(e, c, l, b, x, S, w, E, O, T - O, u), l || (a.r = u & 7 | c[u / 8 | 0] << 3, u -= 7, a.h = g, a.p = h, a.i = T, a.w = D);
	} else {
		for (var T = a.w || 0; T < o + l; T += 65535) {
			var oe = T + 65535;
			oe >= o && (c[u / 8 | 0] = l, oe = o), u = ei(c, u + 1, e.subarray(T, oe));
		}
		a.i = o;
	}
	return Gr(s, 0, r + Wr(u) + i);
}, ai = /*#__PURE__*/ (function() {
	for (var e = /* @__PURE__ */ new Int32Array(256), t = 0; t < 256; ++t) {
		for (var n = t, r = 9; --r;) n = (n & 1 && -306674912) ^ n >>> 1;
		e[t] = n;
	}
	return e;
})(), oi = function() {
	var e = -1;
	return {
		p: function(t) {
			for (var n = e, r = 0; r < t.length; ++r) n = ai[n & 255 ^ t[r]] ^ n >>> 8;
			e = n;
		},
		d: function() {
			return ~e;
		}
	};
}, si = function(e, t, n, r, i) {
	if (!i && (i = { l: 1 }, t.dictionary)) {
		var a = t.dictionary.subarray(-32768), o = new wr(a.length + e.length);
		o.set(a), o.set(e, a.length), e = o, i.w = a.length;
	}
	return ii(e, t.level == null ? 6 : t.level, t.mem == null ? i.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(e.length))) * 1.5) : 20 : 12 + t.mem, n, r, i);
}, ci = function(e, t) {
	var n = {};
	for (var r in e) n[r] = e[r];
	for (var r in t) n[r] = t[r];
	return n;
}, li = function(e, t, n) {
	for (; n; ++t) e[t] = n, n >>>= 8;
};
function ui(e, t) {
	return si(e, t || {}, 0, 0);
}
var di = function(e, t, n, r) {
	for (var i in e) {
		var a = e[i], o = t + i, s = r;
		Array.isArray(a) && (s = ci(r, a[1]), a = a[0]), ArrayBuffer.isView(a) ? n[o] = [a, s] : (n[o += "/"] = [new wr(0), s], di(a, o, n, r));
	}
}, fi = typeof TextEncoder < "u" && /*#__PURE__*/ new TextEncoder(), pi = typeof TextDecoder < "u" && /*#__PURE__*/ new TextDecoder();
try {
	pi.decode(ri, { stream: !0 });
} catch {}
function mi(e, t) {
	if (t) {
		for (var n = new wr(e.length), r = 0; r < e.length; ++r) n[r] = e.charCodeAt(r);
		return n;
	}
	if (fi) return fi.encode(e);
	for (var i = e.length, a = new wr(e.length + (e.length >> 1)), o = 0, s = function(e) {
		a[o++] = e;
	}, r = 0; r < i; ++r) {
		if (o + 5 > a.length) {
			var c = new wr(o + 8 + (i - r << 1));
			c.set(a), a = c;
		}
		var l = e.charCodeAt(r);
		l < 128 || t ? s(l) : l < 2048 ? (s(192 | l >> 6), s(128 | l & 63)) : l > 55295 && l < 57344 ? (l = 65536 + (l & 1047552) | e.charCodeAt(++r) & 1023, s(240 | l >> 18), s(128 | l >> 12 & 63), s(128 | l >> 6 & 63), s(128 | l & 63)) : (s(224 | l >> 12), s(128 | l >> 6 & 63), s(128 | l & 63));
	}
	return Gr(a, 0, o);
}
var hi = function(e) {
	var t = 0;
	if (e) for (var n in e) {
		var r = e[n].length;
		r > 65535 && qr(9), t += r + 4;
	}
	return t;
}, gi = function(e, t, n, r, i, a, o, s) {
	var c = r.length, l = n.extra, u = s && s.length, d = hi(l);
	li(e, t, o == null ? 67324752 : 33639248), t += 4, o != null && (e[t++] = 20, e[t++] = n.os), e[t] = 20, t += 2, e[t++] = n.flag << 1 | (a < 0 && 8), e[t++] = i && 8, e[t++] = n.compression & 255, e[t++] = n.compression >> 8;
	var f = new Date(n.mtime == null ? Date.now() : n.mtime), p = f.getFullYear() - 1980;
	if ((p < 0 || p > 119) && qr(10), li(e, t, p << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5 | f.getSeconds() >> 1), t += 4, a != -1 && (li(e, t, n.crc), li(e, t + 4, a < 0 ? -a - 2 : a), li(e, t + 8, n.size)), li(e, t + 12, c), li(e, t + 14, d), t += 16, o != null && (li(e, t, u), li(e, t + 6, n.attrs), li(e, t + 10, o), t += 14), e.set(r, t), t += c, d) for (var m in l) {
		var h = l[m], g = h.length;
		li(e, t, +m), li(e, t + 2, g), e.set(h, t + 4), t += 4 + g;
	}
	return u && (e.set(s, t), t += u), t;
}, _i = function(e, t, n, r, i) {
	li(e, t, 101010256), li(e, t + 8, n), li(e, t + 10, n), li(e, t + 12, r), li(e, t + 16, i);
};
function vi(e, t) {
	t ||= {};
	var n = {}, r = [];
	di(e, "", n, t);
	var i = 0, a = 0;
	for (var o in n) {
		var s = n[o], c = s[0], l = s[1], u = l.level == 0 ? 0 : 8, d = mi(o), f = d.length, p = l.comment, m = p && mi(p), h = m && m.length, g = hi(l.extra);
		f > 65535 && qr(11);
		var _ = u ? ui(c, l) : c, v = _.length, y = oi();
		y.p(c), r.push(ci(l, {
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
	for (var b = new wr(a + 22), x = i, S = a - i, C = 0; C < r.length; ++C) {
		var d = r[C];
		gi(b, d.o, d, d.f, d.u, d.c.length);
		var w = 30 + d.f.length + hi(d.extra);
		b.set(d.c, d.o + w), gi(b, i, d, d.f, d.u, d.c.length, d.o, d.m), i += 16 + w + (d.m ? d.m.length : 0);
	}
	return _i(b, i, r.length, S, x), b;
}
function yi(e) {
	return e.replace(/[\\/\u0000-\u001f\u007f:]/g, "_").replace(/^\.+/, "").trim() || "attachment";
}
async function bi(e) {
	if (!e.length || e.reduce((e, t) => e + t.blob.size, 0) > 104857600) throw Error("Select a smaller batch (up to 100 MB at a time).");
	let t = Object.create(null), n = /* @__PURE__ */ new Set();
	for (let r of e) {
		let e = yi(r.fileName), i = e, a = 2;
		for (; n.has(i.toLocaleLowerCase());) i = a++ + "-" + e;
		n.add(i.toLocaleLowerCase()), t[i] = new Uint8Array(await r.blob.arrayBuffer());
	}
	return vi(t, { level: 0 });
}
function xi(e, t) {
	let n = URL.createObjectURL(e), r = document.createElement("a");
	r.href = n, r.download = yi(t), r.rel = "noopener";
	try {
		document.body.append(r), r.click();
	} finally {
		r.remove(), setTimeout(() => URL.revokeObjectURL(n), 3e4);
	}
}
// frontend/board/collaboration/ui/BoardItemFiles.tsx
var Si = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), Ci = (e) => e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB", wi = /* @__PURE__ */ new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
]), Ti = /* @__PURE__ */ new Set(["video/mp4", "video/webm"]), Ei = (e) => e.mimeType === "text/plain" && e.sizeBytes <= 1048576, Di = (e) => wi.has(e.mimeType) || Ti.has(e.mimeType) || e.mimeType === "application/pdf" || Ei(e), Oi = (e, t) => e.toLocaleLowerCase().includes(t.trim().toLocaleLowerCase());
function ki({ files: e, query: t, canAttach: n, current: r, read: i, upload: a, comments: o, refresh: s, openUpdate: c, target: l }) {
	let [u, d] = (0, D.useState)("grid"), [f, p] = (0, D.useState)(() => /* @__PURE__ */ new Set()), [m, h] = (0, D.useState)(""), [g, _] = (0, D.useState)(""), [v, y] = (0, D.useState)([]), [b, x] = (0, D.useState)(), [S, C] = (0, D.useState)(!1), [w, T] = (0, D.useState)(!1), E = (0, D.useRef)(null), [O, k] = (0, D.useState)(null), A = (0, D.useRef)(!0), j = (0, D.useRef)(!1), M = (0, D.useRef)(null), N = (0, D.useRef)(!1), P = (0, D.useRef)(null), ee = (0, D.useRef)(a);
	ee.current = a;
	let I = (0, D.useRef)(v);
	I.current = v, (0, D.useEffect)(() => (A.current = !0, () => {
		A.current = !1, P.current && URL.revokeObjectURL(P.current), M.current && N.current && !j.current && ee.current?.cleanup(M.current).catch(() => {});
	}), []);
	let L = () => A.current && r(), R = e.filter((e) => Oi(e.fileName, t) || Oi(e.authorName, t)), z = R.filter((e) => f.has(e.id)), B = R.length > 0, te = B && R.every((e) => f.has(e.id)), ne = z.length ? z : R, re = ne.reduce((e, t) => e + t.sizeBytes, 0);
	function ie(e) {
		p((t) => {
			let n = new Set(t);
			return n.has(e) ? n.delete(e) : n.add(e), n;
		});
	}
	function ae() {
		p((e) => {
			let t = new Set(e);
			for (let e of R) te ? t.delete(e.id) : t.add(e.id);
			return t;
		});
	}
	function V() {
		P.current && URL.revokeObjectURL(P.current), P.current = null, k(null);
	}
	function oe(e) {
		if (!(!n || !a || j.current || S || N.current)) try {
			let t = a.select(e), n = [...I.current, ...t];
			if (n.length > 20) throw Error("Choose up to 20 files per upload.");
			I.current = n, y(n), _(""), M.current ||= crypto.randomUUID();
		} catch (e) {
			_(e instanceof Error ? e.message : "Files could not be selected.");
		}
	}
	async function se() {
		if (!(j.current || !a || S)) {
			j.current = !0, h("cleanup"), _("");
			try {
				N.current && M.current && await a.cleanup(M.current), L() && (I.current = [], y([]), x(void 0), T(!1), M.current = null, N.current = !1);
			} catch {
				L() && _("Pending files could not be removed. Retry cleanup.");
			} finally {
				j.current = !1, L() && h("");
			}
		}
	}
	async function ce() {
		if (j.current || !L() || !n || !a || !M.current || !I.current.length) return;
		let e = M.current;
		j.current = !0, N.current = !0, h("upload"), _(""), x({
			done: 0,
			total: I.current.length
		});
		try {
			await a.upload(e, [...I.current], (e, t) => {
				L() && x({
					done: e,
					total: t
				});
			}), M.current = null, N.current = !1, L() && (I.current = [], y([]), x(void 0), C(!1), T(!1), _("Files uploaded and verified."), s());
		} catch (e) {
			if (L()) {
				let t = e?.attachmentStage === !0;
				T(t), C(!t), _(t ? "File staging was not confirmed. Retry the selected files or remove pending files." : "Registration was not confirmed. Retry the same upload; duplicate files will not be created.");
			}
		} finally {
			j.current = !1, L() && h("");
		}
	}
	async function H(e, t) {
		if (!j.current && L() && e.length) {
			j.current = !0, h(t), _("");
			try {
				let n = await i(e);
				if (!L()) return;
				if (n.length !== e.length || n.some((t, n) => t.fileName !== e[n].fileName || t.blob.size !== e[n].sizeBytes)) throw Error("File receipt differs.");
				if (t === "archive") {
					let e = await bi(n);
					L() && xi(new Blob([new Uint8Array(e)], { type: "application/zip" }), "board-item-files.zip");
				} else if (t === "download") xi(n[0].blob, n[0].fileName);
				else {
					let t = e[0], r = n[0].blob;
					if (V(), Ei(t)) {
						let e = await r.text();
						L() && k({
							file: t,
							text: e
						});
					} else if (wi.has(t.mimeType) || Ti.has(t.mimeType) || t.mimeType === "application/pdf") {
						if (t.mimeType === "application/pdf" && !new TextDecoder().decode(await r.slice(0, 5).arrayBuffer()).startsWith("%PDF-")) throw Error("Invalid PDF.");
						if (!L()) return;
						let e = URL.createObjectURL(new Blob([r], { type: t.mimeType }));
						P.current = e, k({
							file: t,
							url: e
						});
					} else throw Error("Preview unavailable.");
				}
			} catch {
				L() && _("The signed file could not be read or verified. Check access and retry.");
			} finally {
				j.current = !1, L() && h("");
			}
		}
	}
	return (0, D.useEffect)(() => {
		if (!l || E.current === l.serial || !L()) return;
		let t = e.find((e) => e.id === l.fileId);
		!t || !Di(t) ? _("The linked file is unavailable.") : j.current || (E.current = l.serial, H([t], "preview"));
	}, [l, e]), /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		/* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-file-tools",
			children: [/* @__PURE__ */ (0, K.jsxs)("div", {
				role: "group",
				"aria-label": "File presentation",
				children: [/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "Grid view",
					"aria-pressed": u === "grid",
					onClick: () => d("grid"),
					children: [/* @__PURE__ */ (0, K.jsx)(Pe, { size: 17 }), /* @__PURE__ */ (0, K.jsx)("span", { children: "Grid" })]
				}), /* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "List view",
					"aria-pressed": u === "list",
					onClick: () => d("list"),
					children: [/* @__PURE__ */ (0, K.jsx)(Ke, { size: 17 }), /* @__PURE__ */ (0, K.jsx)("span", { children: "List" })]
				})]
			}), /* @__PURE__ */ (0, K.jsxs)("button", {
				type: "button",
				className: "bu-secondary",
				disabled: !ne.length || !!m || re > 104857600,
				onClick: () => void H(ne, "archive"),
				children: [
					/* @__PURE__ */ (0, K.jsx)(F, { size: 17 }),
					" ",
					z.length ? `Download selected (${z.length})` : "Download all as ZIP"
				]
			})]
		}),
		re > 104857600 && /* @__PURE__ */ (0, K.jsx)("small", {
			className: "bu-file-message",
			children: "Select a smaller batch (up to 100 MB at a time)."
		}),
		n && a && /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-file-upload",
			onDragOver: (e) => e.preventDefault(),
			onDrop: (e) => {
				e.preventDefault(), e.dataTransfer.files.length && oe(Array.from(e.dataTransfer.files));
			},
			children: [
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-file-message",
					children: [/* @__PURE__ */ (0, K.jsx)(ct, { size: 16 }), " Drag & drop or add files here"]
				}),
				/* @__PURE__ */ (0, K.jsx)(An, {
					inputLabel: "Choose item files",
					buttonLabel: "Add file",
					files: v,
					busy: !!m || S || w,
					progress: b,
					onChoose: oe,
					onRemove: (e) => {
						if (!N.current && !j.current) {
							let t = I.current.filter((t) => t.id !== e);
							I.current = t, y(t), t.length || (M.current = null);
						}
					}
				}),
				!!v.length && /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-file-tools",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-primary",
						type: "button",
						disabled: !!m,
						onClick: () => void ce(),
						children: m === "upload" ? "Uploading…" : S || w ? "Retry same upload" : "Upload files"
					}), /* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !!m || S,
						onClick: () => void se(),
						children: "Remove selected files"
					})]
				})
			]
		}),
		/* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-file-count",
			children: [/* @__PURE__ */ (0, K.jsxs)("label", { children: [/* @__PURE__ */ (0, K.jsx)("input", {
				type: "checkbox",
				checked: te,
				disabled: !B || !!m,
				onChange: ae
			}), " Select all"] }), /* @__PURE__ */ (0, K.jsxs)("span", { children: [
				R.length,
				" of ",
				e.length,
				" files"
			] })]
		}),
		R.length ? /* @__PURE__ */ (0, K.jsx)("ul", {
			className: "bu-workspace-list bu-file-" + u,
			children: R.map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [
				/* @__PURE__ */ (0, K.jsx)("label", {
					className: "bu-file-check",
					children: /* @__PURE__ */ (0, K.jsx)("input", {
						type: "checkbox",
						checked: f.has(e.id),
						disabled: !!m,
						onChange: () => ie(e.id),
						"aria-label": "Select " + e.fileName
					})
				}),
				/* @__PURE__ */ (0, K.jsx)("div", {
					className: "bu-file-type",
					children: wi.has(e.mimeType) ? /* @__PURE__ */ (0, K.jsx)(We, {
						size: 30,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ (0, K.jsx)(Ae, {
						size: 30,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-workspace-meta",
					children: [
						/* @__PURE__ */ (0, K.jsx)("strong", { children: e.fileName }),
						/* @__PURE__ */ (0, K.jsxs)("small", { children: [
							Ci(e.sizeBytes),
							" · ",
							e.authorName
						] }),
						/* @__PURE__ */ (0, K.jsx)("small", { children: /* @__PURE__ */ (0, K.jsx)("time", {
							dateTime: e.createdAt,
							children: Si.format(new Date(e.createdAt))
						}) })
					]
				}),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-file-actions",
					children: [
						Di(e) && /* @__PURE__ */ (0, K.jsx)("button", {
							type: "button",
							className: "bu-icon",
							disabled: !!m,
							"aria-label": "Preview " + e.fileName,
							onClick: () => void H([e], "preview"),
							children: /* @__PURE__ */ (0, K.jsx)(we, { size: 18 })
						}),
						/* @__PURE__ */ (0, K.jsx)("button", {
							className: "bu-icon",
							type: "button",
							disabled: !!m,
							"aria-label": "Download " + e.fileName,
							onClick: () => void H([e], "download"),
							children: /* @__PURE__ */ (0, K.jsx)(ve, { size: 18 })
						}),
						e.updateId && c && /* @__PURE__ */ (0, K.jsx)("button", {
							className: "bu-secondary",
							type: "button",
							disabled: !!m,
							onClick: () => c(e.updateId),
							children: "Open update"
						})
					]
				})
			] }, e.id))
		}) : /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ (0, K.jsx)(Ae, { size: 32 }),
				/* @__PURE__ */ (0, K.jsx)("h3", { children: t ? "No matching files" : "Drag & drop or add files here" }),
				/* @__PURE__ */ (0, K.jsx)("p", { children: t ? "Try a different search." : "Upload, comment and review all files in this item to easily collaborate in context" })
			]
		}),
		O && o ? /* @__PURE__ */ (0, K.jsx)(Cr, {
			file: O.file,
			focusId: l?.fileId === O.file.id ? l.commentId : void 0,
			url: O.url,
			text: O.text,
			current: r,
			close: V,
			callbacks: {
				...o,
				onChanged: () => {
					o.onChanged?.(), s();
				}
			},
			canEdit: n
		}, O.file.id) : O && /* @__PURE__ */ (0, K.jsxs)("section", {
			className: "bu-file-preview",
			"aria-label": "File preview",
			children: [/* @__PURE__ */ (0, K.jsxs)("header", { children: [/* @__PURE__ */ (0, K.jsx)("strong", { children: O.file.fileName }), /* @__PURE__ */ (0, K.jsx)("button", {
				className: "bu-icon",
				type: "button",
				"aria-label": "Close preview",
				onClick: V,
				children: /* @__PURE__ */ (0, K.jsx)(Vt, { size: 20 })
			})] }), O.text === void 0 ? O.file.mimeType === "application/pdf" ? /* @__PURE__ */ (0, K.jsx)("iframe", {
				src: O.url,
				title: O.file.fileName,
				sandbox: ""
			}) : Ti.has(O.file.mimeType) ? /* @__PURE__ */ (0, K.jsx)("video", {
				src: O.url,
				controls: !0,
				playsInline: !0,
				preload: "metadata"
			}) : /* @__PURE__ */ (0, K.jsx)("img", {
				src: O.url,
				alt: O.file.fileName
			}) : /* @__PURE__ */ (0, K.jsx)("pre", { children: O.text })]
		}),
		!!m && m !== "upload" && /* @__PURE__ */ (0, K.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: m === "archive" ? "Preparing ZIP…" : m === "cleanup" ? "Removing pending files…" : "Reading signed file…"
		}),
		g && /* @__PURE__ */ (0, K.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: g
		})
	] });
}
// frontend/board/collaboration/ui/board-item-activity-log.ts
var Ai = {
	query: "",
	person: "",
	eventType: "",
	column: "",
	group: "",
	from: "",
	through: ""
};
function ji(e) {
	return e.actorId ? "id:" + e.actorId : "name:" + e.actorName;
}
function Mi(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) t.has(ji(n)) || t.set(ji(n), n.actorName);
	let n = /* @__PURE__ */ new Map();
	for (let e of t.values()) n.set(e, (n.get(e) ?? 0) + 1);
	return [...t].map(([e, t]) => ({
		key: e,
		label: (n.get(t) ?? 0) > 1 ? t + (e.startsWith("id:") ? " · " + e.slice(-8) : " · identity unavailable") : t
	})).sort((e, t) => e.label.localeCompare(t.label) || e.key.localeCompare(t.key));
}
function Ni(e, t) {
	return [...new Set(e.map((e) => e[t] ?? "").filter(Boolean))].sort((e, t) => e.localeCompare(t));
}
function Pi(e) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) return NaN;
	let t = Date.parse(e + "T00:00:00Z");
	return !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== e ? NaN : Date.parse(e + "T00:00:00+08:00");
}
function Fi(e) {
	let t = e.from ? Pi(e.from) : -Infinity, n = e.through ? Pi(e.through) : Infinity;
	return !Number.isNaN(t) && !Number.isNaN(n) && t <= n;
}
function Ii(e) {
	return (e.match(/:\d{2}\.(\d+)/)?.[1] ?? "").padEnd(9, "0").slice(3, 9);
}
function Li(e, t) {
	return Date.parse(t.createdAt) - Date.parse(e.createdAt) || Ii(t.createdAt).localeCompare(Ii(e.createdAt)) || t.id.length - e.id.length || t.id.localeCompare(e.id);
}
function Ri(e, t = !1) {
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
function zi(e) {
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
var Bi = [
	"person",
	"eventType",
	"column",
	"group"
], Vi = (e, t) => t === "person" ? ji(e) : t === "eventType" ? e.eventType : (t === "column" ? e.columnName : e.groupName) ?? "";
function Hi(e, t) {
	if (!t) return !0;
	let n = Ri(e);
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
function Ui(e) {
	return {
		from: e.from ? Pi(e.from) : -Infinity,
		through: e.through ? Pi(e.through) + 864e5 : Infinity,
		valid: Fi(e)
	};
}
function Wi(e, t) {
	return t.valid && e >= t.from && e < t.through;
}
function Gi(e, t) {
	let n = Ui(t), r = t.query.trim().toLocaleLowerCase();
	return e.filter((e) => Wi(Date.parse(e.createdAt), n) && Hi(e, r) && Bi.every((n) => !t[n] || Vi(e, n) === t[n])).sort(Li);
}
function Ki(e) {
	return new Date(e + 288e5).toISOString().slice(0, 10);
}
function qi(e = Date.now()) {
	let t = Ki(e), n = (t) => Ki(e - (t - 1) * 864e5);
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
function Ji(e, t = Date.now()) {
	return qi(t).find((t) => t.from === e.from && t.through === e.through)?.key ?? "custom";
}
function Yi(e, t, n = Date.now()) {
	let r = {
		person: Mi(e),
		eventType: Ni(e, "eventType").map((e) => ({
			key: e,
			label: e
		})),
		column: Ni(e, "columnName").map((e) => ({
			key: e,
			label: e
		})),
		group: Ni(e, "groupName").map((e) => ({
			key: e,
			label: e
		}))
	}, i = {}, a = {};
	for (let e of Bi) {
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
	let o = qi(n).map((e) => ({
		...e,
		count: 0
	})), s = o.map(Ui), c = Ui(t), l = t.query.trim().toLocaleLowerCase();
	for (let n of e) {
		if (!Hi(n, l)) continue;
		let e = Date.parse(n.createdAt), r = Bi.map((e) => Vi(n, e)), u = Bi.map((e, n) => !t[e] || r[n] === t[e]);
		u.every(Boolean) && o.forEach((t, n) => {
			Wi(e, s[n]) && t.count++;
		}), Wi(e, c) && Bi.forEach((e, t) => {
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
function Xi(e) {
	return e.filter((e) => e.eventType === "item.cell_updated");
}
// frontend/board/collaboration/ui/board-item-activity-export.ts
var Zi = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", q = (e) => e.replace(/_x[0-9a-f]{4}_/gi, (e) => "_x005F_" + e.slice(1)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, (e) => "_x" + e.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() + "_").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
function Qi(e) {
	return [[
		"Timestamp (source)",
		"Person",
		"Column",
		"Change",
		"Event ID",
		"Previous value (JSON)",
		"New value (JSON)",
		"Value recording"
	], ...Xi(e).sort(Li).map((e) => {
		let t = Ri(e);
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
function $i(e) {
	let t = Qi(e);
	if (t.length > 1048576) throw Error("The activity exceeds Excel's worksheet row limit.");
	if (t.some((e) => e.some((e) => e.length > 32767))) throw Error("An activity value exceeds Excel's cell character limit.");
	let n = t.map((e, t) => {
		let n = t + 1;
		return "<row r=\"" + n + "\">" + e.map((e, t) => "<c r=\"" + String.fromCharCode(65 + t) + n + "\" t=\"inlineStr\"><is><t xml:space=\"preserve\">" + q(e) + "</t></is></c>").join("") + "</row>";
	}).join(""), r = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>", i = r + "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">" + "<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>" + "<cols><col min=\"1\" max=\"1\" width=\"32\" customWidth=\"1\"/><col min=\"2\" max=\"3\" width=\"24\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"44\" customWidth=\"1\"/><col min=\"5\" max=\"5\" width=\"24\" customWidth=\"1\"/><col min=\"6\" max=\"7\" width=\"42\" customWidth=\"1\"/><col min=\"8\" max=\"8\" width=\"20\" customWidth=\"1\"/></cols>" + "<sheetData>" + n + "</sheetData><autoFilter ref=\"A1:H" + t.length + "\"/></worksheet>";
	return vi({
		"[Content_Types].xml": mi(r + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>"),
		"_rels/.rels": mi(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"),
		"xl/workbook.xml": mi(r + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Column changes\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>"),
		"xl/_rels/workbook.xml.rels": mi(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>"),
		"xl/worksheets/sheet1.xml": mi(i)
	}, { level: 6 });
}
// frontend/board/collaboration/ui/BoardItemActivityLog.tsx
var ea = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "medium",
	timeZone: "Asia/Manila"
});
function ta({ events: e, query: t, current: n }) {
	let [r, i] = (0, D.useState)(Ai), [a, o] = (0, D.useState)(""), [s, c] = (0, D.useState)(50), l = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (l.current = !0, () => {
		l.current = !1;
	}), []);
	let u = {
		...r,
		query: t
	}, d = Math.floor((Date.now() + 288e5) / 864e5) * 864e5 - 288e5, f = (0, D.useMemo)(() => Yi(e, {
		...r,
		query: t
	}, d), [
		e,
		r,
		t,
		d
	]), p = Ji(r, d), m = Fi(u), h = (0, D.useMemo)(() => Gi(e, {
		...r,
		query: t
	}), [
		e,
		r,
		t
	]);
	(0, D.useEffect)(() => c(50), [
		r,
		t,
		e
	]);
	let g = Xi(h).length, _ = Object.entries(r).some(([e, t]) => e !== "query" && t !== "");
	function v(e, t) {
		o(""), i((n) => ({
			...n,
			[e]: t
		}));
	}
	function y(e) {
		let t = f.periods.find((t) => t.key === e);
		t && (o(""), i((e) => ({
			...e,
			from: t.from,
			through: t.through
		})));
	}
	function b() {
		i(Ai), o("");
	}
	function x() {
		if (l.current && n() && g) {
			o("");
			try {
				let e = $i(h);
				if (!l.current || !n()) return;
				let t = new Blob([new Uint8Array(e)], { type: Zi }), r = URL.createObjectURL(t), i = document.createElement("a");
				i.href = r, i.download = "board-item-column-changes.xlsx";
				try {
					document.body.append(i), i.click();
				} finally {
					i.remove(), setTimeout(() => URL.revokeObjectURL(r), 3e4);
				}
			} catch {
				l.current && n() && o("The activity workbook could not be created. Try again after narrowing the filters.");
			}
		}
	}
	let S = (e, t) => e + " (" + t.toLocaleString("en-PH") + ")";
	return /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		/* @__PURE__ */ (0, K.jsxs)("fieldset", {
			className: "bu-activity-filters",
			children: [
				/* @__PURE__ */ (0, K.jsxs)("legend", { children: [/* @__PURE__ */ (0, K.jsx)(Mt, {
					size: 15,
					"aria-hidden": "true"
				}), " Filter activity"] }),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-activity-filter-grid",
					children: [
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Person", /* @__PURE__ */ (0, K.jsxs)("select", {
							"aria-label": "Person",
							value: r.person,
							onChange: (e) => v("person", e.target.value),
							children: [/* @__PURE__ */ (0, K.jsx)("option", {
								value: "",
								children: S("Everyone", f.person.all)
							}), f.person.options.map((e) => /* @__PURE__ */ (0, K.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Event", /* @__PURE__ */ (0, K.jsxs)("select", {
							"aria-label": "Event",
							value: r.eventType,
							onChange: (e) => v("eventType", e.target.value),
							children: [/* @__PURE__ */ (0, K.jsx)("option", {
								value: "",
								children: S("All events", f.eventType.all)
							}), f.eventType.options.map((e) => /* @__PURE__ */ (0, K.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						f.column.options.length > 0 && /* @__PURE__ */ (0, K.jsxs)("label", { children: ["Column", /* @__PURE__ */ (0, K.jsxs)("select", {
							"aria-label": "Column",
							value: r.column,
							onChange: (e) => v("column", e.target.value),
							children: [/* @__PURE__ */ (0, K.jsx)("option", {
								value: "",
								children: S("All columns", f.column.all)
							}), f.column.options.map((e) => /* @__PURE__ */ (0, K.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						f.group.options.length > 0 && /* @__PURE__ */ (0, K.jsxs)("label", { children: ["Group", /* @__PURE__ */ (0, K.jsxs)("select", {
							"aria-label": "Group",
							value: r.group,
							onChange: (e) => v("group", e.target.value),
							children: [/* @__PURE__ */ (0, K.jsx)("option", {
								value: "",
								children: S("All groups", f.group.all)
							}), f.group.options.map((e) => /* @__PURE__ */ (0, K.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Date range", /* @__PURE__ */ (0, K.jsxs)("select", {
							"aria-label": "Date range",
							value: p,
							onChange: (e) => y(e.target.value),
							children: [f.periods.map((e) => /* @__PURE__ */ (0, K.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key)), p === "custom" && /* @__PURE__ */ (0, K.jsx)("option", {
								value: "custom",
								children: S("Custom range", h.length)
							})]
						})] }),
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["From (Manila)", /* @__PURE__ */ (0, K.jsx)("input", {
							"aria-label": "From (Manila)",
							type: "date",
							value: r.from,
							max: r.through || void 0,
							onChange: (e) => v("from", e.target.value)
						})] }),
						/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Through (Manila)", /* @__PURE__ */ (0, K.jsx)("input", {
							"aria-label": "Through (Manila)",
							type: "date",
							value: r.through,
							min: r.from || void 0,
							onChange: (e) => v("through", e.target.value)
						})] })
					]
				}),
				/* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-activity-tools",
					children: [/* @__PURE__ */ (0, K.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !_,
						onClick: b,
						children: "Reset filters"
					}), /* @__PURE__ */ (0, K.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !g || !m,
						onClick: x,
						children: [/* @__PURE__ */ (0, K.jsx)(Oe, {
							size: 17,
							"aria-hidden": "true"
						}), " Export to Excel"]
					})]
				}),
				/* @__PURE__ */ (0, K.jsxs)("small", { children: [
					"Excel includes column changes only (",
					g.toLocaleString("en-PH"),
					" matching)."
				] }),
				!m && /* @__PURE__ */ (0, K.jsx)("p", {
					role: "alert",
					className: "bu-feedback",
					children: "Choose a valid date range."
				})
			]
		}),
		/* @__PURE__ */ (0, K.jsxs)("p", {
			className: "bu-activity-count",
			role: "status",
			children: [
				h.length.toLocaleString("en-PH"),
				" of ",
				e.length.toLocaleString("en-PH"),
				" recorded events · Newest first"
			]
		}),
		h.length > 0 ? /* @__PURE__ */ (0, K.jsx)("ol", {
			className: "bu-workspace-list bu-activity-list",
			children: h.slice(0, s).map((e) => /* @__PURE__ */ (0, K.jsxs)("li", { children: [/* @__PURE__ */ (0, K.jsx)(N, {
				size: 18,
				"aria-hidden": "true"
			}), /* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-workspace-meta",
				children: [
					/* @__PURE__ */ (0, K.jsx)("strong", { children: e.actorName }),
					/* @__PURE__ */ (0, K.jsx)("p", { children: e.message || e.eventType }),
					/* @__PURE__ */ (0, K.jsx)(na, { event: e }),
					/* @__PURE__ */ (0, K.jsx)("small", { children: [
						e.eventType,
						e.columnName,
						e.groupName
					].filter(Boolean).join(" · ") }),
					/* @__PURE__ */ (0, K.jsx)("small", { children: /* @__PURE__ */ (0, K.jsxs)("time", {
						dateTime: e.createdAt,
						title: e.createdAt,
						children: [ea.format(new Date(e.createdAt)), " PHT"]
					}) })
				]
			})] }, e.id))
		}) : /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ (0, K.jsx)(N, {
					size: 32,
					"aria-hidden": "true"
				}),
				/* @__PURE__ */ (0, K.jsx)("h3", { children: _ || t.trim() ? "No matching activity" : "No recorded item activity" }),
				/* @__PURE__ */ (0, K.jsx)("p", { children: _ || t.trim() ? "Try different filters or search." : "Signed item changes appear here." })
			]
		}),
		h.length > s && /* @__PURE__ */ (0, K.jsx)("div", {
			className: "bu-state",
			children: /* @__PURE__ */ (0, K.jsx)("button", {
				className: "bu-secondary",
				type: "button",
				onClick: () => c((e) => e + 50),
				children: "Load earlier activity"
			})
		}),
		a && /* @__PURE__ */ (0, K.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: a
		})
	] });
}
function na({ event: e }) {
	let t = Ri(e, !0);
	if (!t) return e.eventType === "item.cell_updated" || e.eventType === "item.updated" ? /* @__PURE__ */ (0, K.jsx)("small", {
		className: "bu-activity-unrecorded",
		children: "Previous/new value not recorded"
	}) : null;
	let n = zi(t.before), r = zi(t.after);
	return /* @__PURE__ */ (0, K.jsxs)("div", {
		className: "bu-activity-change",
		role: "group",
		"aria-label": "Recorded value change",
		children: [
			/* @__PURE__ */ (0, K.jsxs)("div", { children: [/* @__PURE__ */ (0, K.jsxs)("span", { children: ["Previous · ", n.kind] }), /* @__PURE__ */ (0, K.jsx)("code", { children: n.text })] }),
			/* @__PURE__ */ (0, K.jsx)(I, {
				size: 16,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, K.jsxs)("div", { children: [/* @__PURE__ */ (0, K.jsxs)("span", { children: ["New · ", r.kind] }), /* @__PURE__ */ (0, K.jsx)("code", { children: r.text })] })
		]
	});
}
// frontend/board/collaboration/ui/BoardItemWorkspaceTabs.tsx
function ra({ tab: e, visible: t, load: n, read: r, upload: i, comments: a, current: o, canEdit: s, openUpdate: c, target: l }) {
	let u = (0, D.useRef)(t);
	(0, D.useEffect)(() => {
		t && !u.current && m((e) => e + 1), u.current = t;
	}, [t]);
	let [d, f] = (0, D.useState)(null), [p, m] = (0, D.useState)(0), [h, g] = (0, D.useState)(!1), [_, v] = (0, D.useState)(!0), [y, b] = (0, D.useState)(""), [x, S] = (0, D.useState)("");
	(0, D.useEffect)(() => {
		let e = !0;
		return v(!0), g(!1), n().then((t) => {
			e && o() && f(t);
		}).catch(() => {
			e && o() && g(!0);
		}).finally(() => {
			e && o() && v(!1);
		}), () => {
			e = !1;
		};
	}, [
		p,
		n,
		o
	]);
	let C = e === "files";
	return /* @__PURE__ */ (0, K.jsxs)("section", {
		"aria-label": C ? "Item files" : "Item activity log",
		className: "bu-workspace-panel",
		hidden: !t,
		children: [
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ (0, K.jsx)("h3", { children: C ? "Files" : "Activity log" }), /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": C ? "Refresh files" : "Refresh activity",
					disabled: _,
					onClick: () => m((e) => e + 1),
					children: /* @__PURE__ */ (0, K.jsx)(St, {
						size: 17,
						"aria-hidden": "true"
					})
				})]
			}),
			/* @__PURE__ */ (0, K.jsxs)("label", {
				className: "bu-workspace-search",
				children: [/* @__PURE__ */ (0, K.jsx)(Et, {
					size: 17,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, K.jsx)("input", {
					type: "search",
					"aria-label": C ? "Search files" : "Search activity",
					placeholder: C ? "Search files" : "Search activity",
					value: C ? y : x,
					onChange: (e) => (C ? b : S)(e.target.value),
					maxLength: 160
				})]
			}),
			_ && /* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-state",
				role: "status",
				children: [
					"Loading ",
					C ? "signed files" : "signed activity",
					"…"
				]
			}),
			h && /* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-state",
				role: "status",
				children: [/* @__PURE__ */ (0, K.jsxs)("p", { children: [C ? "Files" : "Activity", " could not be loaded."] }), /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => m((e) => e + 1),
					children: "Retry"
				})]
			}),
			d && /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("div", {
				hidden: h || !C,
				children: /* @__PURE__ */ (0, K.jsx)(ki, {
					target: l,
					files: d.files,
					query: y,
					canAttach: !h && !_ && d.canAttach === !0 && s(),
					current: o,
					read: r,
					upload: i,
					comments: a,
					refresh: () => m((e) => e + 1),
					openUpdate: c
				})
			}), /* @__PURE__ */ (0, K.jsx)("div", {
				hidden: h || C,
				children: /* @__PURE__ */ (0, K.jsx)(ta, {
					events: d.activity,
					query: x,
					current: o
				})
			})] })
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdatesDrawer.tsx
var ia = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function aa(e) {
	return e.trim().split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase();
}
function oa(e) {
	return e.totalCount ?? (e.paged ? "…" : String(e.updates.length) + (e.hasMore ? "+" : ""));
}
function sa(e) {
	let [t, n] = (0, D.useState)(null), [r, i] = (0, D.useState)(!1), [a, o] = (0, D.useState)(""), s = (0, D.useRef)(!1);
	async function c(t) {
		if (!s.current && e.current() && e.subscribeItem) {
			s.current = !0, i(!0), o("");
			try {
				let r = await e.subscribeItem(t);
				e.current() && (n((e) => e && {
					...e,
					itemSubscription: r
				}), o(r ? "Item followed." : "Item unfollowed."));
			} catch {
				e.current() && o("Subscription not confirmed. Retry.");
			} finally {
				s.current = !1, e.current() && i(!1);
			}
		}
	}
	let [l, u] = (0, D.useState)(!1), [d, f] = (0, D.useState)(0), [p, m] = (0, D.useState)(""), [h, g] = (0, D.useState)([]), [_, v] = (0, D.useState)(0), [y, b] = (0, D.useState)(null), [x, S] = (0, D.useState)(!1), [C, w] = (0, D.useState)(!1), [T, E] = (0, D.useState)(!1), [O, k] = (0, D.useState)(!1), [A, j] = (0, D.useState)(!1), M = (0, D.useRef)(C);
	M.current = C;
	let P = (0, D.useRef)(!1), [F, ee] = (0, D.useState)(!1), [I, L] = (0, D.useState)(null), [z, B] = (0, D.useState)([]), te = (0, D.useRef)(z);
	te.current = z;
	let [re, ae] = (0, D.useState)(""), [V, oe] = (0, D.useState)(!1), [se, ce] = (0, D.useState)(void 0), H = (0, D.useRef)(null), U = (0, D.useRef)(!1), le = (0, D.useRef)(!1), [ue, de] = (0, D.useState)(""), [fe, pe] = (0, D.useState)(!1), [W, me] = (0, D.useState)(null), [he, ge] = (0, D.useState)(null), [_e, ve] = (0, D.useState)(() => /* @__PURE__ */ new Set()), [ye, xe] = (0, D.useState)(null), [Se, Ce] = (0, D.useState)(""), we = (0, D.useRef)(null), Te = (0, D.useRef)(null), Ee = (0, D.useRef)(null), De = (0, D.useRef)(void 0), Oe = (0, D.useRef)(!1), ke = (0, D.useRef)(!1), [Ae, je] = (0, D.useState)(!1), [Ne, Pe] = (0, D.useState)(!1), [Fe, Ie] = (0, D.useState)(""), [Le, Re] = (0, D.useState)(!1), [ze, Be] = (0, D.useState)(!1), [Ve, He] = (0, D.useState)("updates"), [Ue, We] = (0, D.useState)(null), [Ge, Ke] = (0, D.useState)();
	function qe(e) {
		Ke((t) => ({
			...e,
			serial: (t?.serial ?? 0) + 1
		})), We("files"), He("files");
	}
	let [Je, Ye] = (0, D.useState)(!1), [Xe, Ze] = (0, D.useState)(0), [$e, et] = (0, D.useState)(!1), [tt, rt] = (0, D.useState)(null), at = (0, D.useRef)(null), ot = (t) => {
		let n = Math.max(420, Math.floor(Math.min(window.innerWidth - 48, 1100) / 20) * 20), r = Math.max(420, Math.min(n, Math.round(t / 20) * 20));
		rt(r), e.resize(r);
	}, st = (0, D.useRef)(!1), ct = (0, D.useRef)(!1), lt = (0, D.useRef)(null), ut = (0, D.useRef)(null), dt = (0, D.useRef)(/* @__PURE__ */ new Set()), ft = Array.from(p).length, pt = t?.status === "VERIFIED_READ", mt = pt && t.canPost && e.canEdit();
	ke.current = Ae || Ne || Je || !mt;
	let ht = F ? !!I && !ue && !fe : !!p.trim() && ft <= 5e3, gt = z.length > 0 && (F ? !I && !ue && !fe : !p.trim()), _t = ht || gt, vt = t?.pinnedUpdate, yt = t ? [
		...!C && y ? [{
			...t.updates.find((e) => e.id === y.id) || y,
			focusReply: y.focusReply
		}] : [],
		...!C && vt && vt.id !== y?.id ? [t.updates.find((e) => e.id === vt.id) || vt] : [],
		...t.updates.filter((e) => C || e.id !== y?.id && e.id !== vt?.id)
	] : [];
	async function bt(t, n, r) {
		if (!e.management || P.current || ct.current || st.current || Oe.current || !e.current()) throw Error("Another update action is in progress.");
		P.current = !0, j(!0);
		try {
			return await e.management.manage(t, n, r);
		} finally {
			P.current = !1, e.current() && j(!1);
		}
	}
	function xt(t, r) {
		let i = "deleted" in t, a = (e) => e.id === t.id && !i ? {
			...e,
			...t,
			focusReply: e.focusReply
		} : r === "pin" && !i && t.management?.pinned && e.management ? {
			...e,
			management: {
				...e.management,
				pinned: !1
			}
		} : e;
		n((e) => {
			if (!e) return e;
			let n = e.updates.filter((e) => !(e.id === t.id && (i || C && !i && t.management?.bookmarked === !1))).map(a), o = r === "pin" && !i && t.management?.pinned ? t : e.pinnedUpdate?.id === t.id ? i || !i && !t.management?.pinned ? null : a(e.pinnedUpdate) : e.pinnedUpdate;
			return {
				...e,
				updates: n,
				pinnedUpdate: o,
				totalCount: i ? void 0 : e.totalCount
			};
		}), b((e) => e && (i && e.id === t.id ? null : a(e))), i && (e.onCount(""), e.load(C).then((t) => {
			e.current() && M.current === C && t.status === "VERIFIED_READ" && (n((e) => e && {
				...e,
				totalCount: t.totalCount,
				pinnedUpdate: t.pinnedUpdate,
				updates: e.updates.length ? e.updates : t.updates,
				hasMore: e.updates.length ? e.hasMore : t.hasMore
			}), e.onCount(oa(t)));
		}).catch(() => {
			e.current() && Ie("Update deleted. The total could not be refreshed.");
		}));
	}
	(0, D.useEffect)(() => {
		t?.attachmentsEnabled && e.prepareAttachmentStyle();
	}, [t?.attachmentsEnabled, e]), (0, D.useEffect)(() => () => {
		H.current && U.current && !st.current && e.cleanupAttachments(H.current).catch(() => {});
	}, [e]);
	function St(t) {
		if (!mt || ke.current || V) return [];
		ae("");
		try {
			let n = e.selectAttachments(t), r = [...te.current, ...n];
			if (r.length > 20) throw Error("Choose up to 20 files for this update.");
			return H.current ||= crypto.randomUUID(), te.current = r, B(r), n;
		} catch (e) {
			return ae(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	async function Ct(t) {
		if (!(Ae || Ne || Je || V)) {
			if (ae(""), yn(I?.document).includes(t)) ae("Remove the inline image in the editor before removing the file.");
			else {
				if (H.current && U.current) {
					if (!le.current) return;
					oe(!0);
					try {
						await e.cleanupAttachments(H.current, [t]);
					} catch {
						e.current() && ae("Pending upload could not be removed. Retry before changing the draft.");
						return;
					} finally {
						e.current() && oe(!1);
					}
				}
				e.current() && B((e) => e.filter((e) => e.id !== t));
			}
		}
	}
	(0, D.useEffect)(() => {
		t?.richEnabled && e.prepareRichStyle();
	}, [t?.richEnabled, e]), (0, D.useEffect)(() => {
		if (!F || !mt || C) return;
		let n = !0;
		return pe(!0), e.loadRichEditor().then((r) => {
			n && e.current() && we.current && (Ee.current = r.mountBoardUpdateRichEditor(we.current, {
				initialDocument: De.current,
				autoFocus: !0,
				onInsertImages: t?.attachmentsEnabled ? (e) => St(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => Sn(te.current, e),
				onMentionTrigger: t?.mentionsEnabled ? () => v((e) => e + 1) : void 0,
				disabled: ke.current,
				onChange: (t, r) => {
					n && e.current() && (L(t), de(r), (t || !r) && m(t?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					Ce(""), xe(() => e);
				}
			}), pe(!1));
		}).catch(() => {
			n && e.current() && (pe(!1), ee(!1), Ie("The formatting editor could not load. Your text is still here."));
		}), () => {
			n = !1, Ee.current?.dispose(), Ee.current = null;
		};
	}, [
		F,
		mt,
		C,
		e
	]), (0, D.useEffect)(() => Ee.current?.setDisabled(Ae || Ne || Je || !mt), [
		Ae,
		Ne,
		Je,
		mt
	]), (0, D.useEffect)(() => {
		if (!t?.socialEnabled || !e.social || Ve !== "updates" || !ut.current || !e.current()) return;
		let r = /* @__PURE__ */ new Set(), i, a = !0, o = () => {
			if (!a || !e.current() || document.visibilityState !== "visible") return;
			let t = [...r].filter((e) => !dt.current.has(e)).slice(0, 50);
			r.clear(), t.length && (t.forEach((e) => dt.current.add(e)), e.social.markSeen(t).then((t) => {
				if (!a || !e.current()) return;
				let r = new Map(t.map((e) => [e.id, e.social]));
				b((e) => {
					let t = e && r.get(e.id);
					return e?.social && t ? {
						...e,
						social: {
							...e.social,
							seenCount: t.seenCount,
							seenByMe: t.seenByMe
						}
					} : e;
				}), n((e) => {
					let t = (e) => {
						let t = r.get(e.id);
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
							let t = r.get(e.id);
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
			for (let t of e) if (t.isIntersecting) {
				let e = t.target.dataset.buSeenId;
				e && !dt.current.has(e) && r.add(e);
			}
			r.size && (i && clearTimeout(i), i = setTimeout(o, 250));
		}, {
			root: ut.current,
			threshold: .5
		});
		return ut.current.querySelectorAll("[data-bu-seen-id]").forEach((e) => s.observe(e)), () => {
			a = !1, s.disconnect(), i && clearTimeout(i);
		};
	}, [
		t?.updates.filter((e) => e.social && !e.social.seenByMe).map((e) => e.id).join(","),
		y?.id,
		vt?.id,
		t?.socialEnabled,
		Ve,
		C,
		e
	]);
	function wt(e, t, r) {
		b((n) => n?.id === e && n.social ? {
			...n,
			social: r === "reply" ? {
				...n.social,
				replyCount: t.replyCount
			} : {
				...n.social,
				reactions: t.reactions,
				myReaction: t.myReaction
			}
		} : n), n((n) => n && {
			...n,
			pinnedUpdate: n.pinnedUpdate?.id === e && n.pinnedUpdate.social ? {
				...n.pinnedUpdate,
				social: r === "reply" ? {
					...n.pinnedUpdate.social,
					replyCount: t.replyCount
				} : {
					...n.pinnedUpdate.social,
					reactions: t.reactions,
					myReaction: t.myReaction
				}
			} : n.pinnedUpdate,
			updates: n.updates.map((n) => n.id === e && n.social ? {
				...n,
				social: r === "reply" ? {
					...n.social,
					replyCount: t.replyCount
				} : {
					...n.social,
					reactions: t.reactions,
					myReaction: t.myReaction
				}
			} : n)
		});
	}
	(0, D.useEffect)(() => {
		if (!e.loadMentionTarget) return;
		let t = !0;
		return e.loadMentionTarget().then((n) => {
			t && e.current() && (b(n), n.fileAnnotation && qe(n.fileAnnotation));
		}).catch(() => {
			t && e.current() && S(!0);
		}), () => {
			t = !1;
		};
	}, [e]);
	function Tt() {
		if (!mt || Ae || Ne || Je || F || !t?.richEnabled) return;
		let e = {
			type: "doc",
			content: p.split(/\r?\n/).map((e) => ({
				type: "paragraph",
				content: e ? [{
					type: "text",
					text: e
				}] : []
			}))
		};
		De.current = e;
		try {
			L(vn(e)), de("");
		} catch {
			L(null), de(p.trim() ? "Update must contain 1–5000 characters." : "");
		}
		ee(!0);
	}
	async function Et(t, r, i) {
		if (!(!mt || !e.current() || Oe.current || st.current || ct.current || P.current || _e.has(t.id) || !t.updatedAt)) {
			Oe.current = !0, me(t.id), ge(null);
			try {
				let a = await e.toggleChecklist(t, r, i);
				if (!e.current()) return;
				n((e) => e && {
					...e,
					pinnedUpdate: e.pinnedUpdate?.id === a.id ? {
						...e.pinnedUpdate,
						...a
					} : e.pinnedUpdate,
					updates: e.updates.map((e) => e.id === a.id ? {
						...e,
						...a
					} : e)
				}), b((e) => e?.id === a.id ? {
					...e,
					...a
				} : e), ge({
					id: t.id,
					message: "Checklist updated."
				});
			} catch {
				e.current() && (ve((e) => new Set(e).add(t.id)), ge({
					id: t.id,
					message: "Checklist change not confirmed. Reopen the item to verify the saved state."
				}));
			} finally {
				Oe.current = !1, e.current() && me(null);
			}
		}
	}
	(0, D.useEffect)(() => {
		e.current() && lt.current?.focus({ preventScroll: !0 });
	}, [e]), (0, D.useEffect)(() => {
		let t = !0;
		return u(!1), Be(!1), n(null), e.load(C).then((r) => {
			t && e.current() && (n(r), r.managementEnabled && k(!0), r.status === "VERIFIED_READ" && e.onCount(oa(r)));
		}).catch(() => {
			t && e.current() && u(!0);
		}), () => {
			t = !1;
		};
	}, [
		d,
		C,
		e
	]);
	async function Dt(r) {
		if (r.preventDefault(), r.stopPropagation(), !(!mt || Je || !e.current() || st.current || ct.current || P.current || C || Ne && !z.length && !h.length || V || !_t || Oe.current)) {
			st.current = !0, je(!0), Ie("Posting update…");
			try {
				let r;
				if ((z.length || h.length) && !H.current && (H.current = crypto.randomUUID()), z.length && H.current) U.current = !0, le.current = !1, ce({
					done: 0,
					total: z.length
				}), r = await e.postFiles(p, F ? I : null, H.current, z, (t, n) => {
					e.current() && ce({
						done: t,
						total: n
					});
				}, h.map((e) => e.id));
				else if (h.length && H.current && e.postMention) r = await e.postMention(p, F ? I : null, H.current, h.map((e) => e.id));
				else if (h.length) throw Error("Mention posting unavailable");
				else r = await (F && I ? e.postRich(I) : e.post(p));
				if (!e.current()) return;
				if (r.authorId !== e.actorId) throw Error("Unexpected update author");
				let i = [r, ...t.updates.filter((e) => e.id !== r.id)], a = {
					...t,
					updates: i,
					totalCount: void 0
				};
				if (n(a), m(""), ee(!1), L(null), de(""), xe(null), B([]), g([]), ce(void 0), H.current = null, U.current = !1, le.current = !1, Pe(!1), Ie("Update posted."), t.paged) {
					e.onCount("");
					try {
						let t = await e.load(!1);
						if (!e.current()) return;
						t.status === "VERIFIED_READ" && t.totalCount !== void 0 && (n((e) => e && {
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
						}), e.onCount(t.totalCount));
					} catch {
						e.current() && Ie("Update posted. The total could not be refreshed.");
					}
				} else e.onCount(oa(a));
			} catch (t) {
				e.current() && (z.length && t?.attachmentStage === !0 ? (le.current = !0, Pe(!1), Ie("Files could not be verified. Your draft and selected files are retained; retry to continue.")) : (Pe(!0), Ie(z.length || h.length ? "Update not confirmed. Retry the same request safely or reopen the item to verify. Your draft is retained." : "Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.")));
			} finally {
				st.current = !1, e.current() && je(!1);
			}
		}
	}
	async function Ot() {
		if (t?.paged && t.hasMore && t.updates.length && e.current() && !ct.current && !st.current && !Oe.current && !P.current) {
			ct.current = !0, Re(!0), Be(!1);
			try {
				let r = await e.loadMore(t.updates[t.updates.length - 1], C);
				if (!e.current()) return;
				if (r.status !== "VERIFIED_READ" || !r.paged) throw Error("History unavailable");
				let i = new Set(t.updates.map((e) => e.id));
				if (r.updates.some((e) => i.has(e.id))) throw Error("Overlapping history page");
				let a = {
					...r,
					pinnedUpdate: t.pinnedUpdate,
					updates: [...t.updates, ...r.updates]
				};
				n(a), e.onCount(oa(a));
			} catch {
				e.current() && Be(!0);
			} finally {
				ct.current = !1, e.current() && Re(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		!$e && /* @__PURE__ */ (0, K.jsx)("div", {
			role: "separator",
			className: "bu-resize-handle",
			"aria-label": "Resize item workspace",
			"aria-orientation": "vertical",
			tabIndex: 0,
			"aria-valuemin": 420,
			"aria-valuemax": Math.max(420, Math.min(1100, window.innerWidth - 48)),
			"aria-valuenow": tt ?? Math.min(700, Math.max(540, Math.round(window.innerWidth * .52))),
			onPointerDown: (e) => {
				e.preventDefault(), e.currentTarget.focus(), e.currentTarget.setPointerCapture(e.pointerId), at.current = {
					x: e.clientX,
					width: e.currentTarget.parentElement.getBoundingClientRect().width
				};
			},
			onPointerMove: (e) => {
				at.current && ot(at.current.width + at.current.x - e.clientX);
			},
			onPointerUp: () => {
				at.current = null;
			},
			onPointerCancel: () => {
				at.current = null;
			},
			onLostPointerCapture: () => {
				at.current = null;
			},
			onKeyDown: (e) => {
				(e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.preventDefault(), ot(e.currentTarget.parentElement.getBoundingClientRect().width + (e.key === "ArrowLeft" ? 40 : -40)));
			}
		}),
		/* @__PURE__ */ (0, K.jsxs)("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ (0, K.jsx)("button", {
					ref: lt,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close item updates",
					onClick: e.close,
					children: /* @__PURE__ */ (0, K.jsx)(Vt, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ (0, K.jsx)("h2", {
					id: "board-updates-title",
					children: e.title
				}),
				/* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-icon bu-expand",
					"aria-label": $e ? "Restore side panel" : "Expand updates",
					"aria-pressed": $e,
					onClick: () => {
						e.expand(!$e), et(!$e);
					},
					children: $e ? /* @__PURE__ */ (0, K.jsx)(it, {
						size: 19,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ (0, K.jsx)(Qe, {
						size: 19,
						"aria-hidden": "true"
					})
				})
			]
		}),
		/* @__PURE__ */ (0, K.jsxs)("nav", {
			className: "bu-tabs",
			"aria-label": "Item views",
			children: [
				/* @__PURE__ */ (0, K.jsxs)("span", {
					className: "bu-tab-with-menu",
					children: [
						/* @__PURE__ */ (0, K.jsxs)("button", {
							type: "button",
							"aria-pressed": Ve === "updates",
							onClick: () => He("updates"),
							children: [
								/* @__PURE__ */ (0, K.jsx)(nt, {
									size: 17,
									"aria-hidden": "true"
								}),
								" Updates",
								pt && /* @__PURE__ */ (0, K.jsx)("span", {
									className: "bu-tab-count",
									children: oa(t)
								})
							]
						}),
						O && /* @__PURE__ */ (0, K.jsx)("button", {
							type: "button",
							className: "bu-tab-menu-button",
							"aria-label": "Updates view options",
							"aria-haspopup": "menu",
							"aria-expanded": T,
							onClick: () => E((e) => !e),
							children: /* @__PURE__ */ (0, K.jsx)(be, {
								size: 16,
								"aria-hidden": "true"
							})
						}),
						O && T && /* @__PURE__ */ (0, K.jsxs)("div", {
							className: "bu-tab-menu",
							"data-aps-dark-skip": "",
							role: "menu",
							"aria-label": "Show updates",
							children: [/* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": !C,
								disabled: Ae || Je || Le || A || !!W || Ne,
								onClick: () => {
									E(!1), He("updates"), w(!1);
								},
								children: "All updates"
							}), /* @__PURE__ */ (0, K.jsx)("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": C,
								disabled: Ae || Je || Le || A || !!W || Ne,
								onClick: () => {
									E(!1), He("updates"), I && (De.current = I.document), w(!0);
								},
								children: "Bookmarked updates"
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					"aria-pressed": Ve === "files",
					onClick: () => {
						We("files"), He("files");
					},
					children: [/* @__PURE__ */ (0, K.jsx)(Me, {
						size: 17,
						"aria-hidden": "true"
					}), " Files"]
				}),
				/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					"aria-pressed": Ve === "activity",
					onClick: () => {
						We("activity"), He("activity");
					},
					children: [/* @__PURE__ */ (0, K.jsx)(N, {
						size: 17,
						"aria-hidden": "true"
					}), " Activity Log"]
				}),
				/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					"aria-pressed": Ve === "details",
					onClick: () => He("details"),
					children: [/* @__PURE__ */ (0, K.jsx)(R, {
						size: 17,
						"aria-hidden": "true"
					}), " Item details"]
				})
			]
		}),
		(e.scheduling || e.subscribeItem && typeof t?.itemSubscription == "boolean") && /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-schedule-strip",
			children: [
				e.scheduling && /* @__PURE__ */ (0, K.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": Ve === "scheduled",
					disabled: Je,
					onClick: () => He(Ve === "scheduled" ? "updates" : "scheduled"),
					children: "Scheduled & reminders"
				}),
				e.subscribeItem && typeof t?.itemSubscription == "boolean" && /* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": t.itemSubscription,
					disabled: r || Ae || Le || A,
					onClick: () => void c(!t.itemSubscription),
					children: [
						t.itemSubscription ? /* @__PURE__ */ (0, K.jsx)(ne, { size: 16 }) : /* @__PURE__ */ (0, K.jsx)(ie, { size: 16 }),
						" ",
						t.itemSubscription ? "Unfollow item" : "Follow item"
					]
				}),
				a && /* @__PURE__ */ (0, K.jsx)("span", {
					className: "bu-feedback",
					role: "status",
					children: a
				})
			]
		}),
		/* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-scroll",
			ref: ut,
			"data-board-updates-scroll": !0,
			children: [
				Ve === "scheduled" && e.scheduling && /* @__PURE__ */ (0, K.jsx)(ur, {
					callbacks: e.scheduling,
					openUpdate: e.openUpdate,
					refreshKey: Xe
				}),
				Ue && /* @__PURE__ */ (0, K.jsx)(ra, {
					target: Ge,
					tab: Ue,
					visible: Ve === "files" || Ve === "activity",
					load: e.loadWorkspace,
					upload: e.uploadWorkspaceFiles,
					comments: e.fileComments ? {
						...e.fileComments,
						onChanged: () => f((e) => e + 1)
					} : void 0,
					read: (t) => e.readWorkspaceFiles(t.map((e) => {
						let t = yt.flatMap((e) => e.attachments ?? []).find((t) => t.id === e.id && t.storagePath === e.storagePath && t.sizeBytes === e.sizeBytes);
						return t && !e.sha256 ? {
							...e,
							sha256: t.sha256
						} : e;
					})),
					current: e.current,
					canEdit: e.canEdit,
					openUpdate: e.openUpdate && e.boardId && e.itemId ? (t) => e.openUpdate(e.boardId, e.itemId, t) : void 0
				}),
				/* @__PURE__ */ (0, K.jsxs)("section", {
					"aria-label": "Item details",
					hidden: Ve !== "details",
					children: [/* @__PURE__ */ (0, K.jsx)("dl", {
						className: "bu-details",
						children: e.details.map((e) => /* @__PURE__ */ (0, K.jsxs)("div", { children: [/* @__PURE__ */ (0, K.jsx)("dt", { children: e.label }), /* @__PURE__ */ (0, K.jsx)("dd", { children: e.value })] }, e.label))
					}), e.notes && /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-notes",
						children: [/* @__PURE__ */ (0, K.jsx)("h3", { children: "Notes" }), /* @__PURE__ */ (0, K.jsx)("p", { children: e.notes })]
					})]
				}),
				/* @__PURE__ */ (0, K.jsx)("section", {
					"aria-label": "Item updates",
					hidden: Ve !== "updates",
					children: l ? /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-state",
						role: "status",
						children: [
							/* @__PURE__ */ (0, K.jsx)("h3", { children: "Updates could not be loaded" }),
							/* @__PURE__ */ (0, K.jsx)("p", { children: "Check the connection and retry." }),
							/* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								onClick: () => f((e) => e + 1),
								children: "Retry"
							})
						]
					}) : t ? pt ? /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
						mt && !C ? /* @__PURE__ */ (0, K.jsxs)("form", {
							className: "bu-composer",
							onSubmit: Dt,
							"aria-label": "New update",
							children: [
								F ? /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
									fe && /* @__PURE__ */ (0, K.jsx)("p", {
										role: "status",
										children: "Loading formatting editor…"
									}),
									/* @__PURE__ */ (0, K.jsx)("div", { ref: we }),
									ue && /* @__PURE__ */ (0, K.jsx)("p", {
										role: "alert",
										className: "bu-feedback",
										children: ue
									}),
									ye && /* @__PURE__ */ (0, K.jsxs)("div", {
										className: "bu-rich-link",
										children: [
											/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Link address ", /* @__PURE__ */ (0, K.jsx)("input", {
												type: "url",
												value: Se,
												onChange: (e) => Ce(e.target.value)
											})] }),
											/* @__PURE__ */ (0, K.jsx)("button", {
												type: "button",
												className: "bu-secondary",
												disabled: !Se.trim(),
												onClick: () => {
													ye(Se.trim()) ? (xe(null), Ce("")) : Ie("Enter a valid http, https or mailto link.");
												},
												children: "Apply link"
											}),
											/* @__PURE__ */ (0, K.jsx)("button", {
												type: "button",
												className: "bu-secondary",
												onClick: () => xe(null),
												children: "Cancel"
											})
										]
									})
								] }) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [/* @__PURE__ */ (0, K.jsx)("label", {
									htmlFor: "board-update-body",
									className: "bu-sr",
									children: "Write an update"
								}), /* @__PURE__ */ (0, K.jsx)("textarea", {
									ref: Te,
									onClick: () => {
										t.richEnabled && Tt();
									},
									id: "board-update-body",
									name: "body",
									value: p,
									placeholder: "Write an update and mention others with @",
									readOnly: Ae || Ne || Je,
									onChange: (e) => {
										let n = e.target.value;
										t.mentionsEnabled && /(^|\s)@$/.test(n) && !p.endsWith("@") ? (m(n.slice(0, -1)), v((e) => e + 1)) : m(n);
									},
									maxLength: 1e4
								})] }),
								(!F || t.mentionsEnabled && e.mentionDirectory || t.attachmentsEnabled) && /* @__PURE__ */ (0, K.jsxs)("div", {
									className: "bu-composer-tools",
									role: "group",
									"aria-label": "Update composer tools",
									children: [
										!F && t.richEnabled && /* @__PURE__ */ (0, K.jsxs)("button", {
											type: "button",
											className: "bu-secondary bu-format-trigger",
											title: "Format update",
											onClick: Tt,
											disabled: Ae || Ne || Je,
											children: [/* @__PURE__ */ (0, K.jsx)(Pt, {
												size: 16,
												"aria-hidden": "true"
											}), /* @__PURE__ */ (0, K.jsx)("span", {
												className: "bu-tool-label",
												children: "Format update"
											})]
										}),
										!F && /* @__PURE__ */ (0, K.jsx)(Nn, {
											disabled: Ae || Ne || Je,
											label: "Update emojis",
											choose: (e) => {
												let t = Te.current?.selectionStart ?? p.length, n = Te.current?.selectionEnd ?? t;
												m(p.slice(0, t) + e + p.slice(n)), requestAnimationFrame(() => {
													Te.current?.focus(), Te.current?.setSelectionRange(t + e.length, t + e.length);
												});
											}
										}),
										t.mentionsEnabled && e.mentionDirectory && /* @__PURE__ */ (0, K.jsx)(fr, {
											people: h,
											onChange: g,
											find: e.mentionDirectory,
											disabled: Ae || Ne || Je,
											trigger: _
										}),
										t.attachmentsEnabled && /* @__PURE__ */ (0, K.jsx)(An, {
											files: z,
											busy: Ae || Ne || Je || V,
											progress: se,
											onChoose: St,
											onRemove: (e) => void Ct(e)
										})
									]
								}),
								re && /* @__PURE__ */ (0, K.jsx)("p", {
									role: "alert",
									className: "bu-feedback",
									children: re
								}),
								/* @__PURE__ */ (0, K.jsxs)("div", {
									className: "bu-composer-footer",
									children: [
										ft > 4e3 && /* @__PURE__ */ (0, K.jsxs)("span", {
											className: "bu-counter",
											role: ft > 5e3 ? "alert" : void 0,
											children: [
												ft.toLocaleString("en-PH"),
												" / 5,000",
												ft > 5e3 ? " — reduce to 5,000 characters" : ""
											]
										}),
										/* @__PURE__ */ (0, K.jsx)("button", {
											className: "bu-primary",
											type: "submit",
											disabled: Ae || Je || Le || A || Ne && !z.length && !h.length || V || !!W || !_t,
											children: Ae ? "Posting…" : Ne && (z.length || h.length) ? "Retry same post" : "Update"
										}),
										e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ (0, K.jsxs)("div", {
											className: "bu-composer-scheduling",
											children: [/* @__PURE__ */ (0, K.jsx)(lr, {
												kind: "post",
												callbacks: e.scheduling,
												disabled: Ae || Ne || V || !e.scheduling.mediaEnabled && !!z.length || !_t && !Je,
												onLock: Ye,
												build: (t, n) => ({
													id: t,
													dueAt: n,
													boardId: e.boardId,
													itemId: e.itemId,
													kind: "post",
													targetUpdateId: null,
													body: F && I ? I.plainText : p.trim() || "Attached files (" + z.length + ")",
													richContent: F && I ? {
														version: 1,
														document: I.document
													} : null,
													recipients: h.map((e) => e.id),
													...z.length ? { selectedFiles: [...z] } : {}
												}),
												onReceipt: () => {
													let t = H.current;
													t && U.current && le.current && e.cleanupAttachments(t).catch(() => {
														e.current() && Ie("Update scheduled; previous abandoned upload cleanup could not be verified.");
													}), m(""), ee(!1), L(null), de(""), g([]), xe(null), B([]), te.current = [], ce(void 0), H.current = null, U.current = !1, le.current = !1, Ie("Update scheduled."), Ze((e) => e + 1);
												}
											}), !!z.length && !e.scheduling.mediaEnabled && /* @__PURE__ */ (0, K.jsx)("small", { children: "Post attachments now; scheduled media is not available." })]
										})
									]
								}),
								Fe && /* @__PURE__ */ (0, K.jsx)("p", {
									className: "bu-feedback",
									role: "status",
									"aria-live": "polite",
									children: Fe
								})
							]
						}) : mt ? null : /* @__PURE__ */ (0, K.jsx)("p", {
							className: "bu-view-only",
							children: "You can view updates in this board."
						}),
						t.hasMore && !t.paged && /* @__PURE__ */ (0, K.jsx)("p", {
							className: "bu-window",
							children: "Showing the latest 50 updates. Earlier history is not available yet."
						}),
						x && !C && /* @__PURE__ */ (0, K.jsx)("p", {
							role: "status",
							className: "bu-feedback",
							children: "Linked update could not be opened. The signed item history is available below."
						}),
						y && !C && /* @__PURE__ */ (0, K.jsx)("p", {
							className: "bu-view-only",
							children: "Linked update is highlighted first."
						}),
						yt.length === 0 ? /* @__PURE__ */ (0, K.jsxs)("div", {
							className: "bu-state bu-empty",
							children: [
								/* @__PURE__ */ (0, K.jsx)("div", {
									className: "bu-empty-icon",
									children: /* @__PURE__ */ (0, K.jsx)(nt, {
										size: 34,
										"aria-hidden": "true"
									})
								}),
								/* @__PURE__ */ (0, K.jsx)("h3", { children: C ? "No bookmarked updates" : "No updates yet" }),
								/* @__PURE__ */ (0, K.jsx)("p", { children: C ? "Bookmark an update to find it here." : mt ? "Share progress, mention a teammate, or upload a file to get things moving" : "No updates have been posted on this item." })
							]
						}) : /* @__PURE__ */ (0, K.jsx)("ol", {
							className: "bu-feed",
							children: yt.map((n) => {
								let r = e.authorNames[n.authorId] || (n.authorId === e.actorId ? "You" : "Board member"), i = new Date(n.createdAt), a = n.richContent ? /* @__PURE__ */ (0, K.jsx)(Dn, {
									document: n.richContent.document,
									body: n.body,
									resolveImage: (t) => xn(n.attachments, t, e.social?.previewAttachment),
									toggle: mt && !Ae && !Le && !A && !W && !_e.has(n.id) && n.updatedAt ? (e, t) => void Et(n, e, t) : void 0
								}) : /* @__PURE__ */ (0, K.jsx)("p", {
									className: "bu-body",
									children: n.body
								});
								return /* @__PURE__ */ (0, K.jsxs)("li", {
									className: "bu-card" + (y?.id === n.id ? " bu-mention-focus" : ""),
									children: [
										/* @__PURE__ */ (0, K.jsxs)("div", {
											className: "bu-card-header",
											"data-bu-seen-id": n.social && !n.social.seenByMe ? n.id : void 0,
											children: [/* @__PURE__ */ (0, K.jsx)("span", {
												className: "bu-avatar",
												"aria-hidden": "true",
												children: aa(r)
											}), /* @__PURE__ */ (0, K.jsxs)("div", { children: [
												/* @__PURE__ */ (0, K.jsx)("strong", { children: r }),
												/* @__PURE__ */ (0, K.jsx)("time", {
													dateTime: n.createdAt,
													title: ia.format(i),
													children: ia.format(i)
												}),
												n.updatedAt && Date.parse(n.updatedAt) > Date.parse(n.createdAt) && /* @__PURE__ */ (0, K.jsx)("small", {
													className: "bu-updated-label",
													title: ia.format(new Date(n.updatedAt)),
													children: "Updated"
												})
											] })]
										}),
										n.management && e.management && t.managementEnabled ? /* @__PURE__ */ (0, K.jsx)(_r, {
											entry: n,
											callbacks: {
												...e.management,
												manage: bt
											},
											current: e.current,
											canEdit: mt,
											locked: Ae || Le || A || !!W,
											loadRichEditor: e.loadRichEditor,
											resolveImage: (t) => xn(n.attachments, t, e.social?.previewAttachment),
											onReceipt: xt,
											children: a
										}) : a,
										n.fileAnnotation && /* @__PURE__ */ (0, K.jsxs)("button", {
											type: "button",
											className: "bu-secondary",
											onClick: () => qe(n.fileAnnotation),
											children: [
												/* @__PURE__ */ (0, K.jsx)(Me, { size: 16 }),
												" Open annotated file: ",
												n.fileAnnotation.fileName
											]
										}),
										/* @__PURE__ */ (0, K.jsx)(dr, { people: n.mentions }),
										!!n.attachments?.length && /* @__PURE__ */ (0, K.jsx)(jn, {
											files: n.attachments,
											onDownload: e.downloadAttachment
										}),
										n.social && e.social && /* @__PURE__ */ (0, K.jsx)(gr, {
											id: n.id,
											summary: n.social,
											callbacks: {
												...e.social,
												mentionDirectory: t.mentionsEnabled ? e.social.mentionDirectory : void 0
											},
											focusReply: n.focusReply,
											scheduling: e.scheduling,
											boardId: e.boardId,
											itemId: e.itemId,
											loadRichEditor: e.loadRichEditor,
											downloadAttachment: e.downloadAttachment,
											canPost: mt,
											authorNames: e.authorNames,
											actorId: e.actorId,
											current: e.current,
											onSummary: (e, t) => wt(n.id, e, t)
										}),
										e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ (0, K.jsx)("div", {
											className: "bu-card-reminder",
											children: /* @__PURE__ */ (0, K.jsx)(lr, {
												kind: "reminder",
												callbacks: e.scheduling,
												build: (t, r) => ({
													id: t,
													dueAt: r,
													boardId: e.boardId,
													itemId: e.itemId,
													kind: "reminder",
													targetUpdateId: n.id,
													body: null,
													richContent: null,
													recipients: []
												}),
												onReceipt: () => Ze((e) => e + 1)
											})
										}),
										he?.id === n.id && /* @__PURE__ */ (0, K.jsx)("p", {
											role: "status",
											className: "bu-feedback",
											children: he.message
										})
									]
								}, n.id);
							})
						}),
						t.paged && t.hasMore && /* @__PURE__ */ (0, K.jsxs)("div", {
							className: "bu-state",
							children: [/* @__PURE__ */ (0, K.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								disabled: Le || Ae || A || !!W,
								onClick: Ot,
								children: Le ? "Loading earlier updates…" : ze ? "Retry earlier updates" : "Load earlier updates"
							}), ze && /* @__PURE__ */ (0, K.jsx)("p", {
								role: "status",
								children: "Earlier updates could not be loaded. Your current history and draft are unchanged."
							})]
						})
					] }) : /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-state",
						children: [/* @__PURE__ */ (0, K.jsx)("h3", { children: "Updates unavailable" }), /* @__PURE__ */ (0, K.jsx)("p", { children: "Signed updates are not available for this item." })]
					}) : /* @__PURE__ */ (0, K.jsxs)("div", {
						className: "bu-state",
						role: "status",
						"aria-live": "polite",
						children: [/* @__PURE__ */ (0, K.jsx)("span", {
							className: "bu-skeleton",
							"aria-hidden": "true"
						}), /* @__PURE__ */ (0, K.jsx)("p", { children: "Loading signed updates…" })]
					})
				})
			]
		})
	] });
}
// frontend/board/collaboration/ui/BoardUpdateFeed.tsx
var ca = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), la = [
	["all", "All updates"],
	["subscribed", "Subscribed"],
	["unread", "Unread"],
	["mentioned", "Mentioned"],
	["bookmarked", "Bookmarked"],
	["scheduled", "Scheduled & reminders"]
];
function ua({ row: e, props: t, busy: n, mark: r, summarize: i, follow: a }) {
	let o = (0, D.useMemo)(() => t.actions?.(e), [
		t.actions,
		e.id,
		e.boardId,
		e.itemId,
		e.canPost
	]);
	return /* @__PURE__ */ (0, K.jsxs)("li", {
		className: "bu-card bu-workspace-feed-card",
		"data-feed-update": e.id,
		children: [
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-card-header",
				children: [
					/* @__PURE__ */ (0, K.jsx)("span", {
						className: "bu-avatar",
						"aria-hidden": "true",
						children: e.authorName.split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
					}),
					/* @__PURE__ */ (0, K.jsxs)("div", { children: [/* @__PURE__ */ (0, K.jsx)("strong", { children: e.authorName }), /* @__PURE__ */ (0, K.jsx)("time", { children: ca.format(new Date(e.createdAt)) })] }),
					e.bookmarked && /* @__PURE__ */ (0, K.jsx)(V, {
						size: 16,
						"aria-label": "Bookmarked"
					})
				]
			}),
			/* @__PURE__ */ (0, K.jsxs)("button", {
				className: "bu-feed-location",
				type: "button",
				onClick: () => t.open(e.boardId, e.itemId, e.id),
				children: [
					e.boardName,
					" / ",
					e.itemTitle
				]
			}),
			e.richContent ? /* @__PURE__ */ (0, K.jsx)(Dn, {
				document: e.richContent.document,
				body: e.body,
				resolveImage: (t) => xn(e.attachments, t, o?.preview)
			}) : /* @__PURE__ */ (0, K.jsx)("p", {
				className: "bu-body",
				children: e.body
			}),
			/* @__PURE__ */ (0, K.jsx)(dr, { people: e.mentions }),
			!!e.attachments?.length && o && /* @__PURE__ */ (0, K.jsx)(jn, {
				files: e.attachments,
				onDownload: o.download
			}),
			e.social && o && t.actorId && t.loadRichEditor && /* @__PURE__ */ (0, K.jsx)(gr, {
				id: e.id,
				summary: e.social,
				callbacks: o.social,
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
				onSummary: (t, n) => i(e.id, t, n),
				loadRichEditor: t.loadRichEditor,
				downloadAttachment: o.download
			}),
			/* @__PURE__ */ (0, K.jsxs)("div", {
				className: "bu-feed-actions",
				children: [
					/* @__PURE__ */ (0, K.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => t.open(e.boardId, e.itemId, e.id),
						children: [/* @__PURE__ */ (0, K.jsx)(nt, { size: 16 }), " Open update"]
					}),
					typeof e.itemSubscription == "boolean" && t.subscribeItem && /* @__PURE__ */ (0, K.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						"aria-pressed": e.itemSubscription,
						disabled: n,
						onClick: () => a(e, !e.itemSubscription),
						children: [
							e.itemSubscription ? /* @__PURE__ */ (0, K.jsx)(ne, { size: 16 }) : /* @__PURE__ */ (0, K.jsx)(ie, { size: 16 }),
							" ",
							e.itemSubscription ? "Unfollow item" : "Follow item"
						]
					}),
					/* @__PURE__ */ (0, K.jsxs)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: n,
						onClick: () => r(e, !e.read),
						children: [
							/* @__PURE__ */ (0, K.jsx)(de, { size: 16 }),
							" ",
							e.read ? "Mark unread" : "Mark read"
						]
					})
				]
			})
		]
	});
}
function da(e) {
	let [t, n] = (0, D.useState)("all"), [r, i] = (0, D.useState)([]), [a, o] = (0, D.useState)(!1), [s, c] = (0, D.useState)(null), [l, u] = (0, D.useState)(null), [d, f] = (0, D.useState)(!1), [p, m] = (0, D.useState)(!0), [h, g] = (0, D.useState)(""), [_, v] = (0, D.useState)(0), [y, b] = (0, D.useState)(!1), [x, S] = (0, D.useState)(null), [C, w] = (0, D.useState)(""), T = (0, D.useRef)(0), E = (0, D.useRef)(!1), O = (0, D.useRef)(!0), k = (0, D.useRef)(null);
	(0, D.useEffect)(() => (O.current = !0, k.current?.focus(), () => {
		O.current = !1;
	}), []), (0, D.useEffect)(() => {
		let n = ++T.current;
		i([]), o(!1), g(""), S(null), w(""), t === "scheduled" ? m(!1) : (m(!0), e.load(t, void 0, s).then((t) => {
			e.current() && n === T.current && (i(t.items), o(t.hasMore), u(t));
		}).catch(() => {
			e.current() && n === T.current && g("Update Feed could not be loaded.");
		}).finally(() => {
			e.current() && n === T.current && m(!1);
		}));
	}, [
		t,
		_,
		s,
		e
	]);
	function A(e, t, n) {
		i((r) => r.map((r) => r.id === e && r.social ? {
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
	async function j() {
		if (t === "scheduled" || !a || E.current || !r.length) return;
		let n = T.current;
		E.current = !0, b(!0), g("");
		try {
			let a = await e.load(t, r.at(-1), s);
			if (!e.current() || n !== T.current) return;
			if (a.items.some((e) => r.some((t) => t.id === e.id))) throw Error("Overlapping page.");
			i((e) => [...e, ...a.items]), o(a.hasMore), u(a);
		} catch {
			O.current && e.current() && g("Earlier updates could not be loaded. Retry.");
		} finally {
			E.current = !1, O.current && e.current() && b(!1);
		}
	}
	async function M(n) {
		if (t !== "scheduled" && l?.interactive) try {
			let r = await e.load(t, void 0, s);
			e.current() && n === T.current && u(r);
		} catch {
			e.current() && n === T.current && (u((e) => e ? {
				...e,
				unreadCount: void 0,
				filterUnreadCount: void 0
			} : null), g("Read status saved; unread counts could not be refreshed."));
		}
	}
	async function N(n, r) {
		if (E.current || !e.current()) return;
		let a = T.current;
		E.current = !0, b(!0), g("");
		try {
			let o = await e.mark(n, r);
			if (!e.current() || a !== T.current) return;
			t === "unread" && o ? (i((e) => e.filter((e) => e.id !== n.id)), S(n)) : t === "unread" && !o ? (i((e) => [{
				...n,
				read: !1
			}, ...e.filter((e) => e.id !== n.id)].sort((e, t) => Date.parse(t.createdAt) - Date.parse(e.createdAt) || (BigInt(e.id) < BigInt(t.id) ? 1 : -1))), S(null)) : (i((e) => e.map((e) => e.id === n.id ? {
				...e,
				read: o
			} : e)), S(o ? n : null)), await M(a);
		} catch {
			O.current && e.current() && g("Read status not confirmed. Retry.");
		} finally {
			E.current = !1, O.current && e.current() && b(!1);
		}
	}
	async function P() {
		if (t === "scheduled" || !l?.interactive || !e.markAll || E.current || !e.current()) return;
		let n = T.current;
		E.current = !0, b(!0), g("");
		try {
			let r = await e.markAll(t, s, l);
			if (!e.current() || n !== T.current) return;
			w(r + " updates marked as read.");
			let a = Date.parse(l.cutoffAt ?? ""), o = BigInt(l.cutoffId ?? "0"), c = (e) => Date.parse(e.createdAt) <= a && BigInt(e.id) <= o;
			i((e) => t === "unread" ? e.filter((e) => !c(e)) : e.map((e) => c(e) ? {
				...e,
				read: !0
			} : e)), S(null), await M(n);
		} catch {
			O.current && e.current() && g("Mark all as read was not confirmed. Retry.");
		} finally {
			E.current = !1, O.current && e.current() && b(!1);
		}
	}
	async function F(t) {
		if (e.subscribe && !E.current && e.current()) {
			E.current = !0, b(!0), g("");
			try {
				await e.subscribe(t.id, !t.subscribed), e.current() && v((e) => e + 1);
			} catch {
				e.current() && g("Subscription change not confirmed. Retry.");
			} finally {
				E.current = !1, O.current && e.current() && b(!1);
			}
		}
	}
	async function ee(n, r) {
		if (!e.subscribeItem || E.current || !e.current()) return;
		let a = T.current;
		E.current = !0, b(!0), g("");
		try {
			let o = await e.subscribeItem(n, r);
			if (!e.current() || a !== T.current) return;
			i((e) => e.filter((e) => t !== "subscribed" || o || e.itemId !== n.itemId).map((e) => e.itemId === n.itemId ? {
				...e,
				itemSubscription: o
			} : e)), await M(a), w(o ? "Item followed." : "Item unfollowed.");
		} catch {
			e.current() && g("Item subscription not confirmed. Retry.");
		} finally {
			E.current = !1, O.current && e.current() && b(!1);
		}
	}
	let I = l?.interactive === !0;
	return /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
		/* @__PURE__ */ (0, K.jsxs)("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ (0, K.jsx)("button", {
					ref: k,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close Update Feed",
					onClick: e.close,
					children: /* @__PURE__ */ (0, K.jsx)(Vt, { size: 20 })
				}),
				/* @__PURE__ */ (0, K.jsx)("h2", {
					id: "board-update-feed-title",
					children: "Update Feed"
				}),
				I && l.unreadCount !== void 0 && /* @__PURE__ */ (0, K.jsx)("span", {
					className: "bu-feed-badge",
					"aria-live": "polite",
					"aria-label": l.unreadCount + " unread updates",
					children: l.unreadCount
				}),
				/* @__PURE__ */ (0, K.jsx)("button", {
					className: "bu-icon",
					type: "button",
					"aria-label": "Refresh Update Feed",
					disabled: y,
					onClick: () => v((e) => e + 1),
					children: /* @__PURE__ */ (0, K.jsx)(St, { size: 18 })
				})
			]
		}),
		/* @__PURE__ */ (0, K.jsx)("nav", {
			className: "bu-feed-tabs",
			"aria-label": "Update Feed filters",
			children: la.filter(([e]) => e !== "subscribed" || I).map(([e, r]) => /* @__PURE__ */ (0, K.jsxs)("button", {
				className: "bu-secondary",
				type: "button",
				"aria-pressed": t === e,
				disabled: y,
				onClick: () => n(e),
				children: [
					e === "scheduled" && /* @__PURE__ */ (0, K.jsx)(me, { size: 16 }),
					" ",
					r
				]
			}, e))
		}),
		I && t !== "scheduled" && /* @__PURE__ */ (0, K.jsxs)("div", {
			className: "bu-feed-controls",
			children: [
				/* @__PURE__ */ (0, K.jsxs)("label", { children: ["Board ", /* @__PURE__ */ (0, K.jsxs)("select", {
					"aria-label": "Filter by Board",
					value: s ?? "",
					disabled: y || p,
					onChange: (e) => c(e.target.value || null),
					children: [/* @__PURE__ */ (0, K.jsx)("option", {
						value: "",
						children: "All accessible Boards"
					}), l.boards?.map((e) => /* @__PURE__ */ (0, K.jsxs)("option", {
						value: e.id,
						children: [
							e.name,
							" (",
							e.unreadCount,
							")"
						]
					}, e.id))]
				})] }),
				/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-expanded": d,
					disabled: y,
					onClick: () => f((e) => !e),
					children: [/* @__PURE__ */ (0, K.jsx)(At, { size: 16 }), " Feed settings"]
				}),
				/* @__PURE__ */ (0, K.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					disabled: y || p || !l.filterUnreadCount || l.filterUnreadCount === "0",
					onClick: () => void P(),
					children: [/* @__PURE__ */ (0, K.jsx)(le, { size: 16 }), " Mark all as read"]
				})
			]
		}),
		I && d && t !== "scheduled" && /* @__PURE__ */ (0, K.jsxs)("section", {
			className: "bu-feed-settings",
			"aria-label": "Board subscriptions",
			children: [/* @__PURE__ */ (0, K.jsx)("p", { children: "Follow Boards in your personal feed. Access stays unchanged." }), l.boards?.map((e) => /* @__PURE__ */ (0, K.jsxs)("label", { children: [/* @__PURE__ */ (0, K.jsx)("input", {
				type: "checkbox",
				checked: e.subscribed,
				disabled: y || p,
				onChange: () => void F(e)
			}), e.name] }, e.id))]
		}),
		/* @__PURE__ */ (0, K.jsx)("div", {
			className: "bu-scroll",
			children: t === "scheduled" ? /* @__PURE__ */ (0, K.jsx)(ur, {
				callbacks: e.schedules,
				openUpdate: e.open,
				refreshKey: _
			}) : p ? /* @__PURE__ */ (0, K.jsx)("div", {
				className: "bu-state",
				role: "status",
				children: "Loading signed Update Feed…"
			}) : /* @__PURE__ */ (0, K.jsxs)(K.Fragment, { children: [
				h && /* @__PURE__ */ (0, K.jsxs)("div", {
					role: "status",
					className: "bu-state",
					children: [h, /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => v((e) => e + 1),
						children: "Retry"
					})]
				}),
				C && /* @__PURE__ */ (0, K.jsx)("p", {
					role: "status",
					className: "bu-feedback",
					children: C
				}),
				x && /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-feed-undo",
					role: "status",
					children: ["Update marked as read. ", /* @__PURE__ */ (0, K.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y,
						onClick: () => void N(x, !1),
						children: "Undo"
					})]
				}),
				!r.length && !h ? /* @__PURE__ */ (0, K.jsxs)("div", {
					className: "bu-state bu-empty",
					children: [
						/* @__PURE__ */ (0, K.jsx)(nt, { size: 32 }),
						/* @__PURE__ */ (0, K.jsxs)("h3", { children: [
							"No ",
							t === "all" ? "" : t + " ",
							"updates"
						] }),
						/* @__PURE__ */ (0, K.jsx)("p", { children: "Updates from Boards you can access appear here." })
					]
				}) : /* @__PURE__ */ (0, K.jsx)("ol", {
					className: "bu-feed",
					children: r.map((t) => /* @__PURE__ */ (0, K.jsx)(ua, {
						row: t,
						props: e,
						busy: y,
						mark: (e, t) => void N(e, t),
						summarize: A,
						follow: (e, t) => void ee(e, t)
					}, t.id))
				}),
				a && /* @__PURE__ */ (0, K.jsx)("button", {
					className: "bu-secondary",
					type: "button",
					disabled: y,
					onClick: () => void j(),
					children: y ? "Loading…" : "Load earlier updates"
				})
			] })
		})
	] });
}
// frontend/board/inline/ui/mount.tsx
function fa(e, t) {
	let n = (0, Gt.createRoot)(e);
	return (0, Wt.flushSync)(() => n.render(/* @__PURE__ */ (0, K.jsx)($t, { ...t }))), e.dataset.boardInlineReactReady = "true", () => {
		n.unmount(), delete e.dataset.boardInlineReactReady;
	};
}
function pa(e, t) {
	let n = (0, Gt.createRoot)(e);
	return (0, Wt.flushSync)(() => n.render(/* @__PURE__ */ (0, K.jsx)(sa, { ...t }))), () => n.unmount();
}
function ma(e, t) {
	let n = (0, Gt.createRoot)(e);
	return (0, Wt.flushSync)(() => n.render(/* @__PURE__ */ (0, K.jsx)(da, { ...t }))), () => n.unmount();
}
export { fa as mountBoardInlineReact, ma as mountBoardUpdateFeedReact, pa as mountBoardUpdatesReact };
