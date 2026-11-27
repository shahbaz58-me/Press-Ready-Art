import { User } from 'firebase/auth';
import {
  Firestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';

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
  createdAt: Timestamp | null;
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
