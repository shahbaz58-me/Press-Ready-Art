import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE_ROOT = process.cwd();
const rulesSource = fs.readFileSync(path.join(WORKSPACE_ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(WORKSPACE_ROOT, 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number; minLength?: number; pattern?: string; enum?: string[] }> }>;
  firestore: Record<string, unknown>;
};

test('firestore.rules enforces Eight Pillars and stays synchronized with firebase-blueprint.json', () => {
  assert.match(rulesSource, /rules_version = '2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rulesSource, /request\.auth\.token\.email == 'txrespect6@gmail\.com'/);
  assert.match(rulesSource, /existing\(\)\.status != 'Order Completed'/);

  // Verify blueprint maxLength values are reflected verbatim in firestore.rules
  assert.equal(blueprint.entities.Brief.properties.title.maxLength, 160);
  assert.equal(blueprint.entities.Brief.properties.description.maxLength, 4000);
  assert.equal(blueprint.entities.BriefMessage.properties.body.maxLength, 2000);
  assert.match(rulesSource, /data\.title\.size\(\) <= 160/);
  assert.match(rulesSource, /data\.description\.size\(\) <= 4000/);
  assert.match(rulesSource, /data\.body\.size\(\) <= 2000/);

  // Verify every Dirty Dozen rule protection exists in firestore.rules
  const dirtyDozenChecks: Array<[string, RegExp]> = [
    ['1. Unauthenticated deny-all & verified auth gate', /function isEmailVerified\(\)/],
    ['2. Email verified check inside isAdmin()', /function isAdmin\(\) \{\s*return isEmailVerified\(\)/],
    ['3. Admins collection write lock', /match \/admins\/\{userId\}[\s\S]*?allow create, update, delete: if false;/],
    ['4. Cross-tenant clientUid check on create', /incoming\(\)\.clientUid == request\.auth\.uid/],
    ['5. Strict hasAll + hasOnly keys blueprint', /data\.keys\(\)\.hasAll\([\s\S]*?data\.keys\(\)\.hasOnly\(/],
    ['6. Initial brief status & paymentStatus lock', /incoming\(\)\.status == 'Brief Submitted'[\s\S]*?incoming\(\)\.paymentStatus == 'unpaid'/],
    ['7. Client update preserves paymentStatus', /incoming\(\)\.paymentStatus == existing\(\)\.paymentStatus/],
    ['8. Terminal state Order Completed lock', /existing\(\)\.status != 'Order Completed'/],
    ['9. Server timestamp enforcement', /incoming\(\)\.createdAt == request\.time[\s\S]*?incoming\(\)\.updatedAt == request\.time/],
    ['10. Document ID regex & length guard', /isValidId\(briefId\)/],
    ['11. Split PII private info isolation', /match \/private\/info[\s\S]*?allow list: if false;/],
    ['12. Parent brief check on subcollection messages', /get\(\/databases\/\$\(database\)\/documents\/briefs\/\$\(briefId\)\)\.data\.clientUid == request\.auth\.uid/],
  ];

  for (const [label, pattern] of dirtyDozenChecks) {
    assert.match(rulesSource, pattern, `Missing Dirty Dozen guard: ${label}`);
  }
});
