/**
 * Applies the saved theme before first paint so the startup splash never flashes
 * the wrong background. Presentation only; monday-inspired-ui.js stays the owner
 * of this preference (same key, same default) once the modules have loaded.
 */
(()=>{
 'use strict';
 let theme='light';
 try{if(localStorage.getItem('apsyntra.monday-ui-theme')==='dark')theme='dark';}
 catch{/* Private-mode storage may be unavailable. */}
 const root=document.documentElement,bar=document.querySelector?.('meta[name="theme-color"]');
 // The phone's status bar and the installed app's title bar follow the theme.
 const paint=()=>bar?.setAttribute('content',root.dataset.apsMondayTheme==='dark'?'#161a21':'#ffffff');
 root.dataset.apsMondayTheme=theme;paint();
 if(typeof MutationObserver!=='undefined')new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['data-aps-monday-theme']});
 // iPhone and iPad enlarge the whole page when a field under 16px is tapped, and stay
 // enlarged. This stops only that; pinching to zoom still works there. Android has no
 // such behaviour, and the same setting would block its pinch zoom, so it is left out.
 const ios=/iP(?:hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const view=document.querySelector?.('meta[name="viewport"]');
 if(ios&&view)view.content+=', maximum-scale=1';
})();
