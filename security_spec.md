# Press Ready Art Client Portal — Security Specification

## 1. Supabase Data & Access Invariants
1. **Identity & Ownership Invariant**: A `briefs` row can only be created by an authenticated Supabase user (`auth.uid()`) with a verified email (`email_confirmed_at` / `email_verified`), where `client_id = auth.uid()` and `status = 'Brief Submitted'`.
2. **Privilege Isolation Invariant**: Users can never self-elevate or modify admin roles. Admin privileges are resolved strictly by the database `is_admin()` RPC/RLS check and verified studio admin membership.
3. **Table & Private Storage Isolation Invariant**: Every read and write on `briefs`, `messages`, `deliverables`, `revisions`, and `reviews` is gated by PostgreSQL Row Level Security (RLS) matching ownership (`client_id = auth.uid()` or lowercase `client_email` match) or `is_admin()`, preventing cross-client data access. Private Storage buckets (`brief-references`, `deliverables`, `payment-proofs`) issue time-limited signed URLs only to authorized callers.
4. **Query Enforcer & PII Isolation Invariant**: Listing `briefs` is scoped by Supabase RLS to the authenticated client's own records; sensitive admin-only fields (`adminNotes`, `admin_notes`, `internalNotes`, `internalActivityLogs`, `paymentVerifiedAt`, `paymentVerifiedBy`, `privateFilePath`, `storagePath`) are stripped from client views.
5. **Workflow & Terminal State Lock Invariant**: Only canonical statuses are valid. Explicit client delivery acceptance invokes the `client_accept_delivery` Supabase RPC (`accepted_at = now()`, `accepted_by = auth.uid()`), and revision requests invoke the `client_request_revision` RPC. Once a brief reaches `Order Completed`, client brief mutations are locked.
6. **Notification Isolation Invariant**: `notifications` rows can only be read or marked read by the intended recipient (`recipient_uid = auth.uid()` for clients, or `is_admin()` for studio notifications).
7. **Admin-Only Commercial & Deliverable Gating Invariant**: Pricing (`quoted_price`, `currency`), payment verification (`payment_status`, `payment_verified_at`, `payment_verified_by`, `payment_link`), and deliverable release flags can never be modified by clients. Final deliverable downloads (`is_preview = false`) require authenticated ownership, verified payment (`payment_status = 'verified'`), and explicit delivery acceptance.
8. **No Public Unauthenticated Tracking**: Public unauthenticated order tracking routes and tokens are disabled; all order status, proof previews, messages, and deliverables require authenticated Supabase sessions.

## 2. Blocked Supabase Attack Payloads
1. **Unverified Email Spoof (`briefs` insert)**: Blocked client-side (`isVerifiedClientIdentity`) and by Supabase Auth / RLS verification.
2. **Cross-Tenant Identity Spoof (`briefs` insert)**: Client supplying another user's `client_id` is rejected by Supabase RLS (`client_id = auth.uid()`).
3. **State Shortcutting on Creation (`briefs` insert)**: Client attempts to create an order with `status = 'Order Completed'` or `payment_status = 'verified'` -> rejected by RLS and sanitized payload builders (`buildSupabaseBriefInsertPayload`).
4. **Client Tampering with Pricing or Payment Verification**: Clients cannot set `quoted_price`, `payment_status = 'verified'`, or `final_files_url`.
5. **Orphaned Message / Cross-Order Read**: Supabase RLS blocks reading or inserting `messages` for briefs not owned by `auth.uid()`.
6. **Direct Public Access to Deliverables**: Storage buckets remain private; unaccepted or unpaid orders cannot access `is_preview = false` final deliverable files.

---

## 3. Firestore Security Invariants (Phase 0 TDD)
1. **Default-Deny Catch-All**: Every path not explicitly matched in `firestore.rules` is denied for all reads and writes.
2. **Verified Email & Path Hardening**: All mutations require `request.auth != null`, `request.auth.token.email_verified == true`, and `isValidId(...)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on single-document path IDs.
3. **Split PII Isolation**: `/users/{userId}` holds only non-PII (`uid`, `displayName`, `createdAt`, `updatedAt`); PII (`email`) is isolated in `/users/{userId}/private/info` readable/writable only by the owner or `isAdmin()`.
4. **Master Gate & Anti-Update-Gap**: `/briefs/{briefId}/messages/{messageId}` validates parent `/briefs/{briefId}` ownership via `get()`, and every create/update calls its standalone `isValid[Entity]()` validator plus `affectedKeys().hasOnly(...)` action allowlists.
5. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` must equal `request.time`; `clientUid`, `id`, `uid`, and `createdAt` remain immutable on update.
6. **Terminal State Locking**: Once a brief reaches `Order Completed`, client updates are blocked (admin override only).
7. **Query Enforcer**: All `allow list` rules explicitly gate `resource.data` against `request.auth.uid` or `isAdmin()`.

## 4. Firestore "Dirty Dozen" Blocked Attack Payloads
1. **Unauthenticated Brief Create**: `auth = null` attempting `create /briefs/brief1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `email_verified = false` (even with admin email) attempting `create /briefs/brief1` -> `PERMISSION_DENIED`.
3. **Self-Elevated Admin Write**: Non-admin user attempting `create /admins/{uid}` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Identity Spoof**: User `alice` creating `/briefs/brief1` with `clientUid: "bob"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User `alice` creating `/briefs/brief1` with extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
6. **State Shortcutting on Create**: User `alice` creating `/briefs/brief1` with `status: "Order Completed"` or `paymentStatus: "verified"` -> `PERMISSION_DENIED`.
7. **Client Payment Tampering on Update**: User `alice` updating `/briefs/brief1` `paymentStatus` to `"verified"` -> `PERMISSION_DENIED`.
8. **Terminal State Mutation**: User `alice` updating `/briefs/brief1` after `status == "Order Completed"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User `alice` creating `/briefs/brief1` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning / Resource Exhaustion**: User attempting `create /briefs/invalid$id_too_long...` -> `PERMISSION_DENIED`.
11. **PII Cross-User Read**: User `bob` reading `/users/alice/private/info` -> `PERMISSION_DENIED`.
12. **Orphaned / Cross-Order Message & Unscoped List**: User `bob` creating `/briefs/aliceBrief/messages/msg1` or listing `/briefs` without `clientUid == bob` filter -> `PERMISSION_DENIED`.
