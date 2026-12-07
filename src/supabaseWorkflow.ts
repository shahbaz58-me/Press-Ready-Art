import { requireSupabase } from './supabase';
import type { Tables, TablesInsert, TablesUpdate, Json } from './supabase.types';
import {
  isAbortedOrTeardownError,
  isTransientBriefFetchError,
  type RealtimeSubscriptionStatus,
} from './clientWorkflow';

export type SupabaseBrief = Tables<'briefs'>;
export type BriefCreate = TablesInsert<'briefs'>;
export type SupabaseBlogPost = Tables<'blog_posts'>;
export type BlogPostCreate = TablesInsert<'blog_posts'>;
export type BlogPostUpdate = TablesUpdate<'blog_posts'>;

let subscriptionInstanceSeq = 0;
function nextSubscriptionTopic(baseTopic: string): string {
  subscriptionInstanceSeq += 1;
  return `${baseTopic}:${subscriptionInstanceSeq}`;
}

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

export async function updateBrief(briefId: string, changes: Partial<Tables<'briefs'>>) {
  const { data, error } = await requireSupabase().from('briefs').update(changes).eq('id', briefId).select().single();
  if (error) throw error;
  return data;
}

export function subscribeBrief(briefId: string, callback: (brief: SupabaseBrief | null) => void) {
  const client = requireSupabase();
  let disposed = false;
  const refresh = async () => {
    const { data, error } = await client.from('briefs').select('*').eq('id', briefId).maybeSingle();
    if (!disposed && !error) callback(data);
  };
  void refresh();
  const channel = client.channel(nextSubscriptionTopic('brief:' + briefId))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'briefs', filter: 'id=eq.' + briefId }, () => { if (!disposed) void refresh(); })
    .subscribe();
  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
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

export function subscribeMessages(briefId: string, callback: (rows: Tables<'messages'>[]) => void) {
  const client = requireSupabase();
  let disposed = false;
  const refresh = async () => {
    const { data, error } = await client.from('messages').select('*').eq('brief_id', briefId).order('created_at', { ascending: true });
    if (!disposed && !error) callback(data ?? []);
  };
  void refresh();
  const channel = client.channel(nextSubscriptionTopic('messages:' + briefId))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'brief_id=eq.' + briefId }, () => { if (!disposed) void refresh(); })
    .subscribe();
  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export async function insertOrderEvent(input: TablesInsert<'order_events'>) {
  if (!input.brief_id || input.actor_role !== 'client') {
    throw new Error('Client activity event requires an owned brief and client actor.');
  }
  const { data, error } = await requireSupabase().rpc('client_log_order_event', {
    p_brief_id: input.brief_id,
    p_action: input.action,
    p_details: (input.details ?? {}) as Json,
  });
  if (error) throw error;
  return data;
}

export async function addClientReferenceFiles(
  briefId: string,
  files: Array<Record<string, unknown>>
) {
  if (!files.length) return null;
  const { data, error } = await requireSupabase().rpc('client_add_reference_files', {
    p_brief_id: briefId,
    p_files: files as unknown as Json,
  });
  if (error) throw error;
  return data;
}

export async function updateClientBriefDetails(input: {
  briefId: string;
  title: string;
  description: string;
  serviceCategory: string;
  numberOfItems: number;
  artworkComplexity: string;
  printMethod: string;
  specs: string;
}) {
  const { data, error } = await requireSupabase().rpc('client_update_brief_details', {
    p_brief_id: input.briefId,
    p_title: input.title,
    p_description: input.description,
    p_service_category: input.serviceCategory,
    p_number_of_items: input.numberOfItems,
    p_artwork_complexity: input.artworkComplexity,
    p_print_method: input.printMethod,
    p_specs: input.specs,
  });
  if (error) throw error;
  return data;
}

export async function archiveClientBrief(briefId: string) {
  const { data, error } = await requireSupabase().rpc('client_archive_brief', {
    p_brief_id: briefId,
  });
  if (error) throw error;
  return data;
}

export async function submitClientReview(input: {
  briefId: string;
  rating: number;
  headline: string;
  comment: string;
}) {
  const { data, error } = await requireSupabase().rpc('client_submit_review', {
    p_brief_id: input.briefId,
    p_rating: input.rating,
    p_headline: input.headline,
    p_comment: input.comment,
  });
  if (error) throw error;
  return data;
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

export async function checkIsAdmin(): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc('is_admin');
  if (error) return false;
  return data === true;
}

