# Client Portal Security Review

This repository's Firebase configuration currently points to the same Firebase project/database and Storage bucket as the Admin Panel. A rules deployment from this repository can therefore affect the Admin Panel and vice versa. **Do not deploy this repository's rules independently.**

## Security issues to resolve
- The client-readable brief document should contain only fields intended for the client. Firestore cannot hide fields within a document based on read rules.
- Public tracking-token documents must not contain payment links, private download URLs, or sensitive verification fields. A long token is a bearer credential, not a substitute for data minimization.
- Storage access to final files must be enforced by server-side verification of payment and acceptance, not simply authenticated ownership.
- Client writes to acceptance/status fields must use a tightly constrained schema and only allow a genuine acceptance action on the owned order.
- Client messages and admin messages need a single compatible field contract and verified sender identity.
- Rules should deny listing tracking tokens and prevent cross-client reads/writes.

## Firebase/Gemini audit prompt (read-only)

> Audit the Press Ready Art client portal's Firebase security. Read-only: do not modify or deploy. This portal shares a Firebase project, database, and bucket with the Admin Panel. Inspect actual deployed rules (verify via console if possible), local Firestore and Storage rules, tracking-token documents, client brief documents, message/revision/acceptance schemas, and the paths/URLs used for proof and final files. Identify sensitive fields exposed to clients, token/bearer URL risks, payment/acceptance download bypasses, cross-client access, overly permissive client writes, and conflicts with Admin rules. Cite exact paths and evidence, and provide prioritized safe fixes and emulator tests. Do not claim live rules are verified if you cannot access the Firebase console. Do not deploy.

## Google AI Studio client workflow prompt

> Audit and improve the client portal code without deploying or touching production data. Keep the UI and existing client workflow intact. Restrict every brief, message, revision, review, notification and file action to the authenticated owner. Normalize the chat contract with the admin panel: briefId/orderId, senderUid/senderId, senderRole, text/content, attachment metadata, timestamp and read receipts. Explicitly handle Firebase timestamp vs ISO timestamp consistently. Ensure the client can submit a revision only in eligible states and cannot alter payment verification, price, internal notes, arbitrary status, download URLs or admin-only fields. Client delivery acceptance must be explicit, authenticated and limited to acceptance fields on the owned brief; it must not bypass payment verification. Final file access should be checked by a backend that verifies owner, payment and acceptance and returns short-lived access. Remove payment links, private URLs, internal notes, and file paths from public tracking projection. Add automated tests for client A vs client B, unauthenticated access, message write/read, revision request, acceptance before/after payment, and final download gating. Report changed files and manual Firebase console steps; do not deploy.

## Deployment warning
There is no independent client-only Firestore/Storage rules deployment until the resources are separated into Firebase projects. Use a single coordinated ruleset for the current shared resources.
