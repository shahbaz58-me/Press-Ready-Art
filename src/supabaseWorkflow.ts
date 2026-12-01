import { requireSupabase } from './supabase';
import type { Tables, TablesInsert, Json } from './supabase.types';

export type SupabaseBrief = Tables<'briefs'>;
export type BriefCreate = TablesInsert<'briefs'>;

/** Initial workflow data-access layer. IDs are preserved during import to avoid duplicate orders. */
export async function createBrief(record: BriefCreate) {
  const { data, error } = await requireSupabase().from('briefs').insert(record).select().single();
  if (error) throw error;
  return data;
}
export async function getBrief(briefId: string) {
  const { data, error } = await requireSupabase().from('briefs').select('*').eq('id', briefId).maybeSingle();
  if (error) throw error;
  return data;
}
export async function listClientBriefs(clientId: string) {
  const { data, error } = await requireSupabase().from('briefs').select('*').eq('client_id', clientId).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
export async function updateBrief(briefId: string, changes: Tables<'briefs'>['status'] extends never ? never : Partial<Tables<'briefs'>>) {
  const { data, error } = await requireSupabase().from('briefs').update(changes).eq('id', briefId).select().single();
  if (error) throw error;
  return data;
}
export async function subscribeBrief(briefId: string, callback: (brief: SupabaseBrief | null) => void) {
  const client = requireSupabase();
  // Initial fetch closes the gap before the realtime subscription becomes active.\n  const refresh = async () => { const { data, error } = await client.from('briefs').select('*').eq('id', briefId).maybeSingle(); if (!error) callback(data); };\n  void refresh();\n  const channel = client.channel('brief:'+briefId).on('postgres_changes', { event: '*', schema: 'public', table: 'briefs', filter: 'id=eq.'+briefId }, async () => {
    const { data, error } = await client.from('briefs').select('*').eq('id', briefId).maybeSingle();
    if (!error) callback(data);
  }).subscribe();
  return () => { void client.removeChannel(channel); };
}
export async function addMessage(input: TablesInsert<'messages'>) {
  const { data, error } = await requireSupabase().from('messages').insert(input).select().single();
  if (error) throw error;
  return data;
}
export async function listMessages(briefId: string) {
  const { data, error } = await requireSupabase().from('messages').select('*').eq('brief_id', briefId).order('created_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}
export async function subscribeMessages(briefId: string, callback: (rows: Tables<'messages'>[]) => void) {
  const client = requireSupabase();
  const refresh = async () => { const { data, error } = await client.from('messages').select('*').eq('brief_id', briefId).order('created_at', { ascending: true }); if (!error) callback(data ?? []); };\n  void refresh();\n  const channel = client.channel('messages:'+briefId).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'brief_id=eq.'+briefId }, async () => {
    const { data, error } = await client.from('messages').select('*').eq('brief_id', briefId).order('created_at', { ascending: true });
    if (!error) callback(data ?? []);
  }).subscribe();
  return () => { void client.removeChannel(channel); };
}
export async function insertOrderEvent(input: TablesInsert<'order_events'>) {
  const { error } = await requireSupabase().from('order_events').insert(input);
  if (error) throw error;
}
export async function importLegacyBrief(id: string, clientId: string, clientEmail: string, clientName: string, legacy: Record<string, unknown>) {
  const payload: BriefCreate = { id, client_id: clientId, client_email: clientEmail, client_name: clientName, brief_data: legacy as Json, status: String(legacy.status ?? 'Brief Submitted') };
  return createBrief(payload);
}


/** Atomic client revision request: server validates ownership, stage, allowance, and records history. */
export async function requestClientRevision(briefId: string, note: string) {
  const { data, error } = await requireSupabase().rpc('client_request_revision', { p_brief_id: briefId, p_note: note });
  if (error) throw error;
  return data;
}


/** Client acceptance is server-validated against the latest non-preview delivery. */
export async function acceptLatestDelivery(briefId: string) {
  const { data, error } = await requireSupabase().rpc('client_accept_delivery', { p_brief_id: briefId });
  if (error) throw error;
  return data;
}
