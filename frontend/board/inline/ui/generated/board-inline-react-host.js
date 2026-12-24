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
	function I(e) {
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
	var L = typeof reportError == "function" ? reportError : function(e) {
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
	function ee(e) {
		var t = T.T, n = {};
		n.types = t === null ? null : t.types, T.T = n;
		try {
			var r = e(), i = T.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(w, L);
		} catch (e) {
			L(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), T.T = t;
		}
	}
	function R(e) {
		var t = T.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else ee(R.bind(null, e));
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
			_init: I
		};
	}, e.memo = function(e, t) {
		return {
			$$typeof: u,
			type: e,
			compare: t === void 0 ? null : t
		};
	}, e.startTransition = ee, e.unstable_useCacheRefresh = function() {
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
	var D = Object.assign, O = Symbol.for("react.element"), k = Symbol.for("react.transitional.element"), A = Symbol.for("react.portal"), j = Symbol.for("react.fragment"), M = Symbol.for("react.strict_mode"), N = Symbol.for("react.profiler"), P = Symbol.for("react.consumer"), F = Symbol.for("react.context"), I = Symbol.for("react.forward_ref"), L = Symbol.for("react.suspense"), ee = Symbol.for("react.suspense_list"), R = Symbol.for("react.memo"), z = Symbol.for("react.lazy"), B = Symbol.for("react.activity"), te = Symbol.for("react.legacy_hidden"), ne = Symbol.for("react.memo_cache_sentinel"), re = Symbol.for("react.view_transition"), ie = Symbol.for("react.recoverable"), ae = Symbol.iterator;
	function oe(e) {
		return typeof e != "object" || !e ? null : (e = ae && e[ae] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var se = Symbol.for("react.client.reference");
	function ce(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === se ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case j: return "Fragment";
			case N: return "Profiler";
			case M: return "StrictMode";
			case L: return "Suspense";
			case ee: return "SuspenseList";
			case B: return "Activity";
			case re: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case A: return "Portal";
			case F: return e.displayName || "Context";
			case P: return (e._context.displayName || "Context") + ".Consumer";
			case I:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case R: return t = e.displayName || null, t === null ? ce(e.type) || "Memo" : t;
			case z:
				t = e._payload, e = e._init;
				try {
					return ce(e(t));
				} catch {}
		}
		return null;
	}
	var le = Array.isArray, V = n.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, H = r.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, ue = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, de = [], fe = -1;
	function pe(e) {
		return { current: e };
	}
	function me(e) {
		0 > fe || (e.current = de[fe], de[fe] = null, fe--);
	}
	function U(e, t) {
		fe++, de[fe] = e.current, e.current = t;
	}
	var he = pe(null), ge = pe(null), _e = pe(null), ve = pe(null);
	function ye(e, t) {
		switch (U(_e, t), U(ge, e), U(he, null), t.nodeType) {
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
		me(he), U(he, e);
	}
	function be() {
		me(he), me(ge), me(_e);
	}
	function xe(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, U(ve, e)), t = he.current;
		var n = dp(t, e.type);
		t !== n && (U(ge, e), U(he, n));
	}
	function Se(e) {
		ge.current === e && (me(he), me(ge)), ve.current === e && (me(ve), sh._currentValue = ue);
	}
	var Ce, we;
	function Te(e) {
		if (Ce === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			Ce = t && t[1] || "", we = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + Ce + e + we;
	}
	var Ee = !1;
	function De(e, t) {
		if (!e || Ee) return "";
		Ee = !0;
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
			Ee = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? Te(n) : "";
	}
	function Oe(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return Te(e.type);
			case 16: return Te("Lazy");
			case 13: return e.child !== t && t !== null ? Te("Suspense Fallback") : Te("Suspense");
			case 19: return Te("SuspenseList");
			case 0:
			case 15: return De(e.type, !1);
			case 11: return De(e.type.render, !1);
			case 1: return De(e.type, !0);
			case 31: return Te("Activity");
			case 30: return Te("ViewTransition");
			default: return "";
		}
	}
	function ke(e) {
		try {
			var t = "", n = null;
			do
				t += Oe(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var Ae = Object.prototype.hasOwnProperty, je = t.unstable_scheduleCallback, Me = t.unstable_cancelCallback, Ne = t.unstable_shouldYield, Pe = t.unstable_requestPaint, Fe = t.unstable_now, Ie = t.unstable_getCurrentPriorityLevel, Le = t.unstable_ImmediatePriority, Re = t.unstable_UserBlockingPriority, ze = t.unstable_NormalPriority, Be = t.unstable_LowPriority, Ve = t.unstable_IdlePriority, He = t.log, Ue = t.unstable_setDisableYieldValue, We = null, Ge = null;
	function Ke(e) {
		if (typeof He == "function" && Ue(e), Ge && typeof Ge.setStrictMode == "function") try {
			Ge.setStrictMode(We, e);
		} catch {}
	}
	var qe = Math.clz32 ? Math.clz32 : Xe, Je = Math.log, Ye = Math.LN2;
	function Xe(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - (Je(e) / Ye | 0) | 0;
	}
	var Ze = 256, Qe = 262144, $e = 4194304;
	function et(e) {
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
	function tt(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = et(n))) : i = et(o) : i = et(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = et(n))) : i = et(o)) : i = et(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function nt(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function rt(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - qe(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function it(e, t) {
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
	function at() {
		var e = $e;
		return $e <<= 1, !($e & 62914560) && ($e = 4194304), e;
	}
	function ot(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function st(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function ct(e, t, n, r, i, a) {
		var o = e.pendingLanes;
		e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
		var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
		for (n = o & ~n; 0 < n;) {
			var u = 31 - qe(n), d = 1 << u;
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
		var r = 31 - qe(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function ut(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - qe(n), i = 1 << r;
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
		var e = H.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function ht(e, t) {
		var n = H.p;
		try {
			return H.p = e, t();
		} finally {
			H.p = n;
		}
	}
	var gt = Math.random().toString(36).slice(2), _t = "__reactFiber$" + gt, vt = "__reactProps$" + gt, yt = "__reactContainer$" + gt, bt = "__reactEvents$" + gt, xt = "__reactListeners$" + gt, St = "__reactHandles$" + gt, Ct = "__reactResources$" + gt, wt = "__reactMarker$" + gt, Tt = "__reactLoad$" + gt;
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
	function Ot(e) {
		if (e = e[_t] || e[yt]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function kt(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(i(33));
	}
	function At(e) {
		var t = e[Ct];
		return t ||= e[Ct] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function jt(e) {
		e[wt] = !0;
	}
	function Mt(e) {
		e[Tt] = void 0;
	}
	var Nt = /* @__PURE__ */ new Set(), Pt = {};
	function Ft(e, t) {
		It(e, t), It(e + "Capture", t);
	}
	function It(e, t) {
		for (Pt[e] = t, e = 0; e < t.length; e++) Nt.add(t[e]);
	}
	var Lt = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), W = {}, Rt = {};
	function zt(e) {
		return Ae.call(Rt, e) ? !0 : Ae.call(W, e) ? !1 : Lt.test(e) ? Rt[e] = !0 : (W[e] = !0, !1);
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
	function Kt(e, t, n) {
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
	function qt(e) {
		if (!e._valueTracker) {
			var t = Gt(e) ? "checked" : "value";
			e._valueTracker = Kt(e, t, "" + e[t]);
		}
	}
	function Jt(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Gt(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var Yt = /[\n"\\]/g;
	function Xt(e) {
		return e.replace(Yt, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function Zt(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + Wt(t)) : e.value !== "" + Wt(t) && (e.value = "" + Wt(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : $t(e, Wt(n)) : o === "number" && e.value == t ? $t(e, Wt(e.value)) : $t(e, Wt(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + Wt(s) : e.removeAttribute("name");
	}
	function Qt(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				qt(e);
				return;
			}
			n = n == null ? "" : "" + Wt(n), t = t == null ? n : "" + Wt(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), qt(e);
	}
	function $t(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function en(e, t, n, r) {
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
	function tn(e, t, n) {
		t != null && (t = "" + Wt(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + Wt(n);
	}
	function nn(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(i(92));
				if (le(r)) {
					if (1 < r.length) throw Error(i(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = Wt(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), qt(e);
	}
	function rn(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var an = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function on(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || an.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function sn(e, t, n) {
		if (t != null && typeof t != "object") throw Error(i(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", G = !0);
			for (var a in t) r = t[a], t.hasOwnProperty(a) && n[a] !== r && (on(e, a, r), G = !0);
		} else for (var o in t) t.hasOwnProperty(o) && on(e, o, t[o]);
	}
	function cn(e) {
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
	var ln = /* @__PURE__ */ new Map([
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
	]), un = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function dn(e) {
		return un.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function fn() {}
	var pn = null;
	function mn(e) {
		return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var hn = null, gn = null;
	function _n(e) {
		var t = Ot(e);
		if (t && (e = t.stateNode)) {
			var n = e[vt] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (Zt(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + Xt("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var a = r[vt] || null;
								if (!a) throw Error(i(90));
								Zt(r, a.value, a.defaultValue, a.defaultValue, a.checked, a.defaultChecked, a.type, a.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && Jt(r);
					}
					break a;
				case "textarea":
					tn(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && en(e, !!n.multiple, t, !1);
			}
		}
	}
	var vn = !1;
	function yn(e, t, n) {
		if (vn) return e(t, n);
		vn = !0;
		try {
			return e(t);
		} finally {
			if (vn = !1, (hn !== null || gn !== null) && (Rd(), hn && (t = hn, e = gn, gn = hn = null, _n(t), e))) for (t = 0; t < e.length; t++) _n(e[t]);
		}
	}
	function bn(e, t) {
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
		if (n && typeof n != "function") throw Error(i(231, t, typeof n));
		return n;
	}
	var xn = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, Sn = !1;
	if (xn) try {
		var Cn = {};
		Object.defineProperty(Cn, "passive", { get: function() {
			Sn = !0;
		} }), window.addEventListener("test", Cn, Cn), window.removeEventListener("test", Cn, Cn);
	} catch {
		Sn = !1;
	}
	var wn = null, Tn = null, En = null;
	function Dn() {
		if (En) return En;
		var e, t = Tn, n = t.length, r, i = "value" in wn ? wn.value : wn.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return En = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function On(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function kn() {
		return !0;
	}
	function An() {
		return !1;
	}
	function jn(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? kn : An, this.isPropagationStopped = An, this;
		}
		return D(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = kn);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = kn);
			},
			persist: function() {},
			isPersistent: kn
		}), t;
	}
	var Mn = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, Nn = jn(Mn), Pn = D({}, Mn, {
		view: 0,
		detail: 0
	}), Fn = jn(Pn), In, Ln, Rn, zn = D({}, Pn, {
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
		getModifierState: Xn,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== Rn && (Rn && e.type === "mousemove" ? (In = e.screenX - Rn.screenX, Ln = e.screenY - Rn.screenY) : Ln = In = 0, Rn = e), In);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : Ln;
		}
	}), Bn = jn(zn), Vn = jn(D({}, zn, { dataTransfer: 0 })), Hn = jn(D({}, Pn, { relatedTarget: 0 })), Un = jn(D({}, Mn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), Wn = jn(D({}, Mn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Gn = jn(D({}, Mn, { data: 0 })), Kn = {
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
	}, qn = {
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
	}, Jn = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function Yn(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = Jn[e]) ? !!t[e] : !1;
	}
	function Xn() {
		return Yn;
	}
	var Zn = jn(D({}, Pn, {
		key: function(e) {
			if (e.key) {
				var t = Kn[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = On(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? qn[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: Xn,
		charCode: function(e) {
			return e.type === "keypress" ? On(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? On(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), Qn = jn(D({}, zn, {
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
	})), $n = jn(D({}, Mn, { submitter: 0 })), er = jn(D({}, Pn, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: Xn
	})), tr = jn(D({}, Mn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), nr = jn(D({}, zn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), rr = jn(D({}, Mn, {
		newState: 0,
		oldState: 0,
		source: 0
	})), ir = [
		9,
		13,
		27,
		32
	], ar = xn && "CompositionEvent" in window, or = null;
	xn && "documentMode" in document && (or = document.documentMode);
	var sr = xn && "TextEvent" in window && !or, cr = xn && (!ar || or && 8 < or && 11 >= or), lr = " ", ur = !1;
	function dr(e, t) {
		switch (e) {
			case "keyup": return ir.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function fr(e) {
		return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
	}
	var pr = !1;
	function mr(e, t) {
		switch (e) {
			case "compositionend": return fr(t);
			case "keypress": return t.which === 32 ? (ur = !0, lr) : null;
			case "textInput": return e = t.data, e === lr && ur ? null : e;
			default: return null;
		}
	}
	function hr(e, t) {
		if (pr) return e === "compositionend" || !ar && dr(e, t) ? (e = Dn(), En = Tn = wn = null, pr = !1, e) : null;
		switch (e) {
			case "paste": return null;
			case "keypress":
				if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
					if (t.char && 1 < t.char.length) return t.char;
					if (t.which) return String.fromCharCode(t.which);
				}
				return null;
			case "compositionend": return cr && t.locale !== "ko" ? null : t.data;
			default: return null;
		}
	}
	var gr = {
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
	function _r(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!gr[e.type] : t === "textarea";
	}
	function vr(e, t, n, r) {
		hn ? gn ? gn.push(r) : gn = [r] : hn = r, t = Jf(t, "onChange"), 0 < t.length && (n = new Nn("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var yr = null, br = null;
	function xr(e) {
		Vf(e, 0);
	}
	function Sr(e) {
		if (Jt(kt(e))) return e;
	}
	function Cr(e, t) {
		if (e === "change") return t;
	}
	var wr = !1;
	if (xn) {
		var Tr;
		if (xn) {
			var Er = "oninput" in document;
			if (!Er) {
				var Dr = document.createElement("div");
				Dr.setAttribute("oninput", "return;"), Er = typeof Dr.oninput == "function";
			}
			Tr = Er;
		} else Tr = !1;
		wr = Tr && (!document.documentMode || 9 < document.documentMode);
	}
	function Or() {
		yr && (yr.detachEvent("onpropertychange", kr), br = yr = null);
	}
	function kr(e) {
		if (e.propertyName === "value" && Sr(br)) {
			var t = [];
			vr(t, br, e, mn(e)), yn(xr, t);
		}
	}
	function Ar(e, t, n) {
		e === "focusin" ? (Or(), yr = t, br = n, yr.attachEvent("onpropertychange", kr)) : e === "focusout" && Or();
	}
	function jr(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return Sr(br);
	}
	function Mr(e, t) {
		if (e === "click") return Sr(t);
	}
	function Nr(e, t) {
		if (e === "input" || e === "change") return Sr(t);
	}
	function Pr(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	}
	var Fr = typeof Object.is == "function" ? Object.is : Pr;
	function Ir(e, t) {
		if (Fr(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!Ae.call(t, i) || !Fr(e[i], t[i])) return !1;
		}
		return !0;
	}
	function Lr(e) {
		if (e ||= typeof document < "u" ? document : void 0, e === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function Rr(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function zr(e, t) {
		var n = Rr(e);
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
			n = Rr(n);
		}
	}
	function Br(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? Br(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function Vr(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = Lr(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = Lr(e.document);
		}
		return t;
	}
	function Hr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var Ur = xn && "documentMode" in document && 11 >= document.documentMode, Wr = null, Gr = null, Kr = null, qr = !1;
	function Jr(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		qr || Wr == null || Wr !== Lr(r) || (r = Wr, "selectionStart" in r && Hr(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), Kr && Ir(Kr, r) || (Kr = r, r = Jf(Gr, "onSelect"), 0 < r.length && (t = new Nn("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = Wr)));
	}
	function Yr(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var Xr = {
		animationend: Yr("Animation", "AnimationEnd"),
		animationiteration: Yr("Animation", "AnimationIteration"),
		animationstart: Yr("Animation", "AnimationStart"),
		transitionrun: Yr("Transition", "TransitionRun"),
		transitionstart: Yr("Transition", "TransitionStart"),
		transitioncancel: Yr("Transition", "TransitionCancel"),
		transitionend: Yr("Transition", "TransitionEnd")
	}, Zr = {}, Qr = {};
	xn && (Qr = document.createElement("div").style, "AnimationEvent" in window || (delete Xr.animationend.animation, delete Xr.animationiteration.animation, delete Xr.animationstart.animation), "TransitionEvent" in window || delete Xr.transitionend.transition);
	function $r(e) {
		if (Zr[e]) return Zr[e];
		if (!Xr[e]) return e;
		var t = Xr[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in Qr) return Zr[e] = t[n];
		return e;
	}
	var ei = $r("animationend"), ti = $r("animationiteration"), ni = $r("animationstart"), ri = $r("transitionrun"), ii = $r("transitionstart"), ai = $r("transitioncancel"), oi = $r("transitionend"), si = /* @__PURE__ */ new Map(), ci = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	ci.push("scrollEnd");
	function li(e, t) {
		si.set(e, t), Ft(t, [e]);
	}
	var ui = 0;
	function di(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = yd.identifierPrefix;
		var n = ui++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function fi(e) {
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
	function pi(e, t) {
		return e = fi(e), t = fi(t), t == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var mi = typeof reportError == "function" ? reportError : function(e) {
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
	}, hi = [], gi = 0, _i = 0;
	function vi() {
		for (var e = gi, t = _i = gi = 0; t < e;) {
			var n = hi[t];
			hi[t++] = null;
			var r = hi[t];
			hi[t++] = null;
			var i = hi[t];
			hi[t++] = null;
			var a = hi[t];
			if (hi[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && Si(n, i, a);
		}
	}
	function yi(e, t, n, r) {
		hi[gi++] = e, hi[gi++] = t, hi[gi++] = n, hi[gi++] = r, _i |= r, e.lanes |= r, e = e.alternate, e !== null && (e.lanes |= r);
	}
	function bi(e, t, n, r) {
		return yi(e, t, n, r), Ci(e);
	}
	function xi(e, t) {
		return yi(e, null, null, t), Ci(e);
	}
	function Si(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, r = a.alternate, r !== null && (r.childLanes |= n), a.tag === 22 && (e = a.stateNode, e === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - qe(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function Ci(e) {
		if (50 < Od) throw Od = 0, kd = null, Error(i(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var wi = {};
	function Ti(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function Ei(e, t, n, r) {
		return new Ti(e, t, n, r);
	}
	function Di(e) {
		return e = e.prototype, !(!e || !e.isReactComponent);
	}
	function Oi(e, t) {
		var n = e.alternate;
		return n === null ? (n = Ei(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 1206910976, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function ki(e, t) {
		e.flags &= 1206910978;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function Ai(e, t, n, r, a, o) {
		var s = 0;
		if (r = e, typeof r == "function") Di(r) && (s = 1);
		else if (typeof r == "string") s = qm(e, n, he.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case B: return e = Ei(31, n, t, a), e.elementType = B, e.lanes = o, e;
			case j: return ji(n.children, a, o, t);
			case M:
				s = 8, a |= 24;
				break;
			case N: return e = Ei(12, n, t, a | 2), e.elementType = N, e.lanes = o, e;
			case L: return e = Ei(13, n, t, a), e.elementType = L, e.lanes = o, e;
			case ee: return e = Ei(19, n, t, a), e.elementType = ee, e.lanes = o, e;
			case te:
			case re: return e = a | 32, e = Ei(30, n, t, e), e.elementType = re, e.lanes = o, e.stateNode = {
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
					case I:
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
		return t = Ei(s, n, t, a), t.elementType = e, t.type = r, t.lanes = o, t;
	}
	function ji(e, t, n, r) {
		return e = Ei(7, e, r, t), e.lanes = n, e;
	}
	function Mi(e, t, n) {
		return e = Ei(6, e, null, t), e.lanes = n, e;
	}
	function Ni(e) {
		var t = Ei(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function Pi(e, t, n) {
		return t = Ei(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var Fi = /* @__PURE__ */ new WeakMap();
	function Ii(e, t) {
		if (typeof e == "object" && e) {
			var n = Fi.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: ke(t)
			}, Fi.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: ke(t)
		};
	}
	var Li = [], Ri = 0, zi = null, Bi = 0, Vi = [], Hi = 0, Ui = null, Wi = 1, Gi = "";
	function Ki(e, t) {
		Li[Ri++] = Bi, Li[Ri++] = zi, zi = e, Bi = t;
	}
	function qi(e, t, n) {
		Vi[Hi++] = Wi, Vi[Hi++] = Gi, Vi[Hi++] = Ui, Ui = e;
		var r = Wi;
		e = Gi;
		var i = 32 - qe(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - qe(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, Wi = 1 << 32 - qe(t) + i | n << i | r, Gi = a + e;
		} else Wi = 1 << a | n << i | r, Gi = e;
	}
	function Ji(e) {
		e.return !== null && (Ki(e, 1), qi(e, 1, 0));
	}
	function Yi(e) {
		for (; e === zi;) zi = Li[--Ri], Li[Ri] = null, Bi = Li[--Ri], Li[Ri] = null;
		for (; e === Ui;) Ui = Vi[--Hi], Vi[Hi] = null, Gi = Vi[--Hi], Vi[Hi] = null, Wi = Vi[--Hi], Vi[Hi] = null;
	}
	function Xi(e, t) {
		Vi[Hi++] = Wi, Vi[Hi++] = Gi, Vi[Hi++] = Ui, Wi = t.id, Gi = t.overflow, Ui = e;
	}
	var Zi = null, Qi = null, K = !1, $i = null, ea = !1, ta = Error(i(519));
	function na(e) {
		throw ca(Ii(Error(i(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), ta;
	}
	function ra(e) {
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
				Q("invalid", t), Qt(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				Q("invalid", t);
				break;
			case "textarea": Q("invalid", t), nn(t, r.value, r.defaultValue, r.children);
		}
		n = r.children, typeof n != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || ep(t.textContent, n) ? (r.popover != null && (Q("beforetoggle", t), Q("toggle", t)), r.onScroll != null && Q("scroll", t), r.onScrollEnd != null && Q("scrollend", t), r.onClick != null && (t.onclick = fn), t = !0) : t = !1, t || na(e, !0);
	}
	function ia(e) {
		for (Zi = e.return; Zi;) switch (Zi.tag) {
			case 5:
			case 31:
			case 13:
				ea = !1;
				return;
			case 27:
			case 3:
				ea = !0;
				return;
			default: Zi = Zi.return;
		}
	}
	function aa(e) {
		if (e !== Zi) return !1;
		if (!K) return ia(e), K = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || pp(e.type, e.memoizedProps)), n = !n), n && Qi && na(e), ia(e), t === 13) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(317));
			Qi = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(317));
			Qi = dm(e);
		} else t === 27 ? (t = Qi, Sp(e.type) ? (e = um, um = null, Qi = e) : Qi = t) : Qi = Zi ? lm(e.stateNode.nextSibling) : null;
		return !0;
	}
	function oa() {
		Qi = Zi = null, K = !1;
	}
	function sa() {
		var e = $i;
		return e !== null && (dd === null ? dd = e : dd.push.apply(dd, e), $i = null), e;
	}
	function ca(e) {
		$i === null ? $i = [e] : $i.push(e);
	}
	var la = pe(null), ua = null, da = null;
	function fa(e, t, n) {
		U(la, t._currentValue), t._currentValue = n;
	}
	function pa(e) {
		e._currentValue = la.current, me(la);
	}
	function ma(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function ha(e, t, n, r) {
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
						o.lanes |= n, c = o.alternate, c !== null && (c.lanes |= n), ma(o.return, n, e), r || (s = null);
						break a;
					}
					o = c.next;
				}
			} else if (a.tag === 18) {
				if (s = a.return, s === null) throw Error(i(341));
				s.lanes |= n, o = s.alternate, o !== null && (o.lanes |= n), ma(s, n, e), s = null;
			} else a.tag === 13 && a.memoizedState !== null && a.memoizedState.dehydrated === null ? (a.lanes |= n, s = a.alternate, s !== null && (s.lanes |= n), ma(a.return, n, e), s = a.child, s = s === null ? null : s.sibling) : s = a.child;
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
	function ga(e, t, n, r) {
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
					Fr(a.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (a === ve.current) {
				if (s = a.alternate, s === null) throw Error(i(387));
				s.memoizedState.memoizedState !== a.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			a = a.return;
		}
		return e !== null && ha(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function _a(e) {
		for (e = e.firstContext; e !== null;) {
			if (!Fr(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function va(e) {
		ua = e, da = null, e = e.dependencies, e !== null && (e.firstContext = null);
	}
	function ya(e) {
		return xa(ua, e);
	}
	function ba(e, t) {
		return ua === null && va(e), xa(e, t);
	}
	function xa(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, da === null) {
			if (e === null) throw Error(i(308));
			da = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else da = da.next = t;
		return n;
	}
	var Sa = typeof AbortController < "u" ? AbortController : function() {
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
	}, Ca = t.unstable_scheduleCallback, wa = t.unstable_NormalPriority, Ta = {
		$$typeof: F,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function Ea() {
		return {
			controller: new Sa(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function Da(e) {
		e.refCount--, e.refCount === 0 && Ca(wa, function() {
			e.controller.abort();
		});
	}
	function Oa(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var ka = null;
	function Aa(e) {
		var t = e.transitionTypes;
		return e.transitionTypes = null, t;
	}
	var ja = null, Ma = 0, Na = 0, Pa = null;
	function Fa(e, t) {
		if (ja === null) {
			var n = ja = [];
			Ma = 0, Na = Pf(), Pa = {
				status: "pending",
				value: void 0,
				then: function(e) {
					n.push(e);
				}
			};
		}
		return Ma++, t.then(Ia, Ia), t;
	}
	function Ia() {
		if (--Ma === 0 && (ka = null, ja !== null)) {
			Pa !== null && (Pa.status = "fulfilled");
			var e = ja;
			ja = null, Na = 0, Pa = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function La(e, t) {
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
	var Ra = V.S;
	V.S = function(e, t) {
		if (md = Fe(), typeof t == "object" && t && typeof t.then == "function" && Fa(e, t), ka !== null) for (var n = bf; n !== null;) Oa(n, ka), n = n.next;
		if (n = e.types, n !== null) {
			for (var r = bf; r !== null;) Oa(r, n), r = r.next;
			if (Na !== 0) {
				r = ka, r === null && (r = ka = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		Ra !== null && Ra(e, t);
	};
	var za = pe(null);
	function Ba() {
		var e = za.current;
		return e === null ? Zu.pooledCache : e;
	}
	function Va(e, t) {
		t === null ? U(za, za.current) : U(za, t.pool);
	}
	function Ha() {
		var e = Ba();
		return e === null ? null : {
			parent: Ta._currentValue,
			pool: e
		};
	}
	var Ua = Error(i(460)), Wa = Error(i(474)), Ga = Error(i(542)), Ka = { then: function() {} };
	function qa(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function Ja(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(fn, fn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, Qa(e), e === void 0 && !("reason" in t) ? Error(i(600)) : e;
			default:
				if (typeof t.status == "string") t.then(fn, fn);
				else {
					if (e = Zu, e !== null && 100 < e.shellSuspendCounter) throw Error(i(482));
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
					case "rejected": throw e = t.reason, Qa(e), e;
				}
				throw Xa = t, Ua;
		}
	}
	function Ya(e) {
		try {
			var t = e._init;
			return t(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? (Xa = e, Ua) : e;
		}
	}
	var Xa = null;
	function Za() {
		if (Xa === null) throw Error(i(459));
		var e = Xa;
		return Xa = null, e;
	}
	function Qa(e) {
		if (e === Ua || e === Ga) throw Error(i(483));
	}
	var $a = null, eo = 0;
	function to(e) {
		var t = eo;
		return eo += 1, $a === null && ($a = []), Ja($a, e, t);
	}
	function no(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function ro(e, t) {
		throw t.$$typeof === O ? Error(i(525)) : (e = Object.prototype.toString.call(t), Error(i(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function io(e) {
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
			return e = Oi(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = Mi(n, e.mode, r), t.return = e, t) : (t = a(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var i = n.type;
			return i === j ? (e = d(e, t, n.props.children, r, n.key), no(e, n), e) : t !== null && (t.elementType === i || typeof i == "object" && i && i.$$typeof === z && Ya(i) === t.type) ? (t = a(t, n.props), no(t, n), t.return = e, t) : (t = Ai(n.type, n.key, n.props, null, e.mode, r), no(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = Pi(n, e.mode, r), t.return = e, t) : (t = a(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, i) {
			return t === null || t.tag !== 7 ? (t = ji(n, e.mode, r, i), t.return = e, t) : (t = a(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = Mi("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case k: return n = Ai(t.type, t.key, t.props, null, e.mode, n), no(n, t), n.return = e, n;
					case A: return t = Pi(t, e.mode, n), t.return = e, t;
					case z: return t = Ya(t), f(e, t, n);
				}
				if (le(t) || oe(t)) return t = ji(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, to(t), n);
				if (t.$$typeof === F) return f(e, ba(e, t), n);
				ro(e, t);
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
					case z: return n = Ya(n), p(e, t, n, r);
				}
				if (le(n) || oe(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, to(n), r);
				if (n.$$typeof === F) return p(e, t, ba(e, n), r);
				ro(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case k: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case A: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case z: return r = Ya(r), m(e, t, n, r, i);
				}
				if (le(r) || oe(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, to(r), i);
				if (r.$$typeof === F) return m(e, t, n, ba(t, r), i);
				ro(t, r);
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
			if (h === s.length) return n(i, d), K && Ki(i, h), l;
			if (d === null) {
				for (; h < s.length; h++) d = f(i, s[h], c), d !== null && (a = o(d, a, h), u === null ? l = d : u.sibling = d, u = d);
				return K && Ki(i, h), l;
			}
			for (d = r(d); h < s.length; h++) g = m(d, i, h, s[h], c), g !== null && (e && (_ = g.alternate, _ !== null && d.delete(_.key === null ? h : _.key)), a = o(g, a, h), u === null ? l = g : u.sibling = g, u = g);
			return e && d.forEach(function(e) {
				return t(i, e);
			}), K && Ki(i, h), l;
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
			if (v.done) return n(a, h), K && Ki(a, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(a, v.value, l), v !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
				return K && Ki(a, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, a, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(a, e);
			}), K && Ki(a, g), u;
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
											n(e, r.sibling), c = a(r, o.props.children), no(c, o), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === z && Ya(l) === r.type) {
										n(e, r.sibling), c = a(r, o.props), no(c, o), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							o.type === j ? (c = ji(o.props.children, e.mode, c, o.key), no(c, o), c.return = e, e = c) : (c = Ai(o.type, o.key, o.props, null, e.mode, c), no(c, o), c.return = e, e = c);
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
							c = Pi(o, e.mode, c), c.return = e, e = c;
						}
						return s(e);
					case z: return o = Ya(o), _(e, r, o, c);
				}
				if (le(o)) return h(e, r, o, c);
				if (oe(o)) {
					if (l = oe(o), typeof l != "function") throw Error(i(150));
					return o = l.call(o), g(e, r, o, c);
				}
				if (typeof o.then == "function") return _(e, r, to(o), c);
				if (o.$$typeof === F) return _(e, r, ba(e, o), c);
				ro(e, o);
			}
			return typeof o == "string" && o !== "" || typeof o == "number" || typeof o == "bigint" ? (o = "" + o, r !== null && r.tag === 6 ? (n(e, r.sibling), c = a(r, o), c.return = e, e = c) : (n(e, r), c = Mi(o, e.mode, c), c.return = e, e = c), s(e)) : n(e, r);
		}
		return function(e, t, n, r) {
			try {
				eo = 0;
				var i = _(e, t, n, r);
				return $a = null, i;
			} catch (t) {
				if (t === Ua || t === Ga) throw t;
				var a = Ei(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var ao = io(!0), oo = io(!1), so = !1;
	function co(e) {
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
	function lo(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function uo(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function fo(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, Y & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = Ci(e), Si(e, null, n), t;
		}
		return yi(e, r, t, n), Ci(e);
	}
	function po(e, t, n) {
		if (t = t.updateQueue, t !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	function mo(e, t) {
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
	var ho = !1;
	function go() {
		if (ho) {
			var e = Pa;
			if (e !== null) throw e;
		}
	}
	function _o(e, t, n, r) {
		ho = !1;
		var i = e.updateQueue;
		so = !1;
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
				if (p ? (Z & f) === f : (r & f) === f) {
					f !== 0 && f === Na && (ho = !0), u !== null && (u = u.next = {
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
							case 2: so = !0;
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
	function vo(e, t) {
		if (typeof e != "function") throw Error(i(191, e));
		e.call(t);
	}
	function yo(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) vo(n[e], t);
	}
	var bo = pe(null), xo = pe(0);
	function So(e, t) {
		e = rd, U(xo, e), U(bo, t), rd = e | t.baseLanes;
	}
	function Co() {
		U(xo, rd), U(bo, bo.current);
	}
	function wo() {
		rd = xo.current, me(bo), me(xo);
	}
	var To = pe(null), Eo = null;
	function Do(e) {
		var t = e.alternate;
		U(Mo, Mo.current & 1), U(To, e), Eo === null && (t === null || bo.current !== null || t.memoizedState !== null) && (Eo = e);
	}
	function Oo(e) {
		U(Mo, Mo.current), U(To, e), Eo === null && (Eo = e);
	}
	function ko(e) {
		e.tag === 22 ? (U(Mo, Mo.current), U(To, e), Eo === null && (Eo = e)) : Ao();
	}
	function Ao() {
		U(Mo, Mo.current), U(To, To.current);
	}
	function jo(e) {
		me(To), Eo === e && (Eo = null), me(Mo);
	}
	var Mo = pe(0);
	function No(e, t) {
		U(To, To.current), U(Mo, t);
	}
	function Po(e) {
		me(Mo), me(To), Eo === e && (Eo = null);
	}
	function Fo(e) {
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
	var Io = 0, q = null, Lo = null, Ro = null, zo = !1, Bo = !1, Vo = !1, Ho = 0, Uo = 0, Wo = null, Go = 0;
	function Ko() {
		throw Error(i(321));
	}
	function qo(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Fr(e[n], t[n])) return !1;
		return !0;
	}
	function Jo(e, t, n, r, i, a) {
		return Io = a, q = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, V.H = e === null || e.memoizedState === null ? dc : fc, Vo = !1, a = n(r, i), Vo = !1, Bo && (a = Xo(t, n, r, i)), Yo(e), a;
	}
	function Yo(e) {
		V.H = uc;
		var t = Lo !== null && Lo.next !== null;
		if (Io = 0, Ro = Lo = q = null, zo = !1, Uo = 0, Wo = null, t) throw Error(i(300));
		e === null || kc || (e = e.dependencies, e !== null && _a(e) && (kc = !0));
	}
	function Xo(e, t, n, r) {
		q = e;
		var a = 0;
		do {
			if (Bo && (Wo = null), Uo = 0, Bo = !1, 25 <= a) throw Error(i(301));
			if (a += 1, Ro = Lo = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			V.H = pc, o = t(n, r);
		} while (Bo);
		return o;
	}
	function Zo() {
		var e = V.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? is(t) : t, e = e.useState()[0], (Lo === null ? null : Lo.memoizedState) !== e && (q.flags |= 1024), t;
	}
	function Qo() {
		var e = Ho !== 0;
		return Ho = 0, e;
	}
	function $o(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function es(e) {
		if (zo) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			zo = !1;
		}
		Io = 0, Ro = Lo = q = null, Bo = !1, Uo = Ho = 0, Wo = null;
	}
	function ts() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return Ro === null ? q.memoizedState = Ro = e : Ro = Ro.next = e, Ro;
	}
	function ns() {
		if (Lo === null) {
			var e = q.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = Lo.next;
		var t = Ro === null ? q.memoizedState : Ro.next;
		if (t !== null) Ro = t, Lo = e;
		else {
			if (e === null) throw q.alternate === null ? Error(i(467)) : Error(i(310));
			Lo = e, e = {
				memoizedState: Lo.memoizedState,
				baseState: Lo.baseState,
				baseQueue: Lo.baseQueue,
				queue: Lo.queue,
				next: null
			}, Ro === null ? q.memoizedState = Ro = e : Ro = Ro.next = e;
		}
		return Ro;
	}
	function rs() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function is(e) {
		var t = Uo;
		return Uo += 1, Wo === null && (Wo = []), e = Ja(Wo, e, t), t = q, (Ro === null ? t.memoizedState : Ro.next) === null && (t = t.alternate, V.H = t === null || t.memoizedState === null ? dc : fc), e;
	}
	function as(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return is(e);
			if (e.$$typeof === ie) return;
			if (e.$$typeof === F) return ya(e);
		}
		throw Error(i(438, String(e)));
	}
	function os(e) {
		var t = null, n = q.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = q.alternate;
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
		}, n === null && (n = rs(), q.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = ne;
		return t.index++, n;
	}
	function ss(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function cs(e) {
		return ls(ns(), Lo, e);
	}
	function ls(e, t, n) {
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
				if (f === u.lane ? (Io & f) === f : (Z & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === Na && (d = !0);
					else if ((Io & p) === p) {
						u = u.next, p === Na && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, s = o) : l = l.next = f, q.lanes |= p, ad |= p;
					f = u.action, Vo && n(o, f), o = u.hasEagerState ? u.eagerState : n(o, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, s = o) : l = l.next = p, q.lanes |= f, ad |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? s = o : l.next = c, !Fr(o, e.memoizedState) && (kc = !0, d && (n = Pa, n !== null))) throw n;
			e.memoizedState = o, e.baseState = s, e.baseQueue = l, r.lastRenderedState = o;
		}
		return a === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function us(e) {
		var t = ns(), n = t.queue;
		if (n === null) throw Error(i(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, a = n.pending, o = t.memoizedState;
		if (a !== null) {
			n.pending = null;
			var s = a = a.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== a);
			Fr(o, t.memoizedState) || (kc = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function ds(e, t, n) {
		var r = q, a = ns(), o = K;
		if (o) {
			if (n === void 0) throw Error(i(407));
			n = n();
		} else n = t();
		var s = !Fr((Lo || a).memoizedState, n);
		if (s && (a.memoizedState = n, kc = !0), a = a.queue, Is(ms.bind(null, r, a, e), [e]), e = a.getSnapshot !== t || s || Ro !== null && !!(Ro.memoizedState.tag & 1), js(e ? 9 : 8, { destroy: void 0 }, ps.bind(null, r, a, n, t), null), e) {
			if (r.flags |= 2048, Zu === null) throw Error(i(349));
			o || Io & 127 || fs(r, t, n);
		}
		return n;
	}
	function fs(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, t = q.updateQueue, t === null ? (t = rs(), q.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
	}
	function ps(e, t, n, r) {
		t.value = n, t.getSnapshot = r, hs(t) && gs(e);
	}
	function ms(e, t, n) {
		return n(function() {
			hs(t) && gs(e);
		});
	}
	function hs(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !Fr(e, n);
		} catch {
			return !0;
		}
	}
	function gs(e) {
		var t = xi(e, 2);
		t !== null && Nd(t, e, 2);
	}
	function _s(e) {
		var t = ts();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), Vo) {
				Ke(!0);
				try {
					n();
				} finally {
					Ke(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: ss,
			lastRenderedState: e
		}, t;
	}
	function vs(e, t, n, r) {
		return e.baseState = n, ls(e, Lo, typeof r == "function" ? r : ss);
	}
	function ys(e, t, n, r, a) {
		if (sc(e)) throw Error(i(485));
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
			V.T === null ? o.isTransition = !1 : n(!0), r(o), n = t.pending, n === null ? (o.next = t.pending = o, bs(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function bs(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = V.T, o = {};
			o.types = a === null ? null : a.types, V.T = o;
			try {
				var s = n(i, r), c = V.S;
				c !== null && c(o, s), xs(e, t, s);
			} catch (n) {
				Cs(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), V.T = a;
			}
		} else try {
			a = n(i, r), xs(e, t, a);
		} catch (n) {
			Cs(e, t, n);
		}
	}
	function xs(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			Ss(e, t, n);
		}, function(n) {
			return Cs(e, t, n);
		}) : Ss(e, t, n);
	}
	function Ss(e, t, n) {
		t.status = "fulfilled", t.value = n, ws(t), e.state = n, t = e.pending, t !== null && (n = t.next, n === t ? e.pending = null : (n = n.next, t.next = n, bs(e, n)));
	}
	function Cs(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, ws(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function ws(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function Ts(e, t) {
		return t;
	}
	function Es(e, t) {
		if (K) {
			var n = Zu.formState;
			if (n !== null) {
				a: {
					var r = q;
					if (K) {
						if (Qi) {
							b: {
								for (var i = Qi, a = ea; i.nodeType !== 8;) if (!a || (i = lm(i.nextSibling), i === null)) {
									i = null;
									break b;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								Qi = lm(i.nextSibling), r = i.data === "F!";
								break a;
							}
						}
						na(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = ts(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: Ts,
			lastRenderedState: t
		}, n.queue = r, n = ic.bind(null, q, r), r.dispatch = n, r = _s(!1), a = oc.bind(null, q, !1, r.queue), r = ts(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = ys.bind(null, q, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function Ds(e) {
		return Os(ns(), Lo, e);
	}
	function Os(e, t, n) {
		if (t = ls(e, t, Ts)[0], e = cs(ss)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = is(t);
		} catch (e) {
			throw e === Ua ? Ga : e;
		}
		else r = t;
		t = ns();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (q.flags |= 2048, js(9, { destroy: void 0 }, ks.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function ks(e, t) {
		e.action = t;
	}
	function As(e) {
		var t = ns(), n = Lo;
		if (n !== null) return Os(t, n, e);
		ns(), t = t.memoizedState, n = ns();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function js(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, t = q.updateQueue, t === null && (t = rs(), q.updateQueue = t), n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function Ms() {
		return ns().memoizedState;
	}
	function Ns(e, t, n, r) {
		var i = ts();
		q.flags |= e, i.memoizedState = js(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Ps(e, t, n, r) {
		var i = ns();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		Lo !== null && r !== null && qo(r, Lo.memoizedState.deps) ? i.memoizedState = js(t, a, n, r) : (q.flags |= e, i.memoizedState = js(1 | t, a, n, r));
	}
	function Fs(e, t) {
		Ns(8390656, 8, e, t);
	}
	function Is(e, t) {
		Ps(2048, 8, e, t);
	}
	function Ls(e) {
		q.flags |= 4;
		var t = q.updateQueue;
		if (t === null) t = rs(), q.updateQueue = t, t.events = [e];
		else {
			var n = t.events;
			n === null ? t.events = [e] : n.push(e);
		}
	}
	function Rs(e) {
		var t = ns().memoizedState;
		return Ls({
			ref: t,
			nextImpl: e
		}), function() {
			if (Y & 2) throw Error(i(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function zs(e, t) {
		return Ps(4, 2, e, t);
	}
	function Bs(e, t) {
		return Ps(4, 4, e, t);
	}
	function Vs(e, t) {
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
	function Hs(e, t, n) {
		n = n == null ? null : n.concat([e]), Ps(4, 4, Vs.bind(null, t, e), n);
	}
	function Us() {}
	function Ws(e, t) {
		var n = ns();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && qo(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function Gs(e, t) {
		var n = ns();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && qo(t, r[1])) return r[0];
		if (r = e(), Vo) {
			Ke(!0);
			try {
				e();
			} finally {
				Ke(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function Ks(e, t, n) {
		return n === void 0 || Io & 1073741824 && !(Z & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = jd(), q.lanes |= e, ad |= e, n);
	}
	function qs(e, t, n, r) {
		return Fr(n, t) ? n : bo.current === null ? !(Io & 106) || Io & 1073741824 && !(Z & 261930) ? (kc = !0, e.memoizedState = n) : (e = jd(), q.lanes |= e, ad |= e, t) : (e = Ks(e, n, r), Fr(e, t) || (kc = !0), e);
	}
	function Js(e, t, n, r, i) {
		var a = H.p;
		H.p = a !== 0 && 8 > a ? a : 8;
		var o = V.T, s = {};
		s.types = o === null ? null : o.types, V.T = s, oc(e, !1, t, n);
		try {
			var c = i(), l = V.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? ac(e, t, La(c, r), Ad(e)) : ac(e, t, r, Ad(e));
		} catch (n) {
			ac(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, Ad());
		} finally {
			H.p = a, o !== null && s.types !== null && (o.types = s.types), V.T = o;
		}
	}
	function Ys() {}
	function Xs(e, t, n, r) {
		if (e.tag !== 5) throw Error(i(476));
		var a = Zs(e).queue;
		Js(e, a, t, ue, n === null ? Ys : function() {
			return Qs(e), n(r);
		});
	}
	function Zs(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: ue,
			baseState: ue,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: ss,
				lastRenderedState: ue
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
				lastRenderedReducer: ss,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, e = e.alternate, e !== null && (e.memoizedState = t), t;
	}
	function Qs(e) {
		var t = Zs(e);
		t.next === null && (t = e.alternate.memoizedState), ac(e, t.next.queue, {}, Ad());
	}
	function $s() {
		return ya(sh);
	}
	function ec() {
		return ns().memoizedState;
	}
	function tc() {
		return ns().memoizedState;
	}
	function nc(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = Ad();
					e = uo(n);
					var r = fo(t, e, n);
					r !== null && (Nd(r, t, n), po(r, t, n)), t = { cache: Ea() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function rc(e, t, n) {
		var r = Ad();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, sc(e) ? cc(t, n) : (n = bi(e, t, n, r), n !== null && (Nd(n, e, r), lc(n, t, r)));
	}
	function ic(e, t, n) {
		ac(e, t, n, Ad());
	}
	function ac(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (sc(e)) cc(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer, a !== null)) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, Fr(s, o)) return yi(e, t, i, 0), Zu === null && vi(), !1;
			} catch {}
			if (n = bi(e, t, i, r), n !== null) return Nd(n, e, r), lc(n, t, r), !0;
		}
		return !1;
	}
	function oc(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: Pf(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, sc(e)) {
			if (t) throw Error(i(479));
		} else t = bi(e, n, r, 2), t !== null && Nd(t, e, 2);
	}
	function sc(e) {
		var t = e.alternate;
		return e === q || t !== null && t === q;
	}
	function cc(e, t) {
		Bo = zo = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function lc(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ut(e, n);
		}
	}
	var uc = {
		readContext: ya,
		use: as,
		useCallback: Ko,
		useContext: Ko,
		useEffect: Ko,
		useImperativeHandle: Ko,
		useLayoutEffect: Ko,
		useInsertionEffect: Ko,
		useMemo: Ko,
		useReducer: Ko,
		useRef: Ko,
		useState: Ko,
		useDebugValue: Ko,
		useDeferredValue: Ko,
		useTransition: Ko,
		useSyncExternalStore: Ko,
		useId: Ko,
		useHostTransitionStatus: Ko,
		useFormState: Ko,
		useActionState: Ko,
		useOptimistic: Ko,
		useMemoCache: Ko,
		useCacheRefresh: Ko,
		useEffectEvent: Ko
	}, dc = {
		readContext: ya,
		use: as,
		useCallback: function(e, t) {
			return ts().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: ya,
		useEffect: Fs,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Ns(4194308, 4, Vs.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Ns(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Ns(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = ts();
			t = t === void 0 ? null : t;
			var r = e();
			if (Vo) {
				Ke(!0);
				try {
					e();
				} finally {
					Ke(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = ts();
			if (n !== void 0) {
				var i = n(t);
				if (Vo) {
					Ke(!0);
					try {
						n(t);
					} finally {
						Ke(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = rc.bind(null, q, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = ts();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = _s(e);
			var t = e.queue, n = ic.bind(null, q, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: Us,
		useDeferredValue: function(e, t) {
			return Ks(ts(), e, t);
		},
		useTransition: function() {
			var e = _s(!1);
			return e = Js.bind(null, q, e.queue, !0, !1), ts().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = q, a = ts();
			if (K) {
				if (n === void 0) throw Error(i(407));
				n = n();
			} else {
				if (n = t(), Zu === null) throw Error(i(349));
				Z & 127 || fs(r, t, n);
			}
			a.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return a.queue = o, Fs(ms.bind(null, r, o, e), [e]), r.flags |= 2048, js(9, { destroy: void 0 }, ps.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = ts(), t = Zu.identifierPrefix;
			if (K) {
				var n = Gi, r = Wi;
				n = (r & ~(1 << 32 - qe(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Ho++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = Go++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: $s,
		useFormState: Es,
		useActionState: Es,
		useOptimistic: function(e) {
			var t = ts();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = oc.bind(null, q, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: os,
		useCacheRefresh: function() {
			return ts().memoizedState = nc.bind(null, q);
		},
		useEffectEvent: function(e) {
			var t = ts(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (Y & 2) throw Error(i(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, fc = {
		readContext: ya,
		use: as,
		useCallback: Ws,
		useContext: ya,
		useEffect: Is,
		useImperativeHandle: Hs,
		useInsertionEffect: zs,
		useLayoutEffect: Bs,
		useMemo: Gs,
		useReducer: cs,
		useRef: Ms,
		useState: function() {
			return cs(ss);
		},
		useDebugValue: Us,
		useDeferredValue: function(e, t) {
			return qs(ns(), Lo.memoizedState, e, t);
		},
		useTransition: function() {
			var e = cs(ss)[0], t = ns().memoizedState;
			return [typeof e == "boolean" ? e : is(e), t];
		},
		useSyncExternalStore: ds,
		useId: ec,
		useHostTransitionStatus: $s,
		useFormState: Ds,
		useActionState: Ds,
		useOptimistic: function(e, t) {
			return vs(ns(), Lo, e, t);
		},
		useMemoCache: os,
		useCacheRefresh: tc,
		useEffectEvent: Rs
	}, pc = {
		readContext: ya,
		use: as,
		useCallback: Ws,
		useContext: ya,
		useEffect: Is,
		useImperativeHandle: Hs,
		useInsertionEffect: zs,
		useLayoutEffect: Bs,
		useMemo: Gs,
		useReducer: us,
		useRef: Ms,
		useState: function() {
			return us(ss);
		},
		useDebugValue: Us,
		useDeferredValue: function(e, t) {
			var n = ns();
			return Lo === null ? Ks(n, e, t) : qs(n, Lo.memoizedState, e, t);
		},
		useTransition: function() {
			var e = us(ss)[0], t = ns().memoizedState;
			return [typeof e == "boolean" ? e : is(e), t];
		},
		useSyncExternalStore: ds,
		useId: ec,
		useHostTransitionStatus: $s,
		useFormState: As,
		useActionState: As,
		useOptimistic: function(e, t) {
			var n = ns();
			return Lo === null ? (n.baseState = e, [e, n.queue.dispatch]) : vs(n, Lo, e, t);
		},
		useMemoCache: os,
		useCacheRefresh: tc,
		useEffectEvent: Rs
	};
	function mc(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : D({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var hc = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = Ad(), i = uo(r);
			i.payload = t, n != null && (i.callback = n), t = fo(e, i, r), t !== null && (Nd(t, e, r), po(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = Ad(), i = uo(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), t = fo(e, i, r), t !== null && (Nd(t, e, r), po(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = Ad(), r = uo(n);
			r.tag = 2, t != null && (r.callback = t), t = fo(e, r, n), t !== null && (Nd(t, e, n), po(t, e, n));
		}
	};
	function gc(e, t, n, r, i, a, o) {
		return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !Ir(n, r) || !Ir(i, a) : !0;
	}
	function _c(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && hc.enqueueReplaceState(t, t.state, null);
	}
	function vc(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = D({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function yc(e) {
		mi(e);
	}
	function bc(e) {
		console.error(e);
	}
	function xc(e) {
		mi(e);
	}
	function Sc(e, t) {
		try {
			var n = e.onUncaughtError;
			n(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function Cc(e, t, n) {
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
	function wc(e, t, n) {
		return n = uo(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			Sc(e, t);
		}, n;
	}
	function Tc(e) {
		return e = uo(e), e.tag = 3, e;
	}
	function Ec(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				Cc(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			Cc(t, n, r), typeof i != "function" && (_d === null ? _d = /* @__PURE__ */ new Set([this]) : _d.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function Dc(e, t, n, r, a) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && ga(t, n, a, !0), n = To.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return Eo === null ? Gd() : n.alternate === null && id === 0 && (id = 3), n.flags &= -257, n.flags |= 65536, n.lanes = a, r === Ka ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), mf(e, r, a)), !1;
					case 22: return n.flags |= 65536, r === Ka ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), mf(e, r, a)), !1;
				}
				throw Error(i(435, n.tag));
			}
			return mf(e, r, a), Gd(), !1;
		}
		if (K) return t = To.current, t === null ? (r !== ta && (t = Error(i(423), { cause: r }), ca(Ii(t, n))), e = e.current.alternate, e.flags |= 65536, a &= -a, e.lanes |= a, r = Ii(r, n), a = wc(e.stateNode, r, a), mo(e, a), id !== 4 && (id = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = a, r !== ta && (e = Error(i(422), { cause: r }), ca(Ii(e, n)))), !1;
		var o = Error(i(520), { cause: r });
		if (o = Ii(o, n), ud === null ? ud = [o] : ud.push(o), id !== 4 && (id = 2), t === null) return !0;
		r = Ii(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = a & -a, n.lanes |= e, e = wc(n.stateNode, r, e), mo(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (_d === null || !_d.has(o)))) return n.flags |= 65536, a &= -a, n.lanes |= a, a = Tc(a), Ec(a, e, n, r), mo(n, a), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var Oc = Error(i(461)), kc = !1;
	function Ac(e, t, n, r) {
		t.child = e === null ? oo(t, null, n, r) : ao(t, e.child, n, r);
	}
	function jc(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return va(t), r = Jo(e, t, n, o, a, i), s = Qo(), e !== null && !kc ? ($o(e, t, i), al(e, t, i)) : (K && s && Ji(t), t.flags |= 1, Ac(e, t, r, i), t.child);
	}
	function Mc(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !Di(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, Nc(e, t, a, r, i)) : (e = Ai(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !ol(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? Ir : n, n(o, r) && e.ref === t.ref) return al(e, t, i);
		}
		return t.flags |= 1, e = Oi(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function Nc(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (Ir(a, r) && e.ref === t.ref) {
				if (kc = !1, t.pendingProps = r = a, ol(e, i)) e.flags & 131072 && (kc = !0);
				else return t.lanes = e.lanes, al(e, t, i);
			}
		}
		return Vc(e, t, n, r, i);
	}
	function Pc(e, t, n, r) {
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
				return Ic(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && Va(t, a === null ? null : a.cachePool), a === null ? Co() : So(t, a), ko(t);
			else return r = t.lanes = 536870912, Ic(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && Va(t, null), Co(), Ao()) : (Va(t, a.cachePool), So(t, a), Ao(), t.memoizedState = null);
		return Ac(e, t, i, n), t.child;
	}
	function Fc(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function Ic(e, t, n, r, i) {
		var a = Ba();
		return a = a === null ? null : {
			parent: Ta._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && Va(t, null), Co(), ko(t), e !== null && ga(e, t, r, !0), t.childLanes = i, null;
	}
	function Lc(e, t) {
		return t = Xc({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function Rc(e, t, n) {
		return ao(t, e.child, null, n), e = Lc(t, t.pendingProps), e.flags |= 2, jo(t), t.memoizedState = null, e;
	}
	function zc(e, t, n) {
		var r = t.pendingProps, a = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (K) {
				if (r.mode === "hidden") return e = Lc(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Fc(null, e);
				if (Oo(t), (e = Qi) ? (e = am(e, ea), e = e !== null && e.data === "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ui === null ? null : {
						id: Wi,
						overflow: Gi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ni(e), n.return = t, t.child = n, Zi = t, Qi = null)) : e = null, e === null) throw na(t);
				return t.lanes = 536870912, null;
			}
			return Lc(t, r);
		}
		var o = e.memoizedState;
		if (o !== null) {
			var s = o.dehydrated;
			if (Oo(t), a) {
				if (t.flags & 256) t.flags &= -257, t = Rc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(i(558));
			} else if (kc || ga(e, t, n, !1), a = (n & e.childLanes) !== 0, kc || a) {
				if (bo.current === null) {
					if (r = Zu, r !== null && (s = dt(r, n), s !== 0 && s !== o.retryLane)) throw o.retryLane = s, xi(e, s), Nd(r, e, s), Oc;
					Gd();
				}
				t = Rc(e, t, n);
			} else e = o.treeContext, Qi = lm(s.nextSibling), Zi = t, K = !0, $i = null, ea = !1, e !== null && Xi(t, e), t = Lc(t, r), t.flags |= 134221824;
			return t;
		}
		return e = Oi(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function Bc(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(i(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function Vc(e, t, n, r, i) {
		return va(t), n = Jo(e, t, n, r, void 0, i), r = Qo(), e !== null && !kc ? ($o(e, t, i), al(e, t, i)) : (K && r && Ji(t), t.flags |= 1, Ac(e, t, n, i), t.child);
	}
	function Hc(e, t, n, r, i, a) {
		return va(t), t.updateQueue = null, n = Xo(t, r, n, i), Yo(e), r = Qo(), e !== null && !kc ? ($o(e, t, a), al(e, t, a)) : (K && r && Ji(t), t.flags |= 1, Ac(e, t, n, a), t.child);
	}
	function Uc(e, t, n, r, i) {
		if (va(t), t.stateNode === null) {
			var a = wi, o = n.contextType;
			typeof o == "object" && o && (a = ya(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = hc, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, co(t), o = n.contextType, a.context = typeof o == "object" && o ? ya(o) : wi, a.state = t.memoizedState, o = n.getDerivedStateFromProps, typeof o == "function" && (mc(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && hc.enqueueReplaceState(a, a.state, null), _o(t, r, a, i), go(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = vc(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = wi, typeof u == "object" && u && (o = ya(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && _c(t, a, r, o), so = !1;
			var f = t.memoizedState;
			a.state = f, _o(t, r, a, i), go(), l = t.memoizedState, s || f !== l || so ? (typeof d == "function" && (mc(t, n, d, r), l = t.memoizedState), (c = so || gc(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, lo(e, t), o = t.memoizedProps, u = vc(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = wi, typeof l == "object" && l && (c = ya(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && _c(t, a, r, c), so = !1, f = t.memoizedState, a.state = f, _o(t, r, a, i), go();
			var p = t.memoizedState;
			o !== d || f !== p || so || e !== null && e.dependencies !== null && _a(e.dependencies) ? (typeof s == "function" && (mc(t, n, s, r), p = t.memoizedState), (u = so || gc(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && _a(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, Bc(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = ao(t, e.child, null, i), t.child = ao(t, null, n, i)) : Ac(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = al(e, t, i), e;
	}
	function Wc(e, t, n, r) {
		return oa(), t.flags |= 256, Ac(e, t, n, r), t.child;
	}
	var Gc = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function Kc(e) {
		return {
			baseLanes: e,
			cachePool: Ha()
		};
	}
	function qc(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= cd), e;
	}
	function Jc(e, t, n) {
		var r = t.pendingProps, i = !1, a = !!(t.flags & 128), o;
		if ((o = a) || (o = e !== null && e.memoizedState === null ? !1 : !!(Mo.current & 2)), o && (i = !0, t.flags &= -129), o = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (K) {
				if (i ? Do(t) : Ao(), (e = Qi) ? (e = am(e, ea), e = e !== null && e.data !== "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ui === null ? null : {
						id: Wi,
						overflow: Gi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ni(e), n.return = t, t.child = n, Zi = t, Qi = null)) : e = null, e === null) throw na(t);
				return t.lanes = sm(e) ? 32 : 536870912, null;
			}
			return a = r.children, r = r.fallback, i ? (Ao(), i = t.mode, a = Xc({
				mode: "hidden",
				children: a
			}, i), r = ji(r, i, n, null), a.return = t, r.return = t, a.sibling = r, t.child = a, r = t.child, r.memoizedState = Kc(n), r.childLanes = qc(e, o, n), t.memoizedState = Gc, Fc(null, r)) : (Do(t), Yc(t, a));
		}
		var s = e.memoizedState;
		if (s !== null) {
			var c = s.dehydrated;
			if (c !== null) return Qc(e, t, a, o, r, c, s, n);
		}
		return i ? (Ao(), i = r.fallback, a = t.mode, s = e.child, c = s.sibling, r = Oi(s, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = s.subtreeFlags & 1206910976, c === null ? (i = ji(i, a, n, null), i.flags |= 2) : i = Oi(c, i), i.return = t, r.return = t, r.sibling = i, t.child = r, Fc(null, r), r = t.child, i = e.child.memoizedState, i === null ? i = Kc(n) : (a = i.cachePool, a === null ? a = Ha() : (s = Ta._currentValue, a = a.parent === s ? a : {
			parent: s,
			pool: s
		}), i = {
			baseLanes: i.baseLanes | n,
			cachePool: a
		}), r.memoizedState = i, r.childLanes = qc(e, o, n), t.memoizedState = Gc, Fc(e.child, r)) : (Do(t), n = e.child, e = n.sibling, n = Oi(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && (o = t.deletions, o === null ? (t.deletions = [e], t.flags |= 16) : o.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function Yc(e, t) {
		return t = Xc({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function Xc(e, t) {
		return e = Ei(22, e, null, t), e.lanes = 0, e;
	}
	function Zc(e, t, n) {
		return ao(t, e.child, null, n), e = Yc(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function Qc(e, t, n, r, a, o, s, c) {
		if (n) return t.flags & 256 ? (Do(t), t.flags &= -257, Zc(e, t, c)) : t.memoizedState === null ? (Ao(), o = a.fallback, s = t.mode, a = Xc({
			mode: "visible",
			children: a.children
		}, s), o = ji(o, s, c, null), o.flags |= 2, a.return = t, o.return = t, a.sibling = o, t.child = a, ao(t, e.child, null, c), a = t.child, a.memoizedState = Kc(c), a.childLanes = qc(e, r, c), t.memoizedState = Gc, Fc(null, a)) : (Ao(), t.child = e.child, t.flags |= 128, null);
		if (Do(t), sm(o)) {
			if (r = o.nextSibling && o.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (a = Error(i(419)), a.stack = "", a.digest = r, ca({
				value: a,
				source: null,
				stack: null
			})), Zc(e, t, c);
		}
		if (kc || ga(e, t, c, !1), r = (c & e.childLanes) !== 0, kc || r) {
			if (bo.current !== null) return Zc(e, t, c);
			if (r = Zu, r !== null && (a = dt(r, c), a !== 0 && a !== s.retryLane)) throw s.retryLane = a, xi(e, a), Nd(r, e, a), Oc;
			return om(o) || Gd(), Zc(e, t, c);
		}
		return om(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, Qi = lm(o.nextSibling), Zi = t, K = !0, $i = null, ea = !1, e !== null && Xi(t, e), t = Yc(t, a.children), t.flags |= 134221824, t);
	}
	function $c(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), ma(e.return, t, n);
	}
	function el(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && Fo(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function tl(e, t, n, r, i, a) {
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
	function nl(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function rl(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = Mo.current;
		if (t.flags & 128) return No(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, No(t, o), i === "backwards" && e !== null ? (nl(e), Ac(e, t, r, n), nl(e)) : Ac(e, t, r, n), r = K ? Bi : 0, !s && e !== null && e.flags & 128) a: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && $c(e, n, t);
			else if (e.tag === 19) $c(e, n, t);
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
				n = el(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, nl(t)), tl(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if (e = i.alternate, e !== null && Fo(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				tl(t, !0, n, null, a, r);
				break;
			case "together":
				tl(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: n = el(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), tl(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function il(e, t, n) {
		var r = t.pendingProps;
		return fa(t, t.type, r.value), Ac(e, t, r.children, n), t.child;
	}
	function al(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), ad |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (ga(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(i(153));
		if (t.child !== null) {
			for (e = t.child, n = Oi(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = Oi(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function ol(e, t) {
		return (e.lanes & t) !== 0 || (e = e.dependencies, !!(e !== null && _a(e)));
	}
	function sl(e, t, n) {
		switch (t.tag) {
			case 3:
				ye(t, t.stateNode.containerInfo), fa(t, Ta, e.memoizedState.cache), oa();
				break;
			case 27:
			case 5:
				xe(t);
				break;
			case 4:
				ye(t, t.stateNode.containerInfo);
				break;
			case 10:
				fa(t, t.type, t.memoizedProps.value);
				break;
			case 31:
				if (t.memoizedState !== null) return t.flags |= 128, Oo(t), null;
				break;
			case 13:
				var r = t.memoizedState;
				if (r !== null) {
					if (r.dehydrated !== null) return Do(t), t.flags |= 128, null;
					r = ga(e, t, n, !1);
					var i = t.child.childLanes;
					return r || (n & i) !== 0 ? Jc(e, t, n) : (Do(t), e = al(e, t, n), e === null ? null : e.sibling);
				}
				Do(t);
				break;
			case 19:
				if (t.flags & 128) return rl(e, t, n);
				if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (ga(e, t, n, !1), (n & t.childLanes) !== 0), i) {
					if (r) return rl(e, t, n);
					t.flags |= 128;
				}
				if (i = t.memoizedState, i !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), No(t, Mo.current), r) break;
				return null;
			case 22: return t.lanes = 0, Pc(e, t, n, t.pendingProps);
			case 24: fa(t, Ta, e.memoizedState.cache);
		}
		return al(e, t, n);
	}
	function cl(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) kc = !0;
			else {
				if (!ol(e, n) && !(t.flags & 128)) return kc = !1, sl(e, t, n);
				kc = !!(e.flags & 131072);
			}
		} else kc = !1, K && t.flags & 1048576 && qi(t, Bi, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				a: {
					var r = t.pendingProps;
					if (e = Ya(t.elementType), t.type = e, typeof e == "function") Di(e) ? (r = vc(e, r), t.tag = 1, t = Uc(null, t, e, r, n)) : (t.tag = 0, t = Vc(null, t, e, r, n));
					else {
						if (e != null) {
							var a = e.$$typeof;
							if (a === I) {
								t.tag = 11, t = jc(null, t, e, r, n);
								break a;
							}
							if (a === R) {
								t.tag = 14, t = Mc(null, t, e, r, n);
								break a;
							}
							if (a === F) {
								t.tag = 10, t.type = e, t = il(null, t, n);
								break a;
							}
						}
						throw t = ce(e) || e, Error(i(306, t, ""));
					}
				}
				return t;
			case 0: return Vc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, a = vc(r, t.pendingProps), Uc(e, t, r, a, n);
			case 3:
				a: {
					if (ye(t, t.stateNode.containerInfo), e === null) throw Error(i(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					a = o.element, lo(e, t), _o(t, r, null, n);
					var s = t.memoizedState;
					if (r = s.cache, fa(t, Ta, r), r !== o.cache && ha(t, [Ta], n, !0), go(), r = s.element, o.isDehydrated) {
						if (o = {
							element: r,
							isDehydrated: !1,
							cache: s.cache
						}, t.updateQueue.baseState = o, t.memoizedState = o, t.flags & 256) {
							t = Wc(e, t, r, n);
							break a;
						}
						if (r !== a) {
							a = Ii(Error(i(424)), t), ca(a), t = Wc(e, t, r, n);
							break a;
						}
						switch (e = t.stateNode.containerInfo, e.nodeType) {
							case 9:
								e = e.body;
								break;
							default: e = e.nodeName === "HTML" ? e.ownerDocument.body : e;
						}
						for (Qi = lm(e.firstChild), Zi = t, K = !0, $i = null, ea = !0, n = oo(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 134221824, n = n.sibling;
					} else {
						if (oa(), r === a) {
							t = al(e, t, n);
							break a;
						}
						Ac(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return Bc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : K || (t.stateNode = fp(t.type, t.pendingProps, _e.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return xe(t), e === null && K && (r = t.stateNode = hm(t.type, t.pendingProps, _e.current), Zi = t, ea = !0, a = Qi, Sp(t.type) ? (um = a, Qi = lm(r.firstChild)) : Qi = a), Ac(e, t, t.pendingProps.children, n), Bc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && K && ((a = r = Qi) && (r = rm(r, t.type, t.pendingProps, ea), r === null ? a = !1 : (t.stateNode = r, Zi = t, Qi = lm(r.firstChild), ea = !1, a = !0)), a || na(t)), xe(t), a = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, pp(a, o) ? r = null : s !== null && pp(a, s) && (t.flags |= 32), t.memoizedState !== null && (a = Jo(e, t, Zo, null, null, n), sh._currentValue = a), Bc(e, t), Ac(e, t, r, n), t.child;
			case 6: return e === null && K && ((e = n = Qi) && (n = im(n, t.pendingProps, ea), n === null ? e = !1 : (t.stateNode = n, Zi = t, Qi = null, e = !0)), e || na(t)), null;
			case 13: return Jc(e, t, n);
			case 4: return ye(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = ao(t, null, r, n) : Ac(e, t, r, n), t.child;
			case 11: return jc(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, Bc(e, t), Ac(e, t, r, n), t.child;
			case 8: return Ac(e, t, t.pendingProps.children, n), t.child;
			case 12: return Ac(e, t, t.pendingProps.children, n), t.child;
			case 10: return il(e, t, n);
			case 9: return a = t.type._context, r = t.pendingProps.children, va(t), a = ya(a), r = r(a), t.flags |= 1, Ac(e, t, r, n), t.child;
			case 14: return Mc(e, t, t.type, t.pendingProps, n);
			case 15: return Nc(e, t, t.type, t.pendingProps, n);
			case 19: return rl(e, t, n);
			case 31: return zc(e, t, n);
			case 22: return Pc(e, t, n, t.pendingProps);
			case 24: return va(t), r = ya(Ta), e === null ? (a = Ba(), a === null && (a = Zu, o = Ea(), a.pooledCache = o, o.refCount++, o !== null && (a.pooledCacheLanes |= n), a = o), t.memoizedState = {
				parent: r,
				cache: a
			}, co(t), fa(t, Ta, a)) : ((e.lanes & n) !== 0 && (lo(e, t), _o(t, null, null, n), go()), a = e.memoizedState, o = t.memoizedState, a.parent === r ? (r = o.cache, fa(t, Ta, r), r !== a.cache && ha(t, [Ta], n, !0)) : (a = {
				parent: r,
				cache: r
			}, t.memoizedState = a, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = a), fa(t, Ta, r))), Ac(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : K && Ji(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : Bc(e, t), Ac(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(i(156, t.tag));
	}
	function ll(e) {
		e.flags |= 4;
	}
	function ul(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? Jm(t, r) : Jm(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (Hd()) e.flags |= 8192;
				else throw Xa = Ka, Wa;
			}
		} else e.flags &= -16777217;
	}
	function dl(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !Ym(t)) {
			if (Hd()) e.flags |= 8192;
			else throw Xa = Ka, Wa;
		}
	}
	function fl(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : at(), e.lanes |= t, ld |= t);
	}
	function pl(e, t) {
		if (!K) switch (e.tailMode) {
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
	function ml(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 1206910976, r |= i.flags & 1206910976, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function hl(e, t, n) {
		var r = t.pendingProps;
		switch (Yi(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14: return ml(t), null;
			case 1: return ml(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), pa(Ta), be(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (aa(t) ? ll(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, sa())), ml(t), null;
			case 26:
				var a = t.type, o = t.memoizedState;
				return e === null ? (ll(t), o === null ? (ml(t), ul(t, a, null, r, n)) : (ml(t), dl(t, o))) : o ? o === e.memoizedState ? (ml(t), t.flags &= -16777217) : (ll(t), ml(t), dl(t, o)) : (e = e.memoizedProps, e !== r && ll(t), ml(t), ul(t, a, e, r, n)), null;
			case 27:
				if (Se(t), n = _e.current, a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && ll(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return ml(t), t.subtreeFlags &= -33554433, null;
					}
					e = he.current, aa(t) ? ra(t, e) : (e = hm(a, r, n), t.stateNode = e, ll(t));
				}
				return ml(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (Se(t), a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && ll(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return ml(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = he.current, aa(t)) ra(t, o);
					else {
						var s = lp(_e.current);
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
						r && ll(t);
					}
				}
				return ml(t), t.subtreeFlags &= -33554433, ul(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && ll(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(i(166));
					if (e = _e.current, aa(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, a = Zi, a !== null) switch (a.tag) {
							case 27:
							case 5: r = a.memoizedProps;
						}
						e[_t] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || ep(e.nodeValue, n)), e || na(t, !0);
					} else e = lp(e).createTextNode(r), e[_t] = t, t.stateNode = e;
				}
				return ml(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = aa(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(i(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(i(557));
							e[_t] = t;
						} else oa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						ml(t), e = !1;
					} else n = sa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (jo(t), t) : (jo(t), null);
					if (t.flags & 128) throw Error(i(558));
				}
				return ml(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (a = aa(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!a) throw Error(i(318));
							if (a = t.memoizedState, a = a === null ? null : a.dehydrated, !a) throw Error(i(317));
							a[_t] = t;
						} else oa(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						ml(t), a = !1;
					} else a = sa(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = a), a = !0;
					if (!a) return t.flags & 256 ? (jo(t), t) : (jo(t), null);
				}
				return jo(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, a = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (a = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== a && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), fl(t, t.updateQueue), ml(t), null);
			case 4: return be(), e === null && Wf(t.stateNode.containerInfo), t.flags |= 67108864, ml(t), null;
			case 10: return pa(t.type), ml(t), null;
			case 19:
				if (Po(t), r = t.memoizedState, r === null) return ml(t), null;
				if (a = !!(t.flags & 128), o = r.rendering, o === null) {
					if (a) pl(r, !1);
					else {
						if (id !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (o = Fo(e), o !== null) {
								for (t.flags |= 128, pl(r, !1), e = o.updateQueue, t.updateQueue = e, fl(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) ki(n, e), n = n.sibling;
								return No(t, Mo.current & 1 | 2), K && Ki(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && Fe() > hd && (t.flags |= 128, a = !0, pl(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!a) {
						if (e = Fo(o), e !== null) {
							if (t.flags |= 128, a = !0, e = e.updateQueue, t.updateQueue = e, fl(t, e), pl(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !K) return ml(t), null;
						} else 2 * Fe() - r.renderingStartTime > hd && n !== 536870912 && (t.flags |= 128, a = !0, pl(r, !1), t.lanes = 4194304);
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
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = Fe(), e.sibling = null, o = Mo.current, o = a ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || K ? No(t, o) : (n = o, U(To, t), U(Mo, n), Eo === null && (Eo = t)), K && Ki(t, r.treeForkCount), e;
				}
				return ml(t), null;
			case 22:
			case 23: return jo(t), wo(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (ml(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : ml(t), n = t.updateQueue, n !== null && fl(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && me(za), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), pa(Ta), ml(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, ml(t), null;
		}
		throw Error(i(156, t.tag));
	}
	function gl(e, t) {
		switch (Yi(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return pa(Ta), be(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return Se(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (jo(t), t.alternate === null) throw Error(i(340));
					oa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (jo(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(i(340));
					oa();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return Po(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return be(), null;
			case 10: return pa(t.type), null;
			case 22:
			case 23: return jo(t), wo(), e !== null && me(za), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return pa(Ta), null;
			case 25: return null;
			default: return null;
		}
	}
	function _l(e, t) {
		switch (Yi(t), t.tag) {
			case 3:
				pa(Ta), be();
				break;
			case 26:
			case 27:
			case 5:
				Se(t);
				break;
			case 4:
				be();
				break;
			case 31:
				t.memoizedState !== null && jo(t);
				break;
			case 13:
				jo(t);
				break;
			case 19:
				Po(t);
				break;
			case 10:
				pa(t.type);
				break;
			case 22:
			case 23:
				jo(t), wo(), e !== null && me(za);
				break;
			case 24: pa(Ta);
		}
	}
	function vl(e, t) {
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
			pf(t, t.return, e);
		}
	}
	function yl(e, t, n) {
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
								pf(i, c, e);
							}
						}
					}
					r = r.next;
				} while (r !== a);
			}
		} catch (e) {
			pf(t, t.return, e);
		}
	}
	function bl(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				yo(t, n);
			} catch (t) {
				pf(e, e.return, t);
			}
		}
	}
	function xl(e, t, n) {
		n.props = vc(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			pf(e, t, n);
		}
	}
	function Sl(e, t) {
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
						var i = e.stateNode, a = di(e.memoizedProps, i);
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
			pf(e, t, n);
		}
	}
	function Cl(e, t) {
		var n = e.ref, r = e.refCleanup;
		if (n !== null) {
			if (typeof r == "function") try {
				r();
			} catch (n) {
				pf(e, t, n);
			} finally {
				e.refCleanup = null, e = e.alternate, e != null && (e.refCleanup = null);
			}
			else if (typeof n == "function") try {
				n(null);
			} catch (n) {
				pf(e, t, n);
			}
			else n.current = null;
		}
	}
	function wl(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) em(e.stateNode, t[n]);
	}
	function Tl(e) {
		for (var t = e.return; t !== null && (Ol(t) && em(e.stateNode, t.stateNode), !Dl(t));) t = t.return;
	}
	function El(e) {
		for (var t = e.return; t !== null && (Ol(t) && tm(e.stateNode, t.stateNode), !Dl(t));) t = t.return;
	}
	function Dl(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function Ol(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function kl(e) {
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
			pf(e, e.return, t);
		}
	}
	function Al(e, t, n) {
		try {
			var r = e.stateNode;
			ip(r, e.type, n, t), r[vt] = t;
		} catch (t) {
			pf(e, e.return, t);
		}
	}
	function jl(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && Sp(e.type) || e.tag === 4;
	}
	function Ml(e) {
		a: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || jl(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && Sp(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue a;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function Nl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = fn)), wl(e, r), G = !0;
		else if (i !== 4 && (i === 27 && (wl(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Nl(e, t, n, r), e = e.sibling; e !== null;) Nl(e, t, n, r), e = e.sibling;
	}
	function Pl(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), wl(e, r), G = !0;
		else if (i !== 4 && (i === 27 && (wl(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Pl(e, t, n, r), e = e.sibling; e !== null;) Pl(e, t, n, r), e = e.sibling;
	}
	function Fl(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[_t] = e, t[vt] = n;
		} catch (t) {
			pf(e, e.return, t);
		}
	}
	var Il = !1, Ll = null;
	function Rl(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (Il = !0);
	}
	var zl = null;
	function Bl() {
		var e = zl;
		return zl = null, e;
	}
	var Vl = 0;
	function Hl(e, t, n, r, i) {
		return Vl = 0, Ul(e.child, t, n, r, i);
	}
	function Ul(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = Op(o);
					r.push(s), s.view && (a = !0);
				} else a || Op(o).view && (a = !0);
				Il = !0, Tp(o, Vl === 0 ? t : t + "_" + Vl, n), Vl++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || Ul(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function Wl(e, t) {
		for (; e !== null;) e.tag === 5 ? Ep(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || Wl(e.child, t), e = e.sibling;
	}
	function Gl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (Gl(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(i(544));
				var n = t.name;
				t = pi(t.default, t.share), t !== "none" && (Hl(e, n, t, null, !1) || Wl(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function Kl(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = di(r, n), a = pi(r.default, n.paired ? r.share : r.enter);
			a === "none" ? Gl(e) : Hl(e, i, a, null, !1) ? (Gl(e), n.paired || t || Md(e, r.onEnter)) : Wl(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Kl(e, t), e = e.sibling;
		else Gl(e);
	}
	function ql(e) {
		if (Ll !== null && Ll.size !== 0) {
			var t = Ll;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = pi(n.default, n.share);
								if (a !== "none" && (Hl(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, Md(e, n.onShare)) : Wl(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					ql(e);
				}
				e = e.sibling;
			}
		}
	}
	function Jl(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = di(t, e.stateNode), r = Ll === null ? void 0 : Ll.get(n), i = pi(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (Hl(e, n, i, null, !1) ? r === void 0 ? Md(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, Ll.delete(n), Md(e, t.onShare)) : Wl(e.child, !1)), Ll !== null && ql(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Jl(e), e = e.sibling;
		else Ll !== null && ql(e);
	}
	function Yl(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = di(t, e.stateNode);
				t = pi(t.default, t.update), e.flags &= -5, t !== "none" && Hl(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && Yl(e);
			e = e.sibling;
		}
	}
	function Xl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, Wl(e.child, !1));
				}
				Xl(e);
			}
			e = e.sibling;
		}
	}
	function Zl(e) {
		if (e.tag === 30) e.stateNode.paired = null, Wl(e.child, !1), Xl(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Zl(e), e = e.sibling;
		else Xl(e);
	}
	function Ql(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? Wl(e.child, !1) : e.subtreeFlags & 33554432 && Ql(e), e = e.sibling;
	}
	function $l(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && Vl < a.length) {
					var l = a[Vl], u = Op(c);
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
				e.flags & 4 && Tp(c, Vl === 0 ? n : n + "_" + Vl, i), s && e.flags & 4 || (zl === null && (zl = []), zl.push(c, Vl === 0 ? r : r + "_" + Vl, t.memoizedProps)), Vl++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : $l(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function eu(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = di(n, r), a = pi(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(kp);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				Vl = 0, i = $l(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || Md(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && eu(e, t);
			e = e.sibling;
		}
	}
	var tu = !1, J = !1, nu = !1, ru = !1, iu = typeof WeakSet == "function" ? WeakSet : Set, au = null, ou = !1, su = !1, cu = !1, lu = !1;
	function uu(e, t, n) {
		if (e = e.containerInfo, sp = gh, e = Vr(e), Hr(e)) {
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
		}, gh = !1, n = (n & 335544064) === n, au = t, t = n ? 9270 : 1024; au !== null;) {
			if (e = au, n && (r = e.deletions, r !== null)) for (a = 0; a < r.length; a++) n && Jl(r[a]);
			if (e.alternate === null && e.flags & 2) n && Rl(e), du(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && Jl(r), du(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && Rl(e), du(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, au = r) : (n && Yl(e), du(n));
			}
		}
		Ll = null;
	}
	function du(e) {
		for (; au !== null;) {
			var t = au, n = e, r = t.alternate, a = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (a & 1024 && r !== null) {
						n = void 0, a = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = vc(t.type, a);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							pf(t, t.return, e);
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
					n && r !== null && (n = di(r.memoizedProps, r.stateNode), a = t.memoizedProps, a = pi(a.default, a.update), a !== "none" && Hl(r, n, a, r.memoizedState = [], !0));
					break;
				default: if (a & 1024) throw Error(i(163));
			}
			if (r = t.sibling, r !== null) {
				r.return = t.return, au = r;
				break;
			}
			au = t.return;
		}
	}
	function fu(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				Mu(e, n), r & 4 && vl(5, n);
				break;
			case 1:
				if (Mu(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						pf(n, n.return, e);
					}
					else {
						var i = vc(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							pf(n, n.return, e);
						}
					}
				}
				r & 64 && bl(n), r & 512 && Sl(n, n.return);
				break;
			case 3:
				if (Mu(e, n), r & 64 && (e = n.updateQueue, e !== null)) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
							t = n.child.stateNode;
							break;
						case 1: t = n.child.stateNode;
					}
					try {
						yo(e, t);
					} catch (e) {
						pf(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && Fl(n);
			case 26:
			case 5:
				Mu(e, n), t === null && r & 4 && kl(n), r & 512 && Sl(n, n.return);
				break;
			case 12:
				Mu(e, n);
				break;
			case 31:
				Mu(e, n), r & 4 && xu(e, n);
				break;
			case 13:
				Mu(e, n), r & 4 && Su(e, n), r & 64 && (e = n.memoizedState, e !== null && (e = e.dehydrated, e !== null && (n = _f.bind(null, n), cm(e, n))));
				break;
			case 22:
				if (r = n.memoizedState !== null || tu, !r) {
					var a = t !== null && t.memoizedState !== null || J;
					t = tu, i = J, tu = r, (J = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), Pu(e, n, r)) : Mu(e, n), tu = t, J = i;
				}
				break;
			case 30:
				Mu(e, n), r & 512 && Sl(n, n.return);
				break;
			case 7: r & 512 && Sl(n, n.return);
			default: Mu(e, n);
		}
	}
	function pu(e, t) {
		for (e = e.child; e !== null;) mu(e, t), e = e.sibling;
	}
	function mu(e, t) {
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
					pf(e, e.return, t);
				}
				hu(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, G = !0;
				} catch (t) {
					pf(e, e.return, t);
				}
				break;
			case 18:
				try {
					var s = e.stateNode;
					t ? wp(s, !0) : wp(e.stateNode, !1);
				} catch (t) {
					pf(e, e.return, t);
				}
				break;
			case 22:
			case 23:
				e.memoizedState === null && pu(e, t);
				break;
			default: pu(e, t);
		}
	}
	function hu(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			a: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						mu(n, r);
						break a;
					case 22:
						n.memoizedState === null && hu(n, r);
						break a;
					default: hu(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function gu(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, gu(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && Et(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var _u = null, vu = !1;
	function yu(e, t, n) {
		for (n = n.child; n !== null;) bu(e, t, n), n = n.sibling;
	}
	function bu(e, t, n) {
		if (Ge && typeof Ge.onCommitFiberUnmount == "function") try {
			Ge.onCommitFiberUnmount(We, n);
		} catch {}
		switch (n.tag) {
			case 26:
				J || Cl(n, t), yu(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !J && (n = n.stateNode, n.parentNode.removeChild(n));
				break;
			case 27:
				J || Cl(n, t), El(n);
				var r = _u, i = vu;
				Sp(n.type) && (_u = n.stateNode, vu = !1), yu(e, t, n), gm(n.stateNode, n.type, n.memoizedProps), _u = r, vu = i;
				break;
			case 5: J || Cl(n, t), El(n);
			case 6:
				if (n.tag === 6 && El(n), r = _u, i = vu, _u = null, yu(e, t, n), _u = r, vu = i, _u !== null) {
					if (vu) try {
						(_u.nodeType === 9 ? _u.body : _u.nodeName === "HTML" ? _u.ownerDocument.body : _u).removeChild(n.stateNode), G = !0;
					} catch (e) {
						pf(n, t, e);
					}
					else try {
						_u.removeChild(n.stateNode), G = !0;
					} catch (e) {
						pf(n, t, e);
					}
				}
				break;
			case 18:
				_u !== null && (vu ? (e = _u, Cp(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), Hh(e)) : Cp(_u, n.stateNode));
				break;
			case 4:
				r = _u, i = vu, _u = n.stateNode.containerInfo, vu = !0, yu(e, t, n), _u = r, vu = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				yl(2, n, t), J || yl(4, n, t), yu(e, t, n);
				break;
			case 1:
				J || (Cl(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function" && xl(n, t, r)), yu(e, t, n);
				break;
			case 21:
				yu(e, t, n);
				break;
			case 22:
				J = (r = J) || n.memoizedState !== null, yu(e, t, n), J = r;
				break;
			case 30:
				Cl(n, t), yu(e, t, n);
				break;
			case 7:
				J || Cl(n, t), yu(e, t, n);
				break;
			default: yu(e, t, n);
		}
	}
	function xu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null))) {
			e = e.dehydrated;
			try {
				Hh(e);
			} catch (e) {
				pf(t, t.return, e);
			}
		}
	}
	function Su(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null && (e = e.dehydrated, e !== null)))) try {
			Hh(e);
		} catch (e) {
			pf(t, t.return, e);
		}
	}
	function Cu(e) {
		switch (e.tag) {
			case 31:
			case 13:
			case 19:
				var t = e.stateNode;
				return t === null && (t = e.stateNode = new iu()), t;
			case 22: return e = e.stateNode, t = e._retryCache, t === null && (t = e._retryCache = new iu()), t;
			default: throw Error(i(435, e.tag));
		}
	}
	function wu(e, t) {
		var n = Cu(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = vf.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function Tu(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var a = 0; a < r.length; a++) {
			var o = r[a], s = e, c = t, l = c;
			a: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (Sp(l.type)) {
							_u = l.stateNode, vu = !1;
							break a;
						}
						break;
					case 5:
						_u = l.stateNode, vu = !1;
						break a;
					case 3:
					case 4:
						_u = l.stateNode.containerInfo, vu = !0;
						break a;
				}
				l = l.return;
			}
			if (_u === null) throw Error(i(160));
			bu(s, c, o), _u = null, vu = !1, s = o.alternate, s !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) Du(t, e, n), t = t.sibling;
	}
	var Eu = null;
	function Du(e, t, n) {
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
				Tu(t, e, n), Ou(e), a & 4 && (yl(3, e, e.return), vl(3, e), yl(5, e, e.return));
				break;
			case 1:
				Tu(t, e, n), Ou(e), a & 512 && (J || r === null || Cl(r, r.return)), a & 64 && tu && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (o = Eu, Tu(t, e, n), Ou(e), a & 512 && (J || r === null || Cl(r, r.return)), a & 4) {
					if (a = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (tu) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, a = o.ownerDocument || o;
										b: switch (t) {
											case "title":
												r = a.getElementsByTagName("title")[0], (!r || r[wt] || r[_t] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = a.createElement(t), a.head.insertBefore(r, a.querySelector("head > title"))), np(r, t, n), r[_t] = e, jt(r), t = r;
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
										r[_t] = e, jt(r), t = r;
									}
									e.stateNode = t;
								}
							} else tu || Km(o, e.type, e.stateNode);
						} else e.stateNode = Bm(o, n, e.memoizedProps);
					} else a === n ? n === null && e.stateNode !== null && Al(e, e.memoizedProps, r.memoizedProps) : (a === null ? (t = r.stateNode, t === null || J || t.parentNode.removeChild(t)) : a.count--, n === null ? tu || Km(o, e.type, e.stateNode) : Bm(o, n, e.memoizedProps));
				}
				break;
			case 27:
				Tu(t, e, n), Ou(e), a & 512 && (J || r === null || Cl(r, r.return)), r !== null && a & 4 && Al(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = nu, nu = !1, Tu(t, e, n), nu = o, Ou(e), a & 512 && (J || r === null || Cl(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						rn(t, ""), G = !0;
					} catch (t) {
						pf(e, e.return, t);
					}
				}
				a & 4 && e.stateNode != null && (t = e.memoizedProps, Al(e, t, r === null ? t : r.memoizedProps)), a & 1024 && (ru = !0);
				break;
			case 6:
				if (Tu(t, e, n), Ou(e), a & 4) {
					if (e.stateNode === null) throw Error(i(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, G = !0;
					} catch (t) {
						pf(e, e.return, t);
					}
				}
				break;
			case 3:
				if (G = !1, Wm = null, o = Eu, Eu = bm(t.containerInfo), Tu(t, e, n), Eu = o, Ou(e), a & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					pf(e, e.return, t);
				}
				ru && (ru = !1, ku(e)), G = !1;
				break;
			case 4:
				a = nu, nu = tu, r = Bt(), o = Eu, Eu = bm(e.stateNode.containerInfo), Tu(t, e, n), Ou(e), Eu = o, G && su && (cu = !0), G = r, nu = a;
				break;
			case 12:
				Tu(t, e, n), Ou(e);
				break;
			case 31:
				Tu(t, e, n), Ou(e), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, wu(e, t)));
				break;
			case 13:
				Tu(t, e, n), Ou(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (pd = Fe()), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, wu(e, t)));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = tu, l = J, u = nu;
				tu = c || o, nu = u || o, J = l || s, Tu(t, e, n), J = l, nu = u, tu = c, Ou(e), a & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || tu || J || (t = s || J, n = tu, r = J, tu = o || tu, J = t, Nu(e, 2), tu = n, J = r), !o && nu || pu(e, o)), a & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, wu(e, n))));
				break;
			case 19:
				Tu(t, e, n), Ou(e), a & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, wu(e, t)));
				break;
			case 30:
				a & 512 && (J || r === null || Cl(r, r.return)), a = Bt(), o = su, s = (n & 335544064) === n, c = e.memoizedProps, su = s && pi(c.default, c.update) !== "none", Tu(t, e, n), Ou(e), s && r !== null && G && (e.flags |= 4), su = o, G = a;
				break;
			case 21: break;
			case 7: a & 512 && (J || r === null || Cl(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: Tu(t, e, n), Ou(e);
		}
	}
	function Ou(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (jl(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var a = e.return; a !== null;) {
					if (Ol(a)) {
						var o = a.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (Dl(a)) break;
					a = a.return;
				}
				var s = r;
				if (n == null) throw Error(i(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						Pl(e, Ml(e), c, s);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (rn(l, ""), n.flags &= -33), Pl(e, Ml(e), l, s);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						Nl(e, Ml(e), u, s);
						break;
					default: throw Error(i(161));
				}
			} catch (t) {
				pf(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function ku(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			ku(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, gh = !0, t.reset(), gh = !1), e = e.sibling;
		}
	}
	function Au(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) ju(t, e), t = t.sibling;
		else eu(t, !1);
	}
	function ju(e, t) {
		var n = e.alternate;
		if (n === null) Kl(e, !1);
		else switch (e.tag) {
			case 3:
				if (lu = ou = !1, Bl(), Au(t, e), !ou && !cu) {
					if (e = zl, e !== null) for (var r = 0; r < e.length; r += 3) {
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
					})), lu = !0;
				}
				zl = null;
				break;
			case 5:
				Au(t, e);
				break;
			case 4:
				r = ou, ou = !1, Au(t, e), ou && (cu = !0), ou = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? Au(t, e) : Kl(e, !1));
				break;
			case 30:
				r = ou, i = Bl(), ou = !1, Au(t, e), ou && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = di(a, o), o = di(n.memoizedProps, o);
				var s = pi(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, Vl = 0, t = $l(e, n, t, o, s, a, !0), Vl !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (Md(e, e.memoizedProps.onUpdate), zl = i) : i !== null && (i.push.apply(i, zl), zl = i), ou = e.flags & 32 ? !0 : r;
				break;
			default: Au(t, e);
		}
	}
	function Mu(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) fu(e, t.alternate, t), t = t.sibling;
	}
	function Nu(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					yl(4, n, n.return), Nu(n, r);
					break;
				case 1:
					Cl(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && xl(n, n.return, i), Nu(n, r);
					break;
				case 27: r & 2 && gm(n.stateNode, n.type, n.memoizedProps);
				case 5:
					Cl(n, n.return), n.tag !== 5 && n.tag !== 27 || El(n), Nu(n, r);
					break;
				case 6:
					El(n);
					break;
				case 26:
					Cl(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || J || i.parentNode.removeChild(i), Nu(n, r);
					break;
				case 22:
					n.memoizedState === null && Nu(n, r);
					break;
				case 30:
					Cl(n, n.return), Nu(n, r);
					break;
				case 7: Cl(n, n.return);
				default: Nu(n, r);
			}
			e = e.sibling;
		}
	}
	function Pu(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					Pu(i, a, n), vl(4, a);
					break;
				case 1:
					if (Pu(i, a, n), r = a, i = r.stateNode, typeof i.componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						pf(r, r.return, e);
					}
					if (r = a, i = r.updateQueue, i !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) vo(l[i], c);
						} catch (e) {
							pf(r, r.return, e);
						}
					}
					s && o & 64 && bl(a), Sl(a, a.return);
					break;
				case 27: n & 2 && Fl(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || Tl(a), Pu(i, a, n), s && r === null && o & 4 && kl(a), Sl(a, a.return);
					break;
				case 6:
					Tl(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || tu || Km(bm(c.ownerDocument), a.type, c), Pu(i, a, n), s && r === null && o & 4 && kl(a), Sl(a, a.return);
					break;
				case 12:
					Pu(i, a, n);
					break;
				case 31:
					Pu(i, a, n), s && o & 4 && xu(i, a);
					break;
				case 13:
					Pu(i, a, n), s && o & 4 && Su(i, a);
					break;
				case 22:
					a.memoizedState === null && Pu(i, a, n), Sl(a, a.return);
					break;
				case 30:
					Pu(i, a, n), Sl(a, a.return);
					break;
				case 7: Sl(a, a.return);
				default: Pu(i, a, n);
			}
			t = t.sibling;
		}
	}
	function Fu(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && Da(n));
	}
	function Iu(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== e && (t.refCount++, e != null && Da(e));
	}
	function Lu(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) Ru(e, t, n, r), t = t.sibling;
		else i && Ql(t);
	}
	function Ru(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && Zl(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				Lu(e, t, n, r), a & 2048 && vl(9, t);
				break;
			case 1:
				Lu(e, t, n, r);
				break;
			case 3:
				Lu(e, t, n, r), i && lu && (e = e.containerInfo, e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, e.style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), e = e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== a && (t.refCount++, a != null && Da(a)));
				break;
			case 12:
				if (a & 2048) {
					Lu(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						pf(t, t.return, e);
					}
				} else Lu(e, t, n, r);
				break;
			case 31:
				Lu(e, t, n, r);
				break;
			case 13:
				Lu(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && Zl(t), o._visibility & 2 ? Lu(e, t, n, r) : (o._visibility |= 2, zu(e, t, n, r, !!(t.subtreeFlags & 10256) || !1))) : (i && s !== null && s.memoizedState === null && Zl(s), o._visibility & 2 ? Lu(e, t, n, r) : Bu(e, t)), a & 2048 && Fu(s, t);
				break;
			case 24:
				Lu(e, t, n, r), a & 2048 && Iu(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate, a !== null && (Wl(a.child, !0), Wl(t.child, !0))), Lu(e, t, n, r);
				break;
			default: Lu(e, t, n, r);
		}
	}
	function zu(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256) || !1, t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					zu(a, o, s, c, i), vl(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, zu(a, o, s, c, i)) : u._visibility & 2 ? zu(a, o, s, c, i) : Bu(a, o), i && l & 2048 && Fu(o.alternate, o);
					break;
				case 24:
					zu(a, o, s, c, i), i && l & 2048 && Iu(o.alternate, o);
					break;
				default: zu(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function Bu(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					Bu(n, r), i & 2048 && Fu(r.alternate, r);
					break;
				case 24:
					Bu(n, r), i & 2048 && Iu(r.alternate, r);
					break;
				default: Bu(n, r);
			}
			t = t.sibling;
		}
	}
	var Vu = 8192;
	function Hu(e, t, n) {
		if (e.subtreeFlags & Vu) for (e = e.child; e !== null;) Uu(e, t, n), e = e.sibling;
	}
	function Uu(e, t, n) {
		switch (e.tag) {
			case 26:
				Hu(e, t, n), e.flags & Vu && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && Zm(n, e)) : Qm(n, Eu, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				Hu(e, t, n), e.flags & Vu && (e = e.stateNode, (t & 335544128) === t && Zm(n, e));
				break;
			case 3:
			case 4:
				var r = Eu;
				Eu = bm(e.stateNode.containerInfo), Hu(e, t, n), Eu = r;
				break;
			case 22:
				e.memoizedState === null && (r = e.alternate, r !== null && r.memoizedState !== null ? (r = Vu, Vu = 16777216, Hu(e, t, n), Vu = r) : Hu(e, t, n));
				break;
			case 30:
				if ((e.flags & Vu) !== 0 && (r = e.memoizedProps.name, r != null && r !== "auto")) {
					var i = e.stateNode;
					i.paired = null, Ll === null && (Ll = /* @__PURE__ */ new Map()), Ll.set(r, i);
				}
				Hu(e, t, n);
				break;
			default: Hu(e, t, n);
		}
	}
	function Wu(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child, e !== null)) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function Gu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				au = r, Ju(r, e);
			}
			Wu(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) Ku(e), e = e.sibling;
	}
	function Ku(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				Gu(e), e.flags & 2048 && yl(9, e, e.return);
				break;
			case 3:
				Gu(e);
				break;
			case 12:
				Gu(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, qu(e)) : Gu(e);
				break;
			default: Gu(e);
		}
	}
	function qu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				au = r, Ju(r, e);
			}
			Wu(e);
		}
		for (e = e.child; e !== null;) {
			switch (t = e, t.tag) {
				case 0:
				case 11:
				case 15:
					yl(8, t, t.return), qu(t);
					break;
				case 22:
					n = t.stateNode, n._visibility & 2 && (n._visibility &= -3, qu(t));
					break;
				default: qu(t);
			}
			e = e.sibling;
		}
	}
	function Ju(e, t) {
		for (; au !== null;) {
			var n = au;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					yl(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: Da(n.memoizedState.cache);
			}
			if (r = n.child, r !== null) r.return = n, au = r;
			else a: for (n = e; au !== null;) {
				r = au;
				var i = r.sibling, a = r.return;
				if (gu(r), r === n) {
					au = null;
					break a;
				}
				if (i !== null) {
					i.return = a, au = i;
					break a;
				}
				au = a;
			}
		}
	}
	var Yu = {
		getCacheForType: function(e) {
			var t = ya(Ta), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return ya(Ta).controller.signal;
		}
	}, Xu = typeof WeakMap == "function" ? WeakMap : Map, Y = 0, Zu = null, X = null, Z = 0, Qu = 0, $u = null, ed = !1, td = !1, nd = !1, rd = 0, id = 0, ad = 0, od = 0, sd = 0, cd = 0, ld = 0, ud = null, dd = null, fd = !1, pd = 0, md = 0, hd = Infinity, gd = null, _d = null, vd = 0, yd = null, bd = null, xd = 0, Sd = 0, Cd = null, wd = null, Td = null, Ed = null, Dd = null, Od = 0, kd = null;
	function Ad() {
		return Y & 2 && Z !== 0 ? Z & -Z : V.T === null ? mt() : Pf();
	}
	function jd() {
		if (cd === 0) {
			if (!(Z & 536870912) || K) {
				var e = Qe;
				Qe <<= 1, !(Qe & 3932160) && (Qe = 262144), cd = e;
			} else cd = 536870912;
		}
		return e = To.current, e !== null && (e.flags |= 32), cd;
	}
	function Md(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = Pp(di(e.memoizedProps, n))), Ed === null && (Ed = []), Ed.push(t.bind(null, r));
		}
	}
	function Nd(e, t, n) {
		(e === Zu && (Qu === 2 || Qu === 9) || e.cancelPendingCommit !== null) && (Bd(e, 0), Ld(e, Z, cd, !1)), st(e, n), Y & 2 && e === Zu || (e === Zu && (!(Y & 2) && (od |= n), id === 4 && Ld(e, Z, cd, !1)), Ef(e));
	}
	function Pd(e, t, n) {
		if (Y & 6) throw Error(i(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || nt(e, t), a = r ? Jd(e, t) : Kd(e, t, !0), o = r;
		do {
			if (a === 0) {
				td && !r && Ld(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !Id(n)) a = Kd(e, t, !1), o = !1;
			else {
				if (a === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						a: {
							var c = e;
							a = ud;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (Bd(c, s).flags |= 256), s = Kd(c, s, !1), s !== 2 && s !== 6) {
								if (nd && !l) {
									c.errorRecoveryDisabledLanes |= o, od |= o, a = 4;
									break a;
								}
								o = dd, dd = a, o !== null && (dd === null ? dd = o : dd.push.apply(dd, o));
							}
							a = s;
						}
						if (o = !1, a !== 2) continue;
					}
				}
				if (a === 1) {
					Bd(e, 0), Ld(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, o = a, o) {
						case 0:
						case 1: throw Error(i(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Ld(r, t, cd, !ed);
							break a;
						case 2:
							dd = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(i(329));
					}
					if ((t & 62914560) === t && (a = pd + 300 - Fe(), 10 < a)) {
						if (Ld(r, t, cd, !ed), tt(r, 0, !0) !== 0) break a;
						xd = t, r.timeoutHandle = gp(Fd.bind(null, r, n, dd, gd, fd, t, cd, od, ld, ed, o, "Throttled", -0, 0), a);
						break a;
					}
					Fd(r, n, dd, gd, fd, t, cd, od, ld, ed, o, null, -0, 0);
				}
				break;
			}
		} while (1);
		Ef(e);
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
			unsuspend: fn
		}, Ll = null, Uu(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? pd - Fe() : (a & 4194048) === a ? md - Fe() : 0, m = eh(d, m), m !== null) ? (xd = a, e.cancelPendingCommit = m(tf.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Ld(e, a, o, !l)) : tf(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function Id(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue, n !== null && (n = n.stores, n !== null))) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!Fr(a(), i)) return !1;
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
		t = rt(e, t), t &= ~sd, t &= ~od, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - qe(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && lt(e, n, t);
	}
	function Rd() {
		return Y & 6 ? !0 : (Df(0, !1), !1);
	}
	function zd() {
		if (X !== null) {
			if (Qu === 0) var e = X.return;
			else e = X, da = ua = null, es(e), $a = null, eo = 0, e = X;
			for (; e !== null;) _l(e.alternate, e), e = e.return;
			X = null;
		}
	}
	function Bd(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), xd = 0, zd(), Zu = e, X = n = Oi(e.current, null), Z = t, Qu = 0, $u = null, ed = !1, td = nt(e, t), nd = !1, ld = cd = sd = od = ad = id = 0, dd = ud = null, fd = !1, rd = rt(e, t), vi(), n;
	}
	function Vd(e, t) {
		q = null, V.H = uc, t === Ua || t === Ga ? (t = Za(), Qu = 3) : t === Wa ? (t = Za(), Qu = 4) : Qu = t === Oc ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, $u = t, X === null && (id = 1, Sc(e, Ii(t, e.current)));
	}
	function Hd() {
		var e = To.current;
		return e === null ? !0 : (Z & 4194048) === Z ? Eo === null : (Z & 62914560) === Z || Z & 536870912 ? e === Eo : !1;
	}
	function Ud() {
		var e = V.H;
		return V.H = uc, e === null ? uc : e;
	}
	function Wd() {
		var e = V.A;
		return V.A = Yu, e;
	}
	function Gd() {
		id = 4, ed || (Z & 4194048) !== Z && To.current !== null || (td = !0), !(ad & 134217727) && !(od & 134217727) || Zu === null || Ld(Zu, Z, cd, !1);
	}
	function Kd(e, t, n) {
		var r = Y;
		Y |= 2;
		var i = Ud(), a = Wd();
		(Zu !== e || Z !== t) && (gd = null, Bd(e, t)), t = !1;
		var o = id;
		a: do
			try {
				if (Qu !== 0 && X !== null) {
					var s = X, c = $u;
					switch (Qu) {
						case 8:
							zd(), o = 6;
							break a;
						case 3:
						case 2:
						case 9:
						case 6:
							To.current === null && (t = !0);
							var l = Qu;
							if (Qu = 0, $u = null, Qd(e, s, c, l), n && td) {
								o = 0;
								break a;
							}
							break;
						default: l = Qu, Qu = 0, $u = null, Qd(e, s, c, l);
					}
				}
				qd(), o = id;
				break;
			} catch (t) {
				Vd(e, t);
			}
		while (1);
		return t && e.shellSuspendCounter++, da = ua = null, Y = r, V.H = i, V.A = a, X === null && (Zu = null, Z = 0, vi()), o;
	}
	function qd() {
		for (; X !== null;) Xd(X);
	}
	function Jd(e, t) {
		var n = Y;
		Y |= 2;
		var r = Ud(), a = Wd();
		Zu !== e || Z !== t ? (gd = null, hd = Fe() + 500, Bd(e, t)) : td = nt(e, t);
		a: do
			try {
				if (Qu !== 0 && X !== null) {
					t = X;
					var o = $u;
					b: switch (Qu) {
						case 1:
							Qu = 0, $u = null, Qd(e, t, o, 1);
							break;
						case 2:
						case 9:
							if (qa(o)) {
								Qu = 0, $u = null, Zd(t);
								break;
							}
							t = function() {
								Qu !== 2 && Qu !== 9 || Zu !== e || (Qu = 7), Ef(e);
							}, o.then(t, t);
							break a;
						case 3:
							Qu = 7;
							break a;
						case 4:
							Qu = 5;
							break a;
						case 7:
							qa(o) ? (Qu = 0, $u = null, Zd(t)) : (Qu = 0, $u = null, Qd(e, t, o, 7));
							break;
						case 5:
							var s = null;
							switch (X.tag) {
								case 26: s = X.memoizedState;
								case 5:
								case 27:
									var c = X;
									if (s ? Ym(s) : c.stateNode.complete) {
										Qu = 0, $u = null;
										var l = c.sibling;
										if (l !== null) X = l;
										else {
											var u = c.return;
											u === null ? X = null : (X = u, $d(u));
										}
										break b;
									}
							}
							Qu = 0, $u = null, Qd(e, t, o, 5);
							break;
						case 6:
							Qu = 0, $u = null, Qd(e, t, o, 6);
							break;
						case 8:
							zd(), id = 6;
							break a;
						default: throw Error(i(462));
					}
				}
				Yd();
				break;
			} catch (t) {
				Vd(e, t);
			}
		while (1);
		return da = ua = null, V.H = r, V.A = a, Y = n, X === null ? (Zu = null, Z = 0, vi(), id) : 0;
	}
	function Yd() {
		for (; X !== null && !Ne();) Xd(X);
	}
	function Xd(e) {
		var t = cl(e.alternate, e, rd);
		e.memoizedProps = e.pendingProps, t === null ? $d(e) : X = t;
	}
	function Zd(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = Hc(n, t, t.pendingProps, t.type, void 0, Z);
				break;
			case 11:
				t = Hc(n, t, t.pendingProps, t.type.render, t.ref, Z);
				break;
			case 5:
				es(t);
				var r = t;
				r === Zi && (K ? (ia(r), r.tag === 5 && r.stateNode != null && (Qi = r.stateNode)) : (ia(r), K = !0));
			default: _l(n, t), t = X = ki(t, rd), t = cl(n, t, rd);
		}
		e.memoizedProps = e.pendingProps, t === null ? $d(e) : X = t;
	}
	function Qd(e, t, n, r) {
		da = ua = null, es(t), $a = null, eo = 0;
		var i = t.return;
		try {
			if (Dc(e, i, t, n, Z)) {
				id = 1, Sc(e, Ii(n, e.current)), X = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw X = i, t;
			id = 1, Sc(e, Ii(n, e.current)), X = null;
			return;
		}
		t.flags & 32768 ? (K || r === 1 ? e = !0 : td || Z & 536870912 ? e = !1 : (ed = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = To.current, r !== null && r.tag === 13 && (r.flags |= 16384))), ef(t, e)) : $d(t);
	}
	function $d(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				ef(t, ed);
				return;
			}
			e = t.return;
			var n = hl(t.alternate, t, rd);
			if (n !== null) {
				X = n;
				return;
			}
			if (t = t.sibling, t !== null) {
				X = t;
				return;
			}
			X = t = e;
		} while (t !== null);
		id === 0 && (id = 5);
	}
	function ef(e, t) {
		do {
			var n = gl(e.alternate, e);
			if (n !== null) {
				n.flags &= 32767, X = n;
				return;
			}
			if (n = e.return, n !== null && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null), !t && (e = e.sibling, e !== null)) {
				X = e;
				return;
			}
			X = e = n;
		} while (e !== null);
		id = 6, X = null;
	}
	function tf(e, t, n, r, a, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			uf();
		while (vd !== 0);
		if (Y & 6) throw Error(i(327));
		if (t !== null) {
			if (t === e.current) throw Error(i(177));
			e === Zu && (X = Zu = null, Z = 0), bd = t, yd = e, xd = n, Cd = a, wd = r, nf(e, t, n, s, c, l, f);
		}
	}
	function nf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (Sd = s, s |= _i, ct(e, n, s, r, i, a), Ed = null, (n & 335544064) === n ? (Dd = Aa(e), r = 10262) : (Dd = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, yf(ze, function() {
			return df(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), Il = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = V.T, V.T = null, i = H.p, H.p = 2, a = Y, Y |= 4;
			try {
				uu(e, t, n);
			} finally {
				Y = a, H.p = i, V.T = r;
			}
		}
		vd = 1, Il ? Td = Mp(o, e.containerInfo, Dd, of, sf, af, cf, df, rf, null, null) : (of(), sf(), cf());
	}
	function rf(e) {
		if (vd !== 0) {
			var t = yd.onRecoverableError;
			t(e, { componentStack: null });
		}
	}
	function af() {
		vd === 3 && (vd = 0, ju(bd, yd), vd = 4);
	}
	function of() {
		if (vd === 1) {
			vd = 0;
			var e = yd, t = bd, n = xd, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = V.T, V.T = null;
				var i = H.p;
				H.p = 2;
				var a = Y;
				Y |= 4;
				try {
					su = cu = !1, Du(t, e, n), n = cp;
					var o = Vr(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && Br(s.ownerDocument.documentElement, s)) {
						if (c !== null && Hr(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = zr(s, h), v = zr(s, g);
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
					Y = a, H.p = i, V.T = r;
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
				n = V.T, V.T = null;
				var r = H.p;
				H.p = 2;
				var i = Y;
				Y |= 4;
				try {
					fu(e, t.alternate, t);
				} finally {
					Y = i, H.p = r, V.T = n;
				}
			}
			vd = 3;
		}
	}
	function cf() {
		if (vd === 4 || vd === 3) {
			vd = 0;
			var e = Td;
			Td = null, Pe();
			var t = yd, n = bd, r = xd, i = wd, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? vd = 5 : (vd = 0, bd = yd = null, lf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (_d = null), pt(r), n = n.stateNode, Ge && typeof Ge.onCommitFiberRoot == "function") try {
				Ge.onCommitFiberRoot(We, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = V.T, a = H.p, H.p = 2, V.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					V.T = n, H.p = a;
				}
			}
			if (i = Ed, o = Dd, Dd = null, i !== null && (Ed = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) n = (0, i[c])(o), n !== void 0 && e.finished.finally(n);
			xd & 3 && uf(), Ef(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === kd ? Od++ : (Od = 0, kd = t) : (Od = 0, kd = null), Df(0, !1);
		}
	}
	function lf(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache, t != null && (e.pooledCache = null, Da(t)));
	}
	function uf() {
		return Td !== null && (Td.skipTransition(), Td = null), of(), sf(), cf(), df();
	}
	function df() {
		if (vd !== 5) return !1;
		var e = yd, t = Sd;
		Sd = 0;
		var n = pt(xd), r = V.T, a = H.p;
		try {
			H.p = 32 > n ? 32 : n, V.T = null, n = Cd, Cd = null;
			var o = yd, s = xd;
			if (vd = 0, bd = yd = null, xd = 0, Y & 6) throw Error(i(331));
			var c = Y;
			if (Y |= 4, Ku(o.current), Ru(o, o.current, s, n), Y = c, Df(0, !1), Ge && typeof Ge.onPostCommitFiberRoot == "function") try {
				Ge.onPostCommitFiberRoot(We, o);
			} catch {}
			return !0;
		} finally {
			H.p = a, V.T = r, lf(e, t);
		}
	}
	function ff(e, t, n) {
		t = Ii(n, t), t = wc(e.stateNode, t, 2), e = fo(e, t, 2), e !== null && (st(e, 2), Ef(e));
	}
	function pf(e, t, n) {
		if (e.tag === 3) ff(e, e, n);
		else for (; t !== null;) {
			if (t.tag === 3) {
				ff(t, e, n);
				break;
			}
			if (t.tag === 1) {
				var r = t.stateNode;
				if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (_d === null || !_d.has(r))) {
					e = Ii(n, e), n = Tc(2), r = fo(t, n, 2), r !== null && (Ec(n, r, t, e), st(r, 2), Ef(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function mf(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new Xu();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else i = r.get(t), i === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (nd = !0, i.add(n), e = hf.bind(null, e, t, n), t.then(e, e));
	}
	function hf(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, Zu === e && (Z & n) === n && (id === 4 || id === 3 && (Z & 62914560) === Z && 300 > Fe() - pd ? Y & 2 ? sd |= n : Bd(e, 0) : sd |= n, ld === Z && (ld = 0)), Ef(e);
	}
	function gf(e, t) {
		t === 0 && (t = at()), e = xi(e, t), e !== null && (st(e, t), Ef(e));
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
		r !== null && r.delete(t), gf(e, n);
	}
	function yf(e, t) {
		return je(e, t);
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
								a = (1 << 31 - qe(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, Mf(r, a));
						} else a = Z, a = tt(r, r === Zu ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || nt(r, a) || (n = !0, Mf(r, a));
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
		for (var t = Fe(), n = null, r = bf; r !== null;) {
			var i = r.next, a = Af(r, t);
			a === 0 ? (r.next = null, n === null ? bf = i : n.next = i, i === null && (xf = n)) : (n = r, (e !== 0 || a & 3) && (Cf = !0)), r = i;
		}
		vd !== 0 && vd !== 5 || Df(e, !1), Tf !== 0 && (Tf = 0);
	}
	function Af(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - qe(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = it(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = Zu, n = Z, n = tt(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (Qu === 2 || Qu === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && Me(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || nt(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && Me(r), pt(n)) {
				case 2:
				case 8:
					n = Re;
					break;
				case 32:
					n = ze;
					break;
				case 268435456:
					n = Ve;
					break;
				default: n = ze;
			}
			return r = jf.bind(null, e), n = je(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && Me(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function jf(e, t) {
		if (vd !== 0 && vd !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (uf() && e.callbackNode !== n) return null;
		var r = Z;
		return r = tt(e, e === Zu ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Pd(e, r, t), Af(e, Fe()), e.callbackNode != null && e.callbackNode === n ? jf.bind(null, e) : null);
	}
	function Mf(e, t) {
		if (uf()) return null;
		Pd(e, t, !0);
	}
	function Nf() {
		bp(function() {
			Y & 6 ? je(Le, Of) : kf();
		});
	}
	function Pf() {
		if (Tf === 0) {
			var e = Na;
			e === 0 && (e = Ze, Ze <<= 1, !(Ze & 261888) && (Ze = 256)), Tf = e;
		}
		return Tf;
	}
	function Ff(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : dn(e);
	}
	function If(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Ff((i[vt] || null).action), o = r.submitter;
			o && (t = (t = o[vt] || null) ? Ff(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
			var s = new Nn("action", "action", null, r, i);
			e.push({
				event: s,
				listeners: [{
					instance: null,
					listener: function() {
						if (r.defaultPrevented) {
							if (Tf !== 0) {
								var e = new FormData(i, o);
								Xs(n, {
									pending: !0,
									data: e,
									method: i.method,
									action: a
								}, null, e);
							}
						} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), Xs(n, {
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
	for (var Lf = 0; Lf < ci.length; Lf++) {
		var Rf = ci[Lf];
		li(Rf.toLowerCase(), "on" + (Rf[0].toUpperCase() + Rf.slice(1)));
	}
	li(ei, "onAnimationEnd"), li(ti, "onAnimationIteration"), li(ni, "onAnimationStart"), li("dblclick", "onDoubleClick"), li("focusin", "onFocus"), li("focusout", "onBlur"), li(ri, "onTransitionRun"), li(ii, "onTransitionStart"), li(ai, "onTransitionCancel"), li(oi, "onTransitionEnd"), It("onMouseEnter", ["mouseout", "mouseover"]), It("onMouseLeave", ["mouseout", "mouseover"]), It("onPointerEnter", ["pointerout", "pointerover"]), It("onPointerLeave", ["pointerout", "pointerover"]), Ft("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Ft("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Ft("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), Ft("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), Ft("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), Ft("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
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
						mi(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						mi(e);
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
			e[Uf] = !0, Nt.forEach(function(t) {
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
		n = i.bind(null, t, n, e), i = void 0, !Sn || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
			capture: !0,
			passive: i
		}) : i === void 0 ? e.addEventListener(t, n, !1) : e.addEventListener(t, n, { passive: i });
	}
	function Kf(e, t, n, r, i) {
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
					if (s = Dt(c), s === null) return;
					if (l = s.tag, l === 5 || l === 6 || l === 26 || l === 27) {
						r = a = s;
						continue a;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		yn(function() {
			var r = a, i = mn(n), s = [];
			a: {
				var c = si.get(e);
				if (c !== void 0) {
					var l = Nn, u = e;
					switch (e) {
						case "keypress": if (On(n) === 0) break a;
						case "keydown":
						case "keyup":
							l = Zn;
							break;
						case "focusin":
							u = "focus", l = Hn;
							break;
						case "focusout":
							u = "blur", l = Hn;
							break;
						case "beforeblur":
						case "afterblur":
							l = Hn;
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
							l = Bn;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							l = Vn;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							l = er;
							break;
						case ei:
						case ti:
						case ni:
							l = Un;
							break;
						case oi:
							l = tr;
							break;
						case "scroll":
						case "scrollend":
							l = Fn;
							break;
						case "wheel":
							l = nr;
							break;
						case "copy":
						case "cut":
						case "paste":
							l = Wn;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							l = Qn;
							break;
						case "submit":
							l = $n;
							break;
						case "toggle":
						case "beforetoggle": l = rr;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? c === null ? null : c + "Capture" : c;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, g = g.tag, g !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = bn(m, p), g != null && d.push(qf(m, g, h))), f) break;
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
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== pn && (u = n.relatedTarget || n.fromElement) && (Dt(u) || u[yt])) break a;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, l = l ? Dt(l) : null, l !== null && (f = o(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = Bn, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = Qn, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : kt(c), h = l == null ? u : kt(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, Dt(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? E(c, l, Yf) : null, c !== null && Xf(s, u, c, d, !1), l !== null && f !== null && Xf(s, f, l, d, !0)));
				}
				a: {
					if (c = r ? kt(r) : window, l = c.nodeName && c.nodeName.toLowerCase(), l === "select" || l === "input" && c.type === "file") var _ = Cr;
					else if (_r(c)) {
						if (wr) _ = Nr;
						else {
							_ = jr;
							var v = Ar;
						}
					} else l = c.nodeName, !l || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && cn(r.elementType) && (_ = Cr) : _ = Mr;
					if (_ &&= _(e, r)) {
						vr(s, _, n, i);
						break a;
					}
					v && v(e, c, r);
				}
				switch (v = r ? kt(r) : window, e) {
					case "focusin":
						(_r(v) || v.contentEditable === "true") && (Wr = v, Gr = r, Kr = null);
						break;
					case "focusout":
						Kr = Gr = Wr = null;
						break;
					case "mousedown":
						qr = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						qr = !1, Jr(s, n, i);
						break;
					case "selectionchange": if (Ur) break;
					case "keydown":
					case "keyup": Jr(s, n, i);
				}
				var y;
				if (ar) b: {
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
				else pr ? dr(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (cr && n.locale !== "ko" && (pr || b !== "onCompositionStart" ? b === "onCompositionEnd" && pr && (y = Dn()) : (wn = i, Tn = "value" in wn ? wn.value : wn.textContent, pr = !0)), v = Jf(r, b), 0 < v.length && (b = new Gn(b, e, null, n, i), s.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = fr(n), y !== null && (b.data = y)))), (y = sr ? mr(e, n) : hr(e, n)) && (b = Jf(r, "onBeforeInput"), 0 < b.length && (v = new Gn("onBeforeInput", "beforeinput", null, n, i), s.push({
					event: v,
					listeners: b
				}), v.data = y)), If(s, e, r, n, i);
			}
			Vf(s, t);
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
			if (i = i.tag, i !== 5 && i !== 26 && i !== 27 || a === null || (i = bn(e, n), i != null && r.unshift(qf(e, i, a)), i = bn(e, t), i != null && r.push(qf(e, i, a))), e.tag === 3) return r;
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
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = bn(n, a), l != null && o.unshift(qf(n, l, c))) : i || (l = bn(n, a), l != null && o.push(qf(n, l, c)))), n = n.return;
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
	function $(e, t, n, r, a, o) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || rn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && rn(e, "" + r);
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
				sn(e, r, o);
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
				r = dn(r), e.setAttribute(n, r);
				break;
			case "action":
			case "formAction":
				if (typeof r == "function") {
					e.setAttribute(n, "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");
					break;
				}
				if (typeof o == "function" && (n === "formAction" ? (t !== "input" && $(e, t, "name", a.name, a, null), $(e, t, "formEncType", a.formEncType, a, null), $(e, t, "formMethod", a.formMethod, a, null), $(e, t, "formTarget", a.formTarget, a, null)) : ($(e, t, "encType", a.encType, a, null), $(e, t, "method", a.method, a, null), $(e, t, "target", a.target, a, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = dn(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = fn);
				return;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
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
				n = dn(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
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
				Q("beforetoggle", e), Q("toggle", e), Vt(e, "popover", r);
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
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = ln.get(n) || n, Vt(e, n, r);
			else return;
		}
		G = !0;
	}
	function tp(e, t, n, r, a, o) {
		switch (n) {
			case "style":
				sn(e, r, o);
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
				if (typeof r == "string") rn(e, r);
				else if (typeof r == "number" || typeof r == "bigint") rn(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = fn);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref": return;
			case "innerText":
			case "textContent": return;
			default:
				if (!Pt.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (a = n.endsWith("Capture"), o = n.slice(2, a ? n.length - 7 : void 0), t = e[vt] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(o, t, a), typeof r == "function")) {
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
				Q("error", e), Q("load", e);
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
						default: $(e, t, o, s, n, null);
					}
				}
				a && $(e, t, "srcSet", n.srcSet, n, null), r && $(e, t, "src", n.src, n, null);
				return;
			case "input":
				Q("invalid", e);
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
						default: $(e, t, r, d, n, null);
					}
				}
				Qt(e, o, c, l, u, s, a, !1);
				return;
			case "select":
				for (a in Q("invalid", e), r = s = o = null, n) if (n.hasOwnProperty(a) && (c = n[a], c != null)) switch (a) {
					case "value":
						o = c;
						break;
					case "defaultValue":
						s = c;
						break;
					case "multiple": r = c;
					default: $(e, t, a, c, n, null);
				}
				t = o, n = s, e.multiple = !!r, t == null ? n != null && en(e, !!r, n, !0) : en(e, !!r, t, !1);
				return;
			case "textarea":
				for (s in Q("invalid", e), o = a = r = null, n) if (n.hasOwnProperty(s) && (c = n[s], c != null)) switch (s) {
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
					default: $(e, t, s, c, n, null);
				}
				nn(e, r, a, o);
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
					case "dangerouslySetInnerHTML": throw Error(i(137, t));
					default: $(e, t, u, r, n, null);
				}
				return;
			default: if (cn(t)) {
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
				var a = null, o = null, s = null, c = null, l = null, u = null, d = null;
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
						default: m !== f && $(e, t, p, m, r, f);
					}
				}
				Zt(e, s, c, l, u, d, o, a);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || $(e, t, o, null, r, l);
				}
				for (a in r) if (o = r[a], l = n[a], r.hasOwnProperty(a) && (o != null || l != null)) switch (a) {
					case "value":
						o !== l && (G = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (G = !0), c = o;
						break;
					case "multiple": o !== l && (G = !0), s = o;
					default: o !== l && $(e, t, a, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? en(e, !!n, n ? [] : "", !1) : en(e, !!n, t, !0)) : en(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (a = n[c], n.hasOwnProperty(c) && a != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: $(e, t, c, null, r, a);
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
					default: a !== o && $(e, t, s, a, r, o);
				}
				tn(e, p, m);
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
						p !== m && (G = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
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
						if (p != null) throw Error(i(137, t));
						break;
					default: $(e, t, u, p, r, m);
				}
				return;
			default: if (cn(t)) {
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
		return n = lp(n).createElement(e), n[_t] = r, n[vt] = t, np(n, e, t), jt(n), n;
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
			n.hasOwnProperty(r) && i != null && $(e, t, r, null, rp, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === fn && (e.onclick = null), Et(e);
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
	var xm = H.d;
	H.d = {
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
		var t = Ot(e);
		t !== null && t.tag === 5 && t.type === "form" ? Qs(t) : xm.r(e);
	}
	var wm = typeof document > "u" ? null : document;
	function Tm(e, t, n) {
		var r = wm;
		if (r && typeof t == "string" && t) {
			var i = Xt(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), ym.has(i) || (ym.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), np(t, "link", e), jt(t), r.head.appendChild(t)));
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
			var i = "link[rel=\"preload\"][as=\"" + Xt(t) + "\"]";
			t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + Xt(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + Xt(n.imageSizes) + "\"]")) : i += "[href=\"" + Xt(e) + "\"]";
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
				np(o, "link", e), t === "style" && (o[Tt] = !0, o.onload = o.onerror = function() {
					Mt(o);
				}), jt(o), r.head.appendChild(o);
			}
		}
	}
	function km(e, t) {
		xm.m(e, t);
		var n = wm;
		if (n && e) {
			var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + Xt(r) + "\"][href=\"" + Xt(e) + "\"]", a = i;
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
				r = n.createElement("link"), np(r, "link", e), jt(r), n.head.appendChild(r);
			}
		}
	}
	function Am(e, t, n) {
		xm.S(e, t, n);
		var r = wm;
		if (r && e) {
			var i = At(r).hoistableStyles, a = Pm(e);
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
					jt(c), np(c, "link", e), c._p = new Promise(function(e, t) {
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
			var r = At(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = D({
				src: e,
				async: !0
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), jt(a), np(a, "link", e), n.head.appendChild(a)), a = {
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
			var r = At(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = D({
				src: e,
				async: !0,
				type: "module"
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), jt(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Nm(e, t, n, r) {
		var a = (a = _e.current) ? bm(a) : null;
		if (!a) throw Error(i(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = At(a).hoistableStyles, r = t.get(n), r || (r = {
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
					var o = At(a).hoistableStyles, s = o.get(e);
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
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = At(a).hoistableScripts, r = t.get(n), r || (r = {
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
		return "href=\"" + Xt(e) + "\"";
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
			if (!0 !== t[Tt]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[Tt] = !0, t.onload = t.onerror = Mt.bind(null, t), np(t, "link", n), jt(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function Rm(e) {
		return "[src=\"" + Xt(e) + "\"]";
	}
	function zm(e) {
		return "script[async]" + e;
	}
	function Bm(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + Xt(n.href) + "\"]");
				if (r) return t.instance = r, jt(r), r;
				var a = D({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), jt(r), np(r, "style", a), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				a = Pm(n.href);
				var o = e.querySelector(Fm(a));
				if (o) return t.state.loading |= 4, t.instance = o, jt(o), o;
				r = Im(n), (a = vm.get(a)) && Hm(r, a), o = (e.ownerDocument || e).createElement("link"), jt(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), np(o, "link", r), t.state.loading |= 4, Vm(o, n.precedence, e), t.instance = o;
			case "script": return o = Rm(n.src), (a = e.querySelector(zm(o))) ? (t.instance = a, jt(a), a) : (r = n, (a = vm.get(o)) && (r = D({}, n), Um(r, a)), e = e.ownerDocument || e, a = e.createElement("script"), jt(a), np(a, "link", r), e.head.appendChild(a), t.instance = a);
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
					t = a._p, typeof t == "object" && t && typeof t.then == "function" && (e.count++, e = nh.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, jt(a);
					return;
				}
				a = t.ownerDocument || t, r = Im(r), (i = vm.get(i)) && Hm(r, i), a = a.createElement("link"), jt(a);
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
		_currentValue: ue,
		_currentValue2: ue,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = ot(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = ot(0), this.hiddenUpdates = ot(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function lh(e, t, n, r, i, a, o, s, c, l, u, d) {
		return e = new ch(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = Ei(3, null, null, t), e.current = a, a.stateNode = e, t = Ea(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
			element: r,
			isDehydrated: n,
			cache: t
		}, co(a), e;
	}
	function uh(e) {
		return e ? (e = wi, e) : wi;
	}
	function dh(e, t, n, r, i, a) {
		i = uh(i), r.context === null ? r.context = i : r.pendingContext = i, r = uo(t), r.payload = { element: n }, a = a === void 0 ? null : a, a !== null && (r.callback = a), n = fo(e, r, t), n !== null && (Nd(n, e, t), po(n, e, t));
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
			var t = xi(e, 67108864);
			t !== null && Nd(t, e, 67108864), ph(e, 67108864);
		}
	}
	function hh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = Ad();
			t = ft(t);
			var n = xi(e, t);
			n !== null && Nd(n, e, t), ph(e, t);
		}
	}
	var gh = !0;
	function _h(e, t, n, r) {
		var i = V.T;
		V.T = null;
		var a = H.p;
		try {
			H.p = 2, yh(e, t, n, r);
		} finally {
			H.p = a, V.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = V.T;
		V.T = null;
		var a = H.p;
		try {
			H.p = 8, yh(e, t, n, r);
		} finally {
			H.p = a, V.T = i;
		}
	}
	function yh(e, t, n, r) {
		if (gh) {
			var i = bh(r);
			if (i === null) Kf(e, t, r, xh, n), Mh(e, r);
			else if (Ph(i, e, t, n, r)) r.stopPropagation();
			else if (Mh(e, r), t & 4 && -1 < jh.indexOf(e)) {
				for (; i !== null;) {
					var a = Ot(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if (a = a.stateNode, a.current.memoizedState.isDehydrated) {
								var o = et(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - qe(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Ef(a), !(Y & 6) && (hd = Fe() + 500, Df(0, !1));
								}
							}
							break;
						case 31:
						case 13: s = xi(a, 2), s !== null && Nd(s, a, 2), Rd(), ph(a, 2);
					}
					if (a = bh(r), a === null && Kf(e, t, r, xh, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else Kf(e, t, r, null, n);
		}
	}
	function bh(e) {
		return e = mn(e), Sh(e);
	}
	var xh = null;
	function Sh(e) {
		if (xh = null, e = Dt(e), e !== null) {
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
			case "message": switch (Ie()) {
				case Le: return 2;
				case Re: return 8;
				case ze:
				case Be: return 32;
				case Ve: return 268435456;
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
		}, t !== null && (t = Ot(t), t !== null && mh(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i), e);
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
			var n = o(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = s(n), t !== null) {
						e.blockedOn = t, ht(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = c(n), t !== null) {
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
				pn = r, n.target.dispatchEvent(r), pn = null;
			} else return t = Ot(n), t !== null && mh(t), e.blockedOn = n, !1;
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
				var a = Ot(n);
				a !== null && (e.splice(t, 3), t -= 3, Xs(a, {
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
		if (t === null) throw Error(i(409));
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
	var Kh = n.version;
	if (Kh !== "19.3.1") throw Error(i(527, Kh, "19.3.1"));
	H.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(i(188)) : (e = Object.keys(e).join(","), Error(i(268, e)));
		return e = d(t), e = e === null ? null : p(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: V,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			We = Jh.inject(qh), Ge = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!a(e)) throw Error(i(299));
		var n = !1, r = "", o = yc, s = bc, c = xc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (o = t.onUncaughtError), t.onCaughtError !== void 0 && (s = t.onCaughtError), t.onRecoverableError !== void 0 && (c = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, o, s, c, Uh), e[yt] = t.current, Wf(e), new Wh(t);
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
var F = j(P), I = {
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
I.node;
var L = j(I), ee = {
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
ee.node;
var R = j(ee), z = {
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
var oe = j(ae), se = {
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
se.node;
var ce = j(se), le = {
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
le.node;
var V = j(le), H = {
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
H.node;
var ue = j(H), de = {
	name: "check",
	size: 24,
	node: [["path", {
		d: "M20 6 9 17l-5-5",
		key: "1gmf2c"
	}]]
};
de.node;
var fe = j(de), pe = {
	name: "chevron-down",
	size: 24,
	node: [["path", {
		d: "m6 9 6 6 6-6",
		key: "qrunsl"
	}]]
};
pe.node;
var me = j(pe), U = {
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
U.node;
var he = j(U), ge = {
	name: "cloud",
	size: 24,
	node: [["path", {
		d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9",
		key: "1dankx"
	}]]
};
ge.node;
var _e = j(ge), ve = {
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
ve.node;
var ye = j(ve), be = {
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
be.node;
var xe = j(be), Se = {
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
Se.node;
var Ce = j(Se), we = {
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
we.node;
var Te = j(we), Ee = {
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
Ee.node;
var De = j(Ee), Oe = {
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
Oe.node;
var ke = j(Oe), Ae = {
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
Ae.node;
var je = j(Ae), Me = {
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
Me.node;
var Ne = j(Me), Pe = {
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
Pe.node;
var Fe = j(Pe), Ie = {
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
Ie.node;
var Le = j(Ie), Re = {
	name: "heart",
	size: 24,
	node: [["path", {
		d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
		key: "mvr1a0"
	}]]
};
Re.node;
var ze = j(Re), Be = {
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
Be.node;
var Ve = j(Be), He = {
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
He.node;
var Ue = j(He), We = {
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
We.node;
var Ge = j(We), Ke = {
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
Ke.node;
var qe = j(Ke), Je = {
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
Je.node;
var Ye = j(Je), Xe = {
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
Xe.node;
var Ze = j(Xe), Qe = {
	name: "message-circle",
	size: 24,
	node: [["path", {
		d: "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
		key: "1sd12s"
	}]]
};
Qe.node;
var $e = j(Qe), et = {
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
et.node;
var tt = j(et), nt = {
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
nt.node;
var rt = j(nt), it = {
	name: "paperclip",
	size: 24,
	node: [["path", {
		d: "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
		key: "1miecu"
	}]]
};
it.node;
var at = j(it), ot = {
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
ot.node;
var st = j(ot), ct = {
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
ct.node;
var lt = j(ct), ut = {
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
ut.node;
var dt = j(ut), ft = {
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
ft.node;
var pt = j(ft), mt = {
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
mt.node;
var ht = j(mt), gt = {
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
gt.node;
var _t = j(gt), vt = {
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
vt.node;
var yt = j(vt), bt = {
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
bt.node;
var xt = j(bt), St = {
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
St.node;
var Ct = j(St), wt = {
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
wt.node;
var Tt = j(wt), Et = {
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
Et.node;
var Dt = j(Et), Ot = {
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
Ot.node;
var kt = j(Ot), At = {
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
At.node;
var jt = j(At), Mt = {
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
Mt.node;
var Nt = j(Mt), Pt = /* @__PURE__ */ o(((e) => {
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
})), Ft = /* @__PURE__ */ o(((e, t) => {
	t.exports = Pt();
})), It = m(), Lt = g(), W = Ft();
function Rt(e) {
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
function zt(e) {
	let { options: t, name: n, value: r, required: i, type: a } = e, o = (0, D.useRef)(null), s = (0, D.useRef)(null), c = (0, D.useRef)(null), [l, u] = (0, D.useState)(""), [d, f] = (0, D.useState)(0), p = t.find((e) => e.id === r), m = a === "people" || a === "dropdown", h = [...i ? [] : [{
		id: "",
		label: "Clear selection"
	}], ...t].filter((e) => !l || e.label.toLocaleLowerCase().includes(l.toLocaleLowerCase()));
	Rt(s), (0, D.useLayoutEffect)(() => {
		(c.current || s.current?.querySelector("button"))?.focus({ preventScroll: !0 });
	}, []);
	function g(e) {
		let t = o.current;
		t?.form && (t.value = e, t.form.requestSubmit());
	}
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [
			/* @__PURE__ */ (0, W.jsx)("input", {
				ref: o,
				type: "hidden",
				name: "value",
				defaultValue: r
			}),
			/* @__PURE__ */ (0, W.jsxs)("span", {
				className: "board-cell-choice-current",
				children: [/* @__PURE__ */ (0, W.jsx)("span", { children: p?.label || "—" }), /* @__PURE__ */ (0, W.jsx)(me, {
					size: 14,
					"aria-hidden": "true"
				})]
			}),
			/* @__PURE__ */ (0, W.jsxs)("div", {
				ref: s,
				popover: "manual",
				className: "board-cell-picker",
				"aria-label": n,
				children: [m && /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "board-cell-choice-search",
					children: [/* @__PURE__ */ (0, W.jsx)(_t, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, W.jsx)("input", {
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
				}), /* @__PURE__ */ (0, W.jsxs)("div", {
					id: "board-cell-options",
					role: "listbox",
					"aria-label": n,
					className: "board-cell-choice-options",
					children: [h.map((e, t) => /* @__PURE__ */ (0, W.jsxs)("button", {
						type: "button",
						role: "option",
						"aria-selected": e.id === r,
						className: "board-cell-choice-option" + (t === d && m ? " highlighted" : ""),
						onClick: () => g(e.id),
						children: [
							"color" in e && e.color && /^#[0-9a-f]{6}$/i.test(e.color) && /* @__PURE__ */ (0, W.jsx)("span", {
								className: "board-cell-option-color",
								style: { backgroundColor: e.color },
								"aria-hidden": "true"
							}),
							/* @__PURE__ */ (0, W.jsx)("span", { children: e.label }),
							e.id === r ? /* @__PURE__ */ (0, W.jsx)(fe, {
								size: 14,
								"aria-hidden": "true"
							}) : e.id ? null : /* @__PURE__ */ (0, W.jsx)(Nt, {
								size: 14,
								"aria-hidden": "true"
							})
						]
					}, e.id)), !h.length && /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						children: "No matching options"
					})]
				})]
			})
		]
	});
}
function G(e) {
	let t = (0, D.useRef)(null), n = (0, D.useRef)(null), [r, i] = (0, D.useState)(e.value.length);
	return Rt(t), (0, D.useLayoutEffect)(() => {
		n.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ (0, W.jsx)("span", {
			className: "board-cell-choice-current",
			children: e.value || "—"
		}), /* @__PURE__ */ (0, W.jsxs)("div", {
			ref: t,
			popover: "manual",
			className: "board-cell-picker board-cell-long-text",
			"aria-label": e.name,
			children: [/* @__PURE__ */ (0, W.jsx)("textarea", {
				ref: n,
				name: "value",
				"aria-label": e.name,
				required: e.required,
				defaultValue: e.value,
				maxLength: 5e3,
				rows: 4,
				onInput: (e) => i(e.currentTarget.value.length)
			}), /* @__PURE__ */ (0, W.jsxs)("span", {
				className: "board-cell-character-count",
				"aria-live": "off",
				children: [r, " / 5000"]
			})]
		})]
	});
}
function Bt({ name: e, required: t, start: n, end: r }) {
	let i = (0, D.useRef)(null), a = (0, D.useRef)(null);
	return Rt(i), (0, D.useLayoutEffect)(() => {
		a.current?.focus({ preventScroll: !0 });
	}, []), /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "board-cell-choice-anchor",
		children: [/* @__PURE__ */ (0, W.jsx)("span", {
			className: "board-cell-choice-current",
			children: n && r ? n + " → " + r : "—"
		}), /* @__PURE__ */ (0, W.jsx)("div", {
			ref: i,
			popover: "manual",
			className: "board-cell-picker",
			"aria-label": e,
			children: /* @__PURE__ */ (0, W.jsxs)("div", {
				className: "board-inline-range",
				children: [/* @__PURE__ */ (0, W.jsxs)("label", { children: [
					"Start",
					" ",
					/* @__PURE__ */ (0, W.jsx)("input", {
						ref: a,
						name: "start",
						type: "date",
						"aria-label": e + " start",
						defaultValue: n,
						required: t
					})
				] }), /* @__PURE__ */ (0, W.jsxs)("label", { children: [
					"End",
					" ",
					/* @__PURE__ */ (0, W.jsx)("input", {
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
function Vt(e) {
	let t = String(e ?? "").replace(/[\s,]/g, ""), n = t.startsWith("-");
	t = t.replace(/[^0-9.]/g, "");
	let r = t.indexOf(".");
	return r >= 0 && (t = t.slice(0, r + 1) + t.slice(r + 1).replace(/\./g, "")), (n ? "-" : "") + t;
}
function Ht({ name: e, required: t, value: n }) {
	let r = (0, D.useRef)(null);
	return (0, D.useLayoutEffect)(() => {
		r.current?.focus({ preventScroll: !0 }), r.current?.select();
	}, []), /* @__PURE__ */ (0, W.jsx)("input", {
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
			let t = e.currentTarget, n = t.selectionStart ?? t.value.length, r = t.selectionEnd ?? t.value.length, i = Vt(t.value.slice(0, n) + e.clipboardData.getData("text") + t.value.slice(r));
			t.value = i, t.setSelectionRange(i.length, i.length);
		}
	});
}
function Ut(e) {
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
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "board-cell-text-anchor",
		children: [/* @__PURE__ */ (0, W.jsx)("input", {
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
		}), p.length > 0 && /* @__PURE__ */ (0, W.jsx)("div", {
			ref: s,
			popover: "manual",
			className: "board-cell-picker board-cell-text-suggestions",
			id: "board-cell-text-suggestions",
			role: "listbox",
			"aria-label": "Earlier " + t + " values",
			children: p.map((e, t) => /* @__PURE__ */ (0, W.jsx)("button", {
				type: "button",
				role: "option",
				"aria-selected": t === u,
				className: "board-cell-choice-option" + (t === u ? " highlighted" : ""),
				onMouseDown: (e) => e.preventDefault(),
				onClick: () => m(e),
				children: /* @__PURE__ */ (0, W.jsx)("span", { children: e })
			}, e))
		})]
	});
}
function Wt(e) {
	let { name: t, type: n, required: r, value: i, checked: a, maxLength: o, step: s } = e;
	if ([
		"status",
		"dropdown",
		"people",
		"rating"
	].includes(n)) return /* @__PURE__ */ (0, W.jsx)(zt, { ...e });
	if (n === "long_text") return /* @__PURE__ */ (0, W.jsx)(G, { ...e });
	if (n === "checkbox") return /* @__PURE__ */ (0, W.jsxs)("label", {
		className: "board-inline-boolean",
		children: [
			/* @__PURE__ */ (0, W.jsx)("input", {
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
	if (n === "timeline") return /* @__PURE__ */ (0, W.jsx)(Bt, { ...e });
	if (n === "number") return /* @__PURE__ */ (0, W.jsx)(Ht, { ...e });
	if (n === "text" && e.suggestions?.length) return /* @__PURE__ */ (0, W.jsx)(Ut, { ...e });
	let c = {
		number: "number",
		date: "date",
		email: "email",
		url: "url",
		phone: "tel",
		percentage: "number"
	}[n] || "text";
	return /* @__PURE__ */ (0, W.jsx)("input", {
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
var Gt = [
	"gray",
	"red",
	"orange",
	"green",
	"blue",
	"purple"
], Kt = [
	12,
	14,
	16,
	18,
	20,
	24,
	28,
	32
], qt = ["ltr", "rtl"], Jt = [
	"left",
	"center",
	"right",
	"justify"
], Yt = [
	"bold",
	"italic",
	"underline",
	"strike",
	"code"
], Xt = (e) => typeof e == "object" && !!e && !Array.isArray(e), Zt = (e, t) => typeof e == "string" && t.includes(e), Qt = (e, t) => {
	if (Object.keys(e).some((e) => !t.includes(e))) throw Error("Unknown rich document property.");
}, $t = (e, t, n) => typeof e == "number" && Number.isInteger(e) && e >= t && e <= n;
function en(e) {
	if (!Xt(e)) throw Error("Invalid rich text mark.");
	if (Qt(e, ["type", "attrs"]), Zt(e.type, Yt)) {
		if (e.attrs !== void 0 && (!Xt(e.attrs) || Object.keys(e.attrs).length)) throw Error("Unexpected formatting attributes.");
		return { type: e.type };
	}
	if (!Xt(e.attrs)) throw Error("Missing rich text attributes.");
	if (e.type === "textColor") {
		if (Qt(e.attrs, ["color"]), !Zt(e.attrs.color, Gt)) throw Error("Unsupported color.");
		return {
			type: e.type,
			attrs: { color: e.attrs.color }
		};
	}
	if (e.type === "textSize") {
		if (Qt(e.attrs, ["size"]), !Kt.includes(e.attrs.size)) throw Error("Unsupported font size.");
		return {
			type: e.type,
			attrs: { size: e.attrs.size }
		};
	}
	if (e.type === "link") {
		Qt(e.attrs, [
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
var tn = [
	"paragraph",
	"heading",
	"blockquote",
	"codeBlock",
	"bulletList",
	"orderedList",
	"taskList",
	"horizontalRule"
], nn = [
	"text",
	"hardBreak",
	"attachmentImage"
], rn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, an = {
	doc: [...tn, "table"],
	paragraph: nn,
	heading: nn,
	blockquote: tn,
	codeBlock: ["text"],
	bulletList: ["listItem"],
	orderedList: ["listItem"],
	taskList: ["taskItem"],
	listItem: ["paragraph", ...tn.filter((e) => e !== "paragraph")],
	taskItem: ["paragraph", ...tn.filter((e) => e !== "paragraph")],
	table: ["tableRow"],
	tableRow: ["tableCell", "tableHeader"],
	tableCell: ["paragraph"],
	tableHeader: ["paragraph"]
};
function on(e, t) {
	if (t ??= {}, !Xt(t)) throw Error("Invalid node attributes.");
	if (e === "heading" || e === "paragraph") {
		Qt(t, e === "heading" ? [
			"level",
			"textAlign",
			"direction"
		] : ["textAlign", "direction"]);
		let n = {};
		if (e === "heading") {
			if (!$t(t.level, 1, 3)) throw Error("Invalid heading level.");
			n.level = t.level;
		}
		if (t.textAlign != null) {
			if (!Zt(t.textAlign, Jt)) throw Error("Invalid alignment.");
			t.textAlign !== "left" && (n.textAlign = t.textAlign);
		}
		if (t.direction != null) {
			if (!Zt(t.direction, qt)) throw Error("Invalid text direction.");
			n.direction = t.direction;
		}
		return Object.keys(n).length ? n : void 0;
	}
	if (e === "tableCell" || e === "tableHeader") {
		if (Qt(t, [
			"colspan",
			"rowspan",
			"colwidth"
		]), t.colspan !== void 0 && t.colspan !== 1 || t.rowspan !== void 0 && t.rowspan !== 1 || t.colwidth != null) throw Error("Only unmerged table cells are supported.");
	} else {
		if (e === "attachmentImage") {
			if (Qt(t, [
				"fileKey",
				"width",
				"alt"
			]), typeof t.fileKey != "string" || !rn.test(t.fileKey) || !$t(t.width, 25, 100) || typeof t.alt != "string" || Array.from(t.alt).length > 240 || /[\u0000-\u001f\u007f]/.test(t.alt)) throw Error("Invalid inline image.");
			return {
				fileKey: t.fileKey,
				width: t.width,
				alt: t.alt
			};
		}
		if (e === "taskItem") {
			if (Qt(t, ["checked"]), typeof t.checked != "boolean") throw Error("Invalid checklist state.");
			return { checked: t.checked };
		}
		if (e === "orderedList") {
			Qt(t, ["start", "type"]);
			let e = t.start ?? 1;
			if (!$t(e, 1, 999999) || t.type != null) throw Error("Invalid ordered list.");
			return { start: e };
		}
		if (e === "codeBlock") {
			if (Qt(t, ["language"]), t.language != null) throw Error("Only plain code blocks are supported.");
		} else Qt(t, []);
	}
}
function sn(e, t, n, r) {
	if (++r.nodes > 1500 || n > 12 || !Xt(e) || e.type !== t) throw Error("Invalid or oversized rich document.");
	Qt(e, [
		"type",
		"attrs",
		"text",
		"marks",
		"content"
	]);
	let i = on(t, e.attrs), a = {
		type: t,
		...i ? { attrs: i } : {}
	};
	if (t === "text") {
		if (typeof e.text != "string" || !e.text || e.content !== void 0 || e.text.includes("\0")) throw Error("Invalid rich text.");
		if (a.text = e.text, e.marks !== void 0) {
			if (!Array.isArray(e.marks) || e.marks.length > 8) throw Error("Invalid rich marks.");
			let t = e.marks.map(en);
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
	let o = e.content ?? [], s = an[t];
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
	if (["listItem", "taskItem"].includes(t) && (!Xt(o[0]) || o[0].type !== "paragraph")) throw Error("List items require a paragraph.");
	if (["table", "tableRow"].includes(t) && o.length > 10) throw Error("Tables support up to 10 rows and 10 columns.");
	if (a.content = o.map((e) => {
		if (!Xt(e) || !Zt(e.type, s)) throw Error("Unsupported rich document node.");
		let i = sn(e, e.type, n + 1, r);
		if (t === "codeBlock" && i.marks?.length) throw Error("Code blocks cannot contain inline marks.");
		return i;
	}), t === "table" && a.content.some((e) => e.content?.length !== a.content?.[0]?.content?.length)) throw Error("Table rows must have equal column counts.");
	return a;
}
function cn(e) {
	if (e.type === "text") return e.text ?? "";
	if (e.type === "hardBreak") return "\n";
	if (e.type === "horizontalRule") return "";
	if (e.type === "attachmentImage") return "[Image]";
	let t = [
		"paragraph",
		"heading",
		"codeBlock"
	].includes(e.type);
	return (e.content ?? []).map(cn).join(t ? "" : e.type === "tableRow" ? "	" : "\n");
}
function ln(e) {
	let t = sn(e, "doc", 0, { nodes: 0 }), n = un(t);
	if (n.length > 20 || new Set(n).size !== n.length) throw Error("Use each inline image once, up to 20.");
	let r = cn(t).trim();
	if (!r || Array.from(r).length > 5e3) throw Error("Update must contain 1–5000 characters.");
	let i = {
		version: 1,
		document: t,
		plainText: r
	};
	if (new TextEncoder().encode(JSON.stringify(i)).length > 65536) throw Error("Formatted update is too large.");
	return i;
}
function un(e) {
	return e ? e.type === "attachmentImage" && typeof e.attrs?.fileKey == "string" ? [e.attrs.fileKey] : (e.content ?? []).flatMap(un) : [];
}
// frontend/board/collaboration/ui/BoardInlineImageDisplay.tsx
var dn = [
	"image/png",
	"image/jpeg",
	"image/webp",
	"image/gif"
];
function fn(e, t, n) {
	let r = (e ?? []).filter((e) => e.storagePath.endsWith("-" + t) && dn.includes(e.mimeType));
	if (r.length !== 1 || !n) return Promise.resolve(null);
	let i = r[0];
	return n(i).then((e) => new Blob([e], { type: i.mimeType }));
}
function pn(e, t) {
	return e.find((e) => e.id === t && dn.includes(e.mimeType))?.file ?? null;
}
function mn(e, t, n) {
	let [r, i] = (0, D.useState)(null), [a, o] = (0, D.useState)(!1), s = (0, D.useRef)(t);
	return s.current = t, (0, D.useEffect)(() => {
		if (!n || !s.current) return;
		let t = !0, r = null;
		return i(null), o(!1), Promise.resolve().then(() => s.current?.(e)).then((e) => {
			t && (!e || !dn.includes(e.type) ? o(!0) : (r = URL.createObjectURL(e), i(r)));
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
function hn({ attrs: e, resolve: t }) {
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
	let { url: a, failed: o, setFailed: s } = mn(e.fileKey, t, r);
	return /* @__PURE__ */ (0, W.jsx)("span", {
		ref: n,
		className: "bu-inline-image",
		"data-inline-image": e.fileKey,
		style: { width: e.width + "%" },
		children: a && !o ? /* @__PURE__ */ (0, W.jsx)("img", {
			src: a,
			alt: e.alt || "Inline image",
			draggable: !1,
			onError: () => s(!0)
		}) : /* @__PURE__ */ (0, W.jsxs)("span", {
			className: "bu-inline-image-placeholder",
			children: [
				/* @__PURE__ */ (0, W.jsx)(Ve, { size: 17 }),
				o ? "Image unavailable" : "Inline image",
				e.alt ? " · " + e.alt : ""
			]
		})
	});
}
// frontend/board/collaboration/ui/BoardUpdateRichContent.tsx
function gn(e, t) {
	switch (t.type) {
		case "bold": return /* @__PURE__ */ (0, W.jsx)("strong", { children: e });
		case "italic": return /* @__PURE__ */ (0, W.jsx)("em", { children: e });
		case "underline": return /* @__PURE__ */ (0, W.jsx)("u", { children: e });
		case "strike": return /* @__PURE__ */ (0, W.jsx)("s", { children: e });
		case "code": return /* @__PURE__ */ (0, W.jsx)("code", { children: e });
		case "textSize": return /* @__PURE__ */ (0, W.jsx)("span", {
			"data-bu-size": String(t.attrs?.size),
			children: e
		});
		case "textColor": return /* @__PURE__ */ (0, W.jsx)("span", {
			"data-bu-color": String(t.attrs?.color),
			children: e
		});
		case "link": return /* @__PURE__ */ (0, W.jsx)("a", {
			href: String(t.attrs?.href),
			target: "_blank",
			rel: "noopener noreferrer",
			children: e
		});
		default: return e;
	}
}
function _n(e, t, n, r, i) {
	let a = e.content?.map((e, t) => _n(e, t, [...n, t], r, i)), o = typeof e.attrs?.textAlign == "string" ? e.attrs.textAlign : void 0, s = e.attrs?.direction === "ltr" || e.attrs?.direction === "rtl" ? e.attrs.direction : void 0;
	switch (e.type) {
		case "attachmentImage": return /* @__PURE__ */ (0, W.jsx)(hn, {
			attrs: e.attrs,
			resolve: i
		}, t);
		case "text": return /* @__PURE__ */ (0, W.jsx)("span", { children: (e.marks ?? []).reduce(gn, e.text ?? "") }, t);
		case "hardBreak": return /* @__PURE__ */ (0, W.jsx)("br", {}, t);
		case "horizontalRule": return /* @__PURE__ */ (0, W.jsx)("hr", {}, t);
		case "paragraph": return /* @__PURE__ */ (0, W.jsx)("p", {
			"data-bu-align": o,
			dir: s,
			children: a
		}, t);
		case "heading": {
			let n = e.attrs?.level === 1 ? "h3" : e.attrs?.level === 2 ? "h4" : "h5";
			return /* @__PURE__ */ (0, W.jsx)(n, {
				"data-bu-align": o,
				dir: s,
				children: a
			}, t);
		}
		case "table": return /* @__PURE__ */ (0, W.jsx)("div", {
			className: "bu-table-scroll",
			children: /* @__PURE__ */ (0, W.jsx)("table", { children: /* @__PURE__ */ (0, W.jsx)("tbody", { children: a }) })
		}, t);
		case "tableRow": return /* @__PURE__ */ (0, W.jsx)("tr", { children: a }, t);
		case "tableCell": return /* @__PURE__ */ (0, W.jsx)("td", { children: a }, t);
		case "tableHeader": return /* @__PURE__ */ (0, W.jsx)("th", {
			scope: "col",
			children: a
		}, t);
		case "blockquote": return /* @__PURE__ */ (0, W.jsx)("blockquote", { children: a }, t);
		case "codeBlock": return /* @__PURE__ */ (0, W.jsx)("pre", { children: /* @__PURE__ */ (0, W.jsx)("code", { children: a }) }, t);
		case "bulletList": return /* @__PURE__ */ (0, W.jsx)("ul", { children: a }, t);
		case "orderedList": return /* @__PURE__ */ (0, W.jsx)("ol", {
			start: Number(e.attrs?.start ?? 1),
			children: a
		}, t);
		case "taskList": return /* @__PURE__ */ (0, W.jsx)("ul", {
			className: "bu-rich-checklist",
			children: a
		}, t);
		case "listItem": return /* @__PURE__ */ (0, W.jsx)("li", { children: a }, t);
		case "taskItem": {
			let i = e.attrs?.checked === !0;
			return /* @__PURE__ */ (0, W.jsxs)("li", {
				className: "bu-rich-task",
				children: [/* @__PURE__ */ (0, W.jsx)("input", {
					type: "checkbox",
					checked: i,
					disabled: !r,
					onChange: (e) => r?.(n, e.target.checked),
					"aria-label": i ? "Completed task" : "Incomplete task"
				}), /* @__PURE__ */ (0, W.jsx)("div", { children: a })]
			}, t);
		}
		default: return /* @__PURE__ */ (0, W.jsx)("div", { children: a }, t);
	}
}
function vn({ document: e, body: t, toggle: n, resolveImage: r }) {
	try {
		let i = ln(e);
		if (i.plainText !== t) throw Error("Rich update and plain fallback differ.");
		return /* @__PURE__ */ (0, W.jsx)("div", {
			className: "bu-rich-content",
			children: i.document.content?.map((e, t) => _n(e, t, [t], n, r))
		});
	} catch {
		return /* @__PURE__ */ (0, W.jsx)("p", {
			className: "bu-body",
			children: t
		});
	}
}
// frontend/board/collaboration/ui/BoardUpdateAttachments.tsx
function yn(e) {
	return e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB";
}
var bn = [
	["From Google Drive", Le],
	["From Dropbox", ce],
	["From Box", ce],
	["From OneDrive & SharePoint", _e]
];
function xn({ files: e, busy: t, progress: n, onChoose: r, onRemove: i, inputLabel: a = "Choose update attachments", buttonLabel: o = "Attach files" }) {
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
	}, [l]), /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-attachment-picker",
		ref: c,
		children: [
			/* @__PURE__ */ (0, W.jsx)("input", {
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
			/* @__PURE__ */ (0, W.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-attach-button",
				disabled: t,
				"aria-haspopup": "menu",
				"aria-expanded": l,
				title: "Add file",
				onClick: () => u((e) => !e),
				children: [/* @__PURE__ */ (0, W.jsx)(at, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, W.jsx)("span", {
					className: "bu-tool-label",
					children: o
				})]
			}),
			l && /* @__PURE__ */ (0, W.jsxs)("ul", {
				className: "bu-attach-menu",
				"data-aps-dark-skip": "",
				role: "menu",
				"aria-label": "Add file from",
				children: [/* @__PURE__ */ (0, W.jsx)("li", {
					role: "none",
					children: /* @__PURE__ */ (0, W.jsxs)("button", {
						type: "button",
						role: "menuitem",
						onClick: () => {
							u(!1), s.current?.click();
						},
						children: [/* @__PURE__ */ (0, W.jsx)(rt, {
							size: 16,
							"aria-hidden": "true"
						}), "From Computer"]
					})
				}), bn.map(([e, t]) => /* @__PURE__ */ (0, W.jsx)("li", {
					role: "none",
					children: /* @__PURE__ */ (0, W.jsxs)("button", {
						type: "button",
						role: "menuitem",
						"aria-disabled": "true",
						title: e + " needs to be connected first",
						onClick: (e) => e.preventDefault(),
						children: [/* @__PURE__ */ (0, W.jsx)(t, {
							size: 16,
							"aria-hidden": "true"
						}), e]
					})
				}, e))]
			}),
			!!e.length && /* @__PURE__ */ (0, W.jsx)("ul", {
				className: "bu-attachment-list",
				"aria-label": "Selected attachments",
				children: e.map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [
					/* @__PURE__ */ (0, W.jsx)(ke, {
						size: 17,
						"aria-hidden": "true"
					}),
					/* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-attachment-meta",
						children: [/* @__PURE__ */ (0, W.jsx)("strong", {
							title: e.fileName,
							children: e.fileName
						}), /* @__PURE__ */ (0, W.jsx)("small", { children: yn(e.sizeBytes) })]
					}),
					/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-icon bu-attach-action",
						disabled: t,
						onClick: () => i(e.id),
						"aria-label": "Remove " + e.fileName,
						children: /* @__PURE__ */ (0, W.jsx)(Nt, {
							size: 17,
							"aria-hidden": "true"
						})
					})
				] }, e.id))
			}),
			n && /* @__PURE__ */ (0, W.jsxs)("p", {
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
function Sn({ files: e, onDownload: t }) {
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
	return e.length ? /* @__PURE__ */ (0, W.jsx)("ul", {
		className: "bu-attachment-list",
		"aria-label": "Update attachments",
		children: e.map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [
			/* @__PURE__ */ (0, W.jsx)(ke, {
				size: 17,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-attachment-meta",
				children: [
					/* @__PURE__ */ (0, W.jsx)("strong", {
						title: e.fileName,
						children: e.fileName
					}),
					/* @__PURE__ */ (0, W.jsx)("small", { children: yn(e.sizeBytes) }),
					a?.id === e.id && /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						className: "bu-feedback",
						children: a.message
					})
				]
			}),
			/* @__PURE__ */ (0, W.jsx)("button", {
				type: "button",
				className: "bu-icon bu-attach-action",
				disabled: n !== null,
				"aria-label": "Download " + e.fileName,
				onClick: () => void s(e),
				children: /* @__PURE__ */ (0, W.jsx)(ye, {
					size: 17,
					"aria-hidden": "true"
				})
			})
		] }, e.id))
	}) : null;
}
// frontend/board/collaboration/ui/BoardUpdateEmojiPicker.tsx
var Cn = [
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
function wn({ disabled: e, label: t, choose: n }) {
	let [r, i] = (0, D.useState)(!1), [a, o] = (0, D.useState)(""), [s, c] = (0, D.useState)(Cn[0].id), [l, u] = (0, D.useState)(null), d = (0, D.useRef)(null), f = (0, D.useRef)(null);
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
		entries: Cn.flatMap((e) => e.entries).filter(([, e], t, n) => e.includes(p) && n.findIndex(([, t]) => t === e) === t)
	}] : Cn.filter((e) => e.id === s), [p, s]);
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-reply-emoji",
		ref: d,
		children: [/* @__PURE__ */ (0, W.jsxs)("button", {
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
			children: [/* @__PURE__ */ (0, W.jsx)(Te, {
				size: 16,
				"aria-hidden": "true"
			}), /* @__PURE__ */ (0, W.jsx)("span", {
				className: "bu-tool-label",
				children: "Emoji"
			})]
		}), r && /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-emoji-panel",
			"data-aps-dark-skip": "",
			role: "dialog",
			"aria-label": t,
			children: [
				/* @__PURE__ */ (0, W.jsx)("div", {
					className: "bu-emoji-tabs",
					role: "tablist",
					"aria-label": "Emoji categories",
					children: Cn.map((e) => /* @__PURE__ */ (0, W.jsx)("button", {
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
				/* @__PURE__ */ (0, W.jsxs)("label", {
					className: "bu-emoji-search",
					children: [/* @__PURE__ */ (0, W.jsx)(_t, {
						size: 14,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, W.jsx)("input", {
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
				/* @__PURE__ */ (0, W.jsx)("div", {
					className: "bu-emoji-body",
					children: m.map((t) => /* @__PURE__ */ (0, W.jsxs)("section", {
						"aria-label": t.label,
						children: [/* @__PURE__ */ (0, W.jsx)("h4", { children: t.label }), t.entries.length ? /* @__PURE__ */ (0, W.jsx)("div", {
							className: "bu-emoji-grid",
							children: t.entries.map(([r, a]) => /* @__PURE__ */ (0, W.jsx)("button", {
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
						}) : /* @__PURE__ */ (0, W.jsx)("p", {
							className: "bu-emoji-none",
							children: "No emojis match this search."
						})]
					}, t.id))
				}),
				/* @__PURE__ */ (0, W.jsx)("div", {
					className: "bu-emoji-preview",
					"aria-hidden": "true",
					children: l ? /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsx)("span", { children: l[0] }), l[1].replace(/^./, (e) => e.toUpperCase())] }) : null
				})
			]
		})]
	});
}
var Tn = "2.119.2", En = 3e4;
3 * En, 2 * En, `${Tn}`;
var Dn = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split(""), On = " 	\n\r=".split("");
(() => {
	let e = Array(128);
	for (let t = 0; t < e.length; t += 1) e[t] = -1;
	for (let t = 0; t < On.length; t += 1) e[On[t].charCodeAt(0)] = -2;
	for (let t = 0; t < Dn.length; t += 1) e[Dn[t].charCodeAt(0)] = t;
	return e;
})();
var kn = () => typeof window < "u" && typeof document < "u", An = {
	tested: !1,
	writable: !1
};
globalThis && (() => {
	if (!kn()) return !1;
	try {
		if (typeof globalThis.localStorage != "object") return !1;
	} catch {
		return !1;
	}
	if (An.tested) return An.writable;
	let e = `lswt-${Math.random()}${Math.random()}`;
	try {
		globalThis.localStorage.setItem(e, e), globalThis.localStorage.removeItem(e), An.tested = !0, An.writable = !0;
	} catch {
		An.tested = !0, An.writable = !1;
	}
	return An.writable;
})() && globalThis.localStorage && globalThis.localStorage.getItem("supabase.gotrue-js.locks.debug");
function jn() {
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
}(), jn();
var Mn = "00000000-0000-4000-8000-000000000001";
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var Nn = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function Pn(e) {
	return typeof e == "string" && Nn.test(e);
}
// frontend/apps/ProjectLeads/registration.js
var Fn = Object.freeze({
	id: "project-leads",
	moduleId: "project-leads",
	name: "Project Leads Pre-Design Engineering",
	route: "#/project-leads",
	ownerWorkspaceId: Mn,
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
}), In = "daily-department-activity", Ln = Object.freeze({
	id: In,
	moduleKey: null,
	name: "WorkTracer Portal",
	label: "WorkTracer Portal",
	routeKind: "auxiliary",
	route: "#/" + In,
	navigationOrder: 160,
	boardId: null,
	ownerWorkspaceId: Mn
}), Rn = "#/employee-evaluation";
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
var zn = "#/chatroom", Bn = [
	"not_started",
	"in_progress",
	"blocked",
	"done"
], Vn = Object.freeze([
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
Object.freeze(Bn);
// frontend/workspace-application-ownership.js
var Hn = Object.freeze({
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
}), Un = Object.freeze({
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
		route: Rn,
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
}), Wn = Object.freeze(Vn.map((e) => {
	let t = Un[e.key], n = Hn[e.key];
	if (!t || !Pn(n)) throw Error(`Workspace application ownership is incomplete for ${e.key}.`);
	return Object.freeze({
		id: e.key,
		moduleKey: e.key,
		name: e.name,
		label: t.label,
		routeKind: t.kind,
		route: t.route,
		navigationOrder: t.order,
		boardId: n,
		ownerWorkspaceId: Mn
	});
})), Gn = Object.freeze([
	Ln,
	Fn,
	Object.freeze({
		id: "inventory",
		moduleKey: null,
		name: "WASS/PSTI Inventory",
		label: "WASS/PSTI Inventory",
		routeKind: "auxiliary",
		route: "#/inventory",
		navigationOrder: 180,
		boardId: null,
		ownerWorkspaceId: Mn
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
		ownerWorkspaceId: Mn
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
		ownerWorkspaceId: Mn
	}),
	Object.freeze({
		id: "chatroom",
		moduleKey: null,
		name: "Chatroom",
		label: "Chatroom",
		routeKind: "auxiliary",
		route: zn,
		navigationOrder: 75,
		boardId: null,
		ownerWorkspaceId: Mn
	})
]), Kn = Object.freeze([...Wn, ...Gn].sort((e, t) => e.navigationOrder - t.navigationOrder));
Object.freeze([
	"fm1-ticketing",
	"paseo-de-lomboy",
	"chatroom",
	"daily-department-activity",
	"intracom",
	"inventory"
]), new Map(Kn.map((e) => [e.id, e])), Object.freeze({
	"time-tracker": Object.freeze({
		boardId: Hn.timetracker,
		workspaceId: Mn,
		name: "TimeTracker Attendance",
		marker: "[APSYNTRA:MODULE:timetracker:v1]"
	}),
	"fund-released-tracker": Object.freeze({
		boardId: Hn.frt,
		workspaceId: Mn,
		name: "Fund Released Tracker",
		marker: "[APSYNTRA:MODULE:frt:v1]"
	}),
	"fueltrack-plus": Object.freeze({
		boardId: Hn.fueltrack,
		workspaceId: Mn,
		name: "FuelTrack+ v3",
		marker: "[APSYNTRA:MODULE:fueltrack:v1]"
	}),
	tradelink: Object.freeze({
		boardId: Hn.tradelink,
		workspaceId: Mn,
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
function qn(e) {
	let t = typeof e == "number" ? e : Date.parse(e);
	if (!Number.isFinite(t)) throw Error("Invalid schedule time.");
	return new Date(t + 288e5).toISOString().slice(0, 16);
}
function Jn(e, t = Date.now()) {
	if (typeof e != "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e)) throw Error("Choose a Manila date and time.");
	let n = Date.parse(e + ":00+08:00");
	if (!Number.isFinite(n) || qn(n) !== e || n <= t) throw Error("Choose a valid future Manila time.");
	return new Date(n).toISOString();
}
// frontend/board/collaboration/ui/BoardUpdateSchedule.tsx
var Yn = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), Xn = (e) => Yn.format(new Date(e)) + " PHT", Zn = () => qn(Date.now() + 36e5), Qn = (e) => e !== "reminder", $n = (e) => e === "reply" ? "reply" : "update";
function er({ kind: e, disabled: t, build: n, callbacks: r, onReceipt: i, onLock: a }) {
	let [o, s] = (0, D.useState)(!1), [c, l] = (0, D.useState)(Zn), [u, d] = (0, D.useState)(""), [f, p] = (0, D.useState)(!1), [m, h] = (0, D.useState)(!1), g = (0, D.useRef)(null), _ = (0, D.useRef)(!1), v = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (v.current = !0, () => {
		v.current = !1;
	}), []);
	let y = () => v.current && r.current();
	async function b() {
		if (!_.current && r.current()) {
			if (d(""), !g.current) try {
				g.current = n(crypto.randomUUID(), Jn(c));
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
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-schedule-create",
		children: [
			/* @__PURE__ */ (0, W.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				"aria-label": Qn(e) ? "Schedule " + $n(e) : "Remind me",
				"aria-expanded": o,
				disabled: t || f,
				onClick: () => {
					s((e) => !e), !o && !m && (l(Zn()), d(""));
				},
				title: Qn(e) ? "Schedule " + $n(e) : "Remind me",
				children: [Qn(e) ? /* @__PURE__ */ (0, W.jsx)(V, { size: 17 }) : /* @__PURE__ */ (0, W.jsx)(ie, { size: 17 }), /* @__PURE__ */ (0, W.jsxs)("span", {
					className: "bu-tool-label",
					children: [" ", Qn(e) ? "Schedule" : "Remind me"]
				})]
			}),
			o && /* @__PURE__ */ (0, W.jsxs)("div", {
				role: "group",
				className: "bu-schedule-form",
				"aria-label": Qn(e) ? "Schedule " + $n(e) : "Set update reminder",
				onKeyDown: (e) => {
					e.key === "Enter" && e.target instanceof HTMLInputElement && (e.preventDefault(), e.stopPropagation(), b());
				},
				children: [/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ (0, W.jsx)("input", {
					type: "datetime-local",
					value: c,
					onChange: (e) => l(e.target.value),
					disabled: f || m,
					required: !0
				})] }), /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-schedule-actions",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: f || m,
						onClick: () => {
							g.current = null, s(!1), d("");
						},
						children: "Cancel"
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-primary",
						disabled: f,
						onClick: () => void b(),
						children: f ? "Saving…" : m ? "Retry same schedule" : Qn(e) ? "Schedule " + $n(e) : "Set reminder"
					})]
				})]
			}),
			u && /* @__PURE__ */ (0, W.jsx)("p", {
				role: "status",
				className: "bu-feedback",
				children: u
			})
		]
	});
}
function tr({ callbacks: e, openUpdate: t, refreshKey: n = 0 }) {
	let [r, i] = (0, D.useState)([]), [a, o] = (0, D.useState)(!1), [s, c] = (0, D.useState)(!0), [l, u] = (0, D.useState)(""), [d, f] = (0, D.useState)(0), [p, m] = (0, D.useState)(null), [h, g] = (0, D.useState)(""), [_, v] = (0, D.useState)(""), [y, b] = (0, D.useState)(!1), x = (0, D.useRef)(!1), S = (0, D.useRef)(!0), C = (0, D.useRef)(null), [w, T] = (0, D.useState)(!1), [E, O] = (0, D.useState)(!1), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(""), [N, P] = (0, D.useState)(!1), [F, I] = (0, D.useState)([]), [L, ee] = (0, D.useState)([]), R = (0, D.useRef)(F), z = (0, D.useRef)(L), B = (0, D.useRef)(null);
	R.current = F, z.current = L;
	let te = (0, D.useRef)(null);
	function ne(t) {
		if (x.current || w || !e.selectAttachments) return [];
		try {
			let n = e.selectAttachments(t), r = [...z.current, ...n];
			if (R.current.length + r.length > 20) throw Error("Choose up to 20 files.");
			return z.current = r, ee(r), n;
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
				resolveInlineImage: (t) => pn(z.current, t) ?? fn(R.current, t, (t) => e.preview(p, t)),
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
		m(t), g(qn(t.dueAt)), v(t.body ?? ""), u(""), C.current = null, T(!1), O(!!t.richContent && !!e.loadRichEditor), A(t.richContent ? ln(t.richContent.document) : null), M(""), R.current = t.attachments ?? [], z.current = [], I(R.current), ee([]);
	};
	async function oe(t, n) {
		if (x.current || !e.current()) return;
		let r = n;
		if (C.current) t = C.current.action, r = C.current.request;
		else if (t === "edit") try {
			if (E && (j || N)) throw Error("Complete the rich editor before saving.");
			let e = F.length + L.length, t = Qn(n.kind) ? (E ? k?.plainText ?? "" : _.trim()) || (e ? "Attached files (" + e + ")" : "") : null, i = E && k ? {
				version: 1,
				document: k.document
			} : t === n.body && !E ? n.richContent : null;
			if (r = {
				...n,
				dueAt: Jn(h),
				body: t,
				richContent: i,
				...n.attachments !== void 0 || L.length ? {
					attachments: [...F],
					selectedFiles: [...L]
				} : {}
			}, Qn(n.kind) && !t) throw Error("Enter an update or attach a file.");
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
	return /* @__PURE__ */ (0, W.jsxs)("section", {
		className: "bu-schedule-list",
		"aria-label": "Scheduled updates and reminders",
		children: [
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ (0, W.jsx)("h3", { children: "Scheduled updates & reminders" }), /* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": "Refresh schedules",
					disabled: y || w || s,
					onClick: () => f((e) => e + 1),
					children: /* @__PURE__ */ (0, W.jsx)(ht, { size: 17 })
				})]
			}),
			s ? /* @__PURE__ */ (0, W.jsx)("p", {
				role: "status",
				children: "Loading signed schedules…"
			}) : r.length ? /* @__PURE__ */ (0, W.jsx)("ul", { children: r.map((n) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-schedule-row",
					children: [
						/* @__PURE__ */ (0, W.jsx)("span", { children: Qn(n.kind) ? /* @__PURE__ */ (0, W.jsx)(V, { size: 18 }) : /* @__PURE__ */ (0, W.jsx)(ie, { size: 18 }) }),
						/* @__PURE__ */ (0, W.jsxs)("div", { children: [
							/* @__PURE__ */ (0, W.jsx)("strong", { children: n.kind === "reply" ? "Scheduled reply" : n.kind === "post" ? "Scheduled update" : "Update reminder" }),
							/* @__PURE__ */ (0, W.jsxs)("small", { children: [
								n.boardName,
								" · ",
								n.itemTitle
							] }),
							/* @__PURE__ */ (0, W.jsx)("time", { children: Xn(n.dueAt) })
						] }),
						/* @__PURE__ */ (0, W.jsx)("span", {
							className: "bu-schedule-status",
							"data-status": n.status,
							children: n.status
						})
					]
				}),
				n.body && (n.richContent ? /* @__PURE__ */ (0, W.jsx)(vn, {
					body: n.body,
					document: n.richContent.document,
					resolveImage: (t) => fn(n.attachments, t, e.preview ? (t) => e.preview(n, t) : void 0)
				}) : /* @__PURE__ */ (0, W.jsx)("p", { children: n.body })),
				!!n.attachments?.length && e.download && n.status !== "cancelled" && /* @__PURE__ */ (0, W.jsx)(Sn, {
					files: n.attachments,
					onDownload: (t) => e.download(n, t)
				}),
				n.failure && /* @__PURE__ */ (0, W.jsx)("p", {
					role: "status",
					children: n.failure
				}),
				n.cleanupWarning && e.cleanup && /* @__PURE__ */ (0, W.jsx)("button", {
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
				n.status === "delivered" && t && (n.postedUpdateId || n.targetUpdateId) && /* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => t(n.boardId, n.itemId, n.postedUpdateId || n.targetUpdateId),
					children: n.kind === "reply" ? "Open reply thread" : "Open update"
				}),
				(n.status === "pending" || n.status === "failed") && p?.id !== n.id && /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-schedule-actions",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y || w,
						onClick: () => ae(n),
						children: "Edit schedule"
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y || w,
						onClick: () => {
							ae(n), oe("cancel", n);
						},
						children: "Cancel schedule"
					})]
				}),
				p?.id === n.id && /* @__PURE__ */ (0, W.jsxs)("form", {
					"aria-label": "Edit scheduled action",
					className: "bu-schedule-form",
					onSubmit: (e) => {
						e.preventDefault(), oe("edit", n);
					},
					children: [
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Manila date and time (PHT)", /* @__PURE__ */ (0, W.jsx)("input", {
							type: "datetime-local",
							value: h,
							onChange: (e) => g(e.target.value),
							disabled: y || w,
							required: !0
						})] }),
						Qn(n.kind) && /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
							E ? /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
								N && /* @__PURE__ */ (0, W.jsx)("p", {
									role: "status",
									children: "Loading formatting editor…"
								}),
								/* @__PURE__ */ (0, W.jsx)("div", { ref: B }),
								j && /* @__PURE__ */ (0, W.jsx)("p", {
									role: "alert",
									children: j
								})
							] }) : /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsxs)("label", { children: [n.kind === "reply" ? "Scheduled reply" : "Scheduled update", /* @__PURE__ */ (0, W.jsx)("textarea", {
								value: _,
								readOnly: y || w,
								onChange: (e) => v(e.target.value),
								maxLength: 5e3
							})] }), e.loadRichEditor && /* @__PURE__ */ (0, W.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								disabled: y || w,
								onClick: () => {
									A(_.trim() ? ln({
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
							!!F.length && /* @__PURE__ */ (0, W.jsx)("ul", {
								className: "bu-attachment-list",
								"aria-label": "Existing scheduled attachments",
								children: F.map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [/* @__PURE__ */ (0, W.jsx)("span", { children: e.fileName }), /* @__PURE__ */ (0, W.jsx)("button", {
									type: "button",
									className: "bu-icon",
									"aria-label": "Remove " + e.fileName,
									disabled: y || w,
									onClick: () => {
										un(k?.document).includes(e.id) ? u("Remove the inline image from the editor first.") : I((t) => t.filter((t) => t.id !== e.id));
									},
									children: /* @__PURE__ */ (0, W.jsx)(Nt, { size: 16 })
								})] }, e.id))
							}),
							e.mediaEnabled && /* @__PURE__ */ (0, W.jsx)(xn, {
								files: L,
								busy: y || w,
								onChoose: ne,
								onRemove: (e) => {
									un(k?.document).includes(e) ? u("Remove the inline image from the editor first.") : ee((t) => t.filter((t) => t.id !== e));
								}
							})
						] }),
						/* @__PURE__ */ (0, W.jsxs)("div", {
							className: "bu-schedule-actions",
							children: [/* @__PURE__ */ (0, W.jsxs)("button", {
								type: "button",
								className: "bu-secondary",
								disabled: y || w,
								onClick: () => m(null),
								children: [/* @__PURE__ */ (0, W.jsx)(Nt, { size: 16 }), " Close"]
							}), /* @__PURE__ */ (0, W.jsx)("button", {
								type: "submit",
								className: "bu-primary",
								disabled: y,
								children: y ? "Saving…" : w ? "Retry same action" : "Save schedule"
							})]
						})
					]
				})
			] }, n.id)) }) : /* @__PURE__ */ (0, W.jsx)("p", {
				className: "bu-view-only",
				children: "No scheduled updates or reminders."
			}),
			a && /* @__PURE__ */ (0, W.jsx)("button", {
				type: "button",
				className: "bu-secondary",
				disabled: y || w || s,
				onClick: () => void re(),
				children: "Load earlier schedules"
			}),
			l && /* @__PURE__ */ (0, W.jsx)("p", {
				className: "bu-feedback",
				role: "status",
				children: l
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateMentions.tsx
function nr({ people: e }) {
	return e?.length ? /* @__PURE__ */ (0, W.jsx)("div", {
		className: "bu-mention-labels",
		"aria-label": "Mentioned people",
		children: e.map((e) => /* @__PURE__ */ (0, W.jsxs)("span", { children: ["@", e.label] }, (e.kind ?? "person") + e.id))
	}) : null;
}
function rr({ people: e, onChange: t, find: n, disabled: r, trigger: i = 0 }) {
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
	]), /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-mentions",
		children: [
			/* @__PURE__ */ (0, W.jsxs)("button", {
				type: "button",
				className: "bu-secondary bu-social-action",
				title: "Mention",
				"aria-expanded": a,
				disabled: r,
				onClick: () => {
					o((e) => !e), c("");
				},
				children: [/* @__PURE__ */ (0, W.jsx)(B, {
					size: 16,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, W.jsx)("span", {
					className: "bu-tool-label",
					children: "Mention"
				})]
			}),
			!!e.length && /* @__PURE__ */ (0, W.jsx)("div", {
				className: "bu-mention-labels",
				"aria-label": "Selected mentions",
				children: e.map((n) => /* @__PURE__ */ (0, W.jsxs)("span", { children: [
					"@",
					n.label,
					/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						"aria-label": "Remove mention " + n.label,
						disabled: r,
						onClick: () => t(e.filter((e) => e.id !== n.id || e.kind !== n.kind)),
						children: /* @__PURE__ */ (0, W.jsx)(Nt, {
							size: 14,
							"aria-hidden": "true"
						})
					})
				] }, (n.kind ?? "person") + n.id))
			}),
			a && !r && /* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-mention-picker",
				role: "group",
				"aria-label": "Mention people",
				children: [
					/* @__PURE__ */ (0, W.jsxs)("label", { children: [/* @__PURE__ */ (0, W.jsx)(_t, {
						size: 16,
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, W.jsx)("input", {
						ref: h,
						type: "search",
						placeholder: "Search people",
						"aria-label": "Search people",
						value: s,
						maxLength: 100,
						onChange: (e) => c(e.target.value)
					})] }),
					d ? /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						children: "Finding people…"
					}) : p ? /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						children: "People could not be loaded. Close and retry."
					}) : l.length === 0 ? /* @__PURE__ */ (0, W.jsx)("p", { children: "No one matches this search." }) : /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsx)("h4", {
						className: "bu-mention-heading",
						children: "People"
					}), /* @__PURE__ */ (0, W.jsx)("ul", { children: l.map((n) => /* @__PURE__ */ (0, W.jsx)("li", { children: /* @__PURE__ */ (0, W.jsxs)("button", {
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
					/* @__PURE__ */ (0, W.jsx)("button", {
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
var ir = [
	{
		key: "like",
		label: "Like",
		icon: Dt
	},
	{
		key: "love",
		label: "Love",
		icon: ze
	},
	{
		key: "celebrate",
		label: "Celebrate",
		icon: st
	},
	{
		key: "support",
		label: "Support",
		icon: Fe
	},
	{
		key: "insightful",
		label: "Insightful",
		icon: qe
	},
	{
		key: "eyes",
		label: "Eyes",
		icon: Ce
	}
], ar = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function or({ row: e, download: t, preview: n, current: r }) {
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
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		e.richContent ? /* @__PURE__ */ (0, W.jsx)(vn, {
			document: e.richContent.document,
			body: e.body,
			resolveImage: (t) => fn(e.attachments, t, n)
		}) : /* @__PURE__ */ (0, W.jsx)("p", { children: e.body }),
		/* @__PURE__ */ (0, W.jsx)(nr, { people: e.teams?.map((e) => ({
			...e,
			kind: "team"
		})) }),
		/* @__PURE__ */ (0, W.jsx)(nr, { people: e.mentions }),
		!!e.attachments?.length && /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
			/* @__PURE__ */ (0, W.jsx)(Sn, {
				files: e.attachments,
				onDownload: t
			}),
			n && e.attachments.filter((t) => [
				"image/png",
				"image/jpeg",
				"image/webp",
				"image/gif"
			].includes(t.mimeType) && !un(e.richContent?.document).some((e) => t.storagePath.endsWith("-" + e))).map((e) => /* @__PURE__ */ (0, W.jsx)("div", {
				className: "bu-reply-image",
				children: i?.id === e.id ? /* @__PURE__ */ (0, W.jsx)("img", {
					src: i.url,
					alt: e.fileName,
					onError: () => {
						s("This image could not be displayed."), a(null);
					}
				}) : /* @__PURE__ */ (0, W.jsxs)("button", {
					className: "bu-secondary",
					type: "button",
					disabled: c,
					onClick: () => void f(e),
					children: ["Preview ", e.fileName]
				})
			}, e.id)),
			o && /* @__PURE__ */ (0, W.jsx)("p", {
				role: "status",
				children: o
			})
		] })
	] });
}
function sr({ id: e, summary: t, callbacks: n, canPost: r, authorNames: i, actorId: a, current: o, onSummary: s, focusReply: c, loadRichEditor: l, downloadAttachment: u, scheduling: d, boardId: f, itemId: p }) {
	let [m, h] = (0, D.useState)(!!c), [g, _] = (0, D.useState)(!1), [v, y] = (0, D.useState)(null), [b, x] = (0, D.useState)([]), [S, C] = (0, D.useState)(0), [w, T] = (0, D.useState)(""), [E, O] = (0, D.useState)(""), [k, A] = (0, D.useState)(!1), [j, M] = (0, D.useState)(!1), [N, P] = (0, D.useState)(!1), [F, I] = (0, D.useState)(!1), [L, ee] = (0, D.useState)(!1), [R, z] = (0, D.useState)(!1), [B, te] = (0, D.useState)(null), [ne, re] = (0, D.useState)(""), [ie, ae] = (0, D.useState)(!1), [oe, se] = (0, D.useState)([]), [ce, le] = (0, D.useState)(void 0), [V, H] = (0, D.useState)(!1), ue = (0, D.useRef)(oe);
	ue.current = oe;
	let [de, fe] = (0, D.useState)(null), [pe, me] = (0, D.useState)(""), U = (0, D.useRef)(null), he = (0, D.useRef)(null), ge = (0, D.useRef)(void 0), _e = (0, D.useRef)(!1), ve = (0, D.useRef)(!1), ye = (0, D.useRef)(!1), be = (0, D.useRef)(!1), xe = (0, D.useRef)(null), Se = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (Se.current = !0, () => {
		Se.current = !1;
	}), []);
	let we = () => Se.current && o(), Ee = v?.richRepliesEnabled === !0 && !!n.richReply, De = j || F || L, Oe = (0, D.useRef)(De);
	Oe.current = De;
	let ke = (R ? !!B && !ne && !ie : !!w.trim() && Array.from(w.trim()).length <= 5e3) || !ne && !ie && !w.trim() && oe.length > 0;
	(0, D.useEffect)(() => {
		if (!m || !R || !r) return;
		let e = !0;
		return ae(!0), l().then((t) => {
			e && we() && U.current && (he.current = t.mountBoardUpdateRichEditor(U.current, {
				initialDocument: ge.current,
				disabled: De,
				autoFocus: !0,
				replyMode: !0,
				onInsertImages: Ee ? (e) => Ae(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => pn(ue.current, e),
				onMentionTrigger: n.mentionDirectory ? () => C((e) => e + 1) : void 0,
				onChange: (t, n) => {
					e && we() && (te(t), re(n), (t || !n) && T(t?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					me(""), fe(() => e);
				}
			}), ae(!1));
		}).catch(() => {
			e && we() && (ae(!1), z(!1), O("Formatting could not be loaded. Your text is retained."));
		}), () => {
			e = !1, he.current?.dispose(), he.current = null;
		};
	}, [
		m,
		R,
		r,
		l
	]), (0, D.useEffect)(() => he.current?.setDisabled(De || !r), [De, r]), (0, D.useEffect)(() => () => {
		_e.current && xe.current && !ve.current && n.cleanupAttachments?.(xe.current).catch(() => {});
	}, []);
	function Ae(e) {
		if (!Ee || Oe.current || !n.selectAttachments) return [];
		try {
			let t = n.selectAttachments(e), r = [...ue.current, ...t];
			if (r.length > 20) throw Error("Choose up to 20 files.");
			return ue.current = r, se(r), t;
		} catch (e) {
			return O(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	function je() {
		let e = w.split("\n").map((e) => ({
			type: "paragraph",
			...e ? { content: [{
				type: "text",
				text: e
			}] } : {}
		}));
		if (ge.current = {
			type: "doc",
			content: e
		}, w.trim()) try {
			te(ln(ge.current));
		} catch (e) {
			re(e instanceof Error ? e.message : "Invalid reply.");
		}
		z(!0);
	}
	async function Me(t = !1) {
		if (!(ye.current || ve.current)) {
			ye.current = !0, A(!0), O("");
			try {
				let r = await n.loadThread(e, t ? v?.replies.at(-1) : void 0);
				if (!we()) return;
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
				we() && O("Replies could not be loaded. Try again.");
			} finally {
				ye.current = !1, we() && A(!1);
			}
		}
	}
	async function Ne(t) {
		if (r && o() && !be.current) {
			be.current = !0, P(!0), O("");
			try {
				let r = await n.react(e, t);
				we() && (s(r, "reaction"), _(!1));
			} catch {
				we() && O("Reaction not confirmed. Try the same selection again.");
			} finally {
				be.current = !1, we() && P(!1);
			}
		}
	}
	async function Pe(t) {
		if (t.preventDefault(), t.stopPropagation(), r && o() && !ve.current && !ye.current && !L && ke) {
			ve.current = !0, M(!0), O(""), xe.current ||= crypto.randomUUID();
			try {
				let t = b.filter((e) => e.kind !== "team").map((e) => e.id), r = b.filter((e) => e.kind === "team").map((e) => e.id), i;
				if (Ee && (R || oe.length || r.length) ? (_e.current = oe.length > 0, i = await n.richReply(e, xe.current, w, R ? B : null, oe, t, r, (e, t) => {
					we() && le({
						done: e,
						total: t
					});
				})) : i = await n.reply(e, xe.current, w, t), !we()) return;
				v && !v.hasMore ? y({
					...v,
					replies: [...v.replies.filter((e) => e.id !== i.reply.id), i.reply],
					social: i.social
				}) : y(null), s(i.social, "reply"), T(""), x([]), se([]), te(null), z(!1), le(void 0), fe(null), xe.current = null, _e.current = !1, I(!1), O("Reply posted.");
			} catch {
				we() && (I(!0), O("Reply not confirmed. Retry the same reply; your draft is retained."));
			} finally {
				ve.current = !1, we() && M(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-social",
		children: [
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-social-bar",
				children: [
					r && /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsxs)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": t.myReaction === "like" ? "Remove like" : "Like update",
						"aria-pressed": t.myReaction === "like",
						disabled: N,
						onClick: () => void Ne(t.myReaction === "like" ? null : "like"),
						children: [
							/* @__PURE__ */ (0, W.jsx)(Dt, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Like",
							t.reactions.like ? " " + t.reactions.like : ""
						]
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-label": "Choose reaction",
						"aria-expanded": g,
						disabled: N,
						onClick: () => _((e) => !e),
						children: /* @__PURE__ */ (0, W.jsx)(Te, {
							size: 18,
							"aria-hidden": "true"
						})
					})] }),
					/* @__PURE__ */ (0, W.jsxs)("button", {
						className: "bu-secondary bu-social-action",
						type: "button",
						"aria-expanded": m,
						"aria-label": m ? "Hide replies" : "Show replies",
						disabled: L,
						onClick: () => {
							m && B && (ge.current = B.document), h(!m), !m && !v && Me();
						},
						children: [
							/* @__PURE__ */ (0, W.jsx)($e, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Reply",
							t.replyCount > 0 && /* @__PURE__ */ (0, W.jsx)("span", {
								className: "bu-reply-count",
								children: t.replyCount
							})
						]
					}),
					/* @__PURE__ */ (0, W.jsxs)("span", {
						className: "bu-seen",
						title: t.seenByMe ? "You have seen this update" : "Read receipts from signed viewers",
						children: [
							/* @__PURE__ */ (0, W.jsx)(Ce, {
								size: 16,
								"aria-hidden": "true"
							}),
							" Seen by ",
							t.seenCount
						]
					})
				]
			}),
			g && r && /* @__PURE__ */ (0, W.jsx)("div", {
				className: "bu-reaction-picker",
				role: "group",
				"aria-label": "Choose an update reaction",
				children: ir.map(({ key: e, label: n, icon: r }) => /* @__PURE__ */ (0, W.jsxs)("button", {
					className: "bu-secondary bu-social-action",
					type: "button",
					"aria-pressed": t.myReaction === e,
					disabled: N,
					onClick: () => void Ne(t.myReaction === e ? null : e),
					children: [/* @__PURE__ */ (0, W.jsx)(r, {
						size: 18,
						"aria-hidden": "true"
					}), n]
				}, e))
			}),
			ir.some((e) => t.reactions[e.key]) && /* @__PURE__ */ (0, W.jsx)("div", {
				className: "bu-reaction-summary",
				"aria-label": "Update reactions",
				children: ir.filter((e) => t.reactions[e.key]).map(({ key: e, label: n, icon: r }) => /* @__PURE__ */ (0, W.jsxs)("span", {
					title: n,
					children: [/* @__PURE__ */ (0, W.jsx)(r, {
						size: 14,
						"aria-hidden": "true"
					}), t.reactions[e]]
				}, e))
			}),
			m && /* @__PURE__ */ (0, W.jsxs)("section", {
				"aria-label": "Update replies",
				className: "bu-thread",
				children: [
					c && !v?.replies.some((e) => e.id === c.id) && /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-mention-focus",
						children: [/* @__PURE__ */ (0, W.jsx)("strong", { children: "Mentioned reply" }), /* @__PURE__ */ (0, W.jsx)(or, {
							row: c,
							download: u,
							preview: n.previewAttachment,
							current: o
						})]
					}),
					k && !v && /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						children: "Loading replies…"
					}),
					v && /* @__PURE__ */ (0, W.jsx)("ol", {
						className: "bu-reply-list",
						children: v.replies.map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [/* @__PURE__ */ (0, W.jsxs)("div", { children: [
							/* @__PURE__ */ (0, W.jsx)("span", {
								className: "bu-reply-avatar",
								"aria-hidden": "true",
								children: (i[e.authorId] || (e.authorId === a ? "You" : "Board member")).split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
							}),
							/* @__PURE__ */ (0, W.jsx)("strong", { children: i[e.authorId] || (e.authorId === a ? "You" : "Board member") }),
							/* @__PURE__ */ (0, W.jsx)("time", {
								dateTime: e.createdAt,
								children: ar.format(new Date(e.createdAt))
							})
						] }), /* @__PURE__ */ (0, W.jsx)(or, {
							row: e,
							download: u,
							preview: n.previewAttachment,
							current: o
						})] }, e.id))
					}),
					v && !v.replies.length && /* @__PURE__ */ (0, W.jsx)("p", {
						className: "bu-view-only",
						children: "No replies yet."
					}),
					v?.hasMore && /* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: k || j,
						onClick: () => void Me(!0),
						children: "Load more replies"
					}),
					!v && !k && /* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => void Me(),
						children: "Load replies"
					}),
					r && /* @__PURE__ */ (0, W.jsxs)("form", {
						className: "bu-reply-composer",
						onSubmit: Pe,
						onPaste: (e) => {
							let t = Array.from(e.clipboardData.files);
							!e.defaultPrevented && !R && Ee && t.length && (e.preventDefault(), Ae(t));
						},
						children: [
							R ? /* @__PURE__ */ (0, W.jsx)("div", {
								ref: U,
								className: "bu-reply-rich-host"
							}) : /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsx)("label", {
								className: "bu-sr",
								htmlFor: "bu-reply-" + e,
								children: "Write a reply"
							}), /* @__PURE__ */ (0, W.jsx)("textarea", {
								id: "bu-reply-" + e,
								placeholder: "Write a reply…",
								value: w,
								readOnly: De,
								maxLength: 1e4,
								onChange: (e) => {
									let t = e.target.value;
									n.mentionDirectory && /(^|\s)@$/.test(t) && !w.endsWith("@") ? (T(t.slice(0, -1)), C((e) => e + 1)) : T(t);
								}
							})] }),
							Ee && !R && /* @__PURE__ */ (0, W.jsxs)("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ (0, W.jsxs)("button", {
										className: "bu-secondary",
										type: "button",
										disabled: De,
										onClick: je,
										children: [/* @__PURE__ */ (0, W.jsx)(jt, { size: 16 }), " Format reply"]
									}),
									/* @__PURE__ */ (0, W.jsxs)("button", {
										className: "bu-secondary",
										type: "button",
										"aria-expanded": V,
										disabled: De,
										onClick: () => H((e) => !e),
										children: [/* @__PURE__ */ (0, W.jsx)(Te, { size: 16 }), " Emoji"]
									}),
									V && /* @__PURE__ */ (0, W.jsx)("div", {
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
										].map((e) => /* @__PURE__ */ (0, W.jsx)("button", {
											className: "bu-secondary",
											type: "button",
											disabled: De,
											onClick: () => {
												T((t) => t + e), H(!1);
											},
											children: e
										}, e))
									})
								]
							}),
							de && /* @__PURE__ */ (0, W.jsxs)("div", {
								className: "bu-reply-tools",
								children: [
									/* @__PURE__ */ (0, W.jsx)("input", {
										"aria-label": "Reply link URL",
										value: pe,
										onChange: (e) => me(e.target.value),
										disabled: De
									}),
									/* @__PURE__ */ (0, W.jsx)("button", {
										className: "bu-secondary",
										type: "button",
										disabled: De,
										onClick: () => {
											de(pe) ? fe(null) : O("Enter a valid link.");
										},
										children: "Add link"
									}),
									/* @__PURE__ */ (0, W.jsx)("button", {
										className: "bu-secondary",
										type: "button",
										onClick: () => fe(null),
										children: "Cancel link"
									})
								]
							}),
							Ee && /* @__PURE__ */ (0, W.jsx)(xn, {
								files: oe,
								busy: De,
								progress: ce,
								onChoose: Ae,
								onRemove: (e) => {
									un(B?.document).includes(e) ? O("Remove the inline image in the editor before removing the file.") : se((t) => t.filter((t) => t.id !== e));
								}
							}),
							ne && /* @__PURE__ */ (0, W.jsx)("p", {
								role: "status",
								children: ne
							}),
							n.mentionDirectory && /* @__PURE__ */ (0, W.jsx)(rr, {
								people: b,
								onChange: x,
								find: Ee && n.teamDirectory ? n.teamDirectory : n.mentionDirectory,
								disabled: De,
								trigger: S
							}),
							v?.scheduledRepliesEnabled && d && f && p && /* @__PURE__ */ (0, W.jsx)(er, {
								kind: "reply",
								callbacks: d,
								disabled: j || F || k || !ke && !L,
								onLock: ee,
								build: (t, n) => {
									if (!ke) throw Error("Enter a valid reply or attach a file.");
									return {
										id: t,
										dueAt: n,
										boardId: f,
										itemId: p,
										kind: "reply",
										targetUpdateId: e,
										body: R && B ? B.plainText : w.trim() || "Attached files (" + oe.length + ")",
										richContent: R && B ? {
											version: 1,
											document: B.document
										} : null,
										recipients: b.filter((e) => e.kind !== "team").map((e) => e.id),
										teamIds: b.filter((e) => e.kind === "team").map((e) => e.id),
										selectedFiles: [...oe]
									};
								},
								onReceipt: () => {
									_e.current && xe.current && n.cleanupAttachments?.(xe.current).catch(() => {}), T(""), x([]), se([]), ue.current = [], te(null), z(!1), re(""), le(void 0), fe(null), xe.current = null, _e.current = !1, I(!1), O("");
								}
							}),
							/* @__PURE__ */ (0, W.jsxs)("button", {
								className: "bu-primary",
								type: "submit",
								disabled: j || L || k || !ke,
								children: [/* @__PURE__ */ (0, W.jsx)(yt, {
									size: 15,
									"aria-hidden": "true"
								}), j ? "Posting…" : F ? "Retry same reply" : "Reply"]
							})
						]
					})
				]
			}),
			E && /* @__PURE__ */ (0, W.jsx)("p", {
				className: "bu-feedback",
				role: "status",
				children: E
			})
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdateManagement.tsx
function cr({ entry: e, callbacks: t, current: n, canEdit: r, locked: i, loadRichEditor: a, resolveImage: o, onReceipt: s, children: c }) {
	let l = e.management, [u, d] = (0, D.useState)(!1), [f, p] = (0, D.useState)(null), [m, h] = (0, D.useState)(e.body), [g, _] = (0, D.useState)(null), [v, y] = (0, D.useState)(!1), [b, x] = (0, D.useState)(""), [S, C] = (0, D.useState)(!1), [w, T] = (0, D.useState)(""), [E, O] = (0, D.useState)(""), [k, A] = (0, D.useState)(null), [j, M] = (0, D.useState)(""), N = (0, D.useRef)(null), P = (0, D.useRef)(null), F = (0, D.useRef)(null), I = (0, D.useRef)(null), L = (0, D.useRef)(!1), ee = (0, D.useRef)(!0), R = (0, D.useRef)(e), z = () => ee.current && n();
	(0, D.useEffect)(() => (ee.current = !0, () => {
		ee.current = !1;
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
			e && z() && I.current && (F.current = t.mountBoardUpdateRichEditor(I.current, {
				initialDocument: R.current.richContent.document,
				disabled: L.current,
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
		R.current = e, h(e.body), x(""), A(null), _(e.richContent ? ln(e.richContent.document) : null), d(!1), p("edit"), T("");
	}
	function te() {
		L.current || (p(null), A(null), T(""), P.current?.focus());
	}
	async function ne(a, o = {}) {
		if (!(L.current || i || !n() || a !== "bookmark" && !r)) {
			L.current = !0, C(!0), d(!1), T("");
			try {
				let n = await t.manage(a === "edit" ? R.current : e, a, o);
				if (!z()) return;
				p(null), A(null), T(a === "edit" ? "Update saved." : a === "delete" ? "Update deleted." : a === "pin" ? o.desired ? "Update pinned." : "Update unpinned." : o.desired ? "Update bookmarked." : "Bookmark removed."), s(n, a);
			} catch (e) {
				z() && T(e?.code === "40001" ? "This update changed. Your draft is retained; reopen the item to review the latest version." : "Change not confirmed. Retry the same action; your draft is retained.");
			} finally {
				L.current = !1, z() && C(!1);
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
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		/* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-management",
			ref: N,
			onKeyDown: (e) => {
				e.key === "Escape" && (u || f) && !S && (e.stopPropagation(), e.preventDefault(), u ? (d(!1), P.current?.focus()) : te());
			},
			children: [
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-management-meta",
					children: [l.pinned && /* @__PURE__ */ (0, W.jsxs)("span", {
						title: "Pinned update",
						children: [/* @__PURE__ */ (0, W.jsx)(pt, {
							size: 15,
							"aria-hidden": "true"
						}), " Pinned"]
					}), l.bookmarked && /* @__PURE__ */ (0, W.jsx)("span", {
						title: "Bookmarked by you",
						children: /* @__PURE__ */ (0, W.jsx)(oe, {
							size: 15,
							"aria-hidden": "true"
						})
					})]
				}),
				/* @__PURE__ */ (0, W.jsx)("button", {
					ref: P,
					type: "button",
					className: "bu-icon bu-management-trigger",
					"aria-label": "Update actions",
					"aria-expanded": u,
					disabled: S || i,
					onClick: () => d((e) => !e),
					children: /* @__PURE__ */ (0, W.jsx)(xe, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				u && /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-management-menu",
					role: "group",
					"aria-label": "Update actions",
					children: [
						l.canEdit && r && /* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							onClick: B,
							children: [/* @__PURE__ */ (0, W.jsx)(lt, {
								size: 16,
								"aria-hidden": "true"
							}), " Edit update"]
						}),
						l.canPin && r && /* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							onClick: () => void ne("pin", { desired: !l.pinned }),
							children: [l.pinned ? /* @__PURE__ */ (0, W.jsx)(dt, {
								size: 16,
								"aria-hidden": "true"
							}) : /* @__PURE__ */ (0, W.jsx)(pt, {
								size: 16,
								"aria-hidden": "true"
							}), l.pinned ? "Unpin update" : "Pin update"]
						}),
						/* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							onClick: () => void ne("bookmark", { desired: !l.bookmarked }),
							children: [/* @__PURE__ */ (0, W.jsx)(oe, {
								size: 16,
								"aria-hidden": "true"
							}), l.bookmarked ? "Remove bookmark" : "Bookmark update"]
						}),
						/* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							onClick: () => void re(),
							children: [/* @__PURE__ */ (0, W.jsx)(Ye, {
								size: 16,
								"aria-hidden": "true"
							}), " Copy update link"]
						}),
						l.canDelete && r && /* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							className: "bu-management-danger",
							onClick: () => {
								d(!1), T(""), p("delete");
							},
							children: [/* @__PURE__ */ (0, W.jsx)(kt, {
								size: 16,
								"aria-hidden": "true"
							}), " Delete update"]
						})
					]
				})
			]
		}),
		f === "edit" ? /* @__PURE__ */ (0, W.jsxs)("form", {
			className: "bu-edit-form",
			"aria-label": "Edit update",
			onSubmit: (e) => {
				e.preventDefault(), e.stopPropagation(), ae && ne("edit", {
					body: ie,
					draft: R.current.richContent ? g : null
				});
			},
			children: [
				R.current.richContent ? /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
					v && /* @__PURE__ */ (0, W.jsx)("p", {
						role: "status",
						children: "Loading formatting editor…"
					}),
					/* @__PURE__ */ (0, W.jsx)("div", { ref: I }),
					b && /* @__PURE__ */ (0, W.jsx)("p", {
						role: "alert",
						children: b
					}),
					k && /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-rich-link",
						children: [
							/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Link address ", /* @__PURE__ */ (0, W.jsx)("input", {
								type: "url",
								value: j,
								onChange: (e) => M(e.target.value)
							})] }),
							/* @__PURE__ */ (0, W.jsx)("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => {
									k(j.trim()) ? A(null) : T("Enter a valid link.");
								},
								children: "Apply link"
							}),
							/* @__PURE__ */ (0, W.jsx)("button", {
								type: "button",
								className: "bu-secondary",
								onClick: () => A(null),
								children: "Cancel link"
							})
						]
					})
				] }) : /* @__PURE__ */ (0, W.jsx)("textarea", {
					"aria-label": "Edit update text",
					value: m,
					onChange: (e) => h(e.target.value),
					readOnly: S || i,
					maxLength: 1e4,
					autoFocus: !0
				}),
				/* @__PURE__ */ (0, W.jsx)("p", {
					className: "bu-view-only",
					children: "Existing mentions, attachments and replies are preserved."
				}),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: S,
						onClick: te,
						children: "Cancel"
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						type: "submit",
						className: "bu-primary",
						disabled: !ae || S || i || !r,
						children: S ? "Saving…" : "Save update"
					})]
				})
			]
		}) : c,
		f === "delete" && /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-delete-confirm",
			role: "group",
			"aria-label": "Confirm delete update",
			children: [
				/* @__PURE__ */ (0, W.jsx)("strong", { children: "Delete this update and its replies?" }),
				/* @__PURE__ */ (0, W.jsx)("p", { children: "Attached files remain on the Board item. This removes the discussion from Updates." }),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-management-footer",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: S,
						onClick: te,
						children: "Cancel"
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary bu-management-danger",
						disabled: S || i || !r,
						onClick: () => void ne("delete"),
						children: S ? "Deleting…" : "Delete permanently"
					})]
				})
			]
		}),
		E && /* @__PURE__ */ (0, W.jsx)("input", {
			className: "bu-copy-link",
			"aria-label": "Update link",
			readOnly: !0,
			value: E,
			onFocus: (e) => e.target.select()
		}),
		w && /* @__PURE__ */ (0, W.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: w
		})
	] });
}
// node_modules/fflate/esm/browser.js
var lr = Uint8Array, ur = Uint16Array, dr = Int32Array, fr = new lr([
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
]), pr = new lr([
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
]), mr = new lr([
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
]), hr = function(e, t) {
	for (var n = new ur(31), r = 0; r < 31; ++r) n[r] = t += 1 << e[r - 1];
	for (var i = new dr(n[30]), r = 1; r < 30; ++r) for (var a = n[r]; a < n[r + 1]; ++a) i[a] = a - n[r] << 5 | r;
	return {
		b: n,
		r: i
	};
}, gr = hr(fr, 2), _r = gr.b, vr = gr.r;
_r[28] = 258, vr[258] = 28;
var yr = hr(pr, 0);
yr.b;
for (var br = yr.r, xr = new ur(32768), Sr = 0; Sr < 32768; ++Sr) {
	var Cr = (Sr & 43690) >> 1 | (Sr & 21845) << 1;
	Cr = (Cr & 52428) >> 2 | (Cr & 13107) << 2, Cr = (Cr & 61680) >> 4 | (Cr & 3855) << 4, xr[Sr] = ((Cr & 65280) >> 8 | (Cr & 255) << 8) >> 1;
}
for (var wr = (function(e, t, n) {
	for (var r = e.length, i = 0, a = new ur(t); i < r; ++i) e[i] && ++a[e[i] - 1];
	var o = new ur(t);
	for (i = 1; i < t; ++i) o[i] = o[i - 1] + a[i - 1] << 1;
	var s;
	if (n) {
		s = new ur(1 << t);
		var c = 15 - t;
		for (i = 0; i < r; ++i) if (e[i]) for (var l = i << 4 | e[i], u = t - e[i], d = o[e[i] - 1]++ << u, f = d | (1 << u) - 1; d <= f; ++d) s[xr[d] >> c] = l;
	} else for (s = new ur(r), i = 0; i < r; ++i) e[i] && (s[i] = xr[o[e[i] - 1]++] >> 15 - e[i]);
	return s;
}), Tr = new lr(288), Sr = 0; Sr < 144; ++Sr) Tr[Sr] = 8;
for (var Sr = 144; Sr < 256; ++Sr) Tr[Sr] = 9;
for (var Sr = 256; Sr < 280; ++Sr) Tr[Sr] = 7;
for (var Sr = 280; Sr < 288; ++Sr) Tr[Sr] = 8;
for (var Er = new lr(32), Sr = 0; Sr < 32; ++Sr) Er[Sr] = 5;
var Dr = /*#__PURE__*/ wr(Tr, 9, 0), Or = /*#__PURE__*/ wr(Er, 5, 0), kr = function(e) {
	return (e + 7) / 8 | 0;
}, Ar = function(e, t, n) {
	return (t == null || t < 0) && (t = 0), (n == null || n > e.length) && (n = e.length), new lr(e.subarray(t, n));
}, jr = [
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
], Mr = function(e, t, n) {
	var r = Error(t || jr[e]);
	if (r.code = e, Error.captureStackTrace && Error.captureStackTrace(r, Mr), !n) throw r;
	return r;
}, Nr = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8;
}, Pr = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8, e[r + 2] |= n >> 16;
}, Fr = function(e, t) {
	for (var n = [], r = 0; r < e.length; ++r) e[r] && n.push({
		s: r,
		f: e[r]
	});
	var i = n.length, a = n.slice();
	if (!i) return {
		t: Hr,
		l: 0
	};
	if (i == 1) {
		var o = new lr(n[0].s + 1);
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
	var p = new ur(f + 1), m = Ir(n[u - 1], p, 0);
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
		t: new lr(p),
		l: m
	};
}, Ir = function(e, t, n) {
	return e.s == -1 ? Math.max(Ir(e.l, t, n + 1), Ir(e.r, t, n + 1)) : t[e.s] = n;
}, Lr = function(e) {
	for (var t = e.length; t && !e[--t];);
	for (var n = new ur(++t), r = 0, i = e[0], a = 1, o = function(e) {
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
}, Rr = function(e, t) {
	for (var n = 0, r = 0; r < t.length; ++r) n += e[r] * t[r];
	return n;
}, zr = function(e, t, n) {
	var r = n.length, i = kr(t + 2);
	e[i] = r & 255, e[i + 1] = r >> 8, e[i + 2] = e[i] ^ 255, e[i + 3] = e[i + 1] ^ 255;
	for (var a = 0; a < r; ++a) e[i + a + 4] = n[a];
	return (i + 4 + r) * 8;
}, Br = function(e, t, n, r, i, a, o, s, c, l, u) {
	Nr(t, u++, n), ++i[256];
	for (var d = Fr(i, 15), f = d.t, p = d.l, m = Fr(a, 15), h = m.t, g = m.l, _ = Lr(f), v = _.c, y = _.n, b = Lr(h), x = b.c, S = b.n, C = new ur(19), w = 0; w < v.length; ++w) ++C[v[w] & 31];
	for (var w = 0; w < x.length; ++w) ++C[x[w] & 31];
	for (var T = Fr(C, 7), E = T.t, D = T.l, O = 19; O > 4 && !E[mr[O - 1]]; --O);
	var k = l + 5 << 3, A = Rr(i, Tr) + Rr(a, Er) + o, j = Rr(i, f) + Rr(a, h) + o + 14 + 3 * O + Rr(C, E) + 2 * C[16] + 3 * C[17] + 7 * C[18];
	if (c >= 0 && k <= A && k <= j) return zr(t, u, e.subarray(c, c + l));
	var M, N, P, F;
	if (Nr(t, u, 1 + (j < A)), u += 2, j < A) {
		M = wr(f, p, 0), N = f, P = wr(h, g, 0), F = h;
		var I = wr(E, D, 0);
		Nr(t, u, y - 257), Nr(t, u + 5, S - 1), Nr(t, u + 10, O - 4), u += 14;
		for (var w = 0; w < O; ++w) Nr(t, u + 3 * w, E[mr[w]]);
		u += 3 * O;
		for (var L = [v, x], ee = 0; ee < 2; ++ee) for (var R = L[ee], w = 0; w < R.length; ++w) {
			var z = R[w] & 31;
			Nr(t, u, I[z]), u += E[z], z > 15 && (Nr(t, u, R[w] >> 5 & 127), u += R[w] >> 12);
		}
	} else M = Dr, N = Tr, P = Or, F = Er;
	for (var w = 0; w < s; ++w) {
		var B = r[w];
		if (B > 255) {
			var z = B >> 18 & 31;
			Pr(t, u, M[z + 257]), u += N[z + 257], z > 7 && (Nr(t, u, B >> 23 & 31), u += fr[z]);
			var te = B & 31;
			Pr(t, u, P[te]), u += F[te], te > 3 && (Pr(t, u, B >> 5 & 8191), u += pr[te]);
		} else Pr(t, u, M[B]), u += N[B];
	}
	return Pr(t, u, M[256]), u + N[256];
}, Vr = /*#__PURE__*/ new dr([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]), Hr = /*#__PURE__*/ new lr(0), Ur = function(e, t, n, r, i, a) {
	var o = a.z || e.length, s = new lr(r + o + 5 * (1 + Math.ceil(o / 7e3)) + i), c = s.subarray(r, s.length - i), l = a.l, u = (a.r || 0) & 7;
	if (t) {
		u && (c[0] = a.r >> 3);
		for (var d = Vr[t - 1], f = d >> 13, p = d & 8191, m = (1 << n) - 1, h = a.p || new ur(32768), g = a.h || new ur(m + 1), _ = Math.ceil(n / 3), v = 2 * _, y = function(t) {
			return (e[t] ^ e[t + 1] << _ ^ e[t + 2] << v) & m;
		}, b = new dr(25e3), x = new ur(288), S = new ur(32), C = 0, w = 0, T = a.i || 0, E = 0, D = a.w || 0, O = 0; T + 2 < o; ++T) {
			var k = y(T), A = T & 32767, j = g[k];
			if (h[A] = j, g[k] = A, D <= T) {
				var M = o - T;
				if ((C > 7e3 || E > 24576) && (M > 423 || !l)) {
					u = Br(e, c, 0, b, x, S, w, E, O, T - O, u), E = C = w = 0, O = T;
					for (var N = 0; N < 286; ++N) x[N] = 0;
					for (var N = 0; N < 30; ++N) S[N] = 0;
				}
				var P = 2, F = 0, I = p, L = A - j & 32767;
				if (M > 2 && k == y(T - L)) for (var ee = Math.min(f, M) - 1, R = Math.min(32767, T), z = Math.min(258, M); L <= R && --I && A != j;) {
					if (e[T + P] == e[T + P - L]) {
						for (var B = 0; B < z && e[T + B] == e[T + B - L]; ++B);
						if (B > P) {
							if (P = B, F = L, B > ee) break;
							for (var te = Math.min(L, B - 2), ne = 0, N = 0; N < te; ++N) {
								var re = T - L + N & 32767, ie = re - h[re] & 32767;
								ie > ne && (ne = ie, j = re);
							}
						}
					}
					A = j, j = h[A], L += A - j & 32767;
				}
				if (F) {
					b[E++] = 268435456 | vr[P] << 18 | br[F];
					var ae = vr[P] & 31, oe = br[F] & 31;
					w += fr[ae] + pr[oe], ++x[257 + ae], ++S[oe], D = T + P, ++C;
				} else b[E++] = e[T], ++x[e[T]];
			}
		}
		for (T = Math.max(T, D); T < o; ++T) b[E++] = e[T], ++x[e[T]];
		u = Br(e, c, l, b, x, S, w, E, O, T - O, u), l || (a.r = u & 7 | c[u / 8 | 0] << 3, u -= 7, a.h = g, a.p = h, a.i = T, a.w = D);
	} else {
		for (var T = a.w || 0; T < o + l; T += 65535) {
			var se = T + 65535;
			se >= o && (c[u / 8 | 0] = l, se = o), u = zr(c, u + 1, e.subarray(T, se));
		}
		a.i = o;
	}
	return Ar(s, 0, r + kr(u) + i);
}, Wr = /*#__PURE__*/ (function() {
	for (var e = /* @__PURE__ */ new Int32Array(256), t = 0; t < 256; ++t) {
		for (var n = t, r = 9; --r;) n = (n & 1 && -306674912) ^ n >>> 1;
		e[t] = n;
	}
	return e;
})(), Gr = function() {
	var e = -1;
	return {
		p: function(t) {
			for (var n = e, r = 0; r < t.length; ++r) n = Wr[n & 255 ^ t[r]] ^ n >>> 8;
			e = n;
		},
		d: function() {
			return ~e;
		}
	};
}, Kr = function(e, t, n, r, i) {
	if (!i && (i = { l: 1 }, t.dictionary)) {
		var a = t.dictionary.subarray(-32768), o = new lr(a.length + e.length);
		o.set(a), o.set(e, a.length), e = o, i.w = a.length;
	}
	return Ur(e, t.level == null ? 6 : t.level, t.mem == null ? i.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(e.length))) * 1.5) : 20 : 12 + t.mem, n, r, i);
}, qr = function(e, t) {
	var n = {};
	for (var r in e) n[r] = e[r];
	for (var r in t) n[r] = t[r];
	return n;
}, Jr = function(e, t, n) {
	for (; n; ++t) e[t] = n, n >>>= 8;
};
function Yr(e, t) {
	return Kr(e, t || {}, 0, 0);
}
var Xr = function(e, t, n, r) {
	for (var i in e) {
		var a = e[i], o = t + i, s = r;
		Array.isArray(a) && (s = qr(r, a[1]), a = a[0]), ArrayBuffer.isView(a) ? n[o] = [a, s] : (n[o += "/"] = [new lr(0), s], Xr(a, o, n, r));
	}
}, Zr = typeof TextEncoder < "u" && /*#__PURE__*/ new TextEncoder(), Qr = typeof TextDecoder < "u" && /*#__PURE__*/ new TextDecoder();
try {
	Qr.decode(Hr, { stream: !0 });
} catch {}
function $r(e, t) {
	if (t) {
		for (var n = new lr(e.length), r = 0; r < e.length; ++r) n[r] = e.charCodeAt(r);
		return n;
	}
	if (Zr) return Zr.encode(e);
	for (var i = e.length, a = new lr(e.length + (e.length >> 1)), o = 0, s = function(e) {
		a[o++] = e;
	}, r = 0; r < i; ++r) {
		if (o + 5 > a.length) {
			var c = new lr(o + 8 + (i - r << 1));
			c.set(a), a = c;
		}
		var l = e.charCodeAt(r);
		l < 128 || t ? s(l) : l < 2048 ? (s(192 | l >> 6), s(128 | l & 63)) : l > 55295 && l < 57344 ? (l = 65536 + (l & 1047552) | e.charCodeAt(++r) & 1023, s(240 | l >> 18), s(128 | l >> 12 & 63), s(128 | l >> 6 & 63), s(128 | l & 63)) : (s(224 | l >> 12), s(128 | l >> 6 & 63), s(128 | l & 63));
	}
	return Ar(a, 0, o);
}
var ei = function(e) {
	var t = 0;
	if (e) for (var n in e) {
		var r = e[n].length;
		r > 65535 && Mr(9), t += r + 4;
	}
	return t;
}, ti = function(e, t, n, r, i, a, o, s) {
	var c = r.length, l = n.extra, u = s && s.length, d = ei(l);
	Jr(e, t, o == null ? 67324752 : 33639248), t += 4, o != null && (e[t++] = 20, e[t++] = n.os), e[t] = 20, t += 2, e[t++] = n.flag << 1 | (a < 0 && 8), e[t++] = i && 8, e[t++] = n.compression & 255, e[t++] = n.compression >> 8;
	var f = new Date(n.mtime == null ? Date.now() : n.mtime), p = f.getFullYear() - 1980;
	if ((p < 0 || p > 119) && Mr(10), Jr(e, t, p << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5 | f.getSeconds() >> 1), t += 4, a != -1 && (Jr(e, t, n.crc), Jr(e, t + 4, a < 0 ? -a - 2 : a), Jr(e, t + 8, n.size)), Jr(e, t + 12, c), Jr(e, t + 14, d), t += 16, o != null && (Jr(e, t, u), Jr(e, t + 6, n.attrs), Jr(e, t + 10, o), t += 14), e.set(r, t), t += c, d) for (var m in l) {
		var h = l[m], g = h.length;
		Jr(e, t, +m), Jr(e, t + 2, g), e.set(h, t + 4), t += 4 + g;
	}
	return u && (e.set(s, t), t += u), t;
}, ni = function(e, t, n, r, i) {
	Jr(e, t, 101010256), Jr(e, t + 8, n), Jr(e, t + 10, n), Jr(e, t + 12, r), Jr(e, t + 16, i);
};
function ri(e, t) {
	t ||= {};
	var n = {}, r = [];
	Xr(e, "", n, t);
	var i = 0, a = 0;
	for (var o in n) {
		var s = n[o], c = s[0], l = s[1], u = l.level == 0 ? 0 : 8, d = $r(o), f = d.length, p = l.comment, m = p && $r(p), h = m && m.length, g = ei(l.extra);
		f > 65535 && Mr(11);
		var _ = u ? Yr(c, l) : c, v = _.length, y = Gr();
		y.p(c), r.push(qr(l, {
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
	for (var b = new lr(a + 22), x = i, S = a - i, C = 0; C < r.length; ++C) {
		var d = r[C];
		ti(b, d.o, d, d.f, d.u, d.c.length);
		var w = 30 + d.f.length + ei(d.extra);
		b.set(d.c, d.o + w), ti(b, i, d, d.f, d.u, d.c.length, d.o, d.m), i += 16 + w + (d.m ? d.m.length : 0);
	}
	return ni(b, i, r.length, S, x), b;
}
function ii(e) {
	return e.replace(/[\\/\u0000-\u001f\u007f:]/g, "_").replace(/^\.+/, "").trim() || "attachment";
}
async function ai(e) {
	if (!e.length || e.reduce((e, t) => e + t.blob.size, 0) > 104857600) throw Error("Select a smaller batch (up to 100 MB at a time).");
	let t = Object.create(null), n = /* @__PURE__ */ new Set();
	for (let r of e) {
		let e = ii(r.fileName), i = e, a = 2;
		for (; n.has(i.toLocaleLowerCase());) i = a++ + "-" + e;
		n.add(i.toLocaleLowerCase()), t[i] = new Uint8Array(await r.blob.arrayBuffer());
	}
	return ri(t, { level: 0 });
}
function oi(e, t) {
	let n = URL.createObjectURL(e), r = document.createElement("a");
	r.href = n, r.download = ii(t), r.rel = "noopener";
	try {
		document.body.append(r), r.click();
	} finally {
		r.remove(), setTimeout(() => URL.revokeObjectURL(n), 3e4);
	}
}
// frontend/board/collaboration/ui/BoardItemFiles.tsx
var si = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), ci = (e) => e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : (e / 1048576).toFixed(1) + " MB", li = /* @__PURE__ */ new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp"
]), ui = (e) => e.mimeType === "text/plain" && e.sizeBytes <= 1048576, di = (e) => li.has(e.mimeType) || e.mimeType === "application/pdf" || ui(e), fi = (e, t) => e.toLocaleLowerCase().includes(t.trim().toLocaleLowerCase());
function pi({ files: e, query: t, canAttach: n, current: r, read: i, upload: a, refresh: o, openUpdate: s }) {
	let [c, l] = (0, D.useState)("grid"), [u, d] = (0, D.useState)(() => /* @__PURE__ */ new Set()), [f, p] = (0, D.useState)(""), [m, h] = (0, D.useState)(""), [g, _] = (0, D.useState)([]), [v, y] = (0, D.useState)(), [b, x] = (0, D.useState)(!1), [S, C] = (0, D.useState)(!1), [w, T] = (0, D.useState)(null), E = (0, D.useRef)(!0), O = (0, D.useRef)(!1), k = (0, D.useRef)(null), A = (0, D.useRef)(!1), j = (0, D.useRef)(null), M = (0, D.useRef)(a);
	M.current = a;
	let N = (0, D.useRef)(g);
	N.current = g, (0, D.useEffect)(() => (E.current = !0, () => {
		E.current = !1, j.current && URL.revokeObjectURL(j.current), k.current && A.current && !O.current && M.current?.cleanup(k.current).catch(() => {});
	}), []);
	let P = () => E.current && r(), I = e.filter((e) => fi(e.fileName, t) || fi(e.authorName, t)), L = I.filter((e) => u.has(e.id)), ee = I.length > 0, R = ee && I.every((e) => u.has(e.id)), z = L.length ? L : I, B = z.reduce((e, t) => e + t.sizeBytes, 0);
	function te(e) {
		d((t) => {
			let n = new Set(t);
			return n.has(e) ? n.delete(e) : n.add(e), n;
		});
	}
	function ne() {
		d((e) => {
			let t = new Set(e);
			for (let e of I) R ? t.delete(e.id) : t.add(e.id);
			return t;
		});
	}
	function re() {
		j.current && URL.revokeObjectURL(j.current), j.current = null, T(null);
	}
	function ie(e) {
		if (!(!n || !a || O.current || b || A.current)) try {
			let t = a.select(e), n = [...N.current, ...t];
			if (n.length > 20) throw Error("Choose up to 20 files per upload.");
			N.current = n, _(n), h(""), k.current ||= crypto.randomUUID();
		} catch (e) {
			h(e instanceof Error ? e.message : "Files could not be selected.");
		}
	}
	async function ae() {
		if (!(O.current || !a || b)) {
			O.current = !0, p("cleanup"), h("");
			try {
				A.current && k.current && await a.cleanup(k.current), P() && (N.current = [], _([]), y(void 0), C(!1), k.current = null, A.current = !1);
			} catch {
				P() && h("Pending files could not be removed. Retry cleanup.");
			} finally {
				O.current = !1, P() && p("");
			}
		}
	}
	async function oe() {
		if (O.current || !P() || !n || !a || !k.current || !N.current.length) return;
		let e = k.current;
		O.current = !0, A.current = !0, p("upload"), h(""), y({
			done: 0,
			total: N.current.length
		});
		try {
			await a.upload(e, [...N.current], (e, t) => {
				P() && y({
					done: e,
					total: t
				});
			}), k.current = null, A.current = !1, P() && (N.current = [], _([]), y(void 0), x(!1), C(!1), h("Files uploaded and verified."), o());
		} catch (e) {
			if (P()) {
				let t = e?.attachmentStage === !0;
				C(t), x(!t), h(t ? "File staging was not confirmed. Retry the selected files or remove pending files." : "Registration was not confirmed. Retry the same upload; duplicate files will not be created.");
			}
		} finally {
			O.current = !1, P() && p("");
		}
	}
	async function se(e, t) {
		if (!O.current && P() && e.length) {
			O.current = !0, p(t), h("");
			try {
				let n = await i(e);
				if (!P()) return;
				if (n.length !== e.length || n.some((t, n) => t.fileName !== e[n].fileName || t.blob.size !== e[n].sizeBytes)) throw Error("File receipt differs.");
				if (t === "archive") {
					let e = await ai(n);
					P() && oi(new Blob([new Uint8Array(e)], { type: "application/zip" }), "board-item-files.zip");
				} else if (t === "download") oi(n[0].blob, n[0].fileName);
				else {
					let t = e[0], r = n[0].blob;
					if (re(), ui(t)) {
						let e = await r.text();
						P() && T({
							file: t,
							text: e
						});
					} else if (li.has(t.mimeType) || t.mimeType === "application/pdf") {
						if (t.mimeType === "application/pdf" && !new TextDecoder().decode(await r.slice(0, 5).arrayBuffer()).startsWith("%PDF-")) throw Error("Invalid PDF.");
						if (!P()) return;
						let e = URL.createObjectURL(new Blob([r], { type: t.mimeType }));
						j.current = e, T({
							file: t,
							url: e
						});
					} else throw Error("Preview unavailable.");
				}
			} catch {
				P() && h("The signed file could not be read or verified. Check access and retry.");
			} finally {
				O.current = !1, P() && p("");
			}
		}
	}
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		/* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-file-tools",
			children: [/* @__PURE__ */ (0, W.jsxs)("div", {
				role: "group",
				"aria-label": "File presentation",
				children: [/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "Grid view",
					"aria-pressed": c === "grid",
					onClick: () => l("grid"),
					children: [/* @__PURE__ */ (0, W.jsx)(Ne, { size: 17 }), /* @__PURE__ */ (0, W.jsx)("span", { children: "Grid" })]
				}), /* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-label": "List view",
					"aria-pressed": c === "list",
					onClick: () => l("list"),
					children: [/* @__PURE__ */ (0, W.jsx)(Ge, { size: 17 }), /* @__PURE__ */ (0, W.jsx)("span", { children: "List" })]
				})]
			}), /* @__PURE__ */ (0, W.jsxs)("button", {
				type: "button",
				className: "bu-secondary",
				disabled: !z.length || !!f || B > 104857600,
				onClick: () => void se(z, "archive"),
				children: [
					/* @__PURE__ */ (0, W.jsx)(F, { size: 17 }),
					" ",
					L.length ? `Download selected (${L.length})` : "Download all as ZIP"
				]
			})]
		}),
		B > 104857600 && /* @__PURE__ */ (0, W.jsx)("small", {
			className: "bu-file-message",
			children: "Select a smaller batch (up to 100 MB at a time)."
		}),
		n && a && /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-file-upload",
			onDragOver: (e) => e.preventDefault(),
			onDrop: (e) => {
				e.preventDefault(), e.dataTransfer.files.length && ie(Array.from(e.dataTransfer.files));
			},
			children: [
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-file-message",
					children: [/* @__PURE__ */ (0, W.jsx)(at, { size: 16 }), " Drag & drop or add files here"]
				}),
				/* @__PURE__ */ (0, W.jsx)(xn, {
					inputLabel: "Choose item files",
					buttonLabel: "Add file",
					files: g,
					busy: !!f || b || S,
					progress: v,
					onChoose: ie,
					onRemove: (e) => {
						if (!A.current && !O.current) {
							let t = N.current.filter((t) => t.id !== e);
							N.current = t, _(t), t.length || (k.current = null);
						}
					}
				}),
				!!g.length && /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-file-tools",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-primary",
						type: "button",
						disabled: !!f,
						onClick: () => void oe(),
						children: f === "upload" ? "Uploading…" : b || S ? "Retry same upload" : "Upload files"
					}), /* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !!f || b,
						onClick: () => void ae(),
						children: "Remove selected files"
					})]
				})
			]
		}),
		/* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-file-count",
			children: [/* @__PURE__ */ (0, W.jsxs)("label", { children: [/* @__PURE__ */ (0, W.jsx)("input", {
				type: "checkbox",
				checked: R,
				disabled: !ee || !!f,
				onChange: ne
			}), " Select all"] }), /* @__PURE__ */ (0, W.jsxs)("span", { children: [
				I.length,
				" of ",
				e.length,
				" files"
			] })]
		}),
		I.length ? /* @__PURE__ */ (0, W.jsx)("ul", {
			className: "bu-workspace-list bu-file-" + c,
			children: I.map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [
				/* @__PURE__ */ (0, W.jsx)("label", {
					className: "bu-file-check",
					children: /* @__PURE__ */ (0, W.jsx)("input", {
						type: "checkbox",
						checked: u.has(e.id),
						disabled: !!f,
						onChange: () => te(e.id),
						"aria-label": "Select " + e.fileName
					})
				}),
				/* @__PURE__ */ (0, W.jsx)("div", {
					className: "bu-file-type",
					children: li.has(e.mimeType) ? /* @__PURE__ */ (0, W.jsx)(Ue, {
						size: 30,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ (0, W.jsx)(ke, {
						size: 30,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-workspace-meta",
					children: [
						/* @__PURE__ */ (0, W.jsx)("strong", { children: e.fileName }),
						/* @__PURE__ */ (0, W.jsxs)("small", { children: [
							ci(e.sizeBytes),
							" · ",
							e.authorName
						] }),
						/* @__PURE__ */ (0, W.jsx)("small", { children: /* @__PURE__ */ (0, W.jsx)("time", {
							dateTime: e.createdAt,
							children: si.format(new Date(e.createdAt))
						}) })
					]
				}),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-file-actions",
					children: [
						di(e) && /* @__PURE__ */ (0, W.jsx)("button", {
							type: "button",
							className: "bu-icon",
							disabled: !!f,
							"aria-label": "Preview " + e.fileName,
							onClick: () => void se([e], "preview"),
							children: /* @__PURE__ */ (0, W.jsx)(Ce, { size: 18 })
						}),
						/* @__PURE__ */ (0, W.jsx)("button", {
							className: "bu-icon",
							type: "button",
							disabled: !!f,
							"aria-label": "Download " + e.fileName,
							onClick: () => void se([e], "download"),
							children: /* @__PURE__ */ (0, W.jsx)(ye, { size: 18 })
						}),
						e.updateId && s && /* @__PURE__ */ (0, W.jsx)("button", {
							className: "bu-secondary",
							type: "button",
							disabled: !!f,
							onClick: () => s(e.updateId),
							children: "Open update"
						})
					]
				})
			] }, e.id))
		}) : /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ (0, W.jsx)(ke, { size: 32 }),
				/* @__PURE__ */ (0, W.jsx)("h3", { children: t ? "No matching files" : "Drag & drop or add files here" }),
				/* @__PURE__ */ (0, W.jsx)("p", { children: t ? "Try a different search." : "Upload, comment and review all files in this item to easily collaborate in context" })
			]
		}),
		w && /* @__PURE__ */ (0, W.jsxs)("section", {
			className: "bu-file-preview",
			"aria-label": "File preview",
			children: [/* @__PURE__ */ (0, W.jsxs)("header", { children: [/* @__PURE__ */ (0, W.jsx)("strong", { children: w.file.fileName }), /* @__PURE__ */ (0, W.jsx)("button", {
				className: "bu-icon",
				type: "button",
				"aria-label": "Close preview",
				onClick: re,
				children: /* @__PURE__ */ (0, W.jsx)(Nt, { size: 20 })
			})] }), w.text === void 0 ? w.file.mimeType === "application/pdf" ? /* @__PURE__ */ (0, W.jsx)("iframe", {
				src: w.url,
				title: w.file.fileName,
				sandbox: ""
			}) : /* @__PURE__ */ (0, W.jsx)("img", {
				src: w.url,
				alt: w.file.fileName
			}) : /* @__PURE__ */ (0, W.jsx)("pre", { children: w.text })]
		}),
		!!f && f !== "upload" && /* @__PURE__ */ (0, W.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: f === "archive" ? "Preparing ZIP…" : f === "cleanup" ? "Removing pending files…" : "Reading signed file…"
		}),
		m && /* @__PURE__ */ (0, W.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: m
		})
	] });
}
// frontend/board/collaboration/ui/board-item-activity-log.ts
var mi = {
	query: "",
	person: "",
	eventType: "",
	column: "",
	group: "",
	from: "",
	through: ""
};
function hi(e) {
	return e.actorId ? "id:" + e.actorId : "name:" + e.actorName;
}
function gi(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) t.has(hi(n)) || t.set(hi(n), n.actorName);
	let n = /* @__PURE__ */ new Map();
	for (let e of t.values()) n.set(e, (n.get(e) ?? 0) + 1);
	return [...t].map(([e, t]) => ({
		key: e,
		label: (n.get(t) ?? 0) > 1 ? t + (e.startsWith("id:") ? " · " + e.slice(-8) : " · identity unavailable") : t
	})).sort((e, t) => e.label.localeCompare(t.label) || e.key.localeCompare(t.key));
}
function _i(e, t) {
	return [...new Set(e.map((e) => e[t] ?? "").filter(Boolean))].sort((e, t) => e.localeCompare(t));
}
function vi(e) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) return NaN;
	let t = Date.parse(e + "T00:00:00Z");
	return !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== e ? NaN : Date.parse(e + "T00:00:00+08:00");
}
function yi(e) {
	let t = e.from ? vi(e.from) : -Infinity, n = e.through ? vi(e.through) : Infinity;
	return !Number.isNaN(t) && !Number.isNaN(n) && t <= n;
}
function bi(e) {
	return (e.match(/:\d{2}\.(\d+)/)?.[1] ?? "").padEnd(9, "0").slice(3, 9);
}
function xi(e, t) {
	return Date.parse(t.createdAt) - Date.parse(e.createdAt) || bi(t.createdAt).localeCompare(bi(e.createdAt)) || t.id.length - e.id.length || t.id.localeCompare(e.id);
}
function Si(e, t = !1) {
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
function Ci(e) {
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
var wi = [
	"person",
	"eventType",
	"column",
	"group"
], Ti = (e, t) => t === "person" ? hi(e) : t === "eventType" ? e.eventType : (t === "column" ? e.columnName : e.groupName) ?? "";
function Ei(e, t) {
	if (!t) return !0;
	let n = Si(e);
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
function Di(e) {
	return {
		from: e.from ? vi(e.from) : -Infinity,
		through: e.through ? vi(e.through) + 864e5 : Infinity,
		valid: yi(e)
	};
}
function Oi(e, t) {
	return t.valid && e >= t.from && e < t.through;
}
function ki(e, t) {
	let n = Di(t), r = t.query.trim().toLocaleLowerCase();
	return e.filter((e) => Oi(Date.parse(e.createdAt), n) && Ei(e, r) && wi.every((n) => !t[n] || Ti(e, n) === t[n])).sort(xi);
}
function Ai(e) {
	return new Date(e + 288e5).toISOString().slice(0, 10);
}
function ji(e = Date.now()) {
	let t = Ai(e), n = (t) => Ai(e - (t - 1) * 864e5);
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
function Mi(e, t = Date.now()) {
	return ji(t).find((t) => t.from === e.from && t.through === e.through)?.key ?? "custom";
}
function Ni(e, t, n = Date.now()) {
	let r = {
		person: gi(e),
		eventType: _i(e, "eventType").map((e) => ({
			key: e,
			label: e
		})),
		column: _i(e, "columnName").map((e) => ({
			key: e,
			label: e
		})),
		group: _i(e, "groupName").map((e) => ({
			key: e,
			label: e
		}))
	}, i = {}, a = {};
	for (let e of wi) {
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
	let o = ji(n).map((e) => ({
		...e,
		count: 0
	})), s = o.map(Di), c = Di(t), l = t.query.trim().toLocaleLowerCase();
	for (let n of e) {
		if (!Ei(n, l)) continue;
		let e = Date.parse(n.createdAt), r = wi.map((e) => Ti(n, e)), u = wi.map((e, n) => !t[e] || r[n] === t[e]);
		u.every(Boolean) && o.forEach((t, n) => {
			Oi(e, s[n]) && t.count++;
		}), Oi(e, c) && wi.forEach((e, t) => {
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
function Pi(e) {
	return e.filter((e) => e.eventType === "item.cell_updated");
}
// frontend/board/collaboration/ui/board-item-activity-export.ts
var Fi = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", Ii = (e) => e.replace(/_x[0-9a-f]{4}_/gi, (e) => "_x005F_" + e.slice(1)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, (e) => "_x" + e.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase() + "_").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
function Li(e) {
	return [[
		"Timestamp (source)",
		"Person",
		"Column",
		"Change",
		"Event ID",
		"Previous value (JSON)",
		"New value (JSON)",
		"Value recording"
	], ...Pi(e).sort(xi).map((e) => {
		let t = Si(e);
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
function Ri(e) {
	let t = Li(e);
	if (t.length > 1048576) throw Error("The activity exceeds Excel's worksheet row limit.");
	if (t.some((e) => e.some((e) => e.length > 32767))) throw Error("An activity value exceeds Excel's cell character limit.");
	let n = t.map((e, t) => {
		let n = t + 1;
		return "<row r=\"" + n + "\">" + e.map((e, t) => "<c r=\"" + String.fromCharCode(65 + t) + n + "\" t=\"inlineStr\"><is><t xml:space=\"preserve\">" + Ii(e) + "</t></is></c>").join("") + "</row>";
	}).join(""), r = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>", i = r + "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">" + "<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>" + "<cols><col min=\"1\" max=\"1\" width=\"32\" customWidth=\"1\"/><col min=\"2\" max=\"3\" width=\"24\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"44\" customWidth=\"1\"/><col min=\"5\" max=\"5\" width=\"24\" customWidth=\"1\"/><col min=\"6\" max=\"7\" width=\"42\" customWidth=\"1\"/><col min=\"8\" max=\"8\" width=\"20\" customWidth=\"1\"/></cols>" + "<sheetData>" + n + "</sheetData><autoFilter ref=\"A1:H" + t.length + "\"/></worksheet>";
	return ri({
		"[Content_Types].xml": $r(r + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>"),
		"_rels/.rels": $r(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"),
		"xl/workbook.xml": $r(r + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Column changes\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>"),
		"xl/_rels/workbook.xml.rels": $r(r + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>"),
		"xl/worksheets/sheet1.xml": $r(i)
	}, { level: 6 });
}
// frontend/board/collaboration/ui/BoardItemActivityLog.tsx
var zi = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "medium",
	timeZone: "Asia/Manila"
});
function Bi({ events: e, query: t, current: n }) {
	let [r, i] = (0, D.useState)(mi), [a, o] = (0, D.useState)(""), [s, c] = (0, D.useState)(50), l = (0, D.useRef)(!0);
	(0, D.useEffect)(() => (l.current = !0, () => {
		l.current = !1;
	}), []);
	let u = {
		...r,
		query: t
	}, d = Math.floor((Date.now() + 288e5) / 864e5) * 864e5 - 288e5, f = (0, D.useMemo)(() => Ni(e, {
		...r,
		query: t
	}, d), [
		e,
		r,
		t,
		d
	]), p = Mi(r, d), m = yi(u), h = (0, D.useMemo)(() => ki(e, {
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
	let g = Pi(h).length, _ = Object.entries(r).some(([e, t]) => e !== "query" && t !== "");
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
		i(mi), o("");
	}
	function x() {
		if (l.current && n() && g) {
			o("");
			try {
				let e = Ri(h);
				if (!l.current || !n()) return;
				let t = new Blob([new Uint8Array(e)], { type: Fi }), r = URL.createObjectURL(t), i = document.createElement("a");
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
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		/* @__PURE__ */ (0, W.jsxs)("fieldset", {
			className: "bu-activity-filters",
			children: [
				/* @__PURE__ */ (0, W.jsxs)("legend", { children: [/* @__PURE__ */ (0, W.jsx)(Ct, {
					size: 15,
					"aria-hidden": "true"
				}), " Filter activity"] }),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-activity-filter-grid",
					children: [
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Person", /* @__PURE__ */ (0, W.jsxs)("select", {
							"aria-label": "Person",
							value: r.person,
							onChange: (e) => v("person", e.target.value),
							children: [/* @__PURE__ */ (0, W.jsx)("option", {
								value: "",
								children: S("Everyone", f.person.all)
							}), f.person.options.map((e) => /* @__PURE__ */ (0, W.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Event", /* @__PURE__ */ (0, W.jsxs)("select", {
							"aria-label": "Event",
							value: r.eventType,
							onChange: (e) => v("eventType", e.target.value),
							children: [/* @__PURE__ */ (0, W.jsx)("option", {
								value: "",
								children: S("All events", f.eventType.all)
							}), f.eventType.options.map((e) => /* @__PURE__ */ (0, W.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						f.column.options.length > 0 && /* @__PURE__ */ (0, W.jsxs)("label", { children: ["Column", /* @__PURE__ */ (0, W.jsxs)("select", {
							"aria-label": "Column",
							value: r.column,
							onChange: (e) => v("column", e.target.value),
							children: [/* @__PURE__ */ (0, W.jsx)("option", {
								value: "",
								children: S("All columns", f.column.all)
							}), f.column.options.map((e) => /* @__PURE__ */ (0, W.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						f.group.options.length > 0 && /* @__PURE__ */ (0, W.jsxs)("label", { children: ["Group", /* @__PURE__ */ (0, W.jsxs)("select", {
							"aria-label": "Group",
							value: r.group,
							onChange: (e) => v("group", e.target.value),
							children: [/* @__PURE__ */ (0, W.jsx)("option", {
								value: "",
								children: S("All groups", f.group.all)
							}), f.group.options.map((e) => /* @__PURE__ */ (0, W.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key))]
						})] }),
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Date range", /* @__PURE__ */ (0, W.jsxs)("select", {
							"aria-label": "Date range",
							value: p,
							onChange: (e) => y(e.target.value),
							children: [f.periods.map((e) => /* @__PURE__ */ (0, W.jsx)("option", {
								value: e.key,
								children: S(e.label, e.count)
							}, e.key)), p === "custom" && /* @__PURE__ */ (0, W.jsx)("option", {
								value: "custom",
								children: S("Custom range", h.length)
							})]
						})] }),
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["From (Manila)", /* @__PURE__ */ (0, W.jsx)("input", {
							"aria-label": "From (Manila)",
							type: "date",
							value: r.from,
							max: r.through || void 0,
							onChange: (e) => v("from", e.target.value)
						})] }),
						/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Through (Manila)", /* @__PURE__ */ (0, W.jsx)("input", {
							"aria-label": "Through (Manila)",
							type: "date",
							value: r.through,
							min: r.from || void 0,
							onChange: (e) => v("through", e.target.value)
						})] })
					]
				}),
				/* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-activity-tools",
					children: [/* @__PURE__ */ (0, W.jsx)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !_,
						onClick: b,
						children: "Reset filters"
					}), /* @__PURE__ */ (0, W.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						disabled: !g || !m,
						onClick: x,
						children: [/* @__PURE__ */ (0, W.jsx)(De, {
							size: 17,
							"aria-hidden": "true"
						}), " Export to Excel"]
					})]
				}),
				/* @__PURE__ */ (0, W.jsxs)("small", { children: [
					"Excel includes column changes only (",
					g.toLocaleString("en-PH"),
					" matching)."
				] }),
				!m && /* @__PURE__ */ (0, W.jsx)("p", {
					role: "alert",
					className: "bu-feedback",
					children: "Choose a valid date range."
				})
			]
		}),
		/* @__PURE__ */ (0, W.jsxs)("p", {
			className: "bu-activity-count",
			role: "status",
			children: [
				h.length.toLocaleString("en-PH"),
				" of ",
				e.length.toLocaleString("en-PH"),
				" recorded events · Newest first"
			]
		}),
		h.length > 0 ? /* @__PURE__ */ (0, W.jsx)("ol", {
			className: "bu-workspace-list bu-activity-list",
			children: h.slice(0, s).map((e) => /* @__PURE__ */ (0, W.jsxs)("li", { children: [/* @__PURE__ */ (0, W.jsx)(N, {
				size: 18,
				"aria-hidden": "true"
			}), /* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-workspace-meta",
				children: [
					/* @__PURE__ */ (0, W.jsx)("strong", { children: e.actorName }),
					/* @__PURE__ */ (0, W.jsx)("p", { children: e.message || e.eventType }),
					/* @__PURE__ */ (0, W.jsx)(Vi, { event: e }),
					/* @__PURE__ */ (0, W.jsx)("small", { children: [
						e.eventType,
						e.columnName,
						e.groupName
					].filter(Boolean).join(" · ") }),
					/* @__PURE__ */ (0, W.jsx)("small", { children: /* @__PURE__ */ (0, W.jsxs)("time", {
						dateTime: e.createdAt,
						title: e.createdAt,
						children: [zi.format(new Date(e.createdAt)), " PHT"]
					}) })
				]
			})] }, e.id))
		}) : /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-state bu-empty",
			children: [
				/* @__PURE__ */ (0, W.jsx)(N, {
					size: 32,
					"aria-hidden": "true"
				}),
				/* @__PURE__ */ (0, W.jsx)("h3", { children: _ || t.trim() ? "No matching activity" : "No recorded item activity" }),
				/* @__PURE__ */ (0, W.jsx)("p", { children: _ || t.trim() ? "Try different filters or search." : "Signed item changes appear here." })
			]
		}),
		h.length > s && /* @__PURE__ */ (0, W.jsx)("div", {
			className: "bu-state",
			children: /* @__PURE__ */ (0, W.jsx)("button", {
				className: "bu-secondary",
				type: "button",
				onClick: () => c((e) => e + 50),
				children: "Load earlier activity"
			})
		}),
		a && /* @__PURE__ */ (0, W.jsx)("p", {
			className: "bu-feedback",
			role: "status",
			children: a
		})
	] });
}
function Vi({ event: e }) {
	let t = Si(e, !0);
	if (!t) return e.eventType === "item.cell_updated" || e.eventType === "item.updated" ? /* @__PURE__ */ (0, W.jsx)("small", {
		className: "bu-activity-unrecorded",
		children: "Previous/new value not recorded"
	}) : null;
	let n = Ci(t.before), r = Ci(t.after);
	return /* @__PURE__ */ (0, W.jsxs)("div", {
		className: "bu-activity-change",
		role: "group",
		"aria-label": "Recorded value change",
		children: [
			/* @__PURE__ */ (0, W.jsxs)("div", { children: [/* @__PURE__ */ (0, W.jsxs)("span", { children: ["Previous · ", n.kind] }), /* @__PURE__ */ (0, W.jsx)("code", { children: n.text })] }),
			/* @__PURE__ */ (0, W.jsx)(L, {
				size: 16,
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, W.jsxs)("div", { children: [/* @__PURE__ */ (0, W.jsxs)("span", { children: ["New · ", r.kind] }), /* @__PURE__ */ (0, W.jsx)("code", { children: r.text })] })
		]
	});
}
// frontend/board/collaboration/ui/BoardItemWorkspaceTabs.tsx
function Hi({ tab: e, visible: t, load: n, read: r, upload: i, current: a, canEdit: o, openUpdate: s }) {
	let c = (0, D.useRef)(t);
	(0, D.useEffect)(() => {
		t && !c.current && f((e) => e + 1), c.current = t;
	}, [t]);
	let [l, u] = (0, D.useState)(null), [d, f] = (0, D.useState)(0), [p, m] = (0, D.useState)(!1), [h, g] = (0, D.useState)(!0), [_, v] = (0, D.useState)(""), [y, b] = (0, D.useState)("");
	(0, D.useEffect)(() => {
		let e = !0;
		return g(!0), m(!1), n().then((t) => {
			e && a() && u(t);
		}).catch(() => {
			e && a() && m(!0);
		}).finally(() => {
			e && a() && g(!1);
		}), () => {
			e = !1;
		};
	}, [
		d,
		n,
		a
	]);
	let x = e === "files";
	return /* @__PURE__ */ (0, W.jsxs)("section", {
		"aria-label": x ? "Item files" : "Item activity log",
		className: "bu-workspace-panel",
		hidden: !t,
		children: [
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-workspace-heading",
				children: [/* @__PURE__ */ (0, W.jsx)("h3", { children: x ? "Files" : "Activity log" }), /* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-icon",
					"aria-label": x ? "Refresh files" : "Refresh activity",
					disabled: h,
					onClick: () => f((e) => e + 1),
					children: /* @__PURE__ */ (0, W.jsx)(ht, {
						size: 17,
						"aria-hidden": "true"
					})
				})]
			}),
			/* @__PURE__ */ (0, W.jsxs)("label", {
				className: "bu-workspace-search",
				children: [/* @__PURE__ */ (0, W.jsx)(_t, {
					size: 17,
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, W.jsx)("input", {
					type: "search",
					"aria-label": x ? "Search files" : "Search activity",
					placeholder: x ? "Search files" : "Search activity",
					value: x ? _ : y,
					onChange: (e) => (x ? v : b)(e.target.value),
					maxLength: 160
				})]
			}),
			h && /* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-state",
				role: "status",
				children: [
					"Loading ",
					x ? "signed files" : "signed activity",
					"…"
				]
			}),
			p && /* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-state",
				role: "status",
				children: [/* @__PURE__ */ (0, W.jsxs)("p", { children: [x ? "Files" : "Activity", " could not be loaded."] }), /* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					onClick: () => f((e) => e + 1),
					children: "Retry"
				})]
			}),
			l && /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsx)("div", {
				hidden: p || !x,
				children: /* @__PURE__ */ (0, W.jsx)(pi, {
					files: l.files,
					query: _,
					canAttach: !p && !h && l.canAttach === !0 && o(),
					current: a,
					read: r,
					upload: i,
					refresh: () => f((e) => e + 1),
					openUpdate: s
				})
			}), /* @__PURE__ */ (0, W.jsx)("div", {
				hidden: p || x,
				children: /* @__PURE__ */ (0, W.jsx)(Bi, {
					events: l.activity,
					query: y,
					current: a
				})
			})] })
		]
	});
}
// frontend/board/collaboration/ui/BoardUpdatesDrawer.tsx
var Ui = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
});
function Wi(e) {
	return e.trim().split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase();
}
function Gi(e) {
	return e.totalCount ?? (e.paged ? "…" : String(e.updates.length) + (e.hasMore ? "+" : ""));
}
function Ki(e) {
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
	let P = (0, D.useRef)(!1), [F, I] = (0, D.useState)(!1), [L, ee] = (0, D.useState)(null), [z, B] = (0, D.useState)([]), te = (0, D.useRef)(z);
	te.current = z;
	let [re, ae] = (0, D.useState)(""), [oe, se] = (0, D.useState)(!1), [ce, le] = (0, D.useState)(void 0), V = (0, D.useRef)(null), H = (0, D.useRef)(!1), ue = (0, D.useRef)(!1), [de, fe] = (0, D.useState)(""), [pe, me] = (0, D.useState)(!1), [U, he] = (0, D.useState)(null), [ge, _e] = (0, D.useState)(null), [ve, ye] = (0, D.useState)(() => /* @__PURE__ */ new Set()), [be, Se] = (0, D.useState)(null), [Ce, we] = (0, D.useState)(""), Te = (0, D.useRef)(null), Ee = (0, D.useRef)(null), De = (0, D.useRef)(null), Oe = (0, D.useRef)(void 0), ke = (0, D.useRef)(!1), Ae = (0, D.useRef)(!1), [Me, Ne] = (0, D.useState)(!1), [Pe, Fe] = (0, D.useState)(!1), [Ie, Le] = (0, D.useState)(""), [Re, ze] = (0, D.useState)(!1), [Be, Ve] = (0, D.useState)(!1), [He, Ue] = (0, D.useState)("updates"), [We, Ge] = (0, D.useState)(null), [Ke, qe] = (0, D.useState)(!1), [Je, Ye] = (0, D.useState)(0), [Xe, Qe] = (0, D.useState)(!1), [et, nt] = (0, D.useState)(null), rt = (0, D.useRef)(null), it = (t) => {
		let n = Math.max(420, Math.floor(Math.min(window.innerWidth - 48, 1100) / 20) * 20), r = Math.max(420, Math.min(n, Math.round(t / 20) * 20));
		nt(r), e.resize(r);
	}, at = (0, D.useRef)(!1), ot = (0, D.useRef)(!1), st = (0, D.useRef)(null), ct = (0, D.useRef)(null), lt = (0, D.useRef)(/* @__PURE__ */ new Set()), ut = Array.from(p).length, dt = t?.status === "VERIFIED_READ", ft = dt && t.canPost && e.canEdit();
	Ae.current = Me || Pe || Ke || !ft;
	let pt = F ? !!L && !de && !pe : !!p.trim() && ut <= 5e3, mt = z.length > 0 && (F ? !L && !de && !pe : !p.trim()), ht = pt || mt, gt = t?.pinnedUpdate, _t = t ? [
		...!C && y ? [{
			...t.updates.find((e) => e.id === y.id) || y,
			focusReply: y.focusReply
		}] : [],
		...!C && gt && gt.id !== y?.id ? [t.updates.find((e) => e.id === gt.id) || gt] : [],
		...t.updates.filter((e) => C || e.id !== y?.id && e.id !== gt?.id)
	] : [];
	async function vt(t, n, r) {
		if (!e.management || P.current || ot.current || at.current || ke.current || !e.current()) throw Error("Another update action is in progress.");
		P.current = !0, j(!0);
		try {
			return await e.management.manage(t, n, r);
		} finally {
			P.current = !1, e.current() && j(!1);
		}
	}
	function yt(t, r) {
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
			}), e.onCount(Gi(t)));
		}).catch(() => {
			e.current() && Le("Update deleted. The total could not be refreshed.");
		}));
	}
	(0, D.useEffect)(() => {
		t?.attachmentsEnabled && e.prepareAttachmentStyle();
	}, [t?.attachmentsEnabled, e]), (0, D.useEffect)(() => () => {
		V.current && H.current && !at.current && e.cleanupAttachments(V.current).catch(() => {});
	}, [e]);
	function bt(t) {
		if (!ft || Ae.current || oe) return [];
		ae("");
		try {
			let n = e.selectAttachments(t), r = [...te.current, ...n];
			if (r.length > 20) throw Error("Choose up to 20 files for this update.");
			return V.current ||= crypto.randomUUID(), te.current = r, B(r), n;
		} catch (e) {
			return ae(e instanceof Error ? e.message : "Files could not be selected."), [];
		}
	}
	async function xt(t) {
		if (!(Me || Pe || Ke || oe)) {
			if (ae(""), un(L?.document).includes(t)) ae("Remove the inline image in the editor before removing the file.");
			else {
				if (V.current && H.current) {
					if (!ue.current) return;
					se(!0);
					try {
						await e.cleanupAttachments(V.current, [t]);
					} catch {
						e.current() && ae("Pending upload could not be removed. Retry before changing the draft.");
						return;
					} finally {
						e.current() && se(!1);
					}
				}
				e.current() && B((e) => e.filter((e) => e.id !== t));
			}
		}
	}
	(0, D.useEffect)(() => {
		t?.richEnabled && e.prepareRichStyle();
	}, [t?.richEnabled, e]), (0, D.useEffect)(() => {
		if (!F || !ft || C) return;
		let n = !0;
		return me(!0), e.loadRichEditor().then((r) => {
			n && e.current() && Te.current && (De.current = r.mountBoardUpdateRichEditor(Te.current, {
				initialDocument: Oe.current,
				autoFocus: !0,
				onInsertImages: t?.attachmentsEnabled ? (e) => bt(e).map((e) => ({
					fileKey: e.id,
					width: 75,
					alt: e.fileName
				})) : void 0,
				resolveInlineImage: (e) => pn(te.current, e),
				onMentionTrigger: t?.mentionsEnabled ? () => v((e) => e + 1) : void 0,
				disabled: Ae.current,
				onChange: (t, r) => {
					n && e.current() && (ee(t), fe(r), (t || !r) && m(t?.plainText ?? ""));
				},
				onRequestLink: (e) => {
					we(""), Se(() => e);
				}
			}), me(!1));
		}).catch(() => {
			n && e.current() && (me(!1), I(!1), Le("The formatting editor could not load. Your text is still here."));
		}), () => {
			n = !1, De.current?.dispose(), De.current = null;
		};
	}, [
		F,
		ft,
		C,
		e
	]), (0, D.useEffect)(() => De.current?.setDisabled(Me || Pe || Ke || !ft), [
		Me,
		Pe,
		Ke,
		ft
	]), (0, D.useEffect)(() => {
		if (!t?.socialEnabled || !e.social || He !== "updates" || !ct.current || !e.current()) return;
		let r = /* @__PURE__ */ new Set(), i, a = !0, o = () => {
			if (!a || !e.current() || document.visibilityState !== "visible") return;
			let t = [...r].filter((e) => !lt.current.has(e)).slice(0, 50);
			r.clear(), t.length && (t.forEach((e) => lt.current.add(e)), e.social.markSeen(t).then((t) => {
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
				e && !lt.current.has(e) && r.add(e);
			}
			r.size && (i && clearTimeout(i), i = setTimeout(o, 250));
		}, {
			root: ct.current,
			threshold: .5
		});
		return ct.current.querySelectorAll("[data-bu-seen-id]").forEach((e) => s.observe(e)), () => {
			a = !1, s.disconnect(), i && clearTimeout(i);
		};
	}, [
		t?.updates.filter((e) => e.social && !e.social.seenByMe).map((e) => e.id).join(","),
		y?.id,
		gt?.id,
		t?.socialEnabled,
		He,
		C,
		e
	]);
	function St(e, t, r) {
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
			t && e.current() && b(n);
		}).catch(() => {
			t && e.current() && S(!0);
		}), () => {
			t = !1;
		};
	}, [e]);
	function Ct() {
		if (!ft || Me || Pe || Ke || F || !t?.richEnabled) return;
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
		Oe.current = e;
		try {
			ee(ln(e)), fe("");
		} catch {
			ee(null), fe(p.trim() ? "Update must contain 1–5000 characters." : "");
		}
		I(!0);
	}
	async function wt(t, r, i) {
		if (!(!ft || !e.current() || ke.current || at.current || ot.current || P.current || ve.has(t.id) || !t.updatedAt)) {
			ke.current = !0, he(t.id), _e(null);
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
				} : e), _e({
					id: t.id,
					message: "Checklist updated."
				});
			} catch {
				e.current() && (ye((e) => new Set(e).add(t.id)), _e({
					id: t.id,
					message: "Checklist change not confirmed. Reopen the item to verify the saved state."
				}));
			} finally {
				ke.current = !1, e.current() && he(null);
			}
		}
	}
	(0, D.useEffect)(() => {
		e.current() && st.current?.focus({ preventScroll: !0 });
	}, [e]), (0, D.useEffect)(() => {
		let t = !0;
		return u(!1), Ve(!1), n(null), e.load(C).then((r) => {
			t && e.current() && (n(r), r.managementEnabled && k(!0), r.status === "VERIFIED_READ" && e.onCount(Gi(r)));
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
	async function Et(r) {
		if (r.preventDefault(), r.stopPropagation(), !(!ft || Ke || !e.current() || at.current || ot.current || P.current || C || Pe && !z.length && !h.length || oe || !ht || ke.current)) {
			at.current = !0, Ne(!0), Le("Posting update…");
			try {
				let r;
				if ((z.length || h.length) && !V.current && (V.current = crypto.randomUUID()), z.length && V.current) H.current = !0, ue.current = !1, le({
					done: 0,
					total: z.length
				}), r = await e.postFiles(p, F ? L : null, V.current, z, (t, n) => {
					e.current() && le({
						done: t,
						total: n
					});
				}, h.map((e) => e.id));
				else if (h.length && V.current && e.postMention) r = await e.postMention(p, F ? L : null, V.current, h.map((e) => e.id));
				else if (h.length) throw Error("Mention posting unavailable");
				else r = await (F && L ? e.postRich(L) : e.post(p));
				if (!e.current()) return;
				if (r.authorId !== e.actorId) throw Error("Unexpected update author");
				let i = [r, ...t.updates.filter((e) => e.id !== r.id)], a = {
					...t,
					updates: i,
					totalCount: void 0
				};
				if (n(a), m(""), I(!1), ee(null), fe(""), Se(null), B([]), g([]), le(void 0), V.current = null, H.current = !1, ue.current = !1, Fe(!1), Le("Update posted."), t.paged) {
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
						e.current() && Le("Update posted. The total could not be refreshed.");
					}
				} else e.onCount(Gi(a));
			} catch (t) {
				e.current() && (z.length && t?.attachmentStage === !0 ? (ue.current = !0, Fe(!1), Le("Files could not be verified. Your draft and selected files are retained; retry to continue.")) : (Fe(!0), Le(z.length || h.length ? "Update not confirmed. Retry the same request safely or reopen the item to verify. Your draft is retained." : "Update not confirmed. Your draft is still here. Reopen this item and review the signed updates before trying again.")));
			} finally {
				at.current = !1, e.current() && Ne(!1);
			}
		}
	}
	async function Dt() {
		if (t?.paged && t.hasMore && t.updates.length && e.current() && !ot.current && !at.current && !ke.current && !P.current) {
			ot.current = !0, ze(!0), Ve(!1);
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
				n(a), e.onCount(Gi(a));
			} catch {
				e.current() && Ve(!0);
			} finally {
				ot.current = !1, e.current() && ze(!1);
			}
		}
	}
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		!Xe && /* @__PURE__ */ (0, W.jsx)("div", {
			role: "separator",
			className: "bu-resize-handle",
			"aria-label": "Resize item workspace",
			"aria-orientation": "vertical",
			tabIndex: 0,
			"aria-valuemin": 420,
			"aria-valuemax": Math.max(420, Math.min(1100, window.innerWidth - 48)),
			"aria-valuenow": et ?? Math.min(700, Math.max(540, Math.round(window.innerWidth * .52))),
			onPointerDown: (e) => {
				e.preventDefault(), e.currentTarget.focus(), e.currentTarget.setPointerCapture(e.pointerId), rt.current = {
					x: e.clientX,
					width: e.currentTarget.parentElement.getBoundingClientRect().width
				};
			},
			onPointerMove: (e) => {
				rt.current && it(rt.current.width + rt.current.x - e.clientX);
			},
			onPointerUp: () => {
				rt.current = null;
			},
			onPointerCancel: () => {
				rt.current = null;
			},
			onLostPointerCapture: () => {
				rt.current = null;
			},
			onKeyDown: (e) => {
				(e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.preventDefault(), it(e.currentTarget.parentElement.getBoundingClientRect().width + (e.key === "ArrowLeft" ? 40 : -40)));
			}
		}),
		/* @__PURE__ */ (0, W.jsxs)("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ (0, W.jsx)("button", {
					ref: st,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close item updates",
					onClick: e.close,
					children: /* @__PURE__ */ (0, W.jsx)(Nt, {
						size: 20,
						"aria-hidden": "true"
					})
				}),
				/* @__PURE__ */ (0, W.jsx)("h2", {
					id: "board-updates-title",
					children: e.title
				}),
				/* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-icon bu-expand",
					"aria-label": Xe ? "Restore side panel" : "Expand updates",
					"aria-pressed": Xe,
					onClick: () => {
						e.expand(!Xe), Qe(!Xe);
					},
					children: Xe ? /* @__PURE__ */ (0, W.jsx)(tt, {
						size: 19,
						"aria-hidden": "true"
					}) : /* @__PURE__ */ (0, W.jsx)(Ze, {
						size: 19,
						"aria-hidden": "true"
					})
				})
			]
		}),
		/* @__PURE__ */ (0, W.jsxs)("nav", {
			className: "bu-tabs",
			"aria-label": "Item views",
			children: [
				/* @__PURE__ */ (0, W.jsxs)("span", {
					className: "bu-tab-with-menu",
					children: [
						/* @__PURE__ */ (0, W.jsxs)("button", {
							type: "button",
							"aria-pressed": He === "updates",
							onClick: () => Ue("updates"),
							children: [
								/* @__PURE__ */ (0, W.jsx)($e, {
									size: 17,
									"aria-hidden": "true"
								}),
								" Updates",
								dt && /* @__PURE__ */ (0, W.jsx)("span", {
									className: "bu-tab-count",
									children: Gi(t)
								})
							]
						}),
						O && /* @__PURE__ */ (0, W.jsx)("button", {
							type: "button",
							className: "bu-tab-menu-button",
							"aria-label": "Updates view options",
							"aria-haspopup": "menu",
							"aria-expanded": T,
							onClick: () => E((e) => !e),
							children: /* @__PURE__ */ (0, W.jsx)(xe, {
								size: 16,
								"aria-hidden": "true"
							})
						}),
						O && T && /* @__PURE__ */ (0, W.jsxs)("div", {
							className: "bu-tab-menu",
							"data-aps-dark-skip": "",
							role: "menu",
							"aria-label": "Show updates",
							children: [/* @__PURE__ */ (0, W.jsx)("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": !C,
								disabled: Me || Ke || Re || A || !!U || Pe,
								onClick: () => {
									E(!1), Ue("updates"), w(!1);
								},
								children: "All updates"
							}), /* @__PURE__ */ (0, W.jsx)("button", {
								type: "button",
								role: "menuitemradio",
								"aria-checked": C,
								disabled: Me || Ke || Re || A || !!U || Pe,
								onClick: () => {
									E(!1), Ue("updates"), L && (Oe.current = L.document), w(!0);
								},
								children: "Bookmarked updates"
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					"aria-pressed": He === "files",
					onClick: () => {
						Ge("files"), Ue("files");
					},
					children: [/* @__PURE__ */ (0, W.jsx)(je, {
						size: 17,
						"aria-hidden": "true"
					}), " Files"]
				}),
				/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					"aria-pressed": He === "activity",
					onClick: () => {
						Ge("activity"), Ue("activity");
					},
					children: [/* @__PURE__ */ (0, W.jsx)(N, {
						size: 17,
						"aria-hidden": "true"
					}), " Activity Log"]
				}),
				/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					"aria-pressed": He === "details",
					onClick: () => Ue("details"),
					children: [/* @__PURE__ */ (0, W.jsx)(R, {
						size: 17,
						"aria-hidden": "true"
					}), " Item details"]
				})
			]
		}),
		(e.scheduling || e.subscribeItem && typeof t?.itemSubscription == "boolean") && /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-schedule-strip",
			children: [
				e.scheduling && /* @__PURE__ */ (0, W.jsx)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": He === "scheduled",
					disabled: Ke,
					onClick: () => Ue(He === "scheduled" ? "updates" : "scheduled"),
					children: "Scheduled & reminders"
				}),
				e.subscribeItem && typeof t?.itemSubscription == "boolean" && /* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-pressed": t.itemSubscription,
					disabled: r || Me || Re || A,
					onClick: () => void c(!t.itemSubscription),
					children: [
						t.itemSubscription ? /* @__PURE__ */ (0, W.jsx)(ne, { size: 16 }) : /* @__PURE__ */ (0, W.jsx)(ie, { size: 16 }),
						" ",
						t.itemSubscription ? "Unfollow item" : "Follow item"
					]
				}),
				a && /* @__PURE__ */ (0, W.jsx)("span", {
					className: "bu-feedback",
					role: "status",
					children: a
				})
			]
		}),
		/* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-scroll",
			ref: ct,
			"data-board-updates-scroll": !0,
			children: [
				He === "scheduled" && e.scheduling && /* @__PURE__ */ (0, W.jsx)(tr, {
					callbacks: e.scheduling,
					openUpdate: e.openUpdate,
					refreshKey: Je
				}),
				We && /* @__PURE__ */ (0, W.jsx)(Hi, {
					tab: We,
					visible: He === "files" || He === "activity",
					load: e.loadWorkspace,
					upload: e.uploadWorkspaceFiles,
					read: (t) => e.readWorkspaceFiles(t.map((e) => {
						let t = _t.flatMap((e) => e.attachments ?? []).find((t) => t.id === e.id && t.storagePath === e.storagePath && t.sizeBytes === e.sizeBytes);
						return t && !e.sha256 ? {
							...e,
							sha256: t.sha256
						} : e;
					})),
					current: e.current,
					canEdit: e.canEdit,
					openUpdate: e.openUpdate && e.boardId && e.itemId ? (t) => e.openUpdate(e.boardId, e.itemId, t) : void 0
				}),
				/* @__PURE__ */ (0, W.jsxs)("section", {
					"aria-label": "Item details",
					hidden: He !== "details",
					children: [/* @__PURE__ */ (0, W.jsx)("dl", {
						className: "bu-details",
						children: e.details.map((e) => /* @__PURE__ */ (0, W.jsxs)("div", { children: [/* @__PURE__ */ (0, W.jsx)("dt", { children: e.label }), /* @__PURE__ */ (0, W.jsx)("dd", { children: e.value })] }, e.label))
					}), e.notes && /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-notes",
						children: [/* @__PURE__ */ (0, W.jsx)("h3", { children: "Notes" }), /* @__PURE__ */ (0, W.jsx)("p", { children: e.notes })]
					})]
				}),
				/* @__PURE__ */ (0, W.jsx)("section", {
					"aria-label": "Item updates",
					hidden: He !== "updates",
					children: l ? /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-state",
						role: "status",
						children: [
							/* @__PURE__ */ (0, W.jsx)("h3", { children: "Updates could not be loaded" }),
							/* @__PURE__ */ (0, W.jsx)("p", { children: "Check the connection and retry." }),
							/* @__PURE__ */ (0, W.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								onClick: () => f((e) => e + 1),
								children: "Retry"
							})
						]
					}) : t ? dt ? /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
						ft && !C ? /* @__PURE__ */ (0, W.jsxs)("form", {
							className: "bu-composer",
							onSubmit: Et,
							"aria-label": "New update",
							children: [
								F ? /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
									pe && /* @__PURE__ */ (0, W.jsx)("p", {
										role: "status",
										children: "Loading formatting editor…"
									}),
									/* @__PURE__ */ (0, W.jsx)("div", { ref: Te }),
									de && /* @__PURE__ */ (0, W.jsx)("p", {
										role: "alert",
										className: "bu-feedback",
										children: de
									}),
									be && /* @__PURE__ */ (0, W.jsxs)("div", {
										className: "bu-rich-link",
										children: [
											/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Link address ", /* @__PURE__ */ (0, W.jsx)("input", {
												type: "url",
												value: Ce,
												onChange: (e) => we(e.target.value)
											})] }),
											/* @__PURE__ */ (0, W.jsx)("button", {
												type: "button",
												className: "bu-secondary",
												disabled: !Ce.trim(),
												onClick: () => {
													be(Ce.trim()) ? (Se(null), we("")) : Le("Enter a valid http, https or mailto link.");
												},
												children: "Apply link"
											}),
											/* @__PURE__ */ (0, W.jsx)("button", {
												type: "button",
												className: "bu-secondary",
												onClick: () => Se(null),
												children: "Cancel"
											})
										]
									})
								] }) : /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [/* @__PURE__ */ (0, W.jsx)("label", {
									htmlFor: "board-update-body",
									className: "bu-sr",
									children: "Write an update"
								}), /* @__PURE__ */ (0, W.jsx)("textarea", {
									ref: Ee,
									onClick: () => {
										t.richEnabled && Ct();
									},
									id: "board-update-body",
									name: "body",
									value: p,
									placeholder: "Write an update and mention others with @",
									readOnly: Me || Pe || Ke,
									onChange: (e) => {
										let n = e.target.value;
										t.mentionsEnabled && /(^|\s)@$/.test(n) && !p.endsWith("@") ? (m(n.slice(0, -1)), v((e) => e + 1)) : m(n);
									},
									maxLength: 1e4
								})] }),
								(!F || t.mentionsEnabled && e.mentionDirectory || t.attachmentsEnabled) && /* @__PURE__ */ (0, W.jsxs)("div", {
									className: "bu-composer-tools",
									role: "group",
									"aria-label": "Update composer tools",
									children: [
										!F && t.richEnabled && /* @__PURE__ */ (0, W.jsxs)("button", {
											type: "button",
											className: "bu-secondary bu-format-trigger",
											title: "Format update",
											onClick: Ct,
											disabled: Me || Pe || Ke,
											children: [/* @__PURE__ */ (0, W.jsx)(Tt, {
												size: 16,
												"aria-hidden": "true"
											}), /* @__PURE__ */ (0, W.jsx)("span", {
												className: "bu-tool-label",
												children: "Format update"
											})]
										}),
										!F && /* @__PURE__ */ (0, W.jsx)(wn, {
											disabled: Me || Pe || Ke,
											label: "Update emojis",
											choose: (e) => {
												let t = Ee.current?.selectionStart ?? p.length, n = Ee.current?.selectionEnd ?? t;
												m(p.slice(0, t) + e + p.slice(n)), requestAnimationFrame(() => {
													Ee.current?.focus(), Ee.current?.setSelectionRange(t + e.length, t + e.length);
												});
											}
										}),
										t.mentionsEnabled && e.mentionDirectory && /* @__PURE__ */ (0, W.jsx)(rr, {
											people: h,
											onChange: g,
											find: e.mentionDirectory,
											disabled: Me || Pe || Ke,
											trigger: _
										}),
										t.attachmentsEnabled && /* @__PURE__ */ (0, W.jsx)(xn, {
											files: z,
											busy: Me || Pe || Ke || oe,
											progress: ce,
											onChoose: bt,
											onRemove: (e) => void xt(e)
										})
									]
								}),
								re && /* @__PURE__ */ (0, W.jsx)("p", {
									role: "alert",
									className: "bu-feedback",
									children: re
								}),
								/* @__PURE__ */ (0, W.jsxs)("div", {
									className: "bu-composer-footer",
									children: [
										ut > 4e3 && /* @__PURE__ */ (0, W.jsxs)("span", {
											className: "bu-counter",
											role: ut > 5e3 ? "alert" : void 0,
											children: [
												ut.toLocaleString("en-PH"),
												" / 5,000",
												ut > 5e3 ? " — reduce to 5,000 characters" : ""
											]
										}),
										/* @__PURE__ */ (0, W.jsx)("button", {
											className: "bu-primary",
											type: "submit",
											disabled: Me || Ke || Re || A || Pe && !z.length && !h.length || oe || !!U || !ht,
											children: "Update"
										}),
										e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ (0, W.jsxs)("div", {
											className: "bu-composer-scheduling",
											children: [/* @__PURE__ */ (0, W.jsx)(er, {
												kind: "post",
												callbacks: e.scheduling,
												disabled: Me || Pe || oe || !e.scheduling.mediaEnabled && !!z.length || !ht && !Ke,
												onLock: qe,
												build: (t, n) => ({
													id: t,
													dueAt: n,
													boardId: e.boardId,
													itemId: e.itemId,
													kind: "post",
													targetUpdateId: null,
													body: F && L ? L.plainText : p.trim() || "Attached files (" + z.length + ")",
													richContent: F && L ? {
														version: 1,
														document: L.document
													} : null,
													recipients: h.map((e) => e.id),
													...z.length ? { selectedFiles: [...z] } : {}
												}),
												onReceipt: () => {
													let t = V.current;
													t && H.current && ue.current && e.cleanupAttachments(t).catch(() => {
														e.current() && Le("Update scheduled; previous abandoned upload cleanup could not be verified.");
													}), m(""), I(!1), ee(null), fe(""), g([]), Se(null), B([]), te.current = [], le(void 0), V.current = null, H.current = !1, ue.current = !1, Le("Update scheduled."), Ye((e) => e + 1);
												}
											}), !!z.length && !e.scheduling.mediaEnabled && /* @__PURE__ */ (0, W.jsx)("small", { children: "Post attachments now; scheduled media is not available." })]
										})
									]
								}),
								Ie && /* @__PURE__ */ (0, W.jsx)("p", {
									className: "bu-feedback",
									role: "status",
									"aria-live": "polite",
									children: Ie
								})
							]
						}) : ft ? null : /* @__PURE__ */ (0, W.jsx)("p", {
							className: "bu-view-only",
							children: "You can view updates in this board."
						}),
						t.hasMore && !t.paged && /* @__PURE__ */ (0, W.jsx)("p", {
							className: "bu-window",
							children: "Showing the latest 50 updates. Earlier history is not available yet."
						}),
						x && !C && /* @__PURE__ */ (0, W.jsx)("p", {
							role: "status",
							className: "bu-feedback",
							children: "Linked update could not be opened. The signed item history is available below."
						}),
						y && !C && /* @__PURE__ */ (0, W.jsx)("p", {
							className: "bu-view-only",
							children: "Linked update is highlighted first."
						}),
						_t.length === 0 ? /* @__PURE__ */ (0, W.jsxs)("div", {
							className: "bu-state bu-empty",
							children: [
								/* @__PURE__ */ (0, W.jsx)("div", {
									className: "bu-empty-icon",
									children: /* @__PURE__ */ (0, W.jsx)($e, {
										size: 34,
										"aria-hidden": "true"
									})
								}),
								/* @__PURE__ */ (0, W.jsx)("h3", { children: C ? "No bookmarked updates" : "No updates yet" }),
								/* @__PURE__ */ (0, W.jsx)("p", { children: C ? "Bookmark an update to find it here." : ft ? "Share progress, mention a teammate, or upload a file to get things moving" : "No updates have been posted on this item." })
							]
						}) : /* @__PURE__ */ (0, W.jsx)("ol", {
							className: "bu-feed",
							children: _t.map((n) => {
								let r = e.authorNames[n.authorId] || (n.authorId === e.actorId ? "You" : "Board member"), i = new Date(n.createdAt), a = n.richContent ? /* @__PURE__ */ (0, W.jsx)(vn, {
									document: n.richContent.document,
									body: n.body,
									resolveImage: (t) => fn(n.attachments, t, e.social?.previewAttachment),
									toggle: ft && !Me && !Re && !A && !U && !ve.has(n.id) && n.updatedAt ? (e, t) => void wt(n, e, t) : void 0
								}) : /* @__PURE__ */ (0, W.jsx)("p", {
									className: "bu-body",
									children: n.body
								});
								return /* @__PURE__ */ (0, W.jsxs)("li", {
									className: "bu-card" + (y?.id === n.id ? " bu-mention-focus" : ""),
									children: [
										/* @__PURE__ */ (0, W.jsxs)("div", {
											className: "bu-card-header",
											"data-bu-seen-id": n.social && !n.social.seenByMe ? n.id : void 0,
											children: [/* @__PURE__ */ (0, W.jsx)("span", {
												className: "bu-avatar",
												"aria-hidden": "true",
												children: Wi(r)
											}), /* @__PURE__ */ (0, W.jsxs)("div", { children: [
												/* @__PURE__ */ (0, W.jsx)("strong", { children: r }),
												/* @__PURE__ */ (0, W.jsx)("time", {
													dateTime: n.createdAt,
													title: Ui.format(i),
													children: Ui.format(i)
												}),
												n.updatedAt && Date.parse(n.updatedAt) > Date.parse(n.createdAt) && /* @__PURE__ */ (0, W.jsx)("small", {
													className: "bu-updated-label",
													title: Ui.format(new Date(n.updatedAt)),
													children: "Updated"
												})
											] })]
										}),
										n.management && e.management && t.managementEnabled ? /* @__PURE__ */ (0, W.jsx)(cr, {
											entry: n,
											callbacks: {
												...e.management,
												manage: vt
											},
											current: e.current,
											canEdit: ft,
											locked: Me || Re || A || !!U,
											loadRichEditor: e.loadRichEditor,
											resolveImage: (t) => fn(n.attachments, t, e.social?.previewAttachment),
											onReceipt: yt,
											children: a
										}) : a,
										/* @__PURE__ */ (0, W.jsx)(nr, { people: n.mentions }),
										!!n.attachments?.length && /* @__PURE__ */ (0, W.jsx)(Sn, {
											files: n.attachments,
											onDownload: e.downloadAttachment
										}),
										n.social && e.social && /* @__PURE__ */ (0, W.jsx)(sr, {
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
											canPost: ft,
											authorNames: e.authorNames,
											actorId: e.actorId,
											current: e.current,
											onSummary: (e, t) => St(n.id, e, t)
										}),
										e.scheduling && e.boardId && e.itemId && /* @__PURE__ */ (0, W.jsx)("div", {
											className: "bu-card-reminder",
											children: /* @__PURE__ */ (0, W.jsx)(er, {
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
												onReceipt: () => Ye((e) => e + 1)
											})
										}),
										ge?.id === n.id && /* @__PURE__ */ (0, W.jsx)("p", {
											role: "status",
											className: "bu-feedback",
											children: ge.message
										})
									]
								}, n.id);
							})
						}),
						t.paged && t.hasMore && /* @__PURE__ */ (0, W.jsxs)("div", {
							className: "bu-state",
							children: [/* @__PURE__ */ (0, W.jsx)("button", {
								className: "bu-secondary",
								type: "button",
								disabled: Re || Me || A || !!U,
								onClick: Dt,
								children: Re ? "Loading earlier updates…" : Be ? "Retry earlier updates" : "Load earlier updates"
							}), Be && /* @__PURE__ */ (0, W.jsx)("p", {
								role: "status",
								children: "Earlier updates could not be loaded. Your current history and draft are unchanged."
							})]
						})
					] }) : /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-state",
						children: [/* @__PURE__ */ (0, W.jsx)("h3", { children: "Updates unavailable" }), /* @__PURE__ */ (0, W.jsx)("p", { children: "Signed updates are not available for this item." })]
					}) : /* @__PURE__ */ (0, W.jsxs)("div", {
						className: "bu-state",
						role: "status",
						"aria-live": "polite",
						children: [/* @__PURE__ */ (0, W.jsx)("span", {
							className: "bu-skeleton",
							"aria-hidden": "true"
						}), /* @__PURE__ */ (0, W.jsx)("p", { children: "Loading signed updates…" })]
					})
				})
			]
		})
	] });
}
// frontend/board/collaboration/ui/BoardUpdateFeed.tsx
var qi = new Intl.DateTimeFormat("en-PH", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Manila"
}), Ji = [
	["all", "All updates"],
	["subscribed", "Subscribed"],
	["unread", "Unread"],
	["mentioned", "Mentioned"],
	["bookmarked", "Bookmarked"],
	["scheduled", "Scheduled & reminders"]
];
function Yi({ row: e, props: t, busy: n, mark: r, summarize: i, follow: a }) {
	let o = (0, D.useMemo)(() => t.actions?.(e), [
		t.actions,
		e.id,
		e.boardId,
		e.itemId,
		e.canPost
	]);
	return /* @__PURE__ */ (0, W.jsxs)("li", {
		className: "bu-card bu-workspace-feed-card",
		"data-feed-update": e.id,
		children: [
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-card-header",
				children: [
					/* @__PURE__ */ (0, W.jsx)("span", {
						className: "bu-avatar",
						"aria-hidden": "true",
						children: e.authorName.split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase()
					}),
					/* @__PURE__ */ (0, W.jsxs)("div", { children: [/* @__PURE__ */ (0, W.jsx)("strong", { children: e.authorName }), /* @__PURE__ */ (0, W.jsx)("time", { children: qi.format(new Date(e.createdAt)) })] }),
					e.bookmarked && /* @__PURE__ */ (0, W.jsx)(oe, {
						size: 16,
						"aria-label": "Bookmarked"
					})
				]
			}),
			/* @__PURE__ */ (0, W.jsxs)("button", {
				className: "bu-feed-location",
				type: "button",
				onClick: () => t.open(e.boardId, e.itemId, e.id),
				children: [
					e.boardName,
					" / ",
					e.itemTitle
				]
			}),
			e.richContent ? /* @__PURE__ */ (0, W.jsx)(vn, {
				document: e.richContent.document,
				body: e.body,
				resolveImage: (t) => fn(e.attachments, t, o?.preview)
			}) : /* @__PURE__ */ (0, W.jsx)("p", {
				className: "bu-body",
				children: e.body
			}),
			/* @__PURE__ */ (0, W.jsx)(nr, { people: e.mentions }),
			!!e.attachments?.length && o && /* @__PURE__ */ (0, W.jsx)(Sn, {
				files: e.attachments,
				onDownload: o.download
			}),
			e.social && o && t.actorId && t.loadRichEditor && /* @__PURE__ */ (0, W.jsx)(sr, {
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
			/* @__PURE__ */ (0, W.jsxs)("div", {
				className: "bu-feed-actions",
				children: [
					/* @__PURE__ */ (0, W.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						onClick: () => t.open(e.boardId, e.itemId, e.id),
						children: [/* @__PURE__ */ (0, W.jsx)($e, { size: 16 }), " Open update"]
					}),
					typeof e.itemSubscription == "boolean" && t.subscribeItem && /* @__PURE__ */ (0, W.jsxs)("button", {
						className: "bu-secondary",
						type: "button",
						"aria-pressed": e.itemSubscription,
						disabled: n,
						onClick: () => a(e, !e.itemSubscription),
						children: [
							e.itemSubscription ? /* @__PURE__ */ (0, W.jsx)(ne, { size: 16 }) : /* @__PURE__ */ (0, W.jsx)(ie, { size: 16 }),
							" ",
							e.itemSubscription ? "Unfollow item" : "Follow item"
						]
					}),
					/* @__PURE__ */ (0, W.jsxs)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: n,
						onClick: () => r(e, !e.read),
						children: [
							/* @__PURE__ */ (0, W.jsx)(fe, { size: 16 }),
							" ",
							e.read ? "Mark unread" : "Mark read"
						]
					})
				]
			})
		]
	});
}
function Xi(e) {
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
	async function I(n, r) {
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
	let L = l?.interactive === !0;
	return /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
		/* @__PURE__ */ (0, W.jsxs)("header", {
			className: "bu-header",
			children: [
				/* @__PURE__ */ (0, W.jsx)("button", {
					ref: k,
					type: "button",
					className: "bu-icon",
					"aria-label": "Close Update Feed",
					onClick: e.close,
					children: /* @__PURE__ */ (0, W.jsx)(Nt, { size: 20 })
				}),
				/* @__PURE__ */ (0, W.jsx)("h2", {
					id: "board-update-feed-title",
					children: "Update Feed"
				}),
				L && l.unreadCount !== void 0 && /* @__PURE__ */ (0, W.jsx)("span", {
					className: "bu-feed-badge",
					"aria-live": "polite",
					"aria-label": l.unreadCount + " unread updates",
					children: l.unreadCount
				}),
				/* @__PURE__ */ (0, W.jsx)("button", {
					className: "bu-icon",
					type: "button",
					"aria-label": "Refresh Update Feed",
					disabled: y,
					onClick: () => v((e) => e + 1),
					children: /* @__PURE__ */ (0, W.jsx)(ht, { size: 18 })
				})
			]
		}),
		/* @__PURE__ */ (0, W.jsx)("nav", {
			className: "bu-feed-tabs",
			"aria-label": "Update Feed filters",
			children: Ji.filter(([e]) => e !== "subscribed" || L).map(([e, r]) => /* @__PURE__ */ (0, W.jsxs)("button", {
				className: "bu-secondary",
				type: "button",
				"aria-pressed": t === e,
				disabled: y,
				onClick: () => n(e),
				children: [
					e === "scheduled" && /* @__PURE__ */ (0, W.jsx)(he, { size: 16 }),
					" ",
					r
				]
			}, e))
		}),
		L && t !== "scheduled" && /* @__PURE__ */ (0, W.jsxs)("div", {
			className: "bu-feed-controls",
			children: [
				/* @__PURE__ */ (0, W.jsxs)("label", { children: ["Board ", /* @__PURE__ */ (0, W.jsxs)("select", {
					"aria-label": "Filter by Board",
					value: s ?? "",
					disabled: y || p,
					onChange: (e) => c(e.target.value || null),
					children: [/* @__PURE__ */ (0, W.jsx)("option", {
						value: "",
						children: "All accessible Boards"
					}), l.boards?.map((e) => /* @__PURE__ */ (0, W.jsxs)("option", {
						value: e.id,
						children: [
							e.name,
							" (",
							e.unreadCount,
							")"
						]
					}, e.id))]
				})] }),
				/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					"aria-expanded": d,
					disabled: y,
					onClick: () => f((e) => !e),
					children: [/* @__PURE__ */ (0, W.jsx)(xt, { size: 16 }), " Feed settings"]
				}),
				/* @__PURE__ */ (0, W.jsxs)("button", {
					type: "button",
					className: "bu-secondary",
					disabled: y || p || !l.filterUnreadCount || l.filterUnreadCount === "0",
					onClick: () => void P(),
					children: [/* @__PURE__ */ (0, W.jsx)(ue, { size: 16 }), " Mark all as read"]
				})
			]
		}),
		L && d && t !== "scheduled" && /* @__PURE__ */ (0, W.jsxs)("section", {
			className: "bu-feed-settings",
			"aria-label": "Board subscriptions",
			children: [/* @__PURE__ */ (0, W.jsx)("p", { children: "Follow Boards in your personal feed. Access stays unchanged." }), l.boards?.map((e) => /* @__PURE__ */ (0, W.jsxs)("label", { children: [/* @__PURE__ */ (0, W.jsx)("input", {
				type: "checkbox",
				checked: e.subscribed,
				disabled: y || p,
				onChange: () => void F(e)
			}), e.name] }, e.id))]
		}),
		/* @__PURE__ */ (0, W.jsx)("div", {
			className: "bu-scroll",
			children: t === "scheduled" ? /* @__PURE__ */ (0, W.jsx)(tr, {
				callbacks: e.schedules,
				openUpdate: e.open,
				refreshKey: _
			}) : p ? /* @__PURE__ */ (0, W.jsx)("div", {
				className: "bu-state",
				role: "status",
				children: "Loading signed Update Feed…"
			}) : /* @__PURE__ */ (0, W.jsxs)(W.Fragment, { children: [
				h && /* @__PURE__ */ (0, W.jsxs)("div", {
					role: "status",
					className: "bu-state",
					children: [h, /* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						onClick: () => v((e) => e + 1),
						children: "Retry"
					})]
				}),
				C && /* @__PURE__ */ (0, W.jsx)("p", {
					role: "status",
					className: "bu-feedback",
					children: C
				}),
				x && /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-feed-undo",
					role: "status",
					children: ["Update marked as read. ", /* @__PURE__ */ (0, W.jsx)("button", {
						type: "button",
						className: "bu-secondary",
						disabled: y,
						onClick: () => void N(x, !1),
						children: "Undo"
					})]
				}),
				!r.length && !h ? /* @__PURE__ */ (0, W.jsxs)("div", {
					className: "bu-state bu-empty",
					children: [
						/* @__PURE__ */ (0, W.jsx)($e, { size: 32 }),
						/* @__PURE__ */ (0, W.jsxs)("h3", { children: [
							"No ",
							t === "all" ? "" : t + " ",
							"updates"
						] }),
						/* @__PURE__ */ (0, W.jsx)("p", { children: "Updates from Boards you can access appear here." })
					]
				}) : /* @__PURE__ */ (0, W.jsx)("ol", {
					className: "bu-feed",
					children: r.map((t) => /* @__PURE__ */ (0, W.jsx)(Yi, {
						row: t,
						props: e,
						busy: y,
						mark: (e, t) => void N(e, t),
						summarize: A,
						follow: (e, t) => void I(e, t)
					}, t.id))
				}),
				a && /* @__PURE__ */ (0, W.jsx)("button", {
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
function Zi(e, t) {
	let n = (0, Lt.createRoot)(e);
	return (0, It.flushSync)(() => n.render(/* @__PURE__ */ (0, W.jsx)(Wt, { ...t }))), e.dataset.boardInlineReactReady = "true", () => {
		n.unmount(), delete e.dataset.boardInlineReactReady;
	};
}
function Qi(e, t) {
	let n = (0, Lt.createRoot)(e);
	return (0, It.flushSync)(() => n.render(/* @__PURE__ */ (0, W.jsx)(Ki, { ...t }))), () => n.unmount();
}
function K(e, t) {
	let n = (0, Lt.createRoot)(e);
	return (0, It.flushSync)(() => n.render(/* @__PURE__ */ (0, W.jsx)(Xi, { ...t }))), () => n.unmount();
}
export { Zi as mountBoardInlineReact, K as mountBoardUpdateFeedReact, Qi as mountBoardUpdatesReact };
