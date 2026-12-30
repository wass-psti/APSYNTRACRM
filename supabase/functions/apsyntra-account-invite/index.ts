/** CP-WS-ACCOUNT-INVITE-06: System Admins create employee accounts from Teams.
 * Deploy with JWT verification on. Secrets stay in the Edge runtime only. */
import {createAccountInviteHandler} from './handler.js';

function singleConfiguredKey(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const values = Object.values(parsed as Record<string, unknown>)
        .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()));
      return values.length === 1 ? values[0].trim() : '';
    }
  } catch { return ''; }
  return '';
}

const environment = Object.freeze({
  supabaseUrl: Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '') || '',
  publishableKey: Deno.env.get('WM_SUPABASE_PUBLISHABLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') ||
    singleConfiguredKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')),
  serverSecretKey: Deno.env.get('WM_SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    singleConfiguredKey(Deno.env.get('SUPABASE_SECRET_KEYS')),
  allowedOrigins: Deno.env.get('WM_EDGE_ALLOWED_ORIGINS') || '',
  // Must be listed in Supabase Auth -> URL Configuration -> Redirect URLs.
  redirectTo: Deno.env.get('APSYNTRA_ACCOUNT_INVITE_REDIRECT') ||
    'https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/?auth_action=invite',
});
for (const [name, value] of Object.entries(environment)) {
  if (!value) throw new Error(`Missing required Edge Function environment value: ${name}`);
}

Deno.serve(createAccountInviteHandler({fetch, environment}));
