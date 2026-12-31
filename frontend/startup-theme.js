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
 document.documentElement.dataset.apsMondayTheme=theme;
})();
