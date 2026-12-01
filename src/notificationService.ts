import { resolveBriefOrderNumber } from './briefFormShared';

export type PortalTimestamp =
  | string
  | Date
  | number
  | { toDate?: () => Date; toMillis?: () => number }
  | null
  | undefined;

export function toTimestampMillis(ts: PortalTimestamp): number {
  if (!ts) return 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof ts === 'number') {
    return Number.isFinite(ts) ? ts : 0;
  }
  if (ts instanceof Date) {
    return Number.isFinite(ts.getTime()) ? ts.getTime() : 0;
  }
  if (typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  if (typeof ts.toDate === 'function') {
    const d = ts.toDate();
    return Number.isFinite(d.getTime()) ? d.getTime() : 0;
  }
  return 0;
}

export type BriefWorkflowStatus =
  | 'Brief Submitted'
  | 'Brief Received'
  | 'Brief Reviewed'
  | 'Brief Under Review'
  | 'Quote Ready'
  | 'Payment Pending'
  | 'Order In Progress'
  | 'In Progress'
  | 'Ready for Review'
  | 'Order Delivered'
  | 'Delivered'
  | 'Files Delivered'
  | 'Revision'
  | 'Revision Requested'
  | 'Order Completed'
  | 'Completed';

export type NotificationType =
  | 'brief_submitted'
  | 'status_update'
  | 'payment_pending'
  | 'deliverable'
  | 'message'
  | 'revision_request'
  | 'file_upload'
  | 'delivery_accepted'
  | 'client_review';

export type NotificationFilter = 'all' | 'status' | 'payment' | 'messages' | 'files';

export interface NotificationRecord {
  id: string;
  briefId: string;
  briefTitle: string;
  clientUid: string;
  actorUid: string;
  actorName: string;
  actorRole: 'client' | 'admin';
  recipientRole: 'client' | 'admin';
  recipientUid: string;
  type: NotificationType;
  status: BriefWorkflowStatus;
  title: string;
  body: string;
  read: boolean;
  link: string;
  createdAt: PortalTimestamp;
}

export interface NotificationVisualMeta {
  iconClass: string;
  iconWrapClass: string;
  typeLabel: string;
  filterBucket: 'status' | 'payment' | 'messages' | 'files';
  isUrgent: boolean;
}

export interface NotificationServiceState {
  items: NotificationRecord[];
  unreadCount: number;
  hasUrgentUnread: boolean;
  errorMessage: string | null;
}

export class NotificationService {
  // Helper placeholder class if referenced
}

export interface CompactMessageNotificationView {
  brandLabel: 'PRA';
  orderNumber: string;
  senderName: string;
  preview: string;
}

export function isMessageNotificationType(type: unknown): boolean {
  return type === 'message' || type === 'file_upload';
}

export function isIncomingMessageNotification(
  notification: Partial<NotificationRecord> | null | undefined,
  currentUserUid: string | null | undefined,
  viewerRole: 'client' | 'admin'
): boolean {
  if (!notification || !currentUserUid) return false;
  if (!isMessageNotificationType(notification.type)) return false;

  if (viewerRole === 'client') {
    if (notification.recipientRole !== 'client') return false;
    if (notification.recipientUid !== currentUserUid) return false;
  } else {
    if (notification.recipientRole !== 'admin') return false;
  }

  // Never notify a user for their own message or same-role message
  if (notification.actorUid && notification.actorUid === currentUserUid) return false;
  if (notification.actorRole && notification.actorRole === viewerRole) return false;

  return true;
}

export function isIncomingChatMessage(
  msg: { senderUid?: unknown; senderRole?: unknown } | null | undefined,
  currentUserUid: string | null | undefined,
  viewerRole: 'client' | 'admin'
): boolean {
  if (!msg || !currentUserUid) return false;
  const senderUid = typeof msg.senderUid === 'string' ? msg.senderUid.trim() : '';
  const senderRole = typeof msg.senderRole === 'string' ? msg.senderRole.trim() : '';
  if (senderUid && senderUid === currentUserUid) return false;
  if (senderRole && senderRole === viewerRole) return false;
  return true;
}

