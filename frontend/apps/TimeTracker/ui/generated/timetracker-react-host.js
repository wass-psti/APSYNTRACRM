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
	var S = x.prototype = new b();
	S.constructor = x, _(S, y.prototype), S.isPureReactComponent = !0;
	var C = Array.isArray;
	function ee() {}
	var w = {
		H: null,
		A: null,
		T: null,
		S: null
	}, T = Object.prototype.hasOwnProperty;
	function E(e, n, r) {
		var i = r.ref;
		return {
			$$typeof: t,
			type: e,
			key: n,
			ref: i === void 0 ? null : i,
			props: r
		};
	}
	function D(e, t) {
		return E(e.type, t, e.props);
	}
	function te(e) {
		return typeof e == "object" && !!e && e.$$typeof === t;
	}
	function O(e) {
		var t = {
			"=": "=0",
			":": "=2"
		};
		return "$" + e.replace(/[=:]/g, function(e) {
			return t[e];
		});
	}
	var k = /\/+/g;
	function ne(e, t) {
		return typeof e == "object" && e && e.key != null ? O("" + e.key) : t.toString(36);
	}
	function re(e) {
		switch (e.status) {
			case "fulfilled": return e.value;
			case "rejected": throw e.reason;
			default: switch (typeof e.status == "string" ? e.then(ee, ee) : (e.status = "pending", e.then(function(t) {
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
		if (c) return o = o(e), c = a === "" ? "." + ne(e, 0) : a, C(o) ? (i = "", c != null && (i = c.replace(k, "$&/") + "/"), ie(o, r, i, "", function(e) {
			return e;
		})) : o != null && (te(o) && (o = D(o, i + (o.key == null || e && e.key === o.key ? "" : ("" + o.key).replace(k, "$&/") + "/") + c)), r.push(o)), 1;
		c = 0;
		var l = a === "" ? "." : a + ":";
		if (C(e)) for (var u = 0; u < e.length; u++) a = e[u], s = l + ne(a, u), c += ie(a, r, i, s, o);
		else if (u = h(e), typeof u == "function") for (e = u.call(e), u = 0; !(a = e.next()).done;) a = a.value, s = l + ne(a, u++), c += ie(a, r, i, s, o);
		else if (s === "object") {
			if (typeof e.then == "function") return ie(re(e), r, i, a, o);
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
		var t = w.T, n = {};
		n.types = t === null ? null : t.types, w.T = n;
		try {
			var r = e(), i = w.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(ee, se);
		} catch (e) {
			se(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), w.T = t;
		}
	}
	function le(e) {
		var t = w.T;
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
			if (!te(e)) throw Error("React.Children.only expected to receive a single React element child.");
			return e;
		}
	};
	e.Activity = f, e.Children = ue, e.Component = y, e.Fragment = r, e.Profiler = a, e.PureComponent = x, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = w, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return w.H.useMemoCache(e);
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
		if (t != null) for (a in t.key !== void 0 && (i = "" + t.key), t) !T.call(t, a) || a === "key" || a === "__self" || a === "__source" || a === "ref" && t.ref === void 0 || (r[a] = t[a]);
		var a = arguments.length - 2;
		if (a === 1) r.children = n;
		else if (1 < a) {
			for (var o = Array(a), s = 0; s < a; s++) o[s] = arguments[s + 2];
			r.children = o;
		}
		return E(e.type, i, r);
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
		if (t != null) for (r in t.key !== void 0 && (a = "" + t.key), t) T.call(t, r) && r !== "key" && r !== "__self" && r !== "__source" && (i[r] = t[r]);
		var o = arguments.length - 2;
		if (o === 1) i.children = n;
		else if (1 < o) {
			for (var s = Array(o), c = 0; c < o; c++) s[c] = arguments[c + 2];
			i.children = s;
		}
		if (e && e.defaultProps) for (r in o = e.defaultProps, o) i[r] === void 0 && (i[r] = o[r]);
		return E(e, a, i);
	}, e.createRef = function() {
		return { current: null };
	}, e.forwardRef = function(e) {
		return {
			$$typeof: c,
			render: e
		};
	}, e.isValidElement = te, e.lazy = function(e) {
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
		return w.H.useCacheRefresh();
	}, e.use = function(e) {
		return w.H.use(e);
	}, e.useActionState = function(e, t, n) {
		return w.H.useActionState(e, t, n);
	}, e.useCallback = function(e, t) {
		return w.H.useCallback(e, t);
	}, e.useContext = function(e) {
		return w.H.useContext(e);
	}, e.useDebugValue = function() {}, e.useDeferredValue = function(e, t) {
		return w.H.useDeferredValue(e, t);
	}, e.useEffect = function(e, t) {
		return w.H.useEffect(e, t);
	}, e.useEffectEvent = function(e) {
		return w.H.useEffectEvent(e);
	}, e.useId = function() {
		return w.H.useId();
	}, e.useImperativeHandle = function(e, t, n) {
		return w.H.useImperativeHandle(e, t, n);
	}, e.useInsertionEffect = function(e, t) {
		return w.H.useInsertionEffect(e, t);
	}, e.useLayoutEffect = function(e, t) {
		return w.H.useLayoutEffect(e, t);
	}, e.useMemo = function(e, t) {
		return w.H.useMemo(e, t);
	}, e.useOptimistic = function(e, t) {
		return w.H.useOptimistic(e, t);
	}, e.useReducer = function(e, t, n) {
		return w.H.useReducer(e, t, n);
	}, e.useRef = function(e) {
		return w.H.useRef(e);
	}, e.useState = function(e) {
		return w.H.useState(e);
	}, e.useSyncExternalStore = function(e, t, n) {
		return w.H.useSyncExternalStore(e, t, n);
	}, e.useTransition = function() {
		return w.H.useTransition();
	}, e.version = "19.3.1";
})), n = /* @__PURE__ */ e(((e, n) => {
	n.exports = t();
})), r = /* @__PURE__ */ e(((e) => {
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
})), i = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = r();
})), a = /* @__PURE__ */ e(((e) => {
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
			if (n(c) !== null) m = !0, S || (S = !0, D());
			else {
				var t = n(l);
				t !== null && k(x, t.startTime - e);
			}
		}
	}
	var S = !1, C = -1, ee = 5, w = -1;
	function T() {
		return g ? !0 : !(e.unstable_now() - w < ee);
	}
	function E() {
		if (g = !1, S) {
			var t = e.unstable_now();
			w = t;
			var i = !0;
			try {
				a: {
					m = !1, h && (h = !1, v(C), C = -1), p = !0;
					var a = f;
					try {
						b: {
							for (b(t), d = n(c); d !== null && !(d.expirationTime > t && T());) {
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
								u !== null && k(x, u.startTime - t), i = !1;
							}
						}
						break a;
					} finally {
						d = null, f = a, p = !1;
					}
					i = void 0;
				}
			} finally {
				i ? D() : S = !1;
			}
		}
	}
	var D;
	if (typeof y == "function") D = function() {
		y(E);
	};
	else if (typeof MessageChannel < "u") {
		var te = new MessageChannel(), O = te.port2;
		te.port1.onmessage = E, D = function() {
			O.postMessage(null);
		};
	} else D = function() {
		_(E, 0);
	};
	function k(t, n) {
		C = _(function() {
			t(e.unstable_now());
		}, n);
	}
	e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e.unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority = 2, e.unstable_cancelCallback = function(e) {
		e.callback = null;
	}, e.unstable_forceFrameRate = function(e) {
		0 > e || 125 < e ? console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported") : ee = 0 < e ? Math.floor(1e3 / e) : 5;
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
		}, a > o ? (r.sortIndex = a, t(l, r), n(c) === null && r === n(l) && (h ? (v(C), C = -1) : h = !0, k(x, a - o))) : (r.sortIndex = s, t(c, r), m || p || (m = !0, S || (S = !0, D()))), r;
	}, e.unstable_shouldYield = T, e.unstable_wrapCallback = function(e) {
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
})), o = /* @__PURE__ */ e(((e, t) => {
	t.exports = a();
})), s = /* @__PURE__ */ e(((e) => {
	var t = o(), r = n(), a = i();
	function s(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function c(e) {
		return !(!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11);
	}
	function l(e) {
		for (var t = e, n = t; n && !n.alternate;) t = n, t.flags & 4098 && (e = t.return), n = t.return;
		for (; t.return;) t = t.return;
		return t.tag === 3 ? e : null;
	}
	function u(e) {
		if (e.tag === 13) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function d(e) {
		if (e.tag === 31) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate, e !== null && (t = e.memoizedState)), t !== null) return t.dehydrated;
		}
		return null;
	}
	function f(e) {
		if (l(e) !== e) throw Error(s(188));
	}
	function p(e) {
		var t = e.alternate;
		if (!t) {
			if (t = l(e), t === null) throw Error(s(188));
			return t === e ? e : null;
		}
		for (var n = e, r = t;;) {
			var i = n.return;
			if (i === null) break;
			var a = i.alternate;
			if (a === null) {
				if (r = i.return, r !== null) {
					n = r;
					continue;
				}
				break;
			}
			if (i.child === a.child) {
				for (a = i.child; a;) {
					if (a === n) return f(i), e;
					if (a === r) return f(i), t;
					a = a.sibling;
				}
				throw Error(s(188));
			}
			if (n.return !== r.return) n = i, r = a;
			else {
				for (var o = !1, c = i.child; c;) {
					if (c === n) {
						o = !0, n = i, r = a;
						break;
					}
					if (c === r) {
						o = !0, r = i, n = a;
						break;
					}
					c = c.sibling;
				}
				if (!o) {
					for (c = a.child; c;) {
						if (c === n) {
							o = !0, n = a, r = i;
							break;
						}
						if (c === r) {
							o = !0, r = a, n = i;
							break;
						}
						c = c.sibling;
					}
					if (!o) throw Error(s(189));
				}
			}
			if (n.alternate !== r) throw Error(s(190));
		}
		if (n.tag !== 3) throw Error(s(188));
		return n.stateNode.current === n ? e : t;
	}
	function m(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e;
		for (e = e.child; e !== null;) {
			if (t = m(e), t !== null) return t;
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
			default: throw Error(s(559));
		}
	}
	var x = null, S = null;
	function C(e, t, n) {
		return e === n || e === t && (x = e, !0);
	}
	function ee(e, t, n) {
		return e === n ? (S = e, !1) : e === t && (S !== null && (x = e), !0);
	}
	function w(e) {
		if (e === null) return null;
		do
			e = e === null ? null : e.return;
		while (e && e.tag !== 5 && e.tag !== 27 && e.tag !== 3);
		return e || null;
	}
	function T(e, t, n) {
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
	var E = Object.assign, D = Symbol.for("react.element"), te = Symbol.for("react.transitional.element"), O = Symbol.for("react.portal"), k = Symbol.for("react.fragment"), ne = Symbol.for("react.strict_mode"), re = Symbol.for("react.profiler"), ie = Symbol.for("react.consumer"), ae = Symbol.for("react.context"), oe = Symbol.for("react.forward_ref"), se = Symbol.for("react.suspense"), ce = Symbol.for("react.suspense_list"), le = Symbol.for("react.memo"), ue = Symbol.for("react.lazy"), de = Symbol.for("react.activity"), fe = Symbol.for("react.legacy_hidden"), pe = Symbol.for("react.memo_cache_sentinel"), me = Symbol.for("react.view_transition"), A = Symbol.for("react.recoverable"), he = Symbol.iterator;
	function j(e) {
		return typeof e != "object" || !e ? null : (e = he && e[he] || e["@@iterator"], typeof e == "function" ? e : null);
	}
	var ge = Symbol.for("react.client.reference");
	function M(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === ge ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case k: return "Fragment";
			case re: return "Profiler";
			case ne: return "StrictMode";
			case se: return "Suspense";
			case ce: return "SuspenseList";
			case de: return "Activity";
			case me: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case O: return "Portal";
			case ae: return e.displayName || "Context";
			case ie: return (e._context.displayName || "Context") + ".Consumer";
			case oe:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "", e === "" ? "ForwardRef" : "ForwardRef(" + e + ")"), e;
			case le: return t = e.displayName || null, t === null ? M(e.type) || "Memo" : t;
			case ue:
				t = e._payload, e = e._init;
				try {
					return M(e(t));
				} catch {}
		}
		return null;
	}
	var N = Array.isArray, P = r.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, F = a.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, _e = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, ve = [], ye = -1;
	function be(e) {
		return { current: e };
	}
	function xe(e) {
		0 > ye || (e.current = ve[ye], ve[ye] = null, ye--);
	}
	function I(e, t) {
		ye++, ve[ye] = e.current, e.current = t;
	}
	var Se = be(null), Ce = be(null), we = be(null), Te = be(null);
	function Ee(e, t) {
		switch (I(we, t), I(Ce, e), I(Se, null), t.nodeType) {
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
		xe(Se), I(Se, e);
	}
	function De() {
		xe(Se), xe(Ce), xe(we);
	}
	function L(e) {
		var t = e.memoizedState;
		t !== null && (sh._currentValue = t.memoizedState, I(Te, e)), t = Se.current;
		var n = dp(t, e.type);
		t !== n && (I(Ce, e), I(Se, n));
	}
	function Oe(e) {
		Ce.current === e && (xe(Se), xe(Ce)), Te.current === e && (xe(Te), sh._currentValue = _e);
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
	var Ie = Object.prototype.hasOwnProperty, Le = t.unstable_scheduleCallback, Re = t.unstable_cancelCallback, ze = t.unstable_shouldYield, Be = t.unstable_requestPaint, Ve = t.unstable_now, He = t.unstable_getCurrentPriorityLevel, Ue = t.unstable_ImmediatePriority, We = t.unstable_UserBlockingPriority, Ge = t.unstable_NormalPriority, Ke = t.unstable_LowPriority, qe = t.unstable_IdlePriority, Je = t.log, Ye = t.unstable_setDisableYieldValue, Xe = null, Ze = null;
	function Qe(e) {
		if (typeof Je == "function" && Ye(e), Ze && typeof Ze.setStrictMode == "function") try {
			Ze.setStrictMode(Xe, e);
		} catch {}
	}
	var $e = Math.clz32 ? Math.clz32 : nt, et = Math.log, tt = Math.LN2;
	function nt(e) {
		return e >>>= 0, e === 0 ? 32 : 31 - (et(e) / tt | 0) | 0;
	}
	var rt = 256, it = 262144, at = 4194304;
	function ot(e) {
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
	function st(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 134217727;
		return s === 0 ? (s = r & ~a, s === 0 ? o === 0 ? n || (n = r & ~e, n !== 0 && (i = ot(n))) : i = ot(o) : i = ot(s)) : (r = s & ~a, r === 0 ? (o &= s, o === 0 ? n || (n = s & ~e, n !== 0 && (i = ot(n))) : i = ot(o)) : i = ot(r)), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function ct(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function R(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - $e(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function lt(e, t) {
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
	function ut() {
		var e = at;
		return at <<= 1, !(at & 62914560) && (at = 4194304), e;
	}
	function dt(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function ft(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function pt(e, t, n, r, i, a) {
		var o = e.pendingLanes;
		e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
		var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
		for (n = o & ~n; 0 < n;) {
			var u = 31 - $e(n), d = 1 << u;
			s[u] = 0, c[u] = -1;
			var f = l[u];
			if (f !== null) for (l[u] = null, u = 0; u < f.length; u++) {
				var p = f[u];
				p !== null && (p.lane &= -536870913);
			}
			n &= ~d;
		}
		r !== 0 && mt(e, r, 0), a !== 0 && i === 0 && e.tag !== 0 && (e.suspendedLanes |= a & ~(o & ~t));
	}
	function mt(e, t, n) {
		e.pendingLanes |= t, e.suspendedLanes &= ~t;
		var r = 31 - $e(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 1073741824 | n & 261930;
	}
	function ht(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - $e(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function gt(e, t) {
		var n = t & -t;
		return n = n & 42 ? 1 : _t(n), (n & (e.suspendedLanes | t)) === 0 ? n : 0;
	}
	function _t(e) {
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
	function vt(e) {
		return e &= -e, 2 < e ? 8 < e ? e & 134217727 ? 32 : 268435456 : 8 : 2;
	}
	function yt() {
		var e = F.p;
		return e === 0 ? (e = window.event, e === void 0 ? 32 : Ch(e.type)) : e;
	}
	function bt(e, t) {
		var n = F.p;
		try {
			return F.p = e, t();
		} finally {
			F.p = n;
		}
	}
	var xt = Math.random().toString(36).slice(2), St = "__reactFiber$" + xt, Ct = "__reactProps$" + xt, wt = "__reactContainer$" + xt, Tt = "__reactEvents$" + xt, Et = "__reactListeners$" + xt, Dt = "__reactHandles$" + xt, Ot = "__reactResources$" + xt, kt = "__reactMarker$" + xt, At = "__reactLoad$" + xt;
	function jt(e) {
		delete e[St], delete e[Ct], delete e[Et], delete e[Dt];
	}
	function Mt(e) {
		var t;
		if (t = e[St]) return t;
		for (var n = e.parentNode; n;) {
			if (t = n[wt] || n[St]) {
				if (n = t.alternate, t.child !== null || n !== null && n.child !== null) for (e = fm(e); e !== null;) {
					if (n = e[St]) return n;
					e = fm(e);
				}
				return t;
			}
			e = n, n = e.parentNode;
		}
		return null;
	}
	function Nt(e) {
		if (e = e[St] || e[wt]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function Pt(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(s(33));
	}
	function Ft(e) {
		var t = e[Ot];
		return t ||= e[Ot] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		}, t;
	}
	function It(e) {
		e[kt] = !0;
	}
	function Lt(e) {
		e[At] = void 0;
	}
	var Rt = /* @__PURE__ */ new Set(), zt = {};
	function Bt(e, t) {
		Vt(e, t), Vt(e + "Capture", t);
	}
	function Vt(e, t) {
		for (zt[e] = t, e = 0; e < t.length; e++) Rt.add(t[e]);
	}
	var Ht = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), Ut = {}, Wt = {};
	function Gt(e) {
		return Ie.call(Wt, e) ? !0 : Ie.call(Ut, e) ? !1 : Ht.test(e) ? Wt[e] = !0 : (Ut[e] = !0, !1);
	}
	var z = !1;
	function Kt() {
		var e = z;
		return z = !1, e;
	}
	function qt(e, t, n) {
		if (Gt(t)) {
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
	function Jt(e, t, n) {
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
	function Yt(e, t, n, r) {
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
	function Xt(e) {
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
	function Zt(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function Qt(e, t, n) {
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
	function $t(e) {
		if (!e._valueTracker) {
			var t = Zt(e) ? "checked" : "value";
			e._valueTracker = Qt(e, t, "" + e[t]);
		}
	}
	function en(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = Zt(e) ? e.checked ? "true" : "false" : e.value), e = r, e !== n && (t.setValue(e), !0);
	}
	var tn = /[\n"\\]/g;
	function nn(e) {
		return e.replace(tn, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function rn(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + Xt(t)) : e.value !== "" + Xt(t) && (e.value = "" + Xt(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : on(e, Xt(n)) : o === "number" && e.value == t ? on(e, Xt(e.value)) : on(e, Xt(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + Xt(s) : e.removeAttribute("name");
	}
	function an(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				$t(e);
				return;
			}
			n = n == null ? "" : "" + Xt(n), t = t == null ? n : "" + Xt(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), $t(e);
	}
	function on(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function sn(e, t, n, r) {
		if (e = e.options, t) {
			t = {};
			for (var i = 0; i < n.length; i++) t["$" + n[i]] = !0;
			for (n = 0; n < e.length; n++) i = t.hasOwnProperty("$" + e[n].value), e[n].selected !== i && (e[n].selected = i), i && r && (e[n].defaultSelected = !0);
		} else {
			for (n = "" + Xt(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function cn(e, t, n) {
		t != null && (t = "" + Xt(t), t !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + Xt(n);
	}
	function ln(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(s(92));
				if (N(r)) {
					if (1 < r.length) throw Error(s(93));
					r = r[0];
				}
				n = r;
			}
			n ??= "", t = n;
		}
		n = Xt(t), e.defaultValue = n, r = e.textContent, r === n && r !== "" && r !== null && (e.value = r), $t(e);
	}
	function un(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var dn = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function fn(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || dn.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function pn(e, t, n) {
		if (t != null && typeof t != "object") throw Error(s(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", z = !0);
			for (var i in t) r = t[i], t.hasOwnProperty(i) && n[i] !== r && (fn(e, i, r), z = !0);
		} else for (var a in t) t.hasOwnProperty(a) && fn(e, a, t[a]);
	}
	function mn(e) {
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
	var hn = /* @__PURE__ */ new Map([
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
	]), gn = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function _n(e) {
		return gn.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function vn() {}
	var yn = null;
	function bn(e) {
		return e = e.target || e.srcElement || window, e.correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var xn = null, Sn = null;
	function Cn(e) {
		var t = Nt(e);
		if (t && (e = t.stateNode)) {
			var n = e[Ct] || null;
			a: switch (e = t.stateNode, t.type) {
				case "input":
					if (rn(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + nn("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var i = r[Ct] || null;
								if (!i) throw Error(s(90));
								rn(r, i.value, i.defaultValue, i.defaultValue, i.checked, i.defaultChecked, i.type, i.name);
							}
						}
						for (t = 0; t < n.length; t++) r = n[t], r.form === e.form && en(r);
					}
					break a;
				case "textarea":
					cn(e, n.value, n.defaultValue);
					break a;
				case "select": t = n.value, t != null && sn(e, !!n.multiple, t, !1);
			}
		}
	}
	var wn = !1;
	function Tn(e, t, n) {
		if (wn) return e(t, n);
		wn = !0;
		try {
			return e(t);
		} finally {
			if (wn = !1, (xn !== null || Sn !== null) && (zd(), xn && (t = xn, e = Sn, Sn = xn = null, Cn(t), e))) for (t = 0; t < e.length; t++) Cn(e[t]);
		}
	}
	function En(e, t) {
		var n = e.stateNode;
		if (n === null) return null;
		var r = n[Ct] || null;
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
		if (n && typeof n != "function") throw Error(s(231, t, typeof n));
		return n;
	}
	var Dn = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, On = !1;
	if (Dn) try {
		var kn = {};
		Object.defineProperty(kn, "passive", { get: function() {
			On = !0;
		} }), window.addEventListener("test", kn, kn), window.removeEventListener("test", kn, kn);
	} catch {
		On = !1;
	}
	var An = null, jn = null, Mn = null;
	function Nn() {
		if (Mn) return Mn;
		var e, t = jn, n = t.length, r, i = "value" in An ? An.value : An.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return Mn = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function Pn(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode, e === 0 && t === 13 && (e = 13)) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function Fn() {
		return !0;
	}
	function In() {
		return !1;
	}
	function Ln(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? Fn : In, this.isPropagationStopped = In, this;
		}
		return E(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = Fn);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = Fn);
			},
			persist: function() {},
			isPersistent: Fn
		}), t;
	}
	var Rn = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, zn = Ln(Rn), Bn = E({}, Rn, {
		view: 0,
		detail: 0
	}), Vn = Ln(Bn), Hn, Un, Wn, Gn = E({}, Bn, {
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
		getModifierState: nr,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== Wn && (Wn && e.type === "mousemove" ? (Hn = e.screenX - Wn.screenX, Un = e.screenY - Wn.screenY) : Un = Hn = 0, Wn = e), Hn);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : Un;
		}
	}), Kn = Ln(Gn), qn = Ln(E({}, Gn, { dataTransfer: 0 })), Jn = Ln(E({}, Bn, { relatedTarget: 0 })), Yn = Ln(E({}, Rn, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), Xn = Ln(E({}, Rn, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), Zn = Ln(E({}, Rn, { data: 0 })), Qn = {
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
	}, $n = {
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
	}, er = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function tr(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = er[e]) ? !!t[e] : !1;
	}
	function nr() {
		return tr;
	}
	var rr = Ln(E({}, Bn, {
		key: function(e) {
			if (e.key) {
				var t = Qn[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = Pn(e), e === 13 ? "Enter" : String.fromCharCode(e)) : e.type === "keydown" || e.type === "keyup" ? $n[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: nr,
		charCode: function(e) {
			return e.type === "keypress" ? Pn(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? Pn(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), ir = Ln(E({}, Gn, {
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
	})), ar = Ln(E({}, Rn, { submitter: 0 })), or = Ln(E({}, Bn, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: nr
	})), sr = Ln(E({}, Rn, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), cr = Ln(E({}, Gn, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), lr = Ln(E({}, Rn, {
		newState: 0,
		oldState: 0,
		source: 0
	})), ur = [
		9,
		13,
		27,
		32
	], dr = Dn && "CompositionEvent" in window, fr = null;
	Dn && "documentMode" in document && (fr = document.documentMode);
	var pr = Dn && "TextEvent" in window && !fr, mr = Dn && (!dr || fr && 8 < fr && 11 >= fr), hr = " ", gr = !1;
	function _r(e, t) {
		switch (e) {
			case "keyup": return ur.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function vr(e) {
		return e = e.detail, typeof e == "object" && "data" in e ? e.data : null;
	}
	var yr = !1;
	function br(e, t) {
		switch (e) {
			case "compositionend": return vr(t);
			case "keypress": return t.which === 32 ? (gr = !0, hr) : null;
			case "textInput": return e = t.data, e === hr && gr ? null : e;
			default: return null;
		}
	}
	function xr(e, t) {
		if (yr) return e === "compositionend" || !dr && _r(e, t) ? (e = Nn(), Mn = jn = An = null, yr = !1, e) : null;
		switch (e) {
			case "paste": return null;
			case "keypress":
				if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
					if (t.char && 1 < t.char.length) return t.char;
					if (t.which) return String.fromCharCode(t.which);
				}
				return null;
			case "compositionend": return mr && t.locale !== "ko" ? null : t.data;
			default: return null;
		}
	}
	var Sr = {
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
	function Cr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!Sr[e.type] : t === "textarea";
	}
	function wr(e, t, n, r) {
		xn ? Sn ? Sn.push(r) : Sn = [r] : xn = r, t = Jf(t, "onChange"), 0 < t.length && (n = new zn("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var Tr = null, Er = null;
	function Dr(e) {
		Vf(e, 0);
	}
	function Or(e) {
		if (en(Pt(e))) return e;
	}
	function kr(e, t) {
		if (e === "change") return t;
	}
	var Ar = !1;
	if (Dn) {
		var jr;
		if (Dn) {
			var Mr = "oninput" in document;
			if (!Mr) {
				var Nr = document.createElement("div");
				Nr.setAttribute("oninput", "return;"), Mr = typeof Nr.oninput == "function";
			}
			jr = Mr;
		} else jr = !1;
		Ar = jr && (!document.documentMode || 9 < document.documentMode);
	}
	function Pr() {
		Tr && (Tr.detachEvent("onpropertychange", Fr), Er = Tr = null);
	}
	function Fr(e) {
		if (e.propertyName === "value" && Or(Er)) {
			var t = [];
			wr(t, Er, e, bn(e)), Tn(Dr, t);
		}
	}
	function Ir(e, t, n) {
		e === "focusin" ? (Pr(), Tr = t, Er = n, Tr.attachEvent("onpropertychange", Fr)) : e === "focusout" && Pr();
	}
	function Lr(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return Or(Er);
	}
	function Rr(e, t) {
		if (e === "click") return Or(t);
	}
	function zr(e, t) {
		if (e === "input" || e === "change") return Or(t);
	}
	function Br(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	}
	var Vr = typeof Object.is == "function" ? Object.is : Br;
	function Hr(e, t) {
		if (Vr(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!Ie.call(t, i) || !Vr(e[i], t[i])) return !1;
		}
		return !0;
	}
	function Ur(e) {
		if (e ||= typeof document < "u" ? document : void 0, e === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function Wr(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function Gr(e, t) {
		var n = Wr(e);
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
			n = Wr(n);
		}
	}
	function Kr(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? Kr(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function qr(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = Ur(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = Ur(e.document);
		}
		return t;
	}
	function Jr(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var Yr = Dn && "documentMode" in document && 11 >= document.documentMode, Xr = null, Zr = null, Qr = null, $r = !1;
	function ei(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		$r || Xr == null || Xr !== Ur(r) || (r = Xr, "selectionStart" in r && Jr(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), Qr && Hr(Qr, r) || (Qr = r, r = Jf(Zr, "onSelect"), 0 < r.length && (t = new zn("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = Xr)));
	}
	function ti(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var ni = {
		animationend: ti("Animation", "AnimationEnd"),
		animationiteration: ti("Animation", "AnimationIteration"),
		animationstart: ti("Animation", "AnimationStart"),
		transitionrun: ti("Transition", "TransitionRun"),
		transitionstart: ti("Transition", "TransitionStart"),
		transitioncancel: ti("Transition", "TransitionCancel"),
		transitionend: ti("Transition", "TransitionEnd")
	}, ri = {}, ii = {};
	Dn && (ii = document.createElement("div").style, "AnimationEvent" in window || (delete ni.animationend.animation, delete ni.animationiteration.animation, delete ni.animationstart.animation), "TransitionEvent" in window || delete ni.transitionend.transition);
	function ai(e) {
		if (ri[e]) return ri[e];
		if (!ni[e]) return e;
		var t = ni[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in ii) return ri[e] = t[n];
		return e;
	}
	var oi = ai("animationend"), si = ai("animationiteration"), ci = ai("animationstart"), li = ai("transitionrun"), ui = ai("transitionstart"), di = ai("transitioncancel"), fi = ai("transitionend"), pi = /* @__PURE__ */ new Map(), mi = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	mi.push("scrollEnd");
	function hi(e, t) {
		pi.set(e, t), Bt(t, [e]);
	}
	var gi = 0;
	function _i(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = bd.identifierPrefix;
		var n = gi++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function vi(e) {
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
	function yi(e, t) {
		return e = vi(e), t = vi(t), t == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var bi = typeof reportError == "function" ? reportError : function(e) {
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
	}, B = [], xi = 0, Si = 0;
	function Ci() {
		for (var e = xi, t = Si = xi = 0; t < e;) {
			var n = B[t];
			B[t++] = null;
			var r = B[t];
			B[t++] = null;
			var i = B[t];
			B[t++] = null;
			var a = B[t];
			if (B[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && Di(n, i, a);
		}
	}
	function wi(e, t, n, r) {
		B[xi++] = e, B[xi++] = t, B[xi++] = n, B[xi++] = r, Si |= r, e.lanes |= r, e = e.alternate, e !== null && (e.lanes |= r);
	}
	function Ti(e, t, n, r) {
		return wi(e, t, n, r), Oi(e);
	}
	function Ei(e, t) {
		return wi(e, null, null, t), Oi(e);
	}
	function Di(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, r = a.alternate, r !== null && (r.childLanes |= n), a.tag === 22 && (e = a.stateNode, e === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - $e(n), e = a.hiddenUpdates, r = e[i], r === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function Oi(e) {
		if (50 < kd) throw kd = 0, Ad = null, Error(s(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var ki = {};
	function Ai(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function ji(e, t, n, r) {
		return new Ai(e, t, n, r);
	}
	function Mi(e) {
		return e = e.prototype, !(!e || !e.isReactComponent);
	}
	function Ni(e, t) {
		var n = e.alternate;
		return n === null ? (n = ji(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 1206910976, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function Pi(e, t) {
		e.flags &= 1206910978;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function Fi(e, t, n, r, i, a) {
		var o = 0;
		if (r = e, typeof r == "function") Mi(r) && (o = 1);
		else if (typeof r == "string") o = qm(e, n, Se.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else a: switch (r) {
			case de: return e = ji(31, n, t, i), e.elementType = de, e.lanes = a, e;
			case k: return Ii(n.children, i, a, t);
			case ne:
				o = 8, i |= 24;
				break;
			case re: return e = ji(12, n, t, i | 2), e.elementType = re, e.lanes = a, e;
			case se: return e = ji(13, n, t, i), e.elementType = se, e.lanes = a, e;
			case ce: return e = ji(19, n, t, i), e.elementType = ce, e.lanes = a, e;
			case fe:
			case me: return e = i | 32, e = ji(30, n, t, e), e.elementType = me, e.lanes = a, e.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}, e;
			default:
				if (typeof r == "object" && r) switch (r.$$typeof) {
					case ae:
						o = 10;
						break a;
					case ie:
						o = 9;
						break a;
					case oe:
						o = 11;
						break a;
					case le:
						o = 14;
						break a;
					case ue:
						o = 16, r = null;
						break a;
				}
				o = 29, n = Error(s(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = ji(o, n, t, i), t.elementType = e, t.type = r, t.lanes = a, t;
	}
	function Ii(e, t, n, r) {
		return e = ji(7, e, r, t), e.lanes = n, e;
	}
	function Li(e, t, n) {
		return e = ji(6, e, null, t), e.lanes = n, e;
	}
	function Ri(e) {
		var t = ji(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function zi(e, t, n) {
		return t = ji(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var Bi = /* @__PURE__ */ new WeakMap();
	function Vi(e, t) {
		if (typeof e == "object" && e) {
			var n = Bi.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: Fe(t)
			}, Bi.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: Fe(t)
		};
	}
	var Hi = [], Ui = 0, Wi = null, Gi = 0, Ki = [], qi = 0, Ji = null, Yi = 1, Xi = "";
	function Zi(e, t) {
		Hi[Ui++] = Gi, Hi[Ui++] = Wi, Wi = e, Gi = t;
	}
	function Qi(e, t, n) {
		Ki[qi++] = Yi, Ki[qi++] = Xi, Ki[qi++] = Ji, Ji = e;
		var r = Yi;
		e = Xi;
		var i = 32 - $e(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - $e(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, Yi = 1 << 32 - $e(t) + i | n << i | r, Xi = a + e;
		} else Yi = 1 << a | n << i | r, Xi = e;
	}
	function $i(e) {
		e.return !== null && (Zi(e, 1), Qi(e, 1, 0));
	}
	function ea(e) {
		for (; e === Wi;) Wi = Hi[--Ui], Hi[Ui] = null, Gi = Hi[--Ui], Hi[Ui] = null;
		for (; e === Ji;) Ji = Ki[--qi], Ki[qi] = null, Xi = Ki[--qi], Ki[qi] = null, Yi = Ki[--qi], Ki[qi] = null;
	}
	function ta(e, t) {
		Ki[qi++] = Yi, Ki[qi++] = Xi, Ki[qi++] = Ji, Yi = t.id, Xi = t.overflow, Ji = e;
	}
	var na = null, V = null, H = !1, ra = null, ia = !1, aa = Error(s(519));
	function oa(e) {
		throw fa(Vi(Error(s(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), aa;
	}
	function sa(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[St] = e, t[Ct] = r, n) {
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
				Q("invalid", t), an(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				Q("invalid", t);
				break;
			case "textarea": Q("invalid", t), ln(t, r.value, r.defaultValue, r.children);
		}
		n = r.children, typeof n != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || ep(t.textContent, n) ? (r.popover != null && (Q("beforetoggle", t), Q("toggle", t)), r.onScroll != null && Q("scroll", t), r.onScrollEnd != null && Q("scrollend", t), r.onClick != null && (t.onclick = vn), t = !0) : t = !1, t || oa(e, !0);
	}
	function ca(e) {
		for (na = e.return; na;) switch (na.tag) {
			case 5:
			case 31:
			case 13:
				ia = !1;
				return;
			case 27:
			case 3:
				ia = !0;
				return;
			default: na = na.return;
		}
	}
	function la(e) {
		if (e !== na) return !1;
		if (!H) return ca(e), H = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || pp(e.type, e.memoizedProps)), n = !n), n && V && oa(e), ca(e), t === 13) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(s(317));
			V = dm(e);
		} else if (t === 31) {
			if (e = e.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(s(317));
			V = dm(e);
		} else t === 27 ? (t = V, Sp(e.type) ? (e = um, um = null, V = e) : V = t) : V = na ? lm(e.stateNode.nextSibling) : null;
		return !0;
	}
	function ua() {
		V = na = null, H = !1;
	}
	function da() {
		var e = ra;
		return e !== null && (fd === null ? fd = e : fd.push.apply(fd, e), ra = null), e;
	}
	function fa(e) {
		ra === null ? ra = [e] : ra.push(e);
	}
	var pa = be(null), ma = null, ha = null;
	function ga(e, t, n) {
		I(pa, t._currentValue), t._currentValue = n;
	}
	function _a(e) {
		e._currentValue = pa.current, xe(pa);
	}
	function va(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function ya(e, t, n, r) {
		var i = e.child;
		for (i !== null && (i.return = e); i !== null;) {
			var a = i.dependencies;
			if (a !== null) {
				var o = i.child;
				a = a.firstContext;
				a: for (; a !== null;) {
					var c = a;
					a = i;
					for (var l = 0; l < t.length; l++) if (c.context === t[l]) {
						a.lanes |= n, c = a.alternate, c !== null && (c.lanes |= n), va(a.return, n, e), r || (o = null);
						break a;
					}
					a = c.next;
				}
			} else if (i.tag === 18) {
				if (o = i.return, o === null) throw Error(s(341));
				o.lanes |= n, a = o.alternate, a !== null && (a.lanes |= n), va(o, n, e), o = null;
			} else i.tag === 13 && i.memoizedState !== null && i.memoizedState.dehydrated === null ? (i.lanes |= n, o = i.alternate, o !== null && (o.lanes |= n), va(i.return, n, e), o = i.child, o = o === null ? null : o.sibling) : o = i.child;
			if (o !== null) o.return = i;
			else for (o = i; o !== null;) {
				if (o === e) {
					o = null;
					break;
				}
				if (i = o.sibling, i !== null) {
					i.return = o.return, o = i;
					break;
				}
				o = o.return;
			}
			i = o;
		}
	}
	function ba(e, t, n, r) {
		e = null;
		for (var i = t, a = !1; i !== null;) {
			if (!a) {
				if (i.flags & 524288) a = !0;
				else if (i.flags & 262144) break;
			}
			if (i.tag === 10) {
				var o = i.alternate;
				if (o === null) throw Error(s(387));
				if (o = o.memoizedProps, o !== null) {
					var c = i.type;
					Vr(i.pendingProps.value, o.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (i === Te.current) {
				if (o = i.alternate, o === null) throw Error(s(387));
				o.memoizedState.memoizedState !== i.memoizedState.memoizedState && (e === null ? e = [sh] : e.push(sh));
			}
			i = i.return;
		}
		return e !== null && ya(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function xa(e) {
		for (e = e.firstContext; e !== null;) {
			if (!Vr(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function Sa(e) {
		ma = e, ha = null, e = e.dependencies, e !== null && (e.firstContext = null);
	}
	function Ca(e) {
		return Ta(ma, e);
	}
	function wa(e, t) {
		return ma === null && Sa(e), Ta(e, t);
	}
	function Ta(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, ha === null) {
			if (e === null) throw Error(s(308));
			ha = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else ha = ha.next = t;
		return n;
	}
	var Ea = typeof AbortController < "u" ? AbortController : function() {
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
	}, Da = t.unstable_scheduleCallback, Oa = t.unstable_NormalPriority, ka = {
		$$typeof: ae,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function Aa() {
		return {
			controller: new Ea(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function ja(e) {
		e.refCount--, e.refCount === 0 && Da(Oa, function() {
			e.controller.abort();
		});
	}
	function Ma(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var Na = null;
	function Pa(e) {
		var t = e.transitionTypes;
		return e.transitionTypes = null, t;
	}
	var Fa = null, Ia = 0, La = 0, Ra = null;
	function za(e, t) {
		if (Fa === null) {
			var n = Fa = [];
			Ia = 0, La = Pf(), Ra = {
				status: "pending",
				value: void 0,
				then: function(e) {
					n.push(e);
				}
			};
		}
		return Ia++, t.then(Ba, Ba), t;
	}
	function Ba() {
		if (--Ia === 0 && (Na = null, Fa !== null)) {
			Ra !== null && (Ra.status = "fulfilled");
			var e = Fa;
			Fa = null, La = 0, Ra = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function Va(e, t) {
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
	var Ha = P.S;
	P.S = function(e, t) {
		if (hd = Ve(), typeof t == "object" && t && typeof t.then == "function" && za(e, t), Na !== null) for (var n = bf; n !== null;) Ma(n, Na), n = n.next;
		if (n = e.types, n !== null) {
			for (var r = bf; r !== null;) Ma(r, n), r = r.next;
			if (La !== 0) {
				r = Na, r === null && (r = Na = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		Ha !== null && Ha(e, t);
	};
	var Ua = be(null);
	function Wa() {
		var e = Ua.current;
		return e === null ? q.pooledCache : e;
	}
	function Ga(e, t) {
		t === null ? I(Ua, Ua.current) : I(Ua, t.pool);
	}
	function Ka() {
		var e = Wa();
		return e === null ? null : {
			parent: ka._currentValue,
			pool: e
		};
	}
	var qa = Error(s(460)), Ja = Error(s(474)), Ya = Error(s(542)), Xa = { then: function() {} };
	function Za(e) {
		return e = e.status, e === "fulfilled" || e === "rejected";
	}
	function Qa(e, t, n) {
		switch (n = e[n], n === void 0 ? e.push(t) : n !== t && (t.then(vn, vn), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, no(e), e === void 0 && !("reason" in t) ? Error(s(600)) : e;
			default:
				if (typeof t.status == "string") t.then(vn, vn);
				else {
					if (e = q, e !== null && 100 < e.shellSuspendCounter) throw Error(s(482));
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
					case "rejected": throw e = t.reason, no(e), e;
				}
				throw eo = t, qa;
		}
	}
	function $a(e) {
		try {
			var t = e._init;
			return t(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? (eo = e, qa) : e;
		}
	}
	var eo = null;
	function to() {
		if (eo === null) throw Error(s(459));
		var e = eo;
		return eo = null, e;
	}
	function no(e) {
		if (e === qa || e === Ya) throw Error(s(483));
	}
	var ro = null, io = 0;
	function ao(e) {
		var t = io;
		return io += 1, ro === null && (ro = []), Qa(ro, e, t);
	}
	function oo(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function so(e, t) {
		throw t.$$typeof === D ? Error(s(525)) : (e = Object.prototype.toString.call(t), Error(s(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function co(e) {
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
			return e = Ni(e, t), e.index = 0, e.sibling = null, e;
		}
		function a(t, n, r) {
			return t.index = r, e ? (r = t.alternate, r === null ? (t.flags |= 134217730, n) : (r = r.index, r < n ? (t.flags |= 2, n) : r)) : (t.flags |= 1048576, n);
		}
		function o(t) {
			return e && t.alternate === null && (t.flags |= 134217730), t;
		}
		function c(e, t, n, r) {
			return t === null || t.tag !== 6 ? (t = Li(n, e.mode, r), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function l(e, t, n, r) {
			var a = n.type;
			return a === k ? (e = d(e, t, n.props.children, r, n.key), oo(e, n), e) : t !== null && (t.elementType === a || typeof a == "object" && a && a.$$typeof === ue && $a(a) === t.type) ? (t = i(t, n.props), oo(t, n), t.return = e, t) : (t = Fi(n.type, n.key, n.props, null, e.mode, r), oo(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? (t = zi(n, e.mode, r), t.return = e, t) : (t = i(t, n.children || []), t.return = e, t);
		}
		function d(e, t, n, r, a) {
			return t === null || t.tag !== 7 ? (t = Ii(n, e.mode, r, a), t.return = e, t) : (t = i(t, n), t.return = e, t);
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = Li("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case te: return n = Fi(t.type, t.key, t.props, null, e.mode, n), oo(n, t), n.return = e, n;
					case O: return t = zi(t, e.mode, n), t.return = e, t;
					case ue: return t = $a(t), f(e, t, n);
				}
				if (N(t) || j(t)) return t = Ii(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, ao(t), n);
				if (t.$$typeof === ae) return f(e, wa(e, t), n);
				so(e, t);
			}
			return null;
		}
		function p(e, t, n, r) {
			var i = t === null ? null : t.key;
			if (typeof n == "string" && n !== "" || typeof n == "number" || typeof n == "bigint") return i === null ? c(e, t, "" + n, r) : null;
			if (typeof n == "object" && n) {
				switch (n.$$typeof) {
					case te: return n.key === i ? l(e, t, n, r) : null;
					case O: return n.key === i ? u(e, t, n, r) : null;
					case ue: return n = $a(n), p(e, t, n, r);
				}
				if (N(n) || j(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, ao(n), r);
				if (n.$$typeof === ae) return p(e, t, wa(e, n), r);
				so(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case te: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case O: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case ue: return r = $a(r), m(e, t, n, r, i);
				}
				if (N(r) || j(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, ao(r), i);
				if (r.$$typeof === ae) return m(e, t, n, wa(t, r), i);
				so(t, r);
			}
			return null;
		}
		function h(i, o, s, c) {
			for (var l = null, u = null, d = o, h = o = 0, g = null; d !== null && h < s.length; h++) {
				d.index > h ? (g = d, d = null) : g = d.sibling;
				var _ = p(i, d, s[h], c);
				if (_ === null) {
					d === null && (d = g);
					break;
				}
				e && d && _.alternate === null && t(i, d), o = a(_, o, h), u === null ? l = _ : u.sibling = _, u = _, d = g;
			}
			if (h === s.length) return n(i, d), H && Zi(i, h), l;
			if (d === null) {
				for (; h < s.length; h++) d = f(i, s[h], c), d !== null && (o = a(d, o, h), u === null ? l = d : u.sibling = d, u = d);
				return H && Zi(i, h), l;
			}
			for (d = r(d); h < s.length; h++) g = m(d, i, h, s[h], c), g !== null && (e && (_ = g.alternate, _ !== null && d.delete(_.key === null ? h : _.key)), o = a(g, o, h), u === null ? l = g : u.sibling = g, u = g);
			return e && d.forEach(function(e) {
				return t(i, e);
			}), H && Zi(i, h), l;
		}
		function g(i, o, c, l) {
			if (c == null) throw Error(s(151));
			for (var u = null, d = null, h = o, g = o = 0, _ = null, v = c.next(); h !== null && !v.done; g++, v = c.next()) {
				h.index > g ? (_ = h, h = null) : _ = h.sibling;
				var y = p(i, h, v.value, l);
				if (y === null) {
					h === null && (h = _);
					break;
				}
				e && h && y.alternate === null && t(i, h), o = a(y, o, g), d === null ? u = y : d.sibling = y, d = y, h = _;
			}
			if (v.done) return n(i, h), H && Zi(i, g), u;
			if (h === null) {
				for (; !v.done; g++, v = c.next()) v = f(i, v.value, l), v !== null && (o = a(v, o, g), d === null ? u = v : d.sibling = v, d = v);
				return H && Zi(i, g), u;
			}
			for (h = r(h); !v.done; g++, v = c.next()) v = m(h, i, g, v.value, l), v !== null && (e && (_ = v.alternate, _ !== null && h.delete(_.key === null ? g : _.key)), o = a(v, o, g), d === null ? u = v : d.sibling = v, d = v);
			return e && h.forEach(function(e) {
				return t(i, e);
			}), H && Zi(i, g), u;
		}
		function _(e, r, a, c) {
			if (typeof a == "object" && a && a.type === k && a.key === null && a.props.ref === void 0 && (a = a.props.children), typeof a == "object" && a) {
				switch (a.$$typeof) {
					case te:
						a: {
							for (var l = a.key; r !== null;) {
								if (r.key === l) {
									if (l = a.type, l === k) {
										if (r.tag === 7) {
											n(e, r.sibling), c = i(r, a.props.children), oo(c, a), c.return = e, e = c;
											break a;
										}
									} else if (r.elementType === l || typeof l == "object" && l && l.$$typeof === ue && $a(l) === r.type) {
										n(e, r.sibling), c = i(r, a.props), oo(c, a), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							a.type === k ? (c = Ii(a.props.children, e.mode, c, a.key), oo(c, a), c.return = e, e = c) : (c = Fi(a.type, a.key, a.props, null, e.mode, c), oo(c, a), c.return = e, e = c);
						}
						return o(e);
					case O:
						a: {
							for (l = a.key; r !== null;) {
								if (r.key === l) {
									if (r.tag === 4 && r.stateNode.containerInfo === a.containerInfo && r.stateNode.implementation === a.implementation) {
										n(e, r.sibling), c = i(r, a.children || []), c.return = e, e = c;
										break a;
									}
									n(e, r);
									break;
								}
								t(e, r), r = r.sibling;
							}
							c = zi(a, e.mode, c), c.return = e, e = c;
						}
						return o(e);
					case ue: return a = $a(a), _(e, r, a, c);
				}
				if (N(a)) return h(e, r, a, c);
				if (j(a)) {
					if (l = j(a), typeof l != "function") throw Error(s(150));
					return a = l.call(a), g(e, r, a, c);
				}
				if (typeof a.then == "function") return _(e, r, ao(a), c);
				if (a.$$typeof === ae) return _(e, r, wa(e, a), c);
				so(e, a);
			}
			return typeof a == "string" && a !== "" || typeof a == "number" || typeof a == "bigint" ? (a = "" + a, r !== null && r.tag === 6 ? (n(e, r.sibling), c = i(r, a), c.return = e, e = c) : (n(e, r), c = Li(a, e.mode, c), c.return = e, e = c), o(e)) : n(e, r);
		}
		return function(e, t, n, r) {
			try {
				io = 0;
				var i = _(e, t, n, r);
				return ro = null, i;
			} catch (t) {
				if (t === qa || t === Ya) throw t;
				var a = ji(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var lo = co(!0), uo = co(!1), fo = !1;
	function po(e) {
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
	function mo(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function ho(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function go(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, K & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = Oi(e), Di(e, null, n), t;
		}
		return wi(e, r, t, n), Oi(e);
	}
	function _o(e, t, n) {
		if (t = t.updateQueue, t !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ht(e, n);
		}
	}
	function vo(e, t) {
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
	var yo = !1;
	function bo() {
		if (yo) {
			var e = Ra;
			if (e !== null) throw e;
		}
	}
	function xo(e, t, n, r) {
		yo = !1;
		var i = e.updateQueue;
		fo = !1;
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
					f !== 0 && f === La && (yo = !0), u !== null && (u = u.next = {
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
								d = E({}, d, f);
								break a;
							case 2: fo = !0;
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
	function So(e, t) {
		if (typeof e != "function") throw Error(s(191, e));
		e.call(t);
	}
	function Co(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) So(n[e], t);
	}
	var wo = be(null), To = be(0);
	function Eo(e, t) {
		e = id, I(To, e), I(wo, t), id = e | t.baseLanes;
	}
	function Do() {
		I(To, id), I(wo, wo.current);
	}
	function Oo() {
		id = To.current, xe(wo), xe(To);
	}
	var ko = be(null), Ao = null;
	function jo(e) {
		var t = e.alternate;
		I(Io, Io.current & 1), I(ko, e), Ao === null && (t === null || wo.current !== null || t.memoizedState !== null) && (Ao = e);
	}
	function Mo(e) {
		I(Io, Io.current), I(ko, e), Ao === null && (Ao = e);
	}
	function No(e) {
		e.tag === 22 ? (I(Io, Io.current), I(ko, e), Ao === null && (Ao = e)) : Po();
	}
	function Po() {
		I(Io, Io.current), I(ko, ko.current);
	}
	function Fo(e) {
		xe(ko), Ao === e && (Ao = null), xe(Io);
	}
	var Io = be(0);
	function Lo(e, t) {
		I(ko, ko.current), I(Io, t);
	}
	function Ro(e) {
		xe(Io), xe(ko), Ao === e && (Ao = null);
	}
	function zo(e) {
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
	var Bo = 0, U = null, W = null, Vo = null, Ho = !1, Uo = !1, Wo = !1, Go = 0, Ko = 0, qo = null, Jo = 0;
	function Yo() {
		throw Error(s(321));
	}
	function Xo(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!Vr(e[n], t[n])) return !1;
		return !0;
	}
	function Zo(e, t, n, r, i, a) {
		return Bo = a, U = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, P.H = e === null || e.memoizedState === null ? mc : hc, Wo = !1, a = n(r, i), Wo = !1, Uo && (a = $o(t, n, r, i)), Qo(e), a;
	}
	function Qo(e) {
		P.H = pc;
		var t = W !== null && W.next !== null;
		if (Bo = 0, Vo = W = U = null, Ho = !1, Ko = 0, qo = null, t) throw Error(s(300));
		e === null || Mc || (e = e.dependencies, e !== null && xa(e) && (Mc = !0));
	}
	function $o(e, t, n, r) {
		U = e;
		var i = 0;
		do {
			if (Uo && (qo = null), Ko = 0, Uo = !1, 25 <= i) throw Error(s(301));
			if (i += 1, Vo = W = null, e.updateQueue != null) {
				var a = e.updateQueue;
				a.lastEffect = null, a.events = null, a.stores = null, a.memoCache != null && (a.memoCache.index = 0);
			}
			P.H = gc, a = t(n, r);
		} while (Uo);
		return a;
	}
	function es() {
		var e = P.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? ss(t) : t, e = e.useState()[0], (W === null ? null : W.memoizedState) !== e && (U.flags |= 1024), t;
	}
	function ts() {
		var e = Go !== 0;
		return Go = 0, e;
	}
	function ns(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function rs(e) {
		if (Ho) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			Ho = !1;
		}
		Bo = 0, Vo = W = U = null, Uo = !1, Ko = Go = 0, qo = null;
	}
	function is() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return Vo === null ? U.memoizedState = Vo = e : Vo = Vo.next = e, Vo;
	}
	function as() {
		if (W === null) {
			var e = U.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = W.next;
		var t = Vo === null ? U.memoizedState : Vo.next;
		if (t !== null) Vo = t, W = e;
		else {
			if (e === null) throw U.alternate === null ? Error(s(467)) : Error(s(310));
			W = e, e = {
				memoizedState: W.memoizedState,
				baseState: W.baseState,
				baseQueue: W.baseQueue,
				queue: W.queue,
				next: null
			}, Vo === null ? U.memoizedState = Vo = e : Vo = Vo.next = e;
		}
		return Vo;
	}
	function os() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function ss(e) {
		var t = Ko;
		return Ko += 1, qo === null && (qo = []), e = Qa(qo, e, t), t = U, (Vo === null ? t.memoizedState : Vo.next) === null && (t = t.alternate, P.H = t === null || t.memoizedState === null ? mc : hc), e;
	}
	function cs(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return ss(e);
			if (e.$$typeof === A) return;
			if (e.$$typeof === ae) return Ca(e);
		}
		throw Error(s(438, String(e)));
	}
	function ls(e) {
		var t = null, n = U.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = U.alternate;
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
		}, n === null && (n = os(), U.updateQueue = n), n.memoCache = t, n = t.data[t.index], n === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = pe;
		return t.index++, n;
	}
	function us(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function ds(e) {
		return fs(as(), W, e);
	}
	function fs(e, t, n) {
		var r = e.queue;
		if (r === null) throw Error(s(311));
		r.lastRenderedReducer = n;
		var i = e.baseQueue, a = r.pending;
		if (a !== null) {
			if (i !== null) {
				var o = i.next;
				i.next = a.next, a.next = o;
			}
			t.baseQueue = i = a, r.pending = null;
		}
		if (a = e.baseState, i === null) e.memoizedState = a;
		else {
			t = i.next;
			var c = o = null, l = null, u = t, d = !1;
			do {
				var f = u.lane & -536870913;
				if (f === u.lane ? (Bo & f) === f : (Y & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === La && (d = !0);
					else if ((Bo & p) === p) {
						u = u.next, p === La && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, o = a) : l = l.next = f, U.lanes |= p, od |= p;
					f = u.action, Wo && n(a, f), a = u.hasEagerState ? u.eagerState : n(a, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, o = a) : l = l.next = p, U.lanes |= f, od |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? o = a : l.next = c, !Vr(a, e.memoizedState) && (Mc = !0, d && (n = Ra, n !== null))) throw n;
			e.memoizedState = a, e.baseState = o, e.baseQueue = l, r.lastRenderedState = a;
		}
		return i === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function ps(e) {
		var t = as(), n = t.queue;
		if (n === null) throw Error(s(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, i = n.pending, a = t.memoizedState;
		if (i !== null) {
			n.pending = null;
			var o = i = i.next;
			do
				a = e(a, o.action), o = o.next;
			while (o !== i);
			Vr(a, t.memoizedState) || (Mc = !0), t.memoizedState = a, t.baseQueue === null && (t.baseState = a), n.lastRenderedState = a;
		}
		return [a, r];
	}
	function ms(e, t, n) {
		var r = U, i = as(), a = H;
		if (a) {
			if (n === void 0) throw Error(s(407));
			n = n();
		} else n = t();
		var o = !Vr((W || i).memoizedState, n);
		if (o && (i.memoizedState = n, Mc = !0), i = i.queue, zs(_s.bind(null, r, i, e), [e]), e = i.getSnapshot !== t || o || Vo !== null && !!(Vo.memoizedState.tag & 1), Ps(e ? 9 : 8, { destroy: void 0 }, gs.bind(null, r, i, n, t), null), e) {
			if (r.flags |= 2048, q === null) throw Error(s(349));
			a || Bo & 127 || hs(r, t, n);
		}
		return n;
	}
	function hs(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, t = U.updateQueue, t === null ? (t = os(), U.updateQueue = t, t.stores = [e]) : (n = t.stores, n === null ? t.stores = [e] : n.push(e));
	}
	function gs(e, t, n, r) {
		t.value = n, t.getSnapshot = r, vs(t) && ys(e);
	}
	function _s(e, t, n) {
		return n(function() {
			vs(t) && ys(e);
		});
	}
	function vs(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !Vr(e, n);
		} catch {
			return !0;
		}
	}
	function ys(e) {
		var t = Ei(e, 2);
		t !== null && Pd(t, e, 2);
	}
	function bs(e) {
		var t = is();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), Wo) {
				Qe(!0);
				try {
					n();
				} finally {
					Qe(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: us,
			lastRenderedState: e
		}, t;
	}
	function xs(e, t, n, r) {
		return e.baseState = n, fs(e, W, typeof r == "function" ? r : us);
	}
	function Ss(e, t, n, r, i) {
		if (uc(e)) throw Error(s(485));
		if (e = t.action, e !== null) {
			var a = {
				payload: i,
				action: e,
				next: null,
				isTransition: !0,
				status: "pending",
				value: null,
				reason: null,
				listeners: [],
				then: function(e) {
					a.listeners.push(e);
				}
			};
			P.T === null ? a.isTransition = !1 : n(!0), r(a), n = t.pending, n === null ? (a.next = t.pending = a, Cs(t, a)) : (a.next = n.next, t.pending = n.next = a);
		}
	}
	function Cs(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = P.T, o = {};
			o.types = a === null ? null : a.types, P.T = o;
			try {
				var s = n(i, r), c = P.S;
				c !== null && c(o, s), ws(e, t, s);
			} catch (n) {
				Es(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), P.T = a;
			}
		} else try {
			a = n(i, r), ws(e, t, a);
		} catch (n) {
			Es(e, t, n);
		}
	}
	function ws(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			Ts(e, t, n);
		}, function(n) {
			return Es(e, t, n);
		}) : Ts(e, t, n);
	}
	function Ts(e, t, n) {
		t.status = "fulfilled", t.value = n, Ds(t), e.state = n, t = e.pending, t !== null && (n = t.next, n === t ? e.pending = null : (n = n.next, t.next = n, Cs(e, n)));
	}
	function Es(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, Ds(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function Ds(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function Os(e, t) {
		return t;
	}
	function ks(e, t) {
		if (H) {
			var n = q.formState;
			if (n !== null) {
				a: {
					var r = U;
					if (H) {
						if (V) {
							b: {
								for (var i = V, a = ia; i.nodeType !== 8;) if (!a || (i = lm(i.nextSibling), i === null)) {
									i = null;
									break b;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								V = lm(i.nextSibling), r = i.data === "F!";
								break a;
							}
						}
						oa(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = is(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: Os,
			lastRenderedState: t
		}, n.queue = r, n = sc.bind(null, U, r), r.dispatch = n, r = bs(!1), a = lc.bind(null, U, !1, r.queue), r = is(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = Ss.bind(null, U, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function As(e) {
		return js(as(), W, e);
	}
	function js(e, t, n) {
		if (t = fs(e, t, Os)[0], e = ds(us)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = ss(t);
		} catch (e) {
			throw e === qa ? Ya : e;
		}
		else r = t;
		t = as();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (U.flags |= 2048, Ps(9, { destroy: void 0 }, Ms.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function Ms(e, t) {
		e.action = t;
	}
	function Ns(e) {
		var t = as(), n = W;
		if (n !== null) return js(t, n, e);
		as(), t = t.memoizedState, n = as();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function Ps(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, t = U.updateQueue, t === null && (t = os(), U.updateQueue = t), n = t.lastEffect, n === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function Fs() {
		return as().memoizedState;
	}
	function Is(e, t, n, r) {
		var i = is();
		U.flags |= e, i.memoizedState = Ps(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Ls(e, t, n, r) {
		var i = as();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		W !== null && r !== null && Xo(r, W.memoizedState.deps) ? i.memoizedState = Ps(t, a, n, r) : (U.flags |= e, i.memoizedState = Ps(1 | t, a, n, r));
	}
	function Rs(e, t) {
		Is(8390656, 8, e, t);
	}
	function zs(e, t) {
		Ls(2048, 8, e, t);
	}
	function Bs(e) {
		U.flags |= 4;
		var t = U.updateQueue;
		if (t === null) t = os(), U.updateQueue = t, t.events = [e];
		else {
			var n = t.events;
			n === null ? t.events = [e] : n.push(e);
		}
	}
	function Vs(e) {
		var t = as().memoizedState;
		return Bs({
			ref: t,
			nextImpl: e
		}), function() {
			if (K & 2) throw Error(s(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function Hs(e, t) {
		return Ls(4, 2, e, t);
	}
	function Us(e, t) {
		return Ls(4, 4, e, t);
	}
	function Ws(e, t) {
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
	function Gs(e, t, n) {
		n = n == null ? null : n.concat([e]), Ls(4, 4, Ws.bind(null, t, e), n);
	}
	function Ks() {}
	function qs(e, t) {
		var n = as();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && Xo(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function Js(e, t) {
		var n = as();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && Xo(t, r[1])) return r[0];
		if (r = e(), Wo) {
			Qe(!0);
			try {
				e();
			} finally {
				Qe(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function Ys(e, t, n) {
		return n === void 0 || Bo & 1073741824 && !(Y & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = Md(), U.lanes |= e, od |= e, n);
	}
	function Xs(e, t, n, r) {
		return Vr(n, t) ? n : wo.current === null ? !(Bo & 106) || Bo & 1073741824 && !(Y & 261930) ? (Mc = !0, e.memoizedState = n) : (e = Md(), U.lanes |= e, od |= e, t) : (e = Ys(e, n, r), Vr(e, t) || (Mc = !0), e);
	}
	function Zs(e, t, n, r, i) {
		var a = F.p;
		F.p = a !== 0 && 8 > a ? a : 8;
		var o = P.T, s = {};
		s.types = o === null ? null : o.types, P.T = s, lc(e, !1, t, n);
		try {
			var c = i(), l = P.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? cc(e, t, Va(c, r), jd(e)) : cc(e, t, r, jd(e));
		} catch (n) {
			cc(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, jd());
		} finally {
			F.p = a, o !== null && s.types !== null && (o.types = s.types), P.T = o;
		}
	}
	function Qs() {}
	function $s(e, t, n, r) {
		if (e.tag !== 5) throw Error(s(476));
		var i = ec(e).queue;
		Zs(e, i, t, _e, n === null ? Qs : function() {
			return tc(e), n(r);
		});
	}
	function ec(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: _e,
			baseState: _e,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: us,
				lastRenderedState: _e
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
				lastRenderedReducer: us,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, e = e.alternate, e !== null && (e.memoizedState = t), t;
	}
	function tc(e) {
		var t = ec(e);
		t.next === null && (t = e.alternate.memoizedState), cc(e, t.next.queue, {}, jd());
	}
	function nc() {
		return Ca(sh);
	}
	function rc() {
		return as().memoizedState;
	}
	function ic() {
		return as().memoizedState;
	}
	function ac(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = jd();
					e = ho(n);
					var r = go(t, e, n);
					r !== null && (Pd(r, t, n), _o(r, t, n)), t = { cache: Aa() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function oc(e, t, n) {
		var r = jd();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, uc(e) ? dc(t, n) : (n = Ti(e, t, n, r), n !== null && (Pd(n, e, r), fc(n, t, r)));
	}
	function sc(e, t, n) {
		cc(e, t, n, jd());
	}
	function cc(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (uc(e)) dc(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer, a !== null)) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, Vr(s, o)) return wi(e, t, i, 0), q === null && Ci(), !1;
			} catch {}
			if (n = Ti(e, t, i, r), n !== null) return Pd(n, e, r), fc(n, t, r), !0;
		}
		return !1;
	}
	function lc(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: Pf(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, uc(e)) {
			if (t) throw Error(s(479));
		} else t = Ti(e, n, r, 2), t !== null && Pd(t, e, 2);
	}
	function uc(e) {
		var t = e.alternate;
		return e === U || t !== null && t === U;
	}
	function dc(e, t) {
		Uo = Ho = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function fc(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, ht(e, n);
		}
	}
	var pc = {
		readContext: Ca,
		use: cs,
		useCallback: Yo,
		useContext: Yo,
		useEffect: Yo,
		useImperativeHandle: Yo,
		useLayoutEffect: Yo,
		useInsertionEffect: Yo,
		useMemo: Yo,
		useReducer: Yo,
		useRef: Yo,
		useState: Yo,
		useDebugValue: Yo,
		useDeferredValue: Yo,
		useTransition: Yo,
		useSyncExternalStore: Yo,
		useId: Yo,
		useHostTransitionStatus: Yo,
		useFormState: Yo,
		useActionState: Yo,
		useOptimistic: Yo,
		useMemoCache: Yo,
		useCacheRefresh: Yo,
		useEffectEvent: Yo
	}, mc = {
		readContext: Ca,
		use: cs,
		useCallback: function(e, t) {
			return is().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: Ca,
		useEffect: Rs,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Is(4194308, 4, Ws.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Is(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Is(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = is();
			t = t === void 0 ? null : t;
			var r = e();
			if (Wo) {
				Qe(!0);
				try {
					e();
				} finally {
					Qe(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = is();
			if (n !== void 0) {
				var i = n(t);
				if (Wo) {
					Qe(!0);
					try {
						n(t);
					} finally {
						Qe(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = oc.bind(null, U, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = is();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = bs(e);
			var t = e.queue, n = sc.bind(null, U, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: Ks,
		useDeferredValue: function(e, t) {
			return Ys(is(), e, t);
		},
		useTransition: function() {
			var e = bs(!1);
			return e = Zs.bind(null, U, e.queue, !0, !1), is().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = U, i = is();
			if (H) {
				if (n === void 0) throw Error(s(407));
				n = n();
			} else {
				if (n = t(), q === null) throw Error(s(349));
				Y & 127 || hs(r, t, n);
			}
			i.memoizedState = n;
			var a = {
				value: n,
				getSnapshot: t
			};
			return i.queue = a, Rs(_s.bind(null, r, a, e), [e]), r.flags |= 2048, Ps(9, { destroy: void 0 }, gs.bind(null, r, a, n, t), null), n;
		},
		useId: function() {
			var e = is(), t = q.identifierPrefix;
			if (H) {
				var n = Xi, r = Yi;
				n = (r & ~(1 << 32 - $e(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = Go++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = Jo++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: nc,
		useFormState: ks,
		useActionState: ks,
		useOptimistic: function(e) {
			var t = is();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = lc.bind(null, U, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: ls,
		useCacheRefresh: function() {
			return is().memoizedState = ac.bind(null, U);
		},
		useEffectEvent: function(e) {
			var t = is(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (K & 2) throw Error(s(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, hc = {
		readContext: Ca,
		use: cs,
		useCallback: qs,
		useContext: Ca,
		useEffect: zs,
		useImperativeHandle: Gs,
		useInsertionEffect: Hs,
		useLayoutEffect: Us,
		useMemo: Js,
		useReducer: ds,
		useRef: Fs,
		useState: function() {
			return ds(us);
		},
		useDebugValue: Ks,
		useDeferredValue: function(e, t) {
			return Xs(as(), W.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ds(us)[0], t = as().memoizedState;
			return [typeof e == "boolean" ? e : ss(e), t];
		},
		useSyncExternalStore: ms,
		useId: rc,
		useHostTransitionStatus: nc,
		useFormState: As,
		useActionState: As,
		useOptimistic: function(e, t) {
			return xs(as(), W, e, t);
		},
		useMemoCache: ls,
		useCacheRefresh: ic,
		useEffectEvent: Vs
	}, gc = {
		readContext: Ca,
		use: cs,
		useCallback: qs,
		useContext: Ca,
		useEffect: zs,
		useImperativeHandle: Gs,
		useInsertionEffect: Hs,
		useLayoutEffect: Us,
		useMemo: Js,
		useReducer: ps,
		useRef: Fs,
		useState: function() {
			return ps(us);
		},
		useDebugValue: Ks,
		useDeferredValue: function(e, t) {
			var n = as();
			return W === null ? Ys(n, e, t) : Xs(n, W.memoizedState, e, t);
		},
		useTransition: function() {
			var e = ps(us)[0], t = as().memoizedState;
			return [typeof e == "boolean" ? e : ss(e), t];
		},
		useSyncExternalStore: ms,
		useId: rc,
		useHostTransitionStatus: nc,
		useFormState: Ns,
		useActionState: Ns,
		useOptimistic: function(e, t) {
			var n = as();
			return W === null ? (n.baseState = e, [e, n.queue.dispatch]) : xs(n, W, e, t);
		},
		useMemoCache: ls,
		useCacheRefresh: ic,
		useEffectEvent: Vs
	};
	function _c(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : E({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var vc = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = jd(), i = ho(r);
			i.payload = t, n != null && (i.callback = n), t = go(e, i, r), t !== null && (Pd(t, e, r), _o(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = jd(), i = ho(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), t = go(e, i, r), t !== null && (Pd(t, e, r), _o(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = jd(), r = ho(n);
			r.tag = 2, t != null && (r.callback = t), t = go(e, r, n), t !== null && (Pd(t, e, n), _o(t, e, n));
		}
	};
	function yc(e, t, n, r, i, a, o) {
		return e = e.stateNode, typeof e.shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !Hr(n, r) || !Hr(i, a) : !0;
	}
	function bc(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && vc.enqueueReplaceState(t, t.state, null);
	}
	function xc(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = E({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function Sc(e) {
		bi(e);
	}
	function Cc(e) {
		console.error(e);
	}
	function wc(e) {
		bi(e);
	}
	function Tc(e, t) {
		try {
			var n = e.onUncaughtError;
			n(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function Ec(e, t, n) {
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
	function Dc(e, t, n) {
		return n = ho(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			Tc(e, t);
		}, n;
	}
	function Oc(e) {
		return e = ho(e), e.tag = 3, e;
	}
	function kc(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				Ec(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			Ec(t, n, r), typeof i != "function" && (vd === null ? vd = /* @__PURE__ */ new Set([this]) : vd.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function Ac(e, t, n, r, i) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if (t = n.alternate, t !== null && ba(t, n, i, !0), n = ko.current, n !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return Ao === null ? Kd() : n.alternate === null && ad === 0 && (ad = 3), n.flags &= -257, n.flags |= 65536, n.lanes = i, r === Xa ? n.flags |= 16384 : (t = n.updateQueue, t === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), mf(e, r, i)), !1;
					case 22: return n.flags |= 65536, r === Xa ? n.flags |= 16384 : (t = n.updateQueue, t === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue, n === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r)), mf(e, r, i)), !1;
				}
				throw Error(s(435, n.tag));
			}
			return mf(e, r, i), Kd(), !1;
		}
		if (H) return t = ko.current, t === null ? (r !== aa && (t = Error(s(423), { cause: r }), fa(Vi(t, n))), e = e.current.alternate, e.flags |= 65536, i &= -i, e.lanes |= i, r = Vi(r, n), i = Dc(e.stateNode, r, i), vo(e, i), ad !== 4 && (ad = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = i, r !== aa && (e = Error(s(422), { cause: r }), fa(Vi(e, n)))), !1;
		var a = Error(s(520), { cause: r });
		if (a = Vi(a, n), dd === null ? dd = [a] : dd.push(a), ad !== 4 && (ad = 2), t === null) return !0;
		r = Vi(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = i & -i, n.lanes |= e, e = Dc(n.stateNode, r, e), vo(n, e), !1;
				case 1:
					if (t = n.type, a = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || a !== null && typeof a.componentDidCatch == "function" && (vd === null || !vd.has(a)))) return n.flags |= 65536, i &= -i, n.lanes |= i, i = Oc(i), kc(i, e, n, r), vo(n, i), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var jc = Error(s(461)), Mc = !1;
	function Nc(e, t, n, r) {
		t.child = e === null ? uo(t, null, n, r) : lo(t, e.child, n, r);
	}
	function Pc(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return Sa(t), r = Zo(e, t, n, o, a, i), s = ts(), e !== null && !Mc ? (ns(e, t, i), cl(e, t, i)) : (H && s && $i(t), t.flags |= 1, Nc(e, t, r, i), t.child);
	}
	function Fc(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !Mi(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, Ic(e, t, a, r, i)) : (e = Fi(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !ll(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? Hr : n, n(o, r) && e.ref === t.ref) return cl(e, t, i);
		}
		return t.flags |= 1, e = Ni(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function Ic(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (Hr(a, r) && e.ref === t.ref) {
				if (Mc = !1, t.pendingProps = r = a, ll(e, i)) e.flags & 131072 && (Mc = !0);
				else return t.lanes = e.lanes, cl(e, t, i);
			}
		}
		return Wc(e, t, n, r, i);
	}
	function Lc(e, t, n, r) {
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
				return zc(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && Ga(t, a === null ? null : a.cachePool), a === null ? Do() : Eo(t, a), No(t);
			else return r = t.lanes = 536870912, zc(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && Ga(t, null), Do(), Po()) : (Ga(t, a.cachePool), Eo(t, a), Po(), t.memoizedState = null);
		return Nc(e, t, i, n), t.child;
	}
	function Rc(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function zc(e, t, n, r, i) {
		var a = Wa();
		return a = a === null ? null : {
			parent: ka._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && Ga(t, null), Do(), No(t), e !== null && ba(e, t, r, !0), t.childLanes = i, null;
	}
	function Bc(e, t) {
		return t = $c({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function Vc(e, t, n) {
		return lo(t, e.child, null, n), e = Bc(t, t.pendingProps), e.flags |= 2, Fo(t), t.memoizedState = null, e;
	}
	function Hc(e, t, n) {
		var r = t.pendingProps, i = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (H) {
				if (r.mode === "hidden") return e = Bc(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Rc(null, e);
				if (Mo(t), (e = V) ? (e = am(e, ia), e = e !== null && e.data === "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ji === null ? null : {
						id: Yi,
						overflow: Xi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ri(e), n.return = t, t.child = n, na = t, V = null)) : e = null, e === null) throw oa(t);
				return t.lanes = 536870912, null;
			}
			return Bc(t, r);
		}
		var a = e.memoizedState;
		if (a !== null) {
			var o = a.dehydrated;
			if (Mo(t), i) {
				if (t.flags & 256) t.flags &= -257, t = Vc(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(s(558));
			} else if (Mc || ba(e, t, n, !1), i = (n & e.childLanes) !== 0, Mc || i) {
				if (wo.current === null) {
					if (r = q, r !== null && (o = gt(r, n), o !== 0 && o !== a.retryLane)) throw a.retryLane = o, Ei(e, o), Pd(r, e, o), jc;
					Kd();
				}
				t = Vc(e, t, n);
			} else e = a.treeContext, V = lm(o.nextSibling), na = t, H = !0, ra = null, ia = !1, e !== null && ta(t, e), t = Bc(t, r), t.flags |= 134221824;
			return t;
		}
		return e = Ni(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function Uc(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(s(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function Wc(e, t, n, r, i) {
		return Sa(t), n = Zo(e, t, n, r, void 0, i), r = ts(), e !== null && !Mc ? (ns(e, t, i), cl(e, t, i)) : (H && r && $i(t), t.flags |= 1, Nc(e, t, n, i), t.child);
	}
	function Gc(e, t, n, r, i, a) {
		return Sa(t), t.updateQueue = null, n = $o(t, r, n, i), Qo(e), r = ts(), e !== null && !Mc ? (ns(e, t, a), cl(e, t, a)) : (H && r && $i(t), t.flags |= 1, Nc(e, t, n, a), t.child);
	}
	function Kc(e, t, n, r, i) {
		if (Sa(t), t.stateNode === null) {
			var a = ki, o = n.contextType;
			typeof o == "object" && o && (a = Ca(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = vc, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, po(t), o = n.contextType, a.context = typeof o == "object" && o ? Ca(o) : ki, a.state = t.memoizedState, o = n.getDerivedStateFromProps, typeof o == "function" && (_c(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && vc.enqueueReplaceState(a, a.state, null), xo(t, r, a, i), bo(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = xc(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = ki, typeof u == "object" && u && (o = Ca(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && bc(t, a, r, o), fo = !1;
			var f = t.memoizedState;
			a.state = f, xo(t, r, a, i), bo(), l = t.memoizedState, s || f !== l || fo ? (typeof d == "function" && (_c(t, n, d, r), l = t.memoizedState), (c = fo || yc(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, mo(e, t), o = t.memoizedProps, u = xc(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = ki, typeof l == "object" && l && (c = Ca(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && bc(t, a, r, c), fo = !1, f = t.memoizedState, a.state = f, xo(t, r, a, i), bo();
			var p = t.memoizedState;
			o !== d || f !== p || fo || e !== null && e.dependencies !== null && xa(e.dependencies) ? (typeof s == "function" && (_c(t, n, s, r), p = t.memoizedState), (u = fo || yc(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && xa(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, Uc(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = lo(t, e.child, null, i), t.child = lo(t, null, n, i)) : Nc(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = cl(e, t, i), e;
	}
	function qc(e, t, n, r) {
		return ua(), t.flags |= 256, Nc(e, t, n, r), t.child;
	}
	var Jc = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function Yc(e) {
		return {
			baseLanes: e,
			cachePool: Ka()
		};
	}
	function Xc(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= ld), e;
	}
	function Zc(e, t, n) {
		var r = t.pendingProps, i = !1, a = !!(t.flags & 128), o;
		if ((o = a) || (o = e !== null && e.memoizedState === null ? !1 : !!(Io.current & 2)), o && (i = !0, t.flags &= -129), o = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (H) {
				if (i ? jo(t) : Po(), (e = V) ? (e = am(e, ia), e = e !== null && e.data !== "&" ? e : null, e !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: Ji === null ? null : {
						id: Yi,
						overflow: Xi
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ri(e), n.return = t, t.child = n, na = t, V = null)) : e = null, e === null) throw oa(t);
				return t.lanes = sm(e) ? 32 : 536870912, null;
			}
			return a = r.children, r = r.fallback, i ? (Po(), i = t.mode, a = $c({
				mode: "hidden",
				children: a
			}, i), r = Ii(r, i, n, null), a.return = t, r.return = t, a.sibling = r, t.child = a, r = t.child, r.memoizedState = Yc(n), r.childLanes = Xc(e, o, n), t.memoizedState = Jc, Rc(null, r)) : (jo(t), Qc(t, a));
		}
		var s = e.memoizedState;
		if (s !== null) {
			var c = s.dehydrated;
			if (c !== null) return tl(e, t, a, o, r, c, s, n);
		}
		return i ? (Po(), i = r.fallback, a = t.mode, s = e.child, c = s.sibling, r = Ni(s, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = s.subtreeFlags & 1206910976, c === null ? (i = Ii(i, a, n, null), i.flags |= 2) : i = Ni(c, i), i.return = t, r.return = t, r.sibling = i, t.child = r, Rc(null, r), r = t.child, i = e.child.memoizedState, i === null ? i = Yc(n) : (a = i.cachePool, a === null ? a = Ka() : (s = ka._currentValue, a = a.parent === s ? a : {
			parent: s,
			pool: s
		}), i = {
			baseLanes: i.baseLanes | n,
			cachePool: a
		}), r.memoizedState = i, r.childLanes = Xc(e, o, n), t.memoizedState = Jc, Rc(e.child, r)) : (jo(t), n = e.child, e = n.sibling, n = Ni(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && (o = t.deletions, o === null ? (t.deletions = [e], t.flags |= 16) : o.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function Qc(e, t) {
		return t = $c({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function $c(e, t) {
		return e = ji(22, e, null, t), e.lanes = 0, e;
	}
	function el(e, t, n) {
		return lo(t, e.child, null, n), e = Qc(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function tl(e, t, n, r, i, a, o, c) {
		if (n) return t.flags & 256 ? (jo(t), t.flags &= -257, el(e, t, c)) : t.memoizedState === null ? (Po(), a = i.fallback, o = t.mode, i = $c({
			mode: "visible",
			children: i.children
		}, o), a = Ii(a, o, c, null), a.flags |= 2, i.return = t, a.return = t, i.sibling = a, t.child = i, lo(t, e.child, null, c), i = t.child, i.memoizedState = Yc(c), i.childLanes = Xc(e, r, c), t.memoizedState = Jc, Rc(null, i)) : (Po(), t.child = e.child, t.flags |= 128, null);
		if (jo(t), sm(a)) {
			if (r = a.nextSibling && a.nextSibling.dataset, r) var l = r.dgst;
			return r = l, r !== "" && (i = Error(s(419)), i.stack = "", i.digest = r, fa({
				value: i,
				source: null,
				stack: null
			})), el(e, t, c);
		}
		if (Mc || ba(e, t, c, !1), r = (c & e.childLanes) !== 0, Mc || r) {
			if (wo.current !== null) return el(e, t, c);
			if (r = q, r !== null && (i = gt(r, c), i !== 0 && i !== o.retryLane)) throw o.retryLane = i, Ei(e, i), Pd(r, e, i), jc;
			return om(a) || Kd(), el(e, t, c);
		}
		return om(a) ? (t.flags |= 192, t.child = e.child, null) : (e = o.treeContext, V = lm(a.nextSibling), na = t, H = !0, ra = null, ia = !1, e !== null && ta(t, e), t = Qc(t, i.children), t.flags |= 134221824, t);
	}
	function nl(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), va(e.return, t, n);
	}
	function rl(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && zo(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function il(e, t, n, r, i, a) {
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
	function al(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function ol(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = Io.current;
		if (t.flags & 128) return Lo(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, Lo(t, o), i === "backwards" && e !== null ? (al(e), Nc(e, t, r, n), al(e)) : Nc(e, t, r, n), r = H ? Gi : 0, !s && e !== null && e.flags & 128) a: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && nl(e, n, t);
			else if (e.tag === 19) nl(e, n, t);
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
				n = rl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, al(t)), il(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if (e = i.alternate, e !== null && zo(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				il(t, !0, n, null, a, r);
				break;
			case "together":
				il(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: n = rl(t.child), n === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), il(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function sl(e, t, n) {
		var r = t.pendingProps;
		return ga(t, t.type, r.value), Nc(e, t, r.children, n), t.child;
	}
	function cl(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), od |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (ba(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(s(153));
		if (t.child !== null) {
			for (e = t.child, n = Ni(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = Ni(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function ll(e, t) {
		return (e.lanes & t) !== 0 || (e = e.dependencies, !!(e !== null && xa(e)));
	}
	function ul(e, t, n) {
		switch (t.tag) {
			case 3:
				Ee(t, t.stateNode.containerInfo), ga(t, ka, e.memoizedState.cache), ua();
				break;
			case 27:
			case 5:
				L(t);
				break;
			case 4:
				Ee(t, t.stateNode.containerInfo);
				break;
			case 10:
				ga(t, t.type, t.memoizedProps.value);
				break;
			case 31:
				if (t.memoizedState !== null) return t.flags |= 128, Mo(t), null;
				break;
			case 13:
				var r = t.memoizedState;
				if (r !== null) {
					if (r.dehydrated !== null) return jo(t), t.flags |= 128, null;
					r = ba(e, t, n, !1);
					var i = t.child.childLanes;
					return r || (n & i) !== 0 ? Zc(e, t, n) : (jo(t), e = cl(e, t, n), e === null ? null : e.sibling);
				}
				jo(t);
				break;
			case 19:
				if (t.flags & 128) return ol(e, t, n);
				if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (ba(e, t, n, !1), (n & t.childLanes) !== 0), i) {
					if (r) return ol(e, t, n);
					t.flags |= 128;
				}
				if (i = t.memoizedState, i !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), Lo(t, Io.current), r) break;
				return null;
			case 22: return t.lanes = 0, Lc(e, t, n, t.pendingProps);
			case 24: ga(t, ka, e.memoizedState.cache);
		}
		return cl(e, t, n);
	}
	function dl(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) Mc = !0;
			else {
				if (!ll(e, n) && !(t.flags & 128)) return Mc = !1, ul(e, t, n);
				Mc = !!(e.flags & 131072);
			}
		} else Mc = !1, H && t.flags & 1048576 && Qi(t, Gi, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				a: {
					var r = t.pendingProps;
					if (e = $a(t.elementType), t.type = e, typeof e == "function") Mi(e) ? (r = xc(e, r), t.tag = 1, t = Kc(null, t, e, r, n)) : (t.tag = 0, t = Wc(null, t, e, r, n));
					else {
						if (e != null) {
							var i = e.$$typeof;
							if (i === oe) {
								t.tag = 11, t = Pc(null, t, e, r, n);
								break a;
							}
							if (i === le) {
								t.tag = 14, t = Fc(null, t, e, r, n);
								break a;
							}
							if (i === ae) {
								t.tag = 10, t.type = e, t = sl(null, t, n);
								break a;
							}
						}
						throw t = M(e) || e, Error(s(306, t, ""));
					}
				}
				return t;
			case 0: return Wc(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, i = xc(r, t.pendingProps), Kc(e, t, r, i, n);
			case 3:
				a: {
					if (Ee(t, t.stateNode.containerInfo), e === null) throw Error(s(387));
					r = t.pendingProps;
					var a = t.memoizedState;
					i = a.element, mo(e, t), xo(t, r, null, n);
					var o = t.memoizedState;
					if (r = o.cache, ga(t, ka, r), r !== a.cache && ya(t, [ka], n, !0), bo(), r = o.element, a.isDehydrated) {
						if (a = {
							element: r,
							isDehydrated: !1,
							cache: o.cache
						}, t.updateQueue.baseState = a, t.memoizedState = a, t.flags & 256) {
							t = qc(e, t, r, n);
							break a;
						}
						if (r !== i) {
							i = Vi(Error(s(424)), t), fa(i), t = qc(e, t, r, n);
							break a;
						}
						switch (e = t.stateNode.containerInfo, e.nodeType) {
							case 9:
								e = e.body;
								break;
							default: e = e.nodeName === "HTML" ? e.ownerDocument.body : e;
						}
						for (V = lm(e.firstChild), na = t, H = !0, ra = null, ia = !0, n = uo(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 134221824, n = n.sibling;
					} else {
						if (ua(), r === i) {
							t = cl(e, t, n);
							break a;
						}
						Nc(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return Uc(e, t), e === null ? (n = Nm(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : H || (t.stateNode = fp(t.type, t.pendingProps, we.current, t)) : t.memoizedState = Nm(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return L(t), e === null && H && (r = t.stateNode = hm(t.type, t.pendingProps, we.current), na = t, ia = !0, i = V, Sp(t.type) ? (um = i, V = lm(r.firstChild)) : V = i), Nc(e, t, t.pendingProps.children, n), Uc(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && H && ((i = r = V) && (r = rm(r, t.type, t.pendingProps, ia), r === null ? i = !1 : (t.stateNode = r, na = t, V = lm(r.firstChild), ia = !1, i = !0)), i || oa(t)), L(t), i = t.type, a = t.pendingProps, o = e === null ? null : e.memoizedProps, r = a.children, pp(i, a) ? r = null : o !== null && pp(i, o) && (t.flags |= 32), t.memoizedState !== null && (i = Zo(e, t, es, null, null, n), sh._currentValue = i), Uc(e, t), Nc(e, t, r, n), t.child;
			case 6: return e === null && H && ((e = n = V) && (n = im(n, t.pendingProps, ia), n === null ? e = !1 : (t.stateNode = n, na = t, V = null, e = !0)), e || oa(t)), null;
			case 13: return Zc(e, t, n);
			case 4: return Ee(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = lo(t, null, r, n) : Nc(e, t, r, n), t.child;
			case 11: return Pc(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, Uc(e, t), Nc(e, t, r, n), t.child;
			case 8: return Nc(e, t, t.pendingProps.children, n), t.child;
			case 12: return Nc(e, t, t.pendingProps.children, n), t.child;
			case 10: return sl(e, t, n);
			case 9: return i = t.type._context, r = t.pendingProps.children, Sa(t), i = Ca(i), r = r(i), t.flags |= 1, Nc(e, t, r, n), t.child;
			case 14: return Fc(e, t, t.type, t.pendingProps, n);
			case 15: return Ic(e, t, t.type, t.pendingProps, n);
			case 19: return ol(e, t, n);
			case 31: return Hc(e, t, n);
			case 22: return Lc(e, t, n, t.pendingProps);
			case 24: return Sa(t), r = Ca(ka), e === null ? (i = Wa(), i === null && (i = q, a = Aa(), i.pooledCache = a, a.refCount++, a !== null && (i.pooledCacheLanes |= n), i = a), t.memoizedState = {
				parent: r,
				cache: i
			}, po(t), ga(t, ka, i)) : ((e.lanes & n) !== 0 && (mo(e, t), xo(t, null, null, n), bo()), i = e.memoizedState, a = t.memoizedState, i.parent === r ? (r = a.cache, ga(t, ka, r), r !== i.cache && ya(t, [ka], n, !0)) : (i = {
				parent: r,
				cache: r
			}, t.memoizedState = i, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = i), ga(t, ka, r))), Nc(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), r = t.pendingProps, r.name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : H && $i(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : Uc(e, t), Nc(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(s(156, t.tag));
	}
	function fl(e) {
		e.flags |= 4;
	}
	function pl(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? Jm(t, r) : Jm(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (Ud()) e.flags |= 8192;
				else throw eo = Xa, Ja;
			}
		} else e.flags &= -16777217;
	}
	function ml(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !Ym(t)) {
			if (Ud()) e.flags |= 8192;
			else throw eo = Xa, Ja;
		}
	}
	function hl(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : ut(), e.lanes |= t, ud |= t);
	}
	function gl(e, t) {
		if (!H) switch (e.tailMode) {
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
	function _l(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 1206910976, r |= i.flags & 1206910976, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function vl(e, t, n) {
		var r = t.pendingProps;
		switch (ea(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14: return _l(t), null;
			case 1: return _l(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), _a(ka), De(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (la(t) ? fl(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, da())), _l(t), null;
			case 26:
				var i = t.type, a = t.memoizedState;
				return e === null ? (fl(t), a === null ? (_l(t), pl(t, i, null, r, n)) : (_l(t), ml(t, a))) : a ? a === e.memoizedState ? (_l(t), t.flags &= -16777217) : (fl(t), _l(t), ml(t, a)) : (e = e.memoizedProps, e !== r && fl(t), _l(t), pl(t, i, e, r, n)), null;
			case 27:
				if (Oe(t), n = we.current, i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && fl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(s(166));
						return _l(t), t.subtreeFlags &= -33554433, null;
					}
					e = Se.current, la(t) ? sa(t, e) : (e = hm(i, r, n), t.stateNode = e, fl(t));
				}
				return _l(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (Oe(t), i = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && fl(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(s(166));
						return _l(t), t.subtreeFlags &= -33554433, null;
					}
					if (a = Se.current, la(t)) sa(t, a);
					else {
						var o = lp(we.current);
						switch (a) {
							case 1:
								a = o.createElementNS("http://www.w3.org/2000/svg", i);
								break;
							case 2:
								a = o.createElementNS("http://www.w3.org/1998/Math/MathML", i);
								break;
							default: switch (i) {
								case "svg":
									a = o.createElementNS("http://www.w3.org/2000/svg", i);
									break;
								case "math":
									a = o.createElementNS("http://www.w3.org/1998/Math/MathML", i);
									break;
								case "script":
									a = o.createElement("div"), a.innerHTML = "<script><\/script>", a = a.removeChild(a.firstChild);
									break;
								case "select":
									a = typeof r.is == "string" ? o.createElement("select", { is: r.is }) : o.createElement("select"), r.multiple ? a.multiple = !0 : r.size && (a.size = r.size);
									break;
								default: a = typeof r.is == "string" ? o.createElement(i, { is: r.is }) : o.createElement(i);
							}
						}
						a[St] = t, a[Ct] = r;
						a: for (o = t.child; o !== null;) {
							if (o.tag === 5 || o.tag === 6) a.appendChild(o.stateNode);
							else if (o.tag !== 4 && o.tag !== 27 && o.child !== null) {
								o.child.return = o, o = o.child;
								continue;
							}
							if (o === t) break a;
							for (; o.sibling === null;) {
								if (o.return === null || o.return === t) break a;
								o = o.return;
							}
							o.sibling.return = o.return, o = o.sibling;
						}
						t.stateNode = a;
						a: switch (np(a, i, r), i) {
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
						r && fl(t);
					}
				}
				return _l(t), t.subtreeFlags &= -33554433, pl(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && fl(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(s(166));
					if (e = we.current, la(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, i = na, i !== null) switch (i.tag) {
							case 27:
							case 5: r = i.memoizedProps;
						}
						e[St] = t, e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || ep(e.nodeValue, n)), e || oa(t, !0);
					} else e = lp(e).createTextNode(r), e[St] = t, t.stateNode = e;
				}
				return _l(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = la(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(s(318));
							if (e = t.memoizedState, e = e === null ? null : e.dehydrated, !e) throw Error(s(557));
							e[St] = t;
						} else ua(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						_l(t), e = !1;
					} else n = da(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (Fo(t), t) : (Fo(t), null);
					if (t.flags & 128) throw Error(s(558));
				}
				return _l(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (i = la(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!i) throw Error(s(318));
							if (i = t.memoizedState, i = i === null ? null : i.dehydrated, !i) throw Error(s(317));
							i[St] = t;
						} else ua(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						_l(t), i = !1;
					} else i = da(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = i), i = !0;
					if (!i) return t.flags & 256 ? (Fo(t), t) : (Fo(t), null);
				}
				return Fo(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, i = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (i = r.alternate.memoizedState.cachePool.pool), a = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (a = r.memoizedState.cachePool.pool), a !== i && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), hl(t, t.updateQueue), _l(t), null);
			case 4: return De(), e === null && Wf(t.stateNode.containerInfo), t.flags |= 67108864, _l(t), null;
			case 10: return _a(t.type), _l(t), null;
			case 19:
				if (Ro(t), r = t.memoizedState, r === null) return _l(t), null;
				if (i = !!(t.flags & 128), a = r.rendering, a === null) {
					if (i) gl(r, !1);
					else {
						if (ad !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if (a = zo(e), a !== null) {
								for (t.flags |= 128, gl(r, !1), e = a.updateQueue, t.updateQueue = e, hl(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Pi(n, e), n = n.sibling;
								return Lo(t, Io.current & 1 | 2), H && Zi(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && Ve() > gd && (t.flags |= 128, i = !0, gl(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!i) {
						if (e = zo(a), e !== null) {
							if (t.flags |= 128, i = !0, e = e.updateQueue, t.updateQueue = e, hl(t, e), gl(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !a.alternate && !H) return _l(t), null;
						} else 2 * Ve() - r.renderingStartTime > gd && n !== 536870912 && (t.flags |= 128, i = !0, gl(r, !1), t.lanes = 4194304);
					}
					r.isBackwards ? (a.sibling = t.child, t.child = a) : (e = r.last, e === null ? t.child = a : e.sibling = a, r.last = a);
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
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = Ve(), e.sibling = null, a = Io.current, a = i ? a & 1 | 2 : a & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || H ? Lo(t, a) : (n = a, I(ko, t), I(Io, n), Ao === null && (Ao = t)), H && Zi(t, r.treeForkCount), e;
				}
				return _l(t), null;
			case 22:
			case 23: return Fo(t), Oo(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (_l(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : _l(t), n = t.updateQueue, n !== null && hl(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && xe(Ua), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), _a(ka), _l(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, _l(t), null;
		}
		throw Error(s(156, t.tag));
	}
	function yl(e, t) {
		switch (ea(t), t.tag) {
			case 1: return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return _a(ka), De(), e = t.flags, e & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return Oe(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (Fo(t), t.alternate === null) throw Error(s(340));
					ua();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (Fo(t), e = t.memoizedState, e !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(s(340));
					ua();
				}
				return e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return Ro(t), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, e = t.memoizedState, e !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return De(), null;
			case 10: return _a(t.type), null;
			case 22:
			case 23: return Fo(t), Oo(), e !== null && xe(Ua), e = t.flags, e & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return _a(ka), null;
			case 25: return null;
			default: return null;
		}
	}
	function bl(e, t) {
		switch (ea(t), t.tag) {
			case 3:
				_a(ka), De();
				break;
			case 26:
			case 27:
			case 5:
				Oe(t);
				break;
			case 4:
				De();
				break;
			case 31:
				t.memoizedState !== null && Fo(t);
				break;
			case 13:
				Fo(t);
				break;
			case 19:
				Ro(t);
				break;
			case 10:
				_a(t.type);
				break;
			case 22:
			case 23:
				Fo(t), Oo(), e !== null && xe(Ua);
				break;
			case 24: _a(ka);
		}
	}
	function xl(e, t) {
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
	function Sl(e, t, n) {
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
	function Cl(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				Co(t, n);
			} catch (t) {
				Z(e, e.return, t);
			}
		}
	}
	function wl(e, t, n) {
		n.props = xc(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			Z(e, t, n);
		}
	}
	function Tl(e, t) {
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
						var i = e.stateNode, a = _i(e.memoizedProps, i);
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
			Z(e, t, n);
		}
	}
	function El(e, t) {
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
	function Dl(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) em(e.stateNode, t[n]);
	}
	function Ol(e) {
		for (var t = e.return; t !== null && (jl(t) && em(e.stateNode, t.stateNode), !Al(t));) t = t.return;
	}
	function kl(e) {
		for (var t = e.return; t !== null && (jl(t) && tm(e.stateNode, t.stateNode), !Al(t));) t = t.return;
	}
	function Al(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function jl(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function Ml(e) {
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
	function Nl(e, t, n) {
		try {
			var r = e.stateNode;
			ip(r, e.type, n, t), r[Ct] = t;
		} catch (t) {
			Z(e, e.return, t);
		}
	}
	function Pl(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && Sp(e.type) || e.tag === 4;
	}
	function Fl(e) {
		a: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || Pl(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && Sp(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue a;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function Il(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : (t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n, t.appendChild(i), n = n._reactRootContainer, n != null || t.onclick !== null || (t.onclick = vn)), Dl(e, r), z = !0;
		else if (i !== 4 && (i === 27 && (Dl(e, r), r = null, Sp(e.type) && (n = e.stateNode, t = null)), e = e.child, e !== null)) for (Il(e, t, n, r), e = e.sibling; e !== null;) Il(e, t, n, r), e = e.sibling;
	}
	function Ll(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), Dl(e, r), z = !0;
		else if (i !== 4 && (i === 27 && (Dl(e, r), r = null, Sp(e.type) && (n = e.stateNode)), e = e.child, e !== null)) for (Ll(e, t, n, r), e = e.sibling; e !== null;) Ll(e, t, n, r), e = e.sibling;
	}
	function Rl(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			np(t, r, n), t[St] = e, t[Ct] = n;
		} catch (t) {
			Z(e, e.return, t);
		}
	}
	var zl = !1, Bl = null;
	function Vl(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (zl = !0);
	}
	var Hl = null;
	function Ul() {
		var e = Hl;
		return Hl = null, e;
	}
	var Wl = 0;
	function Gl(e, t, n, r, i) {
		return Wl = 0, Kl(e.child, t, n, r, i);
	}
	function Kl(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = Op(o);
					r.push(s), s.view && (a = !0);
				} else a || Op(o).view && (a = !0);
				zl = !0, Tp(o, Wl === 0 ? t : t + "_" + Wl, n), Wl++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || Kl(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function ql(e, t) {
		for (; e !== null;) e.tag === 5 ? Ep(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || ql(e.child, t), e = e.sibling;
	}
	function Jl(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (Jl(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(s(544));
				var n = t.name;
				t = yi(t.default, t.share), t !== "none" && (Gl(e, n, t, null, !1) || ql(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function Yl(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = _i(r, n), a = yi(r.default, n.paired ? r.share : r.enter);
			a === "none" ? Jl(e) : Gl(e, i, a, null, !1) ? (Jl(e), n.paired || t || Nd(e, r.onEnter)) : ql(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Yl(e, t), e = e.sibling;
		else Jl(e);
	}
	function Xl(e) {
		if (Bl !== null && Bl.size !== 0) {
			var t = Bl;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = yi(n.default, n.share);
								if (a !== "none" && (Gl(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, Nd(e, n.onShare)) : ql(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					Xl(e);
				}
				e = e.sibling;
			}
		}
	}
	function Zl(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = _i(t, e.stateNode), r = Bl === null ? void 0 : Bl.get(n), i = yi(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (Gl(e, n, i, null, !1) ? r === void 0 ? Nd(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, Bl.delete(n), Nd(e, t.onShare)) : ql(e.child, !1)), Bl !== null && Xl(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) Zl(e), e = e.sibling;
		else Bl !== null && Xl(e);
	}
	function Ql(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = _i(t, e.stateNode);
				t = yi(t.default, t.update), e.flags &= -5, t !== "none" && Gl(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && Ql(e);
			e = e.sibling;
		}
	}
	function $l(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, ql(e.child, !1));
				}
				$l(e);
			}
			e = e.sibling;
		}
	}
	function eu(e) {
		if (e.tag === 30) e.stateNode.paired = null, ql(e.child, !1), $l(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) eu(e), e = e.sibling;
		else $l(e);
	}
	function tu(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? ql(e.child, !1) : e.subtreeFlags & 33554432 && tu(e), e = e.sibling;
	}
	function nu(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && Wl < a.length) {
					var l = a[Wl], u = Op(c);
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
				e.flags & 4 && Tp(c, Wl === 0 ? n : n + "_" + Wl, i), s && e.flags & 4 || (Hl === null && (Hl = []), Hl.push(c, Wl === 0 ? r : r + "_" + Wl, t.memoizedProps)), Wl++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : nu(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function ru(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = _i(n, r), a = yi(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(kp);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				Wl = 0, i = nu(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || Nd(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && ru(e, t);
			e = e.sibling;
		}
	}
	var iu = !1, G = !1, au = !1, ou = !1, su = typeof WeakSet == "function" ? WeakSet : Set, cu = null, lu = !1, uu = !1, du = !1, fu = !1;
	function pu(e, t, n) {
		if (e = e.containerInfo, sp = gh, e = qr(e), Jr(e)) {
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
		}, gh = !1, n = (n & 335544064) === n, cu = t, t = n ? 9270 : 1024; cu !== null;) {
			if (e = cu, n && (r = e.deletions, r !== null)) for (a = 0; a < r.length; a++) n && Zl(r[a]);
			if (e.alternate === null && e.flags & 2) n && Vl(e), mu(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && Zl(r), mu(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && Vl(e), mu(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, cu = r) : (n && Ql(e), mu(n));
			}
		}
		Bl = null;
	}
	function mu(e) {
		for (; cu !== null;) {
			var t = cu, n = e, r = t.alternate, i = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (i & 1024 && r !== null) {
						n = void 0, i = r.memoizedProps, r = r.memoizedState;
						var a = t.stateNode;
						try {
							var o = xc(t.type, i);
							n = a.getSnapshotBeforeUpdate(o, r), a.__reactInternalSnapshotBeforeUpdate = n;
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
					n && r !== null && (n = _i(r.memoizedProps, r.stateNode), i = t.memoizedProps, i = yi(i.default, i.update), i !== "none" && Gl(r, n, i, r.memoizedState = [], !0));
					break;
				default: if (i & 1024) throw Error(s(163));
			}
			if (r = t.sibling, r !== null) {
				r.return = t.return, cu = r;
				break;
			}
			cu = t.return;
		}
	}
	function hu(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				Fu(e, n), r & 4 && xl(5, n);
				break;
			case 1:
				if (Fu(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						Z(n, n.return, e);
					}
					else {
						var i = xc(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							Z(n, n.return, e);
						}
					}
				}
				r & 64 && Cl(n), r & 512 && Tl(n, n.return);
				break;
			case 3:
				if (Fu(e, n), r & 64 && (e = n.updateQueue, e !== null)) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
							t = n.child.stateNode;
							break;
						case 1: t = n.child.stateNode;
					}
					try {
						Co(e, t);
					} catch (e) {
						Z(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && Rl(n);
			case 26:
			case 5:
				Fu(e, n), t === null && r & 4 && Ml(n), r & 512 && Tl(n, n.return);
				break;
			case 12:
				Fu(e, n);
				break;
			case 31:
				Fu(e, n), r & 4 && wu(e, n);
				break;
			case 13:
				Fu(e, n), r & 4 && Tu(e, n), r & 64 && (e = n.memoizedState, e !== null && (e = e.dehydrated, e !== null && (n = _f.bind(null, n), cm(e, n))));
				break;
			case 22:
				if (r = n.memoizedState !== null || iu, !r) {
					var a = t !== null && t.memoizedState !== null || G;
					t = iu, i = G, iu = r, (G = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), Lu(e, n, r)) : Fu(e, n), iu = t, G = i;
				}
				break;
			case 30:
				Fu(e, n), r & 512 && Tl(n, n.return);
				break;
			case 7: r & 512 && Tl(n, n.return);
			default: Fu(e, n);
		}
	}
	function gu(e, t) {
		for (e = e.child; e !== null;) _u(e, t), e = e.sibling;
	}
	function _u(e, t) {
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
				vu(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, z = !0;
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
				e.memoizedState === null && gu(e, t);
				break;
			default: gu(e, t);
		}
	}
	function vu(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			a: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						_u(n, r);
						break a;
					case 22:
						n.memoizedState === null && vu(n, r);
						break a;
					default: vu(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function yu(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, yu(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode, t !== null && jt(t)), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var bu = null, xu = !1;
	function Su(e, t, n) {
		for (n = n.child; n !== null;) Cu(e, t, n), n = n.sibling;
	}
	function Cu(e, t, n) {
		if (Ze && typeof Ze.onCommitFiberUnmount == "function") try {
			Ze.onCommitFiberUnmount(Xe, n);
		} catch {}
		switch (n.tag) {
			case 26:
				G || El(n, t), Su(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !G && (n = n.stateNode, n.parentNode.removeChild(n));
				break;
			case 27:
				G || El(n, t), kl(n);
				var r = bu, i = xu;
				Sp(n.type) && (bu = n.stateNode, xu = !1), Su(e, t, n), gm(n.stateNode, n.type, n.memoizedProps), bu = r, xu = i;
				break;
			case 5: G || El(n, t), kl(n);
			case 6:
				if (n.tag === 6 && kl(n), r = bu, i = xu, bu = null, Su(e, t, n), bu = r, xu = i, bu !== null) {
					if (xu) try {
						(bu.nodeType === 9 ? bu.body : bu.nodeName === "HTML" ? bu.ownerDocument.body : bu).removeChild(n.stateNode), z = !0;
					} catch (e) {
						Z(n, t, e);
					}
					else try {
						bu.removeChild(n.stateNode), z = !0;
					} catch (e) {
						Z(n, t, e);
					}
				}
				break;
			case 18:
				bu !== null && (xu ? (e = bu, Cp(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), Hh(e)) : Cp(bu, n.stateNode));
				break;
			case 4:
				r = bu, i = xu, bu = n.stateNode.containerInfo, xu = !0, Su(e, t, n), bu = r, xu = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				Sl(2, n, t), G || Sl(4, n, t), Su(e, t, n);
				break;
			case 1:
				G || (El(n, t), r = n.stateNode, typeof r.componentWillUnmount == "function" && wl(n, t, r)), Su(e, t, n);
				break;
			case 21:
				Su(e, t, n);
				break;
			case 22:
				G = (r = G) || n.memoizedState !== null, Su(e, t, n), G = r;
				break;
			case 30:
				El(n, t), Su(e, t, n);
				break;
			case 7:
				G || El(n, t), Su(e, t, n);
				break;
			default: Su(e, t, n);
		}
	}
	function wu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null))) {
			e = e.dehydrated;
			try {
				Hh(e);
			} catch (e) {
				Z(t, t.return, e);
			}
		}
	}
	function Tu(e, t) {
		if (t.memoizedState === null && (e = t.alternate, e !== null && (e = e.memoizedState, e !== null && (e = e.dehydrated, e !== null)))) try {
			Hh(e);
		} catch (e) {
			Z(t, t.return, e);
		}
	}
	function Eu(e) {
		switch (e.tag) {
			case 31:
			case 13:
			case 19:
				var t = e.stateNode;
				return t === null && (t = e.stateNode = new su()), t;
			case 22: return e = e.stateNode, t = e._retryCache, t === null && (t = e._retryCache = new su()), t;
			default: throw Error(s(435, e.tag));
		}
	}
	function Du(e, t) {
		var n = Eu(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = vf.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function Ou(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var i = 0; i < r.length; i++) {
			var a = r[i], o = e, c = t, l = c;
			a: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (Sp(l.type)) {
							bu = l.stateNode, xu = !1;
							break a;
						}
						break;
					case 5:
						bu = l.stateNode, xu = !1;
						break a;
					case 3:
					case 4:
						bu = l.stateNode.containerInfo, xu = !0;
						break a;
				}
				l = l.return;
			}
			if (bu === null) throw Error(s(160));
			Cu(o, c, a), bu = null, xu = !1, o = a.alternate, o !== null && (o.return = null), a.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) Au(t, e, n), t = t.sibling;
	}
	var ku = null;
	function Au(e, t, n) {
		var r = e.alternate, i = e.flags;
		switch (e.tag) {
			case 0:
			case 11:
			case 14:
			case 15:
				if (i & 4 && (r = e.updateQueue, r = r === null ? null : r.events, r !== null)) for (var a = 0; a < r.length; a++) {
					var o = r[a];
					o.ref.impl = o.nextImpl;
				}
				Ou(t, e, n), ju(e), i & 4 && (Sl(3, e, e.return), xl(3, e), Sl(5, e, e.return));
				break;
			case 1:
				Ou(t, e, n), ju(e), i & 512 && (G || r === null || El(r, r.return)), i & 64 && iu && (e = e.updateQueue, e !== null && (t = e.callbacks, t !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t))));
				break;
			case 26:
				if (a = ku, Ou(t, e, n), ju(e), i & 512 && (G || r === null || El(r, r.return)), i & 4) {
					if (i = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (iu) e.stateNode = fp(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									a: {
										t = e.type, n = e.memoizedProps, i = a.ownerDocument || a;
										b: switch (t) {
											case "title":
												r = i.getElementsByTagName("title")[0], (!r || r[kt] || r[St] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = i.createElement(t), i.head.insertBefore(r, i.querySelector("head > title"))), np(r, t, n), r[St] = e, It(r), t = r;
												break a;
											case "link":
												if (a = Gm("link", "href", i).get(t + (n.href || ""))) {
													for (o = 0; o < a.length; o++) if (r = a[o], r.getAttribute("href") === (n.href == null || n.href === "" ? null : n.href) && r.getAttribute("rel") === (n.rel == null ? null : n.rel) && r.getAttribute("title") === (n.title == null ? null : n.title) && r.getAttribute("crossorigin") === (n.crossOrigin == null ? null : n.crossOrigin)) {
														a.splice(o, 1);
														break b;
													}
												}
												r = i.createElement(t), np(r, t, n), i.head.appendChild(r);
												break;
											case "meta":
												if (a = Gm("meta", "content", i).get(t + (n.content || ""))) {
													for (o = 0; o < a.length; o++) if (r = a[o], r.getAttribute("content") === (n.content == null ? null : "" + n.content) && r.getAttribute("name") === (n.name == null ? null : n.name) && r.getAttribute("property") === (n.property == null ? null : n.property) && r.getAttribute("http-equiv") === (n.httpEquiv == null ? null : n.httpEquiv) && r.getAttribute("charset") === (n.charSet == null ? null : n.charSet)) {
														a.splice(o, 1);
														break b;
													}
												}
												r = i.createElement(t), np(r, t, n), i.head.appendChild(r);
												break;
											default: throw Error(s(468, t));
										}
										r[St] = e, It(r), t = r;
									}
									e.stateNode = t;
								}
							} else iu || Km(a, e.type, e.stateNode);
						} else e.stateNode = Bm(a, n, e.memoizedProps);
					} else i === n ? n === null && e.stateNode !== null && Nl(e, e.memoizedProps, r.memoizedProps) : (i === null ? (t = r.stateNode, t === null || G || t.parentNode.removeChild(t)) : i.count--, n === null ? iu || Km(a, e.type, e.stateNode) : Bm(a, n, e.memoizedProps));
				}
				break;
			case 27:
				Ou(t, e, n), ju(e), i & 512 && (G || r === null || El(r, r.return)), r !== null && i & 4 && Nl(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (a = au, au = !1, Ou(t, e, n), au = a, ju(e), i & 512 && (G || r === null || El(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						un(t, ""), z = !0;
					} catch (t) {
						Z(e, e.return, t);
					}
				}
				i & 4 && e.stateNode != null && (t = e.memoizedProps, Nl(e, t, r === null ? t : r.memoizedProps)), i & 1024 && (ou = !0);
				break;
			case 6:
				if (Ou(t, e, n), ju(e), i & 4) {
					if (e.stateNode === null) throw Error(s(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, z = !0;
					} catch (t) {
						Z(e, e.return, t);
					}
				}
				break;
			case 3:
				if (z = !1, Wm = null, a = ku, ku = bm(t.containerInfo), Ou(t, e, n), ku = a, ju(e), i & 4 && r !== null && r.memoizedState.isDehydrated) try {
					Hh(t.containerInfo);
				} catch (t) {
					Z(e, e.return, t);
				}
				ou && (ou = !1, Mu(e)), z = !1;
				break;
			case 4:
				i = au, au = iu, r = Kt(), a = ku, ku = bm(e.stateNode.containerInfo), Ou(t, e, n), ju(e), ku = a, z && uu && (du = !0), z = r, au = i;
				break;
			case 12:
				Ou(t, e, n), ju(e);
				break;
			case 31:
				Ou(t, e, n), ju(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Du(e, t)));
				break;
			case 13:
				Ou(t, e, n), ju(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (md = Ve()), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Du(e, t)));
				break;
			case 22:
				a = e.memoizedState !== null, o = r !== null && r.memoizedState !== null;
				var c = iu, l = G, u = au;
				iu = c || a, au = u || a, G = l || o, Ou(t, e, n), G = l, au = u, iu = c, ju(e), i & 8192 && (t = e.stateNode, t._visibility = a ? t._visibility & -2 : t._visibility | 1, !a || r === null || o || iu || G || (t = o || G, n = iu, r = G, iu = a || iu, G = t, Iu(e, 2), iu = n, G = r), !a && au || gu(e, a)), i & 4 && (t = e.updateQueue, t !== null && (n = t.retryQueue, n !== null && (t.retryQueue = null, Du(e, n))));
				break;
			case 19:
				Ou(t, e, n), ju(e), i & 4 && (t = e.updateQueue, t !== null && (e.updateQueue = null, Du(e, t)));
				break;
			case 30:
				i & 512 && (G || r === null || El(r, r.return)), i = Kt(), a = uu, o = (n & 335544064) === n, c = e.memoizedProps, uu = o && yi(c.default, c.update) !== "none", Ou(t, e, n), ju(e), o && r !== null && z && (e.flags |= 4), uu = a, z = i;
				break;
			case 21: break;
			case 7: i & 512 && (G || r === null || El(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: Ou(t, e, n), ju(e);
		}
	}
	function ju(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (Pl(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var i = e.return; i !== null;) {
					if (jl(i)) {
						var a = i.stateNode;
						r === null ? r = [a] : r.push(a);
					}
					if (Al(i)) break;
					i = i.return;
				}
				var o = r;
				if (n == null) throw Error(s(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						Ll(e, Fl(e), c, o);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (un(l, ""), n.flags &= -33), Ll(e, Fl(e), l, o);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						Il(e, Fl(e), u, o);
						break;
					default: throw Error(s(161));
				}
			} catch (t) {
				Z(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function Mu(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			Mu(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, gh = !0, t.reset(), gh = !1), e = e.sibling;
		}
	}
	function Nu(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) Pu(t, e), t = t.sibling;
		else ru(t, !1);
	}
	function Pu(e, t) {
		var n = e.alternate;
		if (n === null) Yl(e, !1);
		else switch (e.tag) {
			case 3:
				if (fu = lu = !1, Ul(), Nu(t, e), !lu && !du) {
					if (e = Hl, e !== null) for (var r = 0; r < e.length; r += 3) {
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
					})), fu = !0;
				}
				Hl = null;
				break;
			case 5:
				Nu(t, e);
				break;
			case 4:
				r = lu, lu = !1, Nu(t, e), lu && (du = !0), lu = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? Nu(t, e) : Yl(e, !1));
				break;
			case 30:
				r = lu, i = Ul(), lu = !1, Nu(t, e), lu && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = _i(a, o), o = _i(n.memoizedProps, o);
				var s = yi(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, Wl = 0, t = nu(e, n, t, o, s, a, !0), Wl !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (Nd(e, e.memoizedProps.onUpdate), Hl = i) : i !== null && (i.push.apply(i, Hl), Hl = i), lu = e.flags & 32 ? !0 : r;
				break;
			default: Nu(t, e);
		}
	}
	function Fu(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) hu(e, t.alternate, t), t = t.sibling;
	}
	function Iu(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					Sl(4, n, n.return), Iu(n, r);
					break;
				case 1:
					El(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && wl(n, n.return, i), Iu(n, r);
					break;
				case 27: r & 2 && gm(n.stateNode, n.type, n.memoizedProps);
				case 5:
					El(n, n.return), n.tag !== 5 && n.tag !== 27 || kl(n), Iu(n, r);
					break;
				case 6:
					kl(n);
					break;
				case 26:
					El(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || G || i.parentNode.removeChild(i), Iu(n, r);
					break;
				case 22:
					n.memoizedState === null && Iu(n, r);
					break;
				case 30:
					El(n, n.return), Iu(n, r);
					break;
				case 7: El(n, n.return);
				default: Iu(n, r);
			}
			e = e.sibling;
		}
	}
	function Lu(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					Lu(i, a, n), xl(4, a);
					break;
				case 1:
					if (Lu(i, a, n), r = a, i = r.stateNode, typeof i.componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						Z(r, r.return, e);
					}
					if (r = a, i = r.updateQueue, i !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) So(l[i], c);
						} catch (e) {
							Z(r, r.return, e);
						}
					}
					s && o & 64 && Cl(a), Tl(a, a.return);
					break;
				case 27: n & 2 && Rl(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || Ol(a), Lu(i, a, n), s && r === null && o & 4 && Ml(a), Tl(a, a.return);
					break;
				case 6:
					Ol(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || iu || Km(bm(c.ownerDocument), a.type, c), Lu(i, a, n), s && r === null && o & 4 && Ml(a), Tl(a, a.return);
					break;
				case 12:
					Lu(i, a, n);
					break;
				case 31:
					Lu(i, a, n), s && o & 4 && wu(i, a);
					break;
				case 13:
					Lu(i, a, n), s && o & 4 && Tu(i, a);
					break;
				case 22:
					a.memoizedState === null && Lu(i, a, n), Tl(a, a.return);
					break;
				case 30:
					Lu(i, a, n), Tl(a, a.return);
					break;
				case 7: Tl(a, a.return);
				default: Lu(i, a, n);
			}
			t = t.sibling;
		}
	}
	function Ru(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && ja(n));
	}
	function zu(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== e && (t.refCount++, e != null && ja(e));
	}
	function Bu(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) Vu(e, t, n, r), t = t.sibling;
		else i && tu(t);
	}
	function Vu(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && eu(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				Bu(e, t, n, r), a & 2048 && xl(9, t);
				break;
			case 1:
				Bu(e, t, n, r);
				break;
			case 3:
				Bu(e, t, n, r), i && fu && (e = e.containerInfo, e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, e.style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), e = e.ownerDocument.documentElement, e !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), t = t.memoizedState.cache, t !== a && (t.refCount++, a != null && ja(a)));
				break;
			case 12:
				if (a & 2048) {
					Bu(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						Z(t, t.return, e);
					}
				} else Bu(e, t, n, r);
				break;
			case 31:
				Bu(e, t, n, r);
				break;
			case 13:
				Bu(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && eu(t), o._visibility & 2 ? Bu(e, t, n, r) : (o._visibility |= 2, Hu(e, t, n, r, !!(t.subtreeFlags & 10256) || !1))) : (i && s !== null && s.memoizedState === null && eu(s), o._visibility & 2 ? Bu(e, t, n, r) : Uu(e, t)), a & 2048 && Ru(s, t);
				break;
			case 24:
				Bu(e, t, n, r), a & 2048 && zu(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate, a !== null && (ql(a.child, !0), ql(t.child, !0))), Bu(e, t, n, r);
				break;
			default: Bu(e, t, n, r);
		}
	}
	function Hu(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256) || !1, t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					Hu(a, o, s, c, i), xl(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, Hu(a, o, s, c, i)) : u._visibility & 2 ? Hu(a, o, s, c, i) : Uu(a, o), i && l & 2048 && Ru(o.alternate, o);
					break;
				case 24:
					Hu(a, o, s, c, i), i && l & 2048 && zu(o.alternate, o);
					break;
				default: Hu(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function Uu(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					Uu(n, r), i & 2048 && Ru(r.alternate, r);
					break;
				case 24:
					Uu(n, r), i & 2048 && zu(r.alternate, r);
					break;
				default: Uu(n, r);
			}
			t = t.sibling;
		}
	}
	var Wu = 8192;
	function Gu(e, t, n) {
		if (e.subtreeFlags & Wu) for (e = e.child; e !== null;) Ku(e, t, n), e = e.sibling;
	}
	function Ku(e, t, n) {
		switch (e.tag) {
			case 26:
				Gu(e, t, n), e.flags & Wu && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && Zm(n, e)) : Qm(n, ku, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				Gu(e, t, n), e.flags & Wu && (e = e.stateNode, (t & 335544128) === t && Zm(n, e));
				break;
			case 3:
			case 4:
				var r = ku;
				ku = bm(e.stateNode.containerInfo), Gu(e, t, n), ku = r;
				break;
			case 22:
				e.memoizedState === null && (r = e.alternate, r !== null && r.memoizedState !== null ? (r = Wu, Wu = 16777216, Gu(e, t, n), Wu = r) : Gu(e, t, n));
				break;
			case 30:
				if ((e.flags & Wu) !== 0 && (r = e.memoizedProps.name, r != null && r !== "auto")) {
					var i = e.stateNode;
					i.paired = null, Bl === null && (Bl = /* @__PURE__ */ new Map()), Bl.set(r, i);
				}
				Gu(e, t, n);
				break;
			default: Gu(e, t, n);
		}
	}
	function qu(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child, e !== null)) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function Ju(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				cu = r, Zu(r, e);
			}
			qu(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) Yu(e), e = e.sibling;
	}
	function Yu(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				Ju(e), e.flags & 2048 && Sl(9, e, e.return);
				break;
			case 3:
				Ju(e);
				break;
			case 12:
				Ju(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, Xu(e)) : Ju(e);
				break;
			default: Ju(e);
		}
	}
	function Xu(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				cu = r, Zu(r, e);
			}
			qu(e);
		}
		for (e = e.child; e !== null;) {
			switch (t = e, t.tag) {
				case 0:
				case 11:
				case 15:
					Sl(8, t, t.return), Xu(t);
					break;
				case 22:
					n = t.stateNode, n._visibility & 2 && (n._visibility &= -3, Xu(t));
					break;
				default: Xu(t);
			}
			e = e.sibling;
		}
	}
	function Zu(e, t) {
		for (; cu !== null;) {
			var n = cu;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					Sl(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: ja(n.memoizedState.cache);
			}
			if (r = n.child, r !== null) r.return = n, cu = r;
			else a: for (n = e; cu !== null;) {
				r = cu;
				var i = r.sibling, a = r.return;
				if (yu(r), r === n) {
					cu = null;
					break a;
				}
				if (i !== null) {
					i.return = a, cu = i;
					break a;
				}
				cu = a;
			}
		}
	}
	var Qu = {
		getCacheForType: function(e) {
			var t = Ca(ka), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return Ca(ka).controller.signal;
		}
	}, $u = typeof WeakMap == "function" ? WeakMap : Map, K = 0, q = null, J = null, Y = 0, X = 0, ed = null, td = !1, nd = !1, rd = !1, id = 0, ad = 0, od = 0, sd = 0, cd = 0, ld = 0, ud = 0, dd = null, fd = null, pd = !1, md = 0, hd = 0, gd = Infinity, _d = null, vd = null, yd = 0, bd = null, xd = null, Sd = 0, Cd = 0, wd = null, Td = null, Ed = null, Dd = null, Od = null, kd = 0, Ad = null;
	function jd() {
		return K & 2 && Y !== 0 ? Y & -Y : P.T === null ? yt() : Pf();
	}
	function Md() {
		if (ld === 0) {
			if (!(Y & 536870912) || H) {
				var e = it;
				it <<= 1, !(it & 3932160) && (it = 262144), ld = e;
			} else ld = 536870912;
		}
		return e = ko.current, e !== null && (e.flags |= 32), ld;
	}
	function Nd(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = Pp(_i(e.memoizedProps, n))), Dd === null && (Dd = []), Dd.push(t.bind(null, r));
		}
	}
	function Pd(e, t, n) {
		(e === q && (X === 2 || X === 9) || e.cancelPendingCommit !== null) && (Vd(e, 0), Rd(e, Y, ld, !1)), ft(e, n), K & 2 && e === q || (e === q && (!(K & 2) && (sd |= n), ad === 4 && Rd(e, Y, ld, !1)), Ef(e));
	}
	function Fd(e, t, n) {
		if (K & 6) throw Error(s(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || ct(e, t), i = r ? Yd(e, t) : qd(e, t, !0), a = r;
		do {
			if (i === 0) {
				nd && !r && Rd(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, a && !Ld(n)) i = qd(e, t, !1), a = !1;
			else {
				if (i === 2) {
					if (a = t, e.errorRecoveryDisabledLanes & a) var o = 0;
					else o = e.pendingLanes & -536870913, o = o === 0 ? o & 536870912 ? 536870912 : 0 : o;
					if (o !== 0) {
						t = o;
						a: {
							var c = e;
							i = dd;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (Vd(c, o).flags |= 256), o = qd(c, o, !1), o !== 2 && o !== 6) {
								if (rd && !l) {
									c.errorRecoveryDisabledLanes |= a, sd |= a, i = 4;
									break a;
								}
								a = fd, fd = i, a !== null && (fd === null ? fd = a : fd.push.apply(fd, a));
							}
							i = o;
						}
						if (a = !1, i !== 2) continue;
					}
				}
				if (i === 1) {
					Vd(e, 0), Rd(e, t, 0, !0);
					break;
				}
				a: {
					switch (r = e, a = i, a) {
						case 0:
						case 1: throw Error(s(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							Rd(r, t, ld, !td);
							break a;
						case 2:
							fd = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(s(329));
					}
					if ((t & 62914560) === t && (i = md + 300 - Ve(), 10 < i)) {
						if (Rd(r, t, ld, !td), st(r, 0, !0) !== 0) break a;
						Sd = t, r.timeoutHandle = gp(Id.bind(null, r, n, fd, _d, pd, t, ld, sd, ud, td, a, "Throttled", -0, 0), i);
						break a;
					}
					Id(r, n, fd, _d, pd, t, ld, sd, ud, td, a, null, -0, 0);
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
			unsuspend: vn
		}, Bl = null, Ku(t, a, d), h && (m = d, h = e.containerInfo, h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition, h != null && (m.count++, m.waitingForViewTransition = !0, m = nh.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? md - Ve() : (a & 4194048) === a ? hd - Ve() : 0, m = eh(d, m), m !== null) ? (Sd = a, e.cancelPendingCommit = m(nf.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), Rd(e, a, o, !l)) : nf(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function Ld(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue, n !== null && (n = n.stores, n !== null))) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!Vr(a(), i)) return !1;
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
		t = R(e, t), t &= ~cd, t &= ~sd, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - $e(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && mt(e, n, t);
	}
	function zd() {
		return K & 6 ? !0 : (Df(0, !1), !1);
	}
	function Bd() {
		if (J !== null) {
			if (X === 0) var e = J.return;
			else e = J, ha = ma = null, rs(e), ro = null, io = 0, e = J;
			for (; e !== null;) bl(e.alternate, e), e = e.return;
			J = null;
		}
	}
	function Vd(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, _p(n)), n = e.cancelPendingCommit, n !== null && (e.cancelPendingCommit = null, n()), Sd = 0, Bd(), q = e, J = n = Ni(e.current, null), Y = t, X = 0, ed = null, td = !1, nd = ct(e, t), rd = !1, ud = ld = cd = sd = od = ad = 0, fd = dd = null, pd = !1, id = R(e, t), Ci(), n;
	}
	function Hd(e, t) {
		U = null, P.H = pc, t === qa || t === Ya ? (t = to(), X = 3) : t === Ja ? (t = to(), X = 4) : X = t === jc ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, ed = t, J === null && (ad = 1, Tc(e, Vi(t, e.current)));
	}
	function Ud() {
		var e = ko.current;
		return e === null ? !0 : (Y & 4194048) === Y ? Ao === null : (Y & 62914560) === Y || Y & 536870912 ? e === Ao : !1;
	}
	function Wd() {
		var e = P.H;
		return P.H = pc, e === null ? pc : e;
	}
	function Gd() {
		var e = P.A;
		return P.A = Qu, e;
	}
	function Kd() {
		ad = 4, td || (Y & 4194048) !== Y && ko.current !== null || (nd = !0), !(od & 134217727) && !(sd & 134217727) || q === null || Rd(q, Y, ld, !1);
	}
	function qd(e, t, n) {
		var r = K;
		K |= 2;
		var i = Wd(), a = Gd();
		(q !== e || Y !== t) && (_d = null, Vd(e, t)), t = !1;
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
							ko.current === null && (t = !0);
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
		return t && e.shellSuspendCounter++, ha = ma = null, K = r, P.H = i, P.A = a, J === null && (q = null, Y = 0, Ci()), o;
	}
	function Jd() {
		for (; J !== null;) Zd(J);
	}
	function Yd(e, t) {
		var n = K;
		K |= 2;
		var r = Wd(), i = Gd();
		q !== e || Y !== t ? (_d = null, gd = Ve() + 500, Vd(e, t)) : nd = ct(e, t);
		a: do
			try {
				if (X !== 0 && J !== null) {
					t = J;
					var a = ed;
					b: switch (X) {
						case 1:
							X = 0, ed = null, $d(e, t, a, 1);
							break;
						case 2:
						case 9:
							if (Za(a)) {
								X = 0, ed = null, Qd(t);
								break;
							}
							t = function() {
								X !== 2 && X !== 9 || q !== e || (X = 7), Ef(e);
							}, a.then(t, t);
							break a;
						case 3:
							X = 7;
							break a;
						case 4:
							X = 5;
							break a;
						case 7:
							Za(a) ? (X = 0, ed = null, Qd(t)) : (X = 0, ed = null, $d(e, t, a, 7));
							break;
						case 5:
							var o = null;
							switch (J.tag) {
								case 26: o = J.memoizedState;
								case 5:
								case 27:
									var c = J;
									if (o ? Ym(o) : c.stateNode.complete) {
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
							X = 0, ed = null, $d(e, t, a, 5);
							break;
						case 6:
							X = 0, ed = null, $d(e, t, a, 6);
							break;
						case 8:
							Bd(), ad = 6;
							break a;
						default: throw Error(s(462));
					}
				}
				Xd();
				break;
			} catch (t) {
				Hd(e, t);
			}
		while (1);
		return ha = ma = null, P.H = r, P.A = i, K = n, J === null ? (q = null, Y = 0, Ci(), ad) : 0;
	}
	function Xd() {
		for (; J !== null && !ze();) Zd(J);
	}
	function Zd(e) {
		var t = dl(e.alternate, e, id);
		e.memoizedProps = e.pendingProps, t === null ? ef(e) : J = t;
	}
	function Qd(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = Gc(n, t, t.pendingProps, t.type, void 0, Y);
				break;
			case 11:
				t = Gc(n, t, t.pendingProps, t.type.render, t.ref, Y);
				break;
			case 5:
				rs(t);
				var r = t;
				r === na && (H ? (ca(r), r.tag === 5 && r.stateNode != null && (V = r.stateNode)) : (ca(r), H = !0));
			default: bl(n, t), t = J = Pi(t, id), t = dl(n, t, id);
		}
		e.memoizedProps = e.pendingProps, t === null ? ef(e) : J = t;
	}
	function $d(e, t, n, r) {
		ha = ma = null, rs(t), ro = null, io = 0;
		var i = t.return;
		try {
			if (Ac(e, i, t, n, Y)) {
				ad = 1, Tc(e, Vi(n, e.current)), J = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw J = i, t;
			ad = 1, Tc(e, Vi(n, e.current)), J = null;
			return;
		}
		t.flags & 32768 ? (H || r === 1 ? e = !0 : nd || Y & 536870912 ? e = !1 : (td = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = ko.current, r !== null && r.tag === 13 && (r.flags |= 16384))), tf(t, e)) : ef(t);
	}
	function ef(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				tf(t, td);
				return;
			}
			e = t.return;
			var n = vl(t.alternate, t, id);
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
			var n = yl(e.alternate, e);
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
	function nf(e, t, n, r, i, a, o, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			df();
		while (yd !== 0);
		if (K & 6) throw Error(s(327));
		if (t !== null) {
			if (t === e.current) throw Error(s(177));
			e === q && (J = q = null, Y = 0), xd = t, bd = e, Sd = n, wd = i, Td = r, rf(e, t, n, o, c, l, f);
		}
	}
	function rf(e, t, n, r, i, a, o) {
		var s = t.lanes | t.childLanes;
		if (Cd = s, s |= Si, pt(e, n, s, r, i, a), Dd = null, (n & 335544064) === n ? (Od = Pa(e), r = 10262) : (Od = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, yf(Ge, function() {
			return ff(), null;
		})) : (e.callbackNode = null, e.callbackPriority = 0), zl = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
			r = P.T, P.T = null, i = F.p, F.p = 2, a = K, K |= 4;
			try {
				pu(e, t, n);
			} finally {
				K = a, F.p = i, P.T = r;
			}
		}
		yd = 1, zl ? Ed = Mp(o, e.containerInfo, Od, sf, cf, of, lf, ff, af, null, null) : (sf(), cf(), lf());
	}
	function af(e) {
		if (yd !== 0) {
			var t = bd.onRecoverableError;
			t(e, { componentStack: null });
		}
	}
	function of() {
		yd === 3 && (yd = 0, Pu(xd, bd), yd = 4);
	}
	function sf() {
		if (yd === 1) {
			yd = 0;
			var e = bd, t = xd, n = Sd, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = P.T, P.T = null;
				var i = F.p;
				F.p = 2;
				var a = K;
				K |= 4;
				try {
					uu = du = !1, Au(t, e, n), n = cp;
					var o = qr(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && Kr(s.ownerDocument.documentElement, s)) {
						if (c !== null && Jr(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = Gr(s, h), v = Gr(s, g);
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
					K = a, F.p = i, P.T = r;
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
				n = P.T, P.T = null;
				var r = F.p;
				F.p = 2;
				var i = K;
				K |= 4;
				try {
					hu(e, t.alternate, t);
				} finally {
					K = i, F.p = r, P.T = n;
				}
			}
			yd = 3;
		}
	}
	function lf() {
		if (yd === 4 || yd === 3) {
			yd = 0;
			var e = Ed;
			Ed = null, Be();
			var t = bd, n = xd, r = Sd, i = Td, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? yd = 5 : (yd = 0, xd = bd = null, uf(t, t.pendingLanes)), a = t.pendingLanes, a === 0 && (vd = null), vt(r), n = n.stateNode, Ze && typeof Ze.onCommitFiberRoot == "function") try {
				Ze.onCommitFiberRoot(Xe, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = P.T, a = F.p, F.p = 2, P.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					P.T = n, F.p = a;
				}
			}
			if (i = Dd, o = Od, Od = null, i !== null && (Dd = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) n = (0, i[c])(o), n !== void 0 && e.finished.finally(n);
			Sd & 3 && df(), Ef(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === Ad ? kd++ : (kd = 0, Ad = t) : (kd = 0, Ad = null), Df(0, !1);
		}
	}
	function uf(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache, t != null && (e.pooledCache = null, ja(t)));
	}
	function df() {
		return Ed !== null && (Ed.skipTransition(), Ed = null), sf(), cf(), lf(), ff();
	}
	function ff() {
		if (yd !== 5) return !1;
		var e = bd, t = Cd;
		Cd = 0;
		var n = vt(Sd), r = P.T, i = F.p;
		try {
			F.p = 32 > n ? 32 : n, P.T = null, n = wd, wd = null;
			var a = bd, o = Sd;
			if (yd = 0, xd = bd = null, Sd = 0, K & 6) throw Error(s(331));
			var c = K;
			if (K |= 4, Yu(a.current), Vu(a, a.current, o, n), K = c, Df(0, !1), Ze && typeof Ze.onPostCommitFiberRoot == "function") try {
				Ze.onPostCommitFiberRoot(Xe, a);
			} catch {}
			return !0;
		} finally {
			F.p = i, P.T = r, uf(e, t);
		}
	}
	function pf(e, t, n) {
		t = Vi(n, t), t = Dc(e.stateNode, t, 2), e = go(e, t, 2), e !== null && (ft(e, 2), Ef(e));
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
					e = Vi(n, e), n = Oc(2), r = go(t, n, 2), r !== null && (kc(n, r, t, e), ft(r, 2), Ef(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function mf(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new $u();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else i = r.get(t), i === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (rd = !0, i.add(n), e = hf.bind(null, e, t, n), t.then(e, e));
	}
	function hf(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, q === e && (Y & n) === n && (ad === 4 || ad === 3 && (Y & 62914560) === Y && 300 > Ve() - md ? K & 2 ? cd |= n : Vd(e, 0) : cd |= n, ud === Y && (ud = 0)), Ef(e);
	}
	function gf(e, t) {
		t === 0 && (t = ut()), e = Ei(e, t), e !== null && (ft(e, t), Ef(e));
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
			default: throw Error(s(314));
		}
		r !== null && r.delete(t), gf(e, n);
	}
	function yf(e, t) {
		return Le(e, t);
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
								a = (1 << 31 - $e(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 201326741 ? a & 201326741 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, Mf(r, a));
						} else a = Y, a = st(r, r === q ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1), !(a & 3) || ct(r, a) || (n = !0, Mf(r, a));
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
		for (var t = Ve(), n = null, r = bf; r !== null;) {
			var i = r.next, a = Af(r, t);
			a === 0 ? (r.next = null, n === null ? bf = i : n.next = i, i === null && (xf = n)) : (n = r, (e !== 0 || a & 3) && (Cf = !0)), r = i;
		}
		yd !== 0 && yd !== 5 || Df(e, !1), Tf !== 0 && (Tf = 0);
	}
	function Af(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - $e(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = lt(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = q, n = Y, n = st(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (X === 2 || X === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && Re(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || ct(e, n)) {
			if (t = n & -n, t === e.callbackPriority) return t;
			switch (r !== null && Re(r), vt(n)) {
				case 2:
				case 8:
					n = We;
					break;
				case 32:
					n = Ge;
					break;
				case 268435456:
					n = qe;
					break;
				default: n = Ge;
			}
			return r = jf.bind(null, e), n = Le(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && Re(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function jf(e, t) {
		if (yd !== 0 && yd !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (df() && e.callbackNode !== n) return null;
		var r = Y;
		return r = st(e, e === q ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r === 0 ? null : (Fd(e, r, t), Af(e, Ve()), e.callbackNode != null && e.callbackNode === n ? jf.bind(null, e) : null);
	}
	function Mf(e, t) {
		if (df()) return null;
		Fd(e, t, !0);
	}
	function Nf() {
		bp(function() {
			K & 6 ? Le(Ue, Of) : kf();
		});
	}
	function Pf() {
		if (Tf === 0) {
			var e = La;
			e === 0 && (e = rt, rt <<= 1, !(rt & 261888) && (rt = 256)), Tf = e;
		}
		return Tf;
	}
	function Ff(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : _n(e);
	}
	function If(e, t, n, r, i) {
		if (t === "submit" && n && n.stateNode === i) {
			var a = Ff((i[Ct] || null).action), o = r.submitter;
			o && (t = (t = o[Ct] || null) ? Ff(t.formAction) : o.getAttribute("formAction"), t !== null && (a = t, o = null));
			var s = new zn("action", "action", null, r, i);
			e.push({
				event: s,
				listeners: [{
					instance: null,
					listener: function() {
						if (r.defaultPrevented) {
							if (Tf !== 0) {
								var e = new FormData(i, o);
								$s(n, {
									pending: !0,
									data: e,
									method: i.method,
									action: a
								}, null, e);
							}
						} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), $s(n, {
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
	for (var Lf = 0; Lf < mi.length; Lf++) {
		var Rf = mi[Lf];
		hi(Rf.toLowerCase(), "on" + (Rf[0].toUpperCase() + Rf.slice(1)));
	}
	hi(oi, "onAnimationEnd"), hi(si, "onAnimationIteration"), hi(ci, "onAnimationStart"), hi("dblclick", "onDoubleClick"), hi("focusin", "onFocus"), hi("focusout", "onBlur"), hi(li, "onTransitionRun"), hi(ui, "onTransitionStart"), hi(di, "onTransitionCancel"), hi(fi, "onTransitionEnd"), Vt("onMouseEnter", ["mouseout", "mouseover"]), Vt("onMouseLeave", ["mouseout", "mouseover"]), Vt("onPointerEnter", ["pointerout", "pointerover"]), Vt("onPointerLeave", ["pointerout", "pointerover"]), Bt("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), Bt("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), Bt("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), Bt("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), Bt("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), Bt("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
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
						bi(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break a;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						bi(e);
					}
					i.currentTarget = null, a = c;
				}
			}
		}
	}
	function Q(e, t) {
		var n = t[Tt];
		n === void 0 && (n = t[Tt] = /* @__PURE__ */ new Set());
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
			e[Uf] = !0, Rt.forEach(function(t) {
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
		n = i.bind(null, t, n, e), i = void 0, !On || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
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
				var s = r.stateNode.containerInfo;
				if (s === i) break;
				if (o === 4) for (o = r.return; o !== null;) {
					var c = o.tag;
					if ((c === 3 || c === 4) && o.stateNode.containerInfo === i) return;
					o = o.return;
				}
				for (; s !== null;) {
					if (o = Mt(s), o === null) return;
					if (c = o.tag, c === 5 || c === 6 || c === 26 || c === 27) {
						r = a = o;
						continue a;
					}
					s = s.parentNode;
				}
			}
			r = r.return;
		}
		Tn(function() {
			var r = a, i = bn(n), o = [];
			a: {
				var s = pi.get(e);
				if (s !== void 0) {
					var c = zn, u = e;
					switch (e) {
						case "keypress": if (Pn(n) === 0) break a;
						case "keydown":
						case "keyup":
							c = rr;
							break;
						case "focusin":
							u = "focus", c = Jn;
							break;
						case "focusout":
							u = "blur", c = Jn;
							break;
						case "beforeblur":
						case "afterblur":
							c = Jn;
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
							c = Kn;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							c = qn;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							c = or;
							break;
						case oi:
						case si:
						case ci:
							c = Yn;
							break;
						case fi:
							c = sr;
							break;
						case "scroll":
						case "scrollend":
							c = Vn;
							break;
						case "wheel":
							c = cr;
							break;
						case "copy":
						case "cut":
						case "paste":
							c = Xn;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							c = ir;
							break;
						case "submit":
							c = ar;
							break;
						case "toggle":
						case "beforetoggle": c = lr;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? s === null ? null : s + "Capture" : s;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, g = g.tag, g !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = En(m, p), g != null && d.push(qf(m, g, h))), f) break;
						m = m.return;
					}
					0 < d.length && (s = new c(s, u, null, n, i), o.push({
						event: s,
						listeners: d
					}));
				}
			}
			if (!(t & 7)) {
				a: {
					if (c = e === "mouseover" || e === "pointerover", s = e === "mouseout" || e === "pointerout", c && n !== yn && (u = n.relatedTarget || n.fromElement) && (Mt(u) || u[wt])) break a;
					(s || c) && (u = i.window === i ? i : (c = i.ownerDocument) ? c.defaultView || c.parentWindow : window, s ? (c = n.relatedTarget || n.toElement, s = r, c = c ? Mt(c) : null, c !== null && (f = l(c), d = c.tag, c !== f || d !== 5 && d !== 27 && d !== 6) && (c = null)) : (s = null, c = r), s !== c && (d = Kn, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = ir, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = s == null ? u : Pt(s), h = c == null ? u : Pt(c), u = new d(g, m + "leave", s, n, i), u.target = f, u.relatedTarget = h, g = null, Mt(i) === r && (d = new d(p, m + "enter", c, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = s && c ? T(s, c, Yf) : null, s !== null && Xf(o, u, s, d, !1), c !== null && f !== null && Xf(o, f, c, d, !0)));
				}
				a: {
					if (s = r ? Pt(r) : window, c = s.nodeName && s.nodeName.toLowerCase(), c === "select" || c === "input" && s.type === "file") var _ = kr;
					else if (Cr(s)) {
						if (Ar) _ = zr;
						else {
							_ = Lr;
							var v = Ir;
						}
					} else c = s.nodeName, !c || c.toLowerCase() !== "input" || s.type !== "checkbox" && s.type !== "radio" ? r && mn(r.elementType) && (_ = kr) : _ = Rr;
					if (_ &&= _(e, r)) {
						wr(o, _, n, i);
						break a;
					}
					v && v(e, s, r);
				}
				switch (v = r ? Pt(r) : window, e) {
					case "focusin":
						(Cr(v) || v.contentEditable === "true") && (Xr = v, Zr = r, Qr = null);
						break;
					case "focusout":
						Qr = Zr = Xr = null;
						break;
					case "mousedown":
						$r = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						$r = !1, ei(o, n, i);
						break;
					case "selectionchange": if (Yr) break;
					case "keydown":
					case "keyup": ei(o, n, i);
				}
				var y;
				if (dr) b: {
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
				else yr ? _r(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (mr && n.locale !== "ko" && (yr || b !== "onCompositionStart" ? b === "onCompositionEnd" && yr && (y = Nn()) : (An = i, jn = "value" in An ? An.value : An.textContent, yr = !0)), v = Jf(r, b), 0 < v.length && (b = new Zn(b, e, null, n, i), o.push({
					event: b,
					listeners: v
				}), y ? b.data = y : (y = vr(n), y !== null && (b.data = y)))), (y = pr ? br(e, n) : xr(e, n)) && (b = Jf(r, "onBeforeInput"), 0 < b.length && (v = new Zn("onBeforeInput", "beforeinput", null, n, i), o.push({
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
			if (i = i.tag, i !== 5 && i !== 26 && i !== 27 || a === null || (i = En(e, n), i != null && r.unshift(qf(e, i, a)), i = En(e, t), i != null && r.push(qf(e, i, a))), e.tag === 3) return r;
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
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = En(n, a), l != null && o.unshift(qf(n, l, c))) : i || (l = En(n, a), l != null && o.push(qf(n, l, c)))), n = n.return;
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
	function $(e, t, n, r, i, a) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || un(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && un(e, "" + r);
				else return;
				break;
			case "className":
				Jt(e, "class", r);
				break;
			case "tabIndex":
				Jt(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				Jt(e, n, r);
				break;
			case "style":
				pn(e, r, a);
				return;
			case "data": if (t !== "object") {
				Jt(e, "data", r);
				break;
			}
			case "src":
			case "href":
				if (r === "" && (t !== "a" || n !== "href") || r == null || typeof r == "function" || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = _n(r), e.setAttribute(n, r);
				break;
			case "action":
			case "formAction":
				if (typeof r == "function") {
					e.setAttribute(n, "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");
					break;
				}
				if (typeof a == "function" && (n === "formAction" ? (t !== "input" && $(e, t, "name", i.name, i, null), $(e, t, "formEncType", i.formEncType, i, null), $(e, t, "formMethod", i.formMethod, i, null), $(e, t, "formTarget", i.formTarget, i, null)) : ($(e, t, "encType", i.encType, i, null), $(e, t, "method", i.method, i, null), $(e, t, "target", i.target, i, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = _n(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = vn);
				return;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(s(61));
					if (n = r.__html, n != null) {
						if (i.children != null) throw Error(s(60));
						a?.__html !== n && (e.innerHTML = n);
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
				n = _n(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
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
				Q("beforetoggle", e), Q("toggle", e), qt(e, "popover", r);
				break;
			case "xlinkActuate":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				Yt(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				Yt(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				Yt(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				Yt(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				qt(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = hn.get(n) || n, qt(e, n, r);
			else return;
		}
		z = !0;
	}
	function tp(e, t, n, r, i, a) {
		switch (n) {
			case "style":
				pn(e, r, a);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(s(61));
					if (n = r.__html, n != null) {
						if (i.children != null) throw Error(s(60));
						a?.__html !== n && (e.innerHTML = n);
					}
				}
				break;
			case "children":
				if (typeof r == "string") un(e, r);
				else if (typeof r == "number" || typeof r == "bigint") un(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && Q("scroll", e);
				return;
			case "onScrollEnd":
				r != null && Q("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = vn);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref": return;
			case "innerText":
			case "textContent": return;
			default:
				if (!zt.hasOwnProperty(n)) a: {
					if (n[0] === "o" && n[1] === "n" && (i = n.endsWith("Capture"), a = n.slice(2, i ? n.length - 7 : void 0), t = e[Ct] || null, t = t == null ? null : t[n], typeof t == "function" && e.removeEventListener(a, t, i), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(a, r, i);
						break a;
					}
					z = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : qt(e, n, r);
				}
				return;
		}
		z = !0;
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
				var r = !1, i = !1, a;
				for (a in n) if (n.hasOwnProperty(a)) {
					var o = n[a];
					if (o != null) switch (a) {
						case "src":
							r = !0;
							break;
						case "srcSet":
							i = !0;
							break;
						case "children":
						case "dangerouslySetInnerHTML": throw Error(s(137, t));
						default: $(e, t, a, o, n, null);
					}
				}
				i && $(e, t, "srcSet", n.srcSet, n, null), r && $(e, t, "src", n.src, n, null);
				return;
			case "input":
				Q("invalid", e);
				var c = a = o = i = null, l = null, u = null;
				for (r in n) if (n.hasOwnProperty(r)) {
					var d = n[r];
					if (d != null) switch (r) {
						case "name":
							i = d;
							break;
						case "type":
							o = d;
							break;
						case "checked":
							l = d;
							break;
						case "defaultChecked":
							u = d;
							break;
						case "value":
							a = d;
							break;
						case "defaultValue":
							c = d;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (d != null) throw Error(s(137, t));
							break;
						default: $(e, t, r, d, n, null);
					}
				}
				an(e, a, c, l, u, o, i, !1);
				return;
			case "select":
				for (i in Q("invalid", e), r = o = a = null, n) if (n.hasOwnProperty(i) && (c = n[i], c != null)) switch (i) {
					case "value":
						a = c;
						break;
					case "defaultValue":
						o = c;
						break;
					case "multiple": r = c;
					default: $(e, t, i, c, n, null);
				}
				t = a, n = o, e.multiple = !!r, t == null ? n != null && sn(e, !!r, n, !0) : sn(e, !!r, t, !1);
				return;
			case "textarea":
				for (o in Q("invalid", e), a = i = r = null, n) if (n.hasOwnProperty(o) && (c = n[o], c != null)) switch (o) {
					case "value":
						r = c;
						break;
					case "defaultValue":
						i = c;
						break;
					case "children":
						a = c;
						break;
					case "dangerouslySetInnerHTML":
						if (c != null) throw Error(s(91));
						break;
					default: $(e, t, o, c, n, null);
				}
				ln(e, r, i, a);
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
					case "dangerouslySetInnerHTML": throw Error(s(137, t));
					default: $(e, t, u, r, n, null);
				}
				return;
			default: if (mn(t)) {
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
				var i = null, a = null, o = null, c = null, l = null, u = null, d = null;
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
							m !== f && (z = !0), a = m;
							break;
						case "name":
							m !== f && (z = !0), i = m;
							break;
						case "checked":
							m !== f && (z = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (z = !0), d = m;
							break;
						case "value":
							m !== f && (z = !0), o = m;
							break;
						case "defaultValue":
							m !== f && (z = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(s(137, t));
							break;
						default: m !== f && $(e, t, p, m, r, f);
					}
				}
				rn(e, o, c, l, u, d, a, i);
				return;
			case "select":
				for (a in m = o = c = p = null, n) if (l = n[a], n.hasOwnProperty(a) && l != null) switch (a) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(a) || $(e, t, a, null, r, l);
				}
				for (i in r) if (a = r[i], l = n[i], r.hasOwnProperty(i) && (a != null || l != null)) switch (i) {
					case "value":
						a !== l && (z = !0), p = a;
						break;
					case "defaultValue":
						a !== l && (z = !0), c = a;
						break;
					case "multiple": a !== l && (z = !0), o = a;
					default: a !== l && $(e, t, i, a, r, l);
				}
				t = c, n = o, r = m, p == null ? !!r != !!n && (t == null ? sn(e, !!n, n ? [] : "", !1) : sn(e, !!n, t, !0)) : sn(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (i = n[c], n.hasOwnProperty(c) && i != null && !r.hasOwnProperty(c)) switch (c) {
					case "value": break;
					case "children": break;
					default: $(e, t, c, null, r, i);
				}
				for (o in r) if (i = r[o], a = n[o], r.hasOwnProperty(o) && (i != null || a != null)) switch (o) {
					case "value":
						i !== a && (z = !0), p = i;
						break;
					case "defaultValue":
						i !== a && (z = !0), m = i;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (i != null) throw Error(s(91));
						break;
					default: i !== a && $(e, t, o, i, r, a);
				}
				cn(e, p, m);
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
						p !== m && (z = !0), e.selected = p && typeof p != "function" && typeof p != "symbol";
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
						if (p != null) throw Error(s(137, t));
						break;
					default: $(e, t, u, p, r, m);
				}
				return;
			default: if (mn(t)) {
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
		return n = lp(n).createElement(e), n[St] = r, n[Ct] = t, np(n, e, t), It(n), n;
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
						a[kt] || s === "SCRIPT" || s === "STYLE" || s === "LINK" && a.rel.toLowerCase() === "stylesheet" || n.removeChild(a), a = o;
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
		return t = typeof t == "number" ? { duration: t } : E({}, t), t.pseudoElement = this._selector, this._scope.animate(e, t);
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
		var a = Mt(i);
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
		return e & Node.DOCUMENT_POSITION_PRECEDING ? ((t = !!a) && !(t = a === n) && (t = T(n, a, w), t === null ? t = !1 : (h(t, !0, C, a, n), a = x, x = null, t = a !== null)), t) : e & Node.DOCUMENT_POSITION_FOLLOWING ? ((t = !!a) && !(t = a === r) && (t = T(r, a, w), t === null ? t = !1 : (h(t, !0, ee, a, r), a = x, S = x = null, t = a !== null)), t) : !1;
	}
	function Zp(e, t) {
		var n = e.ownerDocument.createRange();
		n.selectNodeContents(e), e = n.getBoundingClientRect(), window.scrollTo(window.scrollX + e.left, t ? window.scrollY + e.top : window.scrollY + e.bottom - window.innerHeight);
	}
	Fp.prototype.scrollIntoView = function(e) {
		if (typeof e == "object") throw Error(s(566));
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
			var i = t[r];
			i.tag === 6 ? (i = b(i), Zp(i, n)) : b(i).scrollIntoView(e), r += n ? -1 : 1;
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
					nm(n), jt(n);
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
			} else if (!e[kt]) switch (t) {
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
				if (e = t.documentElement, !e) throw Error(s(452));
				return e;
			case "head":
				if (e = t.head, !e) throw Error(s(453));
				return e;
			case "body":
				if (e = t.body, !e) throw Error(s(454));
				return e;
			default: throw Error(s(451));
		}
	}
	function gm(e, t, n) {
		for (var r in n) {
			var i = n[r];
			n.hasOwnProperty(r) && i != null && $(e, t, r, null, rp, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === vn && (e.onclick = null), jt(e);
	}
	function _m(e) {
		for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
		jt(e);
	}
	var vm = /* @__PURE__ */ new Map(), ym = /* @__PURE__ */ new Set();
	function bm(e) {
		if (typeof e.getRootNode == "function") {
			var t = e.getRootNode();
			if (t.nodeType === 9 || t.nodeType === 11) return t;
		}
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	var xm = F.d;
	F.d = {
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
		var t = Nt(e);
		t !== null && t.tag === 5 && t.type === "form" ? tc(t) : xm.r(e);
	}
	var wm = typeof document > "u" ? null : document;
	function Tm(e, t, n) {
		var r = wm;
		if (r && typeof t == "string" && t) {
			var i = nn(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), ym.has(i) || (ym.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), np(t, "link", e), It(t), r.head.appendChild(t)));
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
			var i = "link[rel=\"preload\"][as=\"" + nn(t) + "\"]";
			t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + nn(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + nn(n.imageSizes) + "\"]")) : i += "[href=\"" + nn(e) + "\"]";
			var a = i;
			switch (t) {
				case "style":
					a = Pm(e);
					break;
				case "script": a = Rm(e);
			}
			if (!(vm.has(a) || (e = E({
				rel: "preload",
				href: t === "image" && n && n.imageSrcSet ? void 0 : e,
				as: t
			}, n), vm.set(a, e), r.querySelector(i) !== null || t === "style" && r.querySelector(Fm(a)) || t === "script" && r.querySelector(zm(a))))) {
				var o = r.createElement("link");
				np(o, "link", e), t === "style" && (o[At] = !0, o.onload = o.onerror = function() {
					Lt(o);
				}), It(o), r.head.appendChild(o);
			}
		}
	}
	function km(e, t) {
		xm.m(e, t);
		var n = wm;
		if (n && e) {
			var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + nn(r) + "\"][href=\"" + nn(e) + "\"]", a = i;
			switch (r) {
				case "audioworklet":
				case "paintworklet":
				case "serviceworker":
				case "sharedworker":
				case "worker":
				case "script": a = Rm(e);
			}
			if (!vm.has(a) && (e = E({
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
				r = n.createElement("link"), np(r, "link", e), It(r), n.head.appendChild(r);
			}
		}
	}
	function Am(e, t, n) {
		xm.S(e, t, n);
		var r = wm;
		if (r && e) {
			var i = Ft(r).hoistableStyles, a = Pm(e);
			t ||= "default";
			var o = i.get(a);
			if (!o) {
				var s = {
					loading: 0,
					preload: null
				};
				if (o = r.querySelector(Fm(a))) s.loading = 5;
				else {
					e = E({
						rel: "stylesheet",
						href: e,
						"data-precedence": t
					}, n), (n = vm.get(a)) && Hm(e, n);
					var c = o = r.createElement("link");
					It(c), np(c, "link", e), c._p = new Promise(function(e, t) {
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
			var r = Ft(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = E({
				src: e,
				async: !0
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), It(a), np(a, "link", e), n.head.appendChild(a)), a = {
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
			var r = Ft(n).hoistableScripts, i = Rm(e), a = r.get(i);
			a || (a = n.querySelector(zm(i)), a || (e = E({
				src: e,
				async: !0,
				type: "module"
			}, t), (t = vm.get(i)) && Um(e, t), a = n.createElement("script"), It(a), np(a, "link", e), n.head.appendChild(a)), a = {
				type: "script",
				instance: a,
				count: 1,
				state: null
			}, r.set(i, a));
		}
	}
	function Nm(e, t, n, r) {
		var i = (i = we.current) ? bm(i) : null;
		if (!i) throw Error(s(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = Pm(n.href), t = Ft(i).hoistableStyles, r = t.get(n), r || (r = {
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
					var a = Ft(i).hoistableStyles, o = a.get(e);
					if (o || (i = i.ownerDocument || i, o = {
						type: "stylesheet",
						instance: null,
						count: 0,
						state: {
							loading: 0,
							preload: null
						}
					}, a.set(e, o), (a = i.querySelector(Fm(e))) ? a._p || (o.instance = a, o.state.loading = 5) : (a = vm.get(e), a || (a = {
						rel: "preload",
						as: "style",
						href: n.href,
						crossOrigin: n.crossOrigin,
						integrity: n.integrity,
						media: n.media,
						hrefLang: n.hrefLang,
						referrerPolicy: n.referrerPolicy
					}, vm.set(e, a)), Lm(i, e, a, o.state))), t && r === null) throw Error(s(528, ""));
					return o;
				}
				if (t && r !== null) throw Error(s(529, ""));
				return null;
			case "script": return t = n.async, n = n.src, typeof n == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = Rm(n), t = Ft(i).hoistableScripts, r = t.get(n), r || (r = {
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
			default: throw Error(s(444, e));
		}
	}
	function Pm(e) {
		return "href=\"" + nn(e) + "\"";
	}
	function Fm(e) {
		return "link[rel=\"stylesheet\"][" + e + "]";
	}
	function Im(e) {
		return E({}, e, {
			"data-precedence": e.precedence,
			precedence: null
		});
	}
	function Lm(e, t, n, r) {
		if (t = e.querySelector("link[rel=\"preload\"][as=\"style\"][" + t + "]")) {
			if (!0 !== t[At]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[At] = !0, t.onload = t.onerror = Lt.bind(null, t), np(t, "link", n), It(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function Rm(e) {
		return "[src=\"" + nn(e) + "\"]";
	}
	function zm(e) {
		return "script[async]" + e;
	}
	function Bm(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + nn(n.href) + "\"]");
				if (r) return t.instance = r, It(r), r;
				var i = E({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), It(r), np(r, "style", i), Vm(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				i = Pm(n.href);
				var a = e.querySelector(Fm(i));
				if (a) return t.state.loading |= 4, t.instance = a, It(a), a;
				r = Im(n), (i = vm.get(i)) && Hm(r, i), a = (e.ownerDocument || e).createElement("link"), It(a);
				var o = a;
				return o._p = new Promise(function(e, t) {
					o.onload = e, o.onerror = t;
				}), np(a, "link", r), t.state.loading |= 4, Vm(a, n.precedence, e), t.instance = a;
			case "script": return a = Rm(n.src), (i = e.querySelector(zm(a))) ? (t.instance = i, It(i), i) : (r = n, (i = vm.get(a)) && (r = E({}, n), Um(r, i)), e = e.ownerDocument || e, i = e.createElement("script"), It(i), np(i, "link", r), e.head.appendChild(i), t.instance = i);
			case "void": return null;
			default: throw Error(s(443, t.type));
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
			if (!(a[kt] || a[St] || e === "link" && a.getAttribute("rel") === "stylesheet") && a.namespaceURI !== "http://www.w3.org/2000/svg") {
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
					t = a._p, typeof t == "object" && t && typeof t.then == "function" && (e.count++, e = nh.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, It(a);
					return;
				}
				a = t.ownerDocument || t, r = Im(r), (i = vm.get(i)) && Hm(r, i), a = a.createElement("link"), It(a);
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
		$$typeof: ae,
		Provider: null,
		Consumer: null,
		_currentValue: _e,
		_currentValue2: _e,
		_threadCount: 0
	};
	function ch(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = dt(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = dt(0), this.hiddenUpdates = dt(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function lh(e, t, n, r, i, a, o, s, c, l, u, d) {
		return e = new ch(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = ji(3, null, null, t), e.current = a, a.stateNode = e, t = Aa(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
			element: r,
			isDehydrated: n,
			cache: t
		}, po(a), e;
	}
	function uh(e) {
		return e ? (e = ki, e) : ki;
	}
	function dh(e, t, n, r, i, a) {
		i = uh(i), r.context === null ? r.context = i : r.pendingContext = i, r = ho(t), r.payload = { element: n }, a = a === void 0 ? null : a, a !== null && (r.callback = a), n = go(e, r, t), n !== null && (Pd(n, e, t), _o(n, e, t));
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
			var t = Ei(e, 67108864);
			t !== null && Pd(t, e, 67108864), ph(e, 67108864);
		}
	}
	function hh(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = jd();
			t = _t(t);
			var n = Ei(e, t);
			n !== null && Pd(n, e, t), ph(e, t);
		}
	}
	var gh = !0;
	function _h(e, t, n, r) {
		var i = P.T;
		P.T = null;
		var a = F.p;
		try {
			F.p = 2, yh(e, t, n, r);
		} finally {
			F.p = a, P.T = i;
		}
	}
	function vh(e, t, n, r) {
		var i = P.T;
		P.T = null;
		var a = F.p;
		try {
			F.p = 8, yh(e, t, n, r);
		} finally {
			F.p = a, P.T = i;
		}
	}
	function yh(e, t, n, r) {
		if (gh) {
			var i = bh(r);
			if (i === null) Kf(e, t, r, xh, n), Mh(e, r);
			else if (Ph(i, e, t, n, r)) r.stopPropagation();
			else if (Mh(e, r), t & 4 && -1 < jh.indexOf(e)) {
				for (; i !== null;) {
					var a = Nt(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if (a = a.stateNode, a.current.memoizedState.isDehydrated) {
								var o = ot(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - $e(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									Ef(a), !(K & 6) && (gd = Ve() + 500, Df(0, !1));
								}
							}
							break;
						case 31:
						case 13: s = Ei(a, 2), s !== null && Pd(s, a, 2), zd(), ph(a, 2);
					}
					if (a = bh(r), a === null && Kf(e, t, r, xh, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else Kf(e, t, r, null, n);
		}
	}
	function bh(e) {
		return e = bn(e), Sh(e);
	}
	var xh = null;
	function Sh(e) {
		if (xh = null, e = Mt(e), e !== null) {
			var t = l(e);
			if (t === null) e = null;
			else {
				var n = t.tag;
				if (n === 13) {
					if (e = u(t), e !== null) return e;
					e = null;
				} else if (n === 31) {
					if (e = d(t), e !== null) return e;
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
			case "message": switch (He()) {
				case Ue: return 2;
				case We: return 8;
				case Ge:
				case Ke: return 32;
				case qe: return 268435456;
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
		}, t !== null && (t = Nt(t), t !== null && mh(t)), e) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i), e);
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
		var t = Mt(e.target);
		if (t !== null) {
			var n = l(t);
			if (n !== null) {
				if (t = n.tag, t === 13) {
					if (t = u(n), t !== null) {
						e.blockedOn = t, bt(e.priority, function() {
							hh(n);
						});
						return;
					}
				} else if (t === 31) {
					if (t = d(n), t !== null) {
						e.blockedOn = t, bt(e.priority, function() {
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
				yn = r, n.target.dispatchEvent(r), yn = null;
			} else return t = Nt(n), t !== null && mh(t), e.blockedOn = n, !1;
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
				var a = Nt(n);
				a !== null && (e.splice(t, 3), t -= 3, $s(a, {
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
			var i = n[r], a = n[r + 1], o = i[Ct] || null;
			if (typeof a == "function") o || Vh(n);
			else if (o) {
				var s = null;
				if (a && a.hasAttribute("formAction")) {
					if (i = a, o = a[Ct] || null) s = o.formAction;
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
		if (t === null) throw Error(s(409));
		var n = t.current;
		dh(n, jd(), e, t, null, null);
	}, Gh.prototype.unmount = Wh.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			dh(e.current, 2, null, e, null, null), zd(), t[wt] = null;
		}
	};
	function Gh(e) {
		this._internalRoot = e;
	}
	Gh.prototype.unstable_scheduleHydration = function(e) {
		if (e) {
			var t = yt();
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
	if (Kh !== "19.3.1") throw Error(s(527, Kh, "19.3.1"));
	F.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(s(188)) : (e = Object.keys(e).join(","), Error(s(268, e)));
		return e = p(t), e = e === null ? null : m(e), e = e === null ? null : e.stateNode, e;
	};
	var qh = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: P,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var Jh = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!Jh.isDisabled && Jh.supportsFiber) try {
			Xe = Jh.inject(qh), Ze = Jh;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!c(e)) throw Error(s(299));
		var n = !1, r = "", i = Sc, a = Cc, o = wc;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (i = t.onUncaughtError), t.onCaughtError !== void 0 && (a = t.onCaughtError), t.onRecoverableError !== void 0 && (o = t.onRecoverableError)), t = lh(e, 1, !1, null, null, n, r, null, i, a, o, Uh), e[wt] = t.current, Wf(e), new Wh(t);
	};
})), c = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = s();
})), l = n(), u = i(), d = c();
function f({ createElement: e, createRoot: t, flushSync: n } = {}) {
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
// frontend/react/platform/crm-runtime.ts
var p = (0, l.createContext)(null);
function m({ auth: e, api: t, workspace: n }) {
	return {
		auth: e,
		api: t,
		workspace: n
	};
}
function h({ runtime: e, children: t }) {
	return (0, l.createElement)(p.Provider, { value: e }, t);
}
function g() {
	return (0, l.useContext)(p);
}
function _() {
	let e = g();
	if (e === null) throw Error("useCrmRuntime must be used inside a CrmRuntimeProvider.");
	return e;
}
// frontend/time-tracker-duration-format.js
function v(e) {
	if (!Number.isFinite(e) || e < 0 || !Number.isSafeInteger(Math.round(e))) return "—";
	let t = Math.floor(e / 1e3), n = Math.floor(t / 3600), r = Math.floor(t % 3600 / 60);
	return String(n).padStart(2, "0") + ":" + String(r).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
}
// frontend/time-tracker-time-format.js
var y = "Asia/Manila", b = (e) => e instanceof Date ? Number.isFinite(e.getTime()) : (typeof e == "string" || typeof e == "number") && Number.isFinite(new Date(e).getTime());
function x(e, { seconds: t = !1 } = {}) {
	return b(e) ? new Intl.DateTimeFormat("en-US", {
		timeZone: y,
		hour: "2-digit",
		minute: "2-digit",
		...t ? { second: "2-digit" } : {},
		hour12: !0
	}).format(new Date(e)) : "—";
}
function S(e, { seconds: t = !1 } = {}) {
	return b(e) ? new Intl.DateTimeFormat("en-US", {
		timeZone: y,
		month: "short",
		day: "numeric",
		year: "numeric"
	}).format(new Date(e)) + ", " + x(e, { seconds: t }) : "—";
}
function C(e) {
	return b(e) ? new Intl.DateTimeFormat("en-US", {
		timeZone: y,
		month: "short",
		day: "numeric"
	}).format(new Date(e)) + ", " + x(e) : "—";
}
function ee(e) {
	let t = String(e ?? "").trim(), n = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(t);
	if (n) {
		let e = Number(n[1]) % 12 + (n[3].toUpperCase() === "PM" ? 12 : 0);
		return String(e).padStart(2, "0") + ":" + n[2];
	}
	if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return t;
	throw Error("Enter a valid time, such as 07:30 PM.");
}
function w(e) {
	try {
		let t = ee(e), n = Number(t.slice(0, 2));
		return String(n % 12 || 12).padStart(2, "0") + t.slice(2) + (n < 12 ? " AM" : " PM");
	} catch {
		return "—";
	}
}
function T(e) {
	let t = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(String(e ?? ""));
	return t ? t[1] + " " + w(t[2] + ":" + t[3]) : "";
}
function E(e) {
	let t = String(e ?? "").trim(), n = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/.exec(t);
	if (!n) throw Error("Enter a Philippine date and 12-hour time, e.g. 2026-11-20 07:30 PM.");
	return n[1] + "T" + ee(n[2]);
}
// frontend/apps/TimeTracker/time-tracker-policy.js
var D = Object.freeze([
	"Office-Base Duty",
	"Offsite (Home)",
	"Local Field Works",
	"Out of Town Assignment",
	"International Field Assignments"
]), te = 36e5, O = 8 * te, k = 24 * te;
function ne(e) {
	let t = new Date(e).getTime();
	if (!Number.isFinite(t)) return null;
	let n = new Date(t + O);
	return n.getUTCHours() * 60 + n.getUTCMinutes();
}
function re(e) {
	let t = new Date(e).getTime();
	return Number.isFinite(t) ? new Date(t + O).toISOString().slice(0, 10) : null;
}
function ie(e, t) {
	let n = new Date(e).getTime(), r = new Date(t).getTime();
	if (!Number.isFinite(n) || !Number.isFinite(r) || r <= n) return 0;
	let i = 0, a = Math.floor((n + O) / k), o = Math.floor((r + O) / k);
	for (let e = a; e <= o && e < a + 370; e++) {
		let t = e * k + 4 * te, a = e * k + 5 * te;
		i += Math.max(0, Math.min(r, a) - Math.max(n, t));
	}
	return Math.max(0, r - n - i);
}
function ae(e, t, n) {
	let r = Date.parse(e), i = Date.parse(t);
	return !Number.isFinite(r) || !Number.isFinite(i) || i < r ? null : Number.isSafeInteger(n) && n >= 0 && n <= 26784e5 ? n : ie(e, t);
}
Object.freeze({
	"image/jpeg": "jpeg",
	"image/png": "png",
	"image/webp": "webp"
});
function oe(e) {
	return String(e ?? "").replace(/[&<>"']/g, (e) => ({
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		"\"": "&quot;",
		"'": "&#39;"
	})[e]);
}
function se(e, { path: t, userId: n } = {}) {
	let r = t && n ? " data-avatar-path=\"" + oe(t) + "\" data-avatar-user-id=\"" + oe(n) + "\"" : "";
	return "<span data-avatar-initials aria-hidden=\"true\">" + oe(e || "U") + "</span><img data-avatar-current alt=\"\" hidden" + r + " />";
}
Object.freeze({
	mode: "number",
	prefix: "",
	zeros: 2,
	copy: "id"
});
var ce = "2.119.2", le = 3e4;
3 * le, 2 * le, `${ce}`;
var ue = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split(""), de = " 	\n\r=".split("");
(() => {
	let e = Array(128);
	for (let t = 0; t < e.length; t += 1) e[t] = -1;
	for (let t = 0; t < de.length; t += 1) e[de[t].charCodeAt(0)] = -2;
	for (let t = 0; t < ue.length; t += 1) e[ue[t].charCodeAt(0)] = t;
	return e;
})();
var fe = () => typeof window < "u" && typeof document < "u", pe = {
	tested: !1,
	writable: !1
};
globalThis && (() => {
	if (!fe()) return !1;
	try {
		if (typeof globalThis.localStorage != "object") return !1;
	} catch {
		return !1;
	}
	if (pe.tested) return pe.writable;
	let e = `lswt-${Math.random()}${Math.random()}`;
	try {
		globalThis.localStorage.setItem(e, e), globalThis.localStorage.removeItem(e), pe.tested = !0, pe.writable = !0;
	} catch {
		pe.tested = !0, pe.writable = !1;
	}
	return pe.writable;
})() && globalThis.localStorage && globalThis.localStorage.getItem("supabase.gotrue-js.locks.debug");
function me() {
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
}(), me();
var A = "00000000-0000-4000-8000-000000000001";
Object.freeze({
	WORK_MANAGEMENT: "work-management",
	PERSONAL_MAIN: "personal-main",
	OTHER: "other",
	UNKNOWN: "unknown"
});
var he = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function j(e) {
	return typeof e == "string" && he.test(e);
}
// frontend/apps/ProjectLeads/registration.js
var ge = Object.freeze({
	id: "project-leads",
	moduleId: "project-leads",
	name: "Project Leads Pre-Design Engineering",
	route: "#/project-leads",
	ownerWorkspaceId: A,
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
}), M = "daily-department-activity", N = Object.freeze({
	id: M,
	moduleKey: null,
	name: "WorkTracer Portal",
	label: "WorkTracer Portal",
	routeKind: "auxiliary",
	route: "#/" + M,
	navigationOrder: 160,
	boardId: null,
	ownerWorkspaceId: A
}), P = "#/employee-evaluation", F = "#/chatroom", _e = [
	"not_started",
	"in_progress",
	"blocked",
	"done"
], ve = Object.freeze([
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
Object.freeze(_e);
// frontend/workspace-application-ownership.js
var ye = Object.freeze({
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
}), be = Object.freeze({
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
		route: P,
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
}), xe = Object.freeze(ve.map((e) => {
	let t = be[e.key], n = ye[e.key];
	if (!t || !j(n)) throw Error(`Workspace application ownership is incomplete for ${e.key}.`);
	return Object.freeze({
		id: e.key,
		moduleKey: e.key,
		name: e.name,
		label: t.label,
		routeKind: t.kind,
		route: t.route,
		navigationOrder: t.order,
		boardId: n,
		ownerWorkspaceId: A
	});
})), I = Object.freeze([
	N,
	ge,
	Object.freeze({
		id: "inventory",
		moduleKey: null,
		name: "WASS/PSTI Inventory",
		label: "WASS/PSTI Inventory",
		routeKind: "auxiliary",
		route: "#/inventory",
		navigationOrder: 180,
		boardId: null,
		ownerWorkspaceId: A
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
		ownerWorkspaceId: A
	}),
	Object.freeze({
		id: "fm1-ticketing",
		moduleKey: null,
		name: "FM1 Ticketing",
		label: "FM1 Ticketing",
		routeKind: "auxiliary",
		route: "#/fm1",
		navigationOrder: 10,
		boardId: null,
		ownerWorkspaceId: A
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
		ownerWorkspaceId: A
	}),
	Object.freeze({
		id: "talkbox",
		moduleKey: "toolbox",
		name: "TalkBox",
		label: "TalkBox",
		routeKind: "auxiliary",
		route: "#/talkbox",
		navigationOrder: 70,
		boardId: null,
		requiresBoardModuleKey: "toolbox",
		ownerWorkspaceId: A
	}),
	Object.freeze({
		id: "chatroom",
		moduleKey: null,
		name: "Chatroom",
		label: "Chatroom",
		routeKind: "auxiliary",
		route: F,
		navigationOrder: 75,
		boardId: null,
		ownerWorkspaceId: A
	})
]), Se = Object.freeze([...xe, ...I].sort((e, t) => e.navigationOrder - t.navigationOrder));
Object.freeze([
	"fm1-ticketing",
	"paseo-de-lomboy",
	"chatroom",
	"daily-department-activity",
	"intracom",
	"inventory"
]), new Map(Se.map((e) => [e.id, e])), Object.freeze({
	"time-tracker": Object.freeze({
		boardId: ye.timetracker,
		workspaceId: A,
		name: "TimeTracker Attendance",
		marker: "[APSYNTRA:MODULE:timetracker:v1]"
	}),
	"fund-released-tracker": Object.freeze({
		boardId: ye.frt,
		workspaceId: A,
		name: "Fund Released Tracker",
		marker: "[APSYNTRA:MODULE:frt:v1]"
	}),
	"fueltrack-plus": Object.freeze({
		boardId: ye.fueltrack,
		workspaceId: A,
		name: "FuelTrack+ v3",
		marker: "[APSYNTRA:MODULE:fueltrack:v1]"
	}),
	tradelink: Object.freeze({
		boardId: ye.tradelink,
		workspaceId: A,
		name: "TradeLink",
		marker: "[APSYNTRA:MODULE:tradelink:v1]"
	})
}), Object.freeze({
	"time-tracker": "time-tracker",
	"fund-tracker": "fund-released-tracker",
	fueltrack: "fueltrack-plus",
	tradelink: "tradelink"
});
// frontend/board/presentation/discussion-emoji-data.js
var Ce = {
	people: [
		[
			"😀",
			"Grinning face",
			"grinning",
			":D :-D",
			{}
		],
		[
			"😃",
			"Grinning face with big eyes",
			"smiley",
			":D :-D",
			{}
		],
		[
			"😄",
			"Grinning face with smiling eyes",
			"smile",
			":D :-D",
			{}
		],
		[
			"😁",
			"Beaming face with smiling eyes",
			"grin",
			":D",
			{}
		],
		[
			"😆",
			"Grinning squinting face",
			"laughing, satisfied",
			"xD XD",
			{}
		],
		[
			"😅",
			"Grinning face with sweat",
			"sweat smile",
			"':D",
			{}
		],
		[
			"🤣",
			"Rolling on the floor laughing",
			"rofl",
			"",
			{}
		],
		[
			"😂",
			"Face with tears of joy",
			"joy",
			":'D",
			{}
		],
		[
			"🙂",
			"Slightly smiling face",
			"",
			":) :-)",
			{}
		],
		[
			"🙃",
			"Upside-down face",
			"",
			"",
			{}
		],
		[
			"😉",
			"Winking face",
			"wink",
			";) ;-)",
			{}
		],
		[
			"😊",
			"Smiling face with smiling eyes",
			"blush",
			"",
			{}
		],
		[
			"😇",
			"Smiling face with halo",
			"innocent",
			"",
			{}
		],
		[
			"🥰",
			"Smiling face with hearts",
			"smiling face with three hearts",
			"",
			{}
		],
		[
			"😍",
			"Smiling face with heart-eyes",
			"heart eyes",
			"<3",
			{}
		],
		[
			"🤩",
			"Star-struck",
			"",
			"",
			{}
		],
		[
			"😘",
			"Face blowing a kiss",
			"kissing heart",
			":* :-*",
			{}
		],
		[
			"😗",
			"Kissing face",
			"kissing",
			"",
			{}
		],
		[
			"☺️",
			"Smiling face",
			"relaxed",
			":) :-)",
			{}
		],
		[
			"😚",
			"Kissing face with closed eyes",
			"kissing closed eyes",
			"",
			{}
		],
		[
			"😙",
			"Kissing face with smiling eyes",
			"kissing smiling eyes",
			"",
			{}
		],
		[
			"🥲",
			"Smiling face with tear",
			"",
			"",
			{}
		],
		[
			"😋",
			"Face savoring food",
			"yum",
			"",
			{}
		],
		[
			"😛",
			"Face with Stuck-out Tongue",
			"stuck out tongue",
			":p :-p :b :-b",
			{}
		],
		[
			"😜",
			"Winking face with tongue",
			"stuck out tongue winking eye",
			";p ;-p",
			{}
		],
		[
			"🤪",
			"Zany face",
			"",
			"",
			{}
		],
		[
			"😝",
			"Squinting face with tongue",
			"stuck out tongue closed eyes",
			"xP x-P",
			{}
		],
		[
			"🤑",
			"Money-mouth face",
			"",
			"",
			{}
		],
		[
			"🤗",
			"Hugging face",
			"hugs",
			"",
			{}
		],
		[
			"🤭",
			"Face with hand over mouth",
			"hand over mouth",
			"",
			{}
		],
		[
			"🤫",
			"Shushing face",
			"",
			"",
			{}
		],
		[
			"🤔",
			"Thinking face",
			"thinking",
			"",
			{}
		],
		[
			"🤐",
			"Zipper-mouth face",
			"",
			"",
			{}
		],
		[
			"🤨",
			"Face with raised eyebrow",
			"raised eyebrow",
			"",
			{}
		],
		[
			"😐",
			"Neutral face",
			"",
			":| :-|",
			{}
		],
		[
			"😑",
			"Expressionless face",
			"expressionless",
			"",
			{}
		],
		[
			"😶",
			"Face without mouth",
			"no mouth",
			"",
			{}
		],
		[
			"😶‍🌫️",
			"Face in clouds",
			"",
			"",
			{}
		],
		[
			"😏",
			"Smirking face",
			"smirk",
			"",
			{}
		],
		[
			"😒",
			"Unamused face",
			"unamused",
			"",
			{}
		],
		[
			"🙄",
			"Face with rolling eyes",
			"roll eyes",
			"",
			{}
		],
		[
			"😬",
			"Grimacing face",
			"grimacing",
			"",
			{}
		],
		[
			"😮‍💨",
			"Face exhaling",
			"",
			"",
			{}
		],
		[
			"🤥",
			"Lying face",
			"",
			"",
			{}
		],
		[
			"😌",
			"Relieved face",
			"relieved",
			"",
			{}
		],
		[
			"😔",
			"Pensive face",
			"pensive",
			"",
			{}
		],
		[
			"😪",
			"Sleepy face",
			"sleepy",
			"",
			{}
		],
		[
			"🤤",
			"Drooling face",
			"",
			"",
			{}
		],
		[
			"😴",
			"Sleeping face",
			"sleeping",
			"",
			{}
		],
		[
			"😷",
			"Face with medical mask",
			"mask",
			"",
			{}
		],
		[
			"🤒",
			"Face with thermometer",
			"",
			"",
			{}
		],
		[
			"🤕",
			"Face with head-bandage",
			"",
			"",
			{}
		],
		[
			"🤢",
			"Nauseated face",
			"",
			"",
			{}
		],
		[
			"🤮",
			"Face vomiting",
			"vomiting face",
			"",
			{}
		],
		[
			"🤧",
			"Sneezing face",
			"",
			"",
			{}
		],
		[
			"🥵",
			"Hot face",
			"",
			"",
			{}
		],
		[
			"🥶",
			"Cold face",
			"",
			"",
			{}
		],
		[
			"🥴",
			"Woozy face",
			"",
			"",
			{}
		],
		[
			"😵",
			"Knocked-out face",
			"dizzy face",
			"",
			{}
		],
		[
			"😵‍💫",
			"Face with spiral eyes",
			"",
			"",
			{}
		],
		[
			"🤯",
			"Exploding head",
			"",
			"",
			{}
		],
		[
			"🤠",
			"Cowboy hat face",
			"",
			"",
			{}
		],
		[
			"🥳",
			"Partying face",
			"",
			"",
			{}
		],
		[
			"🥸",
			"Disguised face",
			"",
			"",
			{}
		],
		[
			"😎",
			"Smiling face with sunglasses",
			"",
			"B) B-)",
			{}
		],
		[
			"🤓",
			"Nerd face",
			"",
			"",
			{}
		],
		[
			"🧐",
			"Face with monocle",
			"monocle face",
			"",
			{}
		],
		[
			"😕",
			"Confused face",
			"confused",
			":/ :-/",
			{}
		],
		[
			"😟",
			"Worried face",
			"worried",
			"",
			{}
		],
		[
			"🙁",
			"Slightly frowning face",
			"",
			"",
			{}
		],
		[
			"☹️",
			"Frowning face",
			"",
			"",
			{}
		],
		[
			"😮",
			"Face with open mouth",
			"open mouth",
			":o :-o",
			{}
		],
		[
			"😯",
			"Hushed face",
			"hushed",
			"",
			{}
		],
		[
			"😲",
			"Astonished face",
			"astonished",
			"",
			{}
		],
		[
			"😳",
			"Flushed face",
			"flushed",
			"",
			{}
		],
		[
			"🥺",
			"Pleading face",
			"",
			"",
			{}
		],
		[
			"😦",
			"Frowning face with open mouth",
			"frowning",
			"",
			{}
		],
		[
			"😧",
			"Anguished face",
			"anguished",
			"",
			{}
		],
		[
			"😨",
			"Fearful face",
			"fearful",
			"",
			{}
		],
		[
			"😰",
			"Anxious face with sweat",
			"cold sweat",
			"",
			{}
		],
		[
			"😥",
			"Sad but relieved face",
			"disappointed relieved",
			"",
			{}
		],
		[
			"😢",
			"Crying face",
			"cry",
			":'(",
			{}
		],
		[
			"😭",
			"Loudly crying face",
			"sob",
			":'-(",
			{}
		],
		[
			"😱",
			"Face screaming in fear",
			"scream",
			"",
			{}
		],
		[
			"😖",
			"Confounded face",
			"confounded",
			"",
			{}
		],
		[
			"😣",
			"Persevering face",
			"persevere",
			"",
			{}
		],
		[
			"😞",
			"Disappointed face",
			"disappointed",
			":( :-(",
			{}
		],
		[
			"😓",
			"Downcast face with sweat",
			"sweat",
			"",
			{}
		],
		[
			"😩",
			"Weary face",
			"weary",
			"",
			{}
		],
		[
			"😫",
			"Tired face",
			"",
			"",
			{}
		],
		[
			"🥱",
			"Yawning face",
			"",
			"",
			{}
		],
		[
			"😤",
			"Face with steam from nose",
			"triumph",
			"",
			{}
		],
		[
			"😡",
			"Pouting face",
			"pout, rage",
			">:(",
			{}
		],
		[
			"😠",
			"Angry face",
			"angry",
			"",
			{}
		],
		[
			"🤬",
			"Face with symbols on mouth",
			"cursing face",
			"",
			{}
		],
		[
			"😈",
			"Smiling face with horns",
			"smiling imp",
			"",
			{}
		],
		[
			"👿",
			"Angry face with horns",
			"imp",
			"",
			{}
		],
		[
			"💀",
			"Skull",
			"",
			"",
			{}
		],
		[
			"☠️",
			"Skull and crossbones",
			"",
			"",
			{}
		],
		[
			"💩",
			"Pile of poo",
			"hankey, poop, shit",
			"",
			{}
		],
		[
			"🤡",
			"Clown face",
			"",
			"",
			{}
		],
		[
			"👹",
			"Ogre",
			"japanese ogre",
			"",
			{}
		],
		[
			"👺",
			"Goblin",
			"japanese goblin",
			"",
			{}
		],
		[
			"👻",
			"Ghost",
			"",
			"",
			{}
		],
		[
			"👽",
			"Alien",
			"",
			"",
			{}
		],
		[
			"👾",
			"Alien monster",
			"space invader",
			"",
			{}
		],
		[
			"🤖",
			"Robot",
			"",
			"",
			{}
		],
		[
			"😺",
			"Grinning cat",
			"smiley cat",
			"",
			{}
		],
		[
			"😸",
			"Grinning cat with smiling eyes",
			"smile cat",
			"",
			{}
		],
		[
			"😹",
			"Cat with tears of joy",
			"joy cat",
			"",
			{}
		],
		[
			"😻",
			"Smiling cat with heart-eyes",
			"heart eyes cat",
			"",
			{}
		],
		[
			"😼",
			"Cat with wry smile",
			"smirk cat",
			"",
			{}
		],
		[
			"😽",
			"Kissing cat",
			"",
			"",
			{}
		],
		[
			"🙀",
			"Weary cat",
			"scream cat",
			"",
			{}
		],
		[
			"😿",
			"Crying cat",
			"crying cat face",
			"",
			{}
		],
		[
			"😾",
			"Pouting cat",
			"",
			"",
			{}
		],
		[
			"🙈",
			"See-no-evil monkey",
			"see no evil",
			"",
			{}
		],
		[
			"🙉",
			"Hear-no-evil monkey",
			"hear no evil",
			"",
			{}
		],
		[
			"🙊",
			"Speak-no-evil monkey",
			"speak no evil",
			"",
			{}
		],
		[
			"👋",
			"Waving hand",
			"wave",
			"",
			{
				"🏻": "👋🏻",
				"🏼": "👋🏼",
				"🏽": "👋🏽",
				"🏾": "👋🏾",
				"🏿": "👋🏿"
			}
		],
		[
			"🤚",
			"Raised back of hand",
			"",
			"",
			{
				"🏻": "🤚🏻",
				"🏼": "🤚🏼",
				"🏽": "🤚🏽",
				"🏾": "🤚🏾",
				"🏿": "🤚🏿"
			}
		],
		[
			"🖐️",
			"Hand with fingers splayed",
			"raised hand with fingers splayed",
			"",
			{
				"🏻": "🖐🏻",
				"🏼": "🖐🏼",
				"🏽": "🖐🏽",
				"🏾": "🖐🏾",
				"🏿": "🖐🏿"
			}
		],
		[
			"✋",
			"Raised hand",
			"hand",
			"",
			{
				"🏻": "✋🏻",
				"🏼": "✋🏼",
				"🏽": "✋🏽",
				"🏾": "✋🏾",
				"🏿": "✋🏿"
			}
		],
		[
			"🖖",
			"Vulcan salute",
			"",
			"",
			{
				"🏻": "🖖🏻",
				"🏼": "🖖🏼",
				"🏽": "🖖🏽",
				"🏾": "🖖🏾",
				"🏿": "🖖🏿"
			}
		],
		[
			"👌",
			"OK hand",
			"",
			"",
			{
				"🏻": "👌🏻",
				"🏼": "👌🏼",
				"🏽": "👌🏽",
				"🏾": "👌🏾",
				"🏿": "👌🏿"
			}
		],
		[
			"🤌",
			"Pinched fingers",
			"",
			"",
			{
				"🏻": "🤌🏻",
				"🏼": "🤌🏼",
				"🏽": "🤌🏽",
				"🏾": "🤌🏾",
				"🏿": "🤌🏿"
			}
		],
		[
			"🤏",
			"Pinching hand",
			"",
			"",
			{
				"🏻": "🤏🏻",
				"🏼": "🤏🏼",
				"🏽": "🤏🏽",
				"🏾": "🤏🏾",
				"🏿": "🤏🏿"
			}
		],
		[
			"✌️",
			"Victory hand",
			"v",
			"",
			{
				"🏻": "✌🏻",
				"🏼": "✌🏼",
				"🏽": "✌🏽",
				"🏾": "✌🏾",
				"🏿": "✌🏿"
			}
		],
		[
			"🤞",
			"Crossed fingers",
			"",
			"",
			{
				"🏻": "🤞🏻",
				"🏼": "🤞🏼",
				"🏽": "🤞🏽",
				"🏾": "🤞🏾",
				"🏿": "🤞🏿"
			}
		],
		[
			"🤟",
			"Love-you gesture",
			"",
			"",
			{
				"🏻": "🤟🏻",
				"🏼": "🤟🏼",
				"🏽": "🤟🏽",
				"🏾": "🤟🏾",
				"🏿": "🤟🏿"
			}
		],
		[
			"🤘",
			"Sign of the horns",
			"metal",
			"",
			{
				"🏻": "🤘🏻",
				"🏼": "🤘🏼",
				"🏽": "🤘🏽",
				"🏾": "🤘🏾",
				"🏿": "🤘🏿"
			}
		],
		[
			"🤙",
			"Call me hand",
			"",
			"",
			{
				"🏻": "🤙🏻",
				"🏼": "🤙🏼",
				"🏽": "🤙🏽",
				"🏾": "🤙🏾",
				"🏿": "🤙🏿"
			}
		],
		[
			"👈",
			"Backhand index pointing left",
			"point left",
			"",
			{
				"🏻": "👈🏻",
				"🏼": "👈🏼",
				"🏽": "👈🏽",
				"🏾": "👈🏾",
				"🏿": "👈🏿"
			}
		],
		[
			"👉",
			"Backhand index pointing right",
			"point right",
			"",
			{
				"🏻": "👉🏻",
				"🏼": "👉🏼",
				"🏽": "👉🏽",
				"🏾": "👉🏾",
				"🏿": "👉🏿"
			}
		],
		[
			"👆",
			"Backhand index pointing up",
			"point up 2",
			"",
			{
				"🏻": "👆🏻",
				"🏼": "👆🏼",
				"🏽": "👆🏽",
				"🏾": "👆🏾",
				"🏿": "👆🏿"
			}
		],
		[
			"🖕",
			"Middle finger",
			"fu",
			"",
			{
				"🏻": "🖕🏻",
				"🏼": "🖕🏼",
				"🏽": "🖕🏽",
				"🏾": "🖕🏾",
				"🏿": "🖕🏿"
			}
		],
		[
			"👇",
			"Backhand index pointing down",
			"point down",
			"",
			{
				"🏻": "👇🏻",
				"🏼": "👇🏼",
				"🏽": "👇🏽",
				"🏾": "👇🏾",
				"🏿": "👇🏿"
			}
		],
		[
			"☝️",
			"Index pointing up",
			"point up",
			"",
			{
				"🏻": "☝🏻",
				"🏼": "☝🏼",
				"🏽": "☝🏽",
				"🏾": "☝🏾",
				"🏿": "☝🏿"
			}
		],
		[
			"👍",
			"Thumbs up",
			"+1, thumbsup",
			"",
			{
				"🏻": "👍🏻",
				"🏼": "👍🏼",
				"🏽": "👍🏽",
				"🏾": "👍🏾",
				"🏿": "👍🏿"
			}
		],
		[
			"👎",
			"Thumbs down",
			" 1, thumbsdown",
			"",
			{
				"🏻": "👎🏻",
				"🏼": "👎🏼",
				"🏽": "👎🏽",
				"🏾": "👎🏾",
				"🏿": "👎🏿"
			}
		],
		[
			"✊",
			"Raised fist",
			"fist, fist raised",
			"",
			{
				"🏻": "✊🏻",
				"🏼": "✊🏼",
				"🏽": "✊🏽",
				"🏾": "✊🏾",
				"🏿": "✊🏿"
			}
		],
		[
			"👊",
			"Oncoming fist",
			"facepunch, fist oncoming, punch",
			"",
			{
				"🏻": "👊🏻",
				"🏼": "👊🏼",
				"🏽": "👊🏽",
				"🏾": "👊🏾",
				"🏿": "👊🏿"
			}
		],
		[
			"🤛",
			"Left-facing fist",
			"fist left",
			"",
			{
				"🏻": "🤛🏻",
				"🏼": "🤛🏼",
				"🏽": "🤛🏽",
				"🏾": "🤛🏾",
				"🏿": "🤛🏿"
			}
		],
		[
			"🤜",
			"Right-facing fist",
			"fist right",
			"",
			{
				"🏻": "🤜🏻",
				"🏼": "🤜🏼",
				"🏽": "🤜🏽",
				"🏾": "🤜🏾",
				"🏿": "🤜🏿"
			}
		],
		[
			"👏",
			"Clapping hands",
			"clap",
			"",
			{
				"🏻": "👏🏻",
				"🏼": "👏🏼",
				"🏽": "👏🏽",
				"🏾": "👏🏾",
				"🏿": "👏🏿"
			}
		],
		[
			"🙌",
			"Raising hands",
			"raised hands",
			"",
			{
				"🏻": "🙌🏻",
				"🏼": "🙌🏼",
				"🏽": "🙌🏽",
				"🏾": "🙌🏾",
				"🏿": "🙌🏿"
			}
		],
		[
			"👐",
			"Open hands",
			"",
			"",
			{
				"🏻": "👐🏻",
				"🏼": "👐🏼",
				"🏽": "👐🏽",
				"🏾": "👐🏾",
				"🏿": "👐🏿"
			}
		],
		[
			"🤲",
			"Palms up together",
			"",
			"",
			{
				"🏻": "🤲🏻",
				"🏼": "🤲🏼",
				"🏽": "🤲🏽",
				"🏾": "🤲🏾",
				"🏿": "🤲🏿"
			}
		],
		[
			"🤝",
			"Handshake",
			"",
			"",
			{}
		],
		[
			"🙏",
			"Folded hands",
			"pray",
			"",
			{
				"🏻": "🙏🏻",
				"🏼": "🙏🏼",
				"🏽": "🙏🏽",
				"🏾": "🙏🏾",
				"🏿": "🙏🏿"
			}
		],
		[
			"✍️",
			"Writing hand",
			"",
			"",
			{
				"🏻": "✍🏻",
				"🏼": "✍🏼",
				"🏽": "✍🏽",
				"🏾": "✍🏾",
				"🏿": "✍🏿"
			}
		],
		[
			"💅",
			"Nail polish",
			"nail care",
			"",
			{
				"🏻": "💅🏻",
				"🏼": "💅🏼",
				"🏽": "💅🏽",
				"🏾": "💅🏾",
				"🏿": "💅🏿"
			}
		],
		[
			"🤳",
			"Selfie",
			"",
			"",
			{
				"🏻": "🤳🏻",
				"🏼": "🤳🏼",
				"🏽": "🤳🏽",
				"🏾": "🤳🏾",
				"🏿": "🤳🏿"
			}
		],
		[
			"💪",
			"Flexed biceps",
			"muscle",
			"",
			{
				"🏻": "💪🏻",
				"🏼": "💪🏼",
				"🏽": "💪🏽",
				"🏾": "💪🏾",
				"🏿": "💪🏿"
			}
		],
		[
			"🦾",
			"Mechanical arm",
			"",
			"",
			{}
		],
		[
			"🦿",
			"Mechanical leg",
			"",
			"",
			{}
		],
		[
			"🦵",
			"Leg",
			"",
			"",
			{
				"🏻": "🦵🏻",
				"🏼": "🦵🏼",
				"🏽": "🦵🏽",
				"🏾": "🦵🏾",
				"🏿": "🦵🏿"
			}
		],
		[
			"🦶",
			"Foot",
			"",
			"",
			{
				"🏻": "🦶🏻",
				"🏼": "🦶🏼",
				"🏽": "🦶🏽",
				"🏾": "🦶🏾",
				"🏿": "🦶🏿"
			}
		],
		[
			"👂",
			"Ear",
			"",
			"",
			{
				"🏻": "👂🏻",
				"🏼": "👂🏼",
				"🏽": "👂🏽",
				"🏾": "👂🏾",
				"🏿": "👂🏿"
			}
		],
		[
			"🦻",
			"Ear with hearing aid",
			"",
			"",
			{
				"🏻": "🦻🏻",
				"🏼": "🦻🏼",
				"🏽": "🦻🏽",
				"🏾": "🦻🏾",
				"🏿": "🦻🏿"
			}
		],
		[
			"👃",
			"Nose",
			"",
			"",
			{
				"🏻": "👃🏻",
				"🏼": "👃🏼",
				"🏽": "👃🏽",
				"🏾": "👃🏾",
				"🏿": "👃🏿"
			}
		],
		[
			"🧠",
			"Brain",
			"",
			"",
			{}
		],
		[
			"🫀",
			"Anatomical heart",
			"",
			"",
			{}
		],
		[
			"🫁",
			"Lungs",
			"",
			"",
			{}
		],
		[
			"🦷",
			"Tooth",
			"",
			"",
			{}
		],
		[
			"🦴",
			"Bone",
			"",
			"",
			{}
		],
		[
			"👀",
			"Eyes",
			"",
			"",
			{}
		],
		[
			"👁️",
			"Eye",
			"",
			"",
			{}
		],
		[
			"👅",
			"Tongue",
			"",
			"",
			{}
		],
		[
			"👄",
			"Mouth",
			"lips",
			"",
			{}
		],
		[
			"👶",
			"Baby",
			"",
			"",
			{
				"🏻": "👶🏻",
				"🏼": "👶🏼",
				"🏽": "👶🏽",
				"🏾": "👶🏾",
				"🏿": "👶🏿"
			}
		],
		[
			"🧒",
			"Child",
			"",
			"",
			{
				"🏻": "🧒🏻",
				"🏼": "🧒🏼",
				"🏽": "🧒🏽",
				"🏾": "🧒🏾",
				"🏿": "🧒🏿"
			}
		],
		[
			"👦",
			"Boy",
			"",
			"",
			{
				"🏻": "👦🏻",
				"🏼": "👦🏼",
				"🏽": "👦🏽",
				"🏾": "👦🏾",
				"🏿": "👦🏿"
			}
		],
		[
			"👧",
			"Girl",
			"",
			"",
			{
				"🏻": "👧🏻",
				"🏼": "👧🏼",
				"🏽": "👧🏽",
				"🏾": "👧🏾",
				"🏿": "👧🏿"
			}
		],
		[
			"🧑",
			"Person",
			"adult",
			"",
			{
				"🏻": "🧑🏻",
				"🏼": "🧑🏼",
				"🏽": "🧑🏽",
				"🏾": "🧑🏾",
				"🏿": "🧑🏿"
			}
		],
		[
			"👱",
			"Person: blond hair",
			"blond haired person",
			"",
			{
				"🏻": "👱🏻",
				"🏼": "👱🏼",
				"🏽": "👱🏽",
				"🏾": "👱🏾",
				"🏿": "👱🏿"
			}
		],
		[
			"👨",
			"Man",
			"",
			"",
			{
				"🏻": "👨🏻",
				"🏼": "👨🏼",
				"🏽": "👨🏽",
				"🏾": "👨🏾",
				"🏿": "👨🏿"
			}
		],
		[
			"🧔",
			"Person: beard",
			"bearded person",
			"",
			{
				"🏻": "🧔🏻",
				"🏼": "🧔🏼",
				"🏽": "🧔🏽",
				"🏾": "🧔🏾",
				"🏿": "🧔🏿"
			}
		],
		[
			"🧔‍♂️",
			"Man: beard",
			"",
			"",
			{
				"🏻": "🧔🏻‍♂️",
				"🏼": "🧔🏼‍♂️",
				"🏽": "🧔🏽‍♂️",
				"🏾": "🧔🏾‍♂️",
				"🏿": "🧔🏿‍♂️"
			}
		],
		[
			"🧔‍♀️",
			"Woman: beard",
			"",
			"",
			{
				"🏻": "🧔🏻‍♀️",
				"🏼": "🧔🏼‍♀️",
				"🏽": "🧔🏽‍♀️",
				"🏾": "🧔🏾‍♀️",
				"🏿": "🧔🏿‍♀️"
			}
		],
		[
			"👨‍🦰",
			"Man: red hair",
			"red haired man",
			"",
			{
				"🏻": "👨🏻‍🦰",
				"🏼": "👨🏼‍🦰",
				"🏽": "👨🏽‍🦰",
				"🏾": "👨🏾‍🦰",
				"🏿": "👨🏿‍🦰"
			}
		],
		[
			"👨‍🦱",
			"Man: curly hair",
			"curly haired man",
			"",
			{
				"🏻": "👨🏻‍🦱",
				"🏼": "👨🏼‍🦱",
				"🏽": "👨🏽‍🦱",
				"🏾": "👨🏾‍🦱",
				"🏿": "👨🏿‍🦱"
			}
		],
		[
			"👨‍🦳",
			"Man: white hair",
			"white haired man",
			"",
			{
				"🏻": "👨🏻‍🦳",
				"🏼": "👨🏼‍🦳",
				"🏽": "👨🏽‍🦳",
				"🏾": "👨🏾‍🦳",
				"🏿": "👨🏿‍🦳"
			}
		],
		[
			"👨‍🦲",
			"Man: bald",
			"bald man",
			"",
			{
				"🏻": "👨🏻‍🦲",
				"🏼": "👨🏼‍🦲",
				"🏽": "👨🏽‍🦲",
				"🏾": "👨🏾‍🦲",
				"🏿": "👨🏿‍🦲"
			}
		],
		[
			"👩",
			"Woman",
			"",
			"",
			{
				"🏻": "👩🏻",
				"🏼": "👩🏼",
				"🏽": "👩🏽",
				"🏾": "👩🏾",
				"🏿": "👩🏿"
			}
		],
		[
			"👩‍🦰",
			"Woman: red hair",
			"red haired woman",
			"",
			{
				"🏻": "👩🏻‍🦰",
				"🏼": "👩🏼‍🦰",
				"🏽": "👩🏽‍🦰",
				"🏾": "👩🏾‍🦰",
				"🏿": "👩🏿‍🦰"
			}
		],
		[
			"🧑‍🦰",
			"Person: red hair",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦰",
				"🏼": "🧑🏼‍🦰",
				"🏽": "🧑🏽‍🦰",
				"🏾": "🧑🏾‍🦰",
				"🏿": "🧑🏿‍🦰"
			}
		],
		[
			"👩‍🦱",
			"Woman: curly hair",
			"curly haired woman",
			"",
			{
				"🏻": "👩🏻‍🦱",
				"🏼": "👩🏼‍🦱",
				"🏽": "👩🏽‍🦱",
				"🏾": "👩🏾‍🦱",
				"🏿": "👩🏿‍🦱"
			}
		],
		[
			"🧑‍🦱",
			"Person: curly hair",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦱",
				"🏼": "🧑🏼‍🦱",
				"🏽": "🧑🏽‍🦱",
				"🏾": "🧑🏾‍🦱",
				"🏿": "🧑🏿‍🦱"
			}
		],
		[
			"👩‍🦳",
			"Woman: white hair",
			"white haired woman",
			"",
			{
				"🏻": "👩🏻‍🦳",
				"🏼": "👩🏼‍🦳",
				"🏽": "👩🏽‍🦳",
				"🏾": "👩🏾‍🦳",
				"🏿": "👩🏿‍🦳"
			}
		],
		[
			"🧑‍🦳",
			"Person: white hair",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦳",
				"🏼": "🧑🏼‍🦳",
				"🏽": "🧑🏽‍🦳",
				"🏾": "🧑🏾‍🦳",
				"🏿": "🧑🏿‍🦳"
			}
		],
		[
			"👩‍🦲",
			"Woman: bald",
			"bald woman",
			"",
			{
				"🏻": "👩🏻‍🦲",
				"🏼": "👩🏼‍🦲",
				"🏽": "👩🏽‍🦲",
				"🏾": "👩🏾‍🦲",
				"🏿": "👩🏿‍🦲"
			}
		],
		[
			"🧑‍🦲",
			"Person: bald",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦲",
				"🏼": "🧑🏼‍🦲",
				"🏽": "🧑🏽‍🦲",
				"🏾": "🧑🏾‍🦲",
				"🏿": "🧑🏿‍🦲"
			}
		],
		[
			"👱‍♀️",
			"Woman: blond hair",
			"blond haired woman, blonde woman",
			"",
			{
				"🏻": "👱🏻‍♀️",
				"🏼": "👱🏼‍♀️",
				"🏽": "👱🏽‍♀️",
				"🏾": "👱🏾‍♀️",
				"🏿": "👱🏿‍♀️"
			}
		],
		[
			"👱‍♂️",
			"Man: blond hair",
			"blond haired man",
			"",
			{
				"🏻": "👱🏻‍♂️",
				"🏼": "👱🏼‍♂️",
				"🏽": "👱🏽‍♂️",
				"🏾": "👱🏾‍♂️",
				"🏿": "👱🏿‍♂️"
			}
		],
		[
			"🧓",
			"Older person",
			"older adult",
			"",
			{
				"🏻": "🧓🏻",
				"🏼": "🧓🏼",
				"🏽": "🧓🏽",
				"🏾": "🧓🏾",
				"🏿": "🧓🏿"
			}
		],
		[
			"👴",
			"Old man",
			"older man",
			"",
			{
				"🏻": "👴🏻",
				"🏼": "👴🏼",
				"🏽": "👴🏽",
				"🏾": "👴🏾",
				"🏿": "👴🏿"
			}
		],
		[
			"👵",
			"Old woman",
			"older woman",
			"",
			{
				"🏻": "👵🏻",
				"🏼": "👵🏼",
				"🏽": "👵🏽",
				"🏾": "👵🏾",
				"🏿": "👵🏿"
			}
		],
		[
			"🙍",
			"Person frowning",
			"frowning person",
			"",
			{
				"🏻": "🙍🏻",
				"🏼": "🙍🏼",
				"🏽": "🙍🏽",
				"🏾": "🙍🏾",
				"🏿": "🙍🏿"
			}
		],
		[
			"🙍‍♂️",
			"Man frowning",
			"frowning man",
			"",
			{
				"🏻": "🙍🏻‍♂️",
				"🏼": "🙍🏼‍♂️",
				"🏽": "🙍🏽‍♂️",
				"🏾": "🙍🏾‍♂️",
				"🏿": "🙍🏿‍♂️"
			}
		],
		[
			"🙍‍♀️",
			"Woman frowning",
			"frowning woman",
			"",
			{
				"🏻": "🙍🏻‍♀️",
				"🏼": "🙍🏼‍♀️",
				"🏽": "🙍🏽‍♀️",
				"🏾": "🙍🏾‍♀️",
				"🏿": "🙍🏿‍♀️"
			}
		],
		[
			"🙎",
			"Person pouting",
			"",
			"",
			{
				"🏻": "🙎🏻",
				"🏼": "🙎🏼",
				"🏽": "🙎🏽",
				"🏾": "🙎🏾",
				"🏿": "🙎🏿"
			}
		],
		[
			"🙎‍♂️",
			"Man pouting",
			"pouting man",
			"",
			{
				"🏻": "🙎🏻‍♂️",
				"🏼": "🙎🏼‍♂️",
				"🏽": "🙎🏽‍♂️",
				"🏾": "🙎🏾‍♂️",
				"🏿": "🙎🏿‍♂️"
			}
		],
		[
			"🙎‍♀️",
			"Woman pouting",
			"pouting woman",
			"",
			{
				"🏻": "🙎🏻‍♀️",
				"🏼": "🙎🏼‍♀️",
				"🏽": "🙎🏽‍♀️",
				"🏾": "🙎🏾‍♀️",
				"🏿": "🙎🏿‍♀️"
			}
		],
		[
			"🙅",
			"Person gesturing NO",
			"no good",
			"",
			{
				"🏻": "🙅🏻",
				"🏼": "🙅🏼",
				"🏽": "🙅🏽",
				"🏾": "🙅🏾",
				"🏿": "🙅🏿"
			}
		],
		[
			"🙅‍♂️",
			"Man gesturing NO",
			"ng man, no good man",
			"",
			{
				"🏻": "🙅🏻‍♂️",
				"🏼": "🙅🏼‍♂️",
				"🏽": "🙅🏽‍♂️",
				"🏾": "🙅🏾‍♂️",
				"🏿": "🙅🏿‍♂️"
			}
		],
		[
			"🙅‍♀️",
			"Woman gesturing NO",
			"ng woman, no good woman",
			"",
			{
				"🏻": "🙅🏻‍♀️",
				"🏼": "🙅🏼‍♀️",
				"🏽": "🙅🏽‍♀️",
				"🏾": "🙅🏾‍♀️",
				"🏿": "🙅🏿‍♀️"
			}
		],
		[
			"🙆",
			"Person gesturing OK",
			"ok person",
			"",
			{
				"🏻": "🙆🏻",
				"🏼": "🙆🏼",
				"🏽": "🙆🏽",
				"🏾": "🙆🏾",
				"🏿": "🙆🏿"
			}
		],
		[
			"🙆‍♂️",
			"Man gesturing OK",
			"ok man",
			"",
			{
				"🏻": "🙆🏻‍♂️",
				"🏼": "🙆🏼‍♂️",
				"🏽": "🙆🏽‍♂️",
				"🏾": "🙆🏾‍♂️",
				"🏿": "🙆🏿‍♂️"
			}
		],
		[
			"🙆‍♀️",
			"Woman gesturing OK",
			"ok woman",
			"",
			{
				"🏻": "🙆🏻‍♀️",
				"🏼": "🙆🏼‍♀️",
				"🏽": "🙆🏽‍♀️",
				"🏾": "🙆🏾‍♀️",
				"🏿": "🙆🏿‍♀️"
			}
		],
		[
			"💁",
			"Person tipping hand",
			"information desk person, tipping hand person",
			"",
			{
				"🏻": "💁🏻",
				"🏼": "💁🏼",
				"🏽": "💁🏽",
				"🏾": "💁🏾",
				"🏿": "💁🏿"
			}
		],
		[
			"💁‍♂️",
			"Man tipping hand",
			"sassy man, tipping hand man",
			"",
			{
				"🏻": "💁🏻‍♂️",
				"🏼": "💁🏼‍♂️",
				"🏽": "💁🏽‍♂️",
				"🏾": "💁🏾‍♂️",
				"🏿": "💁🏿‍♂️"
			}
		],
		[
			"💁‍♀️",
			"Woman tipping hand",
			"sassy woman, tipping hand woman",
			"",
			{
				"🏻": "💁🏻‍♀️",
				"🏼": "💁🏼‍♀️",
				"🏽": "💁🏽‍♀️",
				"🏾": "💁🏾‍♀️",
				"🏿": "💁🏿‍♀️"
			}
		],
		[
			"🙋",
			"Person raising hand",
			"raising hand",
			"",
			{
				"🏻": "🙋🏻",
				"🏼": "🙋🏼",
				"🏽": "🙋🏽",
				"🏾": "🙋🏾",
				"🏿": "🙋🏿"
			}
		],
		[
			"🙋‍♂️",
			"Man raising hand",
			"raising hand man",
			"",
			{
				"🏻": "🙋🏻‍♂️",
				"🏼": "🙋🏼‍♂️",
				"🏽": "🙋🏽‍♂️",
				"🏾": "🙋🏾‍♂️",
				"🏿": "🙋🏿‍♂️"
			}
		],
		[
			"🙋‍♀️",
			"Woman raising hand",
			"raising hand woman",
			"",
			{
				"🏻": "🙋🏻‍♀️",
				"🏼": "🙋🏼‍♀️",
				"🏽": "🙋🏽‍♀️",
				"🏾": "🙋🏾‍♀️",
				"🏿": "🙋🏿‍♀️"
			}
		],
		[
			"🧏",
			"Deaf person",
			"",
			"",
			{
				"🏻": "🧏🏻",
				"🏼": "🧏🏼",
				"🏽": "🧏🏽",
				"🏾": "🧏🏾",
				"🏿": "🧏🏿"
			}
		],
		[
			"🧏‍♂️",
			"Deaf man",
			"",
			"",
			{
				"🏻": "🧏🏻‍♂️",
				"🏼": "🧏🏼‍♂️",
				"🏽": "🧏🏽‍♂️",
				"🏾": "🧏🏾‍♂️",
				"🏿": "🧏🏿‍♂️"
			}
		],
		[
			"🧏‍♀️",
			"Deaf woman",
			"",
			"",
			{
				"🏻": "🧏🏻‍♀️",
				"🏼": "🧏🏼‍♀️",
				"🏽": "🧏🏽‍♀️",
				"🏾": "🧏🏾‍♀️",
				"🏿": "🧏🏿‍♀️"
			}
		],
		[
			"🙇",
			"Person bowing",
			"bow",
			"",
			{
				"🏻": "🙇🏻",
				"🏼": "🙇🏼",
				"🏽": "🙇🏽",
				"🏾": "🙇🏾",
				"🏿": "🙇🏿"
			}
		],
		[
			"🙇‍♂️",
			"Man bowing",
			"bowing man",
			"",
			{
				"🏻": "🙇🏻‍♂️",
				"🏼": "🙇🏼‍♂️",
				"🏽": "🙇🏽‍♂️",
				"🏾": "🙇🏾‍♂️",
				"🏿": "🙇🏿‍♂️"
			}
		],
		[
			"🙇‍♀️",
			"Woman bowing",
			"bowing woman",
			"",
			{
				"🏻": "🙇🏻‍♀️",
				"🏼": "🙇🏼‍♀️",
				"🏽": "🙇🏽‍♀️",
				"🏾": "🙇🏾‍♀️",
				"🏿": "🙇🏿‍♀️"
			}
		],
		[
			"🤦",
			"Person facepalming",
			"facepalm",
			"",
			{
				"🏻": "🤦🏻",
				"🏼": "🤦🏼",
				"🏽": "🤦🏽",
				"🏾": "🤦🏾",
				"🏿": "🤦🏿"
			}
		],
		[
			"🤦‍♂️",
			"Man facepalming",
			"",
			"",
			{
				"🏻": "🤦🏻‍♂️",
				"🏼": "🤦🏼‍♂️",
				"🏽": "🤦🏽‍♂️",
				"🏾": "🤦🏾‍♂️",
				"🏿": "🤦🏿‍♂️"
			}
		],
		[
			"🤦‍♀️",
			"Woman facepalming",
			"",
			"",
			{
				"🏻": "🤦🏻‍♀️",
				"🏼": "🤦🏼‍♀️",
				"🏽": "🤦🏽‍♀️",
				"🏾": "🤦🏾‍♀️",
				"🏿": "🤦🏿‍♀️"
			}
		],
		[
			"🤷",
			"Person shrugging",
			"shrug",
			"",
			{
				"🏻": "🤷🏻",
				"🏼": "🤷🏼",
				"🏽": "🤷🏽",
				"🏾": "🤷🏾",
				"🏿": "🤷🏿"
			}
		],
		[
			"🤷‍♂️",
			"Man shrugging",
			"",
			"",
			{
				"🏻": "🤷🏻‍♂️",
				"🏼": "🤷🏼‍♂️",
				"🏽": "🤷🏽‍♂️",
				"🏾": "🤷🏾‍♂️",
				"🏿": "🤷🏿‍♂️"
			}
		],
		[
			"🤷‍♀️",
			"Woman shrugging",
			"",
			"",
			{
				"🏻": "🤷🏻‍♀️",
				"🏼": "🤷🏼‍♀️",
				"🏽": "🤷🏽‍♀️",
				"🏾": "🤷🏾‍♀️",
				"🏿": "🤷🏿‍♀️"
			}
		],
		[
			"🧑‍⚕️",
			"Health worker",
			"",
			"",
			{
				"🏻": "🧑🏻‍⚕️",
				"🏼": "🧑🏼‍⚕️",
				"🏽": "🧑🏽‍⚕️",
				"🏾": "🧑🏾‍⚕️",
				"🏿": "🧑🏿‍⚕️"
			}
		],
		[
			"👨‍⚕️",
			"Man health worker",
			"",
			"",
			{
				"🏻": "👨🏻‍⚕️",
				"🏼": "👨🏼‍⚕️",
				"🏽": "👨🏽‍⚕️",
				"🏾": "👨🏾‍⚕️",
				"🏿": "👨🏿‍⚕️"
			}
		],
		[
			"👩‍⚕️",
			"Woman health worker",
			"",
			"",
			{
				"🏻": "👩🏻‍⚕️",
				"🏼": "👩🏼‍⚕️",
				"🏽": "👩🏽‍⚕️",
				"🏾": "👩🏾‍⚕️",
				"🏿": "👩🏿‍⚕️"
			}
		],
		[
			"🧑‍🎓",
			"Student",
			"",
			"",
			{
				"🏻": "🧑🏻‍🎓",
				"🏼": "🧑🏼‍🎓",
				"🏽": "🧑🏽‍🎓",
				"🏾": "🧑🏾‍🎓",
				"🏿": "🧑🏿‍🎓"
			}
		],
		[
			"👨‍🎓",
			"Man student",
			"",
			"",
			{
				"🏻": "👨🏻‍🎓",
				"🏼": "👨🏼‍🎓",
				"🏽": "👨🏽‍🎓",
				"🏾": "👨🏾‍🎓",
				"🏿": "👨🏿‍🎓"
			}
		],
		[
			"👩‍🎓",
			"Woman student",
			"",
			"",
			{
				"🏻": "👩🏻‍🎓",
				"🏼": "👩🏼‍🎓",
				"🏽": "👩🏽‍🎓",
				"🏾": "👩🏾‍🎓",
				"🏿": "👩🏿‍🎓"
			}
		],
		[
			"🧑‍🏫",
			"Teacher",
			"",
			"",
			{
				"🏻": "🧑🏻‍🏫",
				"🏼": "🧑🏼‍🏫",
				"🏽": "🧑🏽‍🏫",
				"🏾": "🧑🏾‍🏫",
				"🏿": "🧑🏿‍🏫"
			}
		],
		[
			"👨‍🏫",
			"Man teacher",
			"",
			"",
			{
				"🏻": "👨🏻‍🏫",
				"🏼": "👨🏼‍🏫",
				"🏽": "👨🏽‍🏫",
				"🏾": "👨🏾‍🏫",
				"🏿": "👨🏿‍🏫"
			}
		],
		[
			"👩‍🏫",
			"Woman teacher",
			"",
			"",
			{
				"🏻": "👩🏻‍🏫",
				"🏼": "👩🏼‍🏫",
				"🏽": "👩🏽‍🏫",
				"🏾": "👩🏾‍🏫",
				"🏿": "👩🏿‍🏫"
			}
		],
		[
			"🧑‍⚖️",
			"Judge",
			"",
			"",
			{
				"🏻": "🧑🏻‍⚖️",
				"🏼": "🧑🏼‍⚖️",
				"🏽": "🧑🏽‍⚖️",
				"🏾": "🧑🏾‍⚖️",
				"🏿": "🧑🏿‍⚖️"
			}
		],
		[
			"👨‍⚖️",
			"Man judge",
			"",
			"",
			{
				"🏻": "👨🏻‍⚖️",
				"🏼": "👨🏼‍⚖️",
				"🏽": "👨🏽‍⚖️",
				"🏾": "👨🏾‍⚖️",
				"🏿": "👨🏿‍⚖️"
			}
		],
		[
			"👩‍⚖️",
			"Woman judge",
			"",
			"",
			{
				"🏻": "👩🏻‍⚖️",
				"🏼": "👩🏼‍⚖️",
				"🏽": "👩🏽‍⚖️",
				"🏾": "👩🏾‍⚖️",
				"🏿": "👩🏿‍⚖️"
			}
		],
		[
			"🧑‍🌾",
			"Farmer",
			"",
			"",
			{
				"🏻": "🧑🏻‍🌾",
				"🏼": "🧑🏼‍🌾",
				"🏽": "🧑🏽‍🌾",
				"🏾": "🧑🏾‍🌾",
				"🏿": "🧑🏿‍🌾"
			}
		],
		[
			"👨‍🌾",
			"Man farmer",
			"",
			"",
			{
				"🏻": "👨🏻‍🌾",
				"🏼": "👨🏼‍🌾",
				"🏽": "👨🏽‍🌾",
				"🏾": "👨🏾‍🌾",
				"🏿": "👨🏿‍🌾"
			}
		],
		[
			"👩‍🌾",
			"Woman farmer",
			"",
			"",
			{
				"🏻": "👩🏻‍🌾",
				"🏼": "👩🏼‍🌾",
				"🏽": "👩🏽‍🌾",
				"🏾": "👩🏾‍🌾",
				"🏿": "👩🏿‍🌾"
			}
		],
		[
			"🧑‍🍳",
			"Cook",
			"",
			"",
			{
				"🏻": "🧑🏻‍🍳",
				"🏼": "🧑🏼‍🍳",
				"🏽": "🧑🏽‍🍳",
				"🏾": "🧑🏾‍🍳",
				"🏿": "🧑🏿‍🍳"
			}
		],
		[
			"👨‍🍳",
			"Man cook",
			"",
			"",
			{
				"🏻": "👨🏻‍🍳",
				"🏼": "👨🏼‍🍳",
				"🏽": "👨🏽‍🍳",
				"🏾": "👨🏾‍🍳",
				"🏿": "👨🏿‍🍳"
			}
		],
		[
			"👩‍🍳",
			"Woman cook",
			"",
			"",
			{
				"🏻": "👩🏻‍🍳",
				"🏼": "👩🏼‍🍳",
				"🏽": "👩🏽‍🍳",
				"🏾": "👩🏾‍🍳",
				"🏿": "👩🏿‍🍳"
			}
		],
		[
			"🧑‍🔧",
			"Mechanic",
			"",
			"",
			{
				"🏻": "🧑🏻‍🔧",
				"🏼": "🧑🏼‍🔧",
				"🏽": "🧑🏽‍🔧",
				"🏾": "🧑🏾‍🔧",
				"🏿": "🧑🏿‍🔧"
			}
		],
		[
			"👨‍🔧",
			"Man mechanic",
			"",
			"",
			{
				"🏻": "👨🏻‍🔧",
				"🏼": "👨🏼‍🔧",
				"🏽": "👨🏽‍🔧",
				"🏾": "👨🏾‍🔧",
				"🏿": "👨🏿‍🔧"
			}
		],
		[
			"👩‍🔧",
			"Woman mechanic",
			"",
			"",
			{
				"🏻": "👩🏻‍🔧",
				"🏼": "👩🏼‍🔧",
				"🏽": "👩🏽‍🔧",
				"🏾": "👩🏾‍🔧",
				"🏿": "👩🏿‍🔧"
			}
		],
		[
			"🧑‍🏭",
			"Factory worker",
			"",
			"",
			{
				"🏻": "🧑🏻‍🏭",
				"🏼": "🧑🏼‍🏭",
				"🏽": "🧑🏽‍🏭",
				"🏾": "🧑🏾‍🏭",
				"🏿": "🧑🏿‍🏭"
			}
		],
		[
			"👨‍🏭",
			"Man factory worker",
			"",
			"",
			{
				"🏻": "👨🏻‍🏭",
				"🏼": "👨🏼‍🏭",
				"🏽": "👨🏽‍🏭",
				"🏾": "👨🏾‍🏭",
				"🏿": "👨🏿‍🏭"
			}
		],
		[
			"👩‍🏭",
			"Woman factory worker",
			"",
			"",
			{
				"🏻": "👩🏻‍🏭",
				"🏼": "👩🏼‍🏭",
				"🏽": "👩🏽‍🏭",
				"🏾": "👩🏾‍🏭",
				"🏿": "👩🏿‍🏭"
			}
		],
		[
			"🧑‍💼",
			"Office worker",
			"",
			"",
			{
				"🏻": "🧑🏻‍💼",
				"🏼": "🧑🏼‍💼",
				"🏽": "🧑🏽‍💼",
				"🏾": "🧑🏾‍💼",
				"🏿": "🧑🏿‍💼"
			}
		],
		[
			"👨‍💼",
			"Man office worker",
			"",
			"",
			{
				"🏻": "👨🏻‍💼",
				"🏼": "👨🏼‍💼",
				"🏽": "👨🏽‍💼",
				"🏾": "👨🏾‍💼",
				"🏿": "👨🏿‍💼"
			}
		],
		[
			"👩‍💼",
			"Woman office worker",
			"",
			"",
			{
				"🏻": "👩🏻‍💼",
				"🏼": "👩🏼‍💼",
				"🏽": "👩🏽‍💼",
				"🏾": "👩🏾‍💼",
				"🏿": "👩🏿‍💼"
			}
		],
		[
			"🧑‍🔬",
			"Scientist",
			"",
			"",
			{
				"🏻": "🧑🏻‍🔬",
				"🏼": "🧑🏼‍🔬",
				"🏽": "🧑🏽‍🔬",
				"🏾": "🧑🏾‍🔬",
				"🏿": "🧑🏿‍🔬"
			}
		],
		[
			"👨‍🔬",
			"Man scientist",
			"",
			"",
			{
				"🏻": "👨🏻‍🔬",
				"🏼": "👨🏼‍🔬",
				"🏽": "👨🏽‍🔬",
				"🏾": "👨🏾‍🔬",
				"🏿": "👨🏿‍🔬"
			}
		],
		[
			"👩‍🔬",
			"Woman scientist",
			"",
			"",
			{
				"🏻": "👩🏻‍🔬",
				"🏼": "👩🏼‍🔬",
				"🏽": "👩🏽‍🔬",
				"🏾": "👩🏾‍🔬",
				"🏿": "👩🏿‍🔬"
			}
		],
		[
			"🧑‍💻",
			"Technologist",
			"",
			"",
			{
				"🏻": "🧑🏻‍💻",
				"🏼": "🧑🏼‍💻",
				"🏽": "🧑🏽‍💻",
				"🏾": "🧑🏾‍💻",
				"🏿": "🧑🏿‍💻"
			}
		],
		[
			"👨‍💻",
			"Man technologist",
			"",
			"",
			{
				"🏻": "👨🏻‍💻",
				"🏼": "👨🏼‍💻",
				"🏽": "👨🏽‍💻",
				"🏾": "👨🏾‍💻",
				"🏿": "👨🏿‍💻"
			}
		],
		[
			"👩‍💻",
			"Woman technologist",
			"",
			"",
			{
				"🏻": "👩🏻‍💻",
				"🏼": "👩🏼‍💻",
				"🏽": "👩🏽‍💻",
				"🏾": "👩🏾‍💻",
				"🏿": "👩🏿‍💻"
			}
		],
		[
			"🧑‍🎤",
			"Singer",
			"",
			"",
			{
				"🏻": "🧑🏻‍🎤",
				"🏼": "🧑🏼‍🎤",
				"🏽": "🧑🏽‍🎤",
				"🏾": "🧑🏾‍🎤",
				"🏿": "🧑🏿‍🎤"
			}
		],
		[
			"👨‍🎤",
			"Man singer",
			"",
			"",
			{
				"🏻": "👨🏻‍🎤",
				"🏼": "👨🏼‍🎤",
				"🏽": "👨🏽‍🎤",
				"🏾": "👨🏾‍🎤",
				"🏿": "👨🏿‍🎤"
			}
		],
		[
			"👩‍🎤",
			"Woman singer",
			"",
			"",
			{
				"🏻": "👩🏻‍🎤",
				"🏼": "👩🏼‍🎤",
				"🏽": "👩🏽‍🎤",
				"🏾": "👩🏾‍🎤",
				"🏿": "👩🏿‍🎤"
			}
		],
		[
			"🧑‍🎨",
			"Artist",
			"",
			"",
			{
				"🏻": "🧑🏻‍🎨",
				"🏼": "🧑🏼‍🎨",
				"🏽": "🧑🏽‍🎨",
				"🏾": "🧑🏾‍🎨",
				"🏿": "🧑🏿‍🎨"
			}
		],
		[
			"👨‍🎨",
			"Man artist",
			"",
			"",
			{
				"🏻": "👨🏻‍🎨",
				"🏼": "👨🏼‍🎨",
				"🏽": "👨🏽‍🎨",
				"🏾": "👨🏾‍🎨",
				"🏿": "👨🏿‍🎨"
			}
		],
		[
			"👩‍🎨",
			"Woman artist",
			"",
			"",
			{
				"🏻": "👩🏻‍🎨",
				"🏼": "👩🏼‍🎨",
				"🏽": "👩🏽‍🎨",
				"🏾": "👩🏾‍🎨",
				"🏿": "👩🏿‍🎨"
			}
		],
		[
			"🧑‍✈️",
			"Pilot",
			"",
			"",
			{
				"🏻": "🧑🏻‍✈️",
				"🏼": "🧑🏼‍✈️",
				"🏽": "🧑🏽‍✈️",
				"🏾": "🧑🏾‍✈️",
				"🏿": "🧑🏿‍✈️"
			}
		],
		[
			"👨‍✈️",
			"Man pilot",
			"",
			"",
			{
				"🏻": "👨🏻‍✈️",
				"🏼": "👨🏼‍✈️",
				"🏽": "👨🏽‍✈️",
				"🏾": "👨🏾‍✈️",
				"🏿": "👨🏿‍✈️"
			}
		],
		[
			"👩‍✈️",
			"Woman pilot",
			"",
			"",
			{
				"🏻": "👩🏻‍✈️",
				"🏼": "👩🏼‍✈️",
				"🏽": "👩🏽‍✈️",
				"🏾": "👩🏾‍✈️",
				"🏿": "👩🏿‍✈️"
			}
		],
		[
			"🧑‍🚀",
			"Astronaut",
			"",
			"",
			{
				"🏻": "🧑🏻‍🚀",
				"🏼": "🧑🏼‍🚀",
				"🏽": "🧑🏽‍🚀",
				"🏾": "🧑🏾‍🚀",
				"🏿": "🧑🏿‍🚀"
			}
		],
		[
			"👨‍🚀",
			"Man astronaut",
			"",
			"",
			{
				"🏻": "👨🏻‍🚀",
				"🏼": "👨🏼‍🚀",
				"🏽": "👨🏽‍🚀",
				"🏾": "👨🏾‍🚀",
				"🏿": "👨🏿‍🚀"
			}
		],
		[
			"👩‍🚀",
			"Woman astronaut",
			"",
			"",
			{
				"🏻": "👩🏻‍🚀",
				"🏼": "👩🏼‍🚀",
				"🏽": "👩🏽‍🚀",
				"🏾": "👩🏾‍🚀",
				"🏿": "👩🏿‍🚀"
			}
		],
		[
			"🧑‍🚒",
			"Firefighter",
			"",
			"",
			{
				"🏻": "🧑🏻‍🚒",
				"🏼": "🧑🏼‍🚒",
				"🏽": "🧑🏽‍🚒",
				"🏾": "🧑🏾‍🚒",
				"🏿": "🧑🏿‍🚒"
			}
		],
		[
			"👨‍🚒",
			"Man firefighter",
			"",
			"",
			{
				"🏻": "👨🏻‍🚒",
				"🏼": "👨🏼‍🚒",
				"🏽": "👨🏽‍🚒",
				"🏾": "👨🏾‍🚒",
				"🏿": "👨🏿‍🚒"
			}
		],
		[
			"👩‍🚒",
			"Woman firefighter",
			"",
			"",
			{
				"🏻": "👩🏻‍🚒",
				"🏼": "👩🏼‍🚒",
				"🏽": "👩🏽‍🚒",
				"🏾": "👩🏾‍🚒",
				"🏿": "👩🏿‍🚒"
			}
		],
		[
			"👮",
			"Police officer",
			"cop",
			"",
			{
				"🏻": "👮🏻",
				"🏼": "👮🏼",
				"🏽": "👮🏽",
				"🏾": "👮🏾",
				"🏿": "👮🏿"
			}
		],
		[
			"👮‍♂️",
			"Man police officer",
			"policeman",
			"",
			{
				"🏻": "👮🏻‍♂️",
				"🏼": "👮🏼‍♂️",
				"🏽": "👮🏽‍♂️",
				"🏾": "👮🏾‍♂️",
				"🏿": "👮🏿‍♂️"
			}
		],
		[
			"👮‍♀️",
			"Woman police officer",
			"policewoman",
			"",
			{
				"🏻": "👮🏻‍♀️",
				"🏼": "👮🏼‍♀️",
				"🏽": "👮🏽‍♀️",
				"🏾": "👮🏾‍♀️",
				"🏿": "👮🏿‍♀️"
			}
		],
		[
			"🕵️",
			"Detective",
			"",
			"",
			{
				"🏻": "🕵🏻",
				"🏼": "🕵🏼",
				"🏽": "🕵🏽",
				"🏾": "🕵🏾",
				"🏿": "🕵🏿"
			}
		],
		[
			"🕵️‍♂️",
			"Man detective",
			"male detective",
			"",
			{
				"🏻": "🕵🏻‍♂️",
				"🏼": "🕵🏼‍♂️",
				"🏽": "🕵🏽‍♂️",
				"🏾": "🕵🏾‍♂️",
				"🏿": "🕵🏿‍♂️"
			}
		],
		[
			"🕵️‍♀️",
			"Woman detective",
			"female detective",
			"",
			{
				"🏻": "🕵🏻‍♀️",
				"🏼": "🕵🏼‍♀️",
				"🏽": "🕵🏽‍♀️",
				"🏾": "🕵🏾‍♀️",
				"🏿": "🕵🏿‍♀️"
			}
		],
		[
			"💂",
			"Guard",
			"",
			"",
			{
				"🏻": "💂🏻",
				"🏼": "💂🏼",
				"🏽": "💂🏽",
				"🏾": "💂🏾",
				"🏿": "💂🏿"
			}
		],
		[
			"💂‍♂️",
			"Man guard",
			"guardsman",
			"",
			{
				"🏻": "💂🏻‍♂️",
				"🏼": "💂🏼‍♂️",
				"🏽": "💂🏽‍♂️",
				"🏾": "💂🏾‍♂️",
				"🏿": "💂🏿‍♂️"
			}
		],
		[
			"💂‍♀️",
			"Woman guard",
			"guardswoman",
			"",
			{
				"🏻": "💂🏻‍♀️",
				"🏼": "💂🏼‍♀️",
				"🏽": "💂🏽‍♀️",
				"🏾": "💂🏾‍♀️",
				"🏿": "💂🏿‍♀️"
			}
		],
		[
			"🥷",
			"Ninja",
			"",
			"",
			{
				"🏻": "🥷🏻",
				"🏼": "🥷🏼",
				"🏽": "🥷🏽",
				"🏾": "🥷🏾",
				"🏿": "🥷🏿"
			}
		],
		[
			"👷",
			"Construction worker",
			"",
			"",
			{
				"🏻": "👷🏻",
				"🏼": "👷🏼",
				"🏽": "👷🏽",
				"🏾": "👷🏾",
				"🏿": "👷🏿"
			}
		],
		[
			"👷‍♂️",
			"Man construction worker",
			"construction worker man",
			"",
			{
				"🏻": "👷🏻‍♂️",
				"🏼": "👷🏼‍♂️",
				"🏽": "👷🏽‍♂️",
				"🏾": "👷🏾‍♂️",
				"🏿": "👷🏿‍♂️"
			}
		],
		[
			"👷‍♀️",
			"Woman construction worker",
			"construction worker woman",
			"",
			{
				"🏻": "👷🏻‍♀️",
				"🏼": "👷🏼‍♀️",
				"🏽": "👷🏽‍♀️",
				"🏾": "👷🏾‍♀️",
				"🏿": "👷🏿‍♀️"
			}
		],
		[
			"🤴",
			"Prince",
			"",
			"",
			{
				"🏻": "🤴🏻",
				"🏼": "🤴🏼",
				"🏽": "🤴🏽",
				"🏾": "🤴🏾",
				"🏿": "🤴🏿"
			}
		],
		[
			"👸",
			"Princess",
			"",
			"",
			{
				"🏻": "👸🏻",
				"🏼": "👸🏼",
				"🏽": "👸🏽",
				"🏾": "👸🏾",
				"🏿": "👸🏿"
			}
		],
		[
			"👳",
			"Person wearing turban",
			"person with turban",
			"",
			{
				"🏻": "👳🏻",
				"🏼": "👳🏼",
				"🏽": "👳🏽",
				"🏾": "👳🏾",
				"🏿": "👳🏿"
			}
		],
		[
			"👳‍♂️",
			"Man wearing turban",
			"man with turban",
			"",
			{
				"🏻": "👳🏻‍♂️",
				"🏼": "👳🏼‍♂️",
				"🏽": "👳🏽‍♂️",
				"🏾": "👳🏾‍♂️",
				"🏿": "👳🏿‍♂️"
			}
		],
		[
			"👳‍♀️",
			"Woman wearing turban",
			"woman with turban",
			"",
			{
				"🏻": "👳🏻‍♀️",
				"🏼": "👳🏼‍♀️",
				"🏽": "👳🏽‍♀️",
				"🏾": "👳🏾‍♀️",
				"🏿": "👳🏿‍♀️"
			}
		],
		[
			"👲",
			"Person with skullcap",
			"man with gua pi mao",
			"",
			{
				"🏻": "👲🏻",
				"🏼": "👲🏼",
				"🏽": "👲🏽",
				"🏾": "👲🏾",
				"🏿": "👲🏿"
			}
		],
		[
			"🧕",
			"Woman with headscarf",
			"",
			"",
			{
				"🏻": "🧕🏻",
				"🏼": "🧕🏼",
				"🏽": "🧕🏽",
				"🏾": "🧕🏾",
				"🏿": "🧕🏿"
			}
		],
		[
			"🤵",
			"Person in tuxedo",
			"",
			"",
			{
				"🏻": "🤵🏻",
				"🏼": "🤵🏼",
				"🏽": "🤵🏽",
				"🏾": "🤵🏾",
				"🏿": "🤵🏿"
			}
		],
		[
			"🤵‍♂️",
			"Man in tuxedo",
			"",
			"",
			{
				"🏻": "🤵🏻‍♂️",
				"🏼": "🤵🏼‍♂️",
				"🏽": "🤵🏽‍♂️",
				"🏾": "🤵🏾‍♂️",
				"🏿": "🤵🏿‍♂️"
			}
		],
		[
			"🤵‍♀️",
			"Woman in tuxedo",
			"",
			"",
			{
				"🏻": "🤵🏻‍♀️",
				"🏼": "🤵🏼‍♀️",
				"🏽": "🤵🏽‍♀️",
				"🏾": "🤵🏾‍♀️",
				"🏿": "🤵🏿‍♀️"
			}
		],
		[
			"👰",
			"Person with veil",
			"",
			"",
			{
				"🏻": "👰🏻",
				"🏼": "👰🏼",
				"🏽": "👰🏽",
				"🏾": "👰🏾",
				"🏿": "👰🏿"
			}
		],
		[
			"👰‍♂️",
			"Man with veil",
			"",
			"",
			{
				"🏻": "👰🏻‍♂️",
				"🏼": "👰🏼‍♂️",
				"🏽": "👰🏽‍♂️",
				"🏾": "👰🏾‍♂️",
				"🏿": "👰🏿‍♂️"
			}
		],
		[
			"👰‍♀️",
			"Woman with veil",
			"bride with veil",
			"",
			{
				"🏻": "👰🏻‍♀️",
				"🏼": "👰🏼‍♀️",
				"🏽": "👰🏽‍♀️",
				"🏾": "👰🏾‍♀️",
				"🏿": "👰🏿‍♀️"
			}
		],
		[
			"🤰",
			"Pregnant woman",
			"",
			"",
			{
				"🏻": "🤰🏻",
				"🏼": "🤰🏼",
				"🏽": "🤰🏽",
				"🏾": "🤰🏾",
				"🏿": "🤰🏿"
			}
		],
		[
			"🤱",
			"Breast-feeding",
			"",
			"",
			{
				"🏻": "🤱🏻",
				"🏼": "🤱🏼",
				"🏽": "🤱🏽",
				"🏾": "🤱🏾",
				"🏿": "🤱🏿"
			}
		],
		[
			"👩‍🍼",
			"Woman feeding baby",
			"",
			"",
			{
				"🏻": "👩🏻‍🍼",
				"🏼": "👩🏼‍🍼",
				"🏽": "👩🏽‍🍼",
				"🏾": "👩🏾‍🍼",
				"🏿": "👩🏿‍🍼"
			}
		],
		[
			"👨‍🍼",
			"Man feeding baby",
			"",
			"",
			{
				"🏻": "👨🏻‍🍼",
				"🏼": "👨🏼‍🍼",
				"🏽": "👨🏽‍🍼",
				"🏾": "👨🏾‍🍼",
				"🏿": "👨🏿‍🍼"
			}
		],
		[
			"🧑‍🍼",
			"Person feeding baby",
			"",
			"",
			{
				"🏻": "🧑🏻‍🍼",
				"🏼": "🧑🏼‍🍼",
				"🏽": "🧑🏽‍🍼",
				"🏾": "🧑🏾‍🍼",
				"🏿": "🧑🏿‍🍼"
			}
		],
		[
			"👼",
			"Baby angel",
			"angel",
			"",
			{
				"🏻": "👼🏻",
				"🏼": "👼🏼",
				"🏽": "👼🏽",
				"🏾": "👼🏾",
				"🏿": "👼🏿"
			}
		],
		[
			"🎅",
			"Santa Claus",
			"santa",
			"",
			{
				"🏻": "🎅🏻",
				"🏼": "🎅🏼",
				"🏽": "🎅🏽",
				"🏾": "🎅🏾",
				"🏿": "🎅🏿"
			}
		],
		[
			"🤶",
			"Mrs. Claus",
			"",
			"",
			{
				"🏻": "🤶🏻",
				"🏼": "🤶🏼",
				"🏽": "🤶🏽",
				"🏾": "🤶🏾",
				"🏿": "🤶🏿"
			}
		],
		[
			"🧑‍🎄",
			"Mx claus",
			"",
			"",
			{
				"🏻": "🧑🏻‍🎄",
				"🏼": "🧑🏼‍🎄",
				"🏽": "🧑🏽‍🎄",
				"🏾": "🧑🏾‍🎄",
				"🏿": "🧑🏿‍🎄"
			}
		],
		[
			"🦸",
			"Superhero",
			"",
			"",
			{
				"🏻": "🦸🏻",
				"🏼": "🦸🏼",
				"🏽": "🦸🏽",
				"🏾": "🦸🏾",
				"🏿": "🦸🏿"
			}
		],
		[
			"🦸‍♂️",
			"Man superhero",
			"superhero man",
			"",
			{
				"🏻": "🦸🏻‍♂️",
				"🏼": "🦸🏼‍♂️",
				"🏽": "🦸🏽‍♂️",
				"🏾": "🦸🏾‍♂️",
				"🏿": "🦸🏿‍♂️"
			}
		],
		[
			"🦸‍♀️",
			"Woman superhero",
			"superhero woman",
			"",
			{
				"🏻": "🦸🏻‍♀️",
				"🏼": "🦸🏼‍♀️",
				"🏽": "🦸🏽‍♀️",
				"🏾": "🦸🏾‍♀️",
				"🏿": "🦸🏿‍♀️"
			}
		],
		[
			"🦹",
			"Supervillain",
			"",
			"",
			{
				"🏻": "🦹🏻",
				"🏼": "🦹🏼",
				"🏽": "🦹🏽",
				"🏾": "🦹🏾",
				"🏿": "🦹🏿"
			}
		],
		[
			"🦹‍♂️",
			"Man supervillain",
			"supervillain man",
			"",
			{
				"🏻": "🦹🏻‍♂️",
				"🏼": "🦹🏼‍♂️",
				"🏽": "🦹🏽‍♂️",
				"🏾": "🦹🏾‍♂️",
				"🏿": "🦹🏿‍♂️"
			}
		],
		[
			"🦹‍♀️",
			"Woman supervillain",
			"supervillain woman",
			"",
			{
				"🏻": "🦹🏻‍♀️",
				"🏼": "🦹🏼‍♀️",
				"🏽": "🦹🏽‍♀️",
				"🏾": "🦹🏾‍♀️",
				"🏿": "🦹🏿‍♀️"
			}
		],
		[
			"🧙",
			"Mage",
			"",
			"",
			{
				"🏻": "🧙🏻",
				"🏼": "🧙🏼",
				"🏽": "🧙🏽",
				"🏾": "🧙🏾",
				"🏿": "🧙🏿"
			}
		],
		[
			"🧙‍♂️",
			"Man mage",
			"mage man",
			"",
			{
				"🏻": "🧙🏻‍♂️",
				"🏼": "🧙🏼‍♂️",
				"🏽": "🧙🏽‍♂️",
				"🏾": "🧙🏾‍♂️",
				"🏿": "🧙🏿‍♂️"
			}
		],
		[
			"🧙‍♀️",
			"Woman mage",
			"mage woman",
			"",
			{
				"🏻": "🧙🏻‍♀️",
				"🏼": "🧙🏼‍♀️",
				"🏽": "🧙🏽‍♀️",
				"🏾": "🧙🏾‍♀️",
				"🏿": "🧙🏿‍♀️"
			}
		],
		[
			"🧚",
			"Fairy",
			"",
			"",
			{
				"🏻": "🧚🏻",
				"🏼": "🧚🏼",
				"🏽": "🧚🏽",
				"🏾": "🧚🏾",
				"🏿": "🧚🏿"
			}
		],
		[
			"🧚‍♂️",
			"Man fairy",
			"fairy man",
			"",
			{
				"🏻": "🧚🏻‍♂️",
				"🏼": "🧚🏼‍♂️",
				"🏽": "🧚🏽‍♂️",
				"🏾": "🧚🏾‍♂️",
				"🏿": "🧚🏿‍♂️"
			}
		],
		[
			"🧚‍♀️",
			"Woman fairy",
			"fairy woman",
			"",
			{
				"🏻": "🧚🏻‍♀️",
				"🏼": "🧚🏼‍♀️",
				"🏽": "🧚🏽‍♀️",
				"🏾": "🧚🏾‍♀️",
				"🏿": "🧚🏿‍♀️"
			}
		],
		[
			"🧛",
			"Vampire",
			"",
			"",
			{
				"🏻": "🧛🏻",
				"🏼": "🧛🏼",
				"🏽": "🧛🏽",
				"🏾": "🧛🏾",
				"🏿": "🧛🏿"
			}
		],
		[
			"🧛‍♂️",
			"Man vampire",
			"vampire man",
			"",
			{
				"🏻": "🧛🏻‍♂️",
				"🏼": "🧛🏼‍♂️",
				"🏽": "🧛🏽‍♂️",
				"🏾": "🧛🏾‍♂️",
				"🏿": "🧛🏿‍♂️"
			}
		],
		[
			"🧛‍♀️",
			"Woman vampire",
			"vampire woman",
			"",
			{
				"🏻": "🧛🏻‍♀️",
				"🏼": "🧛🏼‍♀️",
				"🏽": "🧛🏽‍♀️",
				"🏾": "🧛🏾‍♀️",
				"🏿": "🧛🏿‍♀️"
			}
		],
		[
			"🧜",
			"Merperson",
			"",
			"",
			{
				"🏻": "🧜🏻",
				"🏼": "🧜🏼",
				"🏽": "🧜🏽",
				"🏾": "🧜🏾",
				"🏿": "🧜🏿"
			}
		],
		[
			"🧜‍♂️",
			"Merman",
			"",
			"",
			{
				"🏻": "🧜🏻‍♂️",
				"🏼": "🧜🏼‍♂️",
				"🏽": "🧜🏽‍♂️",
				"🏾": "🧜🏾‍♂️",
				"🏿": "🧜🏿‍♂️"
			}
		],
		[
			"🧜‍♀️",
			"Mermaid",
			"",
			"",
			{
				"🏻": "🧜🏻‍♀️",
				"🏼": "🧜🏼‍♀️",
				"🏽": "🧜🏽‍♀️",
				"🏾": "🧜🏾‍♀️",
				"🏿": "🧜🏿‍♀️"
			}
		],
		[
			"🧝",
			"Elf",
			"",
			"",
			{
				"🏻": "🧝🏻",
				"🏼": "🧝🏼",
				"🏽": "🧝🏽",
				"🏾": "🧝🏾",
				"🏿": "🧝🏿"
			}
		],
		[
			"🧝‍♂️",
			"Man elf",
			"elf man",
			"",
			{
				"🏻": "🧝🏻‍♂️",
				"🏼": "🧝🏼‍♂️",
				"🏽": "🧝🏽‍♂️",
				"🏾": "🧝🏾‍♂️",
				"🏿": "🧝🏿‍♂️"
			}
		],
		[
			"🧝‍♀️",
			"Woman elf",
			"elf woman",
			"",
			{
				"🏻": "🧝🏻‍♀️",
				"🏼": "🧝🏼‍♀️",
				"🏽": "🧝🏽‍♀️",
				"🏾": "🧝🏾‍♀️",
				"🏿": "🧝🏿‍♀️"
			}
		],
		[
			"🧞",
			"Genie",
			"",
			"",
			{}
		],
		[
			"🧞‍♂️",
			"Man genie",
			"genie man",
			"",
			{}
		],
		[
			"🧞‍♀️",
			"Woman genie",
			"genie woman",
			"",
			{}
		],
		[
			"🧟",
			"Zombie",
			"",
			"",
			{}
		],
		[
			"🧟‍♂️",
			"Man zombie",
			"zombie man",
			"",
			{}
		],
		[
			"🧟‍♀️",
			"Woman zombie",
			"zombie woman",
			"",
			{}
		],
		[
			"💆",
			"Person getting massage",
			"massage",
			"",
			{
				"🏻": "💆🏻",
				"🏼": "💆🏼",
				"🏽": "💆🏽",
				"🏾": "💆🏾",
				"🏿": "💆🏿"
			}
		],
		[
			"💆‍♂️",
			"Man getting massage",
			"massage man",
			"",
			{
				"🏻": "💆🏻‍♂️",
				"🏼": "💆🏼‍♂️",
				"🏽": "💆🏽‍♂️",
				"🏾": "💆🏾‍♂️",
				"🏿": "💆🏿‍♂️"
			}
		],
		[
			"💆‍♀️",
			"Woman getting massage",
			"massage woman",
			"",
			{
				"🏻": "💆🏻‍♀️",
				"🏼": "💆🏼‍♀️",
				"🏽": "💆🏽‍♀️",
				"🏾": "💆🏾‍♀️",
				"🏿": "💆🏿‍♀️"
			}
		],
		[
			"💇",
			"Person getting haircut",
			"haircut",
			"",
			{
				"🏻": "💇🏻",
				"🏼": "💇🏼",
				"🏽": "💇🏽",
				"🏾": "💇🏾",
				"🏿": "💇🏿"
			}
		],
		[
			"💇‍♂️",
			"Man getting haircut",
			"haircut man",
			"",
			{
				"🏻": "💇🏻‍♂️",
				"🏼": "💇🏼‍♂️",
				"🏽": "💇🏽‍♂️",
				"🏾": "💇🏾‍♂️",
				"🏿": "💇🏿‍♂️"
			}
		],
		[
			"💇‍♀️",
			"Woman getting haircut",
			"haircut woman",
			"",
			{
				"🏻": "💇🏻‍♀️",
				"🏼": "💇🏼‍♀️",
				"🏽": "💇🏽‍♀️",
				"🏾": "💇🏾‍♀️",
				"🏿": "💇🏿‍♀️"
			}
		],
		[
			"🚶",
			"Person walking",
			"walking",
			"",
			{
				"🏻": "🚶🏻",
				"🏼": "🚶🏼",
				"🏽": "🚶🏽",
				"🏾": "🚶🏾",
				"🏿": "🚶🏿"
			}
		],
		[
			"🚶‍♂️",
			"Man walking",
			"walking man",
			"",
			{
				"🏻": "🚶🏻‍♂️",
				"🏼": "🚶🏼‍♂️",
				"🏽": "🚶🏽‍♂️",
				"🏾": "🚶🏾‍♂️",
				"🏿": "🚶🏿‍♂️"
			}
		],
		[
			"🚶‍♀️",
			"Woman walking",
			"walking woman",
			"",
			{
				"🏻": "🚶🏻‍♀️",
				"🏼": "🚶🏼‍♀️",
				"🏽": "🚶🏽‍♀️",
				"🏾": "🚶🏾‍♀️",
				"🏿": "🚶🏿‍♀️"
			}
		],
		[
			"🧍",
			"Person standing",
			"standing person",
			"",
			{
				"🏻": "🧍🏻",
				"🏼": "🧍🏼",
				"🏽": "🧍🏽",
				"🏾": "🧍🏾",
				"🏿": "🧍🏿"
			}
		],
		[
			"🧍‍♂️",
			"Man standing",
			"standing man",
			"",
			{
				"🏻": "🧍🏻‍♂️",
				"🏼": "🧍🏼‍♂️",
				"🏽": "🧍🏽‍♂️",
				"🏾": "🧍🏾‍♂️",
				"🏿": "🧍🏿‍♂️"
			}
		],
		[
			"🧍‍♀️",
			"Woman standing",
			"standing woman",
			"",
			{
				"🏻": "🧍🏻‍♀️",
				"🏼": "🧍🏼‍♀️",
				"🏽": "🧍🏽‍♀️",
				"🏾": "🧍🏾‍♀️",
				"🏿": "🧍🏿‍♀️"
			}
		],
		[
			"🧎",
			"Person kneeling",
			"kneeling person",
			"",
			{
				"🏻": "🧎🏻",
				"🏼": "🧎🏼",
				"🏽": "🧎🏽",
				"🏾": "🧎🏾",
				"🏿": "🧎🏿"
			}
		],
		[
			"🧎‍♂️",
			"Man kneeling",
			"kneeling man",
			"",
			{
				"🏻": "🧎🏻‍♂️",
				"🏼": "🧎🏼‍♂️",
				"🏽": "🧎🏽‍♂️",
				"🏾": "🧎🏾‍♂️",
				"🏿": "🧎🏿‍♂️"
			}
		],
		[
			"🧎‍♀️",
			"Woman kneeling",
			"kneeling woman",
			"",
			{
				"🏻": "🧎🏻‍♀️",
				"🏼": "🧎🏼‍♀️",
				"🏽": "🧎🏽‍♀️",
				"🏾": "🧎🏾‍♀️",
				"🏿": "🧎🏿‍♀️"
			}
		],
		[
			"🧑‍🦯",
			"Person with white cane",
			"person with probing cane",
			"",
			{
				"🏻": "🧑🏻‍🦯",
				"🏼": "🧑🏼‍🦯",
				"🏽": "🧑🏽‍🦯",
				"🏾": "🧑🏾‍🦯",
				"🏿": "🧑🏿‍🦯"
			}
		],
		[
			"👨‍🦯",
			"Man with white cane",
			"man with probing cane",
			"",
			{
				"🏻": "👨🏻‍🦯",
				"🏼": "👨🏼‍🦯",
				"🏽": "👨🏽‍🦯",
				"🏾": "👨🏾‍🦯",
				"🏿": "👨🏿‍🦯"
			}
		],
		[
			"👩‍🦯",
			"Woman with white cane",
			"woman with probing cane",
			"",
			{
				"🏻": "👩🏻‍🦯",
				"🏼": "👩🏼‍🦯",
				"🏽": "👩🏽‍🦯",
				"🏾": "👩🏾‍🦯",
				"🏿": "👩🏿‍🦯"
			}
		],
		[
			"🧑‍🦼",
			"Person in motorized wheelchair",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦼",
				"🏼": "🧑🏼‍🦼",
				"🏽": "🧑🏽‍🦼",
				"🏾": "🧑🏾‍🦼",
				"🏿": "🧑🏿‍🦼"
			}
		],
		[
			"👨‍🦼",
			"Man in motorized wheelchair",
			"",
			"",
			{
				"🏻": "👨🏻‍🦼",
				"🏼": "👨🏼‍🦼",
				"🏽": "👨🏽‍🦼",
				"🏾": "👨🏾‍🦼",
				"🏿": "👨🏿‍🦼"
			}
		],
		[
			"👩‍🦼",
			"Woman in motorized wheelchair",
			"",
			"",
			{
				"🏻": "👩🏻‍🦼",
				"🏼": "👩🏼‍🦼",
				"🏽": "👩🏽‍🦼",
				"🏾": "👩🏾‍🦼",
				"🏿": "👩🏿‍🦼"
			}
		],
		[
			"🧑‍🦽",
			"Person in manual wheelchair",
			"",
			"",
			{
				"🏻": "🧑🏻‍🦽",
				"🏼": "🧑🏼‍🦽",
				"🏽": "🧑🏽‍🦽",
				"🏾": "🧑🏾‍🦽",
				"🏿": "🧑🏿‍🦽"
			}
		],
		[
			"👨‍🦽",
			"Man in manual wheelchair",
			"",
			"",
			{
				"🏻": "👨🏻‍🦽",
				"🏼": "👨🏼‍🦽",
				"🏽": "👨🏽‍🦽",
				"🏾": "👨🏾‍🦽",
				"🏿": "👨🏿‍🦽"
			}
		],
		[
			"👩‍🦽",
			"Woman in manual wheelchair",
			"",
			"",
			{
				"🏻": "👩🏻‍🦽",
				"🏼": "👩🏼‍🦽",
				"🏽": "👩🏽‍🦽",
				"🏾": "👩🏾‍🦽",
				"🏿": "👩🏿‍🦽"
			}
		],
		[
			"🏃",
			"Person running",
			"runner, running",
			"",
			{
				"🏻": "🏃🏻",
				"🏼": "🏃🏼",
				"🏽": "🏃🏽",
				"🏾": "🏃🏾",
				"🏿": "🏃🏿"
			}
		],
		[
			"🏃‍♂️",
			"Man running",
			"running man",
			"",
			{
				"🏻": "🏃🏻‍♂️",
				"🏼": "🏃🏼‍♂️",
				"🏽": "🏃🏽‍♂️",
				"🏾": "🏃🏾‍♂️",
				"🏿": "🏃🏿‍♂️"
			}
		],
		[
			"🏃‍♀️",
			"Woman running",
			"running woman",
			"",
			{
				"🏻": "🏃🏻‍♀️",
				"🏼": "🏃🏼‍♀️",
				"🏽": "🏃🏽‍♀️",
				"🏾": "🏃🏾‍♀️",
				"🏿": "🏃🏿‍♀️"
			}
		],
		[
			"💃",
			"Woman dancing",
			"dancer",
			"",
			{
				"🏻": "💃🏻",
				"🏼": "💃🏼",
				"🏽": "💃🏽",
				"🏾": "💃🏾",
				"🏿": "💃🏿"
			}
		],
		[
			"🕺",
			"Man dancing",
			"",
			"",
			{
				"🏻": "🕺🏻",
				"🏼": "🕺🏼",
				"🏽": "🕺🏽",
				"🏾": "🕺🏾",
				"🏿": "🕺🏿"
			}
		],
		[
			"🕴️",
			"Person in suit levitating",
			"business suit levitating",
			"",
			{
				"🏻": "🕴🏻",
				"🏼": "🕴🏼",
				"🏽": "🕴🏽",
				"🏾": "🕴🏾",
				"🏿": "🕴🏿"
			}
		],
		[
			"👯",
			"People with bunny ears",
			"dancers",
			"",
			{}
		],
		[
			"👯‍♂️",
			"Men with bunny ears",
			"dancing men",
			"",
			{}
		],
		[
			"👯‍♀️",
			"Women with bunny ears",
			"dancing women",
			"",
			{}
		],
		[
			"🧖",
			"Person in steamy room",
			"sauna person",
			"",
			{
				"🏻": "🧖🏻",
				"🏼": "🧖🏼",
				"🏽": "🧖🏽",
				"🏾": "🧖🏾",
				"🏿": "🧖🏿"
			}
		],
		[
			"🧖‍♂️",
			"Man in steamy room",
			"sauna man",
			"",
			{
				"🏻": "🧖🏻‍♂️",
				"🏼": "🧖🏼‍♂️",
				"🏽": "🧖🏽‍♂️",
				"🏾": "🧖🏾‍♂️",
				"🏿": "🧖🏿‍♂️"
			}
		],
		[
			"🧖‍♀️",
			"Woman in steamy room",
			"sauna woman",
			"",
			{
				"🏻": "🧖🏻‍♀️",
				"🏼": "🧖🏼‍♀️",
				"🏽": "🧖🏽‍♀️",
				"🏾": "🧖🏾‍♀️",
				"🏿": "🧖🏿‍♀️"
			}
		],
		[
			"🧗",
			"Person climbing",
			"climbing",
			"",
			{
				"🏻": "🧗🏻",
				"🏼": "🧗🏼",
				"🏽": "🧗🏽",
				"🏾": "🧗🏾",
				"🏿": "🧗🏿"
			}
		],
		[
			"🧗‍♂️",
			"Man climbing",
			"climbing man",
			"",
			{
				"🏻": "🧗🏻‍♂️",
				"🏼": "🧗🏼‍♂️",
				"🏽": "🧗🏽‍♂️",
				"🏾": "🧗🏾‍♂️",
				"🏿": "🧗🏿‍♂️"
			}
		],
		[
			"🧗‍♀️",
			"Woman climbing",
			"climbing woman",
			"",
			{
				"🏻": "🧗🏻‍♀️",
				"🏼": "🧗🏼‍♀️",
				"🏽": "🧗🏽‍♀️",
				"🏾": "🧗🏾‍♀️",
				"🏿": "🧗🏿‍♀️"
			}
		],
		[
			"🤺",
			"Person fencing",
			"",
			"",
			{}
		],
		[
			"🏇",
			"Horse racing",
			"",
			"",
			{
				"🏻": "🏇🏻",
				"🏼": "🏇🏼",
				"🏽": "🏇🏽",
				"🏾": "🏇🏾",
				"🏿": "🏇🏿"
			}
		],
		[
			"⛷️",
			"Skier",
			"",
			"",
			{}
		],
		[
			"🏂",
			"Snowboarder",
			"",
			"",
			{
				"🏻": "🏂🏻",
				"🏼": "🏂🏼",
				"🏽": "🏂🏽",
				"🏾": "🏂🏾",
				"🏿": "🏂🏿"
			}
		],
		[
			"🏌️",
			"Person golfing",
			"golfing",
			"",
			{
				"🏻": "🏌🏻",
				"🏼": "🏌🏼",
				"🏽": "🏌🏽",
				"🏾": "🏌🏾",
				"🏿": "🏌🏿"
			}
		],
		[
			"🏌️‍♂️",
			"Man golfing",
			"golfing man",
			"",
			{
				"🏻": "🏌🏻‍♂️",
				"🏼": "🏌🏼‍♂️",
				"🏽": "🏌🏽‍♂️",
				"🏾": "🏌🏾‍♂️",
				"🏿": "🏌🏿‍♂️"
			}
		],
		[
			"🏌️‍♀️",
			"Woman golfing",
			"golfing woman",
			"",
			{
				"🏻": "🏌🏻‍♀️",
				"🏼": "🏌🏼‍♀️",
				"🏽": "🏌🏽‍♀️",
				"🏾": "🏌🏾‍♀️",
				"🏿": "🏌🏿‍♀️"
			}
		],
		[
			"🏄",
			"Person surfing",
			"surfer",
			"",
			{
				"🏻": "🏄🏻",
				"🏼": "🏄🏼",
				"🏽": "🏄🏽",
				"🏾": "🏄🏾",
				"🏿": "🏄🏿"
			}
		],
		[
			"🏄‍♂️",
			"Man surfing",
			"surfing man",
			"",
			{
				"🏻": "🏄🏻‍♂️",
				"🏼": "🏄🏼‍♂️",
				"🏽": "🏄🏽‍♂️",
				"🏾": "🏄🏾‍♂️",
				"🏿": "🏄🏿‍♂️"
			}
		],
		[
			"🏄‍♀️",
			"Woman surfing",
			"surfing woman",
			"",
			{
				"🏻": "🏄🏻‍♀️",
				"🏼": "🏄🏼‍♀️",
				"🏽": "🏄🏽‍♀️",
				"🏾": "🏄🏾‍♀️",
				"🏿": "🏄🏿‍♀️"
			}
		],
		[
			"🚣",
			"Person rowing boat",
			"rowboat",
			"",
			{
				"🏻": "🚣🏻",
				"🏼": "🚣🏼",
				"🏽": "🚣🏽",
				"🏾": "🚣🏾",
				"🏿": "🚣🏿"
			}
		],
		[
			"🚣‍♂️",
			"Man rowing boat",
			"rowing man",
			"",
			{
				"🏻": "🚣🏻‍♂️",
				"🏼": "🚣🏼‍♂️",
				"🏽": "🚣🏽‍♂️",
				"🏾": "🚣🏾‍♂️",
				"🏿": "🚣🏿‍♂️"
			}
		],
		[
			"🚣‍♀️",
			"Woman rowing boat",
			"rowing woman",
			"",
			{
				"🏻": "🚣🏻‍♀️",
				"🏼": "🚣🏼‍♀️",
				"🏽": "🚣🏽‍♀️",
				"🏾": "🚣🏾‍♀️",
				"🏿": "🚣🏿‍♀️"
			}
		],
		[
			"🏊",
			"Person swimming",
			"swimmer",
			"",
			{
				"🏻": "🏊🏻",
				"🏼": "🏊🏼",
				"🏽": "🏊🏽",
				"🏾": "🏊🏾",
				"🏿": "🏊🏿"
			}
		],
		[
			"🏊‍♂️",
			"Man swimming",
			"swimming man",
			"",
			{
				"🏻": "🏊🏻‍♂️",
				"🏼": "🏊🏼‍♂️",
				"🏽": "🏊🏽‍♂️",
				"🏾": "🏊🏾‍♂️",
				"🏿": "🏊🏿‍♂️"
			}
		],
		[
			"🏊‍♀️",
			"Woman swimming",
			"swimming woman",
			"",
			{
				"🏻": "🏊🏻‍♀️",
				"🏼": "🏊🏼‍♀️",
				"🏽": "🏊🏽‍♀️",
				"🏾": "🏊🏾‍♀️",
				"🏿": "🏊🏿‍♀️"
			}
		],
		[
			"⛹️",
			"Person bouncing ball",
			"bouncing ball person",
			"",
			{
				"🏻": "⛹🏻",
				"🏼": "⛹🏼",
				"🏽": "⛹🏽",
				"🏾": "⛹🏾",
				"🏿": "⛹🏿"
			}
		],
		[
			"⛹️‍♂️",
			"Man bouncing ball",
			"basketball man, bouncing ball man",
			"",
			{
				"🏻": "⛹🏻‍♂️",
				"🏼": "⛹🏼‍♂️",
				"🏽": "⛹🏽‍♂️",
				"🏾": "⛹🏾‍♂️",
				"🏿": "⛹🏿‍♂️"
			}
		],
		[
			"⛹️‍♀️",
			"Woman bouncing ball",
			"basketball woman, bouncing ball woman",
			"",
			{
				"🏻": "⛹🏻‍♀️",
				"🏼": "⛹🏼‍♀️",
				"🏽": "⛹🏽‍♀️",
				"🏾": "⛹🏾‍♀️",
				"🏿": "⛹🏿‍♀️"
			}
		],
		[
			"🏋️",
			"Person lifting weights",
			"weight lifting",
			"",
			{
				"🏻": "🏋🏻",
				"🏼": "🏋🏼",
				"🏽": "🏋🏽",
				"🏾": "🏋🏾",
				"🏿": "🏋🏿"
			}
		],
		[
			"🏋️‍♂️",
			"Man lifting weights",
			"weight lifting man",
			"",
			{
				"🏻": "🏋🏻‍♂️",
				"🏼": "🏋🏼‍♂️",
				"🏽": "🏋🏽‍♂️",
				"🏾": "🏋🏾‍♂️",
				"🏿": "🏋🏿‍♂️"
			}
		],
		[
			"🏋️‍♀️",
			"Woman lifting weights",
			"weight lifting woman",
			"",
			{
				"🏻": "🏋🏻‍♀️",
				"🏼": "🏋🏼‍♀️",
				"🏽": "🏋🏽‍♀️",
				"🏾": "🏋🏾‍♀️",
				"🏿": "🏋🏿‍♀️"
			}
		],
		[
			"🚴",
			"Person biking",
			"bicyclist",
			"",
			{
				"🏻": "🚴🏻",
				"🏼": "🚴🏼",
				"🏽": "🚴🏽",
				"🏾": "🚴🏾",
				"🏿": "🚴🏿"
			}
		],
		[
			"🚴‍♂️",
			"Man biking",
			"biking man",
			"",
			{
				"🏻": "🚴🏻‍♂️",
				"🏼": "🚴🏼‍♂️",
				"🏽": "🚴🏽‍♂️",
				"🏾": "🚴🏾‍♂️",
				"🏿": "🚴🏿‍♂️"
			}
		],
		[
			"🚴‍♀️",
			"Woman biking",
			"biking woman",
			"",
			{
				"🏻": "🚴🏻‍♀️",
				"🏼": "🚴🏼‍♀️",
				"🏽": "🚴🏽‍♀️",
				"🏾": "🚴🏾‍♀️",
				"🏿": "🚴🏿‍♀️"
			}
		],
		[
			"🚵",
			"Person mountain biking",
			"mountain bicyclist",
			"",
			{
				"🏻": "🚵🏻",
				"🏼": "🚵🏼",
				"🏽": "🚵🏽",
				"🏾": "🚵🏾",
				"🏿": "🚵🏿"
			}
		],
		[
			"🚵‍♂️",
			"Man mountain biking",
			"mountain biking man",
			"",
			{
				"🏻": "🚵🏻‍♂️",
				"🏼": "🚵🏼‍♂️",
				"🏽": "🚵🏽‍♂️",
				"🏾": "🚵🏾‍♂️",
				"🏿": "🚵🏿‍♂️"
			}
		],
		[
			"🚵‍♀️",
			"Woman mountain biking",
			"mountain biking woman",
			"",
			{
				"🏻": "🚵🏻‍♀️",
				"🏼": "🚵🏼‍♀️",
				"🏽": "🚵🏽‍♀️",
				"🏾": "🚵🏾‍♀️",
				"🏿": "🚵🏿‍♀️"
			}
		],
		[
			"🤸",
			"Person cartwheeling",
			"cartwheeling",
			"",
			{
				"🏻": "🤸🏻",
				"🏼": "🤸🏼",
				"🏽": "🤸🏽",
				"🏾": "🤸🏾",
				"🏿": "🤸🏿"
			}
		],
		[
			"🤸‍♂️",
			"Man cartwheeling",
			"",
			"",
			{
				"🏻": "🤸🏻‍♂️",
				"🏼": "🤸🏼‍♂️",
				"🏽": "🤸🏽‍♂️",
				"🏾": "🤸🏾‍♂️",
				"🏿": "🤸🏿‍♂️"
			}
		],
		[
			"🤸‍♀️",
			"Woman cartwheeling",
			"",
			"",
			{
				"🏻": "🤸🏻‍♀️",
				"🏼": "🤸🏼‍♀️",
				"🏽": "🤸🏽‍♀️",
				"🏾": "🤸🏾‍♀️",
				"🏿": "🤸🏿‍♀️"
			}
		],
		[
			"🤼",
			"People wrestling",
			"wrestling",
			"",
			{}
		],
		[
			"🤼‍♂️",
			"Men wrestling",
			"",
			"",
			{}
		],
		[
			"🤼‍♀️",
			"Women wrestling",
			"",
			"",
			{}
		],
		[
			"🤽",
			"Person playing water polo",
			"water polo",
			"",
			{
				"🏻": "🤽🏻",
				"🏼": "🤽🏼",
				"🏽": "🤽🏽",
				"🏾": "🤽🏾",
				"🏿": "🤽🏿"
			}
		],
		[
			"🤽‍♂️",
			"Man playing water polo",
			"",
			"",
			{
				"🏻": "🤽🏻‍♂️",
				"🏼": "🤽🏼‍♂️",
				"🏽": "🤽🏽‍♂️",
				"🏾": "🤽🏾‍♂️",
				"🏿": "🤽🏿‍♂️"
			}
		],
		[
			"🤽‍♀️",
			"Woman playing water polo",
			"",
			"",
			{
				"🏻": "🤽🏻‍♀️",
				"🏼": "🤽🏼‍♀️",
				"🏽": "🤽🏽‍♀️",
				"🏾": "🤽🏾‍♀️",
				"🏿": "🤽🏿‍♀️"
			}
		],
		[
			"🤾",
			"Person playing handball",
			"handball person",
			"",
			{
				"🏻": "🤾🏻",
				"🏼": "🤾🏼",
				"🏽": "🤾🏽",
				"🏾": "🤾🏾",
				"🏿": "🤾🏿"
			}
		],
		[
			"🤾‍♂️",
			"Man playing handball",
			"",
			"",
			{
				"🏻": "🤾🏻‍♂️",
				"🏼": "🤾🏼‍♂️",
				"🏽": "🤾🏽‍♂️",
				"🏾": "🤾🏾‍♂️",
				"🏿": "🤾🏿‍♂️"
			}
		],
		[
			"🤾‍♀️",
			"Woman playing handball",
			"",
			"",
			{
				"🏻": "🤾🏻‍♀️",
				"🏼": "🤾🏼‍♀️",
				"🏽": "🤾🏽‍♀️",
				"🏾": "🤾🏾‍♀️",
				"🏿": "🤾🏿‍♀️"
			}
		],
		[
			"🤹",
			"Person juggling",
			"juggling person",
			"",
			{
				"🏻": "🤹🏻",
				"🏼": "🤹🏼",
				"🏽": "🤹🏽",
				"🏾": "🤹🏾",
				"🏿": "🤹🏿"
			}
		],
		[
			"🤹‍♂️",
			"Man juggling",
			"",
			"",
			{
				"🏻": "🤹🏻‍♂️",
				"🏼": "🤹🏼‍♂️",
				"🏽": "🤹🏽‍♂️",
				"🏾": "🤹🏾‍♂️",
				"🏿": "🤹🏿‍♂️"
			}
		],
		[
			"🤹‍♀️",
			"Woman juggling",
			"",
			"",
			{
				"🏻": "🤹🏻‍♀️",
				"🏼": "🤹🏼‍♀️",
				"🏽": "🤹🏽‍♀️",
				"🏾": "🤹🏾‍♀️",
				"🏿": "🤹🏿‍♀️"
			}
		],
		[
			"🧘",
			"Person in lotus position",
			"lotus position",
			"",
			{
				"🏻": "🧘🏻",
				"🏼": "🧘🏼",
				"🏽": "🧘🏽",
				"🏾": "🧘🏾",
				"🏿": "🧘🏿"
			}
		],
		[
			"🧘‍♂️",
			"Man in lotus position",
			"lotus position man",
			"",
			{
				"🏻": "🧘🏻‍♂️",
				"🏼": "🧘🏼‍♂️",
				"🏽": "🧘🏽‍♂️",
				"🏾": "🧘🏾‍♂️",
				"🏿": "🧘🏿‍♂️"
			}
		],
		[
			"🧘‍♀️",
			"Woman in lotus position",
			"lotus position woman",
			"",
			{
				"🏻": "🧘🏻‍♀️",
				"🏼": "🧘🏼‍♀️",
				"🏽": "🧘🏽‍♀️",
				"🏾": "🧘🏾‍♀️",
				"🏿": "🧘🏿‍♀️"
			}
		],
		[
			"🛀",
			"Person taking bath",
			"bath",
			"",
			{
				"🏻": "🛀🏻",
				"🏼": "🛀🏼",
				"🏽": "🛀🏽",
				"🏾": "🛀🏾",
				"🏿": "🛀🏿"
			}
		],
		[
			"🛌",
			"Person in bed",
			"sleeping bed",
			"",
			{
				"🏻": "🛌🏻",
				"🏼": "🛌🏼",
				"🏽": "🛌🏽",
				"🏾": "🛌🏾",
				"🏿": "🛌🏿"
			}
		],
		[
			"🧑‍🤝‍🧑",
			"People holding hands",
			"",
			"",
			{
				"🏻": "🧑🏻‍🤝‍🧑🏻",
				"🏼": "🧑🏼‍🤝‍🧑🏼",
				"🏽": "🧑🏽‍🤝‍🧑🏽",
				"🏾": "🧑🏾‍🤝‍🧑🏾",
				"🏿": "🧑🏿‍🤝‍🧑🏿"
			}
		],
		[
			"👭",
			"Women holding hands",
			"two women holding hands",
			"",
			{
				"🏻": "👭🏻",
				"🏼": "👭🏼",
				"🏽": "👭🏽",
				"🏾": "👭🏾",
				"🏿": "👭🏿"
			}
		],
		[
			"👫",
			"Woman and man holding hands",
			"couple",
			"",
			{
				"🏻": "👫🏻",
				"🏼": "👫🏼",
				"🏽": "👫🏽",
				"🏾": "👫🏾",
				"🏿": "👫🏿"
			}
		],
		[
			"👬",
			"Men holding hands",
			"two men holding hands",
			"",
			{
				"🏻": "👬🏻",
				"🏼": "👬🏼",
				"🏽": "👬🏽",
				"🏾": "👬🏾",
				"🏿": "👬🏿"
			}
		],
		[
			"💏",
			"Kiss",
			"couplekiss",
			"",
			{
				"🏻": "💏🏻",
				"🏼": "💏🏼",
				"🏽": "💏🏽",
				"🏾": "💏🏾",
				"🏿": "💏🏿"
			}
		],
		[
			"👩‍❤️‍💋‍👨",
			"Kiss: woman, man",
			"couplekiss man woman",
			"",
			{
				"🏻": "👩🏻‍❤️‍💋‍👨🏻",
				"🏼": "👩🏼‍❤️‍💋‍👨🏼",
				"🏽": "👩🏽‍❤️‍💋‍👨🏽",
				"🏾": "👩🏾‍❤️‍💋‍👨🏾",
				"🏿": "👩🏿‍❤️‍💋‍👨🏿"
			}
		],
		[
			"👨‍❤️‍💋‍👨",
			"Kiss: man, man",
			"couplekiss man man",
			"",
			{
				"🏻": "👨🏻‍❤️‍💋‍👨🏻",
				"🏼": "👨🏼‍❤️‍💋‍👨🏼",
				"🏽": "👨🏽‍❤️‍💋‍👨🏽",
				"🏾": "👨🏾‍❤️‍💋‍👨🏾",
				"🏿": "👨🏿‍❤️‍💋‍👨🏿"
			}
		],
		[
			"👩‍❤️‍💋‍👩",
			"Kiss: woman, woman",
			"couplekiss woman woman",
			"",
			{
				"🏻": "👩🏻‍❤️‍💋‍👩🏻",
				"🏼": "👩🏼‍❤️‍💋‍👩🏼",
				"🏽": "👩🏽‍❤️‍💋‍👩🏽",
				"🏾": "👩🏾‍❤️‍💋‍👩🏾",
				"🏿": "👩🏿‍❤️‍💋‍👩🏿"
			}
		],
		[
			"💑",
			"Couple with heart",
			"",
			"",
			{
				"🏻": "💑🏻",
				"🏼": "💑🏼",
				"🏽": "💑🏽",
				"🏾": "💑🏾",
				"🏿": "💑🏿"
			}
		],
		[
			"👩‍❤️‍👨",
			"Couple with heart: woman, man",
			"",
			"",
			{
				"🏻": "👩🏻‍❤️‍👨🏻",
				"🏼": "👩🏼‍❤️‍👨🏼",
				"🏽": "👩🏽‍❤️‍👨🏽",
				"🏾": "👩🏾‍❤️‍👨🏾",
				"🏿": "👩🏿‍❤️‍👨🏿"
			}
		],
		[
			"👨‍❤️‍👨",
			"Couple with heart: man, man",
			"",
			"",
			{
				"🏻": "👨🏻‍❤️‍👨🏻",
				"🏼": "👨🏼‍❤️‍👨🏼",
				"🏽": "👨🏽‍❤️‍👨🏽",
				"🏾": "👨🏾‍❤️‍👨🏾",
				"🏿": "👨🏿‍❤️‍👨🏿"
			}
		],
		[
			"👩‍❤️‍👩",
			"Couple with heart: woman, woman",
			"",
			"",
			{
				"🏻": "👩🏻‍❤️‍👩🏻",
				"🏼": "👩🏼‍❤️‍👩🏼",
				"🏽": "👩🏽‍❤️‍👩🏽",
				"🏾": "👩🏾‍❤️‍👩🏾",
				"🏿": "👩🏿‍❤️‍👩🏿"
			}
		],
		[
			"👪",
			"Family",
			"",
			"",
			{}
		],
		[
			"👨‍👩‍👦",
			"Family: man, woman, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👩‍👧",
			"Family: man, woman, girl",
			"",
			"",
			{}
		],
		[
			"👨‍👩‍👧‍👦",
			"Family: man, woman, girl, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👩‍👦‍👦",
			"Family: man, woman, boy, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👩‍👧‍👧",
			"Family: man, woman, girl, girl",
			"",
			"",
			{}
		],
		[
			"👨‍👨‍👦",
			"Family: man, man, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👨‍👧",
			"Family: man, man, girl",
			"",
			"",
			{}
		],
		[
			"👨‍👨‍👧‍👦",
			"Family: man, man, girl, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👨‍👦‍👦",
			"Family: man, man, boy, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👨‍👧‍👧",
			"Family: man, man, girl, girl",
			"",
			"",
			{}
		],
		[
			"👩‍👩‍👦",
			"Family: woman, woman, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👩‍👧",
			"Family: woman, woman, girl",
			"",
			"",
			{}
		],
		[
			"👩‍👩‍👧‍👦",
			"Family: woman, woman, girl, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👩‍👦‍👦",
			"Family: woman, woman, boy, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👩‍👧‍👧",
			"Family: woman, woman, girl, girl",
			"",
			"",
			{}
		],
		[
			"👨‍👦",
			"Family: man, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👦‍👦",
			"Family: man, boy, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👧",
			"Family: man, girl",
			"",
			"",
			{}
		],
		[
			"👨‍👧‍👦",
			"Family: man, girl, boy",
			"",
			"",
			{}
		],
		[
			"👨‍👧‍👧",
			"Family: man, girl, girl",
			"",
			"",
			{}
		],
		[
			"👩‍👦",
			"Family: woman, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👦‍👦",
			"Family: woman, boy, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👧",
			"Family: woman, girl",
			"",
			"",
			{}
		],
		[
			"👩‍👧‍👦",
			"Family: woman, girl, boy",
			"",
			"",
			{}
		],
		[
			"👩‍👧‍👧",
			"Family: woman, girl, girl",
			"",
			"",
			{}
		],
		[
			"🗣️",
			"Speaking head",
			"",
			"",
			{}
		],
		[
			"👤",
			"Bust in silhouette",
			"",
			"",
			{}
		],
		[
			"👥",
			"Busts in silhouette",
			"",
			"",
			{}
		],
		[
			"🫂",
			"People hugging",
			"",
			"",
			{}
		],
		[
			"👣",
			"Footprints",
			"",
			"",
			{}
		],
		[
			"💋",
			"Kiss mark",
			"",
			"",
			{}
		],
		[
			"💌",
			"Love letter",
			"",
			"",
			{}
		],
		[
			"💘",
			"Heart with arrow",
			"cupid",
			"",
			{}
		],
		[
			"💝",
			"Heart with ribbon",
			"gift heart",
			"",
			{}
		],
		[
			"💖",
			"Sparkling heart",
			"",
			"",
			{}
		],
		[
			"💗",
			"Growing heart",
			"heartpulse",
			"",
			{}
		],
		[
			"💓",
			"Beating heart",
			"heartbeat",
			"",
			{}
		],
		[
			"💞",
			"Revolving hearts",
			"",
			"",
			{}
		],
		[
			"💕",
			"Two hearts",
			"",
			"",
			{}
		],
		[
			"💟",
			"Heart decoration",
			"",
			"",
			{}
		],
		[
			"❣️",
			"Heart exclamation",
			"heavy heart exclamation",
			"",
			{}
		],
		[
			"💔",
			"Broken heart",
			"",
			"",
			{}
		],
		[
			"❤️‍🔥",
			"Heart on fire",
			"",
			"",
			{}
		],
		[
			"❤️‍🩹",
			"Mending heart",
			"",
			"",
			{}
		],
		[
			"❤️",
			"Red heart",
			"heart",
			"<3",
			{}
		],
		[
			"🧡",
			"Orange heart",
			"",
			"",
			{}
		],
		[
			"💛",
			"Yellow heart",
			"",
			"",
			{}
		],
		[
			"💚",
			"Green heart",
			"",
			"",
			{}
		],
		[
			"💙",
			"Blue heart",
			"",
			"",
			{}
		],
		[
			"💜",
			"Purple heart",
			"",
			"",
			{}
		],
		[
			"🤎",
			"Brown heart",
			"",
			"",
			{}
		],
		[
			"🖤",
			"Black heart",
			"",
			"",
			{}
		],
		[
			"🤍",
			"White heart",
			"",
			"",
			{}
		],
		[
			"💯",
			"Hundred points",
			"100",
			"",
			{}
		],
		[
			"💢",
			"Anger symbol",
			"anger",
			"",
			{}
		],
		[
			"💥",
			"Collision",
			"boom",
			"",
			{}
		],
		[
			"💫",
			"Dizzy",
			"",
			"",
			{}
		],
		[
			"💦",
			"Sweat droplets",
			"sweat drops",
			"",
			{}
		],
		[
			"💨",
			"Dashing away",
			"dash",
			"",
			{}
		],
		[
			"🕳️",
			"Hole",
			"",
			"",
			{}
		],
		[
			"💣",
			"Bomb",
			"",
			"",
			{}
		],
		[
			"💬",
			"Speech balloon",
			"",
			"",
			{}
		],
		[
			"👁️‍🗨️",
			"Eye in speech bubble",
			"eye speech bubble",
			"",
			{}
		],
		[
			"🗨️",
			"Left speech bubble",
			"",
			"",
			{}
		],
		[
			"🗯️",
			"Right anger bubble",
			"",
			"",
			{}
		],
		[
			"💭",
			"Thought balloon",
			"",
			"",
			{}
		],
		[
			"💤",
			"Zzz",
			"",
			"",
			{}
		]
	],
	animals: [
		[
			"🐵",
			"Monkey face",
			"",
			"",
			{}
		],
		[
			"🐒",
			"Monkey",
			"",
			"",
			{}
		],
		[
			"🦍",
			"Gorilla",
			"",
			"",
			{}
		],
		[
			"🦧",
			"Orangutan",
			"",
			"",
			{}
		],
		[
			"🐶",
			"Dog face",
			"",
			"",
			{}
		],
		[
			"🐕",
			"Dog",
			"dog2",
			"",
			{}
		],
		[
			"🦮",
			"Guide dog",
			"",
			"",
			{}
		],
		[
			"🐕‍🦺",
			"Service dog",
			"",
			"",
			{}
		],
		[
			"🐩",
			"Poodle",
			"",
			"",
			{}
		],
		[
			"🐺",
			"Wolf",
			"",
			"",
			{}
		],
		[
			"🦊",
			"Fox",
			"fox face",
			"",
			{}
		],
		[
			"🦝",
			"Raccoon",
			"",
			"",
			{}
		],
		[
			"🐱",
			"Cat face",
			"",
			"",
			{}
		],
		[
			"🐈",
			"Cat",
			"cat2",
			"",
			{}
		],
		[
			"🐈‍⬛",
			"Black cat",
			"",
			"",
			{}
		],
		[
			"🦁",
			"Lion",
			"",
			"",
			{}
		],
		[
			"🐯",
			"Tiger face",
			"",
			"",
			{}
		],
		[
			"🐅",
			"Tiger",
			"tiger2",
			"",
			{}
		],
		[
			"🐆",
			"Leopard",
			"",
			"",
			{}
		],
		[
			"🐴",
			"Horse face",
			"",
			"",
			{}
		],
		[
			"🐎",
			"Horse",
			"racehorse",
			"",
			{}
		],
		[
			"🦄",
			"Unicorn",
			"",
			"",
			{}
		],
		[
			"🦓",
			"Zebra",
			"",
			"",
			{}
		],
		[
			"🦌",
			"Deer",
			"",
			"",
			{}
		],
		[
			"🦬",
			"Bison",
			"",
			"",
			{}
		],
		[
			"🐮",
			"Cow face",
			"",
			"",
			{}
		],
		[
			"🐂",
			"Ox",
			"",
			"",
			{}
		],
		[
			"🐃",
			"Water buffalo",
			"",
			"",
			{}
		],
		[
			"🐄",
			"Cow",
			"cow2",
			"",
			{}
		],
		[
			"🐷",
			"Pig face",
			"",
			"",
			{}
		],
		[
			"🐖",
			"Pig",
			"pig2",
			"",
			{}
		],
		[
			"🐗",
			"Boar",
			"",
			"",
			{}
		],
		[
			"🐽",
			"Pig nose",
			"",
			"",
			{}
		],
		[
			"🐏",
			"Ram",
			"",
			"",
			{}
		],
		[
			"🐑",
			"Ewe",
			"sheep",
			"",
			{}
		],
		[
			"🐐",
			"Goat",
			"",
			"",
			{}
		],
		[
			"🐪",
			"Camel",
			"dromedary camel",
			"",
			{}
		],
		[
			"🐫",
			"Two-hump camel",
			"",
			"",
			{}
		],
		[
			"🦙",
			"Llama",
			"",
			"",
			{}
		],
		[
			"🦒",
			"Giraffe",
			"",
			"",
			{}
		],
		[
			"🐘",
			"Elephant",
			"",
			"",
			{}
		],
		[
			"🦣",
			"Mammoth",
			"",
			"",
			{}
		],
		[
			"🦏",
			"Rhinoceros",
			"",
			"",
			{}
		],
		[
			"🦛",
			"Hippopotamus",
			"",
			"",
			{}
		],
		[
			"🐭",
			"Mouse face",
			"",
			"",
			{}
		],
		[
			"🐁",
			"Mouse",
			"mouse2",
			"",
			{}
		],
		[
			"🐀",
			"Rat",
			"",
			"",
			{}
		],
		[
			"🐹",
			"Hamster",
			"",
			"",
			{}
		],
		[
			"🐰",
			"Rabbit face",
			"",
			"",
			{}
		],
		[
			"🐇",
			"Rabbit",
			"rabbit2",
			"",
			{}
		],
		[
			"🐿️",
			"Chipmunk",
			"",
			"",
			{}
		],
		[
			"🦫",
			"Beaver",
			"",
			"",
			{}
		],
		[
			"🦔",
			"Hedgehog",
			"",
			"",
			{}
		],
		[
			"🦇",
			"Bat",
			"",
			"",
			{}
		],
		[
			"🐻",
			"Bear",
			"",
			"",
			{}
		],
		[
			"🐻‍❄️",
			"Polar bear",
			"",
			"",
			{}
		],
		[
			"🐨",
			"Koala",
			"",
			"",
			{}
		],
		[
			"🐼",
			"Panda",
			"panda face",
			"",
			{}
		],
		[
			"🦥",
			"Sloth",
			"",
			"",
			{}
		],
		[
			"🦦",
			"Otter",
			"",
			"",
			{}
		],
		[
			"🦨",
			"Skunk",
			"",
			"",
			{}
		],
		[
			"🦘",
			"Kangaroo",
			"",
			"",
			{}
		],
		[
			"🦡",
			"Badger",
			"",
			"",
			{}
		],
		[
			"🐾",
			"Paw prints",
			"feet",
			"",
			{}
		],
		[
			"🦃",
			"Turkey",
			"",
			"",
			{}
		],
		[
			"🐔",
			"Chicken",
			"",
			"",
			{}
		],
		[
			"🐓",
			"Rooster",
			"",
			"",
			{}
		],
		[
			"🐣",
			"Hatching chick",
			"",
			"",
			{}
		],
		[
			"🐤",
			"Baby chick",
			"",
			"",
			{}
		],
		[
			"🐥",
			"Front-facing baby chick",
			"hatched chick",
			"",
			{}
		],
		[
			"🐦",
			"Bird",
			"",
			"",
			{}
		],
		[
			"🐧",
			"Penguin",
			"",
			"",
			{}
		],
		[
			"🕊️",
			"Dove",
			"",
			"",
			{}
		],
		[
			"🦅",
			"Eagle",
			"",
			"",
			{}
		],
		[
			"🦆",
			"Duck",
			"",
			"",
			{}
		],
		[
			"🦢",
			"Swan",
			"",
			"",
			{}
		],
		[
			"🦉",
			"Owl",
			"",
			"",
			{}
		],
		[
			"🦤",
			"Dodo",
			"",
			"",
			{}
		],
		[
			"🪶",
			"Feather",
			"",
			"",
			{}
		],
		[
			"🦩",
			"Flamingo",
			"",
			"",
			{}
		],
		[
			"🦚",
			"Peacock",
			"",
			"",
			{}
		],
		[
			"🦜",
			"Parrot",
			"",
			"",
			{}
		],
		[
			"🐸",
			"Frog",
			"",
			"",
			{}
		],
		[
			"🐊",
			"Crocodile",
			"",
			"",
			{}
		],
		[
			"🐢",
			"Turtle",
			"",
			"",
			{}
		],
		[
			"🦎",
			"Lizard",
			"",
			"",
			{}
		],
		[
			"🐍",
			"Snake",
			"",
			"",
			{}
		],
		[
			"🐲",
			"Dragon face",
			"",
			"",
			{}
		],
		[
			"🐉",
			"Dragon",
			"",
			"",
			{}
		],
		[
			"🦕",
			"Sauropod",
			"",
			"",
			{}
		],
		[
			"🦖",
			"T-Rex",
			"",
			"",
			{}
		],
		[
			"🐳",
			"Spouting whale",
			"",
			"",
			{}
		],
		[
			"🐋",
			"Whale",
			"whale2",
			"",
			{}
		],
		[
			"🐬",
			"Dolphin",
			"flipper",
			"",
			{}
		],
		[
			"🦭",
			"Seal",
			"",
			"",
			{}
		],
		[
			"🐟",
			"Fish",
			"",
			"",
			{}
		],
		[
			"🐠",
			"Tropical fish",
			"",
			"",
			{}
		],
		[
			"🐡",
			"Blowfish",
			"",
			"",
			{}
		],
		[
			"🦈",
			"Shark",
			"",
			"",
			{}
		],
		[
			"🐙",
			"Octopus",
			"",
			"",
			{}
		],
		[
			"🐚",
			"Spiral shell",
			"shell",
			"",
			{}
		],
		[
			"🐌",
			"Snail",
			"",
			"",
			{}
		],
		[
			"🦋",
			"Butterfly",
			"",
			"",
			{}
		],
		[
			"🐛",
			"Bug",
			"",
			"",
			{}
		],
		[
			"🐜",
			"Ant",
			"",
			"",
			{}
		],
		[
			"🐝",
			"Honeybee",
			"bee",
			"",
			{}
		],
		[
			"🪲",
			"Beetle",
			"",
			"",
			{}
		],
		[
			"🐞",
			"Lady beetle",
			"",
			"",
			{}
		],
		[
			"🦗",
			"Cricket",
			"",
			"",
			{}
		],
		[
			"🪳",
			"Cockroach",
			"",
			"",
			{}
		],
		[
			"🕷️",
			"Spider",
			"",
			"",
			{}
		],
		[
			"🕸️",
			"Spider web",
			"",
			"",
			{}
		],
		[
			"🦂",
			"Scorpion",
			"",
			"",
			{}
		],
		[
			"🦟",
			"Mosquito",
			"",
			"",
			{}
		],
		[
			"🪰",
			"Fly",
			"",
			"",
			{}
		],
		[
			"🪱",
			"Worm",
			"",
			"",
			{}
		],
		[
			"🦠",
			"Microbe",
			"",
			"",
			{}
		],
		[
			"💐",
			"Bouquet",
			"",
			"",
			{}
		],
		[
			"🌸",
			"Cherry blossom",
			"",
			"",
			{}
		],
		[
			"💮",
			"White flower",
			"",
			"",
			{}
		],
		[
			"🏵️",
			"Rosette",
			"",
			"",
			{}
		],
		[
			"🌹",
			"Rose",
			"",
			"",
			{}
		],
		[
			"🥀",
			"Wilted flower",
			"",
			"",
			{}
		],
		[
			"🌺",
			"Hibiscus",
			"",
			"",
			{}
		],
		[
			"🌻",
			"Sunflower",
			"",
			"",
			{}
		],
		[
			"🌼",
			"Blossom",
			"",
			"",
			{}
		],
		[
			"🌷",
			"Tulip",
			"",
			"",
			{}
		],
		[
			"🌱",
			"Seedling",
			"",
			"",
			{}
		],
		[
			"🪴",
			"Potted plant",
			"",
			"",
			{}
		],
		[
			"🌲",
			"Evergreen tree",
			"",
			"",
			{}
		],
		[
			"🌳",
			"Deciduous tree",
			"",
			"",
			{}
		],
		[
			"🌴",
			"Palm tree",
			"",
			"",
			{}
		],
		[
			"🌵",
			"Cactus",
			"",
			"",
			{}
		],
		[
			"🌾",
			"Sheaf of rice",
			"ear of rice",
			"",
			{}
		],
		[
			"🌿",
			"Herb",
			"",
			"",
			{}
		],
		[
			"☘️",
			"Shamrock",
			"",
			"",
			{}
		],
		[
			"🍀",
			"Four leaf clover",
			"",
			"",
			{}
		],
		[
			"🍁",
			"Maple leaf",
			"",
			"",
			{}
		],
		[
			"🍂",
			"Fallen leaf",
			"",
			"",
			{}
		],
		[
			"🍃",
			"Leaf fluttering in wind",
			"leaves",
			"",
			{}
		]
	],
	food: [
		[
			"🍇",
			"Grapes",
			"",
			"",
			{}
		],
		[
			"🍈",
			"Melon",
			"",
			"",
			{}
		],
		[
			"🍉",
			"Watermelon",
			"",
			"",
			{}
		],
		[
			"🍊",
			"Tangerine",
			"mandarin, orange",
			"",
			{}
		],
		[
			"🍋",
			"Lemon",
			"",
			"",
			{}
		],
		[
			"🍌",
			"Banana",
			"",
			"",
			{}
		],
		[
			"🍍",
			"Pineapple",
			"",
			"",
			{}
		],
		[
			"🥭",
			"Mango",
			"",
			"",
			{}
		],
		[
			"🍎",
			"Red apple",
			"apple",
			"",
			{}
		],
		[
			"🍏",
			"Green apple",
			"",
			"",
			{}
		],
		[
			"🍐",
			"Pear",
			"",
			"",
			{}
		],
		[
			"🍑",
			"Peach",
			"",
			"",
			{}
		],
		[
			"🍒",
			"Cherries",
			"",
			"",
			{}
		],
		[
			"🍓",
			"Strawberry",
			"",
			"",
			{}
		],
		[
			"🫐",
			"Blueberries",
			"",
			"",
			{}
		],
		[
			"🥝",
			"Kiwi fruit",
			"",
			"",
			{}
		],
		[
			"🍅",
			"Tomato",
			"",
			"",
			{}
		],
		[
			"🫒",
			"Olive",
			"",
			"",
			{}
		],
		[
			"🥥",
			"Coconut",
			"",
			"",
			{}
		],
		[
			"🥑",
			"Avocado",
			"",
			"",
			{}
		],
		[
			"🍆",
			"Eggplant",
			"",
			"",
			{}
		],
		[
			"🥔",
			"Potato",
			"",
			"",
			{}
		],
		[
			"🥕",
			"Carrot",
			"",
			"",
			{}
		],
		[
			"🌽",
			"Ear of corn",
			"corn",
			"",
			{}
		],
		[
			"🌶️",
			"Hot pepper",
			"",
			"",
			{}
		],
		[
			"🫑",
			"Bell pepper",
			"",
			"",
			{}
		],
		[
			"🥒",
			"Cucumber",
			"",
			"",
			{}
		],
		[
			"🥬",
			"Leafy green",
			"",
			"",
			{}
		],
		[
			"🥦",
			"Broccoli",
			"",
			"",
			{}
		],
		[
			"🧄",
			"Garlic",
			"",
			"",
			{}
		],
		[
			"🧅",
			"Onion",
			"",
			"",
			{}
		],
		[
			"🍄",
			"Mushroom",
			"",
			"",
			{}
		],
		[
			"🥜",
			"Peanuts",
			"",
			"",
			{}
		],
		[
			"🌰",
			"Chestnut",
			"",
			"",
			{}
		],
		[
			"🍞",
			"Bread",
			"",
			"",
			{}
		],
		[
			"🥐",
			"Croissant",
			"",
			"",
			{}
		],
		[
			"🥖",
			"Baguette bread",
			"",
			"",
			{}
		],
		[
			"🫓",
			"Flatbread",
			"",
			"",
			{}
		],
		[
			"🥨",
			"Pretzel",
			"",
			"",
			{}
		],
		[
			"🥯",
			"Bagel",
			"",
			"",
			{}
		],
		[
			"🥞",
			"Pancakes",
			"",
			"",
			{}
		],
		[
			"🧇",
			"Waffle",
			"",
			"",
			{}
		],
		[
			"🧀",
			"Cheese wedge",
			"cheese",
			"",
			{}
		],
		[
			"🍖",
			"Meat on bone",
			"",
			"",
			{}
		],
		[
			"🍗",
			"Poultry leg",
			"",
			"",
			{}
		],
		[
			"🥩",
			"Cut of meat",
			"",
			"",
			{}
		],
		[
			"🥓",
			"Bacon",
			"",
			"",
			{}
		],
		[
			"🍔",
			"Hamburger",
			"",
			"",
			{}
		],
		[
			"🍟",
			"French fries",
			"fries",
			"",
			{}
		],
		[
			"🍕",
			"Pizza",
			"",
			"",
			{}
		],
		[
			"🌭",
			"Hot dog",
			"hotdog",
			"",
			{}
		],
		[
			"🥪",
			"Sandwich",
			"",
			"",
			{}
		],
		[
			"🌮",
			"Taco",
			"",
			"",
			{}
		],
		[
			"🌯",
			"Burrito",
			"",
			"",
			{}
		],
		[
			"🫔",
			"Tamale",
			"",
			"",
			{}
		],
		[
			"🥙",
			"Stuffed flatbread",
			"",
			"",
			{}
		],
		[
			"🧆",
			"Falafel",
			"",
			"",
			{}
		],
		[
			"🥚",
			"Egg",
			"",
			"",
			{}
		],
		[
			"🍳",
			"Cooking",
			"fried egg",
			"",
			{}
		],
		[
			"🥘",
			"Shallow pan of food",
			"",
			"",
			{}
		],
		[
			"🍲",
			"Pot of food",
			"stew",
			"",
			{}
		],
		[
			"🫕",
			"Fondue",
			"",
			"",
			{}
		],
		[
			"🥣",
			"Bowl with spoon",
			"",
			"",
			{}
		],
		[
			"🥗",
			"Green salad",
			"",
			"",
			{}
		],
		[
			"🍿",
			"Popcorn",
			"",
			"",
			{}
		],
		[
			"🧈",
			"Butter",
			"",
			"",
			{}
		],
		[
			"🧂",
			"Salt",
			"",
			"",
			{}
		],
		[
			"🥫",
			"Canned food",
			"",
			"",
			{}
		],
		[
			"🍱",
			"Bento box",
			"bento",
			"",
			{}
		],
		[
			"🍘",
			"Rice cracker",
			"",
			"",
			{}
		],
		[
			"🍙",
			"Rice ball",
			"",
			"",
			{}
		],
		[
			"🍚",
			"Cooked rice",
			"rice",
			"",
			{}
		],
		[
			"🍛",
			"Curry rice",
			"curry",
			"",
			{}
		],
		[
			"🍜",
			"Steaming bowl",
			"ramen",
			"",
			{}
		],
		[
			"🍝",
			"Spaghetti",
			"",
			"",
			{}
		],
		[
			"🍠",
			"Roasted sweet potato",
			"sweet potato",
			"",
			{}
		],
		[
			"🍢",
			"Oden",
			"",
			"",
			{}
		],
		[
			"🍣",
			"Sushi",
			"",
			"",
			{}
		],
		[
			"🍤",
			"Fried shrimp",
			"",
			"",
			{}
		],
		[
			"🍥",
			"Fish cake with swirl",
			"fish cake",
			"",
			{}
		],
		[
			"🥮",
			"Moon cake",
			"",
			"",
			{}
		],
		[
			"🍡",
			"Dango",
			"",
			"",
			{}
		],
		[
			"🥟",
			"Dumpling",
			"",
			"",
			{}
		],
		[
			"🥠",
			"Fortune cookie",
			"",
			"",
			{}
		],
		[
			"🥡",
			"Takeout box",
			"",
			"",
			{}
		],
		[
			"🦀",
			"Crab",
			"",
			"",
			{}
		],
		[
			"🦞",
			"Lobster",
			"",
			"",
			{}
		],
		[
			"🦐",
			"Shrimp",
			"",
			"",
			{}
		],
		[
			"🦑",
			"Squid",
			"",
			"",
			{}
		],
		[
			"🦪",
			"Oyster",
			"",
			"",
			{}
		],
		[
			"🍦",
			"Soft ice cream",
			"icecream",
			"",
			{}
		],
		[
			"🍧",
			"Shaved ice",
			"",
			"",
			{}
		],
		[
			"🍨",
			"Ice cream",
			"",
			"",
			{}
		],
		[
			"🍩",
			"Doughnut",
			"",
			"",
			{}
		],
		[
			"🍪",
			"Cookie",
			"",
			"",
			{}
		],
		[
			"🎂",
			"Birthday cake",
			"birthday",
			"",
			{}
		],
		[
			"🍰",
			"Shortcake",
			"cake",
			"",
			{}
		],
		[
			"🧁",
			"Cupcake",
			"",
			"",
			{}
		],
		[
			"🥧",
			"Pie",
			"",
			"",
			{}
		],
		[
			"🍫",
			"Chocolate bar",
			"",
			"",
			{}
		],
		[
			"🍬",
			"Candy",
			"",
			"",
			{}
		],
		[
			"🍭",
			"Lollipop",
			"",
			"",
			{}
		],
		[
			"🍮",
			"Custard",
			"",
			"",
			{}
		],
		[
			"🍯",
			"Honey pot",
			"",
			"",
			{}
		],
		[
			"🍼",
			"Baby bottle",
			"",
			"",
			{}
		],
		[
			"🥛",
			"Glass of milk",
			"milk glass",
			"",
			{}
		],
		[
			"☕",
			"Hot beverage",
			"coffee",
			"",
			{}
		],
		[
			"🫖",
			"Teapot",
			"",
			"",
			{}
		],
		[
			"🍵",
			"Teacup without handle",
			"tea",
			"",
			{}
		],
		[
			"🍶",
			"Sake",
			"",
			"",
			{}
		],
		[
			"🍾",
			"Bottle with popping cork",
			"champagne",
			"",
			{}
		],
		[
			"🍷",
			"Wine glass",
			"",
			"",
			{}
		],
		[
			"🍸",
			"Cocktail glass",
			"cocktail",
			"",
			{}
		],
		[
			"🍹",
			"Tropical drink",
			"",
			"",
			{}
		],
		[
			"🍺",
			"Beer mug",
			"beer",
			"",
			{}
		],
		[
			"🍻",
			"Clinking beer mugs",
			"beers",
			"",
			{}
		],
		[
			"🥂",
			"Clinking glasses",
			"",
			"",
			{}
		],
		[
			"🥃",
			"Tumbler glass",
			"",
			"",
			{}
		],
		[
			"🥤",
			"Cup with straw",
			"",
			"",
			{}
		],
		[
			"🧋",
			"Bubble tea",
			"",
			"",
			{}
		],
		[
			"🧃",
			"Beverage box",
			"",
			"",
			{}
		],
		[
			"🧉",
			"Mate",
			"",
			"",
			{}
		],
		[
			"🧊",
			"Ice",
			"ice cube",
			"",
			{}
		],
		[
			"🥢",
			"Chopsticks",
			"",
			"",
			{}
		],
		[
			"🍽️",
			"Fork and knife with plate",
			"plate with cutlery",
			"",
			{}
		],
		[
			"🍴",
			"Fork and knife",
			"",
			"",
			{}
		],
		[
			"🥄",
			"Spoon",
			"",
			"",
			{}
		],
		[
			"🔪",
			"Kitchen knife",
			"hocho, knife",
			"",
			{}
		],
		[
			"🏺",
			"Amphora",
			"",
			"",
			{}
		]
	],
	travel: [
		[
			"🌍",
			"Globe showing Europe-Africa",
			"earth africa",
			"",
			{}
		],
		[
			"🌎",
			"Globe showing Americas",
			"earth americas",
			"",
			{}
		],
		[
			"🌏",
			"Globe showing Asia-Australia",
			"earth asia",
			"",
			{}
		],
		[
			"🌐",
			"Globe with meridians",
			"",
			"",
			{}
		],
		[
			"🗺️",
			"World map",
			"",
			"",
			{}
		],
		[
			"🗾",
			"Map of Japan",
			"japan",
			"",
			{}
		],
		[
			"🧭",
			"Compass",
			"",
			"",
			{}
		],
		[
			"🏔️",
			"Snow-capped mountain",
			"mountain snow",
			"",
			{}
		],
		[
			"⛰️",
			"Mountain",
			"",
			"",
			{}
		],
		[
			"🌋",
			"Volcano",
			"",
			"",
			{}
		],
		[
			"🗻",
			"Mount fuji",
			"",
			"",
			{}
		],
		[
			"🏕️",
			"Camping",
			"",
			"",
			{}
		],
		[
			"🏖️",
			"Beach with umbrella",
			"beach umbrella",
			"",
			{}
		],
		[
			"🏜️",
			"Desert",
			"",
			"",
			{}
		],
		[
			"🏝️",
			"Desert island",
			"",
			"",
			{}
		],
		[
			"🏞️",
			"National park",
			"",
			"",
			{}
		],
		[
			"🏟️",
			"Stadium",
			"",
			"",
			{}
		],
		[
			"🏛️",
			"Classical building",
			"",
			"",
			{}
		],
		[
			"🏗️",
			"Building construction",
			"",
			"",
			{}
		],
		[
			"🧱",
			"Brick",
			"bricks",
			"",
			{}
		],
		[
			"🪨",
			"Rock",
			"",
			"",
			{}
		],
		[
			"🪵",
			"Wood",
			"",
			"",
			{}
		],
		[
			"🛖",
			"Hut",
			"",
			"",
			{}
		],
		[
			"🏘️",
			"Houses",
			"",
			"",
			{}
		],
		[
			"🏚️",
			"Derelict house",
			"",
			"",
			{}
		],
		[
			"🏠",
			"House",
			"",
			"",
			{}
		],
		[
			"🏡",
			"House with garden",
			"",
			"",
			{}
		],
		[
			"🏢",
			"Office building",
			"office",
			"",
			{}
		],
		[
			"🏣",
			"Japanese post office",
			"",
			"",
			{}
		],
		[
			"🏤",
			"Post office",
			"european post office",
			"",
			{}
		],
		[
			"🏥",
			"Hospital",
			"",
			"",
			{}
		],
		[
			"🏦",
			"Bank",
			"",
			"",
			{}
		],
		[
			"🏨",
			"Hotel",
			"",
			"",
			{}
		],
		[
			"🏩",
			"Love hotel",
			"",
			"",
			{}
		],
		[
			"🏪",
			"Convenience store",
			"",
			"",
			{}
		],
		[
			"🏫",
			"School",
			"",
			"",
			{}
		],
		[
			"🏬",
			"Department store",
			"",
			"",
			{}
		],
		[
			"🏭",
			"Factory",
			"",
			"",
			{}
		],
		[
			"🏯",
			"Japanese castle",
			"",
			"",
			{}
		],
		[
			"🏰",
			"Castle",
			"european castle",
			"",
			{}
		],
		[
			"💒",
			"Wedding",
			"",
			"",
			{}
		],
		[
			"🗼",
			"Tokyo tower",
			"",
			"",
			{}
		],
		[
			"🗽",
			"Statue of Liberty",
			"",
			"",
			{}
		],
		[
			"⛪",
			"Church",
			"",
			"",
			{}
		],
		[
			"🕌",
			"Mosque",
			"",
			"",
			{}
		],
		[
			"🛕",
			"Hindu temple",
			"",
			"",
			{}
		],
		[
			"🕍",
			"Synagogue",
			"",
			"",
			{}
		],
		[
			"⛩️",
			"Shinto shrine",
			"",
			"",
			{}
		],
		[
			"🕋",
			"Kaaba",
			"",
			"",
			{}
		],
		[
			"⛲",
			"Fountain",
			"",
			"",
			{}
		],
		[
			"⛺",
			"Tent",
			"",
			"",
			{}
		],
		[
			"🌁",
			"Foggy",
			"",
			"",
			{}
		],
		[
			"🌃",
			"Night with stars",
			"",
			"",
			{}
		],
		[
			"🏙️",
			"Cityscape",
			"",
			"",
			{}
		],
		[
			"🌄",
			"Sunrise over mountains",
			"",
			"",
			{}
		],
		[
			"🌅",
			"Sunrise",
			"",
			"",
			{}
		],
		[
			"🌆",
			"Cityscape at dusk",
			"city sunset",
			"",
			{}
		],
		[
			"🌇",
			"Sunset",
			"city sunrise",
			"",
			{}
		],
		[
			"🌉",
			"Bridge at night",
			"",
			"",
			{}
		],
		[
			"♨️",
			"Hot springs",
			"hotsprings",
			"",
			{}
		],
		[
			"🎠",
			"Carousel horse",
			"",
			"",
			{}
		],
		[
			"🎡",
			"Ferris wheel",
			"",
			"",
			{}
		],
		[
			"🎢",
			"Roller coaster",
			"",
			"",
			{}
		],
		[
			"💈",
			"Barber pole",
			"barber",
			"",
			{}
		],
		[
			"🎪",
			"Circus tent",
			"",
			"",
			{}
		],
		[
			"🚂",
			"Locomotive",
			"steam locomotive",
			"",
			{}
		],
		[
			"🚃",
			"Railway car",
			"",
			"",
			{}
		],
		[
			"🚄",
			"High-speed train",
			"bullettrain side",
			"",
			{}
		],
		[
			"🚅",
			"Bullet train",
			"bullettrain front",
			"",
			{}
		],
		[
			"🚆",
			"Train",
			"train2",
			"",
			{}
		],
		[
			"🚇",
			"Metro",
			"",
			"",
			{}
		],
		[
			"🚈",
			"Light rail",
			"",
			"",
			{}
		],
		[
			"🚉",
			"Station",
			"",
			"",
			{}
		],
		[
			"🚊",
			"Tram",
			"",
			"",
			{}
		],
		[
			"🚝",
			"Monorail",
			"",
			"",
			{}
		],
		[
			"🚞",
			"Mountain railway",
			"",
			"",
			{}
		],
		[
			"🚋",
			"Tram car",
			"",
			"",
			{}
		],
		[
			"🚌",
			"Bus",
			"",
			"",
			{}
		],
		[
			"🚍",
			"Oncoming bus",
			"",
			"",
			{}
		],
		[
			"🚎",
			"Trolleybus",
			"",
			"",
			{}
		],
		[
			"🚐",
			"Minibus",
			"",
			"",
			{}
		],
		[
			"🚑",
			"Ambulance",
			"",
			"",
			{}
		],
		[
			"🚒",
			"Fire engine",
			"",
			"",
			{}
		],
		[
			"🚓",
			"Police car",
			"",
			"",
			{}
		],
		[
			"🚔",
			"Oncoming police car",
			"",
			"",
			{}
		],
		[
			"🚕",
			"Taxi",
			"",
			"",
			{}
		],
		[
			"🚖",
			"Oncoming taxi",
			"",
			"",
			{}
		],
		[
			"🚗",
			"Automobile",
			"car, red car",
			"",
			{}
		],
		[
			"🚘",
			"Oncoming automobile",
			"",
			"",
			{}
		],
		[
			"🚙",
			"Sport utility vehicle",
			"blue car",
			"",
			{}
		],
		[
			"🛻",
			"Pickup truck",
			"",
			"",
			{}
		],
		[
			"🚚",
			"Delivery truck",
			"truck",
			"",
			{}
		],
		[
			"🚛",
			"Articulated lorry",
			"",
			"",
			{}
		],
		[
			"🚜",
			"Tractor",
			"",
			"",
			{}
		],
		[
			"🏎️",
			"Racing car",
			"",
			"",
			{}
		],
		[
			"🏍️",
			"Motorcycle",
			"",
			"",
			{}
		],
		[
			"🛵",
			"Motor scooter",
			"",
			"",
			{}
		],
		[
			"🦽",
			"Manual wheelchair",
			"",
			"",
			{}
		],
		[
			"🦼",
			"Motorized wheelchair",
			"",
			"",
			{}
		],
		[
			"🛺",
			"Auto rickshaw",
			"",
			"",
			{}
		],
		[
			"🚲",
			"Bicycle",
			"bike",
			"",
			{}
		],
		[
			"🛴",
			"Kick scooter",
			"",
			"",
			{}
		],
		[
			"🛹",
			"Skateboard",
			"",
			"",
			{}
		],
		[
			"🛼",
			"Roller skate",
			"",
			"",
			{}
		],
		[
			"🚏",
			"Bus stop",
			"busstop",
			"",
			{}
		],
		[
			"🛣️",
			"Motorway",
			"",
			"",
			{}
		],
		[
			"🛤️",
			"Railway track",
			"",
			"",
			{}
		],
		[
			"🛢️",
			"Oil drum",
			"",
			"",
			{}
		],
		[
			"⛽",
			"Fuel pump",
			"fuelpump",
			"",
			{}
		],
		[
			"🚨",
			"Police car light",
			"rotating light",
			"",
			{}
		],
		[
			"🚥",
			"Horizontal traffic light",
			"traffic light",
			"",
			{}
		],
		[
			"🚦",
			"Vertical traffic light",
			"",
			"",
			{}
		],
		[
			"🛑",
			"Stop sign",
			"",
			"",
			{}
		],
		[
			"🚧",
			"Construction",
			"",
			"",
			{}
		],
		[
			"⚓",
			"Anchor",
			"",
			"",
			{}
		],
		[
			"⛵",
			"Sailboat",
			"boat",
			"",
			{}
		],
		[
			"🛶",
			"Canoe",
			"",
			"",
			{}
		],
		[
			"🚤",
			"Speedboat",
			"",
			"",
			{}
		],
		[
			"🛳️",
			"Passenger ship",
			"",
			"",
			{}
		],
		[
			"⛴️",
			"Ferry",
			"",
			"",
			{}
		],
		[
			"🛥️",
			"Motor boat",
			"",
			"",
			{}
		],
		[
			"🚢",
			"Ship",
			"",
			"",
			{}
		],
		[
			"✈️",
			"Airplane",
			"",
			"",
			{}
		],
		[
			"🛩️",
			"Small airplane",
			"",
			"",
			{}
		],
		[
			"🛫",
			"Airplane departure",
			"flight departure",
			"",
			{}
		],
		[
			"🛬",
			"Airplane arrival",
			"flight arrival",
			"",
			{}
		],
		[
			"🪂",
			"Parachute",
			"",
			"",
			{}
		],
		[
			"💺",
			"Seat",
			"",
			"",
			{}
		],
		[
			"🚁",
			"Helicopter",
			"",
			"",
			{}
		],
		[
			"🚟",
			"Suspension railway",
			"",
			"",
			{}
		],
		[
			"🚠",
			"Mountain cableway",
			"",
			"",
			{}
		],
		[
			"🚡",
			"Aerial tramway",
			"",
			"",
			{}
		],
		[
			"🛰️",
			"Satellite",
			"artificial satellite",
			"",
			{}
		],
		[
			"🚀",
			"Rocket",
			"",
			"",
			{}
		],
		[
			"🛸",
			"Flying saucer",
			"",
			"",
			{}
		],
		[
			"🛎️",
			"Bellhop bell",
			"",
			"",
			{}
		],
		[
			"🧳",
			"Luggage",
			"",
			"",
			{}
		],
		[
			"⌛",
			"Hourglass done",
			"hourglass",
			"",
			{}
		],
		[
			"⏳",
			"Hourglass not done",
			"hourglass flowing sand",
			"",
			{}
		],
		[
			"⌚",
			"Watch",
			"",
			"",
			{}
		],
		[
			"⏰",
			"Alarm clock",
			"",
			"",
			{}
		],
		[
			"⏱️",
			"Stopwatch",
			"",
			"",
			{}
		],
		[
			"⏲️",
			"Timer clock",
			"",
			"",
			{}
		],
		[
			"🕰️",
			"Mantelpiece clock",
			"",
			"",
			{}
		],
		[
			"🕛",
			"Twelve o'clock",
			"clock12",
			"",
			{}
		],
		[
			"🕧",
			"Twelve-thirty",
			"clock1230",
			"",
			{}
		],
		[
			"🕐",
			"One o'clock",
			"clock1",
			"",
			{}
		],
		[
			"🕜",
			"One-thirty",
			"clock130",
			"",
			{}
		],
		[
			"🕑",
			"Two o'clock",
			"clock2",
			"",
			{}
		],
		[
			"🕝",
			"Two-thirty",
			"clock230",
			"",
			{}
		],
		[
			"🕒",
			"Three o'clock",
			"clock3",
			"",
			{}
		],
		[
			"🕞",
			"Three-thirty",
			"clock330",
			"",
			{}
		],
		[
			"🕓",
			"Four o'clock",
			"clock4",
			"",
			{}
		],
		[
			"🕟",
			"Four-thirty",
			"clock430",
			"",
			{}
		],
		[
			"🕔",
			"Five o'clock",
			"clock5",
			"",
			{}
		],
		[
			"🕠",
			"Five-thirty",
			"clock530",
			"",
			{}
		],
		[
			"🕕",
			"Six o'clock",
			"clock6",
			"",
			{}
		],
		[
			"🕡",
			"Six-thirty",
			"clock630",
			"",
			{}
		],
		[
			"🕖",
			"Seven o'clock",
			"clock7",
			"",
			{}
		],
		[
			"🕢",
			"Seven-thirty",
			"clock730",
			"",
			{}
		],
		[
			"🕗",
			"Eight o'clock",
			"clock8",
			"",
			{}
		],
		[
			"🕣",
			"Eight-thirty",
			"clock830",
			"",
			{}
		],
		[
			"🕘",
			"Nine o'clock",
			"clock9",
			"",
			{}
		],
		[
			"🕤",
			"Nine-thirty",
			"clock930",
			"",
			{}
		],
		[
			"🕙",
			"Ten o'clock",
			"clock10",
			"",
			{}
		],
		[
			"🕥",
			"Ten-thirty",
			"clock1030",
			"",
			{}
		],
		[
			"🕚",
			"Eleven o'clock",
			"clock11",
			"",
			{}
		],
		[
			"🕦",
			"Eleven-thirty",
			"clock1130",
			"",
			{}
		],
		[
			"🌑",
			"New moon",
			"",
			"",
			{}
		],
		[
			"🌒",
			"Waxing crescent moon",
			"",
			"",
			{}
		],
		[
			"🌓",
			"First quarter moon",
			"",
			"",
			{}
		],
		[
			"🌔",
			"Waxing gibbous moon",
			"moon",
			"",
			{}
		],
		[
			"🌕",
			"Full moon",
			"",
			"",
			{}
		],
		[
			"🌖",
			"Waning gibbous moon",
			"",
			"",
			{}
		],
		[
			"🌗",
			"Last quarter moon",
			"",
			"",
			{}
		],
		[
			"🌘",
			"Waning crescent moon",
			"",
			"",
			{}
		],
		[
			"🌙",
			"Crescent moon",
			"",
			"",
			{}
		],
		[
			"🌚",
			"New moon face",
			"new moon with face",
			"",
			{}
		],
		[
			"🌛",
			"First quarter moon face",
			"first quarter moon with face",
			"",
			{}
		],
		[
			"🌜",
			"Last quarter moon face",
			"last quarter moon with face",
			"",
			{}
		],
		[
			"🌡️",
			"Thermometer",
			"",
			"",
			{}
		],
		[
			"☀️",
			"Sun",
			"sunny",
			"",
			{}
		],
		[
			"🌝",
			"Full moon face",
			"full moon with face",
			"",
			{}
		],
		[
			"🌞",
			"Sun with face",
			"",
			"",
			{}
		],
		[
			"🪐",
			"Ringed planet",
			"",
			"",
			{}
		],
		[
			"⭐",
			"Star",
			"",
			"",
			{}
		],
		[
			"🌟",
			"Glowing star",
			"star2",
			"",
			{}
		],
		[
			"🌠",
			"Shooting star",
			"stars",
			"",
			{}
		],
		[
			"🌌",
			"Milky way",
			"",
			"",
			{}
		],
		[
			"☁️",
			"Cloud",
			"",
			"",
			{}
		],
		[
			"⛅",
			"Sun behind cloud",
			"partly sunny",
			"",
			{}
		],
		[
			"⛈️",
			"Cloud with lightning and rain",
			"",
			"",
			{}
		],
		[
			"🌤️",
			"Sun behind small cloud",
			"",
			"",
			{}
		],
		[
			"🌥️",
			"Sun behind large cloud",
			"",
			"",
			{}
		],
		[
			"🌦️",
			"Sun behind rain cloud",
			"",
			"",
			{}
		],
		[
			"🌧️",
			"Cloud with rain",
			"",
			"",
			{}
		],
		[
			"🌨️",
			"Cloud with snow",
			"",
			"",
			{}
		],
		[
			"🌩️",
			"Cloud with lightning",
			"",
			"",
			{}
		],
		[
			"🌪️",
			"Tornado",
			"",
			"",
			{}
		],
		[
			"🌫️",
			"Fog",
			"",
			"",
			{}
		],
		[
			"🌬️",
			"Wind face",
			"",
			"",
			{}
		],
		[
			"🌀",
			"Cyclone",
			"",
			"",
			{}
		],
		[
			"🌈",
			"Rainbow",
			"",
			"",
			{}
		],
		[
			"🌂",
			"Closed umbrella",
			"",
			"",
			{}
		],
		[
			"☂️",
			"Umbrella",
			"open umbrella",
			"",
			{}
		],
		[
			"☔",
			"Umbrella with rain drops",
			"",
			"",
			{}
		],
		[
			"⛱️",
			"Umbrella on ground",
			"parasol on ground",
			"",
			{}
		],
		[
			"⚡",
			"High voltage",
			"zap",
			"",
			{}
		],
		[
			"❄️",
			"Snowflake",
			"",
			"",
			{}
		],
		[
			"☃️",
			"Snowman",
			"snowman with snow",
			"",
			{}
		],
		[
			"⛄",
			"Snowman without snow",
			"",
			"",
			{}
		],
		[
			"☄️",
			"Comet",
			"",
			"",
			{}
		],
		[
			"🔥",
			"Fire",
			"",
			"",
			{}
		],
		[
			"💧",
			"Droplet",
			"",
			"",
			{}
		],
		[
			"🌊",
			"Water wave",
			"ocean",
			"",
			{}
		]
	],
	activity: [
		[
			"🎃",
			"Jack-o-lantern",
			"",
			"",
			{}
		],
		[
			"🎄",
			"Christmas tree",
			"",
			"",
			{}
		],
		[
			"🎆",
			"Fireworks",
			"",
			"",
			{}
		],
		[
			"🎇",
			"Sparkler",
			"",
			"",
			{}
		],
		[
			"🧨",
			"Firecracker",
			"",
			"",
			{}
		],
		[
			"✨",
			"Sparkles",
			"",
			"",
			{}
		],
		[
			"🎈",
			"Balloon",
			"",
			"",
			{}
		],
		[
			"🎉",
			"Party popper",
			"tada",
			"",
			{}
		],
		[
			"🎊",
			"Confetti ball",
			"",
			"",
			{}
		],
		[
			"🎋",
			"Tanabata tree",
			"",
			"",
			{}
		],
		[
			"🎍",
			"Pine decoration",
			"bamboo",
			"",
			{}
		],
		[
			"🎎",
			"Japanese dolls",
			"dolls",
			"",
			{}
		],
		[
			"🎏",
			"Carp streamer",
			"flags",
			"",
			{}
		],
		[
			"🎐",
			"Wind chime",
			"",
			"",
			{}
		],
		[
			"🎑",
			"Moon viewing ceremony",
			"rice scene",
			"",
			{}
		],
		[
			"🧧",
			"Red envelope",
			"",
			"",
			{}
		],
		[
			"🎀",
			"Ribbon",
			"",
			"",
			{}
		],
		[
			"🎁",
			"Wrapped gift",
			"gift",
			"",
			{}
		],
		[
			"🎗️",
			"Reminder ribbon",
			"",
			"",
			{}
		],
		[
			"🎟️",
			"Admission tickets",
			"tickets",
			"",
			{}
		],
		[
			"🎫",
			"Ticket",
			"",
			"",
			{}
		],
		[
			"🎖️",
			"Military medal",
			"medal military",
			"",
			{}
		],
		[
			"🏆",
			"Trophy",
			"",
			"",
			{}
		],
		[
			"🏅",
			"Sports medal",
			"medal sports",
			"",
			{}
		],
		[
			"🥇",
			"1st place medal",
			"",
			"",
			{}
		],
		[
			"🥈",
			"2nd place medal",
			"",
			"",
			{}
		],
		[
			"🥉",
			"3rd place medal",
			"",
			"",
			{}
		],
		[
			"⚽",
			"Soccer ball",
			"soccer",
			"",
			{}
		],
		[
			"⚾",
			"Baseball",
			"",
			"",
			{}
		],
		[
			"🥎",
			"Softball",
			"",
			"",
			{}
		],
		[
			"🏀",
			"Basketball",
			"",
			"",
			{}
		],
		[
			"🏐",
			"Volleyball",
			"",
			"",
			{}
		],
		[
			"🏈",
			"American football",
			"football",
			"",
			{}
		],
		[
			"🏉",
			"Rugby football",
			"",
			"",
			{}
		],
		[
			"🎾",
			"Tennis",
			"",
			"",
			{}
		],
		[
			"🥏",
			"Flying disc",
			"",
			"",
			{}
		],
		[
			"🎳",
			"Bowling",
			"",
			"",
			{}
		],
		[
			"🏏",
			"Cricket game",
			"",
			"",
			{}
		],
		[
			"🏑",
			"Field hockey",
			"",
			"",
			{}
		],
		[
			"🏒",
			"Ice hockey",
			"",
			"",
			{}
		],
		[
			"🥍",
			"Lacrosse",
			"",
			"",
			{}
		],
		[
			"🏓",
			"Ping pong",
			"",
			"",
			{}
		],
		[
			"🏸",
			"Badminton",
			"",
			"",
			{}
		],
		[
			"🥊",
			"Boxing glove",
			"",
			"",
			{}
		],
		[
			"🥋",
			"Martial arts uniform",
			"",
			"",
			{}
		],
		[
			"🥅",
			"Goal net",
			"",
			"",
			{}
		],
		[
			"⛳",
			"Flag in hole",
			"golf",
			"",
			{}
		],
		[
			"⛸️",
			"Ice skate",
			"",
			"",
			{}
		],
		[
			"🎣",
			"Fishing pole",
			"fishing pole and fish",
			"",
			{}
		],
		[
			"🤿",
			"Diving mask",
			"",
			"",
			{}
		],
		[
			"🎽",
			"Running shirt",
			"running shirt with sash",
			"",
			{}
		],
		[
			"🎿",
			"Skis",
			"ski",
			"",
			{}
		],
		[
			"🛷",
			"Sled",
			"",
			"",
			{}
		],
		[
			"🥌",
			"Curling stone",
			"",
			"",
			{}
		],
		[
			"🎯",
			"Bullseye",
			"dart",
			"",
			{}
		],
		[
			"🪀",
			"Yo-yo",
			"",
			"",
			{}
		],
		[
			"🪁",
			"Kite",
			"",
			"",
			{}
		],
		[
			"🎱",
			"Pool 8 ball",
			"8ball",
			"",
			{}
		],
		[
			"🔮",
			"Crystal ball",
			"",
			"",
			{}
		],
		[
			"🪄",
			"Magic wand",
			"",
			"",
			{}
		],
		[
			"🧿",
			"Nazar amulet",
			"",
			"",
			{}
		],
		[
			"🎮",
			"Video game",
			"",
			"",
			{}
		],
		[
			"🕹️",
			"Joystick",
			"",
			"",
			{}
		],
		[
			"🎰",
			"Slot machine",
			"",
			"",
			{}
		],
		[
			"🎲",
			"Game die",
			"",
			"",
			{}
		],
		[
			"🧩",
			"Puzzle piece",
			"jigsaw",
			"",
			{}
		],
		[
			"🧸",
			"Teddy bear",
			"",
			"",
			{}
		],
		[
			"🪅",
			"Piñata",
			"",
			"",
			{}
		],
		[
			"🪆",
			"Nesting dolls",
			"",
			"",
			{}
		],
		[
			"♠️",
			"Spade suit",
			"spades",
			"",
			{}
		],
		[
			"♥️",
			"Heart suit",
			"hearts",
			"",
			{}
		],
		[
			"♦️",
			"Diamond suit",
			"diamonds",
			"",
			{}
		],
		[
			"♣️",
			"Club suit",
			"clubs",
			"",
			{}
		],
		[
			"♟️",
			"Chess pawn",
			"",
			"",
			{}
		],
		[
			"🃏",
			"Joker",
			"black joker",
			"",
			{}
		],
		[
			"🀄",
			"Mahjong red dragon",
			"mahjong",
			"",
			{}
		],
		[
			"🎴",
			"Flower playing cards",
			"",
			"",
			{}
		],
		[
			"🎭",
			"Performing arts",
			"",
			"",
			{}
		],
		[
			"🖼️",
			"Framed picture",
			"",
			"",
			{}
		],
		[
			"🎨",
			"Artist palette",
			"art",
			"",
			{}
		],
		[
			"🧵",
			"Thread",
			"",
			"",
			{}
		],
		[
			"🪡",
			"Sewing needle",
			"",
			"",
			{}
		],
		[
			"🧶",
			"Yarn",
			"",
			"",
			{}
		],
		[
			"🪢",
			"Knot",
			"",
			"",
			{}
		]
	],
	objects: [
		[
			"👓",
			"Glasses",
			"eyeglasses",
			"",
			{}
		],
		[
			"🕶️",
			"Sunglasses",
			"dark sunglasses",
			"",
			{}
		],
		[
			"🥽",
			"Goggles",
			"",
			"",
			{}
		],
		[
			"🥼",
			"Lab coat",
			"",
			"",
			{}
		],
		[
			"🦺",
			"Safety vest",
			"",
			"",
			{}
		],
		[
			"👔",
			"Necktie",
			"",
			"",
			{}
		],
		[
			"👕",
			"T-shirt",
			"shirt, tshirt",
			"",
			{}
		],
		[
			"👖",
			"Jeans",
			"",
			"",
			{}
		],
		[
			"🧣",
			"Scarf",
			"",
			"",
			{}
		],
		[
			"🧤",
			"Gloves",
			"",
			"",
			{}
		],
		[
			"🧥",
			"Coat",
			"",
			"",
			{}
		],
		[
			"🧦",
			"Socks",
			"",
			"",
			{}
		],
		[
			"👗",
			"Dress",
			"",
			"",
			{}
		],
		[
			"👘",
			"Kimono",
			"",
			"",
			{}
		],
		[
			"🥻",
			"Sari",
			"",
			"",
			{}
		],
		[
			"🩱",
			"One-piece swimsuit",
			"",
			"",
			{}
		],
		[
			"🩲",
			"Briefs",
			"swim brief",
			"",
			{}
		],
		[
			"🩳",
			"Shorts",
			"",
			"",
			{}
		],
		[
			"👙",
			"Bikini",
			"",
			"",
			{}
		],
		[
			"👚",
			"Woman's clothes",
			"",
			"",
			{}
		],
		[
			"👛",
			"Purse",
			"",
			"",
			{}
		],
		[
			"👜",
			"Handbag",
			"",
			"",
			{}
		],
		[
			"👝",
			"Clutch bag",
			"pouch",
			"",
			{}
		],
		[
			"🛍️",
			"Shopping bags",
			"shopping",
			"",
			{}
		],
		[
			"🎒",
			"Backpack",
			"school satchel",
			"",
			{}
		],
		[
			"🩴",
			"Thong sandal",
			"",
			"",
			{}
		],
		[
			"👞",
			"Man's shoe",
			"shoe",
			"",
			{}
		],
		[
			"👟",
			"Running shoe",
			"athletic shoe",
			"",
			{}
		],
		[
			"🥾",
			"Hiking boot",
			"",
			"",
			{}
		],
		[
			"🥿",
			"Flat shoe",
			"",
			"",
			{}
		],
		[
			"👠",
			"High-heeled shoe",
			"high heel",
			"",
			{}
		],
		[
			"👡",
			"Woman's sandal",
			"sandal",
			"",
			{}
		],
		[
			"🩰",
			"Ballet shoes",
			"",
			"",
			{}
		],
		[
			"👢",
			"Woman's boot",
			"boot",
			"",
			{}
		],
		[
			"👑",
			"Crown",
			"",
			"",
			{}
		],
		[
			"👒",
			"Woman's hat",
			"",
			"",
			{}
		],
		[
			"🎩",
			"Top hat",
			"tophat",
			"",
			{}
		],
		[
			"🎓",
			"Graduation cap",
			"mortar board",
			"",
			{}
		],
		[
			"🧢",
			"Billed cap",
			"",
			"",
			{}
		],
		[
			"🪖",
			"Military helmet",
			"",
			"",
			{}
		],
		[
			"⛑️",
			"Rescue worker's helmet",
			"rescue worker helmet",
			"",
			{}
		],
		[
			"📿",
			"Prayer beads",
			"",
			"",
			{}
		],
		[
			"💄",
			"Lipstick",
			"",
			"",
			{}
		],
		[
			"💍",
			"Ring",
			"",
			"",
			{}
		],
		[
			"💎",
			"Gem stone",
			"gem",
			"",
			{}
		],
		[
			"🔇",
			"Muted speaker",
			"mute",
			"",
			{}
		],
		[
			"🔈",
			"Speaker low volume",
			"speaker",
			"",
			{}
		],
		[
			"🔉",
			"Speaker medium volume",
			"sound",
			"",
			{}
		],
		[
			"🔊",
			"Speaker high volume",
			"loud sound",
			"",
			{}
		],
		[
			"📢",
			"Loudspeaker",
			"",
			"",
			{}
		],
		[
			"📣",
			"Megaphone",
			"mega",
			"",
			{}
		],
		[
			"📯",
			"Postal horn",
			"",
			"",
			{}
		],
		[
			"🔔",
			"Bell",
			"",
			"",
			{}
		],
		[
			"🔕",
			"Bell with slash",
			"no bell",
			"",
			{}
		],
		[
			"🎼",
			"Musical score",
			"",
			"",
			{}
		],
		[
			"🎵",
			"Musical note",
			"",
			"",
			{}
		],
		[
			"🎶",
			"Musical notes",
			"notes",
			"",
			{}
		],
		[
			"🎙️",
			"Studio microphone",
			"",
			"",
			{}
		],
		[
			"🎚️",
			"Level slider",
			"",
			"",
			{}
		],
		[
			"🎛️",
			"Control knobs",
			"",
			"",
			{}
		],
		[
			"🎤",
			"Microphone",
			"",
			"",
			{}
		],
		[
			"🎧",
			"Headphone",
			"headphones",
			"",
			{}
		],
		[
			"📻",
			"Radio",
			"",
			"",
			{}
		],
		[
			"🎷",
			"Saxophone",
			"",
			"",
			{}
		],
		[
			"🪗",
			"Accordion",
			"",
			"",
			{}
		],
		[
			"🎸",
			"Guitar",
			"",
			"",
			{}
		],
		[
			"🎹",
			"Musical keyboard",
			"",
			"",
			{}
		],
		[
			"🎺",
			"Trumpet",
			"",
			"",
			{}
		],
		[
			"🎻",
			"Violin",
			"",
			"",
			{}
		],
		[
			"🪕",
			"Banjo",
			"",
			"",
			{}
		],
		[
			"🥁",
			"Drum",
			"",
			"",
			{}
		],
		[
			"🪘",
			"Long drum",
			"",
			"",
			{}
		],
		[
			"📱",
			"Mobile phone",
			"iphone",
			"",
			{}
		],
		[
			"📲",
			"Mobile phone with arrow",
			"calling",
			"",
			{}
		],
		[
			"☎️",
			"Telephone",
			"phone",
			"",
			{}
		],
		[
			"📞",
			"Telephone receiver",
			"",
			"",
			{}
		],
		[
			"📟",
			"Pager",
			"",
			"",
			{}
		],
		[
			"📠",
			"Fax machine",
			"fax",
			"",
			{}
		],
		[
			"🔋",
			"Battery",
			"",
			"",
			{}
		],
		[
			"🔌",
			"Electric plug",
			"",
			"",
			{}
		],
		[
			"💻",
			"Laptop",
			"computer",
			"",
			{}
		],
		[
			"🖥️",
			"Desktop computer",
			"",
			"",
			{}
		],
		[
			"🖨️",
			"Printer",
			"",
			"",
			{}
		],
		[
			"⌨️",
			"Keyboard",
			"",
			"",
			{}
		],
		[
			"🖱️",
			"Computer mouse",
			"",
			"",
			{}
		],
		[
			"🖲️",
			"Trackball",
			"",
			"",
			{}
		],
		[
			"💽",
			"Computer disk",
			"minidisc",
			"",
			{}
		],
		[
			"💾",
			"Floppy disk",
			"",
			"",
			{}
		],
		[
			"💿",
			"Optical disk",
			"cd",
			"",
			{}
		],
		[
			"📀",
			"Dvd",
			"",
			"",
			{}
		],
		[
			"🧮",
			"Abacus",
			"",
			"",
			{}
		],
		[
			"🎥",
			"Movie camera",
			"",
			"",
			{}
		],
		[
			"🎞️",
			"Film frames",
			"film strip",
			"",
			{}
		],
		[
			"📽️",
			"Film projector",
			"",
			"",
			{}
		],
		[
			"🎬",
			"Clapper board",
			"clapper",
			"",
			{}
		],
		[
			"📺",
			"Television",
			"tv",
			"",
			{}
		],
		[
			"📷",
			"Camera",
			"",
			"",
			{}
		],
		[
			"📸",
			"Camera with flash",
			"camera flash",
			"",
			{}
		],
		[
			"📹",
			"Video camera",
			"",
			"",
			{}
		],
		[
			"📼",
			"Videocassette",
			"vhs",
			"",
			{}
		],
		[
			"🔍",
			"Magnifying glass tilted left",
			"mag",
			"",
			{}
		],
		[
			"🔎",
			"Magnifying glass tilted right",
			"mag right",
			"",
			{}
		],
		[
			"🕯️",
			"Candle",
			"",
			"",
			{}
		],
		[
			"💡",
			"Light bulb",
			"bulb",
			"",
			{}
		],
		[
			"🔦",
			"Flashlight",
			"",
			"",
			{}
		],
		[
			"🏮",
			"Red paper lantern",
			"izakaya lantern, lantern",
			"",
			{}
		],
		[
			"🪔",
			"Diya lamp",
			"",
			"",
			{}
		],
		[
			"📔",
			"Notebook with decorative cover",
			"",
			"",
			{}
		],
		[
			"📕",
			"Closed book",
			"",
			"",
			{}
		],
		[
			"📖",
			"Open book",
			"book",
			"",
			{}
		],
		[
			"📗",
			"Green book",
			"",
			"",
			{}
		],
		[
			"📘",
			"Blue book",
			"",
			"",
			{}
		],
		[
			"📙",
			"Orange book",
			"",
			"",
			{}
		],
		[
			"📚",
			"Books",
			"",
			"",
			{}
		],
		[
			"📓",
			"Notebook",
			"",
			"",
			{}
		],
		[
			"📒",
			"Ledger",
			"",
			"",
			{}
		],
		[
			"📃",
			"Page with curl",
			"",
			"",
			{}
		],
		[
			"📜",
			"Scroll",
			"",
			"",
			{}
		],
		[
			"📄",
			"Page facing up",
			"",
			"",
			{}
		],
		[
			"📰",
			"Newspaper",
			"",
			"",
			{}
		],
		[
			"🗞️",
			"Rolled-up newspaper",
			"newspaper roll",
			"",
			{}
		],
		[
			"📑",
			"Bookmark tabs",
			"",
			"",
			{}
		],
		[
			"🔖",
			"Bookmark",
			"",
			"",
			{}
		],
		[
			"🏷️",
			"Label",
			"",
			"",
			{}
		],
		[
			"💰",
			"Money bag",
			"moneybag",
			"",
			{}
		],
		[
			"🪙",
			"Coin",
			"",
			"",
			{}
		],
		[
			"💴",
			"Yen banknote",
			"yen",
			"",
			{}
		],
		[
			"💵",
			"Dollar banknote",
			"dollar",
			"",
			{}
		],
		[
			"💶",
			"Euro banknote",
			"euro",
			"",
			{}
		],
		[
			"💷",
			"Pound banknote",
			"pound",
			"",
			{}
		],
		[
			"💸",
			"Money with wings",
			"",
			"",
			{}
		],
		[
			"💳",
			"Credit card",
			"",
			"",
			{}
		],
		[
			"🧾",
			"Receipt",
			"",
			"",
			{}
		],
		[
			"💹",
			"Chart increasing with yen",
			"chart",
			"",
			{}
		],
		[
			"✉️",
			"Envelope",
			"",
			"",
			{}
		],
		[
			"📧",
			"E-mail",
			"email",
			"",
			{}
		],
		[
			"📨",
			"Incoming envelope",
			"",
			"",
			{}
		],
		[
			"📩",
			"Envelope with arrow",
			"",
			"",
			{}
		],
		[
			"📤",
			"Outbox tray",
			"",
			"",
			{}
		],
		[
			"📥",
			"Inbox tray",
			"",
			"",
			{}
		],
		[
			"📦",
			"Package",
			"",
			"",
			{}
		],
		[
			"📫",
			"Closed mailbox with raised flag",
			"mailbox",
			"",
			{}
		],
		[
			"📪",
			"Closed mailbox with lowered flag",
			"mailbox closed",
			"",
			{}
		],
		[
			"📬",
			"Open mailbox with raised flag",
			"mailbox with mail",
			"",
			{}
		],
		[
			"📭",
			"Open mailbox with lowered flag",
			"mailbox with no mail",
			"",
			{}
		],
		[
			"📮",
			"Postbox",
			"",
			"",
			{}
		],
		[
			"🗳️",
			"Ballot box with ballot",
			"ballot box",
			"",
			{}
		],
		[
			"✏️",
			"Pencil",
			"pencil2",
			"",
			{}
		],
		[
			"✒️",
			"Black nib",
			"",
			"",
			{}
		],
		[
			"🖋️",
			"Fountain pen",
			"",
			"",
			{}
		],
		[
			"🖊️",
			"Pen",
			"",
			"",
			{}
		],
		[
			"🖌️",
			"Paintbrush",
			"",
			"",
			{}
		],
		[
			"🖍️",
			"Crayon",
			"",
			"",
			{}
		],
		[
			"📝",
			"Memo",
			"",
			"",
			{}
		],
		[
			"💼",
			"Briefcase",
			"",
			"",
			{}
		],
		[
			"📁",
			"File folder",
			"",
			"",
			{}
		],
		[
			"📂",
			"Open file folder",
			"",
			"",
			{}
		],
		[
			"🗂️",
			"Card index dividers",
			"",
			"",
			{}
		],
		[
			"📅",
			"Calendar",
			"date",
			"",
			{}
		],
		[
			"📆",
			"Tear-off calendar",
			"",
			"",
			{}
		],
		[
			"🗒️",
			"Spiral notepad",
			"",
			"",
			{}
		],
		[
			"🗓️",
			"Spiral calendar",
			"",
			"",
			{}
		],
		[
			"📇",
			"Card index",
			"",
			"",
			{}
		],
		[
			"📈",
			"Chart increasing",
			"chart with upwards trend",
			"",
			{}
		],
		[
			"📉",
			"Chart decreasing",
			"chart with downwards trend",
			"",
			{}
		],
		[
			"📊",
			"Bar chart",
			"",
			"",
			{}
		],
		[
			"📋",
			"Clipboard",
			"",
			"",
			{}
		],
		[
			"📌",
			"Pushpin",
			"",
			"",
			{}
		],
		[
			"📍",
			"Round pushpin",
			"",
			"",
			{}
		],
		[
			"📎",
			"Paperclip",
			"",
			"",
			{}
		],
		[
			"🖇️",
			"Linked paperclips",
			"paperclips",
			"",
			{}
		],
		[
			"📏",
			"Straight ruler",
			"",
			"",
			{}
		],
		[
			"📐",
			"Triangular ruler",
			"",
			"",
			{}
		],
		[
			"✂️",
			"Scissors",
			"",
			"",
			{}
		],
		[
			"🗃️",
			"Card file box",
			"",
			"",
			{}
		],
		[
			"🗄️",
			"File cabinet",
			"",
			"",
			{}
		],
		[
			"🗑️",
			"Wastebasket",
			"",
			"",
			{}
		],
		[
			"🔒",
			"Locked",
			"lock",
			"",
			{}
		],
		[
			"🔓",
			"Unlocked",
			"unlock",
			"",
			{}
		],
		[
			"🔏",
			"Locked with pen",
			"lock with ink pen",
			"",
			{}
		],
		[
			"🔐",
			"Locked with key",
			"closed lock with key",
			"",
			{}
		],
		[
			"🔑",
			"Key",
			"",
			"",
			{}
		],
		[
			"🗝️",
			"Old key",
			"",
			"",
			{}
		],
		[
			"🔨",
			"Hammer",
			"",
			"",
			{}
		],
		[
			"🪓",
			"Axe",
			"",
			"",
			{}
		],
		[
			"⛏️",
			"Pick",
			"",
			"",
			{}
		],
		[
			"⚒️",
			"Hammer and pick",
			"",
			"",
			{}
		],
		[
			"🛠️",
			"Hammer and wrench",
			"",
			"",
			{}
		],
		[
			"🗡️",
			"Dagger",
			"",
			"",
			{}
		],
		[
			"⚔️",
			"Crossed swords",
			"",
			"",
			{}
		],
		[
			"🔫",
			"Water pistol",
			"gun",
			"",
			{}
		],
		[
			"🪃",
			"Boomerang",
			"",
			"",
			{}
		],
		[
			"🏹",
			"Bow and arrow",
			"",
			"",
			{}
		],
		[
			"🛡️",
			"Shield",
			"",
			"",
			{}
		],
		[
			"🪚",
			"Carpentry saw",
			"",
			"",
			{}
		],
		[
			"🔧",
			"Wrench",
			"",
			"",
			{}
		],
		[
			"🪛",
			"Screwdriver",
			"",
			"",
			{}
		],
		[
			"🔩",
			"Nut and bolt",
			"",
			"",
			{}
		],
		[
			"⚙️",
			"Gear",
			"",
			"",
			{}
		],
		[
			"🗜️",
			"Clamp",
			"",
			"",
			{}
		],
		[
			"⚖️",
			"Balance scale",
			"",
			"",
			{}
		],
		[
			"🦯",
			"White cane",
			"probing cane",
			"",
			{}
		],
		[
			"🔗",
			"Link",
			"",
			"",
			{}
		],
		[
			"⛓️",
			"Chains",
			"",
			"",
			{}
		],
		[
			"🪝",
			"Hook",
			"",
			"",
			{}
		],
		[
			"🧰",
			"Toolbox",
			"",
			"",
			{}
		],
		[
			"🧲",
			"Magnet",
			"",
			"",
			{}
		],
		[
			"🪜",
			"Ladder",
			"",
			"",
			{}
		],
		[
			"⚗️",
			"Alembic",
			"",
			"",
			{}
		],
		[
			"🧪",
			"Test tube",
			"",
			"",
			{}
		],
		[
			"🧫",
			"Petri dish",
			"",
			"",
			{}
		],
		[
			"🧬",
			"Dna",
			"",
			"",
			{}
		],
		[
			"🔬",
			"Microscope",
			"",
			"",
			{}
		],
		[
			"🔭",
			"Telescope",
			"",
			"",
			{}
		],
		[
			"📡",
			"Satellite antenna",
			"",
			"",
			{}
		],
		[
			"💉",
			"Syringe",
			"",
			"",
			{}
		],
		[
			"🩸",
			"Drop of blood",
			"",
			"",
			{}
		],
		[
			"💊",
			"Pill",
			"",
			"",
			{}
		],
		[
			"🩹",
			"Adhesive bandage",
			"",
			"",
			{}
		],
		[
			"🩺",
			"Stethoscope",
			"",
			"",
			{}
		],
		[
			"🚪",
			"Door",
			"",
			"",
			{}
		],
		[
			"🛗",
			"Elevator",
			"",
			"",
			{}
		],
		[
			"🪞",
			"Mirror",
			"",
			"",
			{}
		],
		[
			"🪟",
			"Window",
			"",
			"",
			{}
		],
		[
			"🛏️",
			"Bed",
			"",
			"",
			{}
		],
		[
			"🛋️",
			"Couch and lamp",
			"",
			"",
			{}
		],
		[
			"🪑",
			"Chair",
			"",
			"",
			{}
		],
		[
			"🚽",
			"Toilet",
			"",
			"",
			{}
		],
		[
			"🪠",
			"Plunger",
			"",
			"",
			{}
		],
		[
			"🚿",
			"Shower",
			"",
			"",
			{}
		],
		[
			"🛁",
			"Bathtub",
			"",
			"",
			{}
		],
		[
			"🪤",
			"Mouse trap",
			"",
			"",
			{}
		],
		[
			"🪒",
			"Razor",
			"",
			"",
			{}
		],
		[
			"🧴",
			"Lotion bottle",
			"",
			"",
			{}
		],
		[
			"🧷",
			"Safety pin",
			"",
			"",
			{}
		],
		[
			"🧹",
			"Broom",
			"",
			"",
			{}
		],
		[
			"🧺",
			"Basket",
			"",
			"",
			{}
		],
		[
			"🧻",
			"Roll of paper",
			"",
			"",
			{}
		],
		[
			"🪣",
			"Bucket",
			"",
			"",
			{}
		],
		[
			"🧼",
			"Soap",
			"",
			"",
			{}
		],
		[
			"🪥",
			"Toothbrush",
			"",
			"",
			{}
		],
		[
			"🧽",
			"Sponge",
			"",
			"",
			{}
		],
		[
			"🧯",
			"Fire extinguisher",
			"",
			"",
			{}
		],
		[
			"🛒",
			"Shopping cart",
			"",
			"",
			{}
		],
		[
			"🚬",
			"Cigarette",
			"smoking",
			"",
			{}
		],
		[
			"⚰️",
			"Coffin",
			"",
			"",
			{}
		],
		[
			"🪦",
			"Headstone",
			"",
			"",
			{}
		],
		[
			"⚱️",
			"Funeral urn",
			"",
			"",
			{}
		],
		[
			"🗿",
			"Moai",
			"moyai",
			"",
			{}
		],
		[
			"🪧",
			"Placard",
			"",
			"",
			{}
		]
	],
	symbols: [
		[
			"🏧",
			"ATM sign",
			"atm",
			"",
			{}
		],
		[
			"🚮",
			"Litter in bin sign",
			"put litter in its place",
			"",
			{}
		],
		[
			"🚰",
			"Potable water",
			"",
			"",
			{}
		],
		[
			"♿",
			"Wheelchair symbol",
			"wheelchair",
			"",
			{}
		],
		[
			"🚹",
			"Men's room",
			"mens",
			"",
			{}
		],
		[
			"🚺",
			"Women's room",
			"womens",
			"",
			{}
		],
		[
			"🚻",
			"Restroom",
			"",
			"",
			{}
		],
		[
			"🚼",
			"Baby symbol",
			"",
			"",
			{}
		],
		[
			"🚾",
			"Water closet",
			"wc",
			"",
			{}
		],
		[
			"🛂",
			"Passport control",
			"",
			"",
			{}
		],
		[
			"🛃",
			"Customs",
			"",
			"",
			{}
		],
		[
			"🛄",
			"Baggage claim",
			"",
			"",
			{}
		],
		[
			"🛅",
			"Left luggage",
			"",
			"",
			{}
		],
		[
			"⚠️",
			"Warning",
			"",
			"",
			{}
		],
		[
			"🚸",
			"Children crossing",
			"",
			"",
			{}
		],
		[
			"⛔",
			"No entry",
			"",
			"",
			{}
		],
		[
			"🚫",
			"Prohibited",
			"no entry sign",
			"",
			{}
		],
		[
			"🚳",
			"No bicycles",
			"",
			"",
			{}
		],
		[
			"🚭",
			"No smoking",
			"",
			"",
			{}
		],
		[
			"🚯",
			"No littering",
			"do not litter",
			"",
			{}
		],
		[
			"🚱",
			"Non-potable water",
			"",
			"",
			{}
		],
		[
			"🚷",
			"No pedestrians",
			"",
			"",
			{}
		],
		[
			"📵",
			"No mobile phones",
			"",
			"",
			{}
		],
		[
			"🔞",
			"No one under eighteen",
			"underage",
			"",
			{}
		],
		[
			"☢️",
			"Radioactive",
			"",
			"",
			{}
		],
		[
			"☣️",
			"Biohazard",
			"",
			"",
			{}
		],
		[
			"⬆️",
			"Up arrow",
			"arrow up",
			"",
			{}
		],
		[
			"↗️",
			"Up-right arrow",
			"arrow upper right",
			"",
			{}
		],
		[
			"➡️",
			"Right arrow",
			"arrow right",
			"",
			{}
		],
		[
			"↘️",
			"Down-right arrow",
			"arrow lower right",
			"",
			{}
		],
		[
			"⬇️",
			"Down arrow",
			"arrow down",
			"",
			{}
		],
		[
			"↙️",
			"Down-left arrow",
			"arrow lower left",
			"",
			{}
		],
		[
			"⬅️",
			"Left arrow",
			"arrow left",
			"",
			{}
		],
		[
			"↖️",
			"Up-left arrow",
			"arrow upper left",
			"",
			{}
		],
		[
			"↕️",
			"Up-down arrow",
			"arrow up down",
			"",
			{}
		],
		[
			"↔️",
			"Left-right arrow",
			"",
			"",
			{}
		],
		[
			"↩️",
			"Right arrow curving left",
			"leftwards arrow with hook",
			"",
			{}
		],
		[
			"↪️",
			"Left arrow curving right",
			"arrow right hook",
			"",
			{}
		],
		[
			"⤴️",
			"Right arrow curving up",
			"arrow heading up",
			"",
			{}
		],
		[
			"⤵️",
			"Right arrow curving down",
			"arrow heading down",
			"",
			{}
		],
		[
			"🔃",
			"Clockwise vertical arrows",
			"arrows clockwise",
			"",
			{}
		],
		[
			"🔄",
			"Counterclockwise arrows button",
			"arrows counterclockwise",
			"",
			{}
		],
		[
			"🔙",
			"BACK arrow",
			"back",
			"",
			{}
		],
		[
			"🔚",
			"END arrow",
			"end",
			"",
			{}
		],
		[
			"🔛",
			"ON! arrow",
			"on",
			"",
			{}
		],
		[
			"🔜",
			"SOON arrow",
			"soon",
			"",
			{}
		],
		[
			"🔝",
			"TOP arrow",
			"top",
			"",
			{}
		],
		[
			"🛐",
			"Place of worship",
			"",
			"",
			{}
		],
		[
			"⚛️",
			"Atom symbol",
			"",
			"",
			{}
		],
		[
			"🕉️",
			"Om",
			"",
			"",
			{}
		],
		[
			"✡️",
			"Star of David",
			"",
			"",
			{}
		],
		[
			"☸️",
			"Wheel of dharma",
			"",
			"",
			{}
		],
		[
			"☯️",
			"Yin yang",
			"",
			"",
			{}
		],
		[
			"✝️",
			"Latin cross",
			"",
			"",
			{}
		],
		[
			"☦️",
			"Orthodox cross",
			"",
			"",
			{}
		],
		[
			"☪️",
			"Star and crescent",
			"",
			"",
			{}
		],
		[
			"☮️",
			"Peace symbol",
			"",
			"",
			{}
		],
		[
			"🕎",
			"Menorah",
			"",
			"",
			{}
		],
		[
			"🔯",
			"Dotted six-pointed star",
			"six pointed star",
			"",
			{}
		],
		[
			"♈",
			"Aries",
			"",
			"",
			{}
		],
		[
			"♉",
			"Taurus",
			"",
			"",
			{}
		],
		[
			"♊",
			"Gemini",
			"",
			"",
			{}
		],
		[
			"♋",
			"Cancer",
			"",
			"",
			{}
		],
		[
			"♌",
			"Leo",
			"",
			"",
			{}
		],
		[
			"♍",
			"Virgo",
			"",
			"",
			{}
		],
		[
			"♎",
			"Libra",
			"",
			"",
			{}
		],
		[
			"♏",
			"Scorpio",
			"scorpius",
			"",
			{}
		],
		[
			"♐",
			"Sagittarius",
			"",
			"",
			{}
		],
		[
			"♑",
			"Capricorn",
			"",
			"",
			{}
		],
		[
			"♒",
			"Aquarius",
			"",
			"",
			{}
		],
		[
			"♓",
			"Pisces",
			"",
			"",
			{}
		],
		[
			"⛎",
			"Ophiuchus",
			"",
			"",
			{}
		],
		[
			"🔀",
			"Shuffle tracks button",
			"twisted rightwards arrows",
			"",
			{}
		],
		[
			"🔁",
			"Repeat button",
			"repeat",
			"",
			{}
		],
		[
			"🔂",
			"Repeat single button",
			"repeat one",
			"",
			{}
		],
		[
			"▶️",
			"Play button",
			"arrow forward",
			"",
			{}
		],
		[
			"⏩",
			"Fast-forward button",
			"fast forward",
			"",
			{}
		],
		[
			"⏭️",
			"Next track button",
			"",
			"",
			{}
		],
		[
			"⏯️",
			"Play or pause button",
			"",
			"",
			{}
		],
		[
			"◀️",
			"Reverse button",
			"arrow backward",
			"",
			{}
		],
		[
			"⏪",
			"Fast reverse button",
			"rewind",
			"",
			{}
		],
		[
			"⏮️",
			"Last track button",
			"previous track button",
			"",
			{}
		],
		[
			"🔼",
			"Upwards button",
			"arrow up small",
			"",
			{}
		],
		[
			"⏫",
			"Fast up button",
			"arrow double up",
			"",
			{}
		],
		[
			"🔽",
			"Downwards button",
			"arrow down small",
			"",
			{}
		],
		[
			"⏬",
			"Fast down button",
			"arrow double down",
			"",
			{}
		],
		[
			"⏸️",
			"Pause button",
			"",
			"",
			{}
		],
		[
			"⏹️",
			"Stop button",
			"",
			"",
			{}
		],
		[
			"⏺️",
			"Record button",
			"",
			"",
			{}
		],
		[
			"⏏️",
			"Eject button",
			"",
			"",
			{}
		],
		[
			"🎦",
			"Cinema",
			"",
			"",
			{}
		],
		[
			"🔅",
			"Dim button",
			"low brightness",
			"",
			{}
		],
		[
			"🔆",
			"Bright button",
			"high brightness",
			"",
			{}
		],
		[
			"📶",
			"Antenna bars",
			"signal strength",
			"",
			{}
		],
		[
			"📳",
			"Vibration mode",
			"",
			"",
			{}
		],
		[
			"📴",
			"Mobile phone off",
			"",
			"",
			{}
		],
		[
			"♀️",
			"Female sign",
			"",
			"",
			{}
		],
		[
			"♂️",
			"Male sign",
			"",
			"",
			{}
		],
		[
			"⚧️",
			"Transgender symbol",
			"",
			"",
			{}
		],
		[
			"✖️",
			"Multiply",
			"heavy multiplication x",
			"",
			{}
		],
		[
			"➕",
			"Plus",
			"heavy plus sign",
			"",
			{}
		],
		[
			"➖",
			"Minus",
			"heavy minus sign",
			"",
			{}
		],
		[
			"➗",
			"Divide",
			"heavy division sign",
			"",
			{}
		],
		[
			"♾️",
			"Infinity",
			"",
			"",
			{}
		],
		[
			"‼️",
			"Double exclamation mark",
			"bangbang",
			"",
			{}
		],
		[
			"⁉️",
			"Exclamation question mark",
			"interrobang",
			"",
			{}
		],
		[
			"❓",
			"Red question mark",
			"question",
			"",
			{}
		],
		[
			"❔",
			"White question mark",
			"grey question",
			"",
			{}
		],
		[
			"❕",
			"White exclamation mark",
			"grey exclamation",
			"",
			{}
		],
		[
			"❗",
			"Red exclamation mark",
			"exclamation, heavy exclamation mark",
			"",
			{}
		],
		[
			"〰️",
			"Wavy dash",
			"",
			"",
			{}
		],
		[
			"💱",
			"Currency exchange",
			"",
			"",
			{}
		],
		[
			"💲",
			"Heavy dollar sign",
			"",
			"",
			{}
		],
		[
			"⚕️",
			"Medical symbol",
			"",
			"",
			{}
		],
		[
			"♻️",
			"Recycling symbol",
			"recycle",
			"",
			{}
		],
		[
			"⚜️",
			"Fleur-de-lis",
			"",
			"",
			{}
		],
		[
			"🔱",
			"Trident emblem",
			"trident",
			"",
			{}
		],
		[
			"📛",
			"Name badge",
			"",
			"",
			{}
		],
		[
			"🔰",
			"Japanese symbol for beginner",
			"beginner",
			"",
			{}
		],
		[
			"⭕",
			"Hollow red circle",
			"o",
			"",
			{}
		],
		[
			"✅",
			"Check mark button",
			"white check mark",
			"",
			{}
		],
		[
			"☑️",
			"Check box with check",
			"ballot box with check",
			"",
			{}
		],
		[
			"✔️",
			"Check mark",
			"heavy check mark",
			"",
			{}
		],
		[
			"❌",
			"Cross mark",
			"x",
			"",
			{}
		],
		[
			"❎",
			"Cross mark button",
			"negative squared cross mark",
			"",
			{}
		],
		[
			"➰",
			"Curly loop",
			"",
			"",
			{}
		],
		[
			"➿",
			"Double curly loop",
			"loop",
			"",
			{}
		],
		[
			"〽️",
			"Part alternation mark",
			"",
			"",
			{}
		],
		[
			"✳️",
			"Eight-spoked asterisk",
			"",
			"",
			{}
		],
		[
			"✴️",
			"Eight-pointed star",
			"eight pointed black star",
			"",
			{}
		],
		[
			"❇️",
			"Sparkle",
			"",
			"",
			{}
		],
		[
			"©️",
			"Copyright",
			"",
			"",
			{}
		],
		[
			"®️",
			"Registered",
			"",
			"",
			{}
		],
		[
			"™️",
			"Trade mark",
			"tm",
			"",
			{}
		],
		[
			"#️⃣",
			"Keycap: \\#",
			"hash",
			"",
			{}
		],
		[
			"*️⃣",
			"Keycap: *",
			"asterisk",
			"",
			{}
		],
		[
			"0️⃣",
			"Keycap: 0",
			"zero",
			"",
			{}
		],
		[
			"1️⃣",
			"Keycap: 1",
			"one",
			"",
			{}
		],
		[
			"2️⃣",
			"Keycap: 2",
			"two",
			"",
			{}
		],
		[
			"3️⃣",
			"Keycap: 3",
			"three",
			"",
			{}
		],
		[
			"4️⃣",
			"Keycap: 4",
			"four",
			"",
			{}
		],
		[
			"5️⃣",
			"Keycap: 5",
			"five",
			"",
			{}
		],
		[
			"6️⃣",
			"Keycap: 6",
			"six",
			"",
			{}
		],
		[
			"7️⃣",
			"Keycap: 7",
			"seven",
			"",
			{}
		],
		[
			"8️⃣",
			"Keycap: 8",
			"eight",
			"",
			{}
		],
		[
			"9️⃣",
			"Keycap: 9",
			"nine",
			"",
			{}
		],
		[
			"🔟",
			"Keycap: 10",
			"keycap ten",
			"",
			{}
		],
		[
			"🔠",
			"Input latin uppercase",
			"capital abcd",
			"",
			{}
		],
		[
			"🔡",
			"Input latin lowercase",
			"abcd",
			"",
			{}
		],
		[
			"🔢",
			"Input numbers",
			"1234",
			"",
			{}
		],
		[
			"🔣",
			"Input symbols",
			"symbols",
			"",
			{}
		],
		[
			"🔤",
			"Input latin letters",
			"abc",
			"",
			{}
		],
		[
			"🅰️",
			"A button (blood type)",
			"a",
			"",
			{}
		],
		[
			"🆎",
			"AB button (blood type)",
			"ab",
			"",
			{}
		],
		[
			"🅱️",
			"B button (blood type)",
			"b",
			"",
			{}
		],
		[
			"🆑",
			"CL button",
			"cl",
			"",
			{}
		],
		[
			"🆒",
			"COOL button",
			"cool",
			"",
			{}
		],
		[
			"🆓",
			"FREE button",
			"free",
			"",
			{}
		],
		[
			"ℹ️",
			"Information",
			"information source",
			"",
			{}
		],
		[
			"🆔",
			"ID button",
			"id",
			"",
			{}
		],
		[
			"Ⓜ️",
			"Circled M",
			"m",
			"",
			{}
		],
		[
			"🆕",
			"NEW button",
			"new",
			"",
			{}
		],
		[
			"🆖",
			"NG button",
			"ng",
			"",
			{}
		],
		[
			"🅾️",
			"O button (blood type)",
			"o2",
			"",
			{}
		],
		[
			"🆗",
			"OK button",
			"ok",
			"",
			{}
		],
		[
			"🅿️",
			"P button",
			"parking",
			"",
			{}
		],
		[
			"🆘",
			"SOS button",
			"sos",
			"",
			{}
		],
		[
			"🆙",
			"UP! button",
			"up",
			"",
			{}
		],
		[
			"🆚",
			"VS button",
			"vs",
			"",
			{}
		],
		[
			"🈁",
			"Japanese ``here'' button",
			"koko",
			"",
			{}
		],
		[
			"🈂️",
			"Japanese ``service charge'' button",
			"sa",
			"",
			{}
		],
		[
			"🈷️",
			"Japanese ``monthly amount'' button",
			"u6708",
			"",
			{}
		],
		[
			"🈶",
			"Japanese ``not free of charge'' button",
			"u6709",
			"",
			{}
		],
		[
			"🈯",
			"Japanese ``reserved'' button",
			"u6307",
			"",
			{}
		],
		[
			"🉐",
			"Japanese ``bargain'' button",
			"ideograph advantage",
			"",
			{}
		],
		[
			"🈹",
			"Japanese ``discount'' button",
			"u5272",
			"",
			{}
		],
		[
			"🈚",
			"Japanese ``free of charge'' button",
			"u7121",
			"",
			{}
		],
		[
			"🈲",
			"Japanese ``prohibited'' button",
			"u7981",
			"",
			{}
		],
		[
			"🉑",
			"Japanese ``acceptable'' button",
			"accept",
			"",
			{}
		],
		[
			"🈸",
			"Japanese ``application'' button",
			"u7533",
			"",
			{}
		],
		[
			"🈴",
			"Japanese ``passing grade'' button",
			"u5408",
			"",
			{}
		],
		[
			"🈳",
			"Japanese ``vacancy'' button",
			"u7a7a",
			"",
			{}
		],
		[
			"㊗️",
			"Japanese ``congratulations'' button",
			"congratulations",
			"",
			{}
		],
		[
			"㊙️",
			"Japanese ``secret'' button",
			"secret",
			"",
			{}
		],
		[
			"🈺",
			"Japanese ``open for business'' button",
			"u55b6",
			"",
			{}
		],
		[
			"🈵",
			"Japanese ``no vacancy'' button",
			"u6e80",
			"",
			{}
		],
		[
			"🔴",
			"Red circle",
			"",
			"",
			{}
		],
		[
			"🟠",
			"Orange circle",
			"",
			"",
			{}
		],
		[
			"🟡",
			"Yellow circle",
			"",
			"",
			{}
		],
		[
			"🟢",
			"Green circle",
			"",
			"",
			{}
		],
		[
			"🔵",
			"Blue circle",
			"large blue circle",
			"",
			{}
		],
		[
			"🟣",
			"Purple circle",
			"",
			"",
			{}
		],
		[
			"🟤",
			"Brown circle",
			"",
			"",
			{}
		],
		[
			"⚫",
			"Black circle",
			"",
			"",
			{}
		],
		[
			"⚪",
			"White circle",
			"",
			"",
			{}
		],
		[
			"🟥",
			"Red square",
			"",
			"",
			{}
		],
		[
			"🟧",
			"Orange square",
			"",
			"",
			{}
		],
		[
			"🟨",
			"Yellow square",
			"",
			"",
			{}
		],
		[
			"🟩",
			"Green square",
			"",
			"",
			{}
		],
		[
			"🟦",
			"Blue square",
			"",
			"",
			{}
		],
		[
			"🟪",
			"Purple square",
			"",
			"",
			{}
		],
		[
			"🟫",
			"Brown square",
			"",
			"",
			{}
		],
		[
			"⬛",
			"Black large square",
			"",
			"",
			{}
		],
		[
			"⬜",
			"White large square",
			"",
			"",
			{}
		],
		[
			"◼️",
			"Black medium square",
			"",
			"",
			{}
		],
		[
			"◻️",
			"White medium square",
			"",
			"",
			{}
		],
		[
			"◾",
			"Black medium-small square",
			"",
			"",
			{}
		],
		[
			"◽",
			"White medium-small square",
			"",
			"",
			{}
		],
		[
			"▪️",
			"Black small square",
			"",
			"",
			{}
		],
		[
			"▫️",
			"White small square",
			"",
			"",
			{}
		],
		[
			"🔶",
			"Large orange diamond",
			"",
			"",
			{}
		],
		[
			"🔷",
			"Large blue diamond",
			"",
			"",
			{}
		],
		[
			"🔸",
			"Small orange diamond",
			"",
			"",
			{}
		],
		[
			"🔹",
			"Small blue diamond",
			"",
			"",
			{}
		],
		[
			"🔺",
			"Red triangle pointed up",
			"small red triangle",
			"",
			{}
		],
		[
			"🔻",
			"Red triangle pointed down",
			"small red triangle down",
			"",
			{}
		],
		[
			"💠",
			"Diamond with a dot",
			"diamond shape with a dot inside",
			"",
			{}
		],
		[
			"🔘",
			"Radio button",
			"",
			"",
			{}
		],
		[
			"🔳",
			"White square button",
			"",
			"",
			{}
		],
		[
			"🔲",
			"Black square button",
			"",
			"",
			{}
		]
	],
	flags: [
		[
			"🏁",
			"Chequered flag",
			"checkered flag",
			"",
			{}
		],
		[
			"🇨🇳",
			"Flag: China",
			"cn, CN",
			"",
			{}
		],
		[
			"🎌",
			"Crossed flags",
			"",
			"",
			{}
		],
		[
			"🇩🇪",
			"Flag: Germany",
			"de, DE",
			"",
			{}
		],
		[
			"🇪🇸",
			"Flag: Spain",
			"es, ES",
			"",
			{}
		],
		[
			"🇦🇨",
			"Flag: Ascension Island",
			"ascension island, AC",
			"",
			{}
		],
		[
			"🇦🇩",
			"Flag: Andorra",
			"andorra, AD",
			"",
			{}
		],
		[
			"🇦🇪",
			"Flag: United Arab Emirates",
			"united arab emirates, AE",
			"",
			{}
		],
		[
			"🇦🇫",
			"Flag: Afghanistan",
			"afghanistan, AF",
			"",
			{}
		],
		[
			"🇦🇬",
			"Flag: Antigua & Barbuda",
			"antigua barbuda, AG",
			"",
			{}
		],
		[
			"🇦🇮",
			"Flag: Anguilla",
			"anguilla, AI",
			"",
			{}
		],
		[
			"🇦🇱",
			"Flag: Albania",
			"albania, AL",
			"",
			{}
		],
		[
			"🇦🇲",
			"Flag: Armenia",
			"armenia, AM",
			"",
			{}
		],
		[
			"🇦🇴",
			"Flag: Angola",
			"angola, AO",
			"",
			{}
		],
		[
			"🇦🇶",
			"Flag: Antarctica",
			"antarctica, AQ",
			"",
			{}
		],
		[
			"🇦🇷",
			"Flag: Argentina",
			"argentina, AR",
			"",
			{}
		],
		[
			"🇦🇸",
			"Flag: American Samoa",
			"american samoa, AS",
			"",
			{}
		],
		[
			"🇦🇹",
			"Flag: Austria",
			"austria, AT",
			"",
			{}
		],
		[
			"🇦🇺",
			"Flag: Australia",
			"australia, AU",
			"",
			{}
		],
		[
			"🇦🇼",
			"Flag: Aruba",
			"aruba, AW",
			"",
			{}
		],
		[
			"🇦🇽",
			"Flag: Åland Islands",
			"aland islands, AX",
			"",
			{}
		],
		[
			"🇦🇿",
			"Flag: Azerbaijan",
			"azerbaijan, AZ",
			"",
			{}
		],
		[
			"🇧🇦",
			"Flag: Bosnia & Herzegovina",
			"bosnia herzegovina, BA",
			"",
			{}
		],
		[
			"🇧🇧",
			"Flag: Barbados",
			"barbados, BB",
			"",
			{}
		],
		[
			"🇧🇩",
			"Flag: Bangladesh",
			"bangladesh, BD",
			"",
			{}
		],
		[
			"🇧🇪",
			"Flag: Belgium",
			"belgium, BE",
			"",
			{}
		],
		[
			"🇧🇫",
			"Flag: Burkina Faso",
			"burkina faso, BF",
			"",
			{}
		],
		[
			"🇧🇬",
			"Flag: Bulgaria",
			"bulgaria, BG",
			"",
			{}
		],
		[
			"🇧🇭",
			"Flag: Bahrain",
			"bahrain, BH",
			"",
			{}
		],
		[
			"🇧🇮",
			"Flag: Burundi",
			"burundi, BI",
			"",
			{}
		],
		[
			"🇧🇯",
			"Flag: Benin",
			"benin, BJ",
			"",
			{}
		],
		[
			"🇧🇱",
			"Flag: St. Barthélemy",
			"st barthelemy, BL",
			"",
			{}
		],
		[
			"🇧🇲",
			"Flag: Bermuda",
			"bermuda, BM",
			"",
			{}
		],
		[
			"🇧🇳",
			"Flag: Brunei",
			"brunei, BN",
			"",
			{}
		],
		[
			"🇧🇴",
			"Flag: Bolivia",
			"bolivia, BO",
			"",
			{}
		],
		[
			"🇧🇶",
			"Flag: Caribbean Netherlands",
			"caribbean netherlands, BQ",
			"",
			{}
		],
		[
			"🇧🇷",
			"Flag: Brazil",
			"brazil, BR",
			"",
			{}
		],
		[
			"🇧🇸",
			"Flag: Bahamas",
			"bahamas, BS",
			"",
			{}
		],
		[
			"🇧🇹",
			"Flag: Bhutan",
			"bhutan, BT",
			"",
			{}
		],
		[
			"🇧🇻",
			"Flag: Bouvet Island",
			"bouvet island, BV",
			"",
			{}
		],
		[
			"🇧🇼",
			"Flag: Botswana",
			"botswana, BW",
			"",
			{}
		],
		[
			"🇧🇾",
			"Flag: Belarus",
			"belarus, BY",
			"",
			{}
		],
		[
			"🇧🇿",
			"Flag: Belize",
			"belize, BZ",
			"",
			{}
		],
		[
			"🇨🇦",
			"Flag: Canada",
			"canada, CA",
			"",
			{}
		],
		[
			"🇨🇨",
			"Flag: Cocos (Keeling) Islands",
			"cocos islands, CC",
			"",
			{}
		],
		[
			"🇨🇩",
			"Flag: Congo - Kinshasa",
			"congo kinshasa, CD",
			"",
			{}
		],
		[
			"🇨🇫",
			"Flag: Central African Republic",
			"central african republic, CF",
			"",
			{}
		],
		[
			"🇨🇬",
			"Flag: Congo - Brazzaville",
			"congo brazzaville, CG",
			"",
			{}
		],
		[
			"🇨🇭",
			"Flag: Switzerland",
			"switzerland, CH",
			"",
			{}
		],
		[
			"🇨🇮",
			"Flag: Côte d'Ivoire",
			"cote divoire, CI",
			"",
			{}
		],
		[
			"🇨🇰",
			"Flag: Cook Islands",
			"cook islands, CK",
			"",
			{}
		],
		[
			"🇨🇱",
			"Flag: Chile",
			"chile, CL",
			"",
			{}
		],
		[
			"🇨🇲",
			"Flag: Cameroon",
			"cameroon, CM",
			"",
			{}
		],
		[
			"🇨🇴",
			"Flag: Colombia",
			"colombia, CO",
			"",
			{}
		],
		[
			"🇨🇵",
			"Flag: Clipperton Island",
			"clipperton island, CP",
			"",
			{}
		],
		[
			"🇨🇷",
			"Flag: Costa Rica",
			"costa rica, CR",
			"",
			{}
		],
		[
			"🇨🇺",
			"Flag: Cuba",
			"cuba, CU",
			"",
			{}
		],
		[
			"🇨🇻",
			"Flag: Cape Verde",
			"cape verde, CV",
			"",
			{}
		],
		[
			"🇨🇼",
			"Flag: Curaçao",
			"curacao, CW",
			"",
			{}
		],
		[
			"🇨🇽",
			"Flag: Christmas Island",
			"christmas island, CX",
			"",
			{}
		],
		[
			"🇨🇾",
			"Flag: Cyprus",
			"cyprus, CY",
			"",
			{}
		],
		[
			"🇨🇿",
			"Flag: Czechia",
			"czech republic, CZ",
			"",
			{}
		],
		[
			"🇩🇬",
			"Flag: Diego Garcia",
			"diego garcia, DG",
			"",
			{}
		],
		[
			"🇩🇯",
			"Flag: Djibouti",
			"djibouti, DJ",
			"",
			{}
		],
		[
			"🇩🇰",
			"Flag: Denmark",
			"denmark, DK",
			"",
			{}
		],
		[
			"🇩🇲",
			"Flag: Dominica",
			"dominica, DM",
			"",
			{}
		],
		[
			"🇩🇴",
			"Flag: Dominican Republic",
			"dominican republic, DO",
			"",
			{}
		],
		[
			"🇩🇿",
			"Flag: Algeria",
			"algeria, DZ",
			"",
			{}
		],
		[
			"🇪🇦",
			"Flag: Ceuta & Melilla",
			"ceuta melilla, EA",
			"",
			{}
		],
		[
			"🇪🇨",
			"Flag: Ecuador",
			"ecuador, EC",
			"",
			{}
		],
		[
			"🇪🇪",
			"Flag: Estonia",
			"estonia, EE",
			"",
			{}
		],
		[
			"🇪🇬",
			"Flag: Egypt",
			"egypt, EG",
			"",
			{}
		],
		[
			"🇪🇭",
			"Flag: Western Sahara",
			"western sahara, EH",
			"",
			{}
		],
		[
			"🏴󠁧󠁢󠁥󠁮󠁧󠁿",
			"Flag: England",
			"england",
			"",
			{}
		],
		[
			"🇪🇷",
			"Flag: Eritrea",
			"eritrea, ER",
			"",
			{}
		],
		[
			"🇪🇹",
			"Flag: Ethiopia",
			"ethiopia, ET",
			"",
			{}
		],
		[
			"🇪🇺",
			"Flag: European Union",
			"eu, european union, EU",
			"",
			{}
		],
		[
			"🇫🇮",
			"Flag: Finland",
			"finland, FI",
			"",
			{}
		],
		[
			"🇫🇯",
			"Flag: Fiji",
			"fiji, FJ",
			"",
			{}
		],
		[
			"🇫🇰",
			"Flag: Falkland Islands",
			"falkland islands, FK",
			"",
			{}
		],
		[
			"🇫🇲",
			"Flag: Micronesia",
			"micronesia, FM",
			"",
			{}
		],
		[
			"🇫🇴",
			"Flag: Faroe Islands",
			"faroe islands, FO",
			"",
			{}
		],
		[
			"🇬🇦",
			"Flag: Gabon",
			"gabon, GA",
			"",
			{}
		],
		[
			"🇬🇩",
			"Flag: Grenada",
			"grenada, GD",
			"",
			{}
		],
		[
			"🇬🇪",
			"Flag: Georgia",
			"georgia, GE",
			"",
			{}
		],
		[
			"🇬🇫",
			"Flag: French Guiana",
			"french guiana, GF",
			"",
			{}
		],
		[
			"🇬🇬",
			"Flag: Guernsey",
			"guernsey, GG",
			"",
			{}
		],
		[
			"🇬🇭",
			"Flag: Ghana",
			"ghana, GH",
			"",
			{}
		],
		[
			"🇬🇮",
			"Flag: Gibraltar",
			"gibraltar, GI",
			"",
			{}
		],
		[
			"🇬🇱",
			"Flag: Greenland",
			"greenland, GL",
			"",
			{}
		],
		[
			"🇬🇲",
			"Flag: Gambia",
			"gambia, GM",
			"",
			{}
		],
		[
			"🇬🇳",
			"Flag: Guinea",
			"guinea, GN",
			"",
			{}
		],
		[
			"🇬🇵",
			"Flag: Guadeloupe",
			"guadeloupe, GP",
			"",
			{}
		],
		[
			"🇬🇶",
			"Flag: Equatorial Guinea",
			"equatorial guinea, GQ",
			"",
			{}
		],
		[
			"🇬🇷",
			"Flag: Greece",
			"greece, GR",
			"",
			{}
		],
		[
			"🇬🇸",
			"Flag: South Georgia & South Sandwich Islands",
			"south georgia south sandwich islands, GS",
			"",
			{}
		],
		[
			"🇬🇹",
			"Flag: Guatemala",
			"guatemala, GT",
			"",
			{}
		],
		[
			"🇬🇺",
			"Flag: Guam",
			"guam, GU",
			"",
			{}
		],
		[
			"🇬🇼",
			"Flag: Guinea-Bissau",
			"guinea bissau, GW",
			"",
			{}
		],
		[
			"🇬🇾",
			"Flag: Guyana",
			"guyana, GY",
			"",
			{}
		],
		[
			"🇭🇰",
			"Flag: Hong Kong SAR China",
			"hong kong, HK",
			"",
			{}
		],
		[
			"🇭🇲",
			"Flag: Heard & McDonald Islands",
			"heard mcdonald islands, HM",
			"",
			{}
		],
		[
			"🇭🇳",
			"Flag: Honduras",
			"honduras, HN",
			"",
			{}
		],
		[
			"🇭🇷",
			"Flag: Croatia",
			"croatia, HR",
			"",
			{}
		],
		[
			"🇭🇹",
			"Flag: Haiti",
			"haiti, HT",
			"",
			{}
		],
		[
			"🇭🇺",
			"Flag: Hungary",
			"hungary, HU",
			"",
			{}
		],
		[
			"🇮🇨",
			"Flag: Canary Islands",
			"canary islands, IC",
			"",
			{}
		],
		[
			"🇮🇩",
			"Flag: Indonesia",
			"indonesia, ID",
			"",
			{}
		],
		[
			"🇮🇪",
			"Flag: Ireland",
			"ireland, IE",
			"",
			{}
		],
		[
			"🇮🇱",
			"Flag: Israel",
			"israel, IL",
			"",
			{}
		],
		[
			"🇮🇲",
			"Flag: Isle of Man",
			"isle of man, IM",
			"",
			{}
		],
		[
			"🇮🇳",
			"Flag: India",
			"india, IN",
			"",
			{}
		],
		[
			"🇮🇴",
			"Flag: British Indian Ocean Territory",
			"british indian ocean territory, IO",
			"",
			{}
		],
		[
			"🇮🇶",
			"Flag: Iraq",
			"iraq, IQ",
			"",
			{}
		],
		[
			"🇮🇷",
			"Flag: Iran",
			"iran, IR",
			"",
			{}
		],
		[
			"🇮🇸",
			"Flag: Iceland",
			"iceland, IS",
			"",
			{}
		],
		[
			"🇯🇪",
			"Flag: Jersey",
			"jersey, JE",
			"",
			{}
		],
		[
			"🇯🇲",
			"Flag: Jamaica",
			"jamaica, JM",
			"",
			{}
		],
		[
			"🇯🇴",
			"Flag: Jordan",
			"jordan, JO",
			"",
			{}
		],
		[
			"🇰🇪",
			"Flag: Kenya",
			"kenya, KE",
			"",
			{}
		],
		[
			"🇰🇬",
			"Flag: Kyrgyzstan",
			"kyrgyzstan, KG",
			"",
			{}
		],
		[
			"🇰🇭",
			"Flag: Cambodia",
			"cambodia, KH",
			"",
			{}
		],
		[
			"🇰🇮",
			"Flag: Kiribati",
			"kiribati, KI",
			"",
			{}
		],
		[
			"🇰🇲",
			"Flag: Comoros",
			"comoros, KM",
			"",
			{}
		],
		[
			"🇰🇳",
			"Flag: St. Kitts & Nevis",
			"st kitts nevis, KN",
			"",
			{}
		],
		[
			"🇰🇵",
			"Flag: North Korea",
			"north korea, KP",
			"",
			{}
		],
		[
			"🇰🇼",
			"Flag: Kuwait",
			"kuwait, KW",
			"",
			{}
		],
		[
			"🇰🇾",
			"Flag: Cayman Islands",
			"cayman islands, KY",
			"",
			{}
		],
		[
			"🇰🇿",
			"Flag: Kazakhstan",
			"kazakhstan, KZ",
			"",
			{}
		],
		[
			"🇱🇦",
			"Flag: Laos",
			"laos, LA",
			"",
			{}
		],
		[
			"🇱🇧",
			"Flag: Lebanon",
			"lebanon, LB",
			"",
			{}
		],
		[
			"🇱🇨",
			"Flag: St. Lucia",
			"st lucia, LC",
			"",
			{}
		],
		[
			"🇱🇮",
			"Flag: Liechtenstein",
			"liechtenstein, LI",
			"",
			{}
		],
		[
			"🇱🇰",
			"Flag: Sri Lanka",
			"sri lanka, LK",
			"",
			{}
		],
		[
			"🇱🇷",
			"Flag: Liberia",
			"liberia, LR",
			"",
			{}
		],
		[
			"🇱🇸",
			"Flag: Lesotho",
			"lesotho, LS",
			"",
			{}
		],
		[
			"🇱🇹",
			"Flag: Lithuania",
			"lithuania, LT",
			"",
			{}
		],
		[
			"🇱🇺",
			"Flag: Luxembourg",
			"luxembourg, LU",
			"",
			{}
		],
		[
			"🇱🇻",
			"Flag: Latvia",
			"latvia, LV",
			"",
			{}
		],
		[
			"🇱🇾",
			"Flag: Libya",
			"libya, LY",
			"",
			{}
		],
		[
			"🇲🇦",
			"Flag: Morocco",
			"morocco, MA",
			"",
			{}
		],
		[
			"🇲🇨",
			"Flag: Monaco",
			"monaco, MC",
			"",
			{}
		],
		[
			"🇲🇩",
			"Flag: Moldova",
			"moldova, MD",
			"",
			{}
		],
		[
			"🇲🇪",
			"Flag: Montenegro",
			"montenegro, ME",
			"",
			{}
		],
		[
			"🇲🇫",
			"Flag: St. Martin",
			"st martin, MF",
			"",
			{}
		],
		[
			"🇲🇬",
			"Flag: Madagascar",
			"madagascar, MG",
			"",
			{}
		],
		[
			"🇲🇭",
			"Flag: Marshall Islands",
			"marshall islands, MH",
			"",
			{}
		],
		[
			"🇲🇰",
			"Flag: North Macedonia",
			"macedonia, MK",
			"",
			{}
		],
		[
			"🇲🇱",
			"Flag: Mali",
			"mali, ML",
			"",
			{}
		],
		[
			"🇲🇲",
			"Flag: Myanmar (Burma)",
			"myanmar, MM",
			"",
			{}
		],
		[
			"🇲🇳",
			"Flag: Mongolia",
			"mongolia, MN",
			"",
			{}
		],
		[
			"🇲🇴",
			"Flag: Macao SAR China",
			"macau, MO",
			"",
			{}
		],
		[
			"🇲🇵",
			"Flag: Northern Mariana Islands",
			"northern mariana islands, MP",
			"",
			{}
		],
		[
			"🇲🇶",
			"Flag: Martinique",
			"martinique, MQ",
			"",
			{}
		],
		[
			"🇲🇷",
			"Flag: Mauritania",
			"mauritania, MR",
			"",
			{}
		],
		[
			"🇲🇸",
			"Flag: Montserrat",
			"montserrat, MS",
			"",
			{}
		],
		[
			"🇲🇹",
			"Flag: Malta",
			"malta, MT",
			"",
			{}
		],
		[
			"🇲🇺",
			"Flag: Mauritius",
			"mauritius, MU",
			"",
			{}
		],
		[
			"🇲🇻",
			"Flag: Maldives",
			"maldives, MV",
			"",
			{}
		],
		[
			"🇲🇼",
			"Flag: Malawi",
			"malawi, MW",
			"",
			{}
		],
		[
			"🇲🇽",
			"Flag: Mexico",
			"mexico, MX",
			"",
			{}
		],
		[
			"🇲🇾",
			"Flag: Malaysia",
			"malaysia, MY",
			"",
			{}
		],
		[
			"🇲🇿",
			"Flag: Mozambique",
			"mozambique, MZ",
			"",
			{}
		],
		[
			"🇳🇦",
			"Flag: Namibia",
			"namibia, NA",
			"",
			{}
		],
		[
			"🇳🇨",
			"Flag: New Caledonia",
			"new caledonia, NC",
			"",
			{}
		],
		[
			"🇳🇪",
			"Flag: Niger",
			"niger, NE",
			"",
			{}
		],
		[
			"🇳🇫",
			"Flag: Norfolk Island",
			"norfolk island, NF",
			"",
			{}
		],
		[
			"🇳🇬",
			"Flag: Nigeria",
			"nigeria, NG",
			"",
			{}
		],
		[
			"🇳🇮",
			"Flag: Nicaragua",
			"nicaragua, NI",
			"",
			{}
		],
		[
			"🇳🇱",
			"Flag: Netherlands",
			"netherlands, NL",
			"",
			{}
		],
		[
			"🇳🇴",
			"Flag: Norway",
			"norway, NO",
			"",
			{}
		],
		[
			"🇳🇵",
			"Flag: Nepal",
			"nepal, NP",
			"",
			{}
		],
		[
			"🇳🇷",
			"Flag: Nauru",
			"nauru, NR",
			"",
			{}
		],
		[
			"🇳🇺",
			"Flag: Niue",
			"niue, NU",
			"",
			{}
		],
		[
			"🇳🇿",
			"Flag: New Zealand",
			"new zealand, NZ",
			"",
			{}
		],
		[
			"🇴🇲",
			"Flag: Oman",
			"oman, OM",
			"",
			{}
		],
		[
			"🇵🇦",
			"Flag: Panama",
			"panama, PA",
			"",
			{}
		],
		[
			"🇵🇪",
			"Flag: Peru",
			"peru, PE",
			"",
			{}
		],
		[
			"🇵🇫",
			"Flag: French Polynesia",
			"french polynesia, PF",
			"",
			{}
		],
		[
			"🇵🇬",
			"Flag: Papua New Guinea",
			"papua new guinea, PG",
			"",
			{}
		],
		[
			"🇵🇭",
			"Flag: Philippines",
			"philippines, PH",
			"",
			{}
		],
		[
			"🇵🇰",
			"Flag: Pakistan",
			"pakistan, PK",
			"",
			{}
		],
		[
			"🇵🇱",
			"Flag: Poland",
			"poland, PL",
			"",
			{}
		],
		[
			"🇵🇲",
			"Flag: St. Pierre & Miquelon",
			"st pierre miquelon, PM",
			"",
			{}
		],
		[
			"🇵🇳",
			"Flag: Pitcairn Islands",
			"pitcairn islands, PN",
			"",
			{}
		],
		[
			"🇵🇷",
			"Flag: Puerto Rico",
			"puerto rico, PR",
			"",
			{}
		],
		[
			"🇵🇸",
			"Flag: Palestinian Territories",
			"palestinian territories, PS",
			"",
			{}
		],
		[
			"🇵🇹",
			"Flag: Portugal",
			"portugal, PT",
			"",
			{}
		],
		[
			"🇵🇼",
			"Flag: Palau",
			"palau, PW",
			"",
			{}
		],
		[
			"🇵🇾",
			"Flag: Paraguay",
			"paraguay, PY",
			"",
			{}
		],
		[
			"🇶🇦",
			"Flag: Qatar",
			"qatar, QA",
			"",
			{}
		],
		[
			"🇷🇪",
			"Flag: Réunion",
			"reunion, RE",
			"",
			{}
		],
		[
			"🇷🇴",
			"Flag: Romania",
			"romania, RO",
			"",
			{}
		],
		[
			"🇷🇸",
			"Flag: Serbia",
			"serbia, RS",
			"",
			{}
		],
		[
			"🇷🇼",
			"Flag: Rwanda",
			"rwanda, RW",
			"",
			{}
		],
		[
			"🇸🇦",
			"Flag: Saudi Arabia",
			"saudi arabia, SA",
			"",
			{}
		],
		[
			"🇸🇧",
			"Flag: Solomon Islands",
			"solomon islands, SB",
			"",
			{}
		],
		[
			"🇸🇨",
			"Flag: Seychelles",
			"seychelles, SC",
			"",
			{}
		],
		[
			"🏴󠁧󠁢󠁳󠁣󠁴󠁿",
			"Flag: Scotland",
			"scotland",
			"",
			{}
		],
		[
			"🇸🇩",
			"Flag: Sudan",
			"sudan, SD",
			"",
			{}
		],
		[
			"🇸🇪",
			"Flag: Sweden",
			"sweden, SE",
			"",
			{}
		],
		[
			"🇸🇬",
			"Flag: Singapore",
			"singapore, SG",
			"",
			{}
		],
		[
			"🇸🇭",
			"Flag: St. Helena",
			"st helena, SH",
			"",
			{}
		],
		[
			"🇸🇮",
			"Flag: Slovenia",
			"slovenia, SI",
			"",
			{}
		],
		[
			"🇸🇯",
			"Flag: Svalbard & Jan Mayen",
			"svalbard jan mayen, SJ",
			"",
			{}
		],
		[
			"🇸🇰",
			"Flag: Slovakia",
			"slovakia, SK",
			"",
			{}
		],
		[
			"🇸🇱",
			"Flag: Sierra Leone",
			"sierra leone, SL",
			"",
			{}
		],
		[
			"🇸🇲",
			"Flag: San Marino",
			"san marino, SM",
			"",
			{}
		],
		[
			"🇸🇳",
			"Flag: Senegal",
			"senegal, SN",
			"",
			{}
		],
		[
			"🇸🇴",
			"Flag: Somalia",
			"somalia, SO",
			"",
			{}
		],
		[
			"🇸🇷",
			"Flag: Suriname",
			"suriname, SR",
			"",
			{}
		],
		[
			"🇸🇸",
			"Flag: South Sudan",
			"south sudan, SS",
			"",
			{}
		],
		[
			"🇸🇹",
			"Flag: São Tomé & Príncipe",
			"sao tome principe, ST",
			"",
			{}
		],
		[
			"🇸🇻",
			"Flag: El Salvador",
			"el salvador, SV",
			"",
			{}
		],
		[
			"🇸🇽",
			"Flag: Sint Maarten",
			"sint maarten, SX",
			"",
			{}
		],
		[
			"🇸🇾",
			"Flag: Syria",
			"syria, SY",
			"",
			{}
		],
		[
			"🇸🇿",
			"Flag: Eswatini",
			"swaziland, SZ",
			"",
			{}
		],
		[
			"🇹🇦",
			"Flag: Tristan da Cunha",
			"tristan da cunha, TA",
			"",
			{}
		],
		[
			"🇹🇨",
			"Flag: Turks & Caicos Islands",
			"turks caicos islands, TC",
			"",
			{}
		],
		[
			"🇹🇩",
			"Flag: Chad",
			"chad, TD",
			"",
			{}
		],
		[
			"🇹🇫",
			"Flag: French Southern Territories",
			"french southern territories, TF",
			"",
			{}
		],
		[
			"🇹🇬",
			"Flag: Togo",
			"togo, TG",
			"",
			{}
		],
		[
			"🇹🇭",
			"Flag: Thailand",
			"thailand, TH",
			"",
			{}
		],
		[
			"🇹🇯",
			"Flag: Tajikistan",
			"tajikistan, TJ",
			"",
			{}
		],
		[
			"🇹🇰",
			"Flag: Tokelau",
			"tokelau, TK",
			"",
			{}
		],
		[
			"🇹🇱",
			"Flag: Timor-Leste",
			"timor leste, TL",
			"",
			{}
		],
		[
			"🇹🇲",
			"Flag: Turkmenistan",
			"turkmenistan, TM",
			"",
			{}
		],
		[
			"🇹🇳",
			"Flag: Tunisia",
			"tunisia, TN",
			"",
			{}
		],
		[
			"🇹🇴",
			"Flag: Tonga",
			"tonga, TO",
			"",
			{}
		],
		[
			"🇹🇷",
			"Flag: Turkey",
			"tr, TR",
			"",
			{}
		],
		[
			"🇹🇹",
			"Flag: Trinidad & Tobago",
			"trinidad tobago, TT",
			"",
			{}
		],
		[
			"🇹🇻",
			"Flag: Tuvalu",
			"tuvalu, TV",
			"",
			{}
		],
		[
			"🇹🇼",
			"Flag: Taiwan",
			"taiwan, TW",
			"",
			{}
		],
		[
			"🇹🇿",
			"Flag: Tanzania",
			"tanzania, TZ",
			"",
			{}
		],
		[
			"🇺🇦",
			"Flag: Ukraine",
			"ukraine, UA",
			"",
			{}
		],
		[
			"🇺🇬",
			"Flag: Uganda",
			"uganda, UG",
			"",
			{}
		],
		[
			"🇺🇲",
			"Flag: U.S. Outlying Islands",
			"us outlying islands, UM",
			"",
			{}
		],
		[
			"🇺🇾",
			"Flag: Uruguay",
			"uruguay, UY",
			"",
			{}
		],
		[
			"🇺🇿",
			"Flag: Uzbekistan",
			"uzbekistan, UZ",
			"",
			{}
		],
		[
			"🇻🇦",
			"Flag: Vatican City",
			"vatican city, VA",
			"",
			{}
		],
		[
			"🇻🇨",
			"Flag: St. Vincent & Grenadines",
			"st vincent grenadines, VC",
			"",
			{}
		],
		[
			"🇻🇪",
			"Flag: Venezuela",
			"venezuela, VE",
			"",
			{}
		],
		[
			"🇻🇬",
			"Flag: British Virgin Islands",
			"british virgin islands, VG",
			"",
			{}
		],
		[
			"🇻🇮",
			"Flag: U.S. Virgin Islands",
			"us virgin islands, VI",
			"",
			{}
		],
		[
			"🇻🇳",
			"Flag: Vietnam",
			"vietnam, VN",
			"",
			{}
		],
		[
			"🇻🇺",
			"Flag: Vanuatu",
			"vanuatu, VU",
			"",
			{}
		],
		[
			"🏴󠁧󠁢󠁷󠁬󠁳󠁿",
			"Flag: Wales",
			"wales",
			"",
			{}
		],
		[
			"🇼🇫",
			"Flag: Wallis & Futuna",
			"wallis futuna, WF",
			"",
			{}
		],
		[
			"🇼🇸",
			"Flag: Samoa",
			"samoa, WS",
			"",
			{}
		],
		[
			"🇽🇰",
			"Flag: Kosovo",
			"kosovo, XK",
			"",
			{}
		],
		[
			"🇾🇪",
			"Flag: Yemen",
			"yemen, YE",
			"",
			{}
		],
		[
			"🇾🇹",
			"Flag: Mayotte",
			"mayotte, YT",
			"",
			{}
		],
		[
			"🇿🇦",
			"Flag: South Africa",
			"south africa, ZA",
			"",
			{}
		],
		[
			"🇿🇲",
			"Flag: Zambia",
			"zambia, ZM",
			"",
			{}
		],
		[
			"🇿🇼",
			"Flag: Zimbabwe",
			"zimbabwe, ZW",
			"",
			{}
		],
		[
			"🇫🇷",
			"Flag: France",
			"fr, FR",
			"",
			{}
		],
		[
			"🇬🇧",
			"Flag: United Kingdom",
			"gb, uk, GB",
			"",
			{}
		],
		[
			"🇮🇹",
			"Flag: Italy",
			"it, IT",
			"",
			{}
		],
		[
			"🇯🇵",
			"Flag: Japan",
			"jp, JP",
			"",
			{}
		],
		[
			"🇰🇷",
			"Flag: South Korea",
			"kr, KR",
			"",
			{}
		],
		[
			"🏴‍☠️",
			"Pirate flag",
			"",
			"",
			{}
		],
		[
			"🏳️‍🌈",
			"Rainbow flag",
			"",
			"",
			{}
		],
		[
			"🇷🇺",
			"Flag: Russia",
			"ru, RU",
			"",
			{}
		],
		[
			"🚩",
			"Triangular flag",
			"triangular flag on post",
			"",
			{}
		],
		[
			"🇺🇸",
			"Flag: United States",
			"us, US",
			"",
			{}
		],
		[
			"🏴",
			"Black flag",
			"",
			"",
			{}
		],
		[
			"🏳️",
			"White flag",
			"",
			"",
			{}
		],
		[
			"🏳️‍⚧️",
			"Transgender flag",
			"",
			"",
			{}
		],
		[
			"🇺🇳",
			"Flag: United Nations",
			"united nations, UN",
			"",
			{}
		]
	]
}, we = (e) => String(e ?? "").replace(/[&<>"']/g, (e) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[e]), Te = {
	close: "<path d=\"m6 6 12 12M18 6 6 18\"/>",
	board: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M8 4v16\"/>",
	mail: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 6 9 7 9-7\"/>",
	mention: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M15 9v5q0 3 4 1\"/>",
	file: "<path d=\"M8 13V6a4 4 0 0 1 8 0v11a6 6 0 0 1-12 0V7m6 0v10a2 2 0 0 0 4 0V6\"/>",
	emoji: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 14q4 5 8 0M9 9h.01M15 9h.01\"/>",
	numbers: "<path d=\"M9 5h12M9 12h12M9 19h12M3 3h1v4M3 7h3M3 10h3l-3 4h3M3 17h3l-2 2 2 2H3\"/>",
	bullets: "<path d=\"M9 5h12M9 12h12M9 19h12\"/><circle cx=\"4\" cy=\"5\" r=\"1\"/><circle cx=\"4\" cy=\"12\" r=\"1\"/><circle cx=\"4\" cy=\"19\" r=\"1\"/>",
	table: "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\"/><path d=\"M3 9h18M3 14h18M9 4v16M15 4v16\"/>",
	link: "<path d=\"M10 8H7a4 4 0 0 0 0 8h3m4-8h3a4 4 0 0 1 0 8h-3m-6-4h8\"/>",
	align: "<path d=\"M3 5h18M3 9h12M3 13h18M3 17h12\"/>",
	line: "<path d=\"M3 12h18\"/>",
	direction: "<path d=\"M3 7h17l-4-4M21 17H4l4 4\"/>",
	check: "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\"/><path d=\"m7.2 12.3 2.5 2.6 7-7.1\" stroke=\"white\" stroke-width=\"2.1\"/>",
	chevron: "<path d=\"m6 9 6 6 6-6\"/>"
};
Object.assign(Te, {
	edit: "<path d=\"m15 4 5 5L8 21H3v-5L15 4zm-2 2 5 5\"/>",
	bell: "<path d=\"M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4\"/>",
	pin: "<path d=\"m15 3 6 6-4 1-3 5v3l-4-4-7 7 7-7-4-4h3l5-3z\"/>",
	bookmark: "<path d=\"M6 3h12v18l-6-4-6 4z\"/>",
	trash: "<path d=\"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7\"/>",
	calendar: "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18\"/>",
	feed: "<path d=\"M14 20H4V4h16v9M8 8h8m-8 4h5m6 3v6m-3-3h6\"/>"
});
var Ee = {
	drive: "<path fill=\"currentColor\" d=\"M9 2h6l8 14h-6L9 2zM7.5 4 11 10 4.5 21 1 15 7.5 4zM6 22l3.5-6H23l-3.5 6H6z\"/>",
	dropbox: "<path fill=\"currentColor\" d=\"m1 6 5.5-4L12 6 6.5 10 1 6zm11 0 5.5-4L23 6l-5.5 4L12 6zM1 14l5.5-4 5.5 4-5.5 4L1 14zm11 0 5.5-4 5.5 4-5.5 4-5.5-4zM6.5 19l5.5-4 5.5 4-5.5 4-5.5-4z\"/>",
	box: "<text x=\"1\" y=\"15\" fill=\"currentColor\" font-family=\"Arial,sans-serif\" font-size=\"12\" font-weight=\"600\" letter-spacing=\"-1\">box</text>",
	onedrive: "<path fill=\"currentColor\" d=\"M7 10a6 6 0 0 1 11 2h1a4 4 0 0 1 0 8H6a5 5 0 0 1 1-10z\"/>"
}, De = (e) => `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">${Ee[e]}</svg>`, L = (e, t = 16) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Te[e]}</svg>`, Oe = (e, t, n, r = !1) => `<button type="button" class="mb-disc-tool" data-disc-command="${e}" data-disc-tip="${we(t)}" aria-label="${we(t)}"${r ? " aria-disabled=\"true\"" : ""}>${n}</button>`, ke = [
	[
		"format",
		"Format",
		"¶"
	],
	[
		"bold",
		"Bold",
		"<b>B</b>"
	],
	[
		"italic",
		"Italic",
		"<i>I</i>"
	],
	[
		"underline",
		"Underline",
		"<u>U</u>"
	],
	[
		"strikeThrough",
		"Strikethrough",
		"<s>S</s>"
	],
	[
		"color",
		"Text color",
		"<span class=\"mb-disc-color-symbol\"><span>A</span></span>"
	],
	[
		"size",
		"Size",
		"A↕"
	],
	[
		"insertOrderedList",
		"1. Numbers",
		L("numbers")
	],
	[
		"insertUnorderedList",
		"• Bullets",
		L("bullets")
	],
	[
		"table",
		"Table",
		L("table")
	],
	[
		"link",
		"Link",
		L("link")
	],
	[
		"align",
		"Align",
		L("align")
	],
	[
		"insertHorizontalRule",
		"Line",
		L("line")
	],
	[
		"direction",
		"Text direction",
		L("direction")
	],
	[
		"checklist",
		"Checklist",
		L("check")
	]
];
function Ae(e) {
	return `<div class="mb-disc-head"><button type="button" data-disc-command="close" class="mb-disc-tool" aria-label="Close discussion" data-disc-tip="Close">${L("close", 20)}</button><h2 id="mb-disc-title">Board Discussion</h2><div class="mb-disc-board">${L("board", 14)}<span>${we(e)}</span></div></div><div class="mb-disc-scroll"><div class="mb-disc-email">${Oe("email", "Update via email", L("mail", 16) + "<span>Update via email</span>")}</div><section class="mb-disc-editor" aria-label="Update draft"><div class="mb-disc-format" hidden>${ke.map(([e, t, n]) => Oe(e, t, n)).join("")}</div><div class="mb-disc-content" contenteditable="true" role="textbox" aria-label="Write an update and mention others with @" aria-multiline="true" data-placeholder="Write an update and mention others with @"></div><div class="mb-disc-bottom"><div class="mb-disc-tools">${Oe("mention", "Mention", L("mention"))}${Oe("file", "Add file", L("file"))}${Oe("emoji", "Add emoji", L("emoji"))}</div><div class="mb-disc-submit" hidden><button type="button" aria-disabled="true" data-disc-command="post" data-disc-tip="Create local preview (not published)">Update</button><button type="button" data-disc-command="schedule" aria-label="Update options" data-disc-tip="Schedule update">${L("chevron", 14)}</button></div></div><div class="mb-disc-attachments" hidden></div></section><div class="mb-disc-preview-notice">Local preview only — updates, replies and reminders are not sent or saved.</div><section class="mb-disc-posts" aria-label="Local discussion previews"></section><section class="mb-disc-empty"><svg width="116" height="116" viewBox="0 0 116 116" aria-hidden="true"><rect x="18" y="4" width="94" height="46" rx="6" fill="#cbdcfc"/><path d="M93 47h11v14z" fill="#cbdcfc"/><path d="M28 23h24m-24 9h30" stroke="#425477" stroke-width="2" stroke-linecap="round"/><rect x="70" y="12" width="34" height="30" rx="3" fill="white"/><path d="m74 37 9-12 6 7 5-4 7 9z" fill="#bacdf5"/><circle cx="96" cy="19" r="3" fill="#bacdf5"/><rect x="1" y="60" width="67" height="56" rx="6" fill="#6761f5"/><path d="M12 76h40m-40 8h29m-29 8h18" stroke="#c8c6ff" stroke-width="1.5" stroke-linecap="round"/><circle cx="51" cy="100" r="9" fill="#ffcc26"/><path d="M47 100q4 5 8 0" stroke="#5e4914" fill="none" stroke-linecap="round"/></svg><h3>No discussion available</h3><p>Share progress and collaborate with board members.</p><small>Board discussion history and publishing are not connected yet. You can create a local preview, but it will not be posted or saved.</small></section></div><div class="mb-disc-picker" hidden></div><div class="mb-disc-tooltip" role="tooltip" hidden></div>`;
}
var je = (e) => `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
function Me(e = /* @__PURE__ */ new Date()) {
	let t = new Date(e), n = t.getDate();
	return t.setDate(1), t.setMonth(t.getMonth() + 2), t.setDate(Math.min(n, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())), t.setHours(23, 59, 59, 999), t;
}
function Ne(e, t) {
	let n = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(e.trim()), r = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t.trim());
	if (!n || !r) return null;
	let [, i, a, o] = n.map(Number), s = Number(r[1]), c = Number(r[2]);
	if (o < 1e3 || i < 1 || i > 12 || a < 1 || s < 1 || s > 12 || c > 59) return null;
	let l = s % 12 + (r[3].toUpperCase() === "PM" ? 12 : 0), u = new Date(o, i - 1, a, l, c, 0, 0);
	return u.getFullYear() === o && u.getMonth() === i - 1 && u.getDate() === a && u.getHours() === l && u.getMinutes() === c ? u : null;
}
function Pe(e, t = /* @__PURE__ */ new Date(), n = !1) {
	return e instanceof Date && Number.isFinite(+e) && e > t && (n || e <= Me(t));
}
var Fe = /* @__PURE__ */ "#000000.#ffffff.#00d084.#00c875.#009b65.#176a49.#ff642e.#ff7575.#ff5c8d.#f65da5.#f2385a.#ff3d57.#ff006e.#e936b7.#eb7be5.#a25ddc.#7e3fbf.#6245b7.#5559c5.#597cf5.#579bfc.#2796df.#00c9e5.#00a9e8.#0073ea.#0065c4.#294a87.#39486e.#656b93.#777777.#9b9da5.#d5d5d5.#ffcb00.#ffb900.#f6a623.#ffb65e.#c3b64d".split("."), Ie = (e, t, n) => [
	e,
	t,
	n.split("|").map((e) => {
		let [t, ...n] = e.split(" ");
		return [t, n.join(" ")];
	})
], Le = [
	Ie("◷", "Frequently Used", "👍 thumbs up|😀 grinning|😘 kiss|😍 heart eyes|😆 laughing|😜 wink tongue|😅 sweat smile"),
	Ie("☺", "Smileys & People", "😀 grinning|😃 smile|😄 happy|😁 grin|😆 laugh|😅 sweat|🤣 rolling laugh|😂 tears joy|🙂 slight smile|🙃 upside down|😉 wink|😊 blush|😇 angel|🥰 hearts|😍 heart eyes|🤩 star eyes|😘 kiss|😗 kissing|😋 tasty|😛 tongue|😜 wink tongue|🤔 thinking|😎 sunglasses|😢 sad|😭 crying|😡 angry|👍 thumbs up|👋 wave|✋ hand|🙏 pray|👏 clap|👌 okay|💪 strength|🤝 handshake"),
	Ie("🐻", "Animals & Nature", "🐶 dog|🐱 cat|🐻 bear|🦁 lion|🐼 panda|🐸 frog|🌸 flower|🌱 seedling|🌞 sun|🌈 rainbow"),
	Ie("🍎", "Food & Drink", "🍎 apple|🍌 banana|🍕 pizza|🍔 burger|🍜 noodles|☕ coffee|🍰 cake|🥤 drink"),
	Ie("⚽", "Activities", "⚽ soccer|🏀 basketball|🏆 trophy|🎉 party|🎯 target|🎸 guitar"),
	Ie("🚘", "Travel & Places", "🚗 car|✈️ plane|🚀 rocket|🚢 ship|🏠 house|🏢 office|🌍 globe"),
	Ie("💡", "Objects", "💡 bulb|📎 paperclip|📌 pin|📅 calendar|📁 folder|💻 laptop|📱 phone|🎁 gift"),
	Ie("♬", "Symbols", "❤️ heart|✅ check|❌ cross|⚠️ warning|⭐ star|💯 hundred|➡️ arrow|♻️ recycle"),
	Ie("⚑", "Flags", "🇵🇭 Philippines|🇺🇸 United States|🇦🇪 UAE|🇯🇵 Japan|🏳️ white flag")
];
function Re(e) {
	try {
		let t = JSON.parse(e.getElementById("mb-board-info")?.dataset.mbDiscussionMembers || "[]");
		return Array.isArray(t) ? t.slice(0, 300) : [];
	} catch {
		return [];
	}
}
function ze(e) {
	try {
		let t = JSON.parse(e.getElementById("mb-board-info")?.dataset.mbDiscussionActor || "null");
		if (t && typeof t.name == "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(t.id)) return {
			id: t.id,
			name: t.name.trim().slice(0, 160) || "Member",
			department: typeof t.department == "string" ? t.department.slice(0, 120) : "",
			avatarPath: He(t.avatarPath, t.id)
		};
	} catch {}
	return {
		id: null,
		name: "Member",
		department: "",
		avatarPath: null
	};
}
function Be(e = globalThis.document) {
	if (!e) return null;
	let t = e.querySelector(".mb-disc-dialog");
	if (t) return t;
	let n = e.querySelector(".mb-title-trigger > span")?.textContent?.trim() || e.querySelector(".aps-board-shell .page-head h1")?.textContent?.trim();
	if (!n) return null;
	let r = e.createElement("dialog");
	r.className = "mb-disc-dialog";
	for (let e of [
		"data-aps-select-native",
		"data-aps-input-native",
		"data-aps-search-native"
	]) r.setAttribute(e, "");
	r.setAttribute("aria-labelledby", "mb-disc-title"), r.innerHTML = Ae(n), e.body.append(r);
	let i = r.querySelector(".mb-disc-content"), a = r.querySelector(".mb-disc-editor"), o = r.querySelector(".mb-disc-picker"), s = r.querySelector(".mb-disc-tooltip"), c = e.defaultView, l = null, u = null, d = Re(e), f = ze(e), p = f.name.split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase(), m = null, h = "", g = null, _ = null, v = [], y = 0, b = new c.AbortController(), x = [], S = /* @__PURE__ */ new WeakMap(), C = null, ee = null, w = null, T = null, E = r.querySelector(".mb-disc-posts"), D = r.querySelector("[data-disc-command=\"post\"]"), te = () => !!(i.textContent.replace(/[\u200b\u00a0]/g, " ").trim() || i.querySelector("table,hr,.mb-disc-checkline") || v.length), O = () => D.setAttribute("aria-disabled", String(!te())), k = () => {
		if (!(te() || w)) {
			i.replaceChildren(), l = null, g = null, a.classList.remove("is-expanded"), a.querySelector(".mb-disc-format").hidden = !0, a.querySelector(".mb-disc-submit").hidden = !0;
			for (let e of a.querySelectorAll("[aria-pressed]")) e.setAttribute("aria-pressed", "false");
			O();
		}
	}, ne = () => {
		a.classList.add("is-expanded"), a.querySelector(".mb-disc-format").hidden = !1, a.querySelector(".mb-disc-submit").hidden = !1;
	}, re = [
		"bold",
		"italic",
		"underline",
		"strikeThrough",
		"insertOrderedList",
		"insertUnorderedList"
	], ie = () => {
		let e = c.getSelection();
		return !!(e?.rangeCount && i.contains(e.anchorNode) && i.contains(e.focusNode));
	}, ae = () => {
		if (ie()) for (let t of re) {
			let n = !1;
			try {
				n = e.queryCommandState(t);
			} catch {}
			a.querySelector(`[data-disc-command="${t}"]`)?.setAttribute("aria-pressed", String(n));
		}
	}, oe = () => {
		ie() && (l = c.getSelection().getRangeAt(0).cloneRange(), ae());
	}, ce = () => {
		if (i.focus({ preventScroll: !0 }), l && i.contains(l.commonAncestorContainer)) {
			let e = c.getSelection();
			e.removeAllRanges(), e.addRange(l);
		}
	}, le = (t, n = null) => {
		ce(), e.execCommand(t, !1, n), oe(), ae(), O();
	}, ue = () => {
		if (g) for (let e of i.querySelectorAll("font[size=\"7\"]")) e.removeAttribute("size"), e.style.fontSize = g === "inherit" ? "inherit" : g + "px";
	}, de = () => {
		s.hidden = !0, u = null;
	}, fe = (e) => {
		if (!e || !e.dataset.discTip) return;
		u = e, s.replaceChildren(), e.classList.contains("mb-disc-reaction-count") ? s.append(Xe(!1, !1), M("span", "", e.dataset.discTip)) : s.textContent = e.dataset.discTip, s.hidden = !1;
		let t = e.getBoundingClientRect(), n = r.getBoundingClientRect(), i = s.offsetWidth, a = s.offsetHeight, o = Math.max(n.left + 8, Math.min(t.left + t.width / 2 - i / 2, n.right - i - 8)), c = t.top - a - 9 >= n.top + 4;
		s.style.left = o - n.left + "px", s.style.top = (c ? t.top - a - 9 : t.bottom + 9) - n.top + "px", s.style.setProperty("--disc-arrow-x", Math.max(8, Math.min(i - 8, t.left + t.width / 2 - o)) + "px"), s.dataset.side = c ? "above" : "below";
	}, pe = () => {
		if (o.hidden || !m?.isConnected) return;
		let t = r.getBoundingClientRect(), n = m.getBoundingClientRect(), i = c.visualViewport, a = Math.max(0, t.left, i?.offsetLeft || 0) + 8, s = Math.min(e.documentElement.clientWidth, t.right, (i?.offsetLeft || 0) + (i?.width || c.innerWidth)) - 8, l = Math.max(0, t.top, i?.offsetTop || 0) + 8, u = Math.min(c.innerHeight, t.bottom, (i?.offsetTop || 0) + (i?.height || c.innerHeight)) - 8;
		if (o.style.maxWidth = Math.max(0, s - a) + "px", o.style.maxHeight = Math.max(0, u - l) + "px", h === "reaction") {
			let e = u - n.bottom - 7, t = n.top - l - 7, r = o.scrollHeight;
			o.style.maxHeight = Math.max(0, e >= r ? e : Math.max(e, t)) + "px";
		}
		let { width: d, height: f } = o.getBoundingClientRect(), p = [
			"schedule",
			"reminder",
			"post-options"
		].includes(h) ? n.right - d : n.left, g = n.bottom + 7, _ = n.top - f - 7, v = g + f <= u ? g : _ >= l ? _ : u - f;
		o.style.left = Math.max(a, Math.min(p, s - d)) + "px", o.style.top = Math.max(l, Math.min(v, u - f)) + "px";
	}, me = 0, A = () => {
		me ||= c.requestAnimationFrame(() => {
			me = 0, pe();
		});
	}, he = typeof c.ResizeObserver == "function" ? new c.ResizeObserver(A) : null;
	he?.observe(o), he?.observe(r), c.visualViewport?.addEventListener("resize", A), c.visualViewport?.addEventListener("scroll", A);
	let j = () => {
		b.abort(), b = new c.AbortController(), c.clearTimeout(y), y = 0, m?.closest(".mb-disc-like-wrap")?.classList.remove("is-reaction-open"), o.hidden = !0, m?.removeAttribute("aria-expanded"), m = null, h = "", de();
	}, ge = (e, t, n = "") => {
		j(), m = t, h = e, t.setAttribute("aria-expanded", "true"), o.className = "mb-disc-picker " + n, o.replaceChildren(), o.hidden = !1, o.setAttribute("aria-label", t.getAttribute("aria-label") || e);
	}, M = (t, n, r) => {
		let i = e.createElement(t);
		return n && (i.className = n), r != null && (i.textContent = r), i;
	}, N = (e, t, { disabled: n = !1, active: r = !1, cls: i = "", tip: a = "" } = {}) => {
		let o = M("button", "mb-disc-menu-row " + i, e);
		return o.type = "button", o.disabled = n, r && o.classList.add("is-selected"), a && (o.dataset.discTip = a), o.addEventListener("click", () => {
			o.disabled || t();
		}), o;
	}, P = (e) => {
		j(), e();
	}, F = (e, t, n, r) => {
		ge(e, t, "mb-disc-list" + (e === "format" ? " mb-disc-format-menu" : ""));
		for (let [t, i, a = !1, s = !1] of n) {
			let n = N(t, () => P(() => r(i)), {
				disabled: a,
				active: !1
			});
			s && n.setAttribute("aria-current", "true"), e === "format" && (n.dataset.formatStyle = i), o.append(n);
		}
		pe(), A();
	}, _e = (e) => M("small", "mb-disc-menu-note", e), ve = () => (ce(), String(e.queryCommandValue("formatBlock") || "").toLowerCase()), ye = () => {
		let e = l?.startContainer, t = (e?.nodeType === 1 ? e : e?.parentElement)?.closest("td,th");
		return t && i.contains(t) ? t : null;
	}, be = (t) => {
		if (t === "insert") {
			le("insertHTML", "<table><tbody><tr><td>\xA0</td><td>\xA0</td></tr><tr><td>\xA0</td><td>\xA0</td></tr></tbody></table><p><br></p>");
			return;
		}
		let n = ye();
		if (!n) return;
		let r = n.parentElement, i = n.closest("table"), a = n.cellIndex, o = i.rows[0].cells.length, s = () => {
			let t = e.createElement("tr");
			for (let e = 0; e < o; e++) t.insertCell().textContent = "\xA0";
			return t;
		};
		switch (t) {
			case "above":
				r.before(s());
				break;
			case "below":
				r.after(s());
				break;
			case "left":
			case "right":
				for (let e of i.rows) e.insertCell(a + +(t === "right")).textContent = "\xA0";
				break;
			case "head": {
				let e = i.createTHead().insertRow();
				for (let t = 0; t < o; t++) e.append(M("th", "", "\xA0"));
				break;
			}
			case "unhead":
				i.deleteTHead();
				break;
			case "column":
				if (o === 1) i.remove();
				else for (let e of i.rows) e.deleteCell(a);
				break;
			case "row":
				i.rows.length === 1 ? i.remove() : r.remove();
				break;
			case "delete": i.remove();
		}
		l = null, ce(), oe();
	}, xe = (e) => {
		ge("color", e, "mb-disc-color-menu");
		let t = "text", n = M("div", "mb-disc-color-tabs"), r = M("div", "mb-disc-swatches"), a = () => {
			n.replaceChildren();
			for (let e of ["text", "highlight"]) n.append(N(e === "text" ? "Text" : "Highlight", () => {
				t = e, a();
			}, { active: t === e }));
			r.replaceChildren();
			for (let e of Fe) {
				let n = M("button", "mb-disc-swatch");
				n.type = "button", n.style.setProperty("--swatch-color", e), n.setAttribute("aria-label", e), n.dataset.discTip = e, n.addEventListener("click", () => P(() => le(t === "text" ? "foreColor" : "hiliteColor", e))), r.append(n);
			}
		};
		o.append(n, r, N("None", () => P(() => le(t === "text" ? "foreColor" : "hiliteColor", t === "text" ? c.getComputedStyle(i).color : "transparent")))), a(), pe();
	}, I = (e, t = (e) => le("insertText", e)) => {
		ge("mention", e, "mb-disc-list mb-disc-mentions"), o.append(M("h4", "", "People")), d.length || o.append(_e("No verified direct board members available."));
		for (let e of d) {
			let n = e.name, r = N("", () => P(() => t("@" + n + " ")), { tip: n }), i = M("span", "mb-disc-person-avatar");
			i.innerHTML = se(n.split(/\s+/).slice(0, 2).map((e) => e[0]).join("").toUpperCase(), {
				path: e.avatarPath,
				userId: e.avatarPath ? e.id : null
			}), r.append(i, M("span", "mb-disc-mention-name", n + " (" + e.role + ")")), o.append(r);
		}
		o.append(M("h4", "", "Teams"));
		for (let e of [
			"Everyone on this board",
			"Everyone on this workspace",
			"Everyone at APSGroup of Companies"
		]) {
			let t = N("♟  " + e, () => {}, { disabled: !0 });
			o.append(t);
		}
		o.append(_e("Draft mentions only. Team mentions and notifications require backend support.")), pe();
	}, Se = () => {
		let e = a.querySelector(".mb-disc-attachments");
		e.replaceChildren();
		for (let [t, n] of v.entries()) {
			let r = M("span", "mb-disc-file-chip", n + " "), i = M("button", "", "×");
			i.type = "button", i.setAttribute("aria-label", "Remove " + n), i.addEventListener("click", () => {
				v.splice(t, 1), Se();
			}), r.append(i), e.append(r);
		}
		e.hidden = !v.length, O();
	}, Te = (e, t = (e) => {
		v.push(...e), Se();
	}) => {
		ge("file", e, "mb-disc-list mb-disc-file-menu");
		let n = M("input");
		n.type = "file", n.multiple = !0, n.hidden = !0, n.addEventListener("change", () => {
			t(Array.from(n.files || []).map((e) => e.name)), j();
		});
		let r = N("From Computer", () => n.click());
		r.insertAdjacentHTML("afterbegin", L("file", 15)), o.append(r, n);
		for (let [e, t] of [
			["From Google Drive", "drive"],
			["From DropBox", "dropbox"],
			["From Box", "box"],
			["From OneDrive & SharePoint", "onedrive"]
		]) {
			let n = N(e, () => {}, {
				disabled: !0,
				cls: "mb-disc-cloud-provider"
			}), r = M("span", "mb-disc-provider-mark");
			r.innerHTML = De(t), n.prepend(r), o.append(n);
		}
		o.append(_e("Local file names only; no files are uploaded. Cloud sources require integration.")), pe();
	}, Ee = new Map(Object.values(Ce).flat().map((e) => [e[0], e])), Oe = Le[0][2].map((e) => Ee.get(e[0]) || e), ke = "", Ie = [
		"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 5.5v7h4M9.7 12.5H12\"/><circle cx=\"12\" cy=\"12.5\" r=\".7\" fill=\"currentColor\" stroke=\"none\"/>",
		"<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"8.5\" cy=\"9\" r=\"1.15\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"15.5\" cy=\"9\" r=\"1.15\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M7.5 13.6h9c-.7 4.8-8.3 4.8-9 0Z\"/>",
		"<g transform=\"translate(-.6 -2.58) scale(1.05 1.24)\" stroke-width=\"1.65\"><path d=\"M7 5.4C4.8 2.9 2.1 4.6 2.6 8.4c.2 1.6 1 2.5 2.4 2.6m12-5.6c2.2-2.5 4.9-.8 4.4 3-.2 1.6-1 2.5-2.4 2.6\"/><path d=\"M7.2 6.4c1.4-1.1 3.1-1.7 4.8-1.7s3.4.6 4.8 1.7c1.1 1.6 1.7 3.4 1.7 5.5 0 4.1-2.8 7.4-6.5 7.4s-6.5-3.3-6.5-7.4c0-2.1.6-3.9 1.7-5.5Z\"/><circle cx=\"9\" cy=\"10.6\" r=\"1.05\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"15\" cy=\"10.6\" r=\"1.05\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M8.9 14.1c.8-1.5 2-2.2 3.1-2.2 1.1 0 2.3.7 3.1 2.2-.8 1-1.9 1.6-3.1 1.6-1.2 0-2.3-.6-3.1-1.6Z\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M10 16.1c.5.7 1.2 1 2 1s1.5-.3 2-1v1.4c-.5 1-1.2 1.5-2 1.5s-1.5-.5-2-1.5Z\"/></g>",
		"<path d=\"M12 6.7C8 3.1 2.7 6.5 2.5 11.4c-.3 5.5 3.7 10.8 7 10 1.1-.3 1.8-1 2.5-1s1.4.7 2.5 1c3.3.8 7.3-4.5 7-10-.2-4.9-5.5-8.3-9.5-4.7ZM12 6.5q-.1-3.6-3.8-4.7M12 5q2-4.3 6.2-3.5\"/>",
		"<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M2 12h20M12 2v20M6 4q7 8 0 16M18 4q-7 8 0 16\"/>",
		"<path d=\"m4.5 9 1.8-4.5A2 2 0 0 1 8.2 3h7.6a2 2 0 0 1 1.9 1.5L19.5 9M4 9h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2ZM5 19v1.5a1.5 1.5 0 0 0 3 0V19m8 0v1.5a1.5 1.5 0 0 0 3 0V19M2 8h2m16 0h2\"/><circle cx=\"6.7\" cy=\"13.6\" r=\"1.3\"/><circle cx=\"17.3\" cy=\"13.6\" r=\"1.3\"/>",
		"<path d=\"M8.4 16.6c0-2.2-4-3.9-4-8A7.6 7.6 0 0 1 12 1a7.6 7.6 0 0 1 7.6 7.6c0 4.1-4 5.8-4 8v1.3H8.4ZM8.5 18h7M8.5 20.3h7m-5.7 1.9h4.4M7.6 8.4l2.4 3 2-3 2 3 2.4-3\"/>",
		"<path d=\"M2 2h8M2 5h8M6 5v5M4 10h4M19 9V2q3 0 3 3\"/><ellipse cx=\"16.9\" cy=\"9\" rx=\"2.2\" ry=\"1.45\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M10 21.5l-6-6.4c-1.6-1.8.6-4 2.4-2.6 1.9 1.5-.3 3-1.6 4-4 3.4.3 7.2 3.6 3.6l1.7-2.2M14 22l8-9\"/><circle cx=\"15.4\" cy=\"14.5\" r=\"1.4\"/><circle cx=\"20.6\" cy=\"20.6\" r=\"1.4\"/>",
		"<path d=\"M3 2l5 20M6 3h10l2.5 9H8.5Zm12 4h3l2 9H13l-1-4M13 16l4-4\"/>"
	], Be = (e) => {
		let t = c.getComputedStyle(e), n = parseFloat(t.columnGap) || 0, r = (e.clientWidth - (parseFloat(t.paddingLeft) || 0) - (parseFloat(t.paddingRight) || 0) - n * 5) / 6;
		if (r <= 0) return;
		e.style.setProperty("--disc-emoji-size", Math.min(25, Math.max(12, r - 6)) + "px");
		let i = Array.from(e.children, (e) => {
			let t = e.firstElementChild, n = c.getComputedStyle(e);
			return {
				glyph: t,
				width: t.offsetWidth,
				height: t.offsetHeight,
				innerWidth: e.clientWidth - (parseFloat(n.paddingLeft) || 0) - (parseFloat(n.paddingRight) || 0),
				innerHeight: e.clientHeight - (parseFloat(n.paddingTop) || 0) - (parseFloat(n.paddingBottom) || 0)
			};
		});
		for (let { glyph: e, width: t, height: n, innerWidth: r, innerHeight: a } of i) {
			let i = Math.max(0, Math.min(1, r / Math.max(1, t), a / Math.max(1, n)));
			e.style.transform = "scale(" + i + ")";
		}
	}, Ve = (t, n = (e) => le("insertText", e)) => {
		ge("emoji", t, "mb-disc-emoji-menu");
		let r = 0, i = "", a = !1, s = M("div", "mb-disc-emoji-tabs"), l = M("div", "mb-disc-emoji-search-wrap"), u = M("input", "mb-disc-emoji-search");
		u.type = "search", u.placeholder = "Search", u.setAttribute("aria-label", "Search emoji"), u.setAttribute("data-aps-search-native", ""), l.append(u), l.insertAdjacentHTML("beforeend", "<svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" aria-hidden=\"true\"><circle cx=\"10\" cy=\"10\" r=\"6\"/><path d=\"m15 15 5 5\"/></svg>");
		let d = M("div", "mb-disc-emoji-body"), f = M("div", "mb-disc-emoji-footer"), p = /* @__PURE__ */ new Map(), m = [], h = [
			"",
			"🏻",
			"🏼",
			"🏽",
			"🏾",
			"🏿"
		], g = [
			"#ffcc4d",
			"#f7dece",
			"#f3c9a5",
			"#d5a174",
			"#a8734b",
			"#64452f"
		], _ = [
			null,
			"people",
			"animals",
			"food",
			"activity",
			"travel",
			"objects",
			"symbols",
			"flags"
		], v = Le.map((e, t) => [
			e[0],
			t === 4 ? "Activity" : e[1],
			t === 0 ? Oe : Ce[_[t]] || e[2]
		]), y = (e) => e[4]?.[ke] || e[0], x = [
			"Default",
			"Light",
			"Medium light",
			"Medium",
			"Medium dark",
			"Dark"
		], S = () => {
			f.replaceChildren(), f.classList.remove("is-preview"), f.classList.toggle("is-skin-open", a);
			let t = M("span", "mb-disc-emoji-preview-glyph", "✋" + ke), n = M("span", "mb-disc-emoji-skin-label", "Skin Color");
			f.append(t, n);
			let r = (e) => {
				let t = M("span", "mb-disc-skin-dot");
				return t.style.backgroundColor = g[e], t;
			};
			if (a) {
				let t = M("div", "mb-disc-skin-palette");
				t.setAttribute("role", "group"), t.setAttribute("aria-label", "Skin color palette"), h.forEach((n, i) => {
					let o = N("", () => {
						let t = e.activeElement === o;
						ke = n, a = !1;
						let r = d.scrollTop;
						T(), d.scrollTop = r, t && f.querySelector(".mb-disc-skin-trigger")?.focus();
					}, { cls: "mb-disc-skin-option" });
					o.setAttribute("aria-label", x[i]), o.setAttribute("aria-pressed", String(n === ke)), o.append(r(i)), t.append(o);
				}), f.append(t);
			} else {
				let t = N("", () => {
					let n = e.activeElement === t;
					a = !0, S(), n && f.querySelector("[aria-pressed=\"true\"]")?.focus();
				}, { cls: "mb-disc-skin-trigger" });
				t.setAttribute("aria-label", "Skin color"), t.setAttribute("aria-expanded", "false"), t.append(r(h.indexOf(ke))), f.append(t);
			}
		}, C = (e, t) => {
			if (a) return;
			f.replaceChildren(), f.classList.remove("is-skin-open"), f.classList.add("is-preview");
			let n = M("div", "mb-disc-emoji-preview-info");
			n.append(M("span", "mb-disc-emoji-name", e[1])), e[3] && n.append(M("small", "mb-disc-emoji-shortcut", e[3])), f.append(M("span", "mb-disc-emoji-preview-glyph", t), n);
		}, ee = (e) => {
			r = e, m.forEach((t, n) => {
				t.classList.toggle("is-selected", e === n), t.setAttribute("aria-pressed", String(e === n));
			});
		}, w = (e) => {
			a = !1, i && (i = "", u.value = "", T());
			let t = p.get(e);
			t && (d.scrollTop += t.getBoundingClientRect().top - d.getBoundingClientRect().top, ee(e));
		};
		v.forEach((e, t) => {
			let n = N("", () => w(t), { tip: e[1] });
			n.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Ie[t]}</svg>`, n.setAttribute("aria-label", e[1]), s.append(n), m.push(n);
		});
		let T = () => {
			d.replaceChildren(), p.clear();
			let e = 0;
			for (let [t, r] of v.entries()) {
				if (i && t === 0) continue;
				let a = r[2].filter((e) => !i || [
					e[0],
					e[1],
					e[2],
					e[3]
				].some((e) => String(e || "").toLowerCase().includes(i)));
				if (!a.length) continue;
				let o = M("section", "mb-disc-emoji-section");
				p.set(t, o), o.append(M("h4", "", i ? "Search Results" : r[1]));
				let s = M("div", "mb-disc-emoji-grid");
				for (let e of a) {
					let t = y(e), r = N(t, () => P(() => {
						let r = Oe.findIndex((t) => t[0] === e[0]);
						r >= 0 && Oe.splice(r, 1), Oe.unshift(e), Oe.splice(14), n(t);
					}));
					r.replaceChildren(M("span", "mb-disc-emoji-glyph", t)), r.setAttribute("aria-label", e[1] + (e[3] ? " " + e[3] : "")), r.addEventListener("pointerenter", () => C(e, t)), r.addEventListener("pointerleave", S), r.addEventListener("focus", () => C(e, t)), r.addEventListener("blur", S), s.append(r);
				}
				if (o.append(s), d.append(o), e++, i) break;
			}
			if (!e) {
				if (i) {
					let e = M("section", "mb-disc-emoji-section mb-disc-emoji-search-section");
					e.append(M("h4", "", "Search Results"));
					let t = M("div", "mb-disc-emoji-empty");
					t.append(M("div", "mb-disc-emoji-empty-glyph", "🕵️")), t.append(M("div", "mb-disc-emoji-empty-title", "No Emoji Found")), e.append(t), d.append(e);
				} else d.append(_e("No matching emoji"));
			}
			ee(r), S(), E();
		}, E = () => {
			!o.hidden && d.isConnected && d.querySelectorAll(".mb-disc-emoji-grid").forEach(Be);
		}, D = typeof c.ResizeObserver == "function" ? new c.ResizeObserver(E) : null;
		D?.observe(d), b.signal.addEventListener("abort", () => D?.disconnect(), { once: !0 }), e.fonts?.ready.then(E), d.addEventListener("scroll", () => {
			if (i) return;
			let e = 0, t = d.getBoundingClientRect().top;
			for (let [n, r] of p) if (r.getBoundingClientRect().top <= t + 12) e = n;
			else break;
			ee(e);
		}), u.addEventListener("input", () => {
			i = u.value.trim().toLowerCase(), d.scrollTop = 0, T();
		}), o.append(s, l, d, f), T(), pe(), E(), A();
	}, He = (t) => {
		if (ee?.open) return;
		j(), te() || k();
		let n = M("dialog", "mb-disc-email-dialog");
		ee = n, n.setAttribute("aria-labelledby", "mb-disc-email-title"), n.innerHTML = `<header><h2 id="mb-disc-email-title" tabindex="-1">Create posts via email</h2><button type="button" class="mb-disc-email-close" aria-label="Close">${L("close", 20)}</button></header><p>Create posts on this board discussion by sending an email to this address.</p><div class="mb-disc-email-secure"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6zM9 12l2 2 4-4"/></svg><strong>Secure address</strong></div><p class="mb-disc-email-description">Can be used by people outside the company once configured.</p><div class="mb-disc-email-address"><span>Address not configured</span><button type="button" disabled aria-label="Copy email address"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></svg> Copy</button></div><small role="status">Email posting requires an authorized inbound email service. No address has been provisioned for this board.</small>`, e.body.append(n), n.querySelector(".mb-disc-email-close").addEventListener("click", () => n.close()), n.addEventListener("close", () => {
			n.remove(), ee = null, t.isConnected && r.open && t.focus();
		}, { once: !0 }), n.showModal(), n.querySelector("h2").focus();
	}, Ue = (e, t = !1) => {
		ge("schedule", e, "mb-disc-list mb-disc-schedule-menu");
		let n = /* @__PURE__ */ new Date(), r = new Date(n);
		r.setHours(9, 0, 0, 0);
		let i = r > n;
		i || r.setDate(r.getDate() + 1);
		let a = new Date(n);
		a.setDate(a.getDate() + ((8 - a.getDay()) % 7 || 7)), a.setHours(9, 0, 0, 0);
		for (let [n, s] of [[i ? "This morning at 09:00 AM" : "Tomorrow at 09:00 AM", r], ["Monday at 09:00 AM", a]]) o.append(N(n, () => We(e, s, null, t)));
		o.append(M("hr"), N("Custom time", () => We(e, new Date(Date.now() + 36e5), null, t))), pe(), A();
	}, We = (e, t, n = null, i = !1) => {
		ge(n ? "reminder" : "schedule", e, "mb-disc-calendar"), _ = new Date(t), _.setSeconds(0, 0);
		let a = _.getMonth(), c = _.getFullYear(), l = !0, d = "", f = Array.from({ length: 12 }, (e, t) => new Date(2026, t, 1).toLocaleString("en", { month: "long" })), p = (e) => String(e).padStart(2, "0"), m = (e) => `${p(e.getMonth() + 1)}/${p(e.getDate())}/${e.getFullYear()}`, h = (e) => `${p(e.getHours() % 12 || 12)}:${p(e.getMinutes())}${e.getHours() < 12 ? "AM" : "PM"}`, g = (e) => Pe(e, /* @__PURE__ */ new Date(), !!n), v = M("div", "mb-disc-date-fields"), y = M("input"), x = M("input");
		for (let [e, t, n] of [[
			y,
			"Date",
			10
		], [
			x,
			"Time",
			10
		]]) e.type = "text", e.maxLength = n, e.autocomplete = "off", e.spellcheck = !1, e.setAttribute("aria-label", t), e.setAttribute("data-aps-input-native", "");
		y.placeholder = "MM/DD/YYYY", x.placeholder = "hh:mmAM", y.value = m(_), x.value = h(_), v.append(y, x);
		let S = M("div", "mb-disc-calendar-nav"), C = M("div", "mb-disc-calendar-grid"), ee = M("div", "mb-disc-calendar-foot"), w = M("small", "mb-disc-calendar-status");
		w.setAttribute("role", "status"), w.hidden = !0;
		let T = N(n ? "Set reminder" : "Schedule", () => {
			if (!l || !g(_)) O();
			else if (n) {
				let e = new Date(_);
				P(() => n(e));
			} else w.textContent = "Scheduling is not connected. No " + (i ? "reply" : "update") + " will be sent.", w.hidden = !1, A();
		}, { cls: "mb-disc-schedule-confirm" });
		ee.append(N("Cancel", j), T), o.append(M("h3", "", "Custom time"), v, S, C, w, ee);
		let E = () => {
			if (o.hidden || l) return;
			de(), u = v, s.textContent = "Invalid date", s.hidden = !1;
			let e = v.getBoundingClientRect(), t = r.getBoundingClientRect(), n = s.offsetWidth, i = s.offsetHeight, a = e.left - n - 10, c = a >= t.left + 4 ? "left" : "above";
			s.dataset.side = c, s.style.left = (c === "left" ? a - t.left : Math.max(4, Math.min(e.left - t.left, t.width - n - 4))) + "px", s.style.top = (c === "left" ? e.top - t.top + (e.height - i) / 2 : Math.max(2, e.top - t.top - i - 8)) + "px", s.style.setProperty("--disc-arrow-x", "50%");
		}, D = () => {
			d = "", S.querySelectorAll(".mb-disc-cal-select-menu").forEach((e) => e.remove()), S.querySelectorAll("[aria-expanded]").forEach((e) => e.setAttribute("aria-expanded", "false"));
		}, te = () => {
			C.replaceChildren();
			for (let e of [
				"Su",
				"Mo",
				"Tu",
				"We",
				"Th",
				"Fr",
				"Sa"
			]) C.append(M("span", "", e));
			let e = new Date(c, a, 1), t = /* @__PURE__ */ new Date(), r = je(t), i = je(Me(t));
			for (let t = 0; t < 42; t++) {
				let o = new Date(c, a, t - e.getDay() + 1), s = je(o), u = N(String(o.getDate()), () => {
					_.setFullYear(o.getFullYear(), o.getMonth(), o.getDate()), y.value = m(_), a = o.getMonth(), c = o.getFullYear(), D(), O(), ne();
				}, {
					disabled: s < r || !n && s > i,
					active: l && s === je(_),
					cls: o.getMonth() === a ? "" : "is-outside-month"
				});
				u.dataset.date = s, u.setAttribute("aria-label", s), C.append(u);
			}
		}, O = () => {
			let e = Ne(y.value, x.value);
			e && (_ = e, a = e.getMonth(), c = e.getFullYear()), l = !!e && g(e), v.classList.toggle("is-invalid", !l);
			for (let e of [y, x]) e.setAttribute("aria-invalid", String(!l));
			T.disabled = !l, w.hidden = !0, te(), l ? u === v && de() : E();
		}, k = (e, t) => {
			if (d === e) {
				D();
				return;
			}
			D(), d = e, t.setAttribute("aria-expanded", "true");
			let n = M("div", "mb-disc-cal-select-menu");
			n.setAttribute("role", "listbox");
			let r = e === "month" ? f.map((e, t) => [t, e]) : Array.from({ length: 31 }, (e, t) => {
				let n = Math.max(1e3, c - 10) + t;
				return [n, String(n)];
			});
			for (let [t, i] of r) {
				let r = t === (e === "month" ? a : c), o = N(i, () => {
					e === "month" ? a = t : c = t, D(), ne(), te();
				}, { active: r });
				o.setAttribute("role", "option"), o.setAttribute("aria-selected", String(r)), n.append(o);
			}
			t.parentElement.append(n);
			let i = n.querySelector(".is-selected");
			i && (n.scrollTop = Math.max(0, i.offsetTop - n.clientHeight / 2 + i.offsetHeight / 2)), A();
		}, ne = () => {
			S.replaceChildren(), d = "";
			for (let [e, t] of [["month", f[a].slice(0, 3)], ["year", String(c)]]) {
				let n = M("div", "mb-disc-cal-select"), r = N(t, () => k(e, r), { cls: "mb-disc-cal-trigger" });
				r.setAttribute("aria-label", e === "month" ? "Month" : "Year"), r.setAttribute("aria-expanded", "false"), r.setAttribute("aria-haspopup", "listbox"), r.insertAdjacentHTML("beforeend", L("chevron", 14)), n.append(r), S.append(n);
			}
			let e = (e) => {
				let t = new Date(c, a + e, 1);
				c = t.getFullYear(), a = t.getMonth(), ne(), te();
			}, t = N("", () => e(-1), {
				tip: "Previous",
				cls: "mb-disc-cal-arrow"
			});
			t.setAttribute("aria-label", "Previous"), t.innerHTML = "<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"m15 6-6 6 6 6\"/></svg>";
			let n = N("", () => e(1), {
				tip: "Next",
				cls: "mb-disc-cal-arrow"
			});
			n.setAttribute("aria-label", "Next"), n.innerHTML = "<svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"m9 6 6 6-6 6\"/></svg>", S.append(M("span", "mb-disc-cal-spacer"), t, n);
		};
		for (let e of [y, x]) e.addEventListener("input", () => {
			D(), O(), ne();
		}), e.addEventListener("focus", () => {
			l || E();
		}), e.addEventListener("keydown", (e) => {
			e.key === "Enter" && (e.preventDefault(), O(), ne());
		});
		v.addEventListener("pointerenter", () => {
			l || E();
		}), o.addEventListener("pointerdown", (e) => {
			e.target.closest(".mb-disc-cal-select") || D();
		}, { signal: b.signal }), o.addEventListener("keydown", (e) => {
			e.key === "Escape" && d && (e.preventDefault(), e.stopPropagation(), D());
		}, { signal: b.signal }), ne(), O(), pe(), A();
	}, Ge = (e) => new Date(e).toLocaleString(void 0, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit"
	}), Ke = (e) => {
		let t = Math.max(0, Math.floor((Date.now() - e) / 6e4));
		return t < 1 ? "just now" : t < 60 ? t + "m" : Math.floor(t / 60) + "h";
	}, qe = [
		["👍", "Thumbs up"],
		["👏", "Clap"],
		["🙏", "Thanks"],
		["❤️", "Love"],
		["😀", "Happy"],
		["✅", "Done"]
	], Je = (e, t, n, r = "") => {
		let i = M("button", "mb-disc-tool mb-disc-post-tool " + r);
		return i.type = "button", i.dataset.discTip = e, i.setAttribute("aria-label", e), i.innerHTML = t, i.addEventListener("click", (e) => {
			e.stopPropagation(), de(), a.contains(i) || k(), n(i);
		}), i;
	}, Ye = (t) => {
		let n = e.querySelector(".top-avatar img[data-avatar-current]"), r = ze(e), i = f.id && r.id === f.id && r.avatarPath === f.avatarPath && f.avatarPath && n && !n.hidden && n.complete && n.naturalWidth > 0 && n.getAttribute("src"), a = t.querySelector("img"), o = t.querySelector(".mb-disc-avatar-initials");
		i ? (a.getAttribute("src") !== n.getAttribute("src") && (a.hidden = !0, o.hidden = !1, a.src = n.getAttribute("src")), a.complete && a.naturalWidth > 0 && (a.hidden = !1, o.hidden = !0)) : (a.hidden = !0, a.removeAttribute("src"), o.hidden = !1);
	}, Xe = (e = !1, t = !0) => {
		let n = M("span", "mb-disc-post-avatar");
		n.setAttribute("aria-label", f.name), t && (n.dataset.discTip = f.name + (e && f.department ? " - " + f.department : ""), n.tabIndex = 0);
		let r = M("span", "mb-disc-avatar-initials", p || "M"), i = M("img");
		return i.alt = "", i.hidden = !0, i.referrerPolicy = "no-referrer", i.onload = () => {
			i.hidden = !1, r.hidden = !0;
		}, i.onerror = () => {
			i.hidden = !0, r.hidden = !1;
		}, n.append(r, i), Ye(n), n;
	}, Ze = e.querySelector(".top-avatar"), Qe = Ze && typeof c.MutationObserver == "function" ? new c.MutationObserver(() => {
		for (let e of r.querySelectorAll(".mb-disc-post-avatar")) Ye(e);
	}) : null;
	Qe?.observe(Ze, {
		subtree: !0,
		childList: !0,
		attributes: !0,
		attributeFilter: ["src", "hidden"]
	});
	let $e = (e, t) => {
		e.reminder = t, lt();
	}, et = (e, t) => {
		if (m === t && !o.hidden) {
			j();
			return;
		}
		ge("reminder", t, "mb-disc-list mb-disc-reminder-menu");
		let n = /* @__PURE__ */ new Date(), r = new Date(n);
		r.setDate(n.getDate() + 1);
		let i = new Date(n);
		i.setDate(n.getDate() + ((8 - n.getDay()) % 7 || 7));
		for (let [t, a] of [
			["In 20 minutes", /* @__PURE__ */ new Date(+n + 12e5)],
			["In 1 hour", /* @__PURE__ */ new Date(+n + 36e5)],
			["In 3 hours", /* @__PURE__ */ new Date(+n + 108e5)],
			["Tomorrow", r],
			["Next week", i]
		]) o.append(N(t + " (" + Ge(a) + ")", () => P(() => $e(e, a))));
		let a = N("Custom time", () => We(t, e.reminder && e.reminder > n ? e.reminder : /* @__PURE__ */ new Date(+n + 36e5), (t) => $e(e, t)));
		a.insertAdjacentHTML("afterbegin", L("calendar", 16));
		let s = N("Cancel reminder", () => P(() => $e(e, null)), { disabled: !e.reminder });
		s.insertAdjacentHTML("afterbegin", L("trash", 16)), o.append(M("hr"), a, s), o.append(_e("Local preview only. No reminder is delivered.")), pe(), A();
	}, tt = (t, n) => {
		if (T || !n) return;
		j(), de();
		let r = a.cloneNode(!0);
		r.inert = !0, r.classList.add("mb-disc-edit-placeholder");
		let o = [...n.querySelectorAll(":scope > .mb-disc-post-body,:scope > .mb-disc-post-files,:scope > .mb-disc-post-meta,:scope > .mb-disc-post-bar,.mb-disc-post-head .mb-disc-post-actions,.mb-disc-post-head .mb-disc-post-time")].map((e) => [e, e.hidden]), s = [...E.children].filter((e) => e !== n).concat([...n.querySelectorAll(":scope > .mb-disc-reply-area,:scope > .mb-disc-post-reply")]).map((e) => [e, e.inert]);
		T = {
			placeholder: r,
			hiddenParts: o,
			locked: s,
			children: [...i.childNodes],
			direction: i.dir,
			attachments: v,
			expanded: a.classList.contains("is-expanded"),
			pendingSize: g,
			pressed: [...a.querySelectorAll("[aria-pressed]")].map((e) => [e, e.getAttribute("aria-pressed")])
		}, w = t, a.before(r);
		for (let [e] of o) e.hidden = !0;
		for (let [e] of s) e.inert = !0;
		n.querySelector(".mb-disc-post-head").after(a), a.classList.add("mb-disc-inline-edit"), a.setAttribute("aria-label", "Edit update"), i.replaceChildren(...Array.from(t.content.childNodes, (e) => e.cloneNode(!0))), i.dir = t.direction || "", i.setAttribute("aria-label", "Edit update");
		for (let e of i.querySelectorAll(".mb-disc-check")) e.contentEditable = "false";
		v = [...t.files], l = null, g = null, D.textContent = "Save", delete D.dataset.discTip, a.querySelector("[data-disc-command=\"schedule\"]").hidden = !0;
		let u = M("button", "mb-disc-edit-cancel", "Cancel");
		u.type = "button", u.addEventListener("click", (e) => {
			e.stopPropagation(), nt(), lt();
		}), a.querySelector(".mb-disc-submit").before(u), T.cancel = u, Se(), ne(), O(), i.focus({ preventScroll: !0 });
		let d = e.createRange();
		d.selectNodeContents(i), d.collapse(!1);
		let f = c.getSelection();
		f.removeAllRanges(), f.addRange(d), oe(), a.scrollIntoView({ block: "nearest" });
	}, nt = () => {
		if (!T) return;
		j();
		let e = T;
		T = null, w = null, e.placeholder.replaceWith(a), e.cancel.remove(), a.classList.remove("mb-disc-inline-edit"), a.setAttribute("aria-label", "Update draft"), i.setAttribute("aria-label", "Write an update and mention others with @"), i.replaceChildren(...e.children), i.dir = e.direction, v = e.attachments, g = e.pendingSize, l = null, D.textContent = "Update", D.dataset.discTip = "Create local preview (not published)", a.querySelector("[data-disc-command=\"schedule\"]").hidden = !1;
		for (let [t, n] of e.pressed) t.setAttribute("aria-pressed", n);
		for (let [t, n] of e.hiddenParts) t.hidden = n;
		for (let [t, n] of e.locked) t.inert = n;
		Se(), e.expanded || te() ? ne() : k(), O();
	}, rt = () => {
		i.replaceChildren(), v = [];
		let e = a.querySelector(".mb-disc-attachments");
		e.replaceChildren(), e.hidden = !0, i.dir = "", w = null, D.textContent = "Update", k();
	}, it = () => {
		if (!te()) return;
		let e = {
			content: i.cloneNode(!0),
			files: [...v].map((e) => typeof e == "string" ? e : e.name || "Attachment"),
			direction: i.dir
		};
		w ? (Object.assign(w, e, { edited: Date.now() }), nt()) : (x.unshift({
			...e,
			created: Date.now(),
			edited: null,
			replies: [],
			reaction: "",
			pinned: !1,
			bookmarked: !1,
			mentionsOnly: !1,
			reminder: null
		}), rt()), lt();
	}, at = () => [...x].sort((e, t) => Number(t.pinned) - Number(e.pinned) || t.created - e.created), ot = (e) => {
		let t = S.get(e);
		if (!t) return;
		let n = t.querySelector(".mb-disc-post-actions"), r = n.querySelector(".mb-disc-pinned");
		e.pinned && !r ? (r = M("span", "mb-disc-pinned"), r.innerHTML = L("pin", 16) + "<span>Pinned</span>", n.prepend(r)) : e.pinned || r?.remove();
	}, st = () => {
		for (let e of at()) {
			let t = S.get(e);
			t && E.append(t);
		}
	}, ct = (t, n) => {
		if (C?.open) return;
		j();
		let i = M("dialog", "mb-disc-delete-dialog");
		C = i, i.setAttribute("aria-labelledby", "mb-disc-delete-title"), i.setAttribute("aria-describedby", "mb-disc-delete-description"), i.innerHTML = `<header><h2 id="mb-disc-delete-title" tabindex="-1">Delete this update?</h2><button type="button" class="mb-disc-delete-close" aria-label="Close">${L("close", 16)}</button></header><div id="mb-disc-delete-description">You are about to delete this update. Do you wish to continue?</div><footer><button type="button" class="mb-disc-delete-cancel">Cancel</button><button type="button" class="mb-disc-delete-confirm">Delete</button></footer>`, e.body.append(i);
		let a = !1, o = () => i.close();
		i.querySelector(".mb-disc-delete-close").addEventListener("click", o), i.querySelector(".mb-disc-delete-cancel").addEventListener("click", o), i.querySelector(".mb-disc-delete-confirm").addEventListener("click", () => {
			a = !0, i.close();
		}), i.addEventListener("close", () => {
			if (i.remove(), C = null, a) {
				let e = x.indexOf(t);
				e >= 0 && (x.splice(e, 1), S.get(t)?.remove(), S.delete(t), r.querySelector(".mb-disc-empty").hidden = x.length > 0), r.querySelector("[data-disc-command=\"close\"]")?.focus();
			} else n.isConnected && n.focus();
		}, { once: !0 }), i.showModal(), i.querySelector("#mb-disc-delete-title").focus();
	}, R = (e, t) => {
		if (m === t && !o.hidden) {
			j();
			return;
		}
		ge("post-options", t, "mb-disc-list mb-disc-post-menu");
		let n = (e, t, n = !1, r = "", i = "") => {
			let a = N("", () => {
				n || P(t);
			}, { tip: i || "" });
			a.append(M("span", "mb-disc-option-label", e)), a.setAttribute("aria-label", e), r && a.insertAdjacentHTML("afterbegin", L(r, 16)), n && a.setAttribute("aria-disabled", "true"), o.append(a);
		};
		n("Edit update", () => tt(e, t.closest(".mb-disc-post")), !1, "edit"), n(e.mentionsOnly ? "Notify me for all activity" : "Notify me only when mentioned", () => {
			e.mentionsOnly = !e.mentionsOnly;
		}, !1, "bell"), o.append(M("hr")), n(e.pinned ? "Unpin this update" : "Pin to top", () => {
			e.pinned = !e.pinned, ot(e), st();
		}, !1, "pin"), n(e.bookmarked ? "Remove bookmark from inbox" : "Bookmark to update feed", () => {
			e.bookmarked = !e.bookmarked;
		}, !1, "bookmark"), o.append(M("hr")), n("Copy link to update", () => {}, !0, "link", "Unavailable for local previews. Published update links require a backend."), o.append(M("hr")), n("Delete update", () => ct(e, t), !1, "trash"), pe(), A();
	}, lt = () => {
		j(), de(), E.replaceChildren(), r.querySelector(".mb-disc-empty").hidden = x.length > 0;
		for (let t of at()) {
			let n = M("article", "mb-disc-post"), r = M("div", "mb-disc-post-head"), i = M("div", "mb-disc-post-who"), a = M("span", "mb-disc-post-time", Ke(t.created));
			a.dataset.discTip = Ge(t.created), i.append(Xe(!0), M("strong", "", f.name), a), i.querySelector("strong").dataset.discTip = f.name;
			let s = M("div", "mb-disc-post-actions");
			s.append(Je("Set reminder", "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4\"/><circle cx=\"18\" cy=\"5\" r=\"4\" fill=\"white\"/><path d=\"M18 3v2l1 1\"/></svg>", (e) => et(t, e)), Je("More options", "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"currentColor\"><circle cx=\"5\" cy=\"12\" r=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"1.6\"/><circle cx=\"19\" cy=\"12\" r=\"1.6\"/></svg>", (e) => R(t, e))), r.append(i, s), n.append(r), S.set(t, n), ot(t);
			let l = M("div", "mb-disc-post-body mb-disc-content");
			l.append(...Array.from(t.content.childNodes, (e) => e.cloneNode(!0))), l.dir = t.direction || "";
			for (let e of l.querySelectorAll("a")) e.target = "_blank", e.rel = "noopener noreferrer";
			for (let e of l.querySelectorAll("[contenteditable]")) e.removeAttribute("contenteditable");
			for (let e of l.querySelectorAll(".mb-disc-check")) e.addEventListener("click", () => {
				let r = e.closest(".mb-disc-checkline").classList.toggle("is-done");
				e.textContent = r ? "✓" : "", e.setAttribute("aria-checked", String(r)), t.content.replaceChildren(...Array.from(l.childNodes, (e) => e.cloneNode(!0))), t.edited = Date.now();
				let i = n.querySelector(".mb-disc-post-meta"), a = i.querySelector(".mb-disc-post-edited");
				a || (a = M("span", "mb-disc-post-edited", "Edited"), i.append(a)), a.dataset.discTip = Ge(t.edited) + " by " + f.name;
			});
			if (n.append(l), t.files.length) {
				let e = M("div", "mb-disc-post-files");
				for (let n of t.files) e.append(M("span", "mb-disc-file-chip", n + " (not uploaded)"));
				n.append(e);
			}
			let u = M("div", "mb-disc-post-meta");
			if (t.reaction) {
				let e = Je("Remove " + t.reaction + " reaction", we(t.reaction) + " <span>1</span>", () => {
					t.reaction = "", lt();
				}, "mb-disc-reaction-count");
				e.dataset.discTip = f.name + " " + t.reaction, u.append(e);
			}
			if (t.reminder && u.append(M("span", "", "Reminder preview: " + Ge(t.reminder))), t.edited) {
				let e = M("span", "mb-disc-post-edited", "Edited");
				e.dataset.discTip = Ge(t.edited) + " by " + f.name, u.append(e);
			}
			n.append(u);
			let d = M("div", "mb-disc-post-bar"), p = M("div", "mb-disc-like-wrap"), g = Je(t.reaction ? "Remove reaction" : "Like", t.reaction ? `<span class="mb-disc-chosen-reaction">${we(t.reaction)}</span>` : "<svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M7 10v10H3V10zm0 9h11l3-8-2-2h-6l1-4-2-2-5 7\"/></svg><span>Like</span>", () => {
				t.reaction = t.reaction ? "" : "👍", lt();
			});
			g.setAttribute("aria-pressed", String(!!t.reaction));
			let _ = M("div", "mb-disc-reactions");
			for (let [e, n] of qe) _.append(Je(n, e, () => {
				t.reaction = t.reaction === e ? "" : e, lt();
			}));
			_.append(Je("More reactions", "<span class=\"mb-disc-more-reactions-icon\"><svg viewBox=\"0 0 20 20\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" aria-hidden=\"true\"><circle cx=\"10\" cy=\"10\" r=\"7.2\"/><path d=\"M10 6.4v7.2M6.4 10h7.2\" stroke-linecap=\"round\"/></svg></span>", (e) => {
				if (h === "reaction" && m === e && !o.hidden) j();
				else {
					ge("reaction", e, "mb-disc-reaction-menu"), e.closest(".mb-disc-like-wrap")?.classList.add("is-reaction-open");
					for (let [e, n] of Le[1][2]) o.append(N(e, () => P(() => {
						t.reaction = e, lt();
					}), { tip: n }));
					pe(), A();
				}
			})), p.append(g, _), d.append(p);
			let v = M("div", "mb-disc-reply-area"), y = M("div", "mb-disc-reply-composer"), b = M("textarea", "mb-disc-reply-input");
			b.placeholder = "Write a reply and mention others with @", b.setAttribute("aria-label", "Write a reply"), b.rows = 1, b.value = t.replyDraft || "";
			let x = M("div", "mb-disc-reply-footer"), C = M("div", "mb-disc-tools"), ee = M("div", "mb-disc-submit mb-disc-reply-submit");
			x.hidden = !0;
			let w = M("div", "mb-disc-reply-files"), T = () => {
				w.replaceChildren();
				for (let [e, n] of (t.replyFiles || []).entries()) {
					let r = M("span", "mb-disc-file-chip", n + " "), i = M("button", "", "×");
					i.type = "button", i.setAttribute("aria-label", "Remove " + n), i.onclick = () => {
						t.replyFiles.splice(e, 1), T();
					}, r.append(i), w.append(r);
				}
				w.hidden = !t.replyFiles?.length;
			};
			T();
			let D = () => {
				v.classList.add("is-active"), b.placeholder = "", x.hidden = !1;
			}, te = () => {
				b.value.trim() || t.replyFiles?.length || (v.classList.remove("is-active"), b.placeholder = "Write a reply and mention others with @", x.hidden = !0);
			}, O = (e) => {
				D(), b.focus({ preventScroll: !0 }), b.setRangeText(e, b.selectionStart, b.selectionEnd, "end"), t.replyDraft = b.value;
			}, k = (e, t, n) => Je(e, L(t), (e) => {
				D(), m === e && !o.hidden ? j() : n(e);
			}, "mb-disc-reply-tool");
			C.append(k("Mention", "mention", (e) => I(e, O)), k("Add file", "file", (e) => Te(e, (e) => {
				t.replyFiles = [...t.replyFiles || [], ...e], T();
			})), k("Add emoji", "emoji", (e) => Ve(e, O)));
			let ne = M("button", "mb-disc-reply-send", "Reply");
			ne.type = "button", ne.addEventListener("click", () => {
				(b.value.trim() || t.replyFiles?.length) && (t.replies.push({
					body: b.value.trim(),
					files: [...t.replyFiles || []],
					created: Date.now()
				}), t.replyDraft = "", t.replyFiles = [], lt());
			});
			let re = Je("Schedule reply", L("chevron", 14), (e) => {
				D(), m === e && !o.hidden ? j() : Ue(e, !0);
			}, "mb-disc-reply-schedule");
			ee.append(ne, re), x.append(C, ee), b.addEventListener("focus", D), b.addEventListener("input", () => {
				t.replyDraft = b.value;
			}), (b.value.trim() || t.replyFiles?.length) && D(), v.addEventListener("focusout", () => {
				c.setTimeout(() => {
					v.isConnected && !v.contains(e.activeElement) && !(m && v.contains(m)) && te();
				}, 0);
			}), v.addEventListener("mousedown", (e) => {
				e.target.closest(".mb-disc-reply-footer button") && e.preventDefault();
			}), v.addEventListener("mb-disc-collapse-reply", te), d.append(Je("Reply", "<svg width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><path d=\"m9 5-6 6 6 6v-4c7 0 10 3 12 6 0-8-5-10-12-10z\"/></svg><span>Reply</span>", () => {
				D(), b.focus();
			})), n.append(d);
			for (let e of t.replies) {
				let t = M("div", "mb-disc-post-reply");
				t.append(Xe());
				let r = M("div");
				r.append(M("strong", "", f.name), M("span", "mb-disc-post-time", " " + Ke(e.created)), M("p", "", e.body));
				for (let t of e.files || []) r.append(M("span", "mb-disc-file-chip", t + " (not uploaded)"));
				t.append(r), n.append(t);
			}
			y.append(b, w, x), v.append(Xe(), y), n.append(v), E.append(n);
		}
	}, ut = () => {
		(!te() && !x.length && !w || c.confirm("Discard this local discussion preview and unsaved drafts?")) && r.close();
	};
	i.addEventListener("focus", ne), i.addEventListener("click", ne), i.addEventListener("input", () => {
		ne(), ue(), oe(), O();
	}), i.addEventListener("keyup", oe), i.addEventListener("mouseup", oe), i.addEventListener("paste", (e) => {
		e.preventDefault(), le("insertText", e.clipboardData?.getData("text/plain") || "");
	}), i.addEventListener("drop", (e) => e.preventDefault()), r.addEventListener("pointerdown", (e) => {
		a.contains(e.target) || o.contains(e.target) || e.target.closest(".mb-disc-post-tool") || (j(), k());
	}), a.addEventListener("focusout", () => {
		c.setTimeout(() => {
			!a.contains(e.activeElement) && o.hidden && k();
		}, 0);
	}), e.addEventListener("selectionchange", oe), c.addEventListener("resize", pe), r.addEventListener("mousedown", (e) => {
		e.target.closest("[data-disc-command],.mb-disc-picker button") && (oe(), e.preventDefault());
	});
	let dt = (e) => !!(e && e.nodeType && (o.contains(e) || m?.closest(".mb-disc-like-wrap")?.contains(e))), ft = () => {
		h === "reaction" && (c.clearTimeout(y), y = c.setTimeout(() => {
			h === "reaction" && j();
		}, 220));
	};
	return r.addEventListener("pointerout", (e) => {
		h === "reaction" && dt(e.target) && !dt(e.relatedTarget) && ft();
	}), r.addEventListener("pointerover", (e) => {
		h === "reaction" && dt(e.target) && (c.clearTimeout(y), y = 0);
	}), r.addEventListener("pointerover", (e) => {
		if (u?.classList.contains("mb-disc-date-fields") && u.contains(e.target)) return;
		let t = e.target.closest("[data-disc-tip]");
		t !== u && (de(), fe(t));
	}), r.addEventListener("pointerout", (e) => {
		u && !u.contains(e.relatedTarget) && de();
	}), r.addEventListener("focusin", (e) => {
		let t = e.target.closest("[data-disc-tip]");
		t && fe(t);
	}), r.addEventListener("focusout", de), r.addEventListener("scroll", () => {
		de(), pe();
	}, !0), r.addEventListener("click", (e) => {
		if (!o.contains(e.target)) for (let t of r.querySelectorAll(".mb-disc-reply-area")) !t.contains(e.target) && !e.target.closest(".mb-disc-post-bar") && t.dispatchEvent(new c.Event("mb-disc-collapse-reply"));
	}, !0), r.addEventListener("click", (t) => {
		let n = t.target.closest(".mb-disc-check");
		if (n && i.contains(n)) {
			let e = n.closest(".mb-disc-checkline").classList.toggle("is-done");
			n.textContent = e ? "✓" : "", n.setAttribute("aria-checked", String(e));
			return;
		}
		let r = t.target.closest("[data-disc-command]");
		if (!r) {
			t.composedPath().includes(o) || (j(), a.contains(t.target) || k());
			return;
		}
		let s = r.dataset.discCommand;
		if (de(), s === "close") ut();
		else if (s === "email") He(r);
		else if (s === "post" && O(), r.getAttribute("aria-disabled") !== "true") {
			if (m === r && !o.hidden) j();
			else switch (ne(), j(), s) {
				case "post":
					it();
					break;
				case "mention":
					I(r);
					break;
				case "file":
					Te(r);
					break;
				case "format": {
					let e = ve();
					F(s, r, [
						[
							"Normal text",
							"p",
							!1,
							!e || e === "p" || e === "div"
						],
						[
							"Quote",
							"blockquote",
							!1,
							e === "blockquote"
						],
						[
							"Code",
							"pre",
							!1,
							e === "pre"
						],
						[
							"Header",
							"h2",
							!1,
							e === "h2"
						]
					], (e) => le("formatBlock", e));
					break;
				}
				case "color":
					xe(r);
					break;
				case "size":
					F(s, r, [
						16,
						18,
						24,
						32,
						36,
						48
					].map((e) => [e + "px", e]).concat([["Remove font size", null]]), (e) => {
						e === null ? (g = "inherit", le("fontSize", "7"), ue()) : (g = e, le("fontSize", "7"), ue());
					});
					break;
				case "align":
					F(s, r, [
						["Align left", "justifyLeft"],
						["Align Center", "justifyCenter"],
						["Align Right", "justifyRight"]
					], (e) => le(e));
					break;
				case "emoji":
					Ve(r);
					break;
				case "table": {
					let e = ye(), t = e?.closest("table");
					F(s, r, [
						[
							"Insert table",
							"insert",
							!!e
						],
						[
							"Insert row above",
							"above",
							!e
						],
						[
							"Insert row below",
							"below",
							!e
						],
						[
							"Insert column left",
							"left",
							!e
						],
						[
							"Insert column right",
							"right",
							!e
						],
						[
							"Add head",
							"head",
							!e || !!t?.tHead
						],
						[
							"Delete head",
							"unhead",
							!e || !t?.tHead
						],
						[
							"Delete column",
							"column",
							!e
						],
						[
							"Delete row",
							"row",
							!e
						],
						[
							"Delete table",
							"delete",
							!e
						]
					], be);
					break;
				}
				case "link": {
					let e = l?.startContainer, t = e?.nodeType === 1 ? e : e?.parentElement;
					F(s, r, [["Insert link", "insert"], [
						"Unlink",
						"unlink",
						!t?.closest("a")
					]], (e) => {
						if (e === "unlink") {
							le("unlink");
							return;
						}
						let t = c.prompt("Enter an https:// or http:// link");
						if (t) try {
							let e = new URL(t);
							if (!["http:", "https:"].includes(e.protocol)) return;
							ce(), c.getSelection()?.isCollapsed ? le("insertHTML", `<a href="${we(e.href)}">${we(e.href)}</a>`) : le("createLink", e.href);
						} catch {}
					});
					break;
				}
				case "direction":
					F(s, r, [[
						"Left to Right",
						"ltr",
						!1,
						i.dir !== "rtl"
					], [
						"Right to Left",
						"rtl",
						!1,
						i.dir === "rtl"
					]], (e) => {
						i.dir = e, ce();
					});
					break;
				case "checklist": {
					le("insertHTML", "<div class=\"mb-disc-checkline\"><span class=\"mb-disc-check\" contenteditable=\"false\" tabindex=\"0\" role=\"checkbox\" aria-checked=\"false\"></span><span class=\"mb-disc-checktext\" data-disc-new-task>​</span></div><p><br></p>");
					let t = i.querySelector("[data-disc-new-task]");
					if (t) {
						t.removeAttribute("data-disc-new-task");
						let n = e.createRange();
						n.selectNodeContents(t), n.collapse(!1);
						let r = c.getSelection();
						r.removeAllRanges(), r.addRange(n), oe();
					}
					break;
				}
				case "schedule":
					Ue(r);
					break;
				default: le(s);
			}
		}
	}), r.addEventListener("keydown", (e) => {
		(e.key === " " || e.key === "Enter") && e.target.matches(".mb-disc-check") && (e.preventDefault(), e.target.click());
	}), r.addEventListener("cancel", (e) => {
		if (e.preventDefault(), o.hidden) ut();
		else {
			let e = m?.closest(".mb-disc-reply-area");
			j(), e ? e.querySelector("textarea")?.focus() : ce();
		}
	}), r.addEventListener("close", () => {
		C?.open && C.close(), ee?.open && ee.close(), b.abort(), c.clearTimeout(y), e.removeEventListener("selectionchange", oe), c.removeEventListener("resize", pe), c.visualViewport?.removeEventListener("resize", A), c.visualViewport?.removeEventListener("scroll", A), he?.disconnect(), Qe?.disconnect(), me && c.cancelAnimationFrame(me), r.remove();
	}, { once: !0 }), r.showModal(), r.querySelector("[data-disc-command=\"close\"]").focus(), de(), r;
}
// frontend/board/collaboration/people.js
var Ve = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i, He = (e, t) => typeof e == "string" && Ve.test(e) && e.split("/")[0].toLowerCase() === t.toLowerCase() ? e : null;
function Ue(e = globalThis.document) {
	if (!e || e.__apsBoardQuickActionsInstalled) return;
	e.__apsBoardQuickActionsInstalled = !0;
	let t = e.defaultView, n = null, r = null, i = null, a = () => (n || !e.body || (n = e.createElement("div"), n.className = "aps-board-quick-tooltip", n.hidden = !0, n.setAttribute("role", "tooltip"), e.body.append(n)), n), o = () => {
		i?.disconnect(), i = null, n && (n.removeAttribute("data-column-description"), n.matches(":popover-open") && n.hidePopover(), n.removeAttribute("popover"), n.hidden = !0, n.removeAttribute("data-visible")), r = null;
	}, s = (n) => {
		let s = n?.dataset?.apsBoardTip;
		if (!s || !e.body) return;
		r = n;
		let c = a();
		i?.disconnect(), i = null;
		let l = n.classList.contains("mb118-column-info");
		c.toggleAttribute("data-column-description", l), l && t?.MutationObserver && (i = new t.MutationObserver(() => {
			r === n && !n.isConnected && o();
		}), i.observe(e.body, {
			childList: !0,
			subtree: !0
		})), c.textContent = s, c.hidden = !1, c.setAttribute("data-visible", ""), n.closest(".mb91-list:popover-open,.mb126-group-submenu:popover-open") ? (c.setAttribute("popover", "manual"), c.matches(":popover-open") || c.showPopover()) : c.hasAttribute("popover") && (c.matches(":popover-open") && c.hidePopover(), c.removeAttribute("popover"));
		let u = n.getBoundingClientRect(), d = c.getBoundingClientRect(), f = u.left + (u.width - d.width) / 2, p = u.bottom + 10, m = "bottom";
		(n.dataset.apsBoardTipSide === "top" || n.classList.contains("mb-board-options-trigger") || n.closest(".board-customize-toolbar") || p + d.height + 8 > t.innerHeight) && u.top - d.height - 10 >= 8 && (p = u.top - d.height - 10, m = "top"), n.dataset.apsBoardTipSide === "right" && u.right + d.width + 10 <= t.innerWidth - 8 && (f = u.right + 10, p = Math.max(8, Math.min(u.top + (u.height - d.height) / 2, t.innerHeight - d.height - 8)), m = "right"), n.dataset.apsBoardTipSide === "left" && u.left - d.width - 10 >= 8 && (f = u.left - d.width - 10, p = Math.max(8, Math.min(u.top + (u.height - d.height) / 2, t.innerHeight - d.height - 8)), m = "left"), f = Math.max(8, Math.min(f, t.innerWidth - d.width - 8)), c.style.left = `${Math.round(f)}px`, c.style.top = `${Math.round(p)}px`, c.dataset.side = m, c.style.setProperty("--quick-tip-arrow", Math.max(8, Math.min(d.width - 8, u.left + u.width / 2 - f)) + "px");
	};
	e.addEventListener("pointerover", (e) => {
		if (e.pointerType === "touch") return;
		let t = e.target.closest?.("[data-aps-board-tip]");
		t ? (r !== t || n?.hidden || n?.textContent !== t.dataset.apsBoardTip) && s(t) : r && !e.target.closest?.(".aps-board-quick-tooltip") && o();
	}, !0), e.addEventListener("pointerout", (e) => {
		let t = e.target.closest?.("[data-aps-board-tip]");
		t && (!e.relatedTarget || !t.contains(e.relatedTarget) && !e.relatedTarget.closest?.(".aps-board-quick-tooltip")) && o();
	}, !0), e.addEventListener("focusin", (e) => {
		let t = e.target.closest?.("[data-aps-board-tip]");
		t && s(t);
	}, !0), e.addEventListener("focusout", (e) => {
		e.target.closest?.("[data-aps-board-tip]") && o();
	}, !0), e.addEventListener("scroll", o, !0), e.addEventListener("keydown", (t) => {
		if (t.key === "Escape") {
			if (o(), t.target.closest?.(".mb91-select.is-open")) return;
			for (let t of e.querySelectorAll("details[name=\"mb-board-toolbar\"][open]")) t.open = !1;
		}
	}, !0), t?.addEventListener("resize", () => {
		r && s(r);
	}), e.addEventListener("click", (t) => {
		for (let n of e.querySelectorAll("details[name=\"mb-board-toolbar\"][open]")) (!n.contains(t.target) || t.target.closest?.("[data-action]")) && (n.open = !1);
		let n = t.target.closest?.(".mb118-column-info");
		n ? s(n) : ((t.target.closest?.("[data-aps-board-tip]") || r?.classList.contains("mb118-column-info")) && o(), t.target.closest?.("[data-aps-board-local=\"discussion\"]") && Be(e));
	}, !0);
}
Ue();
// frontend/member-avatars.js
var We = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, Ge = Object.freeze({
	workspaceId: null,
	paths: /* @__PURE__ */ new Map()
});
function Ke(e) {
	let t = String(e ?? "").trim(), n = t.startsWith("cloud:") ? t.slice(6) : t;
	return We.test(n) ? n.toLowerCase() : null;
}
function qe(e, { workspaceId: t = Ge.workspaceId } = {}) {
	let n = Ke(e);
	return n && t === Ge.workspaceId && Ge.paths.get(n) || null;
}
function Je(e) {
	return String(e || "").replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((e) => Array.from(e)[0].toUpperCase()).join("") || "?";
}
// frontend/apps/TimeTracker/time-tracker-late-policy.js
var Ye = Object.freeze({
	standard: Object.freeze({
		label: "Standard",
		detail: "Late after 8:00 AM",
		cutoffMinutes: 480
	}),
	extended: Object.freeze({
		label: "Extended",
		detail: "Late after 10:00 AM (no deduction)",
		cutoffMinutes: 600
	}),
	flexible: Object.freeze({
		label: "Flexible",
		detail: "Never late",
		cutoffMinutes: null
	})
});
new Set(Object.keys(Ye));
var Xe = null, Ze = (e) => String(e || "").replace(/^cloud:/, ""), Qe = (e) => {
	let t = /* @__PURE__ */ new Date(e + "T00:00:00Z");
	return t.setUTCDate(t.getUTCDate() - 1), t.toISOString().slice(0, 10);
};
function $e(e, t = Xe) {
	return t?.byUser.get(Ze(e))?.rule || "standard";
}
function et(e, t = Xe) {
	return Ye[$e(e, t)].cutoffMinutes;
}
function tt(e, t, n = Xe) {
	let r = $e(e, n);
	if (r === "flexible") return null;
	if (r === "extended") return 600;
	let i = re(t);
	return i && n?.otDays.has(Ze(e) + "|" + Qe(i)) ? 600 : 480;
}
function nt(e, t, n = Xe) {
	let r = ne(t);
	if (r === null) return "Unknown";
	let i = et(e, n);
	return i === null ? "Flexible" : r > i ? "Late" : "On time";
}
function rt(e) {
	let t = Date.parse(e);
	if (!Number.isFinite(t)) return null;
	let n = 324e5, r = t + n;
	for (let e = 0; e < 4; e++) {
		let e = n - ie(t, r);
		if (e <= 0) break;
		r += e;
	}
	return r;
}
function it(e, t, n = Xe) {
	let r = rt(t);
	if (r === null) return null;
	if ($e(e, n) !== "standard") return r;
	let i = ne(t), a = Date.parse(re(t) + "T00:00:00+08:00");
	if (i <= 480) return a + ((i <= 360 ? 360 : i <= 420 ? 420 : 480) + 600) * 6e4;
	let o = tt(e, t, n);
	return i <= o || i >= o + 600 ? r : Math.min(r, a + (o + 600) * 6e4);
}
function at(e, t, n = Xe) {
	let r = Date.parse(t);
	if (!Number.isFinite(r)) return null;
	if ($e(e, n) !== "standard") return r;
	let i = ne(t);
	return i > 480 ? r : Date.parse(re(t) + "T00:00:00+08:00") + (i <= 360 ? 360 : i <= 420 ? 420 : 480) * 6e4;
}
// frontend/time-tracker-overview.js
var ot = (e) => {
	let t = new Date(e), n = Number(new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Manila",
		hour: "2-digit",
		hourCycle: "h23"
	}).format(t));
	return {
		greeting: n < 12 ? "Good morning," : n < 17 ? "Good afternoon," : "Good evening,",
		day: new Intl.DateTimeFormat("en-US", {
			timeZone: "Asia/Manila",
			weekday: "long",
			month: "long",
			day: "numeric"
		}).format(t),
		hours: String(n % 12 || 12).padStart(2, "0"),
		minutes: new Intl.DateTimeFormat("en-GB", {
			timeZone: "Asia/Manila",
			minute: "2-digit"
		}).format(t).padStart(2, "0"),
		seconds: new Intl.DateTimeFormat("en-GB", {
			timeZone: "Asia/Manila",
			second: "2-digit"
		}).format(t).padStart(2, "0"),
		period: new Intl.DateTimeFormat("en-US", {
			timeZone: "Asia/Manila",
			hour: "numeric",
			hour12: !0
		}).formatToParts(t).find((e) => e.type === "dayPeriod")?.value || "AM"
	};
}, st = Object.freeze([
	"System Admin",
	"IT Administrator",
	"HR"
]), ct = (e) => new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23"
}).formatToParts(new Date(e)).reduce((e, t) => (e[t.type] = t.value, e), {}), R = (e) => {
	let t = ct(e);
	return t.year + "-" + t.month + "-" + t.day;
};
[...D];
function lt(e = [], { search: t = "", location: n = "all", department: r = "all", status: i = "all", sort: a = "newest" } = {}) {
	let o = String(t).toLowerCase().trim();
	return e.filter((e) => (n === "all" || e.location === n) && (r === "all" || e.department === r) && (i === "all" || i === "Late" && e.lateMinutes > 0 || e.status === i) && (!o || [
		e.name,
		e.department,
		e.location,
		e.id
	].some((e) => String(e).toLowerCase().includes(o)))).sort((e, t) => a === "oldest" ? Date.parse(e.clockIn) - Date.parse(t.clockIn) : Date.parse(t.clockIn) - Date.parse(e.clockIn));
}
Object.freeze({
	search: "",
	status: "all",
	start: "",
	end: "",
	ownerId: ""
}), Object.freeze([
	[
		"2026-01-01",
		"New Year’s Day",
		"regular"
	],
	[
		"2026-02-17",
		"Chinese New Year",
		"special"
	],
	[
		"2026-02-25",
		"EDSA People Power Revolution Anniversary",
		"working"
	],
	[
		"2026-04-02",
		"Maundy Thursday",
		"regular"
	],
	[
		"2026-04-03",
		"Good Friday",
		"regular"
	],
	[
		"2026-04-04",
		"Black Saturday",
		"special"
	],
	[
		"2026-04-09",
		"Araw ng Kagitingan",
		"regular"
	],
	[
		"2026-05-01",
		"Labor Day",
		"regular"
	],
	[
		"2026-06-12",
		"Independence Day",
		"regular"
	],
	[
		"2026-08-21",
		"Ninoy Aquino Day",
		"special"
	],
	[
		"2026-08-31",
		"National Heroes Day",
		"regular"
	],
	[
		"2026-11-01",
		"All Saints’ Day",
		"special"
	],
	[
		"2026-11-02",
		"All Souls’ Day",
		"special"
	],
	[
		"2026-11-30",
		"Bonifacio Day",
		"regular"
	],
	[
		"2026-12-08",
		"Feast of the Immaculate Conception of Mary",
		"special"
	],
	[
		"2026-12-24",
		"Christmas Eve",
		"special"
	],
	[
		"2026-12-25",
		"Christmas Day",
		"regular"
	],
	[
		"2026-12-30",
		"Rizal Day",
		"regular"
	],
	[
		"2026-12-31",
		"Last Day of the Year",
		"special"
	]
].map(([e, t, n]) => Object.freeze({
	day: e,
	name: t,
	type: n
})));
// frontend/apps/TimeTracker/time-tracker-manual-attendance.js
var ut = Object.freeze([
	"Office-Base Duty",
	"Offsite (Home)",
	"Local Field Works",
	"Out of Town Assignment",
	"International Field Assignments"
]), dt = /^\d{4}-\d{2}-\d{2}$/, ft = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
});
function pt(e = /* @__PURE__ */ new Date()) {
	let t = Object.fromEntries(ft.formatToParts(e).map((e) => [e.type, e.value]));
	return t.year + "-" + t.month + "-" + t.day;
}
function mt(e) {
	if (typeof e != "string" || !dt.test(e)) return !1;
	let t = /* @__PURE__ */ new Date(e + "T00:00:00Z");
	return Number.isFinite(t.getTime()) && t.toISOString().slice(0, 10) === e;
}
function ht(e, t = /* @__PURE__ */ new Date()) {
	if (!mt(e)) return {
		allowed: !1,
		activeAllowed: !1,
		historicalAllowed: !1,
		defaultStatus: null
	};
	let n = pt(t);
	if (e > n) return {
		allowed: !1,
		activeAllowed: !1,
		historicalAllowed: !1,
		defaultStatus: null
	};
	let r = e === n;
	return {
		allowed: !0,
		activeAllowed: r,
		historicalAllowed: !0,
		defaultStatus: r ? "active" : "completed"
	};
}
// frontend/apps/TimeTracker/time-tracker-manual-attendance-ui.js
function gt({ editor: e, now: t = /* @__PURE__ */ new Date() } = {}) {
	if (e?.mode !== "manual") return null;
	let n = pt(t), r = e.draft || {}, i = r.date || n, a = ht(i, t), o = a.allowed ? r.status === "completed" && a.historicalAllowed || r.status === "active" && a.activeAllowed ? r.status : a.defaultStatus : "active", s = o === "completed", c = s && r.clockOutMode || "standard", l = r.location || ut[0], u = l === "Offsite (Home)", d = e.capability || {}, f = d.activeReady === !0, p = d.historicalReady === !0;
	return {
		today: n,
		d: r,
		date: i,
		policy: a,
		status: o,
		completed: s,
		clockOutMode: c,
		location: l,
		offsite: u,
		capability: d,
		activeReady: f,
		historicalReady: p,
		ready: e.signedCreateReady === !0 && !e.uncertain && (s ? p : f),
		warning: e.uncertain ? "Save confirmation uncertain. Refresh the Log before retrying." : s && !p ? "Historical attendance service is not verified. Saving is disabled." : !s && !f ? "Automatic clock-out scheduler is not active or could not be verified. Today’s active manual clock-in is disabled; past-date corrections remain available." : "",
		employee: r.employeeType && r.employeeId ? r.employeeType + ":" + r.employeeId : "",
		policyText: a.activeAllowed ? s ? "Times are in Philippine Time. A completed log for today records a shift that has already ended; the employee cannot clock in again today." : "Times are in Philippine Time. An active clock-in appears on the employee’s Clock and closes automatically after 9 credited hours (plus any approved overtime)." : a.historicalAllowed ? "Times are in Philippine Time. Past dates create completed historical records. Historical records never enter today’s auto-clockout queue." : "Select today or a past Philippine date. Future dates are not permitted."
	};
}
// frontend/time-tracker-offsite-note.js
var _t = "Offsite (Home)", vt = /* @__PURE__ */ new Set(["asenagan@watchdogautomation.com.ph", "mvasquez@watchdogautomation.com.ph"]), yt = /* @__PURE__ */ new Set(["df04e803-faed-4ee1-bf9b-4e32884e90a4", "5655922e-bb42-45e4-bf8b-348a0bf77f3a"]);
function bt(e, t, n) {
	if (e !== _t) return !1;
	let r = typeof t == "string" ? t.trim().toLowerCase() : "";
	if (r) return !vt.has(r);
	let i = typeof n == "string" ? n.trim().toLowerCase() : "";
	return !yt.has(i);
}
Object.freeze({
	weekOffset: 0,
	from: "",
	to: "",
	status: "Today",
	search: "",
	sort: "newest"
}), Object.freeze([
	"Today",
	"All",
	"Submitted",
	"Approved",
	"Rejected"
]);
var xt = (e) => "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\">" + e + "</svg>";
Object.freeze({
	"tt-ot-approve": xt("<path d=\"M20 6 9 17l-5-5\"/>"),
	"tt-ot-reject": xt("<path d=\"M18 6 6 18M6 6l12 12\"/>"),
	"tt-ot-place-request": xt("<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>"),
	"tt-ot-edit-request": xt("<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z\"/>"),
	"tt-ot-edit": xt("<path d=\"M3 12a9 9 0 0 1 15.5-6.2L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-15.5 6.2L3 16\"/><path d=\"M3 21v-5h5\"/>"),
	"tt-ot-delete": xt("<path d=\"M3 6h18\"/><path d=\"M8 6V4h8v2\"/><path d=\"M19 6l-1 14H6L5 6\"/><path d=\"M10 11v6M14 11v6\"/>"),
	"tt-ot-withdraw": xt("<path d=\"M3 6h18\"/><path d=\"M8 6V4h8v2\"/><path d=\"M19 6l-1 14H6L5 6\"/><path d=\"M10 11v6M14 11v6\"/>")
});
// frontend/organization/department-directory.js
function St(e) {
	return typeof e == "string" && e === e.trim() && e.length >= 2 && e.length <= 60 && !/[\u0000-\u001f\u007f]/.test(e);
}
// frontend/time-tracker-team.js
var Ct = Object.freeze([
	"System Admin",
	"HR",
	"Supervisor",
	"Finance",
	"IT Administrator",
	"OJT",
	"Employee"
]);
Object.freeze([
	"HR",
	"Materials and Logistics",
	"Engineering",
	"Finance and Accounting",
	"Sales and Marketing",
	"Information Technology",
	"General Administration",
	"OJT"
]);
function wt(e) {
	return St(e);
}
[...Ct];
// frontend/apps/TimeTracker/time-tracker-ojt.js
function Tt(e) {
	switch (e) {
		case "nine_credited_hours": return "Automatic – Nine credited hours";
		case "approved_overtime": return "Automatic – Approved overtime";
		case "intern": return "Manual – Intern";
		case "administrator": return "Manual – Administrator";
		default: return "Unknown – Historical record without sufficient provenance";
	}
}
ye.timetracker, Object.freeze([
	"map",
	"geofence",
	"trail",
	"accuracy",
	"trends"
]);
// frontend/time-tracker-native.js
var Et = Object.freeze([
	"System Admin",
	"IT Administrator",
	"HR",
	"Supervisor",
	"Finance",
	"OJT",
	"Employee"
]);
Object.freeze([
	"Supervisor",
	"HR",
	"System Admin"
]), Object.freeze([
	"System Admin",
	"IT Administrator",
	"HR",
	"Supervisor",
	"Finance",
	"Employee",
	"OJT"
]), Object.freeze(Et.filter((e) => !st.includes(e)));
var Dt = Object.freeze({
	version: "1.0",
	standardClockInMinutes: 480,
	unpaidBreakStartMinutes: 720,
	unpaidBreakEndMinutes: 780,
	requiredWorkMs: 324e5
}), Ot = (e) => {
	throw Error(e);
}, kt = (e) => typeof e == "string" && Number.isFinite(Date.parse(e));
Object.freeze(["System Admin", "HR"]);
function At(e = [], t = /* @__PURE__ */ new Date()) {
	let n = new Date(new Date(t).getTime() + O).toISOString().slice(0, 10);
	return (Array.isArray(e) ? e : []).find((e) => e?.adminRecorded === !0 && kt(e.clockIn) && new Date(Date.parse(e.clockIn) + 288e5).toISOString().slice(0, 10) === n) || null;
}
function jt(e, t = "all", n = /* @__PURE__ */ new Date()) {
	[
		"all",
		"today",
		"week",
		"month"
	].includes(t) || Ot("Unsupported report period");
	let r = new Date(n);
	Number.isFinite(r.getTime()) || Ot("Invalid report date");
	let i = null;
	if (t !== "all") {
		let e = new Date(r.getTime() + O);
		i = Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()) - O, t === "week" && (i -= (e.getUTCDay() + 6) % 7 * 864e5), t === "month" && (i = Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), 1) - O);
	}
	return (e || []).filter((e) => kt(e.clockIn) && (i === null || Date.parse(e.clockIn) >= i && Date.parse(e.clockIn) <= r.getTime()));
}
// frontend/time-tracker-record-management.js
function Mt(e = []) {
	if (!Array.isArray(e)) return [];
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		let e = typeof r == "string" ? r : r?.name;
		if (!wt(e)) continue;
		let i = e.toLowerCase();
		t.has(i) || (t.add(i), n.push(e));
	}
	return n;
}
function Nt(e) {
	if (typeof e != "string" || !Number.isFinite(Date.parse(e))) return "";
	let t = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23"
	}).formatToParts(new Date(e)).reduce((e, t) => (e[t.type] = t.value, e), {});
	return `${t.year}-${t.month}-${t.day}T${t.hour}:${t.minute}`;
}
function Pt(e) {
	let t = String(e ?? "").trim(), n = /^\d{4}-\d{2}-\d{2}T/.test(t) ? t : E(t);
	if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(n)) throw Error("Enter a valid Philippine date and time.");
	let r = /* @__PURE__ */ new Date(`${n}:00+08:00`);
	if (!Number.isFinite(r.getTime()) || Nt(r.toISOString()) !== n) throw Error("Enter a valid Philippine date and time.");
	return r.toISOString();
}
var Ft = (e) => e?.clockOut && typeof e.clockOut == "object" && typeof e.clockOut.timestamp == "string" && Number.isFinite(Date.parse(e.clockOut.timestamp)), It = (e) => String(e?.ownerId || "").replace(/^cloud:/, "");
function Lt({ editor: e, directory: t = [], departments: n = [] } = {}) {
	if (!e) return null;
	let r = e.mode === "bulk", i = r ? null : e.records?.[0] || null, a = It(i), o = Mt(Array.isArray(e.departments) ? e.departments : n), s = String(i?.clockIn?.department ?? "").trim(), c = o.map((e) => ({
		value: e,
		label: e
	}));
	!r && s && !o.includes(s) && c.push({
		value: s,
		label: s + " (current record)"
	});
	let l = o.length === 0, u = [...t.map((e) => ({
		value: e.id,
		label: e.displayName || e.display_name || "Workforce member"
	}))];
	i && a && !u.some((e) => e.value === a) && u.push({
		value: a,
		label: i.ownerName || i.name || "Current employee"
	});
	let d = D.map((e) => ({
		value: e,
		label: e
	})), f = Ft(i) ? "Completed" : "Active", p = Number.isSafeInteger(i?.creditedMsOverride) ? "manual" : "auto", m = Number.isSafeInteger(i?.creditedMsOverride) ? i.creditedMsOverride : i?.clockOut?.timestamp ? ie(i.clockIn?.timestamp, i.clockOut.timestamp) : null;
	return {
		bulk: r,
		record: i,
		currentEmployee: a,
		departmentNames: o,
		currentDepartment: s,
		departmentItems: c,
		departmentCatalogUnavailable: l,
		employeeItems: u,
		locationItems: d,
		status: f,
		durationMode: p,
		hours: m === null ? "" : v(m),
		reasonLabel: r ? "Reason for bulk correction" : "Reason for correction",
		recordName: i?.ownerName || i?.name || "Selected employee",
		recordMeta: [
			i?.department || "Unassigned department",
			i?.clockIn?.location || "Unspecified location",
			i?.clockIn?.timestamp ? Nt(i.clockIn.timestamp).replace("T", " ") : "Time unavailable"
		].join(" · ")
	};
}
function Rt(e, t, n = /* @__PURE__ */ new Date()) {
	let r = String(e.get("clockOutAt") ?? "").trim(), i = /^(0?[1-9]|1[0-2]):([0-5]\d)(?::([0-5]\d))?\s*(AM|PM)$/i.exec(r), a = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(r);
	if (!i && !a) throw Error("Enter a valid Philippine clock-out time (hh:mm:ss AM/PM).");
	let o = i ? Number(i[1]) % 12 + (i[4].toUpperCase() === "PM" ? 12 : 0) : Number(a[1]), s = (i || a)[2], c = Number((i || a)[3] || 0), l = typeof t?.clockIn == "string" ? t.clockIn : t?.clockIn?.timestamp, u = Date.parse(l);
	if (!Number.isFinite(u) || t?.clockOut) throw Error("The session must still be active.");
	let d = String(e.get("clockOutDate") ?? "").trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw Error("Choose a valid Philippine clock-out date.");
	let f = Pt(d + "T" + String(o).padStart(2, "0") + ":" + s), p = Date.parse(f) + c * 1e3, m = new Date(n).getTime();
	if (!Number.isFinite(m) || p < u || p > m) throw Error("Clock-out must be at or after clock-in and not in the future.");
	if (p > u + 31968e6) throw Error("Clock-out exceeds the supported attendance window.");
	return Object.freeze({
		patch: Object.freeze({ clockOutAt: new Date(p).toISOString() }),
		reason: "Administrative manual clock-out"
	});
}
function zt(e) {
	let t = Date.parse(e);
	if (!Number.isFinite(t)) return null;
	let n = Math.ceil(t / 1e3), r = n + 172800;
	for (; n < r;) {
		let e = Math.floor((n + r) / 2);
		ie(t, e * 1e3) >= 324e5 ? r = e : n = e + 1;
	}
	return (/* @__PURE__ */ new Date(n * 1e3)).toISOString();
}
function Bt(e, t, n = /* @__PURE__ */ new Date()) {
	let r = typeof t?.clockIn == "string" ? t.clockIn : t?.clockIn?.timestamp;
	try {
		let i = Rt(e, t, n).patch.clockOutAt, a = Date.parse(i) - Date.parse(r), o = ie(r, i);
		return {
			valid: !0,
			elapsed: v(a),
			unpaid: v(a - o),
			credited: v(o),
			message: o < 324e5 ? "Below nine credited hours. Confirm the actual end of work." : o >= 32401e3 ? "Above nine credited hours. Verify any overtime before saving." : "Nine-hour shift reached."
		};
	} catch (e) {
		return {
			valid: !1,
			elapsed: "—",
			unpaid: "—",
			credited: "—",
			message: e.message
		};
	}
}
// frontend/time-tracker-log.js
var Vt = (e) => typeof e == "string" && Number.isFinite(Date.parse(e)), Ht = (e) => Array.isArray(e) ? e.filter((e) => e && Vt(e.clockIn)) : [];
function Ut(e) {
	if (e?.status !== "VERIFIED_READ") return [];
	let t = e.sharedRead?.log?.rows || e.log?.rows || e.records || [], n = ["System Admin", "IT Administrator"].includes(e.access?.moduleRole) ? e.ojtAdminAttendance?.records : e.sharedRead?.internAttendance || e.ojtSharedAttendance;
	if (!Array.isArray(n)) return t;
	let r = n.filter((e) => e && typeof e.id == "string" && typeof e.internId == "string" && typeof e.name == "string" && Vt(e.clockIn) && (e.clockOut === null || Vt(e.clockOut))).map((e) => Object.freeze({
		id: "ojt:" + e.id,
		ownerId: "ojt:" + e.internId,
		name: e.name,
		clockIn: e.clockIn,
		clockOut: e.clockOut,
		department: "OJT",
		clockOutBasis: e.clockOut ? Tt(e.closureMethod) : "",
		location: D.includes(e.location) ? e.location : "Unspecified",
		status: e.clockOut ? "Completed" : "Active",
		classification: nt("ojt:" + e.internId, e.clockIn),
		workNote: typeof e.workNote == "string" ? e.workNote.slice(0, 500) : "",
		creditedMs: e.clockOut ? ie(e.clockIn, e.clockOut) : null,
		revision: Number.isSafeInteger(Number(e.revision)) ? Number(e.revision) : null,
		isOjt: !0
	}));
	return [...t, ...r];
}
var Wt = (e) => Vt(e) ? x(e) : "—", Gt = (e) => new Intl.DateTimeFormat("en-PH", {
	timeZone: "Asia/Manila",
	weekday: "long",
	year: "numeric",
	month: "long",
	day: "numeric"
}).format(new Date(e)), z = Object.freeze({
	search: "",
	period: "all",
	status: "all",
	location: "all",
	department: "all",
	sort: "newest",
	employeeId: null,
	view: "all",
	start: "",
	end: "",
	date: ""
});
Object.freeze({
	...z,
	view: "today"
});
var Kt = [
	["all", "All dates"],
	["today", "Today"],
	["last7", "Last 7 days"],
	["week", "This week"],
	["month", "This month"],
	["custom", "Custom range"]
], qt = [
	["all", "All statuses"],
	["Active", "Active"],
	["Completed", "Completed"],
	["Late", "Late"],
	["Administrative closure", "Administrative closure"]
], Jt = [["newest", "Newest first"], ["oldest", "Oldest first"]], Yt = (e) => [
	e.name,
	e.location,
	e.department,
	e.classification,
	e.status,
	R(e.clockIn),
	Wt(e.clockIn),
	e.manualEntry ? "manual entry " + e.manualEntry.addedByName : ""
].map((e) => String(e ?? "").toLocaleLowerCase()).join(" ");
function Xt(e = [], t = {}, n = /* @__PURE__ */ new Date()) {
	let r = {
		...z,
		...t
	}, i = Kt.some(([e]) => e === r.period) ? r.period : "all", a = jt(Ht(e), ["last7", "custom"].includes(i) ? "all" : i, n), o = R(n), s = R(/* @__PURE__ */ new Date(new Date(n).getTime() - 5184e5));
	i === "last7" && (a = a.filter((e) => R(e.clockIn) >= s && Date.parse(e.clockIn) <= new Date(n).getTime())), i === "custom" && (a = a.filter((e) => r.start && r.end && R(e.clockIn) >= r.start && R(e.clockIn) <= r.end));
	let c = String(r.search ?? "").toLocaleLowerCase().trim().slice(0, 120);
	return a = a.filter((e) => (!r.date || R(e.clockIn) === r.date) && (!r.employeeId || e.ownerId === "cloud:" + r.employeeId) && (r.department === "all" || (e.department || "Unassigned") === r.department) && (r.view === "all" || (r.view === "today" ? R(e.clockIn) === o : e.status === r.view)) && (r.location === "all" || e.location === r.location) && (r.status === "all" || (r.status === "Late" ? e.classification === "Late" : r.status === "Administrative closure" ? e.classification === "Administrative closure" : e.status === r.status)) && (!c || Yt(e).includes(c))), [...a].sort((e, t) => r.sort === "oldest" ? Date.parse(e.clockIn) - Date.parse(t.clockIn) : Date.parse(t.clockIn) - Date.parse(e.clockIn));
}
function Zt(e = [], t = /* @__PURE__ */ new Date()) {
	let n = Ht(e), r = R(t), i = n.filter((e) => R(e.clockIn) === r).length;
	return Object.freeze({
		sessions: n.length,
		people: new Set(n.map((e) => e.ownerId || e.name || "Signed member")).size,
		today: i,
		historical: n.length - i,
		completed: n.filter((e) => e.status === "Completed").length,
		active: n.filter((e) => e.status === "Active").length,
		late: n.filter((e) => e.classification === "Late").length,
		creditedMs: n.reduce((e, t) => e + (t.status === "Completed" && Number.isFinite(t.creditedMs) && t.creditedMs >= 0 ? t.creditedMs : 0), 0)
	});
}
var Qt = (e) => Vt(e) ? C(e) : "—", $t = v, en = (e, t) => t ? Math.round(100 * e / t) : 0, tn = (e) => "tt-log-width-" + Math.max(0, Math.min(100, Math.round(e / 5) * 5)), nn = (e, t) => e.status === "Active" ? Math.max(0, Date.parse(t) - Date.parse(e.clockIn)) : 0, rn = [
	["Office-Base Duty", "office"],
	["Offsite (Home)", "offsite"],
	["Local Field Works", "local"],
	["Out of Town Assignment", "outtown"],
	["International Field Assignments", "international"]
];
function an(e) {
	let t = e.length, n = rn.map(([t, n]) => ({
		location: t,
		color: n,
		count: e.filter((e) => e.location === t).length
	})), r = e.filter((e) => !D.includes(e.location)).length;
	return r && n.push({
		location: "Unspecified",
		color: "other",
		count: r
	}), {
		total: t,
		buckets: n
	};
}
function on(e, t) {
	let n = R(t), r = e.filter((e) => R(e.clockIn) === n), i = r.filter((e) => e.classification === "On time").length, a = r.filter((e) => e.classification === "Late").length, o = r.filter((e) => e.status === "Active").length, s = r.filter((e) => e.status === "Active" && nn(e, t) >= 504e5).length, c = r.length;
	return {
		total: c,
		items: [
			[
				"✓",
				"Before 8 AM",
				i,
				en(i, c),
				"green"
			],
			[
				"◷",
				"Late Today",
				a,
				en(a, c),
				"orange"
			],
			[
				"⌁",
				"Still Working",
				o,
				en(o, c),
				"green"
			],
			[
				"△",
				"No Time-Out",
				"—",
				null,
				"orange"
			],
			[
				"✎",
				"Manual Edits",
				"—",
				null,
				"neutral"
			],
			[
				"⚡",
				"Stagnant (14h+)",
				s,
				en(s, c),
				"red"
			]
		]
	};
}
function sn(e, t) {
	let n = R(t), r = e.filter((e) => R(e.clockIn) === n), i = r.filter((e) => e.status === "Active").length, a = r.filter((e) => e.status === "Completed").length, o = r.filter((e) => e.location === "Office-Base Duty").length, s = r.filter((e) => e.classification === "Late").length, c = r.reduce((e, t) => e + (Number.isFinite(t.creditedMs) ? t.creditedMs : 0), 0);
	return {
		cards: [
			["TOTAL", r.length],
			["ACTIVE", i],
			["ON-SITE", o],
			["LATE", s],
			["CREDITED HRS", $t(c)],
			["DONE", a]
		],
		complete: a,
		total: r.length
	};
}
function cn(e, t, { gpsEligible: n = !1, gpsData: r = null } = {}) {
	let i = Date.parse(e.clockIn), a = Date.parse(e.clockOut || t), o = Math.max(0, a - i), s = e.status === "Active", c = s ? "Current elapsed" : "Elapsed", l = Number.isFinite(e.creditedMs) ? $t(e.creditedMs) : "Not finalized", u = s ? "Clock-out not yet recorded" : e.clockOut ? "Clock-out timestamp recorded" : "Clock-out evidence unavailable", d = n && Array.isArray(r?.events) ? r.events.filter((t) => t.recordId === e.id && e.ownerId === "cloud:" + t.userId && ["in", "out"].includes(t.kind) && Array.isArray(r.ranges) && r.ranges.some((e) => R(t.timestamp) >= e.from && R(t.timestamp) <= e.to)) : [], f = [R(e.clockIn), ...e.clockOut ? [R(e.clockOut)] : []], p = !!(n && r?.ranges?.some((e) => f.every((t) => t >= e.from && t <= e.to))), m = d.length > 0;
	return {
		elapsed: o,
		active: s,
		duration: c,
		credit: l,
		eventLabel: u,
		events: d,
		covered: p,
		available: m,
		gpsStatus: m ? "Recorded" : p && !r?.truncated ? "Not recorded" : "Not loaded"
	};
}
var ln = (e) => "Added by " + e.addedByName + (e.addedByRole ? " (" + e.addedByRole + ")" : "");
function un(e, t = null) {
	let n = [];
	if (!e) return n;
	let r = (e, t, r = "") => n.push({
		at: Vt(e) ? e : null,
		title: t,
		detail: r
	});
	if (e.manualEntry ? r(e.manualEntry.addedAt || e.clockIn, "Added manually · " + ln(e.manualEntry), e.manualEntry.reason ? "Reason: " + e.manualEntry.reason : "") : r(e.clockIn, "Clocked in by " + (e.name || "the employee"), e.location ? "Location: " + gn(e.location) : ""), Vt(e.clockOut)) {
		let t = e.clockOutMethod;
		r(e.clockOut, t === "automatic" ? e.overtimeMinutes > 0 ? "Clocked out automatically after approved overtime" : "Clocked out automatically at the end of the shift" : t === "admin_entered_actual" ? "Clock-out entered by an administrator" : t === "standard_nine_credited_hours" ? "Clock-out set to the standard shift end" : e.manualEntry ? "Clock-out recorded with the manual entry" : "Clocked out by " + (e.name || "the employee"));
	}
	for (let t of e.noteHistory || []) r(t.changedAt, (t.note ? "Offsite note changed" : "Offsite note removed") + " · " + t.changedByName + (t.changedByRole ? " (" + t.changedByRole + ")" : ""), (t.previous ? "From “" + t.previous + "”" : "No previous note") + (t.note ? " to “" + t.note + "”" : ""));
	for (let e of t?.approved || []) e.decidedAt && r(e.decidedAt, "Overtime approved" + (e.reviewerName ? " by " + e.reviewerName : ""), $t(e.paidMinutes * 6e4) + " final · " + $t(e.requestedMinutes * 6e4) + " requested");
	return n.sort((e, t) => (e.at ? Date.parse(e.at) : 0) - (t.at ? Date.parse(t.at) : 0)), n;
}
var dn = "Only HR and System Admin can change the offsite note. Every change is listed here.", fn = "Requests of 4 hours or more are paid 30 minutes less (break). Only final OT is added to the log.", pn = (e) => String(e || "Signed member").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((e) => Array.from(e)[0].toUpperCase()).join(""), mn = (e) => Vt(e) ? x(e, { seconds: !0 }) : "—", hn = (e) => new Intl.DateTimeFormat("en-US", {
	timeZone: "Asia/Manila",
	month: "short",
	day: "numeric",
	year: "numeric"
}).format(new Date(e)), gn = (e) => e === "Office-Base Duty" ? "Office" : e === "Offsite (Home)" ? "Offsite · Home" : e, _n = (e) => "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">" + e + "</svg>";
_n("<path d=\"M4 7h9m4 0h3M4 17h3m4 0h9\"/><circle cx=\"15\" cy=\"7\" r=\"2\"/><circle cx=\"9\" cy=\"17\" r=\"2\"/>"), _n("<path d=\"m6 9 6 6 6-6\"/>"), _n("<path d=\"M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/>"), _n("<path d=\"M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6\"/>"), _n("<path d=\"m6 6 12 12M18 6 6 18\"/>"), _n("<path d=\"M12 5v14M5 12h14\"/>"), _n("<path d=\"M12 4v11m-5-4 5 5 5-5M5 20h14\"/>"), _n("<path d=\"M20 4v5h-5M20 9a8 8 0 1 0 0 6\"/>"), _n("<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v5m0-8h.01\"/>");
var vn = Object.freeze([
	["in", "Clock In"],
	["person", "Employee"],
	["location", "Working Location"],
	["department", "Department"],
	["arrival", "Arrival"],
	["out", "Clock Out"],
	["regular", "Regular"],
	["overtime", "OT"],
	["duration", "Total"],
	["status", "Status"]
]);
function yn(e) {
	return !e || e.status !== "Completed" || !Vt(e.clockIn) || !Vt(e.clockOut) || Date.parse(e.clockOut) < Date.parse(e.clockIn) ? "" : $t(Number.isSafeInteger(e.workDurationMs) && e.workDurationMs >= 0 ? e.workDurationMs : ae(e.clockIn, e.clockOut));
}
function bn(e, t = null) {
	let n = {
		regularMs: null,
		overtimeMs: null,
		totalMs: null,
		otStartAt: null,
		shiftStartAt: null
	};
	if (!e || !Vt(e.clockIn)) return n;
	let r = !e.isOjt && e.classification !== "Administrative closure", i = r ? at(e.ownerId, e.clockIn) : null, a = r ? it(e.ownerId, e.clockIn) : null, o = r ? (Sn(e, t)?.approved || []).reduce((e, t) => e + t.paidMinutes * 6e4, 0) : 0;
	if (e.status !== "Completed" || !Vt(e.clockOut) || Date.parse(e.clockOut) < Date.parse(e.clockIn)) return e.status === "Active" ? {
		...n,
		shiftStartAt: i,
		otStartAt: o > 0 ? a : null
	} : n;
	let s = Number.isSafeInteger(e.workDurationMs) && e.workDurationMs >= 0 ? e.workDurationMs : ae(e.clockIn, e.clockOut);
	if (s === null) return n;
	let c = 0;
	return r && (c = Number.isInteger(e.overtimeMinutes) && e.overtimeMinutes > 0 ? e.overtimeMinutes * 6e4 : o), c = Math.min(Math.max(c, 0), s), {
		regularMs: s - c,
		overtimeMs: c,
		totalMs: s,
		shiftStartAt: i,
		otStartAt: c > 0 ? a : null
	};
}
function xn(e = []) {
	let t = /* @__PURE__ */ new Map();
	for (let n of Array.isArray(e) ? e : []) {
		if (!n || !["Submitted", "Approved"].includes(n.status) || typeof n.ownerId != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(n.date || "") || !Number.isInteger(n.durationMinutes) || n.durationMinutes <= 0) continue;
		let e = n.ownerId + "|" + n.date, r = t.get(e) || {
			pending: [],
			approved: []
		};
		(n.status === "Approved" ? r.approved : r.pending).push({
			requestedMinutes: n.durationMinutes,
			paidMinutes: n.durationMinutes >= 240 ? n.durationMinutes - 30 : n.durationMinutes,
			reviewerName: typeof n.reviewerName == "string" ? n.reviewerName : "",
			decidedAt: Vt(n.decidedAt) ? n.decidedAt : null
		}), t.set(e, r);
	}
	return t;
}
var Sn = (e, t) => e && !e.isOjt && t?.get(e.ownerId + "|" + R(e.clockIn)) || null, Cn = (e) => e === "Late" ? "Late" : ["On time", "Flexible"].includes(e) ? "On-Time" : "—", wn = (e) => Number.isFinite(e) ? $t(e) : "—", Tn = (e) => Number.isFinite(e) ? x(new Date(e).toISOString()) : "—", En = (e) => Number.isFinite(e) ? "9 Hour Shift Starts at " + Tn(e) : "", Dn = (e) => Number.isFinite(e) ? "OT Starts at " + Tn(e) : "", On = (e, t) => {
	let n = Sn(e, t);
	return n?.approved.length ? "approved" : n?.pending.length ? "pending" : "";
}, kn = (e, t) => e.overtimeMs > 0 ? $t(e.overtimeMs) : t === "pending" ? "Pending" : wn(e.overtimeMs);
function An(e = [], t = [], n = !1) {
	let r = /* @__PURE__ */ new Set();
	if (n !== !0 || !Array.isArray(e) || !Array.isArray(t)) return r;
	let i = (e, t) => e + "|" + t, a = /* @__PURE__ */ new Map();
	for (let t of Ht(e)) {
		if (typeof t.ownerId != "string") continue;
		if (t.isOjt || t.department === "OJT") {
			if (!t.ownerId.startsWith("ojt:") || !t.id.startsWith("ojt:")) continue;
		} else if (!t.ownerId.startsWith("cloud:")) continue;
		let e = i(t.ownerId, R(t.clockIn)), n = a.get(e) || [];
		n.push(t), a.set(e, n);
	}
	for (let e of t) {
		if (e?.status !== "Approved" || !Number.isInteger(e.durationMinutes) || e.durationMinutes <= 0 || e.ownerId?.startsWith("ojt:") && !e.attendanceRecordId?.startsWith("ojt:")) continue;
		let t = a.get(i(e.ownerId, e.date)) || [], n = e.attendanceRecordId == null ? t : t.filter((t) => t.id === e.attendanceRecordId);
		if (n.length !== 1) continue;
		let o = n[0];
		if (e.attendanceClockInAt != null && (!Vt(e.attendanceClockInAt) || Date.parse(e.attendanceClockInAt) !== Date.parse(o.clockIn)) || o.status !== "Completed" || o.classification === "Administrative closure" || !Vt(o.clockOut)) continue;
		let s = 324e5;
		ie(o.clockIn, o.clockOut) <= s || Number.isSafeInteger(o.workDurationMs) && o.workDurationMs <= s || r.add(o);
	}
	return r;
}
function jn({ records: e = [], scope: t = "OWN_ATTENDANCE_ONLY", filters: n = {}, now: r = /* @__PURE__ */ new Date(), otRequests: i = [], otContractActive: a = !1, selectedIds: o = [] } = {}) {
	let s = {
		...z,
		...n
	}, c = Xt(e, {
		...s,
		search: ""
	}, r), l = Xt(e, s, r), u = An(e, i, a), d = xn(i), f = l.some((e) => !e.isOjt), p = o.filter((e) => c.some((t) => t.id === e && !t.isOjt)), m = String(s.search ?? "").slice(0, 120), h = Zt(c, r), g = [...new Set(Ht(e).map((e) => e.location).filter((e) => D.includes(e)))].sort(), _ = t === "AUTHORIZED_WORKSPACE_TEAM" ? "Authorized team history" : "Your attendance history", v = Zt(Ht(e).filter((e) => !s.date || R(e.clockIn) === s.date), r), y = [...new Set(Ht(e).map((e) => e.department || "Unassigned"))].sort(), b = l.filter((e) => !e.isOjt), x = b.length > 0 && b.every((e) => p.includes(e.id)), S = b.some((e) => p.includes(e.id));
	return {
		options: s,
		rows: c,
		visible: l,
		approvedOtRecords: u,
		otDays: d,
		editableVisible: f,
		standardSelected: p,
		query: m,
		summary: h,
		places: g,
		scopeLabel: _,
		totals: v,
		departments: y,
		visibleStandard: b,
		allSelected: x,
		someSelected: S,
		selectionLabel: x ? "true" : S ? "mixed" : "false"
	};
}
// frontend/time-tracker-reference-pages.js
var Mn = 36e5, Nn = 864e5, Pn = (e) => Date.parse(e + "T00:00:00Z"), Fn = (e, t) => new Date(Pn(e) + t * Nn).toISOString().slice(0, 10), In = (e) => new Intl.DateTimeFormat("en-US", {
	timeZone: "UTC",
	weekday: "short",
	month: "short",
	day: "numeric"
}).format(new Date(Pn(e))), Ln = (e) => Fn(e, -new Date(Pn(e)).getUTCDay()), Rn = (e) => e.status === "Completed" && Number.isFinite(e.creditedMs) && e.creditedMs >= 0, zn = (e) => e.reduce((e, t) => e + (Rn(t) ? t.creditedMs : 0), 0), Bn = (e) => {
	let t = e.overview;
	if (!t) return [];
	let n = t.scope === "AUTHORIZED_WORKSPACE_TEAM", r = new Map((t.people || []).map((e) => [e.ownerId, e])), i = (e.sharedRead?.directory || e.access?.overviewDirectory || []).filter((t) => t.status === "active" && (n || t.id === e.access?.userId));
	for (let e of i) {
		let t = "cloud:" + e.id;
		r.has(t) || r.set(t, {
			ownerId: t,
			name: e.display_name || "Signed member",
			status: "Not in",
			clockIn: null,
			clockOut: null,
			creditedMs: null,
			lateMinutes: 0
		});
	}
	return [...r.values()];
}, Vn = (e) => e?.status === "VERIFIED_READ" ? Ut(e) : e?.log?.rows || e?.records || [], Hn = (e) => (e.otRequests || []).filter((e) => e.status === "Submitted"), Un = (e) => e && e.every((e) => Number.isFinite(e.durationMinutes) && e.durationMinutes >= 0) ? e.reduce((e, t) => e + t.durationMinutes, 0) : null, Wn = (e) => {
	let t = Un(e);
	return t === null ? "—" : v(t * 6e4);
};
function Gn(e, t, n = {}) {
	let r = e?.overview;
	if (!r) return null;
	let i = Bn(e), a = R(t), o = Ln(a), s = Vn(e), c = Array.from({ length: 7 }, (e, t) => {
		let n = Fn(o, t), r = zn(s.filter((e) => R(e.clockIn) === n));
		return {
			label: [
				"Sun",
				"Mon",
				"Tue",
				"Wed",
				"Thu",
				"Fri",
				"Sat"
			][t],
			value: r / Mn,
			display: r ? v(r) : "—"
		};
	}), l = s.filter((e) => {
		let t = R(e.clockIn);
		return t >= o && t <= a;
	}), u = e.access?.otContractActive === !0 ? Hn(e) : null, d = Math.max(0, r.peopleCount - r.lateCount), f = i.filter((e) => e.status === "Not in").length, p = lt(r.rows || [], n), m = (e) => [["all", "All"], ...[...new Set((r.rows || []).map((t) => t[e]).filter(Boolean))].sort().map((e) => [e, e])];
	return {
		overview: r,
		people: i,
		today: a,
		todayLabel: In(a),
		start: o,
		week: c,
		weekTotal: zn(l),
		pendingRows: u,
		pendingHours: u ? Wn(u) : "OT unavailable",
		onTime: d,
		notIn: f,
		selected: p,
		locationOptions: m("location"),
		departmentOptions: m("department")
	};
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js
var Kn = Object.freeze({
	"Office-Base Duty": "Office-Base Duty",
	"Offsite (Home)": "Offsite (Home)",
	"Local Field Works": "Local field works",
	"Out of Town Assignment": "Out of town assignment",
	"International Field Assignments": "International field assignment"
}), qn = Object.freeze([
	["overview", "Overview"],
	["clock", "Clock"],
	["employees", "Employees"],
	["log", "Log"],
	["ot", "OT"],
	["leave", "Leave Manager"],
	["reports", "Reports"],
	["calendar", "Calendar"],
	["hours", "My Hours"],
	["team", "Team"],
	["monitor", "Monitor"],
	["gps", "GPS"]
]), Jn = (e) => String(e ?? ""), Yn = v, Xn = (e) => x(e), Zn = (e) => Kn[e] || e, Qn = (e, t) => t ? Math.round(100 * e / t) : 0, $n = (e) => "tt-ov-p" + Math.max(0, Math.min(100, Math.round(Number(e) / 5) * 5));
function er(e) {
	let t = Math.max(0, Math.floor(Number(e) || 0));
	return (t >= 60 ? Math.floor(t / 60) + "h " : "") + t % 60 + "m";
}
function tr(e) {
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Manila",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23"
	}).formatToParts(new Date(e)).reduce((e, t) => (e[t.type] = t.value, e), {});
}
function nr(e) {
	let t = tr(e);
	return Number(t.hour) * 60 + Number(t.minute);
}
function rr(e) {
	return (nr(e) - 300) / 420 * 100;
}
function ir(e, t) {
	let n = Je(e), r = Ke(t), i = r ? qe(r) : null, a = [(0, l.createElement)("span", {
		key: "initials",
		"data-avatar-initials": "",
		"aria-hidden": "true"
	}, n)];
	return i && r && a.push((0, l.createElement)("img", {
		key: "image",
		"data-avatar-current": "",
		"data-avatar-path": i,
		"data-avatar-user-id": r,
		alt: "",
		hidden: !0
	})), a;
}
function ar({ name: e, ownerId: t }) {
	return (0, l.createElement)("span", null, ...ir(e, t));
}
function or(e, t, n) {
	e.stopPropagation(), typeof n == "function" && n({ [t]: e.target.value });
}
function sr({ id: e, label: t, options: n, value: r, filterKey: i, onFiltersChange: a }) {
	return (0, l.createElement)("label", { htmlFor: e }, t, (0, l.createElement)("select", {
		id: e,
		value: r,
		onChange: (e) => or(e, i, a)
	}, n.map(([e, t]) => (0, l.createElement)("option", {
		key: e,
		value: e
	}, t))));
}
function cr({ access: e, busy: t, view: n = "overview" }) {
	let r = e?.moduleRole || "", i = r === "System Admin" ? "System admin" : r || (t ? "Checking signed access…" : "Signed access required"), a = r ? r.trim().split(/\s+/).slice(0, 2).map((e) => e.charAt(0).toUpperCase()).join("") : "—";
	return (0, l.createElement)("header", { className: "tt-app-header fm1-app-header" }, (0, l.createElement)("div", {
		className: "tt-pixi-backdrop",
		"aria-hidden": "true",
		"data-pixi": "fallback"
	}), (0, l.createElement)("div", { className: "tt-app-brand" }, (0, l.createElement)("span", {
		className: "tt-brand-icon",
		"aria-hidden": "true"
	}, (0, l.createElement)("svg", {
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.7",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		focusable: "false"
	}, (0, l.createElement)("circle", {
		cx: "12",
		cy: "12",
		r: "9"
	}), (0, l.createElement)("path", { d: "M12 7v5l3 2" }))), (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "fm1-eyebrow" }, "APSYNTRA CRM · ATTENDANCE OPERATIONS"), (0, l.createElement)("h1", null, "TimeTracker ", (0, l.createElement)("span", null, "Attendance")), (0, l.createElement)("p", null, "Attendance, scheduling and team management"))), (0, l.createElement)("div", { className: "tt-header-actions fm1-header-status" }, (0, l.createElement)("div", { className: "tt-header-utilities" }, n === "clock" ? (0, l.createElement)("button", {
		type: "button",
		className: "tt-header-refresh",
		"data-action": "tt-refresh",
		disabled: t,
		"aria-label": "Refresh TimeTracker attendance",
		title: "Refresh attendance"
	}, "↻") : null, (0, l.createElement)("button", {
		type: "button",
		className: "tt-header-link",
		"data-action": "tt-tab",
		"data-target": "hours",
		disabled: t
	}, (0, l.createElement)("svg", {
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.7",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		focusable: "false"
	}, (0, l.createElement)("rect", {
		x: "3",
		y: "5",
		width: "15",
		height: "15",
		rx: "2"
	}), (0, l.createElement)("path", { d: "M7 3v4m7-4v4M3 10h15" }), (0, l.createElement)("circle", {
		cx: "18",
		cy: "17",
		r: "5"
	}), (0, l.createElement)("path", { d: "M18 14.5V17l1.5 1" })), (0, l.createElement)("span", null, "My hours"), (0, l.createElement)("span", {
		className: "tt-header-chevron",
		"aria-hidden": "true"
	}, "⌄"))), (0, l.createElement)("span", {
		className: "tt-header-identity",
		title: "Existing centralized TimeTracker role"
	}, (0, l.createElement)("span", {
		className: "tt-header-avatar",
		"aria-hidden": "true"
	}, a), (0, l.createElement)("span", { className: "tt-header-role" }, i))));
}
function lr({ busy: e, navigation: t = {}, view: n = "overview" }) {
	let r = qn.filter(([e]) => (e !== "team" || t.teamEligible === !0) && (e !== "gps" || t.gpsEligible === !0) && (e !== "employees" || t.employeesEligible === !0) && (e !== "leave" || t.leaveEligible === !0));
	return (0, l.createElement)("nav", {
		className: "tt-navigation fm1-tabs",
		"aria-label": "TimeTracker sections"
	}, (0, l.createElement)("div", {
		className: "tt-navigation-scroll",
		role: "tablist",
		"aria-label": "TimeTracker views"
	}, r.map(([t, r]) => (0, l.createElement)("button", {
		key: t,
		type: "button",
		role: "tab",
		className: "tt-nav-tab fm1-tab" + (t === n ? " is-current is-active" : ""),
		"aria-selected": t === n,
		"data-action": "tt-tab",
		"data-target": t,
		disabled: e,
		"aria-disabled": e ? "true" : void 0
	}, r))));
}
function ur() {
	let e = "./frontend/assets/tt-banners/";
	return (0, l.createElement)("header", {
		className: "tt-page-banner",
		"data-tt-banner": "overview"
	}, (0, l.createElement)("img", {
		className: "tt-page-banner-waves",
		src: e + "waves.svg",
		alt: "",
		"aria-hidden": !0,
		width: 1e3,
		height: 140,
		decoding: "async",
		draggable: !1
	}), (0, l.createElement)("img", {
		className: "tt-page-banner-icon",
		src: e + "overview.svg",
		alt: "",
		"aria-hidden": !0,
		width: 120,
		height: 100,
		decoding: "async",
		draggable: !1
	}), (0, l.createElement)("h2", {
		className: "tt-page-title",
		"data-tt-page-title": ""
	}, "Overview"), (0, l.createElement)("p", { className: "tt-page-subtitle" }, "Today’s attendance at a glance."));
}
function dr({ busy: e, view: t = "overview" }) {
	return (0, l.createElement)("div", { className: "fm1-page-heading tt-application-heading" }, (0, l.createElement)("div", null, (0, l.createElement)("span", { className: "fm1-eyebrow" }, "TIMEKEEPING WORKSPACE"), (0, l.createElement)("h2", null, t === "clock" ? "Clock" : "Overview"), (0, l.createElement)("p", null, t === "clock" ? "Start or end your attendance session using the existing clock workflow." : "Daily attendance activity and operational summary.")), (0, l.createElement)("button", {
		type: "button",
		className: "fm1-quiet-button tt-refresh-button",
		"data-action": "tt-refresh",
		disabled: e
	}, "↻ Refresh"));
}
function fr({ busy: e, writeReady: t }) {
	return (0, l.createElement)("div", {
		className: "tt-notices",
		role: "status"
	}, t ? (0, l.createElement)("span", { className: "tt-notice tt-notice-neutral" }, "✓  Signed Clock writes active") : (0, l.createElement)("span", { className: "tt-notice " + (e ? "tt-notice-neutral" : "tt-notice-warning") }, e ? "◷  Verifying Clock access…" : "⚠  Clock actions pending backend acceptance"), (0, l.createElement)("span", { className: "tt-notice tt-notice-neutral" }, "ⓘ  Signed workspace verified"));
}
function pr() {
	return (0, l.createElement)("footer", { className: "fm1-app-footer tt-application-footer" }, (0, l.createElement)("span", null, "APSYNTRA CRM · TimeTracker Attendance"), (0, l.createElement)("span", null, "Asia/Manila (UTC+8) · Existing attendance records"));
}
function mr({ overview: e, access: t, now: n, busy: r }) {
	let i = ot(n), a = Jn(t?.name).split(/\s+/)[0] || "", o = i.greeting + " " + a;
	return (0, l.createElement)("section", {
		className: "tt-overview-hero tt-overview-command-hero",
		"aria-label": "Authorized attendance intelligence"
	}, (0, l.createElement)("div", {
		className: "tt-overview-graphics",
		"aria-hidden": "true"
	}, (0, l.createElement)("div", {
		className: "tt-pixi-backdrop",
		"data-pixi": "fallback"
	}), (0, l.createElement)("span", { className: "tt-ov-orbit tt-ov-orbit-outer" }), (0, l.createElement)("span", { className: "tt-ov-orbit tt-ov-orbit-inner" }), (0, l.createElement)("span", { className: "tt-ov-orbit tt-ov-orbit-ring" })), (0, l.createElement)("div", { className: "tt-overview-hero-content" }, (0, l.createElement)("div", { className: "tt-ov-heading-kicker" }, (0, l.createElement)("span", {
		className: "tt-ov-heading-dot",
		"aria-hidden": "true"
	}), "APSYNTRA ", (0, l.createElement)("span", { className: "tt-ov-heading-divider" }, "/"), " WORKFORCE INTELLIGENCE"), (0, l.createElement)("h3", null, o), (0, l.createElement)("p", null, i.day), (0, l.createElement)("div", { className: "tt-ov-scope" }, (0, l.createElement)("span", {
		className: "tt-ov-scope-indicator",
		"aria-hidden": "true"
	}), e.scope === "AUTHORIZED_WORKSPACE_TEAM" ? "Authorized workspace team" : "My authorized attendance")), (0, l.createElement)("div", { className: "tt-ov-telemetry" }, (0, l.createElement)("div", { className: "tt-ov-telemetry-title" }, (0, l.createElement)("span", null, "SIGNED SNAPSHOT"), (0, l.createElement)("span", {
		className: "tt-ov-live-marker",
		"aria-hidden": "true"
	})), (0, l.createElement)("div", { className: "tt-overview-live" }, (0, l.createElement)("time", { id: "tt-overview-time" }, i.hours + ":" + i.minutes + ":" + i.seconds + " " + i.period), (0, l.createElement)("span", null, "Philippine Time · UTC +08:00")), (0, l.createElement)("div", {
		className: "tt-ov-telemetry-stats",
		"aria-label": "Current attendance snapshot"
	}, (0, l.createElement)("div", null, (0, l.createElement)("strong", null, e.activeCount), (0, l.createElement)("span", null, "Working now")), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, e.completedCount), (0, l.createElement)("span", null, "Completed")), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, e.onTimeRate === null ? "—" : e.onTimeRate + "%"), (0, l.createElement)("span", null, "On-time rate"))), (0, l.createElement)("button", {
		type: "button",
		className: "secondary tt-ov-refresh",
		"data-action": "tt-refresh",
		"aria-label": "Refresh authorized attendance",
		disabled: r
	}, "↻ Refresh authorized data")));
}
function hr({ value: e, onFiltersChange: t }) {
	return (0, l.createElement)("div", { className: "tt-overview-search" }, (0, l.createElement)("label", { htmlFor: "tt-overview-search" }, "Search today’s authorized attendance"), (0, l.createElement)("input", {
		id: "tt-overview-search",
		type: "search",
		placeholder: "Search by name, department, or location…",
		value: e,
		autoComplete: "off",
		onChange: (e) => or(e, "search", t)
	}));
}
function gr({ overview: e }) {
	let t = [
		["Employees", e.peopleCount],
		["Active", e.activeCount],
		["Completed", e.completedCount],
		["On-Site", e.onsiteCount],
		["Late", e.lateCount],
		["Avg Hours", Yn(e.averageCreditedMs)]
	];
	return (0, l.createElement)("section", {
		className: "tt-overview-metrics",
		"aria-label": "Today attendance summary"
	}, ...t.map(([e, t]) => (0, l.createElement)("div", {
		className: "tt-overview-metric",
		key: e
	}, (0, l.createElement)("strong", null, t), (0, l.createElement)("span", null, e))), (0, l.createElement)("div", { className: "tt-on-time" }, (0, l.createElement)("span", null, "On-time rate"), (0, l.createElement)("div", { className: "tt-on-time-bar" }, (0, l.createElement)("i", { className: $n(e.onTimeRate ?? 0) })), (0, l.createElement)("b", null, e.onTimeRate === null ? "No arrivals" : e.onTimeRate + "%")));
}
function _r({ overview: e, filters: t, onFiltersChange: n }) {
	let r = [...new Set((e.rows || []).map((e) => e.department))].sort();
	return (0, l.createElement)("div", { className: "tt-overview-filters" }, (0, l.createElement)(sr, {
		id: "tt-overview-location",
		label: "Location",
		options: [["all", "All Locations"], ...D.map((e) => [e, Zn(e)])],
		value: t.location,
		filterKey: "location",
		onFiltersChange: n
	}), (0, l.createElement)(sr, {
		id: "tt-overview-department",
		label: "Department",
		options: [["all", "All Departments"], ...r.map((e) => [e, e])],
		value: t.department,
		filterKey: "department",
		onFiltersChange: n
	}), (0, l.createElement)(sr, {
		id: "tt-overview-status",
		label: "Status",
		options: [
			["all", "All Status"],
			["Active", "Active"],
			["Completed", "Completed"],
			["Late", "Late"]
		],
		value: t.status,
		filterKey: "status",
		onFiltersChange: n
	}), (0, l.createElement)(sr, {
		id: "tt-overview-sort",
		label: "Sort",
		options: [["newest", "Time In (Newest)"], ["oldest", "Time In (Oldest)"]],
		value: t.sort,
		filterKey: "sort",
		onFiltersChange: n
	}));
}
function vr({ locations: e, totalLocations: t }) {
	return (0, l.createElement)("section", {
		className: "tt-overview-locations",
		"aria-label": "Current work locations"
	}, e.map((e) => (0, l.createElement)("article", {
		className: "tt-overview-location",
		key: e.location
	}, (0, l.createElement)("strong", null, e.count), (0, l.createElement)("span", null, Zn(e.location)), (0, l.createElement)("small", null, e.count ? Qn(e.count, t) + "% of active workforce" : "No active employees"))));
}
function yr({ locations: e, totalLocations: t }) {
	return (0, l.createElement)("section", { className: "tt-overview-panel tt-location-distribution" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Location distribution"), (0, l.createElement)("b", null, t + " active")), (0, l.createElement)("div", {
		className: "tt-location-track",
		role: "img",
		"aria-label": "Location distribution for active workers"
	}, e.map((e, n) => e.count ? (0, l.createElement)("span", {
		key: e.location,
		className: "tt-location-segment tt-location-color-" + n + " " + $n(Qn(e.count, t)),
		title: Zn(e.location) + ": " + e.count
	}, e.count) : null)), (0, l.createElement)("div", { className: "tt-location-legend" }, e.map((e, t) => (0, l.createElement)("span", { key: e.location }, (0, l.createElement)("i", { className: "tt-location-color-" + t }), Zn(e.location) + " · " + e.count))));
}
function br({ hourly: e }) {
	let t = Math.max(1, ...e.map((e) => e.count));
	return (0, l.createElement)("div", {
		className: "tt-arrival-bars",
		role: "img",
		"aria-label": "Hourly attendance arrivals"
	}, e.length ? e.map((e) => (0, l.createElement)("div", {
		className: "tt-arrival-bar",
		key: e.hour
	}, (0, l.createElement)("b", null, e.count), (0, l.createElement)("i", { className: $n(e.count / t * 100) }), (0, l.createElement)("span", null, e.hour + ":00"))) : (0, l.createElement)("p", null, "No attendance arrivals today."));
}
function xr({ overview: e }) {
	let t = [
		["Before 8 AM", e.arrivalBeforeEight],
		["Late Today", e.lateCount],
		["Still Working", e.activeCount],
		["No Time-out", e.activeCount],
		["Completed", e.completedCount],
		["Stagnant (14h+)", e.stagnantCount]
	];
	return (0, l.createElement)("div", { className: "tt-pulse-grid" }, t.map(([e, t]) => (0, l.createElement)("div", { key: e }, (0, l.createElement)("strong", null, t), (0, l.createElement)("small", null, e))));
}
function Sr({ people: e }) {
	let t = e.filter((e) => e.lateMinutes > 0);
	return (0, l.createElement)("div", { className: "tt-late-list" }, t.length ? t.map((e) => (0, l.createElement)("div", { key: e.id }, (0, l.createElement)("b", null, e.name), (0, l.createElement)("span", null, Xn(e.clockIn) + " · +" + er(e.lateMinutes)))) : (0, l.createElement)("p", null, "No late arrivals recorded today."));
}
function Cr({ overview: e, people: t }) {
	return (0, l.createElement)("div", { className: "tt-overview-analytics" }, (0, l.createElement)("section", { className: "tt-overview-panel" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Clock-In Distribution"), (0, l.createElement)("small", null, "Arrivals by hour · PHT")), (0, l.createElement)(br, { hourly: e.hourly || [] })), (0, l.createElement)("section", { className: "tt-overview-panel" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Attendance Pulse"), (0, l.createElement)("small", null, (e.rows || []).length + " records")), (0, l.createElement)(xr, { overview: e })), (0, l.createElement)("section", { className: "tt-overview-panel" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Late Arrivals"), (0, l.createElement)("small", null, t.filter((e) => e.lateMinutes > 0).length + " late")), (0, l.createElement)(Sr, { people: t })));
}
function wr({ overview: e }) {
	let t = e.people || [];
	return (0, l.createElement)("section", { className: "tt-overview-panel" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Arrival Pattern"), (0, l.createElement)("small", null, (e.onTimeRate ?? "—") + "% on time")), (0, l.createElement)("div", { className: "tt-arrival-summary" }, (0, l.createElement)("b", null, e.arrivalBeforeEight), " before 8 AM · ", (0, l.createElement)("b", null, e.lateCount), " late"), (0, l.createElement)("div", { className: "tt-arrival-timeline" }, t.map((e) => (0, l.createElement)("i", {
		key: e.id,
		title: e.name + ": " + Xn(e.clockIn),
		className: $n(rr(e.clockIn)) + " " + (e.lateMinutes ? "is-late" : "is-ontime")
	}))), (0, l.createElement)("div", { className: "tt-arrival-hours" }, (0, l.createElement)("span", null, "5 AM"), (0, l.createElement)("span", null, "8 AM"), (0, l.createElement)("span", null, "12 PM")));
}
function Tr({ overview: e }) {
	return (0, l.createElement)("section", { className: "tt-overview-panel" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Department Breakdown"), (0, l.createElement)("small", null, (e.departmentCounts || []).length + " departments")), (e.departmentCounts || []).map((t) => (0, l.createElement)("div", {
		className: "tt-department-row",
		key: t.department
	}, (0, l.createElement)("div", null, (0, l.createElement)("b", null, t.department), (0, l.createElement)("span", null, t.count + " (" + Qn(t.count, e.peopleCount) + "%)")), (0, l.createElement)("div", null, (0, l.createElement)("i", { className: $n(Qn(t.count, e.peopleCount)) })))));
}
function Er(e) {
	return {
		"data-tt-search": [
			e.name,
			e.department,
			e.location,
			e.id
		].join(" ").toLowerCase(),
		"data-tt-location": e.location,
		"data-tt-department": e.department,
		"data-tt-status": e.status,
		"data-tt-late": e.lateMinutes > 0 ? "true" : "false"
	};
}
function Dr({ overview: e, filters: t }) {
	let n = lt((e.rows || []).filter((e) => e.status === "Active"), t), r = (e.locations || []).filter((e) => n.some((t) => t.location === e.location));
	return (0, l.createElement)("section", { className: "tt-overview-whereabouts" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Employee Whereabouts"), (0, l.createElement)("small", null, n.length + " active")), r.length ? r.map((e) => (0, l.createElement)("div", {
		className: "tt-whereabouts-group",
		key: e.location
	}, (0, l.createElement)("h5", null, Zn(e.location), " ", (0, l.createElement)("span", null, "· " + e.count)), (0, l.createElement)("div", { className: "tt-employee-grid" }, n.filter((t) => t.location === e.location).map((e) => (0, l.createElement)("article", {
		key: e.id,
		className: "tt-employee-card tt-overview-filterable",
		...Er(e)
	}, (0, l.createElement)("div", { className: "tt-employee-identity" }, (0, l.createElement)(ar, {
		name: e.name,
		ownerId: e.ownerId ?? e.userId ?? e.user_id ?? e.id
	}), (0, l.createElement)("strong", null, e.name)), (0, l.createElement)("p", null, e.department), (0, l.createElement)("p", null, "In: ", (0, l.createElement)("b", null, Xn(e.clockIn))), (0, l.createElement)("small", null, "Active · " + Yn(e.creditedMs))))))) : (0, l.createElement)("p", { className: "tt-muted" }, "No active workers in the authorized attendance scope."));
}
function Or({ rows: e }) {
	return (0, l.createElement)("section", { className: "tt-overview-panel tt-attendance-list" }, (0, l.createElement)("div", { className: "tt-overview-panel-heading" }, (0, l.createElement)("h4", null, "Attendance Records"), (0, l.createElement)("span", null, e.length + " entries"), (0, l.createElement)("button", {
		type: "button",
		className: "secondary",
		"data-action": "tt-overview-export",
		disabled: e.length === 0
	}, "Export CSV")), (0, l.createElement)("div", { className: "table-scroll" }, (0, l.createElement)("table", { className: "board-table" }, (0, l.createElement)("thead", null, (0, l.createElement)("tr", null, ...[
		"Name",
		"Department",
		"Location",
		"In",
		"Out",
		"Late",
		"Hours",
		"Status"
	].map((e) => (0, l.createElement)("th", {
		key: e,
		scope: "col"
	}, e)))), (0, l.createElement)("tbody", null, e.length ? e.map((e) => (0, l.createElement)("tr", {
		key: e.id,
		className: "tt-overview-filterable",
		...Er(e)
	}, (0, l.createElement)("td", null, e.name), (0, l.createElement)("td", null, e.department), (0, l.createElement)("td", null, Zn(e.location)), (0, l.createElement)("td", null, Xn(e.clockIn)), (0, l.createElement)("td", null, e.clockOut ? Xn(e.clockOut) : "Active"), (0, l.createElement)("td", null, e.lateMinutes ? er(e.lateMinutes) : "—"), (0, l.createElement)("td", null, Yn(e.creditedMs)), (0, l.createElement)("td", null, (0, l.createElement)("span", { className: "tt-status-dot " + (e.status === "Active" ? "is-active" : "") }), e.status))) : (0, l.createElement)("tr", null, (0, l.createElement)("td", { colSpan: 8 }, "No authorized attendance records today."))))), (0, l.createElement)("p", { className: "tt-muted" }, "Data is limited to the current workspace and your central TimeTracker role. Exact GPS positions and private audit data are not included."));
}
function kr({ overview: e, access: t, now: n, filters: r, onFiltersChange: i }) {
	let a = {
		search: r?.search || "",
		location: r?.location || "all",
		department: r?.department || "all",
		status: r?.status || "all",
		sort: r?.sort || "newest"
	}, o = lt(e.rows || [], a), s = e.locations || [], c = e.people || [], u = s.reduce((e, t) => e + t.count, 0), d = Jn(t?.name).trim().split(/\s+/)[0] || "";
	return (0, l.createElement)("div", {
		className: "tt-overview tt-overview-command",
		"data-tt-view": "overview"
	}, (0, l.createElement)(mr, {
		overview: e,
		access: {
			...t,
			name: d
		},
		now: n
	}), (0, l.createElement)(hr, {
		value: a.search,
		onFiltersChange: i
	}), (0, l.createElement)(gr, { overview: e }), (0, l.createElement)(_r, {
		overview: e,
		filters: a,
		onFiltersChange: i
	}), (0, l.createElement)(vr, {
		locations: s,
		totalLocations: u
	}), (0, l.createElement)(yr, {
		locations: s,
		totalLocations: u
	}), (0, l.createElement)(Cr, {
		overview: e,
		people: c
	}), (0, l.createElement)("div", { className: "tt-overview-bottom" }, (0, l.createElement)(wr, { overview: e }), (0, l.createElement)(Tr, { overview: e })), (0, l.createElement)(Dr, {
		overview: e,
		filters: a
	}), (0, l.createElement)(Or, { rows: o }));
}
function Ar({ title: e, description: t, actions: n }) {
	return (0, l.createElement)("header", { className: "ttr-head" }, (0, l.createElement)("div", null, (0, l.createElement)("h2", null, e), (0, l.createElement)("p", null, t)), (0, l.createElement)("div", { className: "ttr-head-actions" }, n));
}
function jr({ label: e, action: t, target: n, disabled: r = !1, primary: i = !1, ariaLabel: a }) {
	return (0, l.createElement)("button", {
		type: "button",
		className: "ttr-button" + (i ? " ttr-primary" : ""),
		"data-action": t,
		"data-target": n,
		disabled: r,
		"aria-label": a
	}, e);
}
function Mr({ label: e, tone: t = "neutral" }) {
	return (0, l.createElement)("span", { className: "ttr-chip ttr-" + t }, e);
}
function Nr({ label: e, value: t, detail: n = "", tone: r = "" }) {
	return (0, l.createElement)("article", { className: "ttr-metric " + (r ? "ttr-metric-" + r : "") }, (0, l.createElement)("span", null, e), (0, l.createElement)("strong", null, t), (0, l.createElement)("small", null, n));
}
function Pr({ items: e }) {
	return (0, l.createElement)("div", { className: "ttr-metrics" }, e.map((e) => (0, l.createElement)(Nr, {
		...e,
		key: e.label
	})));
}
function Fr({ title: e, children: t, extra: n = null }) {
	return (0, l.createElement)("section", { className: "ttr-panel" }, (0, l.createElement)("header", null, (0, l.createElement)("h3", null, e), n), t);
}
function Ir({ headers: e, rows: t }) {
	return (0, l.createElement)("div", { className: "ttr-table-scroll" }, (0, l.createElement)("table", { className: "ttr-table" }, (0, l.createElement)("thead", null, (0, l.createElement)("tr", null, e.map((e) => (0, l.createElement)("th", {
		key: e,
		scope: "col"
	}, e)))), (0, l.createElement)("tbody", null, t.length ? t.map((e, t) => (0, l.createElement)("tr", { key: e.key || t }, e.cells.map((e, t) => (0, l.createElement)("td", { key: t }, e)))) : (0, l.createElement)("tr", null, (0, l.createElement)("td", { colSpan: e.length }, "No authorized records.")))));
}
function Lr({ items: e }) {
	let t = Math.max(1, ...e.map((e) => e.value));
	return (0, l.createElement)("svg", {
		className: "ttr-bars",
		viewBox: "0 0 560 155",
		role: "img",
		"aria-label": "Bar chart"
	}, e.map((n, r) => {
		let i = 560 / Math.max(1, e.length), a = Math.min(57, i * .62), o = n.value ? Math.max(3, n.value / t * 92) : 3, s = i * (r + .5) - a / 2, c = n.display ?? (n.value ? n.value : "—");
		return (0, l.createElement)("g", { key: n.label + "-" + r }, (0, l.createElement)("rect", {
			className: n.value ? "ttr-bar" : "ttr-bar-empty",
			x: s.toFixed(1),
			y: (116 - o).toFixed(1),
			width: a.toFixed(1),
			height: o.toFixed(1),
			rx: "4"
		}), (0, l.createElement)("text", {
			x: (s + a / 2).toFixed(1),
			y: (108 - o).toFixed(1),
			textAnchor: "middle"
		}, c), (0, l.createElement)("text", {
			x: (s + a / 2).toFixed(1),
			y: "140",
			textAnchor: "middle"
		}, n.label));
	}));
}
function Rr({ items: e, center: t, label: n }) {
	let r = e.reduce((e, t) => e + t.value, 0), i = 0, a = e.map((e, t) => {
		let n = r ? e.value / r * 100 : 0, a = i;
		return i += n, (0, l.createElement)("circle", {
			key: e.label,
			className: "ttr-donut-" + t,
			cx: "65",
			cy: "65",
			r: "49",
			fill: "none",
			pathLength: "100",
			strokeWidth: "15",
			strokeDasharray: n.toFixed(4) + " " + (100 - n).toFixed(4),
			strokeDashoffset: (-a).toFixed(4),
			transform: "rotate(-90 65 65)"
		});
	});
	return (0, l.createElement)("div", { className: "ttr-donut-wrap" }, (0, l.createElement)("svg", {
		viewBox: "0 0 130 130",
		role: "img",
		"aria-label": n
	}, (0, l.createElement)("circle", {
		className: "ttr-donut-base",
		cx: "65",
		cy: "65",
		r: "49",
		fill: "none",
		strokeWidth: "15"
	}), ...a, (0, l.createElement)("text", {
		className: "ttr-donut-number",
		x: "65",
		y: "64",
		textAnchor: "middle"
	}, t), (0, l.createElement)("text", {
		x: "65",
		y: "80",
		textAnchor: "middle"
	}, n)), (0, l.createElement)("div", { className: "ttr-legend" }, e.map((e, t) => (0, l.createElement)("div", { key: e.label }, (0, l.createElement)("i", { className: "ttr-key-" + t }), (0, l.createElement)("span", null, e.label), (0, l.createElement)("b", null, e.value)))));
}
function zr({ name: e, row: t }) {
	return (0, l.createElement)(l.Fragment, null, (0, l.createElement)("span", { className: "ttr-avatar" }, ...ir(e, t?.ownerId ?? t?.userId ?? t?.user_id)), (0, l.createElement)("strong", null, e || "Signed member"));
}
function Br({ id: e, label: t, options: n, value: r, filterKey: i, onFiltersChange: a }) {
	return (0, l.createElement)("label", null, t, " ", (0, l.createElement)("select", {
		className: "ttr-button",
		id: e,
		value: r,
		onChange: (e) => or(e, i, a)
	}, n.map(([e, t]) => (0, l.createElement)("option", {
		key: e,
		value: e
	}, t))));
}
function Vr({ snapshot: e, now: t, filters: n, onFiltersChange: r }) {
	let i = Gn(e, t, n);
	if (!i) return (0, l.createElement)("section", {
		className: "tt-reference-pages ttr-overview",
		"aria-label": "TimeTracker Overview"
	}, (0, l.createElement)(Ar, {
		title: "Overview",
		description: "Attendance data unavailable.",
		actions: (0, l.createElement)(jr, {
			label: "↻",
			action: "tt-refresh",
			ariaLabel: "Refresh attendance"
		})
	}));
	let a = i.overview, o = i.pendingRows ? i.pendingRows.length + " overtime requests need approval" : "Overtime availability unverified", s = (0, l.createElement)("div", { className: "ttr-attention" }, (0, l.createElement)("div", null, (0, l.createElement)(Mr, {
		label: "OT",
		tone: "warn"
	}), (0, l.createElement)("strong", null, o), (0, l.createElement)(jr, {
		label: "Review",
		action: "tt-tab",
		target: "ot",
		ariaLabel: "Review overtime"
	})), (0, l.createElement)("div", null, (0, l.createElement)(Mr, { label: "Active" }), (0, l.createElement)("strong", null, a.stagnantCount + " active sessions at 14h+"), (0, l.createElement)(jr, {
		label: "View",
		action: "tt-tab",
		target: "log",
		ariaLabel: "View attendance log"
	})), (0, l.createElement)("div", null, (0, l.createElement)(Mr, {
		label: "Late",
		tone: "warn"
	}), (0, l.createElement)("strong", null, a.lateCount + " employees arrived late today"), (0, l.createElement)(jr, {
		label: "View",
		action: "tt-tab",
		target: "log",
		ariaLabel: "View late attendance"
	}))), c = i.people.slice(0, 12).map((e) => {
		let t = e.status === "Active" ? e.lateMinutes ? "Late" : "Working" : e.status === "Completed" ? "Completed" : "Not in yet", n = e.status === "Active" ? e.lateMinutes ? "warn" : "good" : "neutral";
		return {
			key: e.ownerId,
			cells: [
				(0, l.createElement)(zr, {
					name: e.name,
					row: e
				}),
				(0, l.createElement)(Mr, {
					label: t,
					tone: n
				}),
				e.clockIn ? Xn(e.clockIn) : "—",
				(0, l.createElement)("strong", null, Number.isFinite(e.creditedMs) ? Yn(e.creditedMs) : "—")
			]
		};
	}), u = i.selected.map((e) => ({
		key: e.id,
		cells: [
			(0, l.createElement)(zr, {
				name: e.name,
				row: e
			}),
			R(e.clockIn),
			Xn(e.clockIn),
			e.clockOut ? Xn(e.clockOut) : "—",
			e.location || "Unspecified",
			e.department || "Unassigned",
			e.classification || "—",
			(0, l.createElement)(Mr, {
				label: e.status || "Unknown",
				tone: e.status === "Completed" ? "good" : "neutral"
			}),
			(0, l.createElement)("strong", null, e.status === "Completed" ? Yn(e.creditedMs) : "—")
		]
	})), d = (a.hourly || []).map((e) => ({
		label: e.hour + ":00",
		value: e.count
	})), f = (a.locations || []).map((e) => ({
		key: e.location,
		cells: [e.location, e.count]
	}));
	return (0, l.createElement)("section", {
		className: "tt-reference-pages ttr-overview",
		"aria-label": "TimeTracker Overview"
	}, (0, l.createElement)(Ar, {
		title: "Overview",
		description: "Today’s attendance at a glance.",
		actions: [(0, l.createElement)("span", {
			className: "ttr-date",
			key: "date"
		}, i.todayLabel), (0, l.createElement)(jr, {
			key: "refresh",
			label: "↻",
			action: "tt-refresh",
			ariaLabel: "Refresh attendance"
		})]
	}), (0, l.createElement)(Pr, { items: [
		{
			label: "Clocked in now",
			value: a.activeCount,
			detail: "of " + i.people.length + " authorized employees"
		},
		{
			label: "Late today",
			value: a.lateCount,
			detail: "Recorded arrivals"
		},
		{
			label: "On leave",
			value: "—",
			detail: "Leave data unavailable"
		},
		{
			label: "Awaiting OT approval",
			value: i.pendingRows ? i.pendingRows.length : "—",
			detail: i.pendingHours,
			tone: "warn"
		}
	] }), (0, l.createElement)("div", { className: "ttr-grid ttr-grid-wide" }, (0, l.createElement)(Fr, {
		title: "Hours this week",
		extra: (0, l.createElement)("span", null, Yn(i.weekTotal) + " total")
	}, (0, l.createElement)(Lr, { items: i.week })), (0, l.createElement)(Fr, { title: "Today’s attendance" }, (0, l.createElement)(Rr, {
		items: [
			{
				label: "On time",
				value: i.onTime
			},
			{
				label: "Late",
				value: a.lateCount
			},
			{
				label: "Not in yet",
				value: i.notIn
			}
		],
		center: a.peopleCount,
		label: "clocked in"
	}))), (0, l.createElement)("div", { className: "ttr-grid ttr-grid-wide" }, (0, l.createElement)(Fr, {
		title: "Who’s in today",
		extra: (0, l.createElement)(jr, {
			label: "View attendance log →",
			action: "tt-tab",
			target: "log",
			ariaLabel: "View attendance log"
		})
	}, (0, l.createElement)(Ir, {
		headers: [
			"Employee",
			"Status",
			"Clocked in",
			"Time worked"
		],
		rows: c
	})), (0, l.createElement)(Fr, { title: "Needs your attention" }, s)), (0, l.createElement)(Fr, {
		title: "Today’s attendance records",
		extra: (0, l.createElement)(jr, {
			label: "Export attendance",
			action: "tt-overview-export",
			disabled: i.selected.length === 0
		})
	}, (0, l.createElement)("div", { className: "ttr-filterbar" }, (0, l.createElement)("label", null, "Search attendance ", (0, l.createElement)("input", {
		className: "ttr-button",
		id: "tt-overview-search",
		type: "search",
		maxLength: 120,
		value: n.search || "",
		onChange: (e) => or(e, "search", r)
	})), (0, l.createElement)(Br, {
		id: "tt-overview-location",
		label: "Location",
		options: i.locationOptions,
		value: n.location || "all",
		filterKey: "location",
		onFiltersChange: r
	}), (0, l.createElement)(Br, {
		id: "tt-overview-department",
		label: "Department",
		options: i.departmentOptions,
		value: n.department || "all",
		filterKey: "department",
		onFiltersChange: r
	}), (0, l.createElement)(Br, {
		id: "tt-overview-status",
		label: "Status",
		options: [
			["all", "All"],
			["Active", "Active"],
			["Completed", "Completed"],
			["Late", "Late"]
		],
		value: n.status || "all",
		filterKey: "status",
		onFiltersChange: r
	}), (0, l.createElement)(Br, {
		id: "tt-overview-sort",
		label: "Sort",
		options: [["newest", "Newest"], ["oldest", "Oldest"]],
		value: n.sort || "newest",
		filterKey: "sort",
		onFiltersChange: r
	})), (0, l.createElement)(Ir, {
		headers: [
			"Employee",
			"Date",
			"Clock in",
			"Clock out",
			"Location",
			"Department",
			"Arrival",
			"Status",
			"Credited hours"
		],
		rows: u
	})), (0, l.createElement)("div", { className: "ttr-grid" }, (0, l.createElement)(Fr, { title: "Clock-ins by hour" }, d.length ? (0, l.createElement)(Lr, { items: d }) : (0, l.createElement)("p", { className: "ttr-note" }, "No attendance arrivals today.")), (0, l.createElement)(Fr, { title: "Active work locations" }, (0, l.createElement)(Ir, {
		headers: ["Location", "Employees"],
		rows: f
	}))));
}
function Hr({ overview: e, access: t, snapshot: n, now: r = /* @__PURE__ */ new Date(), filters: i = {}, busy: a = !1, writeReady: o = !1, navigation: s = {}, referenceShell: c = !1, onFiltersChange: u } = {}) {
	return (0, l.createElement)("section", {
		className: "tt-native",
		"aria-label": "TimeTracker attendance application"
	}, (0, l.createElement)("div", {
		className: "fm1-app tt-application",
		"data-tt-view": "overview",
		"data-tt-application-root": "",
		"data-tt-page-titled": "",
		...c ? { "data-tt-reference-shell": "" } : {}
	}, c ? null : (0, l.createElement)(cr, {
		access: t,
		busy: a
	}), (0, l.createElement)(lr, {
		busy: a,
		navigation: s
	}), (0, l.createElement)(ur), c ? null : (0, l.createElement)(dr, { busy: a }), c ? null : (0, l.createElement)(fr, {
		busy: a,
		writeReady: o
	}), c ? (0, l.createElement)(Vr, {
		snapshot: n,
		now: r,
		filters: i,
		onFiltersChange: u
	}) : (0, l.createElement)(kr, {
		overview: e || {},
		access: t,
		now: r,
		filters: i,
		onFiltersChange: u
	}), (0, l.createElement)(pr)));
}
Object.freeze({
	requiredWorkMs: 324e5,
	gracePeriodMs: 0,
	timezone: "Asia/Manila"
});
function Ur(e) {
	return x(e);
}
Object.freeze({
	overview: ["Overview", "Daily attendance activity and operational summary."],
	clock: ["Clock", "Start or end your attendance session using the existing clock workflow."],
	employees: ["Employees", "View active users with registered TimeTracker access in this workspace."],
	log: ["Attendance Log", "Review attendance history and available attendance evidence."],
	reports: ["Reports", "Review attendance summaries and export the available records."],
	calendar: ["Calendar", "Review attendance across the Philippine calendar."],
	ot: ["Overtime", "Review overtime requests and their current workflow state."],
	hours: ["My Hours", "Track credited attendance hours across your work week and month."],
	team: ["Team", "Review the available team directory and attendance context."],
	monitor: ["Monitor", "Inspect TimeTracker service and synchronization status."],
	gps: ["GPS", "Review permitted attendance location activity."]
}), Object.freeze({
	overview: "Overview",
	employees: "Employees",
	log: "Attendance Log",
	ot: "Overtime",
	leave: "Leave Manager",
	reports: "Reports",
	calendar: "Calendar",
	hours: "My Hours",
	monitor: "Monitor",
	team: "Team",
	gps: "GPS"
}), Object.freeze({
	overview: "Today’s attendance at a glance.",
	employees: "Active employees registered for TimeTracker in this workspace.",
	log: "Review attendance history and attendance evidence.",
	ot: "Review and file overtime requests.",
	leave: "File, review and track leave requests.",
	reports: "Review attendance and hours worked.",
	calendar: "Attendance, approved overtime and verified holidays.",
	hours: "Your time and attendance this week.",
	team: "Review the team directory and attendance context.",
	monitor: "API health and operational diagnostics · on demand, no recurring telemetry.",
	gps: "Locations come only from recorded clock-in and clock-out events."
});
function Wr(e = /* @__PURE__ */ new Date()) {
	let t = new Date(e);
	if (!Number.isFinite(t.getTime())) throw Error("Invalid clock date");
	let n = new Date(t.getTime() + 288e5), r = n.getUTCHours();
	return {
		greeting: r < 12 ? "Good morning," : r < 17 ? "Good afternoon," : "Good evening,",
		day: t.toLocaleDateString("en-US", {
			timeZone: "Asia/Manila",
			weekday: "long",
			month: "long",
			day: "numeric"
		}),
		hours: String(r % 12 || 12).padStart(2, "0"),
		minutes: String(n.getUTCMinutes()).padStart(2, "0"),
		seconds: String(n.getUTCSeconds()).padStart(2, "0"),
		period: r >= 12 ? "PM" : "AM"
	};
}
function Gr(e) {
	return Number.isFinite(e) && e >= Dt.requiredWorkMs && e <= 54e6 ? e : Dt.requiredWorkMs;
}
function Kr(e) {
	let t = Math.round(Gr(e) / 6e4), n = Math.floor(t / 60), r = t % 60;
	return r ? n + "h " + r + "m goal" : n + "h goal";
}
function qr(e, t = /* @__PURE__ */ new Date(), n = Dt.requiredWorkMs) {
	let r = Date.parse(e), i = new Date(t).getTime();
	if (!Number.isFinite(r) || !Number.isFinite(i)) return {
		label: "00:00:00",
		progress: 0
	};
	let a = Math.max(0, i - r), o = ie(e, t);
	return {
		label: v(a),
		progress: Math.min(1, o / Gr(n))
	};
}
function Jr(e, t, n = Dt.requiredWorkMs) {
	let r = Gr(n), i = Math.ceil(Math.max(0, r - ie(e, t)) / 6e4);
	return i ? Math.floor(i / 60) + "h " + i % 60 + "m to goal" : Kr(r) + " reached";
}
function Yr(e, t, n, r = !1, i = "clock-out", a = "", { success: o = "", clockCorrectionNotice: s = "", geoPromptVisible: c = !1, geoPermission: l = "unknown", geoMessage: u = "", clockStage: d = "idle", workPlanDraft: f = "", displayName: p = "", referenceShell: m = !1, gpsDiagnosticsAvailable: h = !1, ojtMode: g = !1 } = {}) {
	let { access: _, records: v, active: y } = e, b = g || _?.attendanceWritesAccepted === !0, x = Wr(n), S = re(n), C = v.filter((e) => re(e.clockIn) === S), ee = C.reduce((e, t) => e + (t.creditedMs === null ? ie(t.clockIn, n) : t.creditedMs || 0), 0), w = y ? "Active" : "Not clocked in", T = !y && !g ? At(v, n) : null, E = l === "granted", te = l === "denied" || l === "unavailable", O = d === "auto-location" || d === "auto-saving", k = d === "auto-location" ? "Getting GPS for automatic clock-out…" : d === "auto-saving" ? "Completing automatic clock-out…" : d === "location" ? "Getting GPS for this attendance action…" : E ? "Location captured for this action" : l === "denied" ? "Location permission blocked" : l === "unavailable" ? "GPS unavailable" : "Location could not be verified", ne = O ? u || "The scheduled clock-out is pending until a fresh foreground GPS fix is captured." : d === "location" ? "Location is requested because you pressed Start Session or End Session." : u || (E ? "A fresh GPS fix was captured for this attendance attempt." : l === "denied" ? "Allow Location for this site in your browser settings and enable device Location Services, then press Start Session or End Session again." : l === "unavailable" ? "Enable device Location Services and check connectivity, then press Start Session or End Session again." : "Please press Start Session or End Session to request a fresh location fix."), ae = _?.employeeDepartment || null, oe = D.includes(a) ? a : "Office-Base Duty", se = g ? oe === "Offsite (Home)" : bt(oe, _?.email, _?.userId), ce = oe === "Offsite (Home)" && se, le = y?.location === "Offsite (Home)" && (g || bt(y.location, _?.email, _?.userId)), ue = y && e.autoClockout?.recordId === y.id ? e.autoClockout : null, de = ue?.overtimeCutoffAt, fe = de ? ie(y.clockIn, de) : Dt.requiredWorkMs, pe = Number.isFinite(fe) && fe > Dt.requiredWorkMs ? Gr(fe) : Dt.requiredWorkMs, me = Kr(pe), A = y ? qr(y.clockIn, n, pe) : null, he = ue?.status === "PENDING_GPS" ? null : ue?.overtimeCutoffAt || ue?.nextAt || ue?.cutoffAt, j = y && e.autoClockoutUnavailable === !0;
	return {
		access: _,
		records: v,
		active: y,
		writeReady: b,
		t: x,
		today: S,
		todayRows: C,
		credited: ee,
		status: w,
		adminLogged: T,
		locationEnabled: E,
		geoWarning: te,
		automaticGps: O,
		geoTitle: k,
		geoDescription: ne,
		employeeDepartment: ae,
		location: oe,
		requireHomeNote: se,
		showHomeNote: ce,
		showActiveHomeNote: le,
		autoClockout: ue,
		overtimeCutoff: de,
		cutoffWorkMs: fe,
		goalTargetMs: pe,
		goalLabel: me,
		session: A,
		autoDeadline: he,
		autoUnavailable: j,
		autoLabel: j ? "Automatic clock-out status unavailable" : ue ? ue.status === "MONITORING" ? ue.overtimeCutoffAt ? "Approved overtime scheduled · automatic clock-out at " : "Automatic clock-out monitoring · nine-hour threshold at " : ue.status === "GRACE" ? "Grace period active · automatic clock-out at " : ue.status === "OVERTIME" ? "Approved overtime active · automatic clock-out at " : ue.status === "PENDING_GPS" ? "Automatic clock-out pending · fresh foreground GPS required" : ue.status === "DUE" ? "Automatic clock-out due · scheduled cutoff " : "Automatic clock-out monitoring unavailable" : ""
	};
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerClockScreen.js
var Xr = (e, ...t) => (0, l.createElement)("div", { className: e }, ...t), Zr = (e, t) => (0, l.createElement)("span", { className: e }, t), Qr = (e, t, n = {}) => (0, l.createElement)("button", {
	type: "button",
	"data-action": t,
	...n
}, e), $r = (e, t) => (0, l.createElement)("p", {
	className: e,
	role: "status",
	"aria-live": "polite"
}, t);
function ei({ referenceShell: e, displayName: t, access: n, greeting: r, busy: i }) {
	let a = e ? String(t || "").trim().split(/\s+/)[0] || "there" : t || (n?.moduleRole === "System Admin" ? "System admin" : n?.moduleRole) || "", o = (0, l.createElement)("h2", { className: "tt-reference-welcome" }, (0, l.createElement)("span", { "data-tt-welcome-greeting": "" }, r), " ", a, e ? "!" : "");
	if (!e) return o;
	let s = (e, t, n, r) => (0, l.createElement)("img", {
		src: "./frontend/assets/tt-banners/" + e + ".svg",
		className: t,
		width: n,
		height: r,
		alt: "",
		"aria-hidden": !0,
		decoding: "async",
		draggable: !1
	});
	return (0, l.createElement)(l.Fragment, null, (0, l.createElement)("header", {
		className: "tt-page-banner tt-clock-banner",
		"data-tt-banner": "clock"
	}, s("waves", "tt-page-banner-waves", 1e3, 140), s("clock", "tt-page-banner-icon", 120, 100), o, (0, l.createElement)("p", { className: "tt-page-subtitle" }, "Start or end your attendance session.")), Qr("Refresh attendance", "tt-refresh", {
		className: "tt-reference-refresh",
		disabled: i
	}));
}
function ti(e, t) {
	let n = Math.max(0, Math.floor((Date.parse(e) - t.getTime()) / 1e3));
	return Date.parse(e) <= t.getTime() ? "Due now" : [
		Math.floor(n / 3600),
		Math.floor(n % 3600 / 60),
		n % 60
	].map((e) => String(e).padStart(2, "0")).join(":");
}
function ni({ model: e, now: t }) {
	let { active: n, session: r, goalTargetMs: i, goalLabel: a, autoDeadline: o, autoClockout: s, autoUnavailable: c, autoLabel: u } = e;
	return n ? Xr("tt-session-progress-wrap", Xr("tt-session-ring", (0, l.createElement)("svg", {
		viewBox: "0 0 128 128",
		focusable: "false",
		"aria-hidden": !0
	}, (0, l.createElement)("circle", {
		className: "tt-session-ring-track",
		cx: 64,
		cy: 64,
		r: 54
	}), (0, l.createElement)("circle", {
		id: "tt-session-progress",
		className: "tt-session-ring-progress",
		cx: 64,
		cy: 64,
		r: 54,
		strokeDasharray: "339.292",
		strokeDashoffset: (339.292 * (1 - r.progress)).toFixed(3)
	})), (0, l.createElement)("div", {
		className: "tt-compact-elapsed",
		role: "timer",
		"aria-label": "Elapsed time for active attendance session"
	}, (0, l.createElement)("span", null, "Elapsed this session"), (0, l.createElement)("strong", {
		id: "tt-session-elapsed",
		"data-clock-in": n.clockIn,
		"data-goal-target-ms": i
	}, r.label), Zr("tt-session-goal", "of " + a))), (0, l.createElement)("p", { className: "tt-active-copy" }, "Started ", Ur(n.clockIn), (0, l.createElement)("span", {
		"data-tt-auto-clockout-inline": "",
		hidden: !o
	}, " · auto clock-out ", (0, l.createElement)("strong", { "data-tt-auto-clockout-inline-time": "" }, o ? Ur(o) : "")), " · ", (0, l.createElement)("span", {
		"data-tt-goal-remaining": n.clockIn,
		"data-tt-goal-target-ms": i
	}, Jr(n.clockIn, t, i))), Zr("tt-compact-sr", "Elapsed session time includes lunch. Goal progress and total logged exclude the unpaid 12 PM to 1 PM Philippine lunch break."), (0, l.createElement)("p", {
		className: "tt-clock-hint tt-auto-clockout-state" + (!c && s?.status === "MONITORING" ? " tt-compact-sr" : ""),
		role: "status",
		hidden: !s && !c
	}, (0, l.createElement)("span", { "data-tt-auto-clockout-label": "" }, u), o && (0, l.createElement)("span", { "data-tt-auto-clockout-deadline-group": "" }, (0, l.createElement)("strong", { "data-tt-auto-clockout-time": "" }, Ur(o)), " · ", (0, l.createElement)("span", {
		"data-tt-auto-clockout-countdown": "",
		"data-deadline": o
	}, ti(o, t)), " remaining"))) : null;
}
function ri({ model: e, now: t }) {
	let { t: n, active: r, todayRows: i, credited: a } = e, o = r && i.some((e) => e.id === r.id && e.creditedMs === null);
	return (0, l.createElement)("section", {
		className: "tt-time-dashboard",
		"aria-label": "Live time and attendance summary"
	}, (0, l.createElement)("div", {
		className: "tt-time-scene",
		"aria-hidden": !0
	}, (0, l.createElement)("div", {
		className: "tt-pixi-backdrop",
		"data-pixi": "fallback"
	}), Zr("tt-time-orbit tt-time-orbit-outer"), Zr("tt-time-orbit tt-time-orbit-inner"), Zr("tt-time-orbit tt-time-orbit-horizon")), Xr("tt-time-dashboard-head", (0, l.createElement)("span", { className: "tt-dashboard-kicker" }, "APSYNTRA ", Zr("tt-kicker-separator", "/"), " TIMEKEEPING"), Zr("tt-timezone-pill", "UTC +08:00")), Xr("tt-clock-hero", Zr("tt-clock-eyebrow", "PHILIPPINE STANDARD TIME"), (0, l.createElement)("h3", {
		id: "tt-clock-greeting",
		className: "tt-compact-sr"
	}, n.greeting), Xr("tt-compact-header", (0, l.createElement)("p", { id: "tt-clock-date" }, n.day)), (0, l.createElement)("div", {
		className: "tt-clock-face",
		role: "timer",
		"aria-label": "Current Philippine time"
	}, (0, l.createElement)("span", { id: "tt-clock-hours" }, n.hours), (0, l.createElement)("span", {
		className: "tt-clock-colon",
		"aria-hidden": !0
	}, ":"), (0, l.createElement)("span", { id: "tt-clock-minutes" }, n.minutes), (0, l.createElement)("span", { className: "tt-clock-suffix" }, (0, l.createElement)("span", { id: "tt-clock-seconds" }, n.seconds), (0, l.createElement)("span", { id: "tt-clock-period" }, n.period))), Zr("tt-idle-badge " + (r ? "tt-badge-active" : ""), e.status), (0, l.createElement)("p", { className: "tt-clock-source" }, "Live device time displayed in the organization’s timezone")), (0, l.createElement)(ni, {
		model: e,
		now: t
	}), Xr("tt-dashboard-section-label", "TODAY’S ATTENDANCE"), (0, l.createElement)("div", {
		className: "tt-session-summary",
		"aria-label": "My attendance today"
	}, (0, l.createElement)("div", null, (0, l.createElement)("span", null, "Sessions today"), (0, l.createElement)("strong", null, i.length)), (0, l.createElement)("div", o ? {
		"data-tt-live-total": r.clockIn,
		"data-credited-base": i.filter((e) => e.id !== r.id).reduce((e, t) => e + (t.creditedMs || 0), 0)
	} : {}, (0, l.createElement)("span", null, "Total logged"), (0, l.createElement)("strong", null, v(a)))), (0, l.createElement)("p", { className: "tt-dashboard-source" }, "Attendance totals use your authorized TimeTracker records."));
}
function ii({ model: e, screen: t }) {
	let { active: n, employeeDepartment: r, showActiveHomeNote: i, adminLogged: a, writeReady: o } = e, [s, c] = (0, l.useState)(e.location), [u, d] = (0, l.useState)(t.workPlanDraft || ""), [f, p] = (0, l.useState)(n?.workNote || ""), [m, h] = (0, l.useState)(!1), g = (0, l.useRef)(null), _ = (0, l.useRef)(null), v = !n && (t.ojtMode ? s === "Offsite (Home)" : bt(s, e.access?.email, e.access?.userId)), y = n ? f : u;
	(0, l.useLayoutEffect)(() => {
		let e = _.current, t = (e) => c(e.detail);
		return e.addEventListener("tt-clock-location", t), () => e.removeEventListener("tt-clock-location", t);
	}, []), (0, l.useLayoutEffect)(() => {
		n && g.current?.ownerDocument.activeElement !== g.current && p(n.workNote || "");
	}, [n]), (0, l.useLayoutEffect)(() => {
		g.current?.setCustomValidity(v && u && !u.trim() ? "Work Plan is required for Offsite (Home)." : ""), (!v || u.trim()) && h(!1);
	}, [v, u]);
	let { busy: b, clockPending: x, clockPendingAction: S, ojtMode: C, geoPromptVisible: ee, clockStage: w } = t, T = b && {
		"auto-location": "Getting GPS for automatic clock-out…",
		"auto-saving": "Completing automatic clock-out…",
		location: "Getting GPS…",
		saving: "Saving securely…",
		verifying: "Verifying record…"
	}[w] || (n ? "End session" : "Start session");
	return (0, l.createElement)("form", {
		id: "tt-clock-form",
		ref: _
	}, n ? (0, l.createElement)("div", {
		className: "tt-active-session-context",
		"aria-label": "Active attendance details"
	}, (0, l.createElement)("div", null, (0, l.createElement)("span", null, "⌖ Location"), (0, l.createElement)("strong", null, n.location === "Offsite (Home)" ? "Offsite · Home" : n.location)), (0, l.createElement)("div", null, (0, l.createElement)("span", null, "▦ Department"), (0, l.createElement)("strong", null, n.department))) : (0, l.createElement)(l.Fragment, null, (0, l.createElement)("label", { htmlFor: "tt-location" }, "Work Location", (0, l.createElement)("select", {
		id: "tt-location",
		name: "tt-location",
		required: !0,
		value: s,
		onChange: (e) => c(e.target.value)
	}, (0, l.createElement)("option", { value: "" }, "Select location…"), ...D.map((e) => (0, l.createElement)("option", {
		key: e,
		value: e
	}, e)))), Xr("tt-quick-location", (0, l.createElement)("span", null, "Quick select"), ...[["Office-Base Duty", "◴  Office"], ["Offsite (Home)", "⌖  Home"]].map(([e, t]) => Qr(t, "tt-location-shortcut", {
		key: e,
		"data-location": e,
		"aria-pressed": s === e,
		className: s === e ? "is-selected" : ""
	}))), (0, l.createElement)("div", {
		className: "tt-employee-department",
		"aria-label": "Assigned employee department"
	}, (0, l.createElement)("span", null, "Department"), (0, l.createElement)("strong", null, r || "Not assigned"), !r && (0, l.createElement)("small", null, "Ask your TimeTracker administrator to assign your department before clocking in."))), (0, l.createElement)("label", {
		htmlFor: "tt-note",
		className: "tt-note-field",
		id: "tt-note-wrap",
		hidden: !(n ? i : v)
	}, "Work Plan", !n && (0, l.createElement)("span", { id: "tt-note-requirement" }, v ? " (required)" : " (optional)"), (0, l.createElement)("textarea", {
		id: "tt-note",
		required: !n && v,
		readOnly: !!n,
		ref: g,
		value: y,
		"aria-invalid": m ? !0 : void 0,
		...n ? {
			"data-tt-synced-work-note": f,
			onBlur: () => p(n.workNote || "")
		} : {
			onChange: (e) => d(e.target.value),
			onInvalid: () => h(!0)
		},
		maxLength: 500,
		rows: 3,
		"aria-describedby": "tt-work-plan-validation",
		placeholder: "Describe your offsite work plan"
	}), (0, l.createElement)("span", {
		id: "tt-work-plan-validation",
		className: "tt-work-plan-validation",
		role: "alert",
		hidden: !m || !v
	}, "Work Plan is required for Offsite (Home).")), ee && (0, l.createElement)("div", {
		className: "tt-location-readiness " + (e.locationEnabled ? "is-ready" : e.geoWarning ? "needs-action" : "needs-permission"),
		role: "status",
		"aria-live": "polite"
	}, (0, l.createElement)("span", {
		className: "tt-location-indicator",
		"aria-hidden": !0
	}, e.locationEnabled ? "✓" : "⌖"), Xr("tt-location-content", (0, l.createElement)("strong", null, e.geoTitle), (0, l.createElement)("p", null, e.geoDescription))), x ? (0, l.createElement)(l.Fragment, null, $r("tt-clock-hint", (S === "clock-in" ? "Clock-in" : "Clock-out") + " status needs verification. A second attendance write is blocked until a fresh signed read confirms the result."), Qr("Verify session status", C ? "tt-refresh" : "tt-clock-verify", {
		className: "tt-start-button",
		disabled: b
	})) : (0, l.createElement)("button", {
		className: "tt-start-button",
		...C ? {
			type: "button",
			"data-action": "tt-ojt-clock"
		} : {
			type: "submit",
			name: "tt-action"
		},
		value: n ? "clock-out" : "clock-in",
		disabled: !!(b || !o || !n && !r || a)
	}, T), a && (0, l.createElement)("p", {
		className: "tt-write-restriction",
		role: "status",
		"data-tt-admin-logged": ""
	}, "HR or a System Admin already recorded your attendance for today (", Ur(a.clockIn), a.clockOut ? " – " + Ur(a.clockOut) : "", "). Ask them to correct that log if it needs changes."), !o && $r("tt-write-restriction", "Live writes remain disabled until server-side offsite work-note, dedicated-board authorization and audit logging are accepted."));
}
function ai({ model: e, screen: t }) {
	let { active: n } = e;
	return (0, l.createElement)("section", {
		className: "tt-clock-card tt-attendance-console" + (n ? " tt-compact-active" : ""),
		"aria-label": "Attendance clock form"
	}, t.success && (0, l.createElement)("div", {
		className: "tt-clock-confirmed",
		role: "status",
		"aria-live": "polite"
	}, (0, l.createElement)("span", {
		className: "tt-clock-confirmed-icon",
		"aria-hidden": !0
	}, "✓"), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, /^clock out/i.test(t.success) || t.success.startsWith("Attendance closed on the server.") ? "Successfully clocked out" : "Successfully clocked in"), (0, l.createElement)("p", null, t.success))), t.clockCorrectionNotice && $r("tt-clock-sync-status", t.clockCorrectionNotice), Xr("tt-console-kicker", (0, l.createElement)("span", {
		className: "tt-console-kicker-mark",
		"aria-hidden": !0
	}), " ATTENDANCE CONTROL"), !n && Xr("tt-clock-card-head", (0, l.createElement)("h4", null, "Ready to start")), (0, l.createElement)("p", { className: "tt-console-description" }, n ? "End the current signed attendance session using a fresh GPS fix." : "GPS is requested only when you start or end a session."), (0, l.createElement)(ii, {
		key: (t.identityKey || "") + ":" + (n?.id || "idle"),
		model: e,
		screen: t
	}));
}
function oi(e) {
	let { snapshot: t, referenceShell: n, navigation: r, busy: i, error: a, displayName: o, ojtMode: s } = e, c = (0, l.useRef)(null), [u, d] = (0, l.useState)(null);
	(0, l.useLayoutEffect)(() => {
		let e = c.current, t = (e) => d(e.detail);
		return e.addEventListener("tt-clock-tick", t), () => e.removeEventListener("tt-clock-tick", t);
	}, []);
	let f = new Date(u ?? e.now ?? Date.now()), p = Yr(t, i, f, e.clockPending, e.clockPendingAction, e.locationPreference, e);
	return (0, l.createElement)("section", {
		className: "tt-native",
		"aria-label": "TimeTracker attendance application"
	}, (0, l.createElement)("div", {
		className: "fm1-app tt-application",
		"data-tt-view": "clock",
		"data-tt-application-root": "",
		...n ? { "data-tt-reference-shell": "" } : {}
	}, !n && (0, l.createElement)(cr, {
		access: t.access,
		busy: i,
		view: "clock"
	}), (0, l.createElement)(lr, {
		busy: i,
		navigation: r,
		view: "clock"
	}), (0, l.createElement)(dr, {
		busy: i,
		view: "clock"
	}), !p.writeReady && (0, l.createElement)(fr, {
		busy: i,
		writeReady: !1
	}), i && $r("tt-clock-sync-status", "Synchronizing signed attendance…"), a && (0, l.createElement)("div", {
		className: "tt-feedback tt-feedback-error",
		role: "alert"
	}, a), (0, l.createElement)("div", {
		ref: c,
		className: "tt-clock-stage tt-command-center",
		"data-tt-react-clock": ""
	}, (0, l.createElement)(ei, {
		referenceShell: n,
		displayName: o,
		access: t.access,
		greeting: p.t.greeting,
		busy: i
	}), (0, l.createElement)("div", {
		className: "tt-command-layout tt-clock-compact",
		"data-session-state": p.active ? "active" : "idle"
	}, (0, l.createElement)(ri, {
		model: p,
		now: f
	}), (0, l.createElement)(ai, {
		model: p,
		screen: e
	}), (0, l.createElement)("p", { className: "tt-clock-footnote" }, p.writeReady ? "Session is secured with a fresh GPS fix on start and end." : "Clock actions require signed workspace and backend verification."), e.gpsDiagnosticsAvailable && !s && Xr("tt-gps-diagnostics-tools", Qr("Copy GPS diagnostics", "tt-gps-diagnostics-copy", { className: "tt-secondary-button" }), (0, l.createElement)("small", null, "Local browser diagnostics only. Precise coordinates are excluded.")))), (0, l.createElement)(pr)));
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogRegister.js
var si = (e, t, n = {}, ...r) => (0, l.createElement)("button", {
	type: "button",
	"data-action": t,
	...n
}, ...r.length ? r : [e]), ci = {
	filter: ["M4 7h9m4 0h3M4 17h3m4 0h9"],
	chevron: ["m6 9 6 6 6-6"],
	edit: ["M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
	delete: ["M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"],
	clear: ["m6 6 12 12M18 6 6 18"],
	add: ["M12 5v14M5 12h14"],
	export: ["M12 4v11m-5-4 5 5 5-5M5 20h14"],
	refresh: ["M20 4v5h-5M20 9a8 8 0 1 0 0 6"],
	info: ["M12 11v5m0-8h.01"],
	search: ["m15.5 15.5 5 5"]
};
function li({ name: e }) {
	return (0, l.createElement)("svg", {
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 1.8,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": !0,
		focusable: !1
	}, (ci[e] || []).map((e) => (0, l.createElement)("path", {
		key: e,
		d: e
	})), e === "filter" && (0, l.createElement)("circle", {
		cx: 15,
		cy: 7,
		r: 2
	}), e === "filter" && (0, l.createElement)("circle", {
		cx: 9,
		cy: 17,
		r: 2
	}), e === "info" && (0, l.createElement)("circle", {
		cx: 12,
		cy: 12,
		r: 9
	}), e === "search" && (0, l.createElement)("circle", {
		cx: 10.5,
		cy: 10.5,
		r: 6.5
	}));
}
function ui(e, t, n, r = !1, i = "") {
	return si(t, e, {
		className: "tt-log-icon " + i,
		title: t,
		"aria-label": t,
		disabled: r
	}, (0, l.createElement)(li, { name: n }));
}
var di = (0, l.createContext)(null);
function fi({ row: e, className: t = "tt-log-avatar" }) {
	let n = Ke(e.ownerId), r = (0, l.useContext)(di), i = n && r?.get(n), a = pn(e.name);
	return (0, l.createElement)("span", {
		className: t,
		"aria-hidden": !0
	}, i ? (0, l.createElement)("span", {
		"data-avatar-initials": "",
		"aria-hidden": !0
	}, a) : a, i && (0, l.createElement)("img", {
		key: i,
		"data-avatar-current": "",
		alt: "",
		hidden: !0,
		"data-avatar-path": i,
		"data-avatar-user-id": n
	}));
}
function pi({ label: e, id: t, choices: n, value: r, onChange: i }) {
	return (0, l.createElement)("label", { className: "tt-log-filter-field" }, (0, l.createElement)("span", null, e), (0, l.createElement)("select", {
		id: t,
		value: r,
		onChange: (e) => i(e.target.value)
	}, n.map(([e, t]) => (0, l.createElement)("option", {
		key: e,
		value: e
	}, t))));
}
var mi = [
	"period",
	"status",
	"location",
	"department",
	"sort",
	"start",
	"end"
];
function hi(e) {
	return Object.fromEntries(mi.map((t) => [t, e[t]]));
}
function gi({ model: e, search: t, onSearch: n }) {
	let { options: r, totals: i, places: a, departments: o } = e, [s, c] = (0, l.useState)(() => hi(r)), u = JSON.stringify(hi(r)), d = (0, l.useRef)(u), f = (0, l.useRef)(null);
	(0, l.useLayoutEffect)(() => {
		d.current !== u && (d.current = u, c(JSON.parse(u)), f.current && (f.current.open = !1));
	}, [u]);
	let p = (e) => (t) => c((n) => ({
		...n,
		[e]: t
	})), m = (e, t, n) => (0, l.createElement)(pi, {
		label: e,
		id: "tt-log-" + t,
		choices: n,
		value: s[t],
		onChange: p(t)
	});
	return (0, l.createElement)(l.Fragment, null, (0, l.createElement)("header", { className: "tt-log-reference-header" }, (0, l.createElement)("h2", null, "Attendance Log"), (0, l.createElement)("section", {
		className: "tt-log-controls",
		"aria-label": "Attendance Log filters"
	}, (0, l.createElement)("label", { className: "tt-log-search" }, (0, l.createElement)("span", { className: "tt-log-filter-label" }, "Search employee or department"), (0, l.createElement)(li, { name: "search" }), (0, l.createElement)("input", {
		type: "search",
		id: "tt-log-search",
		maxLength: 120,
		value: t,
		placeholder: "Search employee or department",
		autoComplete: "off",
		"data-aps-search-native": "",
		onChange: (e) => n(e.target.value)
	}))), r.employeeId && si("Clear employee filter", "tt-log-employee-clear", { className: "tt-log-employee-clear" })), (0, l.createElement)("nav", {
		className: "tt-log-flat-stats",
		"aria-label": "Signed attendance history snapshot"
	}, [
		[
			"all",
			"All sessions",
			i.sessions
		],
		[
			"today",
			"Today",
			i.today
		],
		[
			"Completed",
			"Completed",
			i.completed
		],
		[
			"Active",
			"Active",
			i.active
		]
	].map(([e, t, n]) => si(t, "tt-log-view", {
		key: e,
		className: "tt-log-view-tab" + (r.view === e ? " is-current" : ""),
		"aria-pressed": r.view === e,
		"data-target": e
	}, t, (0, l.createElement)("span", null, n))), (0, l.createElement)("label", { className: "tt-log-date-picker" }, (0, l.createElement)("span", null, "Date"), (0, l.createElement)("input", {
		type: "date",
		id: "tt-log-date",
		"aria-label": "Attendance date (Philippine time)",
		defaultValue: r.date,
		key: r.date
	})), r.date && si("Clear date", "tt-log-date-clear", { className: "tt-log-date-clear" }), (0, l.createElement)("div", { className: "tt-log-filter-slot" }, (0, l.createElement)("details", {
		className: "tt-log-filter-popover",
		ref: f
	}, (0, l.createElement)("summary", { className: "tt-log-filter-trigger" }, (0, l.createElement)(li, { name: "filter" }), "Filter", (0, l.createElement)(li, { name: "chevron" })), (0, l.createElement)("div", { className: "tt-log-filter-panel" }, (0, l.createElement)("div", { className: "tt-log-filter-grid" }, m("Date", "period", Kt), m("Status", "status", qt), m("Working location", "location", [["all", "All locations"], ...a.map((e) => [e, gn(e)])]), m("Department", "department", [["all", "All departments"], ...o.map((e) => [e, e])]), m("Sort by", "sort", Jt), (0, l.createElement)("div", {
		className: "tt-log-custom-range",
		hidden: s.period !== "custom"
	}, ["start", "end"].map((e, t) => (0, l.createElement)("label", {
		className: "tt-log-filter-field",
		key: e
	}, t === 0 ? "From" : "To", (0, l.createElement)("input", {
		type: "date",
		id: "tt-log-" + e,
		value: s[e],
		onChange: (t) => p(e)(t.target.value)
	}))))), (0, l.createElement)("div", { className: "tt-log-filter-footer" }, si("Reset", "tt-log-filter-reset", { onClick: () => {
		c(hi(z)), f.current && (f.current.open = !1);
	} }), si("Apply filters", "tt-log-filter-apply", { onClick: () => {
		(s.period !== "custom" || s.start && s.end && s.start <= s.end) && f.current && (f.current.open = !1);
	} })))))));
}
function _i({ model: e, screen: t }) {
	let { adminFullAccess: n, adminCanCreate: r, adminBusy: i, adminEditor: a, adminDeleteConfirm: o, selectedIds: s = [], busy: c } = t, { selectionLabel: u, editableVisible: d, standardSelected: f, visible: p } = e;
	return (0, l.createElement)("div", { className: "tt-log-reference-toolbar" }, n ? (0, l.createElement)("div", {
		className: "tt-log-admin-toolbar",
		role: "region",
		"aria-label": "System Admin attendance record management"
	}, (0, l.createElement)("div", { className: "tt-log-admin-toolbar-copy" }, si("Select visible standard employee records", "tt-log-admin-select-visible", {
		className: "tt-log-checkbox",
		role: "checkbox",
		"aria-label": "Select visible standard employee records",
		"aria-checked": u,
		disabled: !d || i
	}, u === "true" ? "✓" : u === "mixed" ? "−" : ""), (0, l.createElement)("span", { className: "tt-log-admin-selection-status" }, (0, l.createElement)("strong", { className: "tt-log-admin-selected" }, s.length), " selected")), (0, l.createElement)("div", { className: "tt-log-admin-toolbar-actions" }, ui("tt-log-admin-bulk-edit", "Edit selected", "edit", !f.length || i), ui("tt-log-admin-bulk-delete", "Delete selected", "delete", !f.length || i, "tt-log-admin-delete"), ui("tt-log-admin-clear-selection", "Clear selection", "clear", !s.length || i))) : (0, l.createElement)("span"), (0, l.createElement)("div", { className: "tt-log-reference-actions" }, (n || r) && si("Add Log", "tt-log-admin-add", {
		className: "tt-log-add",
		disabled: !!(i || a || o)
	}, (0, l.createElement)(li, { name: "add" }), "Add Log"), ui("tt-log-export", "Export CSV", "export", c || !p.length), ui("tt-refresh", "Refresh attendance", "refresh", c), ui("tt-log-insights", "About this page and attendance insights", "info")));
}
function vi({ row: e, screen: t, model: n, visible: r, inlineDetails: i }) {
	let a = t.selectedIds?.includes(e.id) === !0, o = t.expandedRecordIds?.includes(e.id) === !0, s = e.status === "Completed", c = e.classification === "Administrative closure" ? "Administrative closure" : s ? "Completed" : e.status === "Active" ? "Active" : "Unknown", u = n.approvedOtRecords.has(e) || e.overtimeMinutes > 0, d = mn(e.clockOut) + (u ? " - OT" : ""), f = bn(e, n.otDays), p = On(e, n.otDays), m = Cn(e.classification), h = e.name || "Signed member", g = e.location || "Unspecified", _ = e.department || "Unassigned";
	return (0, l.createElement)("tr", {
		className: "tt-log-filterable aps-record-selectable" + (a ? " is-selected board-row-selected" : "") + (o ? " is-viewing" : ""),
		"aria-selected": a,
		"data-record-id": e.id,
		"data-log-search": Yt(e),
		hidden: !r
	}, (0, l.createElement)("td", { className: "tt-log-check-cell" }, t.adminFullAccess && si("Select " + h, "tt-log-row-select", {
		className: "tt-log-checkbox",
		role: "checkbox",
		"aria-checked": a,
		"aria-label": "Select " + h,
		"data-record-id": e.id,
		disabled: t.adminBusy
	}, a ? "✓" : "")), (0, l.createElement)("td", { colSpan: vn.length }, (0, l.createElement)("details", {
		className: "tt-log-detail",
		"data-record-id": e.id
	}, (0, l.createElement)("summary", {
		className: "tt-log-row-summary",
		"data-action": "tt-log-open-detail",
		"data-record-id": e.id,
		"aria-haspopup": "dialog",
		"aria-label": "Open attendance details for " + h
	}, (0, l.createElement)("span", {
		className: "tt-log-row-clock",
		title: Gt(e.clockIn)
	}, (0, l.createElement)("strong", null, mn(e.clockIn)), e.location === "Offsite (Home)" && e.workNote && (0, l.createElement)("span", {
		className: "tt-log-work-plan",
		title: e.workNote
	}, e.workNote), e.manualEntry && (0, l.createElement)("span", {
		className: "tt-log-manual-badge",
		title: "Manual entry · " + ln(e.manualEntry) + (e.manualEntry.reason ? " · " + e.manualEntry.reason : "")
	}, "Manual · " + e.manualEntry.addedByName)), (0, l.createElement)("span", { className: "tt-log-row-person" }, (0, l.createElement)(fi, { row: e }), (0, l.createElement)("strong", { title: h }, h), (0, l.createElement)("small", { className: "tt-log-row-date" }, hn(e.clockIn))), (0, l.createElement)("span", {
		className: "tt-log-row-location",
		title: g
	}, gn(g)), (0, l.createElement)("span", {
		className: "tt-log-row-department",
		title: e.isOjt ? "OJT intern · Shared login" : _
	}, _), (0, l.createElement)("span", {
		className: "tt-log-row-arrival" + (m === "Late" ? " is-late" : m === "On-Time" ? " is-ontime" : ""),
		title: e.classification || ""
	}, m), (0, l.createElement)("span", {
		className: "tt-log-row-out",
		title: d === "—" ? "" : Gt(e.clockOut) + (u ? " · Approved OT · " + d : "")
	}, d), (0, l.createElement)("span", {
		className: "tt-log-row-regular",
		title: "Regular hours; unpaid lunch excluded"
	}, (0, l.createElement)("strong", null, wn(f.regularMs)), En(f.shiftStartAt) && (0, l.createElement)("small", null, En(f.shiftStartAt))), (0, l.createElement)("span", {
		className: "tt-log-row-overtime" + (f.overtimeMs > 0 ? " has-ot" : ""),
		title: p === "pending" ? "Overtime pending approval" : "Final overtime added to this log"
	}, (0, l.createElement)("strong", null, kn(f, p)), Dn(f.otStartAt) && (0, l.createElement)("small", null, Dn(f.otStartAt))), (0, l.createElement)("span", {
		className: "tt-log-row-duration",
		title: "Total work duration; unpaid lunch overlap excluded"
	}, yn(e)), (0, l.createElement)("span", { className: "tt-log-row-status" }, (0, l.createElement)("span", { className: "tt-log-badge " + (s ? "tt-log-badge-done" : c === "Active" ? "tt-log-badge-active" : "tt-log-badge-unknown") }, c))), !o && i?.(e))));
}
function yi({ model: e, screen: t, inlineDetails: n }) {
	let r = new Set(e.visible.map((e) => e.id));
	return (0, l.createElement)("section", {
		className: "tt-log-panel tt-log-records",
		"aria-label": "Attendance Records"
	}, (0, l.createElement)(_i, {
		model: e,
		screen: t
	}), t.adminError && !t.adminEditor && (0, l.createElement)("p", {
		className: "tt-log-admin-feedback is-error",
		role: "alert"
	}, t.adminError), t.adminSuccess && (0, l.createElement)("p", {
		className: "tt-log-admin-feedback is-success",
		role: "status"
	}, t.adminSuccess), e.rows.length ? (0, l.createElement)("div", {
		className: "tt-log-day",
		hidden: !e.visible.length
	}, (0, l.createElement)("div", { className: "tt-log-table-scroll" }, (0, l.createElement)("table", { className: "board-table tt-log-table" }, (0, l.createElement)("colgroup", null, ["check", ...vn.map(([e]) => e)].map((e) => (0, l.createElement)("col", {
		key: e,
		className: "tt-log-col-" + e
	}))), (0, l.createElement)("thead", null, (0, l.createElement)("tr", null, (0, l.createElement)("th", {
		className: "tt-log-check-heading",
		"aria-label": "Selection"
	}), vn.map(([e, t]) => (0, l.createElement)("th", { key: e }, t, (0, l.createElement)("span", {
		className: "tt-log-resize",
		role: "separator",
		tabIndex: 0,
		"aria-orientation": "vertical",
		"aria-label": "Resize " + t + " column",
		"aria-valuemin": 96,
		"aria-valuemax": 960,
		"aria-valuenow": 160,
		"data-tt-log-resize": e
	}))))), (0, l.createElement)("tbody", null, e.rows.map((i) => (0, l.createElement)(vi, {
		key: i.id,
		row: i,
		screen: t,
		model: e,
		visible: r.has(i.id),
		inlineDetails: n
	})))))) : (0, l.createElement)("p", { className: "tt-log-empty" }, "No authorized attendance sessions match these filters."), e.rows.length > 0 && (0, l.createElement)("p", {
		id: "tt-log-empty-search",
		className: "tt-log-empty",
		hidden: !!e.visible.length
	}, "No sessions match the current search."), (0, l.createElement)("p", {
		className: "tt-log-results-count",
		role: "status"
	}, (0, l.createElement)("span", { id: "tt-log-visible-count" }, e.visible.length), " of ", e.summary.sessions, " authorized sessions"));
}
function bi({ screen: e, inlineDetails: t, renderExtras: n }) {
	let r = e.filters || {}, [i, a] = (0, l.useState)(r.search || ""), o = (0, l.useRef)(r.search || "");
	(0, l.useLayoutEffect)(() => {
		o.current !== (r.search || "") && (o.current = r.search || "", a(o.current));
	}, [r.search]);
	let s = jn({
		...e,
		filters: {
			...r,
			search: i
		}
	});
	return (0, l.createElement)("section", {
		className: "tt-log tt-log-command",
		"aria-label": s.scopeLabel,
		"data-tt-log-reference": "",
		"data-tt-react-log-register": ""
	}, (0, l.createElement)(gi, {
		model: s,
		search: i,
		onSearch: a
	}), (0, l.createElement)(yi, {
		model: s,
		screen: e,
		inlineDetails: t
	}), n?.(s));
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogDetails.js
var B = (e, ...t) => (0, l.createElement)("div", { className: e }, ...t), xi = (e, t, n = {}) => (0, l.createElement)("button", {
	type: "button",
	"data-action": t,
	...n
}, e), Si = (e, t, n = "neutral") => B("tt-record-evidence-row", (0, l.createElement)("span", null, e), (0, l.createElement)("strong", { className: "tt-record-tone-" + n }, t)), Ci = (e, t, n = "") => B("tt-record-field", (0, l.createElement)("small", null, e), (0, l.createElement)("span", { className: n }, t)), wi = (e, t, n = "neutral") => B("tt-log-audit-pill tt-log-audit-" + n, (0, l.createElement)("strong", null, t), (0, l.createElement)("span", null, e));
function Ti({ available: e, enabled: t, theme: n }) {
	return (0, l.createElement)(l.Fragment, null, e && (0, l.createElement)("div", {
		className: "tt-log-map-modes",
		role: "group",
		"aria-label": "Street map style"
	}, ["map", "dark"].map((e) => xi(e === "map" ? "Street" : "Dark", "tt-map-style", {
		key: e,
		"data-theme": e,
		"aria-pressed": e === n,
		className: e === n ? "is-active" : ""
	}))), e ? t ? (0, l.createElement)("div", {
		className: "tt-map-host",
		"data-map-scope": "log",
		role: "group",
		"aria-label": "Interactive Leaflet map of authorized attendance fixes"
	}, (0, l.createElement)("div", {
		className: "tt-map-loading",
		role: "status"
	}, "Preparing recorded location map…")) : (0, l.createElement)("div", {
		className: "tt-map-empty",
		role: "status"
	}, "GPS map authorization required.") : (0, l.createElement)("div", {
		className: "tt-map-empty",
		role: "status"
	}, "No signed GPS coordinates available for this selection. Select a date range and load signed evidence."), e && (0, l.createElement)("p", { className: "tt-map-note" }, "Green: Clock In · Orange: Clock Out. Connecting lines show straight-line distance, not a tracked route."));
}
function Ei({ row: e, screen: t, model: n }) {
	if (e.isOjt || !t.gpsEligible) return (0, l.createElement)("span", null, "Exact coordinates are restricted to bootstrap administrators and assigned TimeTracker Supervisors.");
	let { events: r, available: i, covered: a } = n;
	return (0, l.createElement)(l.Fragment, null, i ? (0, l.createElement)("div", {
		className: "tt-log-gps-evidence",
		"aria-label": "Signed attendance GPS fixes"
	}, r.map((e, t) => (0, l.createElement)("div", {
		key: e.kind + ":" + e.timestamp + ":" + t,
		className: "tt-log-gps-fix"
	}, (0, l.createElement)("strong", null, (e.kind === "in" ? "Clock In" : "Clock Out") + " · " + Qt(e.timestamp)), (0, l.createElement)("code", null, e.latitude.toFixed(6) + ", " + e.longitude.toFixed(6)), (0, l.createElement)("span", null, "±" + Math.round(e.accuracyM) + " m · " + e.source), (0, l.createElement)("a", {
		target: "_blank",
		rel: "noopener noreferrer",
		referrerPolicy: "no-referrer",
		title: "Opens external OpenStreetMap and shares the selected point only after you click",
		href: "https://www.openstreetmap.org/?mlat=" + e.latitude + "&mlon=" + e.longitude + "#map=17/" + e.latitude + "/" + e.longitude
	}, "Open point on map")))) : (0, l.createElement)("span", null, t.gpsBusy ? "Loading signed GPS evidence…" : a && !t.gpsData?.truncated ? "No captured GPS fix is available for this record." : "Exact GPS details are available through the privileged signed evidence endpoint."), xi(i ? "Refresh GPS evidence" : "Load recorded GPS", "tt-log-gps-load", {
		className: "tt-log-evidence-load",
		"data-record-id": e.id,
		disabled: t.gpsBusy
	}), t.gpsError && (!t.gpsErrorRecordId || t.gpsErrorRecordId === e.id) && (0, l.createElement)("p", {
		className: "tt-log-gps-error",
		role: "alert"
	}, t.gpsError));
}
function Di({ row: e, screen: t }) {
	let n = t.ojtAdminEligible ?? ["System Admin", "IT Administrator"].includes(t.snapshot?.access?.moduleRole);
	if (!t.adminEligible || e.isOjt && !n) return null;
	let { adminFullAccess: r, adminCanCreate: i, adminBusy: a } = t, o = {
		"data-record-id": e.id,
		disabled: a
	};
	return B("tt-log-admin-row-actions", (0, l.createElement)("span", null, r ? "System Admin record management" : i ? "HR attendance correction" : "Authorized time correction"), xi(i && !r ? "Correct log" : "Correct time", "tt-log-admin-correct-time", o), (r || i) && e.status === "Active" && xi("Manual clock-out", "tt-log-admin-manual-clock-out", o), r && xi("Edit log", "tt-log-admin-edit", o), r && xi("Delete log", "tt-log-admin-delete", {
		...o,
		className: "tt-log-admin-delete"
	}));
}
function Oi({ row: e, screen: t, model: n }) {
	return !e.isOjt && t.gpsEligible ? (0, l.createElement)(Ti, {
		available: n.available,
		enabled: t.mapEnabled,
		theme: t.mapTheme || "map"
	}) : B("tt-map-empty", "Precise GPS maps require a privileged signed session.");
}
function ki({ row: e, otDays: t }) {
	if (e.isOjt) return null;
	let n = bn(e, t);
	if (n.totalMs === null && n.shiftStartAt === null) return null;
	let r = (e, t, n = "") => (0, l.createElement)("div", { className: n }, (0, l.createElement)("small", null, e), (0, l.createElement)("strong", null, t));
	return (0, l.createElement)("section", {
		className: "tt-record-card tt-record-hours",
		"data-tt-log-hours": ""
	}, B("tt-record-card-head", (0, l.createElement)("h4", null, "Hours"), n.otStartAt !== null && (0, l.createElement)("span", null, Dn(n.otStartAt))), B("tt-record-hours-grid", r("Regular", wn(n.regularMs)), r("OT", wn(n.overtimeMs), n.overtimeMs > 0 ? "has-ot" : ""), r("Total", wn(n.totalMs), "is-total")));
}
function Ai({ item: e, approved: t }) {
	return (0, l.createElement)("li", null, (0, l.createElement)("strong", null, $t(e.paidMinutes * 6e4) + " final"), (0, l.createElement)("span", null, " · " + $t(e.requestedMinutes * 6e4) + " requested"), t && e.reviewerName && (0, l.createElement)("small", null, " · approved by " + e.reviewerName + (e.decidedAt ? " · " + Qt(e.decidedAt) : "")));
}
function ji({ day: e }) {
	return !e || !e.approved.length && !e.pending.length ? null : (0, l.createElement)("section", {
		className: "tt-record-card tt-record-ot",
		"data-tt-log-ot": ""
	}, B("tt-record-card-head", (0, l.createElement)("h4", null, "Overtime for this date"), e.approved.length ? (0, l.createElement)("span", { className: "tt-record-chip tt-record-chip-green" }, "Approved OT") : (0, l.createElement)("span", { className: "tt-record-chip tt-record-chip-amber" }, "OT pending approval")), e.approved.length > 0 && (0, l.createElement)("ul", { className: "tt-record-ot-list is-approved" }, e.approved.map((e, t) => (0, l.createElement)(Ai, {
		key: "a" + t,
		item: e,
		approved: !0
	}))), e.pending.length > 0 && (0, l.createElement)(l.Fragment, null, (0, l.createElement)("p", { className: "tt-record-ot-label" }, "Pending approval"), (0, l.createElement)("ul", { className: "tt-record-ot-list is-pending" }, e.pending.map((e, t) => (0, l.createElement)(Ai, {
		key: "p" + t,
		item: e,
		approved: !1
	})))), (0, l.createElement)("p", { className: "tt-record-ot-policy" }, fn));
}
function Mi({ entry: e }) {
	return e ? (0, l.createElement)("section", {
		className: "tt-record-card tt-record-manual-card",
		"data-tt-manual-entry": ""
	}, B("tt-record-card-head", (0, l.createElement)("h4", null, "Manual attendance entry"), (0, l.createElement)("span", { className: "tt-record-chip tt-record-chip-accent" }, "Manual entry")), (0, l.createElement)("p", { className: "tt-record-manual-by" }, (0, l.createElement)("strong", null, ln(e)), e.addedAt && (0, l.createElement)("small", null, " · " + Qt(e.addedAt))), B("tt-record-manual-reason", (0, l.createElement)("small", null, "Reason"), (0, l.createElement)("p", null, e.reason || "No reason was recorded for this entry."))) : null;
}
function Ni({ row: e, day: t }) {
	let n = un(e, t);
	return (0, l.createElement)("section", {
		className: "tt-record-card tt-record-activity",
		"data-tt-log-activity": ""
	}, (0, l.createElement)("h4", null, "Activity"), (0, l.createElement)("ol", { className: "tt-record-activity-list" }, n.map((e, t) => (0, l.createElement)("li", { key: t }, (0, l.createElement)("span", { className: "tt-record-activity-time" }, e.at ? Qt(e.at) : "—"), (0, l.createElement)("strong", null, e.title), e.detail && (0, l.createElement)("small", null, e.detail)))), (0, l.createElement)("p", { className: "tt-record-activity-note" }, dn));
}
function Pi({ row: e, screen: t, modal: n = !1 }) {
	let r = !e.isOjt && t.gpsEligible === !0, i = cn(e, t.now || /* @__PURE__ */ new Date(), {
		gpsEligible: r,
		gpsData: e.isOjt ? null : t.gpsData
	}), { elapsed: a, active: o, duration: s, credit: c, eventLabel: u, available: d, gpsStatus: f } = i, p = e.location || "Unspecified", m = e.classification || "Unknown", h = e.status || "Unknown", g = xn(t.otRequests || []), _ = Sn(e, g);
	return n ? B("tt-record-grid tt-record-columns", B("tt-record-column tt-record-column-main", (0, l.createElement)("section", { className: "tt-record-card tt-record-shift" }, B("tt-record-card-head", (0, l.createElement)("h4", null, "Shift"), (0, l.createElement)("span", null, hn(e.clockIn))), B("tt-record-timeline", B("", (0, l.createElement)("small", null, "Clock in"), (0, l.createElement)("strong", null, Wt(e.clockIn))), (0, l.createElement)("div", {
		className: "tt-record-track",
		"aria-hidden": !0
	}), B("", (0, l.createElement)("small", null, "Clock out"), (0, l.createElement)("strong", null, o ? "Active" : Wt(e.clockOut)))), B("tt-record-metrics", B("", (0, l.createElement)("small", null, s), (0, l.createElement)("strong", null, $t(a))), B("tt-record-credit", (0, l.createElement)("small", null, "Credited hours"), (0, l.createElement)("strong", null, c)))), (0, l.createElement)(ki, {
		row: e,
		otDays: g
	}), (0, l.createElement)(ji, { day: _ }), (e.location === "Offsite (Home)" || e.noteHistory?.length > 0) && e.workNote && (0, l.createElement)("section", { className: "tt-record-card tt-record-note-card" }, (0, l.createElement)("h4", null, "Offsite work note"), (0, l.createElement)("p", { className: "tt-record-note-text" }, e.workNote)), (0, l.createElement)(Mi, { entry: e.manualEntry }), (0, l.createElement)(Ni, {
		row: e,
		day: _
	}), (0, l.createElement)("section", { className: "tt-record-card tt-record-details" }, (0, l.createElement)("h4", null, "Details"), B("tt-record-fields", Ci("Department", e.department || "Unassigned"), Ci("Location", p), Ci("Arrival", m, m === "Late" ? "tt-record-tone-amber" : m === "On time" ? "tt-record-tone-green" : ""), Ci("Status", h, h === "Completed" ? "tt-record-tone-green" : o ? "tt-record-tone-accent" : ""), Ci("Clock-out basis", e.clockOutBasis || "Not recorded")))), B("tt-record-column tt-record-column-side", (0, l.createElement)("section", { className: "tt-record-card tt-record-location" + (r ? " tt-record-location-privileged" : "") }, (0, l.createElement)("h4", null, "Location"), r && d ? B("tt-record-map", (0, l.createElement)(Oi, {
		row: e,
		screen: t,
		model: i
	})) : (0, l.createElement)("div", {
		className: "tt-record-map-placeholder",
		role: "img",
		"aria-label": "Map unavailable"
	}, (0, l.createElement)("svg", {
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 1.8,
		"aria-hidden": !0
	}, (0, l.createElement)("path", { d: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" }), (0, l.createElement)("circle", {
		cx: 12,
		cy: 10,
		r: 2.5
	})), "Map unavailable"), B("tt-record-location-summary", (0, l.createElement)("span", null, p), (0, l.createElement)("small", null, "GPS " + f.toLowerCase())), B("tt-record-location-access", (0, l.createElement)(Ei, {
		row: e,
		screen: t,
		model: i
	}))), (0, l.createElement)("section", { className: "tt-record-card tt-record-evidence" }, B("tt-record-card-head", (0, l.createElement)("h4", null, "Evidence"), (0, l.createElement)("span", { className: "tt-record-chip tt-record-chip-amber" }, "Not independently verified")), B("tt-record-evidence-list", Si("GPS", f, d ? "green" : "neutral"), Si("Timing", "Recorded", "green"), Si("Edits", "Not verified", "amber"), Si("Device", "Unavailable"), Si("Audit score", "N/A")), (0, l.createElement)("p", { className: "tt-record-disclaimer" }, "Read-only view. Offsite note changes are listed under Activity; time corrections stay in the private audit trail."))), t.adminEligible && B("tt-record-admin", (0, l.createElement)(Di, {
		row: e,
		screen: t
	}))) : B("tt-log-expanded", B("tt-log-evidence-title", (0, l.createElement)("strong", null, "AUDIT DETAILS"), (0, l.createElement)("span", { className: "tt-log-evidence-unverified" }, "Evidence not independently verified")), B("tt-log-audit-grid", wi("GPS", f, d ? "green" : "neutral"), wi("Timing", "Recorded", "green"), wi("Edits", "Not verified"), wi("Device", "Unavailable"), wi("Audit score", "N/A")), (0, l.createElement)("section", { className: "tt-log-shift-card" }, B("tt-log-detail-title", (0, l.createElement)("h6", null, "SHIFT SUMMARY"), (0, l.createElement)("span", null, R(e.clockIn))), B("tt-log-shift-timeline", B("", (0, l.createElement)("small", null, "IN"), (0, l.createElement)("strong", null, Wt(e.clockIn))), B("tt-log-time-track", (0, l.createElement)("i")), B("", (0, l.createElement)("small", null, s.toUpperCase()), (0, l.createElement)("strong", null, $t(a))), B("", (0, l.createElement)("small", null, "OUT"), (0, l.createElement)("strong", null, o ? "Active" : Wt(e.clockOut)))), (0, l.createElement)("p", null, "Credited hours: " + c)), (0, l.createElement)("section", { className: "tt-log-evidence-info" }, (0, l.createElement)("strong", null, "RECORDED SESSION"), (0, l.createElement)("p", null, u + ". Historical event modifications and independent audit verification are not available in this read-only projection."), B("tt-log-detail-fields", [
		["Employee", e.name || "Signed member"],
		["Clock In", Qt(e.clockIn)],
		["Clock Out", Qt(e.clockOut)],
		["Clock-out Basis", e.clockOutBasis || "Not recorded"],
		["Department", e.department || "Unassigned"],
		["Location", p],
		["Arrival", m]
	].map(([e, t]) => (0, l.createElement)("span", { key: e }, (0, l.createElement)("small", null, e), t))), e.location === "Offsite (Home)" && e.workNote && (0, l.createElement)("p", { className: "tt-log-offsite-note" }, (0, l.createElement)("strong", null, "Offsite Work Note"), " " + e.workNote)), B("tt-log-evidence-title", (0, l.createElement)("strong", null, "DEVICE & LOCATION")), B("tt-log-location-evidence", B("", (0, l.createElement)("h6", null, "LOCATION EVIDENCE"), (0, l.createElement)("p", null, p), (0, l.createElement)(Ei, {
		row: e,
		screen: t,
		model: i
	})), B("tt-log-street-map", (0, l.createElement)(Oi, {
		row: e,
		screen: t,
		model: i
	}))), (0, l.createElement)(Di, {
		row: e,
		screen: t
	}));
}
function Fi({ row: e, screen: t }) {
	if (!e) return null;
	let n = e.status || "Unknown", r = e.classification || "Unknown", i = (e, t) => (0, l.createElement)("span", { className: "tt-record-chip tt-record-chip-" + t }, e);
	return (0, l.createElement)("div", {
		className: "tt-log-details-backdrop",
		"data-tt-log-detail-backdrop": ""
	}, (0, l.createElement)("section", {
		className: "tt-log-details-dialog",
		"data-tt-log-detail-dialog": "",
		"data-record-id": e.id,
		role: "dialog",
		"aria-modal": !0,
		"aria-labelledby": "tt-log-modal-title",
		tabIndex: -1
	}, (0, l.createElement)("div", {
		className: "tt-record-grip",
		"aria-hidden": !0
	}), (0, l.createElement)("header", { className: "tt-record-header" }, (0, l.createElement)(fi, {
		row: e,
		className: "tt-record-avatar"
	}), B("tt-record-heading", (0, l.createElement)("span", { className: "tt-record-eyebrow" }, e.isOjt ? "SIGNED OJT ATTENDANCE" : "SIGNED ATTENDANCE RECORD"), (0, l.createElement)("h3", { id: "tt-log-modal-title" }, e.name || "Attendance details")), (0, l.createElement)("button", {
		type: "button",
		className: "tt-record-close",
		"data-action": "tt-log-detail-close",
		"aria-label": "Close attendance details"
	}, (0, l.createElement)(li, { name: "clear" })), B("tt-record-chips", i(n, n === "Completed" ? "green" : n === "Active" ? "accent" : "neutral"), i(r === "Late" ? "Late arrival" : r, r === "Late" ? "amber" : r === "On time" ? "green" : "neutral"), i(e.location || "Unspecified", "neutral"), e.manualEntry && i("Manual entry", "accent"))), B("tt-record-body", (0, l.createElement)(Pi, {
		row: e,
		screen: t,
		modal: !0
	})), (0, l.createElement)("footer", { className: "tt-record-footer" }, (0, l.createElement)("span", { className: "tt-record-footnote" }, e.isOjt ? "Shared-login OJT attendance · Admin corrections are audited" : "Signed attendance details"), B("", xi("Close details", "tt-log-detail-close", { className: "primary" })))));
}
function Ii({ rows: e, summary: t, now: n, adminEligible: r }) {
	let i = an(e), a = i.buckets.filter((e) => e.count > 0), o = on(e, n), s = sn(e, n);
	return (0, l.createElement)("details", { className: "tt-log-secondary-analytics" }, (0, l.createElement)("summary", null, "Attendance insights · " + t.historical + " earlier · " + t.today + " today"), (0, l.createElement)("section", {
		className: "tt-log-location-panel",
		"aria-label": "Location distribution"
	}, B("tt-log-section-heading", (0, l.createElement)("h4", null, "⌖  LOCATION DISTRIBUTION"), (0, l.createElement)("span", null, i.total + " sessions across " + a.length + " location" + (a.length === 1 ? "" : "s"))), (0, l.createElement)("div", {
		className: "tt-log-location-track",
		role: "img",
		"aria-label": "Attendance session location distribution"
	}, i.total ? a.map((e) => (0, l.createElement)("span", {
		key: e.location,
		className: "tt-log-segment tt-log-segment-" + e.color + " " + tn(100 * e.count / i.total),
		title: e.location + ": " + e.count + " session(s)"
	}, en(e.count, i.total) >= 12 ? e.count + " (" + en(e.count, i.total) + "%)" : "")) : (0, l.createElement)("span", { className: "tt-log-no-location" }, "No signed sessions in this selection")), B("tt-log-location-legend", a.map((e) => (0, l.createElement)("span", { key: e.location }, (0, l.createElement)("i", { className: "tt-log-dot tt-log-dot-" + e.color }), e.location + " ", (0, l.createElement)("strong", null, e.count))))), (0, l.createElement)("section", {
		className: "tt-log-operations",
		"aria-label": "Today daily operations"
	}, B("tt-log-section-heading", (0, l.createElement)("h4", null, "DAILY OPERATIONS"), (0, l.createElement)("span", null, o.total + " authorized clock-in" + (o.total === 1 ? "" : "s") + " today · Philippine Time")), B("tt-log-operation-grid", o.items.map(([e, t, n, r, i]) => (0, l.createElement)("article", {
		key: t,
		className: "tt-log-operation tt-log-operation-" + i
	}, B("", (0, l.createElement)("span", { "aria-hidden": !0 }, e), (0, l.createElement)("small", null, r === null ? "Not verified" : r + "%")), (0, l.createElement)("strong", null, n), (0, l.createElement)("span", null, t), B("tt-log-operation-meter", (0, l.createElement)("i", { className: tn(r === null ? 0 : r) })))))), (0, l.createElement)("div", {
		className: "tt-log-shift-strip",
		"aria-label": "Today shift progress"
	}, B("tt-log-shift-cards", s.cards.map(([e, t]) => (0, l.createElement)("div", { key: e }, (0, l.createElement)("strong", null, t), (0, l.createElement)("span", null, e)))), B("tt-log-progress", (0, l.createElement)("span", null, "SHIFT PROGRESS"), (0, l.createElement)("progress", {
		value: s.complete,
		max: Math.max(1, s.total),
		"aria-label": "Completed sessions among today clock-ins"
	}), (0, l.createElement)("strong", null, s.complete + " / " + s.total))), !r && (0, l.createElement)("p", { className: "tt-log-footnote" }, "Read-only history of authorized sessions, today and earlier."), (0, l.createElement)("p", { className: "tt-log-footnote" }, "Daily operations use the current Philippine date. Search narrows records and CSV only. Click any record to view its details in a popup. Authorized standard employee records can be selected in bulk; OJT corrections are individual. Intern attendance is drawn from the latest signed OJT snapshot."));
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogAdminFields.js
var Li = (e) => e.map((e) => ({
	value: e,
	label: e
})), Ri = (...e) => (0, l.createElement)("div", { className: "tt-admin-grid tt-admin-grid-two" }, ...e), zi = (e, ...t) => (0, l.createElement)("section", { className: "tt-admin-field-section" }, (0, l.createElement)("h4", null, e), ...t);
function Bi(e, t, n = "", r = {}) {
	return (0, l.createElement)("label", { className: "tt-admin-field" }, (0, l.createElement)("span", null, e), (0, l.createElement)("input", {
		name: t,
		type: "text",
		defaultValue: n ?? "",
		...r
	}));
}
function Vi(e, t, n, r, { bulk: i = !1, disabled: a = !1, required: o = !i, emptyLabel: s = null, className: c = "tt-admin-field" } = {}) {
	return (0, l.createElement)("label", { className: c }, (0, l.createElement)("span", null, e), (0, l.createElement)("select", {
		name: t,
		defaultValue: r ?? "",
		disabled: a,
		required: o
	}, (i || s !== null) && (0, l.createElement)("option", { value: "" }, i ? "No change" : s), n.map((e) => (0, l.createElement)("option", {
		key: e.value,
		value: e.value,
		disabled: e.disabled
	}, e.label))));
}
function Hi(e, t, n = "", r = {}) {
	return (0, l.createElement)("label", { className: "tt-admin-field" }, (0, l.createElement)("span", null, e), (0, l.createElement)("textarea", {
		name: t,
		maxLength: 500,
		defaultValue: n ?? "",
		...r
	}));
}
function Ui({ row: e, name: t, meta: n, status: r, completed: i }) {
	return (0, l.createElement)("div", { className: "tt-admin-record-context" }, (0, l.createElement)(fi, {
		row: {
			name: t,
			ownerId: e?.ownerId ?? e?.userId
		},
		className: "tt-admin-record-avatar"
	}), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, t), (0, l.createElement)("small", null, n)), (0, l.createElement)("span", {
		className: "tt-admin-record-status",
		"data-completed": i
	}, r));
}
function Wi({ title: e, description: t, eyebrow: n, modePill: r, busy: i, error: a, fieldsDisabled: o = i, submitDisabled: s = i, submitLabel: c, footnote: u, formProps: d = {}, bodyProps: f = {}, backdropClass: p = "", headingClass: m = "", icon: h, warning: g, children: _ }) {
	let v = (0, l.createElement)("div", { className: "tt-admin-editor-title-group" }, n && (0, l.createElement)("span", { className: "tt-admin-eyebrow" }, n), r && (0, l.createElement)("span", { className: "tt-admin-mode-pill" }, r), (0, l.createElement)("h3", { id: "tt-admin-editor-title" }, e), t && (0, l.createElement)("p", { id: d["aria-describedby"] === "tt-edit-record-subtitle" ? "tt-edit-record-subtitle" : void 0 }, t));
	return (0, l.createElement)("div", {
		className: "tt-admin-editor-backdrop" + (p ? " " + p : ""),
		"data-tt-admin-backdrop": ""
	}, (0, l.createElement)("form", {
		id: "tt-attendance-admin-form",
		className: "tt-admin-editor",
		role: "dialog",
		"aria-modal": !0,
		"aria-labelledby": "tt-admin-editor-title",
		"data-tt-admin-dialog": "",
		...d
	}, (0, l.createElement)("header", { className: "tt-admin-editor-head" }, m ? (0, l.createElement)("div", { className: m }, (0, l.createElement)("span", {
		className: h === "add" ? "tt-manual-add-icon" : "tt-edit-record-icon",
		"aria-hidden": !0
	}, (0, l.createElement)(li, { name: h })), v) : v, (0, l.createElement)("button", {
		type: "button",
		className: "tt-admin-close",
		"data-action": "tt-log-admin-cancel",
		disabled: i,
		"aria-label": "Close editor"
	}, "×")), a && (0, l.createElement)("p", {
		className: "tt-admin-error",
		role: "alert"
	}, a), g, (0, l.createElement)("fieldset", {
		className: "tt-admin-editor-fields",
		disabled: o
	}, (0, l.createElement)("div", {
		className: "tt-admin-editor-body",
		...f
	}, _)), (0, l.createElement)("footer", { className: "tt-admin-editor-actions" }, (0, l.createElement)("span", { className: "tt-admin-editor-footnote" }, u), (0, l.createElement)("div", null, (0, l.createElement)("button", {
		type: "button",
		className: "secondary",
		"data-action": "tt-log-admin-cancel",
		disabled: i
	}, "Cancel"), (0, l.createElement)("button", {
		type: "submit",
		className: "primary",
		disabled: s
	}, c)))));
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogCorrectionEditors.js
var Gi = Li(["Active", "Completed"]), Ki = [{
	value: "auto",
	label: "Calculate from corrected timestamps"
}, {
	value: "manual",
	label: "Set manual credited duration"
}];
function qi(e, t, n, r = !1) {
	let i = Nt(n);
	return (0, l.createElement)(l.Fragment, null, Bi(e + " date", t + "Date", i.slice(0, 10), {
		type: "date",
		required: r
	}), Bi(e + " time", t + "At", T(i).slice(11), {
		placeholder: r ? "08:19 AM" : "hh:mm AM/PM",
		required: r
	}));
}
function Ji({ record: e, kind: t, bulk: n, reference: r }) {
	let i = (t === "in" ? e?.clockIn?.geo : e?.clockOut?.geo) || {}, a = t === "in" ? "clockInGeo" : "clockOutGeo", o = (e, t, r, o) => Bi(e, a + t, n ? "" : i[t] ?? "", {
		type: "number",
		step: "any",
		min: r,
		max: o,
		placeholder: n ? "Leave unchanged" : ""
	});
	return (0, l.createElement)("fieldset", { className: "tt-admin-gps" }, (0, l.createElement)("legend", null, r ? "Location (GPS)" : t === "in" ? "Clock-In GPS" : "Clock-Out GPS"), (0, l.createElement)("div", { className: "tt-admin-grid tt-admin-grid-three" }, o("Latitude", "latitude", -90, 90), o("Longitude", "longitude", -180, 180), o("Accuracy (m)", "accuracy", 0, 1e5)), !r && (0, l.createElement)("p", null, "Changed coordinates are stored as administrative corrections, not browser-captured GPS."));
}
function Yi({ record: e }) {
	return zi("Offsite note", Hi("Work note shown on the log (leave empty to remove)", "workNote", String(e?.clockIn?.workNote ?? ""), {
		rows: 2,
		"data-tt-admin-work-note": ""
	}), (0, l.createElement)("p", null, "Only HR and System Admin can change this note. The previous note and who changed it appear in the log's Activity."));
}
function Xi({ editor: e, busy: t, error: n }) {
	let r = e.records?.[0];
	if (!r || e.mode === "bulk") return null;
	let i = !(r.clockOut && typeof r.clockOut == "object" && typeof r.clockOut.timestamp == "string" && Number.isFinite(Date.parse(r.clockOut.timestamp))), a = e.correctionFields?.includes("location") === !0, o = e.correctionFields?.includes("workNote") === !0;
	return (0, l.createElement)(Wi, {
		title: a ? "Correct attendance log" : i ? "Correct clock-in time" : "Correct attendance times",
		eyebrow: a ? "SYSTEM ADMIN / HR · LOG CORRECTION" : "AUTHORIZED ADMIN · TIME CORRECTION ONLY",
		description: "Changes are recorded in the private append-only audit history.",
		busy: t,
		error: n,
		fieldsDisabled: t || e.stale === !0,
		submitDisabled: t || e.stale === !0,
		formProps: {
			"data-mode": "single",
			"data-tt-reference-correction": ""
		},
		submitLabel: "Save time correction",
		footnote: "Original timestamps and corrected values remain in the audit trail."
	}, Ui({
		row: r,
		name: r.ownerName || r.name || "Employee",
		meta: (i ? "Active clock-in session" : "Completed attendance session") + " · " + Nt(r.clockIn?.timestamp).slice(0, 10),
		status: i ? "Active" : "Completed",
		completed: !i
	}), a && zi("Work location", Ri(Vi("Work location", "location", Li(D), r.clockIn?.location || "", {
		required: !1,
		emptyLabel: D.includes(r.clockIn?.location) ? null : "Unspecified"
	}))), zi("Philippine Time (UTC+08:00)", Ri(qi("Clock-in", "clockIn", r.clockIn?.timestamp, !0), !i && qi("Clock-out", "clockOut", r.clockOut?.timestamp, !0)), (0, l.createElement)("p", null, "Active sessions remain active, and their Clock timer updates from the corrected start time after signed synchronization. Completed sessions recalculate credited hours. " + (i ? "Use Manual clock-out to record the time-out of an active session. " : "") + "GPS and employee ownership remain unchanged.")), zi("Correction note (optional)", Hi("Additional context, if needed", "reason", "", {
		rows: 3,
		placeholder: "Optional explanation for this time correction"
	})), o && (0, l.createElement)(Yi, { record: r }));
}
function Zi({ editor: e, directory: t, departments: n, busy: r, error: i }) {
	if (e.timeOnly) return (0, l.createElement)(Xi, {
		editor: e,
		busy: r,
		error: i
	});
	let a = Lt({
		editor: e,
		directory: t,
		departments: n
	});
	if (!a) return null;
	let { bulk: o, record: s, currentEmployee: c, currentDepartment: u, departmentItems: d, departmentCatalogUnavailable: f, employeeItems: p, locationItems: m, status: h, durationMode: g, hours: _, recordName: v, reasonLabel: y } = a, b = Vi("Employee", "employeeId", p, o ? "" : c, {
		bulk: o,
		required: !1
	}), x = Vi("Department", "department", d, o ? "" : u, {
		bulk: o,
		disabled: f,
		required: !1,
		emptyLabel: u ? null : "Unassigned"
	}), S = Vi("Work location", "location", m, o ? "" : s?.clockIn?.location || "", { bulk: o }), C = Ri(Vi("Duration calculation", "durationMode", Ki, o ? "" : g, { bulk: o }), Bi("Working duration (HH:MM:SS)", "durationHours", o ? "" : _, { placeholder: o ? "Leave unchanged" : "00:00:00" })), ee = (e, t, n, r) => (0, l.createElement)("section", { className: "tt-admin-field-section tt-edit-record-clock" }, (0, l.createElement)("h4", null, t), Ri(qi(t, n, r)), (0, l.createElement)(Ji, {
		record: s,
		kind: e,
		reference: !0
	})), w = "Automatic duration applies the existing Philippine Time unpaid-break policy. Manual duration is an explicit administrative override.";
	if (!o) {
		let t = s?.clockIn?.timestamp, n = Number.isFinite(Date.parse(t || "")) ? new Intl.DateTimeFormat("en-US", {
			timeZone: "Asia/Manila",
			month: "short",
			day: "numeric",
			year: "numeric"
		}).format(new Date(t)) : "Date unavailable";
		return (0, l.createElement)(Wi, {
			title: "Edit attendance record",
			description: [
				v,
				s?.clockIn?.location || "Unspecified location",
				n
			].join(" · "),
			busy: r,
			error: i,
			fieldsDisabled: r || e.stale === !0,
			submitDisabled: r || e.stale === !0,
			backdropClass: "tt-edit-record-backdrop",
			headingClass: "tt-edit-record-heading",
			icon: "edit",
			formProps: {
				"data-mode": "single",
				"data-tt-edit-record": "",
				"aria-describedby": "tt-edit-record-subtitle"
			},
			bodyProps: {
				"data-tt-edit-record-scroll-region": "",
				role: "region",
				"aria-label": "Attendance record fields",
				tabIndex: 0
			},
			submitLabel: r ? "Saving changes…" : "Save changes",
			footnote: "Changes are saved to the existing attendance record."
		}, (0, l.createElement)("div", { className: "tt-admin-grid tt-admin-grid-two tt-edit-record-identity" }, b, x, S, Vi("Status", "status", Gi, h)), (0, l.createElement)("div", { className: "tt-edit-record-clocks" }, ee("in", "Clock in", "clockIn", s?.clockIn?.timestamp), ee("out", "Clock out", "clockOut", s?.clockOut?.timestamp)), (0, l.createElement)("p", { className: "tt-edit-record-gps-note" }, "Times are Philippine Time (UTC+08:00). Changed GPS values are administrative corrections, not browser-captured evidence."), (0, l.createElement)("details", {
			className: "tt-edit-record-advanced",
			open: g === "manual"
		}, (0, l.createElement)("summary", null, "Working duration (advanced)"), C, (0, l.createElement)("p", null, w)), Hi((0, l.createElement)(l.Fragment, null, "Reason for change ", (0, l.createElement)("span", { className: "tt-edit-record-optional" }, "(optional)")), "reason", "", {
			rows: 2,
			placeholder: "Why is this record being edited?"
		}), (0, l.createElement)(Yi, { record: s }));
	}
	let T = e.recordIds?.length || 0;
	return (0, l.createElement)(Wi, {
		title: "Bulk edit attendance",
		eyebrow: "SYSTEM ADMIN · ATTENDANCE MANAGEMENT",
		modePill: "BULK CORRECTION",
		description: T + " selected records · Blank fields remain unchanged",
		busy: r,
		error: i,
		fieldsDisabled: r || e.stale === !0,
		submitDisabled: r || e.stale === !0,
		formProps: { "data-mode": "bulk" },
		submitLabel: r ? "Saving changes…" : "Save changes",
		footnote: "Changes apply to all selected records. Blank fields are preserved."
	}, (0, l.createElement)("aside", { className: "tt-admin-bulk-guidance" }, (0, l.createElement)("span", { "aria-hidden": !0 }, "✦"), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, T + " records selected"), (0, l.createElement)("p", null, "Only fields you change will be applied. Leave every other field set to “No change” or blank."))), zi("Employee and attendance", Ri(b, S, x, Vi("Attendance status", "status", Gi, "", { bulk: !0 }))), zi("Clock-In correction", Ri(Bi("Clock-In date and time", "clockInAt", "", { placeholder: "Leave unchanged" })), (0, l.createElement)(Ji, {
		record: s,
		kind: "in",
		bulk: !0
	})), zi("Clock-Out correction", Ri(Bi("Clock-Out date and time", "clockOutAt", "", { placeholder: "Leave unchanged" })), (0, l.createElement)(Ji, {
		record: s,
		kind: "out",
		bulk: !0
	})), zi("Working duration", C, (0, l.createElement)("p", null, w)), zi("Correction note", Hi(y, "reason", "", {
		rows: 2,
		placeholder: "Optional explanation for the audit record"
	})));
}
function Qi({ editor: e, busy: t, error: n, now: r = /* @__PURE__ */ new Date() }) {
	let i = e.ojt ? e.record : e.records?.[0];
	if (!i) return null;
	let a = typeof i.clockIn == "string" ? i.clockIn : i.clockIn?.timestamp, o = !!i.clockOut, s = Nt(a).slice(0, 10), c = Nt(new Date(r).toISOString()).slice(0, 10), u = e.clockOutDateDraft ?? s, d = e.clockOutDraft ?? "", f = zt(a), p = new FormData();
	p.set("clockOutDate", u), p.set("clockOutAt", d);
	let m = Bt(p, i, r), h = (e, t) => (0, l.createElement)("div", null, (0, l.createElement)("small", null, e), (0, l.createElement)("br"), (0, l.createElement)("strong", { "data-tt-clockout-preview": t }, m[t]));
	return (0, l.createElement)(Wi, {
		title: "Clock out employee",
		eyebrow: "SYSTEM ADMIN · MANUAL CLOCK-OUT",
		description: "Close the selected active attendance session. This is an administrative action, not employee GPS evidence.",
		busy: t,
		error: n,
		fieldsDisabled: t || o || e.stale === !0,
		submitDisabled: t || o || !m.valid || e.stale === !0,
		formProps: {
			"data-mode": "single",
			"data-tt-manual-clockout": ""
		},
		submitLabel: t ? "Saving…" : "Confirm clock-out",
		footnote: "The original record and administrator identity remain in the audit history."
	}, Ui({
		row: i,
		name: i.ownerName || i.name || "Selected employee",
		meta: "Active attendance · Philippine Time (UTC+08:00)",
		status: o ? "Completed" : "Active",
		completed: o
	}), o && (0, l.createElement)("p", { role: "status" }, "This session is already completed. Refresh the Log."), zi("Shift reference", Ri((0, l.createElement)("div", null, (0, l.createElement)("small", null, "Clock-in (recorded)"), (0, l.createElement)("br"), (0, l.createElement)("strong", null, S(a, { seconds: !0 }))), (0, l.createElement)("div", null, (0, l.createElement)("small", null, "9-hour shift reference"), (0, l.createElement)("br"), (0, l.createElement)("strong", null, S(f, { seconds: !0 })))), (0, l.createElement)("p", null, "Excludes unpaid lunch from 12:00 PM to 1:00 PM when the session overlaps it. Reference only; use the actual verified end time, including overtime if applicable.")), zi("Verified clock-out · Philippine Time", Ri(Bi("Clock-out date", "clockOutDate", u, {
		type: "date",
		min: s,
		max: c,
		required: !0
	}), Bi("Clock-out time (AM/PM)", "clockOutAt", d, {
		placeholder: "06:48:32 PM",
		required: !0
	})), (0, l.createElement)("p", null, "Attendance date: " + s + ". Select a later date for overnight work. Future times are not allowed.")), zi("Working-hours preview", (0, l.createElement)("div", { className: "tt-admin-grid tt-admin-grid-three" }, h("Elapsed", "elapsed"), h("Unpaid break", "unpaid"), h("Credited hours", "credited")), e.ojt && Hi("Reason for manual clock-out", "reason", "", { required: !0 }), (0, l.createElement)("p", {
		"data-tt-clockout-preview": "message",
		role: "status",
		"aria-live": "polite"
	}, d ? m.message : "Enter a clock-out time to calculate working hours.")));
}
function $i({ editor: e, busy: t, error: n }) {
	let r = e.record;
	if (!r) return null;
	let i = e.timeOnly === !0, a = !r.clockOut, o = Number.isSafeInteger(e.revision) && e.revision >= 1 && !e.verifying, s = (e, t) => (0, l.createElement)("label", { className: "tt-admin-field" }, (0, l.createElement)("span", null, e), (0, l.createElement)("input", {
		type: "text",
		value: t,
		readOnly: !0,
		"aria-readonly": !0
	})), c = (e) => T(Nt(e)), u = Bi("Clock-In date and time", "clockInAt", c(r.clockIn), {
		required: !0,
		placeholder: "YYYY-MM-DD hh:mm AM/PM"
	}), d = Bi("Clock-Out date and time", "clockOutAt", c(r.clockOut), { placeholder: a ? "Enter a time to complete this session" : "YYYY-MM-DD hh:mm AM/PM" });
	return (0, l.createElement)(Wi, {
		title: i ? "Correct attendance times" : "Edit attendance record",
		eyebrow: i ? "AUTHORIZED ADMIN · TIME CORRECTION ONLY" : "SYSTEM ADMIN · ATTENDANCE MANAGEMENT",
		modePill: i ? null : "INDIVIDUAL CORRECTION",
		description: i ? "Original OJT timestamps and corrected values remain in the private audit history." : "Review and correct this intern attendance record without changing the intern identity or original GPS evidence.",
		busy: t,
		error: n,
		warning: !n && !o && (0, l.createElement)("p", {
			className: "tt-admin-error",
			role: "status"
		}, e.verifying ? "Verifying current signed OJT attendance before editing…" : "Signed OJT administration is unavailable. Deploy the OJT admin migration and refresh Logs before saving."),
		submitDisabled: t || !o,
		formProps: { "data-ojt-admin-editor": "true" },
		submitLabel: t ? "Verifying…" : i ? "Save time correction" : "Save changes",
		footnote: "Before/after corrections are retained in private append-only audit history."
	}, Ui({
		row: null,
		name: r.name,
		meta: "OJT intern · Shared login · " + (a ? "Active session" : "Completed session"),
		status: a ? "Active" : "Completed"
	}), i ? zi("Philippine Time (UTC+08:00)", Ri(u, !a && d), (0, l.createElement)("p", null, "Active sessions keep running after Clock-In corrections. Completed sessions recalculate credited working hours. Original GPS evidence remains unchanged.")) : (0, l.createElement)(l.Fragment, null, zi("Employee and attendance", Ri(s("Employee", r.name), Vi("Work location", "location", Li(D), r.location, { required: !1 }), s("Department", "OJT"), s("Attendance status", a ? "Active" : "Completed")), (0, l.createElement)("p", null, "OJT identity and department are fixed. Adding a Clock-Out time completes an active session; completed sessions cannot be reopened through this editor.")), zi("Clock-In correction", Ri(u)), zi("Clock-Out correction", Ri(d), (0, l.createElement)("p", null, "Original browser GPS is retained unchanged; an administrator-entered Clock-Out never fabricates GPS evidence.")), zi("Work details", Hi("Work note", "workNote", r.workNote || "", { rows: 3 }))), zi("Correction reason", Hi("Reason for the change", "reason", "", {
		rows: 3,
		required: !0,
		placeholder: "Why are these values being corrected?"
	})));
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogAdminDialogs.js
function ea({ editor: e, busy: t, error: n, now: r }) {
	let i = gt({
		editor: e,
		now: r
	});
	if (!i) return null;
	let { today: a, d: o, date: s, policy: c, status: u, completed: d, clockOutMode: f, location: p, offsite: m, ready: h, warning: g, employee: _, policyText: v } = i, y = d && f === "actual", b = (e.roster || []).filter((e) => e.active).map((e) => ({
		value: e.type + ":" + e.id,
		label: e.name
	})), x = ut.map((e) => ({
		value: e,
		label: e === "Offsite (Home)" ? "Offsite – Home" : e
	}));
	return (0, l.createElement)(Wi, {
		title: "Add Attendance Log",
		description: "Log attendance on behalf of an employee who could not clock in from their device.",
		busy: t,
		error: n,
		backdropClass: "tt-manual-attendance-backdrop",
		headingClass: "tt-manual-attendance-heading",
		icon: "add",
		formProps: {
			"data-mode": "manual",
			"data-tt-manual-attendance": "",
			"aria-describedby": "tt-manual-policy"
		},
		warning: (0, l.createElement)("p", {
			className: "tt-admin-error",
			role: "status",
			"data-tt-manual-readiness-warning": "",
			hidden: !g
		}, g),
		submitDisabled: !h || t,
		submitLabel: t ? "Saving Attendance Log…" : "Save Attendance Log",
		footnote: d ? "Completed logs are kept as HR records. A log for today stops the employee from clocking in again today." : "The log appears on the employee’s Clock; they can clock out from their own screen."
	}, Vi("Employee", "employee", b, _, {
		emptyLabel: "Select employee…",
		className: "tt-admin-field tt-manual-employee-field"
	}), (0, l.createElement)("div", { className: "tt-admin-grid tt-admin-grid-two tt-manual-form-grid" }, Bi("Attendance date", "date", s, {
		type: "date",
		required: !0,
		max: a,
		"data-previous-date": s
	}), Bi("Clock-in time", "clockInTime", o.clockInTime || "", {
		type: "time",
		required: !0
	}), Vi("Session status", "status", [{
		value: "active",
		label: "Active / Ongoing",
		disabled: !c.activeAllowed
	}, {
		value: "completed",
		label: "Completed",
		disabled: !c.historicalAllowed
	}], u), Vi("Work location", "location", x, p)), (0, l.createElement)("div", {
		className: "tt-manual-history",
		"data-tt-manual-history": "",
		hidden: !d
	}, (0, l.createElement)("label", {
		className: "tt-admin-field",
		"data-tt-manual-clockout-mode": "",
		hidden: !d
	}, (0, l.createElement)("span", null, "Historical clock-out method"), (0, l.createElement)("select", {
		name: "clockOutMode",
		defaultValue: f,
		disabled: !d
	}, (0, l.createElement)("option", { value: "standard" }, "Standard · 9 credited hours (lunch excluded)"), (0, l.createElement)("option", { value: "actual" }, "Enter actual clock-out time"))), (0, l.createElement)("div", {
		className: "tt-admin-grid tt-admin-grid-two",
		"data-tt-manual-out": "",
		hidden: !y
	}, Bi("Actual clock-out date", "clockOutDate", y ? o.clockOutDate || s : "", {
		type: "date",
		min: s,
		max: a,
		required: y,
		disabled: !y
	}), Bi("Actual clock-out time", "clockOutTime", y && o.clockOutTime || "", {
		type: "time",
		required: y,
		disabled: !y
	}))), (0, l.createElement)("label", {
		className: "tt-admin-field tt-manual-work-note",
		"data-tt-manual-work-note": "",
		hidden: !m
	}, (0, l.createElement)("span", null, "Work note ", (0, l.createElement)("span", {
		className: "tt-manual-required",
		"data-tt-manual-note-required": "",
		hidden: !m
	}, "Required")), (0, l.createElement)("textarea", {
		name: "workNote",
		maxLength: 500,
		required: m,
		defaultValue: o.workNote || ""
	})), (0, l.createElement)("label", { className: "tt-admin-field tt-manual-reason-field" }, (0, l.createElement)("span", null, "Reason for manual entry"), (0, l.createElement)("textarea", {
		name: "reason",
		maxLength: 500,
		rows: 2,
		required: !0,
		defaultValue: o.reason || ""
	})), (0, l.createElement)("p", {
		className: "tt-manual-policy",
		id: "tt-manual-policy",
		"data-tt-manual-policy": ""
	}, v));
}
function ta({ confirmation: e, busy: t }) {
	let n = Array.isArray(e?.recordIds) ? e.recordIds : [];
	if (!n.length) return null;
	let r = Array.isArray(e.records) ? e.records : [], i = n.length > 1, a = r.slice(0, 4).map((e) => e?.name || e?.ownerName || "Attendance record"), o = Math.max(0, n.length - a.length), s = (e, n, r = {}) => (0, l.createElement)("button", {
		type: "button",
		"data-action": n,
		disabled: t,
		...r
	}, e);
	return (0, l.createElement)("div", {
		className: "tt-admin-delete-backdrop",
		"data-tt-admin-delete-backdrop": ""
	}, (0, l.createElement)("section", {
		className: "tt-admin-delete-dialog",
		role: "alertdialog",
		"aria-modal": !0,
		"aria-labelledby": "tt-admin-delete-title",
		"aria-describedby": "tt-admin-delete-description",
		tabIndex: -1,
		"data-tt-admin-dialog": ""
	}, s("×", "tt-log-admin-delete-cancel", {
		className: "tt-admin-close tt-admin-reference-delete-close",
		"aria-label": "Close confirmation"
	}), (0, l.createElement)("div", {
		className: "tt-admin-delete-icon",
		"aria-hidden": !0
	}, "!"), (0, l.createElement)("span", { className: "tt-admin-eyebrow" }, "SYSTEM ADMIN · RECORD REMOVAL"), (0, l.createElement)("h3", { id: "tt-admin-delete-title" }, i ? "Delete selected attendance records" : e.ojt ? "Delete OJT attendance record" : "Delete attendance record"), (0, l.createElement)("p", { id: "tt-admin-delete-description" }, (i ? "You are about to remove " + n.length + " attendance records." : "You are about to remove this attendance record.") + (e.ojt ? " The OJT attendance record will be removed, but its before/after evidence is retained in the private audit history." : " The records will disappear from the TimeTracker Log and their linked attendance-board projection. This action cannot be undone from the Log.")), a.length > 0 && (i ? (0, l.createElement)("div", { className: "tt-admin-delete-records" }, (0, l.createElement)("span", null, "Selected records"), (0, l.createElement)("ul", null, a.map((e, t) => (0, l.createElement)("li", { key: t }, e)), o > 0 && (0, l.createElement)("li", null, "and " + o + " more"))) : (0, l.createElement)("div", { className: "tt-admin-delete-records tt-admin-reference-delete-person" }, (0, l.createElement)(fi, {
		row: { name: a[0] },
		className: "tt-admin-record-avatar"
	}), (0, l.createElement)("div", null, (0, l.createElement)("strong", null, a[0]), (0, l.createElement)("small", null, S(typeof r[0]?.clockIn == "string" ? r[0].clockIn : r[0]?.clockIn?.timestamp))))), (0, l.createElement)("div", { className: "tt-admin-delete-audit-note" }, (0, l.createElement)("strong", null, "Audit evidence is retained"), (0, l.createElement)("span", null, "The private administrative before/after audit history is not deleted.")), e.error && (0, l.createElement)("p", {
		className: "tt-admin-error",
		role: "alert"
	}, e.error), (0, l.createElement)("footer", { className: "tt-admin-delete-actions" }, s("Cancel", "tt-log-admin-delete-cancel"), s(t ? "Deleting…" : i ? "Delete " + n.length + " records" : "Delete record", "tt-log-admin-delete-confirm", {
		className: "tt-admin-delete-confirm",
		disabled: t || !!(e.ojt && (!Number.isSafeInteger(e.revision) || e.revision < 1))
	}))));
}
function na({ screen: e }) {
	let t = e.adminEditor;
	if (e.adminDeleteConfirm) return (0, l.createElement)(ta, {
		confirmation: e.adminDeleteConfirm,
		busy: e.adminBusy
	});
	if (!t) return null;
	let n = {
		editor: t,
		busy: e.adminBusy,
		error: e.adminError,
		now: e.now,
		directory: e.adminDirectory || [],
		departments: e.adminDepartments || []
	}, r = [
		t.mode,
		t.timeOnly,
		t.manualClockout,
		t.ojt,
		...t.recordIds || [],
		t.ojt ? t.revision : ""
	].join(":");
	return (e.adminFullAccess || e.adminCanCreate) && t.manualClockout ? (0, l.createElement)(Qi, {
		...n,
		key: r
	}) : (e.adminFullAccess || e.adminCanCreate) && t.mode === "manual" ? (0, l.createElement)(ea, {
		...n,
		key: r
	}) : t.ojt ? (0, l.createElement)($i, {
		...n,
		key: r
	}) : (0, l.createElement)(Zi, {
		...n,
		key: r
	});
}
// frontend/apps/TimeTracker/ui/components/TimeTrackerLogScreen.js
function V() {
	let e = "./frontend/assets/tt-banners/";
	return (0, l.createElement)("header", {
		className: "tt-page-banner",
		"data-tt-banner": "log"
	}, (0, l.createElement)("img", {
		className: "tt-page-banner-waves",
		src: e + "waves.svg",
		alt: "",
		"aria-hidden": !0,
		width: 1e3,
		height: 140,
		decoding: "async",
		draggable: !1
	}), (0, l.createElement)("img", {
		className: "tt-page-banner-icon",
		src: e + "log.svg",
		alt: "",
		"aria-hidden": !0,
		width: 120,
		height: 100,
		decoding: "async",
		draggable: !1
	}), (0, l.createElement)("h2", {
		className: "tt-page-title",
		"data-tt-page-title": ""
	}, "Attendance Log"), (0, l.createElement)("p", { className: "tt-page-subtitle" }, "Review attendance history and attendance evidence."));
}
function H() {
	return (0, l.createElement)("section", {
		className: "tt-log tt-log-command",
		"aria-label": "Attendance Log",
		"data-tt-log-reference": "",
		"aria-busy": !0
	}, (0, l.createElement)("header", { className: "tt-log-reference-header" }, (0, l.createElement)("h2", null, "Attendance Log")), (0, l.createElement)("div", {
		className: "tt-log-entry-status",
		role: "status",
		"aria-live": "polite"
	}, (0, l.createElement)("span", {
		className: "tt-inline-spinner",
		"aria-hidden": !0
	}), "Loading attendance sessions…"));
}
function ra(e) {
	let { snapshot: t, referenceShell: n, navigation: r, busy: i, error: a, success: o, identityKey: s, now: c = /* @__PURE__ */ new Date() } = e;
	return (0, l.createElement)(di.Provider, { value: e.avatarPaths || null }, (0, l.createElement)("section", {
		className: "tt-native",
		"aria-label": "TimeTracker attendance application"
	}, (0, l.createElement)("div", {
		className: "fm1-app tt-application",
		"data-tt-view": "log",
		"data-tt-application-root": "",
		"data-tt-page-titled": "",
		"data-tt-react-log": "",
		...n ? { "data-tt-reference-shell": "" } : {}
	}, !n && (0, l.createElement)(cr, {
		access: t?.access,
		busy: i,
		view: "log"
	}), (0, l.createElement)(lr, {
		busy: i,
		navigation: r,
		view: "log"
	}), (0, l.createElement)(V), a && (0, l.createElement)("div", {
		className: "tt-feedback tt-feedback-error",
		role: "alert"
	}, a), o && (0, l.createElement)("div", {
		className: "tt-feedback tt-feedback-success",
		role: "status"
	}, o), e.ojtSharedReadUnavailable && (0, l.createElement)("p", {
		className: "tt-muted",
		role: "status"
	}, "Shared records are unavailable. Only verified personal attendance is available; refresh to retry."), e.ojtPeerReadUnavailable && (0, l.createElement)("p", {
		className: "tt-muted",
		role: "status"
	}, "OJT intern attendance is temporarily unavailable. Standard attendance remains available; refresh to retry."), t?.clockOnly === !0 ? (0, l.createElement)(H) : (0, l.createElement)(bi, {
		key: s || "log",
		screen: e,
		inlineDetails: (t) => (0, l.createElement)(Pi, {
			row: t,
			screen: e
		}),
		renderExtras: (t) => (0, l.createElement)(l.Fragment, null, (0, l.createElement)(Ii, {
			rows: t.rows,
			summary: t.summary,
			now: c,
			adminEligible: e.adminEligible
		}), !e.adminEditor && !e.adminDeleteConfirm && (0, l.createElement)(Fi, {
			row: t.rows.find((t) => e.expandedRecordIds?.includes(t.id)),
			screen: e
		}), (0, l.createElement)(na, { screen: e }))
	}), (0, l.createElement)(pr))));
}
// frontend/apps/TimeTracker/ui/TimeTrackerApp.js
function ia({ html: e, screen: t = null, onReady: n }) {
	_(), (0, l.useLayoutEffect)(() => {
		n?.();
	}, [n]);
	let r = t?.type === "overview" ? (0, l.createElement)(Hr, t) : t?.type === "clock" ? (0, l.createElement)(oi, t) : t?.type === "log" ? (0, l.createElement)(ra, t) : (0, l.createElement)("div", { dangerouslySetInnerHTML: { __html: e } });
	return (0, l.createElement)("div", {
		className: "tt-react-host",
		"data-tt-react-root": ""
	}, r);
}
function aa({ runtime: e, html: t = "", screen: n = null, onReady: r }) {
	return (0, l.createElement)(h, {
		runtime: e,
		children: (0, l.createElement)(ia, {
			html: t,
			screen: n,
			onReady: r
		})
	});
}
// frontend/apps/TimeTracker/ui/mount.js
var oa = f({
	createElement: l.createElement,
	createRoot: d.createRoot,
	flushSync: u.flushSync
});
function sa(e, { auth: t, api: n, userId: r, workspaceId: i, html: a = "", screen: o = null } = {}) {
	if (!e || typeof e != "object") throw TypeError("A TimeTracker React host container is required.");
	if (!t || !n || typeof r != "string" || !r || typeof i != "string" || !i || t.isSignedIn !== !0 || t.userId !== r) throw Error("The existing signed CRM runtime is unavailable.");
	return oa(e, aa, {
		runtime: m({
			auth: t,
			api: n,
			workspace: {
				userId: r,
				workspaceId: i
			}
		}),
		html: typeof a == "string" ? a : "",
		screen: o
	});
}
export { sa as mountTimeTrackerReactHost };