export interface SubscribeClientBriefsOptions {
  onStatusChange?: (status: RealtimeSubscriptionStatus, error?: unknown) => void;
  maxInitialRetries?: number;
  fetchRetryDelayMs?: number;
}

export function subscribeClientBriefs(
  clientId: string,
  callback: (rows: SupabaseBrief[]) => void,
  onError?: (error: unknown) => void,
  options?: SubscribeClientBriefsOptions
) {
  const client = requireSupabase();
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let fetchAttempt = 0;
  let hasDeliveredSnapshot = false;
  let hadRealtimeInterruption = false;
  const maxInitialRetries = Math.max(0, options?.maxInitialRetries ?? 1);
  const fetchRetryDelayMs = Math.max(50, options?.fetchRetryDelayMs ?? 600);

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const refresh = async (isRetry = false) => {
    if (disposed) return;
    if (!isRetry) {
      fetchAttempt = 0;
      clearRetryTimer();
    }
    try {
      const { data, error } = await client
        .from('briefs')
        .select('*')
        .eq('client_id', clientId)
        .order('updated_at', { ascending: false });
      if (disposed) return;
      if (error) {
        if (isAbortedOrTeardownError(error)) return;
        if (
          !hasDeliveredSnapshot &&
          isTransientBriefFetchError(error) &&
          fetchAttempt < maxInitialRetries
        ) {
          fetchAttempt += 1;
          clearRetryTimer();
          retryTimer = setTimeout(() => {
            retryTimer = null;
            void refresh(true);
          }, fetchRetryDelayMs * fetchAttempt);
          return;
        }
        onError?.(error);
        return;
      }
      hasDeliveredSnapshot = true;
      fetchAttempt = 0;
      callback(data ?? []);
    } catch (thrownErr) {
      if (disposed || isAbortedOrTeardownError(thrownErr)) return;
      if (
        !hasDeliveredSnapshot &&
        isTransientBriefFetchError(thrownErr) &&
        fetchAttempt < maxInitialRetries
      ) {
        fetchAttempt += 1;
        clearRetryTimer();
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void refresh(true);
        }, fetchRetryDelayMs * fetchAttempt);
        return;
      }
      onError?.(thrownErr);
    }
  };

  options?.onStatusChange?.('CONNECTING');
  void refresh(false);

  const channel = client
    .channel(nextSubscriptionTopic(`client_briefs:${clientId}`))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'briefs', filter: `client_id=eq.${clientId}` },
      () => {
        if (!disposed) {
          void refresh(false);
        }
      }
    )
    .subscribe((status, err) => {
      if (disposed) return;
      if (status === 'SUBSCRIBED') {
        const shouldReconcile = hadRealtimeInterruption;
        hadRealtimeInterruption = false;
        options?.onStatusChange?.('SUBSCRIBED');
        if (shouldReconcile) {
          void refresh(false);
        }
        return;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        hadRealtimeInterruption = true;
        if (options?.onStatusChange) {
          options.onStatusChange(status, err);
        } else if (status === 'CHANNEL_ERROR') {
          onError?.(err ?? new Error('Realtime channel error on briefs subscription.'));
        }
      }
    });

  return () => {
    disposed = true;
    clearRetryTimer();
    void client.removeChannel(channel);
  };
}

