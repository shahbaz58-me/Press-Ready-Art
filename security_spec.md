# Press Ready Art Client Portal — Supabase Security Specification

## 1. Data & Access Invariants
1. **Identity & Ownership Invariant**: A `briefs` row can only be created by an authenticated Supabase user (`auth.uid()`) with a verified email (`email_confirmed_at` / `email_verified`), where `client_id = auth.uid()` and `status = 'Brief Submitted'`.
2. **Privilege Isolation Invariant**: Users can never self-elevate or modify admin roles. Admin privileges are resolved strictly by the database `is_admin()` RPC/RLS check and verified studio admin membership.
3. **Table & Private Storage Isolation Invariant**: Every read and write on `briefs`, `messages`, `deliverables`, `revisions`, and `reviews` is gated by PostgreSQL Row Level Security (RLS) matching ownership (`client_id = auth.uid()` or lowercase `client_email` match) or `is_admin()`, preventing cross-client data access. Private Storage buckets (`brief-references`, `deliverables`, `payment-proofs`) issue time-limited signed URLs only to authorized callers.
4. **Query Enforcer & PII Isolation Invariant**: Listing `briefs` is scoped by Supabase RLS to the authenticated client's own records; sensitive admin-only fields (`adminNotes`, `admin_notes`, `internalNotes`, `internalActivityLogs`, `paymentVerifiedAt`, `paymentVerifiedBy`, `privateFilePath`, `storagePath`) are stripped from client views.
5. **Workflow & Terminal State Lock Invariant**: Only canonical statuses are valid. Explicit client delivery acceptance invokes the `client_accept_delivery` Supabase RPC (`accepted_at = now()`, `accepted_by = auth.uid()`), and revision requests invoke the `client_request_revision` RPC. Once a brief reaches `Order Completed`, client brief mutations are locked.
6. **Notification Isolation Invariant**: `notifications` rows can only be read or marked read by the intended recipient (`recipient_uid = auth.uid()` for clients, or `is_admin()` for studio notifications).
7. **Admin-Only Commercial & Deliverable Gating Invariant**: Pricing (`quoted_price`, `currency`), payment verification (`payment_status`, `payment_verified_at`, `payment_verified_by`, `payment_link`), and deliverable release flags can never be modified by clients. Final deliverable downloads (`is_preview = false`) require authenticated ownership, verified payment (`payment_status = 'verified'`), and explicit delivery acceptance.
8. **No Public Unauthenticated Tracking**: Public unauthenticated order tracking routes and tokens are disabled; all order status, proof previews, messages, and deliverables require authenticated Supabase sessions.

## 2. Blocked Attack Payloads
1. **Unverified Email Spoof (`briefs` insert)**: Blocked client-side (`isVerifiedClientIdentity`) and by Supabase Auth / RLS verification.
2. **Cross-Tenant Identity Spoof (`briefs` insert)**: Client supplying another user's `client_id` is rejected by Supabase RLS (`client_id = auth.uid()`).
3. **State Shortcutting on Creation (`briefs` insert)**: Client attempts to create an order with `status = 'Order Completed'` or `payment_status = 'verified'` -> rejected by RLS and sanitized payload builders (`buildSupabaseBriefInsertPayload`).
4. **Client Tampering with Pricing or Payment Verification**: Clients cannot set `quoted_price`, `payment_status = 'verified'`, or `final_files_url`.
5. **Orphaned Message / Cross-Order Read**: Supabase RLS blocks reading or inserting `messages` for briefs not owned by `auth.uid()`.
6. **Direct Public Access to Deliverables**: Storage buckets remain private; unaccepted or unpaid orders cannot access `is_preview = false` final deliverable files.
