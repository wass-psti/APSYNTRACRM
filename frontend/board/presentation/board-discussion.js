/** Asks the app to open Board Discussion, which uses the updates panel. */
export function openBoardDiscussion(doc=globalThis.document){
 const view=doc?.defaultView;
 if(view)doc.dispatchEvent(new view.CustomEvent('apsyntra:boards:discussion'));
}
