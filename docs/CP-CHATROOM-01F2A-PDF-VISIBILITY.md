# CP-CHATROOM-01F.2A — PDF rendering lifecycle correction

The genuine recipient preview of the retained two-page QA PDF failed while
Chromium was hidden. The same authenticated account and exact attachment
rendered both pages, 125% zoom and full viewport successfully in the foreground.
The observed canvas dimensions and ink pixel counts matched the sender.

An independent synthetic probe used the same retained synthetic PDF bytes,
same-origin PDF.js assets and a temporary tab in the actual Chromium browser.
The visible baseline rendered successfully; a minimized tab opened the PDF
but left its scheduled animation frame unexecuted. After 30,526 ms it rejected
with "PDF preview timed out. Download the original file." PDF.js 6.5.438 uses
requestAnimationFrame for display rendering.

The correction waits for visible page rendering, cancels interrupted attempts
on visibilitychange, and resumes the current page when visible. Visible
render failures still propagate, and the existing per-attempt timeout, worker
cancellation, raster limits, download behavior and native opening remain.
No CSP, authentication, authorization, database, Storage, dependency or
decoder changes are introduced.

The dedicated unit cases cover initial hidden state, active interruption,
closing while hidden, closing while rendering, real error propagation and
rapid visibility transitions. The existing isolated 21 PDF adapter cases
were repeated across Chromium, WebKit and Firefox with zero browser errors
and no external requests. The packaged/hosted browser suite additionally
exercises initial hidden rendering, close while pending and resume on
visibility for desktop light and mobile dark without removing previous
PDF and portable-image assertions.

Production delivery and genuine operational acceptance of the corrective
revision remain distinct from isolated and integrated test evidence.
