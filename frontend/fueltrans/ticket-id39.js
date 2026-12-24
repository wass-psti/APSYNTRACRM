// CP-FT-TICKET-ID-39: Ticket ID preview on Create Ticket.
//
// The number itself is assigned by the database on insert
// (private.fueltrans_assign_ticket_number, migration 20261123081039): one
// counter row per client and Philippine calendar year, incremented in the same
// transaction as the insert and backed by a unique index, so two tickets can
// never receive the same ID. This module only predicts the next value so the
// form can show it; the saved ticket always carries the database's number.

export const TICKET_PREFIXES = Object.freeze({UNIOIL: 'UNI', ARAMCO: 'ARA', REPHIL: 'REP', PETRON: 'PET'});

/** Calendar year in Asia/Manila, the same clock the database uses. */
export function manilaYear(now = new Date()) {
 return Number(new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Manila', year: 'numeric'}).format(now));
}

export function formatTicketId(client, year, sequence) {
 const prefix = TICKET_PREFIXES[client];
 if (!prefix || !Number.isSafeInteger(year) || !Number.isSafeInteger(sequence) || sequence < 1) return '';
 return `${prefix}-${year}-${String(sequence).padStart(3, '0')}`;
}

/** Highest sequence among references of this client and year (0 when none). */
export function highestSequence(numbers, client, year) {
 const prefix = TICKET_PREFIXES[client];
 if (!prefix) return 0;
 const pattern = new RegExp(`^${prefix}-${year}-(\\d{3,})$`);
 let high = 0;
 for (const value of numbers || []) {
  const match = pattern.exec(String(value || '').trim());
  if (match) high = Math.max(high, Number(match[1]));
 }
 return high;
}

export function nextTicketId(numbers, client, now = new Date()) {
 const year = manilaYear(now);
 return formatTicketId(client, year, highestSequence(numbers, client, year) + 1);
}

/**
 * Reads the references this member can see for the client and year and
 * returns the predicted next ID. `select` is the FuelTrans PostgREST reader.
 */
export async function readNextTicketId(select, client, now = new Date()) {
 const prefix = TICKET_PREFIXES[client];
 if (!prefix) return '';
 const year = manilaYear(now);
 const q = new URLSearchParams({select: 'ticket_number', ticket_number: `like.${prefix}-${year}-*`, order: 'created_at.desc', limit: '200'});
 const rows = await select('fueltrans_tickets', q.toString());
 return formatTicketId(client, year, highestSequence(rows.map(r => r.ticket_number), client, year) + 1);
}

/**
 * CP-FT-UI-27: preferred preview. `readServer(client)` calls
 * public.fueltrans_next_ticket_number_v1, which reads the database counter and is
 * exact even for tickets this member cannot see. If that function is not
 * installed yet, fall back to the visible-ticket estimate above.
 * Returns {ticketNumber, exact}.
 */
export async function previewTicketId(readServer,select,client,now=new Date()){
 if(!TICKET_PREFIXES[client])return {ticketNumber:'',exact:false};
 try{
  const data=await readServer(client);
  const year=manilaYear(now);
  const expected=new RegExp(`^${TICKET_PREFIXES[client]}-${year}-\\d{3,}$`);
  if(expected.test(String(data?.ticketNumber||'')))return {ticketNumber:data.ticketNumber,exact:true};
 }catch{/* function not installed or unreachable: estimate instead */}
 return {ticketNumber:await readNextTicketId(select,client,now),exact:false};
}
