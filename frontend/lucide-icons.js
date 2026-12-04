/** Lucide 0.456.0 — https://github.com/lucide-icons/lucide/tree/0.456.0/icons
 * ISC License
 * 
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
 * 
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 * Static, decorative SVG only. No remote runtime requests or dynamic SVG input.
 */
// Canonical pinned geometry; consumers retain their own SVG presentation contracts.
const shapes=Object.freeze({
  "layout-dashboard": [["rect",{"width":7,"height":9,"x":3,"y":3,"rx":1}],["rect",{"width":7,"height":5,"x":14,"y":3,"rx":1}],["rect",{"width":7,"height":9,"x":14,"y":12,"rx":1}],["rect",{"width":7,"height":5,"x":3,"y":16,"rx":1}]],
  "clipboard-list": [["rect",{"width":8,"height":4,"x":8,"y":2,"rx":1,"ry":1}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"}],["path",{"d":"M12 11h4"}],["path",{"d":"M12 16h4"}],["path",{"d":"M8 11h.01"}],["path",{"d":"M8 16h.01"}]],
  "zap": [["path",{"d":"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"}]],
  "bell": [["path",{"d":"M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"}],["path",{"d":"M10.3 21a1.94 1.94 0 0 0 3.4 0"}]],
  "refresh-cw": [["path",{"d":"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"}],["path",{"d":"M21 3v5h-5"}],["path",{"d":"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"}],["path",{"d":"M8 16H3v5"}]],
  "plus": [["path",{"d":"M5 12h14"}],["path",{"d":"M12 5v14"}]],
  "file-text": [["path",{"d":"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"}],["path",{"d":"M14 2v4a2 2 0 0 0 2 2h4"}],["path",{"d":"M10 9H8"}],["path",{"d":"M16 13H8"}],["path",{"d":"M16 17H8"}]],
  "chevron-right": [["path",{"d":"m9 18 6-6-6-6"}]],
  "check": [["path",{"d":"M20 6 9 17l-5-5"}]],
  "download": [["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}],["polyline",{"points":"7 10 12 15 17 10"}],["line",{"x1":12,"x2":12,"y1":15,"y2":3}]],
  "wallet": [["path",{"d":"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"}],["path",{"d":"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"}]],
  "receipt": [["path",{"d":"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"}],["path",{"d":"M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"}],["path",{"d":"M12 17.5v-11"}]],
  "activity": [["path",{"d":"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"}]],
  "truck": [["path",{"d":"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"}],["path",{"d":"M15 18H9"}],["path",{"d":"M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"}],["circle",{"cx":17,"cy":18,"r":2}],["circle",{"cx":7,"cy":18,"r":2}]],
  "triangle-alert": [["path",{"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{"d":"M12 9v4"}],["path",{"d":"M12 17h.01"}]],
  "columns-3": [["rect",{"width":18,"height":18,"x":3,"y":3,"rx":2}],["path",{"d":"M9 3v18"}],["path",{"d":"M15 3v18"}]],
  "search": [["circle",{"cx":11,"cy":11,"r":8}],["path",{"d":"m21 21-4.3-4.3"}]],
  "archive": [["rect",{"width":20,"height":5,"x":2,"y":3,"rx":1}],["path",{"d":"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"}],["path",{"d":"M10 12h4"}]],
  "pencil": [["path",{"d":"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}],["path",{"d":"m15 5 4 4"}]],
  "ellipsis-vertical": [["circle",{"cx":12,"cy":12,"r":1}],["circle",{"cx":12,"cy":5,"r":1}],["circle",{"cx":12,"cy":19,"r":1}]],
  "x": [["path",{"d":"M18 6 6 18"}],["path",{"d":"m6 6 12 12"}]],
  "arrow-right": [["path",{"d":"M5 12h14"}],["path",{"d":"m12 5 7 7-7 7"}]],
  "filter": [["polygon",{"points":"22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"}]],
  "sliders-horizontal": [["line",{"x1":21,"x2":14,"y1":4,"y2":4}],["line",{"x1":10,"x2":3,"y1":4,"y2":4}],["line",{"x1":21,"x2":12,"y1":12,"y2":12}],["line",{"x1":8,"x2":3,"y1":12,"y2":12}],["line",{"x1":21,"x2":16,"y1":20,"y2":20}],["line",{"x1":12,"x2":3,"y1":20,"y2":20}],["line",{"x1":14,"x2":14,"y1":2,"y2":6}],["line",{"x1":8,"x2":8,"y1":10,"y2":14}],["line",{"x1":16,"x2":16,"y1":18,"y2":22}]],
  "square-check": [["rect",{"width":18,"height":18,"x":3,"y":3,"rx":2}],["path",{"d":"m9 12 2 2 4-4"}]],
  "list-checks": [["path",{"d":"m3 17 2 2 4-4"}],["path",{"d":"m3 7 2 2 4-4"}],["path",{"d":"M13 6h8"}],["path",{"d":"M13 12h8"}],["path",{"d":"M13 18h8"}]],
  "rotate-ccw": [["path",{"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{"d":"M3 3v5h5"}]],
  "chevron-left": [["path",{"d":"m15 18-6-6 6-6"}]],
  "chevrons-down": [["path",{"d":"m7 6 5 5 5-5"}],["path",{"d":"m7 13 5 5 5-5"}]],
  "users": [["path",{"d":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"}],["circle",{"cx":9,"cy":7,"r":4}],["path",{"d":"M22 21v-2a4 4 0 0 0-3-3.87"}],["path",{"d":"M16 3.13a4 4 0 0 1 0 7.75"}]],

  "circle-alert": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"M12 8v4"}], ["path", {d:"M12 16h.01"}]],
  "circle-check": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"m8 12 2.5 2.5L16 9"}]],
  "ellipsis-horizontal": [["circle", {cx:5,cy:12,r:1.5}], ["circle", {cx:12,cy:12,r:1.5}], ["circle", {cx:19,cy:12,r:1.5}]],
  "trash-2": [["path", {d:"M3 6h18"}], ["path", {d:"M8 6V4h8v2"}], ["path", {d:"m19 6-1 14H6L5 6"}], ["path", {d:"M10 11v6"}], ["path", {d:"M14 11v6"}]],
  "settings-2": [["path", {d:"M4 21v-7"}], ["path", {d:"M4 10V3"}], ["path", {d:"M12 21v-9"}], ["path", {d:"M12 8V3"}], ["path", {d:"M20 21v-5"}], ["path", {d:"M20 12V3"}], ["path", {d:"M1 14h6"}], ["path", {d:"M9 8h6"}], ["path", {d:"M17 16h6"}]],
  "ruler": [["path", {d:"M21.3 8.7 15.3 2.7a1 1 0 0 0-1.4 0L2.7 13.9a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0L21.3 10.1a1 1 0 0 0 0-1.4Z"}], ["path", {d:"m7.5 10.5 2 2"}], ["path", {d:"m10.5 7.5 2 2"}], ["path", {d:"m13.5 4.5 2 2"}]],
  "layout-grid": [["rect", {x:3,y:3,width:7,height:7,rx:1}], ["rect", {x:14,y:3,width:7,height:7,rx:1}], ["rect", {x:3,y:14,width:7,height:7,rx:1}], ["rect", {x:14,y:14,width:7,height:7,rx:1}]],
  "shield-alert": [["path", {d:"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"}], ["path", {d:"M12 8v4"}], ["path", {d:"M12 16h.01"}]],
  "info": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"M12 16v-4"}], ["path", {d:"M12 8h.01"}]],
  "arrow-left-right": [["path", {d:"M8 3 4 7l4 4"}], ["path", {d:"M4 7h16"}], ["path", {d:"m16 21 4-4-4-4"}], ["path", {d:"M20 17H4"}]],
  "home": [["path", {d:"m3 10 9-7 9 7"}], ["path", {d:"M5 9v12h14V9"}], ["path", {d:"M9 21v-6h6v6"}]],
  "star": [["path", {d:"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"}]],
  "briefcase": [["rect", {x:3,y:7,width:18,height:14,rx:2}], ["path", {d:"M8 7V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3"}], ["path", {d:"M3 13h18"}]],
  "clock": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"M12 6v6l4 2"}]],
  "settings": [["path", {d:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"}], ["path", {d:"M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-1.5 2.6-.08-.03a1.65 1.65 0 0 0-1.88.2l-.07.06-3 .01-.03-.08a1.65 1.65 0 0 0-1.4-1.12l-.09-.01-1.5-2.6.06-.06a1.65 1.65 0 0 0 .33-1.82l-.03-.08-1.5-2.6.08-.03a1.65 1.65 0 0 0 1.12-1.4l.01-.09 2.6-1.5.06.06a1.65 1.65 0 0 0 1.82.33l.08-.03 2.6-1.5.03.08a1.65 1.65 0 0 0 1.4 1.12l.09.01 1.5 2.6-.06.06a1.65 1.65 0 0 0-.33 1.82l.03.08 1.5 2.6-.08.03a1.65 1.65 0 0 0-1.12 1.4l-.01.09-2.6 1.5-.06-.06a1.65 1.65 0 0 0-1.82-.33Z"}]],
  "map-pin": [["path", {d:"M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"}], ["circle", {cx:12,cy:10,r:3}]],
  "message-square": [["path", {d:"M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"}]],
  "headphones": [["path", {d:"M3 14v-3a9 9 0 0 1 18 0v3"}], ["path", {d:"M21 16a3 3 0 0 1-3 3h-1v-6h1a3 3 0 0 1 3 3Z"}], ["path", {d:"M3 16a3 3 0 0 0 3 3h1v-6H6a3 3 0 0 0-3 3Z"}]],
  "fuel": [["path", {d:"M3 22h12"}], ["path", {d:"M4 9h10"}], ["path", {d:"M4 22V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17"}], ["path", {d:"M14 13h2l3 3v3a2 2 0 0 0 2 2"}], ["path", {d:"M18 13V8l-3-3"}]],
  "package": [["path", {d:"m12 3 9 5-9 5-9-5 9-5Z"}], ["path", {d:"M3 8v8l9 5 9-5V8"}], ["path", {d:"M12 13v8"}]],
  "link": [["path", {d:"m10 13 4-4"}], ["path", {d:"M15 7.5 17.5 5a4 4 0 0 1 5.5 5.8l-3.2 3.2a4 4 0 0 1-5.7 0"}], ["path", {d:"M9 16.5 6.5 19A4 4 0 0 1 1 13.2l3.2-3.2a4 4 0 0 1 5.7 0"}]],
  "layers": [["path", {d:"m12 2 9 5-9 5-9-5 9-5Z"}], ["path", {d:"m3 12 9 5 9-5"}], ["path", {d:"m3 17 9 5 9-5"}]],
  "shield-check": [["path", {d:"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"}], ["path", {d:"m9 12 2 2 4-4"}]],
  "history": [["path", {d:"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}], ["path", {d:"M3 3v5h5"}], ["path", {d:"M12 7v5l4 2"}]],
  "log-out": [["path", {d:"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"}], ["path", {d:"m16 17 5-5-5-5"}], ["path", {d:"M21 12H9"}]],
  "ticket": [["path", {d:"M2 9a3 3 0 0 0 0 6v3a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3a3 3 0 0 0 0-6V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"}], ["path", {d:"M13 5v2"}], ["path", {d:"M13 11v2"}], ["path", {d:"M13 17v2"}]],
  "lock": [["rect", {x:5,y:11,width:14,height:10,rx:2}], ["path", {d:"M8 11V7a4 4 0 0 1 8 0v4"}]],
  "arrow-left": [["path", {d:"m12 19-7-7 7-7"}], ["path", {d:"M19 12H5"}]],
  "messages-square": [["path", {d:"M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"}], ["path", {d:"M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1"}]],
  "calendar-days": [["path", {d:"M8 2v3"}], ["path", {d:"M16 2v3"}], ["rect", {x:3,y:3,width:18,height:18,rx:2}], ["path", {d:"M3 9h18"}], ["path", {d:"M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01"}]],
  "building": [["path", {d:"M12 10h.01M12 14h.01M12 6h.01M16 10h.01M16 14h.01M16 6h.01M8 10h.01M8 14h.01M8 6h.01"}], ["path", {d:"M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"}], ["rect", {x:4,y:2,width:16,height:20,rx:2}]],
  "file-plus": [["path", {d:"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"}], ["path", {d:"M14 2v5a1 1 0 0 0 1 1h5M9 15h6M12 18v-6"}]],
  "chart-no-axes-column-increasing": [["path", {d:"M5 21v-6M12 21V9M19 21V3"}]],
  "bookmark": [["path", {d:"M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"}]],
  "volume-x": [["path", {d:"M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"}], ["path", {d:"m16.5 14.5 5-5m-5 0 5 5"}]],
  "pin": [["path", {d:"M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"}]],
  "pin-off": [["path", {d:"M12 17v5M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89M2 2l20 20M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"}]],
  "send": [["path", {d:"M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"}], ["path", {d:"M20.7 3.3 9.34 14.66"}]],
  "paperclip": [["path", {d:"m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"}]],
  "at-sign": [["circle", {cx:12,cy:12,r:4}], ["path", {d:"M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"}]],
  "reply": [["path", {d:"M20 18v-2a4 4 0 0 0-4-4H4m5 5-5-5 5-5"}]],
  "flag": [["path", {d:"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"}]],
  "eye-off": [["path", {d:"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.78 10.78 0 0 1-4.207 5.12"}], ["path", {d:"M6.61 6.61A10.75 10.75 0 0 0 2.06 11.65a1 1 0 0 0 0 .7 10.8 10.8 0 0 0 15.83 5.06"}], ["path", {d:"m2 2 20 20"}], ["path", {d:"M9.88 9.88a3 3 0 0 0 4.24 4.24"}]],
  "inbox": [["path", {d:"M4 4h16l2 10v6H2v-6z"}], ["path", {d:"M2 14h6l2 3h4l2-3h6"}]],
  "timer": [["circle", {cx:12,cy:13,r:8}], ["path", {d:"M12 9v4l2 2"}], ["path", {d:"M9 2h6"}]],
  "hourglass": [["path", {d:"M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"}]],
  "printer": [["path", {d:"M6 9V2h12v7"}], ["path", {d:"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"}], ["path", {d:"M6 14h12v8H6z"}]],
  "user": [["path", {d:"M20 21a8 8 0 0 0-16 0"}], ["circle", {cx:12,cy:7,r:4}]],
  "monitor": [["rect", {x:3,y:4,width:18,height:12,rx:2}], ["path", {d:"M8 20h8M12 16v4"}]],
  "server": [["rect", {x:3,y:4,width:18,height:7,rx:1.5}], ["rect", {x:3,y:13,width:18,height:7,rx:1.5}]],
  "key": [["circle", {cx:7.5,cy:15.5,r:4.5}], ["path", {d:"m11 12 9-9M17 6l3 3"}]],
  "copy": [["rect", {x:8,y:8,width:13,height:13,rx:2}], ["path", {d:"M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"}]],
  "image": [["rect", {x:3,y:3,width:18,height:18,rx:2}], ["circle", {cx:9,cy:9,r:2}], ["path", {d:"m21 15-5-5L5 21"}]],
  "tag": [["path", {d:"M3 12V3h9l9 9-9 9z"}], ["circle", {cx:7.5,cy:7.5,r:1.5}]],
  "wrench": [["path", {d:"M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4l-3 3-3-3z"}]],
  "arrow-up-right": [["path", {d:"M7 7h10v10"}], ["path", {d:"M7 17 17 7"}]],
  "circle-dot": [["circle", {cx:12,cy:12,r:10}], ["circle", {cx:12,cy:12,r:1}]],
  "mail": [["rect", {x:3,y:5,width:18,height:14,rx:2}], ["path", {d:"m3 7 9 6 9-6"}]],
  "fingerprint": [["path", {d:"M12 11a2 2 0 0 0-2 2v2"}], ["path", {d:"M14 13v2a2 2 0 0 1-2 2"}], ["path", {d:"M12 5a7 7 0 0 0-7 7v1"}], ["path", {d:"M19 13v-1a7 7 0 0 0-14 0v2"}], ["path", {d:"M16 15v2a4 4 0 0 1-8 0v-4a4 4 0 0 1 8 0v2"}], ["path", {d:"M12 9a3 3 0 0 0-3 3v3"}]],
  "database": [["ellipse", {cx:12,cy:5,rx:9,ry:3}], ["path", {d:"M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"}], ["path", {d:"M3 12c0 1.7 4 3 9 3s9-1.3 9-3"}]],
  "play": [["path", {d:"m8 5 12 7-12 7V5Z"}]],
  "external-link": [["path", {d:"M15 3h6v6"}], ["path", {d:"M10 14 21 3"}], ["path", {d:"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"}]],
  "minus-circle": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"M8 12h8"}]],
  "plus-circle": [["circle", {cx:12,cy:12,r:10}], ["path", {d:"M12 8v8M8 12h8"}]],
  "sun": [["circle", {cx:12,cy:12,r:4}], ["path", {d:"M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"}]],
  "moon": [["path", {d:"M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4Z"}]],
  "arrow-up": [["path", {d:"M12 19V5"}], ["path", {d:"m5 12 7-7 7 7"}]],
  "arrow-down": [["path", {d:"M12 5v14"}], ["path", {d:"m19 12-7 7-7-7"}]],
  "chevron-up": [["path", {d:"m18 15-6-6-6 6"}]],
  "chevron-down": [["path", {d:"m6 9 6 6 6-6"}]],
  "menu": [["line", {x1:4,y1:6,x2:20,y2:6}], ["line", {x1:4,y1:12,x2:20,y2:12}], ["line", {x1:4,y1:18,x2:20,y2:18}]],
  "grip-vertical": [["circle",{"cx":9,"cy":5,"r":1}],["circle",{"cx":9,"cy":12,"r":1}],["circle",{"cx":9,"cy":19,"r":1}],["circle",{"cx":15,"cy":5,"r":1}],["circle",{"cx":15,"cy":12,"r":1}],["circle",{"cx":15,"cy":19,"r":1}]],
  "arrow-up-down": [["path", {d:"m7 15 5 5 5-5"}], ["path", {d:"m7 9 5-5 5 5"}], ["path", {d:"M12 4v16"}]],
  "crown": [["path", {d:"m2 8 5 4 5-8 5 8 5-4-3 12H5L2 8Z"}], ["path", {d:"M6 20h12"}]]
});


export const LUCIDE_SEMANTIC_ICONS = Object.freeze({
  overview: "layout-dashboard",
  dashboard: "layout-dashboard",
  grid: "layout-dashboard",
  boards: "columns-3",
  board: "columns-3",
  "order-intake": "clipboard-list",
  "time-tracker": "clock",
  "fund-tracker": "wallet",
  fueltrack: "fuel",
  fueltrans: "headphones",
  tradelink: "link",
  paseo: "map-pin",
  talkbox: "message-square",
  materials: "package",
  foundation: "layers",
  security: "shield-check",
  roles: "users",
  people: "users",
  settings: "settings",
  acceptance: "circle-check",
  recent: "history",
  logout: "log-out",
  workspace: "briefcase",
  search: "search",
  create: "plus",
  add: "plus",
  close: "x",
  back: "arrow-left",
  open: "arrow-right",
  refresh: "refresh-cw",
  favorite: "star",
  notification: "bell",
  calendar: "calendar-days",
  messages: "messages-square",
  invite: "send",
  edit: "pencil",
  delete: "trash-2",
  restore: "rotate-ccw",
  archive: "archive",
  filter: "filter",
  "check-square": "square-check",
  email: "mail",
  external: "external-link",
  arrows: "arrow-left-right",
  proposals: "plus-circle",
  missing: "minus-circle",
  checks: "list-checks",
  database: "database",
  play: "play",
  fingerprint: "fingerprint",
  trash: "trash-2",
  print: "printer",
  doc: "file-text",
  transfer: "arrow-left-right",
  headset: "headphones",
  "employee-evaluation": "users",
  "tool-traceability": "wrench",
  "task-traceability": "list-checks"
});

function resolveIconName(name) {
  if (typeof name !== "string") return "";
  const canonical = LUCIDE_SEMANTIC_ICONS[name] || name;
  return Object.hasOwn(shapes, canonical) ? canonical : "";
}

function escapeAttribute(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function normalizedSize(value) {
  const size = Number(value);
  return Number.isFinite(size) && size > 0 && size <= 96 ? size : 18;
}

function normalizedStrokeWidth(value) {
  const width = Number(value);
  return Number.isFinite(width) && width >= 0 && width <= 4 ? width : 1.8;
}

function normalizedClassName(value) {
  return String(value || "").split(/\s+/).filter((part) =>
    /^[A-Za-z0-9_-]+$/.test(part)
  ).join(" ");
}

function extraDataAttributes(attributes = {}) {
  return Object.entries(attributes).filter(([name]) =>
    /^data-[a-z0-9-]+$/i.test(name) || /^aria-[a-z0-9-]+$/i.test(name)
  );
}

export function lucideSemanticIconName(name) {
  return resolveIconName(name);
}

export function lucideNodes(name) {
  const canonical = resolveIconName(name);
  if (!canonical) return [];
  return shapes[canonical].map(([tag, attributes]) => [tag, { ...attributes }]);
}

export function lucideMarkup(name) {
  return lucideNodes(name).map(([tag, attributes]) => {
    const markup = Object.entries(attributes).map(([key, value]) =>
      key + '="' + escapeAttribute(value) + '"'
    ).join(" ");
    return "<" + tag + " " + markup + " />";
  }).join(" ");
}

export function lucideSvgMarkup(name, options = {}) {
  const canonical = resolveIconName(name);
  const markup = lucideMarkup(canonical);
  if (!markup) return "";

  const size = normalizedSize(options.size);
  const strokeWidth = normalizedStrokeWidth(options.strokeWidth);
  const className = normalizedClassName(options.className);
  const fill = options.fill ?? "none";
  const stroke = options.stroke ?? "currentColor";
  const label = typeof options.label === "string" && options.label.trim()
    ? options.label.trim()
    : "";
  const attributes = [
    ["class", className],
    ["data-lucide", canonical],
    ["width", size],
    ["height", size],
    ["viewBox", "0 0 24 24"],
    ["fill", fill],
    ["stroke", stroke],
    ["stroke-width", strokeWidth],
    ["stroke-linecap", "round"],
    ["stroke-linejoin", "round"],
    ["role", label ? "img" : ""],
    ["aria-label", label],
    ["aria-hidden", label ? "" : "true"],
    ["focusable", "false"]
  ];
  for (const [name, value] of extraDataAttributes(options.attributes)) {
    attributes.push([name, value]);
  }
  const attributeMarkup = attributes.filter(([, value]) => value !== "")
    .map(([name, value]) => name + '="' + escapeAttribute(value) + '"')
    .join(" ");
  const innerMarkup = typeof options.solidMarkup === "string" && options.solidMarkup
    ? '<g class="icon-outline">' + markup + '</g><g class="icon-solid" fill="currentColor" stroke="none">' +
      options.solidMarkup + "</g>"
    : markup;
  return "<svg " + attributeMarkup + ">" + innerMarkup + "</svg>";
}

export function lucideSvgElement(name, options = {}) {
  const canonical = resolveIconName(name);
  const doc = options.document || globalThis.document;
  if (!canonical || !doc?.createElementNS) return null;

  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  const size = normalizedSize(options.size);
  const strokeWidth = normalizedStrokeWidth(options.strokeWidth);
  const isEllipsis = canonical === "ellipsis-vertical" || canonical === "ellipsis-horizontal";
  const attributes = {
    xmlns: "http://www.w3.org/2000/svg",
    class: normalizedClassName(options.className),
    "data-lucide": canonical,
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: options.fill ?? (isEllipsis ? "currentColor" : "none"),
    stroke: options.stroke ?? (isEllipsis ? "none" : "currentColor"),
    "stroke-width": options.strokeWidth ?? (isEllipsis ? 0 : strokeWidth),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": options.label ? "false" : "true",
    focusable: "false"
  };
  if (options.label) {
    attributes.role = "img";
    attributes["aria-label"] = String(options.label);
  }
  for (const [name, value] of extraDataAttributes(options.attributes)) {
    attributes[name] = String(value);
  }
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== "" && value !== undefined && value !== null) {
      svg.setAttribute(name, String(value));
    }
  }
  for (const [tag, nodeAttributes] of lucideNodes(canonical)) {
    const node = doc.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(nodeAttributes)) {
      node.setAttribute(name, String(value));
    }
    svg.append(node);
  }
  return svg;
}

export const LUCIDE_ICON_NAMES=Object.freeze(Object.keys(shapes));


