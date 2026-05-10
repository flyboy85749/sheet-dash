import { inferSchema } from './inferSchema.mjs';
import { proposeLayout } from './proposeLayout.mjs';
import { shapeForProposal } from './shapeData.mjs';

// Simulate the LechicTransport-style sheet from the screenshot:
// 83 rows, 23 columns, mostly text/category, ID + ZIP are the only numerics.
const headers = [
  'ID', 'Status', 'Address', 'City', 'State', 'ZIP', 'Phone',
  'Email', 'Service Type', 'Created Date', 'Notes',
];

const rows = [headers];
const services = ['Tow', 'Repair', 'Inspection', 'Tow', 'Repair'];
const statuses = ['Active', 'Pending', 'Closed'];
const cities = ['Tucson', 'Phoenix', 'Mesa', 'Tucson', 'Tempe'];
const addrs = ['2165 W Orange Grove Rd', '4120 e Juarez St', '911 Collision Center', '5408 N Strada De Rubino'];
for (let i = 0; i < 83; i++) {
  rows.push([
    String(1000 + i),
    statuses[i % 3],
    addrs[i % 4],
    cities[i % 5],
    'AZ',
    String(85700 + (i % 50)),
    `520-555-${String(1000 + i).padStart(4, '0')}`,
    `customer${i}@example.com`,
    services[i % 5],
    `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
    i % 5 === 0 ? `Note for record ${i}` : '',
  ]);
}

const schema = inferSchema(rows);
console.log('\n=== Schema (simulated 83-row, 11-column lookup-table) ===');
schema.columns.forEach(c => {
  const extras = [];
  if (c.values) extras.push(`values=[${c.values.slice(0, 3).join(',')}${c.values.length > 3 ? '...' : ''}]`);
  if (c.density !== undefined) extras.push(`density=${c.density.toFixed(2)}`);
  console.log(`  ${c.header.padEnd(15)} ${c.type.padEnd(13)} ${extras.join(' ')}`);
});

const { proposals } = proposeLayout(schema);
console.log(`\n=== Proposed widgets (${proposals.length}) ===`);
proposals.forEach(p => console.log(`  [${p.score.toFixed(2)}] ${p.kind.padEnd(18)} ${p.title}`));

console.log('\n=== Sanity check: no KPIs sum identifiers ===');
const idKpis = proposals.filter(p => p.kind === 'kpi' && (p.column === 'ID' || p.column === 'ZIP'));
console.log(idKpis.length === 0 ? '  ✓ ID/ZIP are not summed' : `  ✗ FAIL: ${idKpis.length} bad KPIs`);

console.log('\n=== Sanity check: count KPIs surface ===');
const countKpis = proposals.filter(p => p.kind === 'count-kpi');
console.log(countKpis.length > 0 ? `  ✓ ${countKpis.length} count KPIs proposed` : '  ✗ FAIL: no count KPIs');
