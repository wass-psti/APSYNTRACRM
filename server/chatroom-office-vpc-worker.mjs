// Inactive VPC Service candidate. Production wrangler.jsonc does not select it.
// The binding must target the single approved private conversion service.
import { handleOfficePreview, OFFICE_PREVIEW_ROUTE } from './chatroom-office-preview-transport.mjs';

export async function routeVpcOfficePreview(request, env, storageFetch = fetch) {
  if (new URL(request.url).pathname !== OFFICE_PREVIEW_ROUTE) {
    return env.ASSETS.fetch(request);
  }
  // Reuse the signed Storage transport. It creates a fresh absolute Request
  // with only the selected format and original bytes after Storage authorizes
  // the read. Never substitute global fetch or accept a caller-supplied target.
  const service = env.CHATROOM_OFFICE_VPC;
  const converter = typeof service?.fetch === 'function'
    ? { fetch: (internal) => service.fetch(internal) }
    : undefined;
  return handleOfficePreview(request, {
    converter,
    storageFetch,
    supabaseUrl: env.SUPABASE_URL,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
  });
}

export default {
  fetch(request, env) {
    return routeVpcOfficePreview(request, env);
  },
};
