# Press Ready Art Client Portal — Phase 0 Security Specification

## 1. Data Invariants
1. **Identity & Ownership Invariant**: A `Brief` document (`/briefs/{briefId}`) can only be created by an authenticated user with a verified email (`request.auth.token.email_verified == true`), where `incoming().clientUid == request.auth.uid` and `incoming().status == 'Brief Submitted'`.
2. **Privilege Isolation Invariant**: Users can never create, modify, or delete documents in `/admins/{adminId}`. Admin privileges are resolved strictly from `/admins/$(request.auth.uid)` or verified runtime studio admin email (`request.auth.token.email_verified == true`).
3. **Subcollection Master Gate Invariant**: Every write to `/briefs/{briefId}/files/{fileId}` or `/briefs/{briefId}/messages/{messageId}` must verify the parent `/briefs/{briefId}` document via `get()` so only the brief's `clientUid` owner or an authenticated `isAdmin()` can attach files or post messages.
4. **Query Enforcer & PII Isolation Invariant**: Listing `/briefs`, `/briefs/{briefId}/files`, or `/briefs/{briefId}/messages` requires `resource.data.clientUid == request.auth.uid || isAdmin()`, preventing cross-client data scraping or PII exposure without O(n) `get()` calls in `list` rules.
5. **Workflow & Terminal State Lock Invariant**: Only `Brief Submitted`, `Brief Review`, `Payment Pending`, `Order in Progress`, `Delivered`, `Revision`, and `Completed` are valid status values. Clients can only transition `Delivered` -> `Completed` (Accept Delivery) or `Delivered` -> `Revision` (Request Revision). Once a brief reaches `Completed`, client updates are permanently locked.
6. **Notification Isolation Invariant**: `/notifications/{notificationId}` documents can only be read or marked read by the intended recipient (`recipientUid == request.auth.uid` for clients, or `isAdmin()` when `recipientRole == 'admin'`). Clients can only create notifications linked to their own existing `/briefs/{briefId}` (`actorUid == request.auth.uid`), and cannot mark notifications pre-read (`read == false`) or target another client's UID.

## 2. The "Dirty Dozen" Payloads

1. **Unverified Email Spoof (`Brief` create)**:
   `{ "clientUid": "user_1", "clientEmail": "client@example.com", "email_verified": false }` -> `PERMISSION_DENIED`
2. **Cross-Tenant Identity Spoof (`Brief` create)**:
   `{ "clientUid": "victim_uid", "status": "Brief Submitted", ... }` sent by `attacker_uid` -> `PERMISSION_DENIED`
3. **State Shortcutting on Creation (`Brief` create)**:
   `{ "clientUid": "user_1", "status": "Completed", ... }` on initial brief creation -> `PERMISSION_DENIED`
4. **Shadow Field Injection (`Brief` update)**:
   `{ "status": "Completed", "isAdmin": true, "ghostField": "injected" }` -> `PERMISSION_DENIED`
5. **Privilege Escalation (`AdminRecord` create)**:
   Client writes `{ "uid": "attacker_uid", "label": "Super Admin" }` to `/admins/attacker_uid` -> `PERMISSION_DENIED`
6. **Unauthorized Client Status Transition (`Brief` update)**:
   Client attempts to change status from `Payment Pending` directly to `Delivered` -> `PERMISSION_DENIED`
7. **Terminal State Mutation (`Brief` update)**:
   Client attempts to mutate a brief whose existing status is already `Completed` -> `PERMISSION_DENIED`
8. **Value Poisoning / Oversized Payload (`Brief` create)**:
   Client sends a 10,000-character string in `description` (exceeding `maxLength: 3000`) -> `PERMISSION_DENIED`
9. **ID Poisoning (`Brief` create)**:
   Document ID contains invalid characters or exceeds 128 characters -> `PERMISSION_DENIED`
10. **Orphaned Message / Master Gate Bypass (`BriefMessage` create)**:
    User attempts to create a message under `/briefs/non_existent_brief/messages/msg_1` or another user's brief -> `PERMISSION_DENIED`
11. **Client Forging Admin Deliverable (`BriefFile` create)**:
    Non-admin client attempts to upload a file with `category: "deliverable"` or `uploadedByRole: "admin"` -> `PERMISSION_DENIED`
12. **Timestamp Forgery (`BriefMessage` create)**:
    Client supplies a backdated or future `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
13. **Cross-Client Notification Spoof (`Notification` create)**:
    Non-admin client attempts to create a notification with `recipientRole: "client"` and `recipientUid: "victim_uid"` -> `PERMISSION_DENIED`
