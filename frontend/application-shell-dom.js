/**
 * Update the existing CRM shell for a same-scope route or data refresh.
 * The caller decides whether the current signed-in user/workspace may reuse
 * the shell; this function only reconciles its presentation DOM.
 */
export function updateExistingApplicationShell({
 existing,
 renderedSidebarSignature,
 sidebarSignature,
 renderSidebar,
 selectedNavigation,
 breadcrumb,
 avatarMarkup,
 avatarInitials,
 body,
 preserveContent = false
} = {}) {
 const oldSidebar = existing.querySelector('.aps-sidebar');
 const oldNavScroll = oldSidebar?.querySelector('.sidebar-nav-scroll');
 const scrollTop = oldNavScroll?.scrollTop ?? 0;

 if (renderedSidebarSignature !== sidebarSignature) {
  const scroll = scrollTop;
  const focused = existing.ownerDocument.activeElement;
  const focusKey = focused?.closest('.aps-sidebar') === oldSidebar ? focused.dataset.sidebarFocus : null;
  const template = existing.ownerDocument.createElement('template');
  template.innerHTML = renderSidebar();
  oldSidebar?.replaceWith(template.content.firstElementChild);
  const navScroll = existing.querySelector('.sidebar-nav-scroll');
  if (navScroll) navScroll.scrollTop = scroll;
  if (focusKey) {
   const replacement = [...existing.querySelectorAll('.aps-sidebar [data-sidebar-focus]')]
    .find(node=>node.dataset.sidebarFocus===focusKey&&!node.closest('[hidden]'));
   replacement?.focus({preventScroll:true});
  }
 } else {
  const activeHref = selectedNavigation.startsWith('recent:')
   ? '#/boards/' + selectedNavigation.slice(7)
   : selectedNavigation ? '#/' + selectedNavigation : '';
  for (const link of existing.querySelectorAll('.aps-sidebar a.nav-link')) {
   const path = link.getAttribute('href') || '';
   const active = !!activeHref && path === activeHref;
   link.classList.toggle('active', active);
   const current = active && !link.closest('.aps-sidebar-app-group')?.querySelector('[data-sidebar-child][aria-current="page"]');
   if (current) {
    if (link.getAttribute('aria-current') !== 'page') link.setAttribute('aria-current', 'page');
   } else if (link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
  }
  if (oldNavScroll && oldNavScroll.scrollTop !== scrollTop) oldNavScroll.scrollTop = scrollTop;
 }

 const crumb=existing.querySelector('.breadcrumb strong');
 if(crumb.textContent!==breadcrumb)crumb.textContent=breadcrumb;
 const avatar=existing.querySelector('.top-avatar');
 // A hydrated avatar has a signed src and visibility state that intentionally
 // differs from the initial markup. Keep its nodes; the avatar hydrator owns
 // the image reference, cancellation and fallback for the current signed user.
 const fallback=avatar.querySelector('[data-avatar-initials]');
 const image=avatar.querySelector('img[data-avatar-current]');
 if(avatarInitials!==undefined&&fallback&&image){
  if(fallback.textContent!==avatarInitials)fallback.textContent=avatarInitials;
 }else if(avatar.innerHTML!==avatarMarkup)avatar.innerHTML=avatarMarkup;
 if (!preserveContent) existing.querySelector('.main-content').innerHTML = body;
}
