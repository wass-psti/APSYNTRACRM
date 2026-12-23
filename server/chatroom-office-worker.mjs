// Deliberately not selected by the production wrangler.jsonc.
import { DurableObject } from 'cloudflare:workers';
import { createPrivateOfficeBinding, routeOfficePreview } from './chatroom-office-private-binding.mjs';

export class ChatroomOfficeContainer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.binding = createPrivateOfficeBinding(ctx.container, {
      instance: env.CHATROOM_OFFICE_INSTANCE,
      wait: (ms) => scheduler.wait(ms),
    });
    // A DO may restart while its container remains running.
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(60_000));
    }
  }
  fetch(request) {
    return this.binding.fetch(request);
  }
}

export default { fetch: (request, env) => routeOfficePreview(request, env) };