export function subscribeAllBriefsAdmin(
  callback: (rows: SupabaseBrief[]) => void,
  onError?: (error: unknown) => void
) {
  const client = requireSupabase();
  let disposed = false;
  const refresh = async () => {
    const { data, error } = await client
      .from('briefs')
      .select('*')
      .order('updated_at', { ascending: false });
    if (disposed) return;
    if (error) {
      onError?.(error);
      return;
    }
    callback(data ?? []);
  };
  void refresh();
  const channel = client
    .channel(nextSubscriptionTopic('admin_briefs:all'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'briefs' }, () => {
      if (!disposed) void refresh();
    })
    .subscribe((status) => {
      if (!disposed && status === 'CHANNEL_ERROR') {
        onError?.(new Error('Realtime channel error on admin briefs subscription.'));
      }
    });
  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export async function listDeliverables(briefId: string) {
  const { data, error } = await requireSupabase()
    .from('deliverables')
    .select('*')
    .eq('brief_id', briefId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function addDeliverable(input: TablesInsert<'deliverables'>) {
  const { data, error } = await requireSupabase().from('deliverables').insert(input).select().single();
  if (error) throw error;
  return data;
}

export function subscribeDeliverables(
  briefId: string,
  callback: (rows: Tables<'deliverables'>[]) => void,
  onError?: (error: unknown) => void
) {
  const client = requireSupabase();
  let disposed = false;
  const refresh = async () => {
    const { data, error } = await client
      .from('deliverables')
      .select('*')
      .eq('brief_id', briefId)
      .order('created_at', { ascending: false });
    if (disposed) return;
    if (error) {
      onError?.(error);
      return;
    }
    callback(data ?? []);
  };
  void refresh();
  const channel = client
    .channel(nextSubscriptionTopic(`deliverables:${briefId}`))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'deliverables', filter: `brief_id=eq.${briefId}` },
      () => {
        if (!disposed) void refresh();
      }
    )
    .subscribe();
  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export async function markMessageClientRead(messageId: string) {
  const { error } = await requireSupabase()
    .from('messages')
    .update({ client_read_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw error;
}

export async function markMessageAdminRead(messageId: string) {
  const { error } = await requireSupabase()
    .from('messages')
    .update({ admin_read_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw error;
}

export function subscribeNotifications(
  recipientId: string,
  callback: (rows: Tables<'notifications'>[]) => void,
  onError?: (error: unknown) => void
) {
  const client = requireSupabase();
  let disposed = false;
  const refresh = async () => {
    const { data, error } = await client
      .from('notifications')
      .select('*')
      .eq('recipient_id', recipientId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (disposed) return;
    if (error) {
      onError?.(error);
      return;
    }
    callback(data ?? []);
  };
  void refresh();
  const channel = client
    .channel(nextSubscriptionTopic(`notifications:${recipientId}`))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${recipientId}` },
      () => {
        if (!disposed) void refresh();
      }
    )
    .subscribe();
  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export async function addNotification(input: TablesInsert<'notifications'>) {
  const { data, error } = await requireSupabase().from('notifications').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function markNotificationRead(notificationId: string) {
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);
  if (error) throw error;
}

export async function markAllNotificationsReadForUser(notificationIds: string[]) {
  if (!notificationIds.length) return;
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', notificationIds);
  if (error) throw error;
}

export async function submitPaymentProof(input: TablesInsert<'payment_proofs'>) {
  const { data, error } = await requireSupabase().from('payment_proofs').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function listPaymentProofs(briefId: string) {
  const { data, error } = await requireSupabase()
    .from('payment_proofs')
    .select('*')
    .eq('brief_id', briefId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function updatePaymentProof(
  proofId: string,
  changes: Partial<Tables<'payment_proofs'>>
) {
  const { data, error } = await requireSupabase()
    .from('payment_proofs')
    .update(changes)
    .eq('id', proofId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listAdminBlogPosts(): Promise<SupabaseBlogPost[]> {
  const { data, error } = await requireSupabase()
    .from('blog_posts')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getBlogPostById(postId: string): Promise<SupabaseBlogPost | null> {
  const { data, error } = await requireSupabase()
    .from('blog_posts')
    .select('*')
    .eq('id', postId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function isBlogSlugAvailable(
  slug: string,
  excludePostId?: string
): Promise<boolean> {
  let query = requireSupabase()
    .from('blog_posts')
    .select('id')
    .eq('slug', slug)
    .limit(1);
  if (excludePostId) {
    query = query.neq('id', excludePostId);
  }
  const { data, error } = await query;
  if (error) throw error;
  return !data || data.length === 0;
}

export async function createBlogPost(input: BlogPostCreate): Promise<SupabaseBlogPost> {
  const { data, error } = await requireSupabase()
    .from('blog_posts')
    .insert(input)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateBlogPost(
  postId: string,
  changes: BlogPostUpdate
): Promise<SupabaseBlogPost> {
  const { data, error } = await requireSupabase()
    .from('blog_posts')
    .update(changes)
    .eq('id', postId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteBlogPost(postId: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('blog_posts')
    .delete()
    .eq('id', postId);
  if (error) throw error;
}
