import emailjs from '@emailjs/browser';
import type { ArtworkComplexityLevel } from './briefFormShared';

export interface BriefReceivedEmailInput {
  briefId: string;
  title: string;
  description: string;
  clientName: string;
  clientEmail: string;
  serviceCategory?: string;
  printMethod?: string;
  specs?: string;
  numberOfItems: number;
  artworkComplexity: ArtworkComplexityLevel;
}

const DEFAULT_ADMIN_EMAIL = 'shahbaz@PressReadyArt.com';
const PLACEHOLDER_PREFIX = 'MY_EMAILJS_';

function cleanEnvValue(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.startsWith(PLACEHOLDER_PREFIX)) {
    return '';
  }
  return trimmed;
}

export function getEmailJsConfigurationStatus(): {
  configured: boolean;
  missingKeys: string[];
} {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) || ({} as Record<string, string | undefined>);
  const requiredKeys = [
    'VITE_EMAILJS_SERVICE_ID',
    'VITE_EMAILJS_TEMPLATE_ID',
    'VITE_EMAILJS_PUBLIC_KEY',
  ] as const;
  const missingKeys = requiredKeys.filter((key) => !cleanEnvValue(env[key]));
  return {
    configured: missingKeys.length === 0,
    missingKeys: [...missingKeys],
  };
}

function buildPortalBriefUrl(briefId: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/your-order?brief=${encodeURIComponent(briefId)}`;
  }
  return `/your-order?brief=${encodeURIComponent(briefId)}`;
}

function buildPlainSummary(input: BriefReceivedEmailInput, portalLink: string): string {
  const itemLabel = input.numberOfItems === 1 ? '1 item' : `${input.numberOfItems} items`;
  return [
    `Brief Received: ${input.title}`,
    `Client: ${input.clientName} (${input.clientEmail || 'N/A'})`,
    `Service: ${input.serviceCategory || 'Custom Artwork / Prepress'}`,
    `Scope: ${itemLabel} | Complexity: ${input.artworkComplexity}`,
    input.printMethod ? `Print Method: ${input.printMethod}` : '',
    input.specs ? `Specs / Reference: ${input.specs}` : '',
    '',
    'Project Notes:',
    input.description,
    '',
    `View in Client Portal: ${portalLink}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

/**
 * Sends non-blocking 'Brief Received' confirmation emails via EmailJS after
 * a project brief has been persisted to Supabase.
 * Never throws or blocks the caller if configuration is missing or delivery fails.
 */
export async function sendBriefReceivedEmail(
  input: BriefReceivedEmailInput
): Promise<void> {
  try {
    const serviceId = cleanEnvValue(import.meta.env.VITE_EMAILJS_SERVICE_ID);
    const templateId = cleanEnvValue(import.meta.env.VITE_EMAILJS_TEMPLATE_ID);
    const publicKey = cleanEnvValue(import.meta.env.VITE_EMAILJS_PUBLIC_KEY);
    const adminEmail =
      cleanEnvValue(import.meta.env.VITE_EMAILJS_ADMIN_EMAIL) || DEFAULT_ADMIN_EMAIL;

    if (!serviceId || !templateId || !publicKey) {
      console.warn(
        'EmailJS skipped: Set VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, and VITE_EMAILJS_PUBLIC_KEY to enable confirmation emails.'
      );
      return;
    }

    const clientEmail = (input.clientEmail || '').trim();
    const portalLink = buildPortalBriefUrl(input.briefId);
    const summaryMessage = buildPlainSummary(input, portalLink);
    const submittedAt = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const baseParams = {
      email_title: 'Brief Received',
      status: 'Brief Submitted',
      client_name: input.clientName,
      client_email: clientEmail,
      admin_email: adminEmail,
      bcc_email: adminEmail,
      brief_id: input.briefId,
      brief_title: input.title,
      service_category: input.serviceCategory || 'Custom Artwork / Prepress',
      print_method: input.printMethod || 'To be confirmed',
      specs: input.specs || 'Standard prepress specs',
      number_of_items: String(input.numberOfItems),
      artwork_complexity: input.artworkComplexity,
      description: input.description,
      portal_link: portalLink,
      submitted_at: submittedAt,
      message: summaryMessage,
    };

    const deliveries: Promise<unknown>[] = [];

    if (clientEmail) {
      deliveries.push(
        emailjs.send(
          serviceId,
          templateId,
          {
            ...baseParams,
            to_email: clientEmail,
            to_name: input.clientName,
            reply_to: adminEmail,
            subject: `Brief Received: ${input.title} — Press Ready Art`,
          },
          { publicKey }
        )
      );
    }

    if (adminEmail && adminEmail.toLowerCase() !== clientEmail.toLowerCase()) {
      deliveries.push(
        emailjs.send(
          serviceId,
          templateId,
          {
            ...baseParams,
            to_email: adminEmail,
            to_name: 'Press Ready Art Admin',
            reply_to: clientEmail || adminEmail,
            subject: `[Admin Copy] Brief Received: ${input.title} (${input.clientName})`,
          },
          { publicKey }
        )
      );
    }

    if (deliveries.length === 0) return;

    const results = await Promise.allSettled(deliveries);
    results.forEach((res) => {
      if (res.status === 'rejected') {
        console.warn('EmailJS confirmation delivery failed (non-blocking):', res.reason);
      }
    });
  } catch (err) {
    console.warn('EmailJS confirmation skipped due to unexpected error:', err);
  }
}
