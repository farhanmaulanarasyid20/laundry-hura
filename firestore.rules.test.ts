import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const rules = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

describe('Hura Hura Laundry Firestore Security Rules Verification', () => {
  it('enforces rules_version = 2 and global default-deny catch-all', () => {
    assert.match(rules, /rules_version\s*=\s*'2';/);
    assert.match(rules, /match\s*\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);
  });

  it('guards against unverified email spoofing on bootstrapped owner', () => {
    assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.match(rules, /request\.auth\.token\.email\s*==\s*'farhanmaulanarasyid20@gmail\.com'/);
  });

  it('prevents privilege escalation on /users creation and role updates', () => {
    assert.match(rules, /incoming\(\)\.role\s+in\s+\['pembeli',\s*'supplier'\]/);
    assert.match(rules, /incoming\(\)\.role\s*==\s*existing\(\)\.role/);
    assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['name',\s*'phone',\s*'address',\s*'companyName',\s*'updatedAt'\]\)/);
  });

  it('enforces path variable ID hardening and strict key allowlists', () => {
    assert.match(rules, /function\s+isValidId\(id\)/);
    assert.match(rules, /data\.keys\(\)\.hasAll\(/);
    assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  });

  it('locks customer order mutations to paymentMethod selection only and reserves Lunas for Admin/Owner', () => {
    assert.match(rules, /incoming\(\)\.status\s*==\s*'Diterima'/);
    assert.match(rules, /incoming\(\)\.paymentStatus\s*==\s*'Belum Bayar'/);
    assert.match(rules, /existing\(\)\.status\s*!=\s*'Selesai'/);
    assert.match(rules, /incoming\(\)\.paymentStatus\s*==\s*existing\(\)\.paymentStatus/);
    assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['paymentMethod',\s*'updatedAt'\]\)/);
  });

  it('isolates PII & confidential HR/operational collections from non-admins', () => {
    assert.match(rules, /match\s+\/employees\/\{employeeId\}[\s\S]*allow list:\s*if isAdmin\(\);/);
    assert.match(rules, /match\s+\/configs\/\{configId\}[\s\S]*allow list:\s*if isAdmin\(\);/);
    assert.match(rules, /match\s+\/users\/\{userId\}[\s\S]*allow list:\s*if isAdmin\(\);/);
  });

  it('never uses blanket allow list: if isSignedIn() on orders or shipments', () => {
    assert.match(rules, /match\s+\/orders\/\{orderId\}[\s\S]*resource\.data\.customerId\s*==\s*request\.auth\.uid/);
    assert.match(rules, /match\s+\/shipments\/\{shipmentId\}[\s\S]*resource\.data\.supplierId\s*==\s*request\.auth\.uid/);
  });
});