export function formatCompactMessageNotification(
  notification: Partial<NotificationRecord>,
  resolvedOrderNumber?: string
): CompactMessageNotificationView {
  const rawTitle = typeof notification.title === 'string' ? notification.title.trim() : '';
  const praOrderFromTitle = /^PRA-[A-Z0-9-]+$/i.test(rawTitle) ? rawTitle.toUpperCase() : '';
  const orderNumber =
    (typeof resolvedOrderNumber === 'string' && resolvedOrderNumber.trim()) ||
    praOrderFromTitle ||
    resolveBriefOrderNumber(notification.briefId || '', {});

  const rawActor = typeof notification.actorName === 'string' ? notification.actorName.trim() : '';
  const senderName = (
    rawActor || (notification.actorRole === 'admin' ? 'Press Ready Art' : 'Client')
  ).slice(0, 60);

  let rawBody = typeof notification.body === 'string' ? notification.body : '';
  const briefTitle = typeof notification.briefTitle === 'string' ? notification.briefTitle.trim() : '';
  if (briefTitle) {
    const quotedPrefix = `“${briefTitle}”:`;
    const straightPrefix = `"${briefTitle}":`;
    if (rawBody.startsWith(quotedPrefix)) {
      rawBody = rawBody.slice(quotedPrefix.length);
    } else if (rawBody.startsWith(straightPrefix)) {
      rawBody = rawBody.slice(straightPrefix.length);
    }
  }
  const normalized = rawBody.replace(/\s+/g, ' ').trim();
  const preview = normalized
    ? normalized.length > 96
      ? `${normalized.slice(0, 93).trim()}...`
      : normalized
    : 'Sent a new message';

  return {
    brandLabel: 'PRA',
    orderNumber,
    senderName,
    preview,
  };
}

export function getNotificationMeta(n: NotificationRecord): NotificationVisualMeta {
  if (n.type === 'payment_pending' || n.status === 'Payment Pending') {
    return {
      iconClass: 'fa-solid fa-credit-card text-[#dc2626]',
      iconWrapClass: 'bg-[#fef2f2] border-[#fca5a5]',
      typeLabel: 'Payment Pending',
      filterBucket: 'payment',
      isUrgent: true,
    };
  }
  switch (n.type) {
    case 'brief_submitted':
      return {
        iconClass: 'fa-solid fa-paper-plane text-[#0b7a4b]',
        iconWrapClass: 'bg-[#eef9f3] border-[#a7dfc0]',
        typeLabel: 'New Brief',
        filterBucket: 'status',
        isUrgent: false,
      };
    case 'deliverable':
      return {
        iconClass: 'fa-solid fa-box-open text-[#0b7a4b]',
        iconWrapClass: 'bg-[#dcfce7] border-[#4ade80]',
        typeLabel: 'Deliverable',
        filterBucket: 'files',
        isUrgent: true,
      };
    case 'file_upload':
      return {
        iconClass: 'fa-solid fa-paperclip text-[#0b7a4b]',
        iconWrapClass: 'bg-[#f3faf6] border-[#cde3d7]',
        typeLabel: 'Attachment',
        filterBucket: 'files',
        isUrgent: false,
      };
    case 'revision_request':
      return {
        iconClass: 'fa-solid fa-rotate-left text-[#0f4c33]',
        iconWrapClass: 'bg-[#eaf8f0] border-[#86d5ab]',
        typeLabel: 'Revision',
        filterBucket: 'messages',
        isUrgent: true,
      };
    case 'message':
      return {
        iconClass: 'fa-solid fa-comment-dots text-[#0b7a4b]',
        iconWrapClass: 'bg-[#eef9f3] border-[#a7dfc0]',
        typeLabel: 'Message',
        filterBucket: 'messages',
        isUrgent: false,
      };
    case 'delivery_accepted':
      return {
        iconClass: 'fa-solid fa-circle-check text-[#15803d]',
        iconWrapClass: 'bg-[#dcfce7] border-[#2cd48b]',
        typeLabel: 'Completed',
        filterBucket: 'status',
        isUrgent: false,
      };
    case 'client_review':
      return {
        iconClass: 'fa-solid fa-star text-[#0b7a4b]',
        iconWrapClass: 'bg-[#eefaf3] border-[#a7dfc0]',
        typeLabel: 'Client Review',
        filterBucket: 'status',
        isUrgent: false,
      };
    case 'status_update':
    default: {
      const isDeliveryStatus =
        n.status === 'Order Delivered' ||
        n.status === 'Ready for Review' ||
        n.status === 'Delivered' ||
        n.status === 'Files Delivered';
      return {
        iconClass: isDeliveryStatus
          ? 'fa-solid fa-box-open text-[#0b7a4b]'
          : 'fa-solid fa-signal text-[#0b7a4b]',
        iconWrapClass: isDeliveryStatus
          ? 'bg-[#dcfce7] border-[#4ade80]'
          : 'bg-[#f3faf6] border-[#cde3d7]',
        typeLabel: isDeliveryStatus ? 'Delivery Update' : 'Status Update',
        filterBucket: 'status',
        isUrgent: isDeliveryStatus,
      };
    }
  }
}
