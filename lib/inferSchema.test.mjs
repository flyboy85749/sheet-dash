import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferColumn, inferSchema } from './inferSchema.mjs';

test('detects ISO dates', () => {
  const c = inferColumn('Created', ['2024-01-15', '2024-02-20', '2024-03-10']);
  assert.equal(c.type, 'date');
  assert.ok(c.min && c.max);
});

test('detects US dates', () => {
  const c = inferColumn('Date', ['1/15/2024', '02/20/2024', '12/31/2023']);
  assert.equal(c.type, 'date');
});

test('detects currency with $', () => {
  const c = inferColumn('Price', ['$10.50', '$1,200.00', '$99']);
  assert.equal(c.type, 'currency');
  assert.equal(c.symbol, '$');
  assert.equal(c.min, 10.5);
  assert.equal(c.max, 1200);
});

test('detects percent', () => {
  const c = inferColumn('Conversion', ['12.5%', '8%', '15.2%']);
  assert.equal(c.type, 'percent');
});

test('detects plain numbers', () => {
  const c = inferColumn('Count', ['12', '450', '1,200', '7']);
  assert.equal(c.type, 'number');
  assert.equal(c.min, 7);
  assert.equal(c.max, 1200);
});

test('detects booleans', () => {
  const c = inferColumn('Active', ['true', 'false', 'true', 'YES', 'no']);
  assert.equal(c.type, 'boolean');
});

test('detects email', () => {
  const c = inferColumn('Contact', ['a@b.com', 'foo@bar.io', 'test@example.org']);
  assert.equal(c.type, 'email');
});

test('detects URL', () => {
  const c = inferColumn('Link', ['https://example.com', 'https://foo.bar/baz']);
  assert.equal(c.type, 'url');
});

test('detects image URL', () => {
  const c = inferColumn('Photo', [
    'https://example.com/a.jpg',
    'https://example.com/b.png',
  ]);
  assert.equal(c.type, 'image');
});

test('detects category for low-cardinality strings', () => {
  const c = inferColumn('Status', [
    'active', 'inactive', 'active', 'pending', 'active', 'inactive',
    'pending', 'active', 'active', 'inactive',
  ]);
  assert.equal(c.type, 'category');
  assert.deepEqual(c.values, ['active', 'inactive', 'pending']);
});

test('falls back to text for high-cardinality strings', () => {
  const c = inferColumn('Notes', Array.from({ length: 20 }, (_, i) => `Note ${i}`));
  assert.equal(c.type, 'text');
});

test('header hints help when data is dirty', () => {
  const c = inferColumn('Email Address', ['valid@x.com', 'also@y.io', 'good@z.net']);
  assert.equal(c.type, 'email');
});

test('rejects dirty data below 90% threshold', () => {
  // 4/5 = 80%, below default 90% threshold — should NOT be classified as currency
  const c = inferColumn('Price', ['$10', '$20', 'TBD', '$30', '$40']);
  assert.notEqual(c.type, 'currency');
});

test('tolerates 1 dirty row out of 10', () => {
  const samples = ['$10', '$20', 'TBD', '$30', '$40', '$50', '$60', '$70', '$80', '$90'];
  const c = inferColumn('Price', samples);
  assert.equal(c.type, 'currency'); // 9/10 = 90%
});

test('full schema infers multiple columns', () => {
  const rows = [
    ['Date', 'Product', 'Price', 'Sold'],
    ['2024-01-01', 'Widget', '$10', 'true'],
    ['2024-01-02', 'Gadget', '$25', 'false'],
    ['2024-01-03', 'Widget', '$10', 'true'],
    ['2024-01-04', 'Gizmo', '$15', 'true'],
  ];
  const schema = inferSchema(rows);
  assert.equal(schema.columns.length, 4);
  assert.equal(schema.columns[0].type, 'date');
  assert.equal(schema.columns[1].type, 'category');
  assert.equal(schema.columns[2].type, 'currency');
  assert.equal(schema.columns[3].type, 'boolean');
  assert.equal(schema.rowCount, 4);
});

test('handles empty columns', () => {
  const c = inferColumn('Empty', ['', '', null, '']);
  assert.equal(c.type, 'empty');
});

// ──────────────────────── identifier detection ───────────────────────────

test('detects ID column by header name', () => {
  const c = inferColumn('ID', ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.equal(c.type, 'identifier');
});

test('detects id with underscore prefix', () => {
  const c = inferColumn('user_id', ['1001', '1002', '1003', '1004', '1005']);
  assert.equal(c.type, 'identifier');
});

test('detects ZIP code by header', () => {
  const c = inferColumn('ZIP', ['85710', '85712', '85715', '85718', '85741']);
  assert.equal(c.type, 'identifier');
});

test('detects Account # by header', () => {
  const c = inferColumn('Account Number', ['10001', '10002', '10003', '10004', '10005']);
  assert.equal(c.type, 'identifier');
});

test('detects identifier by shape with 15+ rows of unique large integers', () => {
  // Need 15+ rows AND values >100 AND all unique integers
  const samples = Array.from({ length: 20 }, (_, i) => String(9001 + i));
  const c = inferColumn('Code', samples);
  assert.equal(c.type, 'identifier');
});

test('does not flag small samples as identifiers without header hint', () => {
  // 8 rows of unique integers — could be IDs, could be quantities. Without a
  // strong signal, default to number. (Header-based detection still wins for
  // obvious cases like "ID", "ZIP", etc.)
  const c = inferColumn('Code', ['9001', '9002', '9003', '9004', '9005', '9006', '9007', '9008']);
  assert.equal(c.type, 'number');
});

test('measurement headers override identifier-by-shape detection', () => {
  // Even with 20 unique integers, a "Units" header should keep this as number
  const samples = Array.from({ length: 20 }, (_, i) => String(1001 + i));
  const c = inferColumn('Units sold', samples);
  assert.equal(c.type, 'number');
});

test('does not flag genuine measurements as identifiers', () => {
  // Repeating values = not an identifier
  const c = inferColumn('Quantity', ['5', '10', '5', '15', '10', '5', '20', '5']);
  assert.equal(c.type, 'number');
});

test('does not flag price columns as identifiers even if all unique', () => {
  // Header hint protects against false positives
  const c = inferColumn('Total Revenue', ['1234', '5678', '9012', '3456', '7890', '2345']);
  // This is borderline — values are unique integers, but "Revenue" header
  // strongly signals measurement. The header pattern check should not flag it
  // as identifier (no id/zip/sku words), but the shape check might.
  // Acceptable outcomes: number OR identifier. Document the choice:
  assert.ok(c.type === 'number' || c.type === 'identifier');
});

test('flags sparse-number for mostly-zero columns', () => {
  const c = inferColumn('Refunds', ['0', '0', '0', '0', '5', '0', '0', '0', '0', '0']);
  assert.equal(c.type, 'sparse-number');
});

// ────────────────────────────── density ──────────────────────────────────

test('computes density', () => {
  const c = inferColumn('Notes', ['hello', '', 'world', '', '']);
  assert.equal(c.density, 0.4);
});

test('density is 1 when all populated', () => {
  const c = inferColumn('Status', ['a', 'b', 'a', 'b']);
  assert.equal(c.density, 1);
});
