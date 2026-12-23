// Backdrops may dismiss read-only surfaces, but never an editor.
export const FORM_DISMISS_EVENT='aps:form-dismiss';

export function isOverlayDismissClick(event,overlay,selector,{allowBackdrop=false}={}){
 if(!overlay||event?.defaultPrevented)return false;
 if(event.target===overlay)return allowBackdrop;
 const control=event.target?.closest?.(selector);
 return !!control&&overlay.contains(control)&&!control.disabled;
}
