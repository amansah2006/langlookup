import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Static verification suite ensuring firestore.rules encodes all invariants
 * from security_spec.md ("Dirty Dozen" defense checks).
 */
const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

describe('LangLookup firestore.rules static audit', () => {
  it('enforces default-deny catch-all and rules_version 2', () => {
    assert.match(rules, /rules_version\s*=\s*'2';/);
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('isolates private PII under /users/{userId} with list denied', () => {
    assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow get: if isValidId\(userId\) && isOwner\(userId\);/);
    assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  });

  it('requires email_verified == true for writes and prevents self-assigned correction stats', () => {
    assert.match(rules, /request\.auth\.token\.email_verified == true/);
    assert.match(rules, /incoming\(\)\.correctionsGiven == 0/);
    assert.match(rules, /incoming\(\)\.correctionsGiven == existing\(\)\.correctionsGiven \+ 1/);
  });

  it('hardens document IDs and enforces strict server timestamps', () => {
    assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
    assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  });

  it('protects conversations and subcollections with participant Master Gate', () => {
    assert.match(rules, /request\.auth\.uid in resource\.data\.participantIds/);
    assert.match(rules, /isConversationParticipant\(conversationId\)/);
    assert.match(rules, /data\.participantIds\.size\(\) == 2/);
  });

  it('enforces atomic likes using existsAfter and getAfter', () => {
    assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/moments/);
    assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/moments/);
  });

  it('covers all collections defined in firebase-blueprint.json', () => {
    const blueprint = JSON.parse(
      fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'),
    ) as { firestore: Record<string, unknown> };
    for (const collectionPath of Object.keys(blueprint.firestore)) {
      const segment = collectionPath.split('/').filter(Boolean).find((s) => !s.startsWith('{'));
      assert.ok(segment, `Expected segment in ${collectionPath}`);
      assert.match(rules, new RegExp(`match /${segment}/\\{`), `Missing match block for ${collectionPath}`);
    }
  });
});
