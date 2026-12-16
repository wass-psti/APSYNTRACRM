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
 body,
 preserveContent = false
} = {}) {
 const oldSidebar = existing.querySelector('.aps-sidebar');
 const oldNavScroll = oldSidebar?.querySelector('.sidebar-nav-scroll');
 const scrollTop = oldNavScroll?.scrollTop ?? 0;

 if (renderedSidebarSignature !== sidebarSignature) {
  const scroll = scrollTop;
  const template = existing.ownerDocument.createElement('template');
  template.innerHTML = renderSidebar();
  oldSidebar?.replaceWith(template.content.firstElementChild);
  const navScroll = existing.querySelector('.sidebar-nav-scroll');
  if (navScroll) navScroll.scrollTop = scroll;
 } else {
  const activeHref = selectedNavigation.startsWith('recent:')
   ? '#/boards/' + selectedNavigation.slice(7)
   : selectedNavigation ? '#/' + selectedNavigation : '';
  for (const link of existing.querySelectorAll('.aps-sidebar a.nav-link')) {
   const path = link.getAttribute('href') || '';
   const active = !!activeHref && path === activeHref;
   link.classList.toggle('active', active);
   if (active && link.getAttribute('aria-current') !== 'page') link.setAttribute('aria-current', 'page');
   else if (!active && link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
  }
  if (oldNavScroll) oldNavScroll.scrollTop = scrollTop;
 }

 const crumb = existing.querySelector('.breadcrumb strong');
 if (crumb.textContent !== breadcrumb) existing.querySelector('.breadcrumb strong').textContent = breadcrumb;
 existing.querySelector('.top-avatar').innerHTML = avatarMarkup;
 if (!preserveContent) existing.querySelector('.main-content').innerHTML = body;
}
