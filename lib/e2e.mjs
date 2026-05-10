import { inferSchema } from './inferSchema.mjs';
import { proposeLayout } from './proposeLayout.mjs';
import { shapeForProposal } from './shapeData.mjs';

// Simulate a realistic sales sheet
const rows = [
  ['Date', 'Product', 'Region', 'Price', 'Units', 'Paid', 'Customer Email'],
  ['2024-01-05', 'Widget', 'North', '$25.00', '12', 'true', 'a@x.com'],
  ['2024-01-06', 'Gadget', 'South', '$49.99', '5', 'true', 'b@x.com'],
  ['2024-01-07', 'Widget', 'North', '$25.00', '8', 'false', 'c@x.com'],
  ['2024-01-08', 'Gizmo', 'East', '$15.00', '20', 'true', 'd@x.com'],
  ['2024-01-09', 'Widget', 'West', '$25.00', '15', 'true', 'e@x.com'],
  ['2024-01-10', 'Gadget', 'North', '$49.99', '3', 'true', 'f@x.com'],
  ['2024-01-11', 'Gizmo', 'South', '$15.00', '25', 'false', 'g@x.com'],
  ['2024-01-12', 'Widget', 'East', '$25.00', '10', 'true', 'h@x.com'],
];

const schema = inferSchema(rows);
console.log('\n=== Schema ===');
schema.columns.forEach(c => {
  const extras = [];
  if (c.values) extras.push(`values=[${c.values.join(',')}]`);
  if (c.min !== undefined) extras.push(`range=${c.min}..${c.max}`);
  if (c.symbol) extras.push(`symbol=${c.symbol}`);
  console.log(`  ${c.header.padEnd(18)} ${c.type.padEnd(10)} ${extras.join(' ')}`);
});

const { proposals } = proposeLayout(schema);
console.log('\n=== Proposed widgets ===');
proposals.forEach(p => console.log(`  [${p.score.toFixed(2)}] ${p.kind.padEnd(13)} ${p.title}`));

console.log('\n=== Shaped data (first 3 widgets) ===');
proposals.slice(0, 3).forEach(p => {
  console.log(`\n  ${p.kind} — ${p.title}`);
  const data = shapeForProposal(rows, p);
  console.log('   ', JSON.stringify(data).slice(0, 200));
});
